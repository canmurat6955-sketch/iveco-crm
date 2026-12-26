"""
8 Agentlık IVECO ERC AI Satış Ekibi REST API (Merkezi Orchestrator, Zincir, Zamanlayıcı, Onay & DRY-RUN Test Merkezi).
"""

from datetime import datetime, date
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc, func

from app.core.config import settings
from app.core.database import get_db
from app.modules.auth.router import get_current_user
from app.modules.agents.models import AgentTask, AgentMessage, AgentRunLog, AgentScheduleConfig
from app.modules.agents.customer_links import ensure_message_link, participation_wording, refresh_customer_links
from app.modules.agents.prompts import AGENT_PROFILES
from app.modules.agents.engine import AUTONOMOUS_STATE
from app.modules.agents.orchestrator import (
    CentralAgentOrchestrator,
    DRY_RUN_TEST_SUITE,
    ensure_schedule_configs,
    get_today_ai_cost_usd,
    run_dry_run_tests,
    run_smart_scheduler_tick,
)
from app.modules.crm.models import Customer, CustomerInteraction
from app.modules.crm.vip_outreach_service import mark_vip_link_sent, clean_phone_10, is_gsm_10, format_phone_tr

router = APIRouter(prefix="/api/agents", tags=["AI Satış Ekibi (8 Agent)"])

APPROVAL_STATUSES = ("WAITING_FOR_APPROVAL", "pending_approval")
COMPLETED_STATUSES = ("COMPLETED", "approved")
FAILED_STATUSES = ("FAILED", "rejected")


def _parse_json_safe(raw: Optional[str], default):
    if not raw:
        return default
    try:
        return json.loads(raw)
    except Exception:
        return default


VIP_LINK_TASK_TYPES = ("vip_outreach_ready", "vip_link_campaign_draft", "scheduled_vip_draft")
WA_MESSAGE_TASK_LABELS = {
    "hot_intent_followup": "Sıcak sinyal dönüş mesajı",
    "fleet_renewal": "48 saat takip mesajı",
    "whatsapp_pipeline_update": "WhatsApp yanıt mesajı",
}


def _normalize_payload(pl: dict, company_name: Optional[str] = None) -> dict:
    """Eski motor mesajı 'wa_message', yeni motor 'whatsapp_message' / vip_drafts altında tutar: tek alana topla."""
    if not isinstance(pl, dict):
        return {}
    if not pl.get("whatsapp_message"):
        drafts = pl.get("vip_drafts") if isinstance(pl.get("vip_drafts"), list) else []
        pl["whatsapp_message"] = pl.get("wa_message") or (drafts[0].get("whatsapp_message") if drafts and isinstance(drafts[0], dict) else None)
    pl = refresh_customer_links(pl)
    for key in ("whatsapp_message", "wa_message"):
        if isinstance(pl.get(key), str):
            pl[key] = participation_wording(ensure_message_link(pl[key], pl.get("vip_link")), company_name)
    return pl


def _compute_agent_live_state(tasks: list) -> str:
    if not tasks:
        return "IDLE"
    statuses = [t.status for t in tasks]
    if "RUNNING" in statuses:
        return "RUNNING"
    if "QUEUED" in statuses or "RETRYING" in statuses:
        return "QUEUED"
    if any(s in APPROVAL_STATUSES for s in statuses):
        return "WAITING_APPROVAL"
    latest = tasks[0].status
    if latest == "FAILED":
        return "FAILED"
    if latest in COMPLETED_STATUSES:
        return "COMPLETED"
    return "IDLE"


@router.get("/overview")
def get_agents_overview(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """8 agentın gerçek durumu, görev sayaçları, maliyet/süre KPI'ları, zamanlayıcı ve son çalışma özeti."""
    start_of_day = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    schedules = {s.agent_key: s for s in ensure_schedule_configs(db)}

    all_recent_tasks = db.query(AgentTask).order_by(desc(AgentTask.id)).limit(400).all()
    pending_tasks = [t for t in all_recent_tasks if t.status in APPROVAL_STATUSES]

    completed_today = (
        db.query(func.count(AgentTask.id))
        .filter(
            AgentTask.status.in_(COMPLETED_STATUSES),
            AgentTask.created_at >= start_of_day,
        )
        .scalar()
        or 0
    )
    # Eski (çözülmüş) hatalar kartlarda kalmasın: yalnızca son 48 saatteki hatalar sayılır/gösterilir
    from datetime import timedelta as _td
    error_since = datetime.utcnow() - _td(hours=48)
    failed_count = (
        db.query(func.count(AgentTask.id))
        .filter(AgentTask.status == "FAILED", AgentTask.created_at >= error_since)
        .scalar()
        or 0
    )

    # İş KPI'ları (görev sayısı değil, gerçek iş çıktısı)
    from datetime import timedelta
    from app.modules.discovery.models import DiscoveredCompany
    new_discoveries = (
        db.query(func.count(DiscoveredCompany.id))
        .filter(DiscoveredCompany.discovered_at >= datetime.utcnow() - timedelta(days=7), DiscoveredCompany.status != "pool")
        .scalar() or 0
    )  # son 7 günde keşif havuzuna giren yeni firma
    last_brief = db.query(AgentTask).filter(AgentTask.task_type == "daily_brief").order_by(desc(AgentTask.id)).first()
    last_selin = next((t for t in all_recent_tasks if t.agent_key == "selin" and t.status in COMPLETED_STATUSES), None)
    dedup_src = last_brief if (last_brief and (not last_selin or last_brief.id > last_selin.id)) else last_selin
    dedup_proposals = int((_parse_json_safe(dedup_src.payload_json, {}) if dedup_src else {}).get("duplicate_proposals_count") or 0)
    vip_drafts = sum(1 for t in pending_tasks if t.task_type in VIP_LINK_TASK_TYPES)  # onay bekleyen VIP paketi
    opportunities_found = sum(1 for t in pending_tasks if t.task_type == "hot_intent_followup")  # bekleyen sıcak fırsat
    proforma_drafts = sum(1 for t in pending_tasks if t.task_type in ("proforma_draft", "scheduled_proforma"))

    durations = [int(t.duration_ms) for t in all_recent_tasks if (t.duration_ms or 0) > 0]
    avg_duration_ms = int(sum(durations) / len(durations)) if durations else 0
    today_cost = get_today_ai_cost_usd(db)

    run_q = db.query(AgentRunLog).filter(AgentRunLog.trigger_type != "migration")
    last_run = run_q.order_by(desc(AgentRunLog.id)).first()
    recent_runs = run_q.order_by(desc(AgentRunLog.id)).limit(10).all()

    try:
        from app.modules.agents.tool_registry import places_access_status
        places = places_access_status()
    except Exception:
        places = {"ok": False, "message": "Google Places durumu okunamadı."}
    AGENT_NOTICES = {
        "kaan": "Her sabah 09:00'da Orta Karadeniz'den 30 yeni müşteri adayı bulur ve bildirim yollar." if places.get("ok") else f"Otomatik tarama durduruldu: {places.get('message')} Açıldığında kendiliğinden devam eder.",
        "selin": "Mükerrer kayıt sayısı her sabah özette.",
        "emre": "Sıcak portal hareketinde anında görev açar ve telefona bildirim yollar.",
        "merve": "48 saat açılmayan VIP linkler için her sabah takip mesajı hazırlar.",
        "hakan": "Her sabah 08:00'de tek özet yazar; sıcak müşterileri 14 gün tutar.",
        "deniz": "Her sabah 08:00'de en fazla 10 VIP paketi hazırlar.",
        "kerem": "Sadece müşteri takas resmi yüklediğinde anında çalışır: KDV + %0 faiz notu ve telefona bildirim.",
        "buse": "Sadece müşteri teklif/pazarlık aşamasına geçtiğinde anında proforma taslağı hazırlar ve bildirir.",
        "tuna": "WhatsApp mesajlarını, Durum yanıtlarını ve ses kayıtlarını dinler; konu özeti çıkarıp Pipeline aşamasını onaya sunar.",
    }

    agents = []
    for key, prof in AGENT_PROFILES.items():
        a_tasks = [t for t in all_recent_tasks if t.agent_key == key]
        a_pending = sum(1 for t in a_tasks if t.status in APPROVAL_STATUSES)
        a_completed = sum(1 for t in a_tasks if t.status in COMPLETED_STATUSES)
        a_failed = sum(1 for t in a_tasks if t.status == "FAILED" and t.created_at and t.created_at >= error_since)
        last_t = a_tasks[0] if a_tasks else None
        last_ok = next((t for t in a_tasks if t.status in (*COMPLETED_STATUSES, *APPROVAL_STATUSES)), None)
        last_err_t = next((t for t in a_tasks if t.status == "FAILED" and t.error_message), None)
        if last_err_t and (
            not last_err_t.created_at
            or last_err_t.created_at < error_since
            or (last_ok and last_ok.created_at and last_ok.created_at > last_err_t.created_at)
        ):
            last_err_t = None
        a_cost = round(sum(float(t.cost_usd or 0.0) for t in a_tasks), 6)
        a_durs = [int(t.duration_ms) for t in a_tasks if (t.duration_ms or 0) > 0]
        last_msg = (
            db.query(AgentMessage)
            .filter(AgentMessage.from_agent == key)
            .order_by(desc(AgentMessage.id))
            .first()
        )
        sc = schedules.get(key)
        agents.append({
            "key": key,
            "name": prof["name"],
            "emoji": prof["emoji"],
            "role": prof["role"],
            "color": prof["color"],
            "allowed_tools": prof.get("allowed_tools") or [],
            "live_state": _compute_agent_live_state(a_tasks),
            "pending_count": a_pending,
            "completed_count": a_completed,
            "failed_count": a_failed,
            "cost_usd": a_cost,
            "avg_duration_ms": int(sum(a_durs) / len(a_durs)) if a_durs else 0,
            "last_run_at": last_t.created_at.isoformat() if last_t else None,
            "last_success_at": last_ok.created_at.isoformat() if last_ok else None,
            "last_error": last_err_t.error_message if last_err_t else None,
            "last_summary": last_t.summary if last_t else None,
            "last_message": last_msg.message if last_msg else None,
            "last_active_at": (last_t.created_at.isoformat() if last_t else (last_msg.created_at.isoformat() if last_msg else None)),
            "notice": AGENT_NOTICES.get(key),
            "notice_level": "warning" if (key == "kaan" and not places.get("ok")) else "info",
            "schedule": {
                "enabled": sc.enabled if sc else True,
                "trigger_mode": sc.trigger_mode if sc else "interval",
                "interval_minutes": sc.interval_minutes if sc else 60,
                "run_hour_utc": sc.run_hour_utc if sc else None,
            },
        })

    return {
        "autonomous": {
            **AUTONOMOUS_STATE,
            "model_id": settings.GEMINI_MODEL_ID,
            "gemini_api_configured": bool((settings.GEMINI_API_KEY or "").strip()),
            "last_run_at": last_run.finished_at.isoformat() if (last_run and last_run.finished_at) else AUTONOMOUS_STATE.get("last_run_at"),
            "last_run_summary": last_run.summary if last_run else None,
        },
        "stats": {
            "pending_approval": len(pending_tasks),
            "critical_pending": sum(1 for t in pending_tasks if t.priority == "critical"),
            "high_pending": sum(1 for t in pending_tasks if t.priority == "high"),
            "approved_today": completed_today,
            "completed_today": completed_today,
            "failed_count": failed_count,
            "new_discoveries": new_discoveries,
            "dedup_proposals": dedup_proposals,
            "vip_drafts": vip_drafts,
            "opportunities_found": opportunities_found,
            "proforma_drafts": proforma_drafts,
            "today_cost_usd": today_cost,
            "cost_limit_usd": float(settings.AGENT_DAILY_COST_LIMIT_USD or 2.0),
            "avg_duration_ms": avg_duration_ms,
            "total_messages": db.query(func.count(AgentMessage.id)).scalar() or 0,
        },
        "agents": agents,
        "daily_brief": (
            {
                "id": last_brief.id,
                "title": last_brief.title,
                "summary": last_brief.summary,
                "payload": _parse_json_safe(last_brief.payload_json, {}),
                "created_at": last_brief.created_at.isoformat() if last_brief.created_at else None,
            }
            if last_brief else None
        ),
        "google_places": {"ok": bool(places.get("ok")), "message": places.get("message")},
        "recent_runs": [
            {
                "id": r.id,
                "trigger_type": r.trigger_type,
                "agent_scope": r.agent_scope,
                "tasks_created": r.tasks_created,
                "messages_logged": r.messages_logged,
                "summary": r.summary,
                "finished_at": r.finished_at.isoformat() if r.finished_at else None,
            }
            for r in recent_runs
        ],
    }


@router.get("/hot-leads")
def list_hot_leads(
    limit: int = Query(8, ge=1, le=30),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Dashboard şeridi: onay bekleyen sıcak müşteriler (arşive kalan gün ile) + son sabah özeti."""
    from app.modules.agents.engine import HOT_TASK_TYPES, HOT_ARCHIVE_DAYS
    rows = (
        db.query(AgentTask)
        .filter(AgentTask.status.in_(APPROVAL_STATUSES), AgentTask.task_type.in_(HOT_TASK_TYPES))
        .order_by(desc(AgentTask.id))
        .limit(60)
        .all()
    )
    PRIO_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    rows.sort(key=lambda t: (PRIO_RANK.get(t.priority, 5), -t.id))
    now = datetime.utcnow()
    items = []
    for t in rows[:limit]:
        pl = _normalize_payload(_parse_json_safe(t.payload_json, {}), t.company_name)
        age_days = max(0, (now - t.created_at).days) if t.created_at else 0
        items.append({
            "id": t.id,
            "task_type": t.task_type,
            "priority": t.priority,
            "customer_id": t.customer_id,
            "company_name": t.company_name,
            "city": t.city,
            "phone": t.phone,
            "title": t.title,
            "summary": t.summary,
            "target_model": pl.get("target_model"),
            "whatsapp_message": pl.get("whatsapp_message"),
            "created_at": t.created_at.isoformat() if t.created_at else None,
            "age_days": age_days,
            "days_left": max(0, HOT_ARCHIVE_DAYS - age_days),
        })
    brief = db.query(AgentTask).filter(AgentTask.task_type == "daily_brief").order_by(desc(AgentTask.id)).first()
    return {
        "items": items,
        "total": len(rows),
        "daily_brief": (
            {"id": brief.id, "title": brief.title, "summary": brief.summary, "created_at": brief.created_at.isoformat() if brief.created_at else None}
            if brief else None
        ),
    }


@router.get("/kaan/leads")
def kaan_leads(
    days: int = Query(7, ge=1, le=60),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Kaan'ın günlük müşteri adayları."""
    from app.modules.agents.kaan_finder import list_leads
    return list_leads(db, days)


@router.post("/kaan/run")
def kaan_run(current_user=Depends(get_current_user)):
    """Bugünün listesini şimdi hazırlar (arka planda)."""
    from app.modules.agents.kaan_finder import start_background
    return {"started": start_background(), "running": True}


@router.post("/kaan/leads/{lead_id}/convert")
def kaan_convert(lead_id: int, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    from app.modules.agents.kaan_finder import convert_lead
    res = convert_lead(db, lead_id)
    if res.get("error"):
        raise HTTPException(status_code=404, detail=res["error"])
    return res


@router.post("/daily-brief/run")
def run_daily_brief_now(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Sabah özetini elle yeniden üretir."""
    from app.modules.agents.engine import build_daily_brief
    res = build_daily_brief(db, force=True)
    db.commit()
    return {"ok": True, **(res or {})}


@router.get("/tasks")
def list_agent_tasks(
    status: str = Query("pending_approval"),
    agent_key: Optional[str] = Query(None),
    priority: Optional[str] = Query(None),
    limit: int = Query(60, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    q = db.query(AgentTask)
    if status and status != "all":
        if status in ("pending_approval", "WAITING_FOR_APPROVAL"):
            q = q.filter(AgentTask.status.in_(APPROVAL_STATUSES))
        elif status in ("approved", "COMPLETED"):
            q = q.filter(AgentTask.status.in_(COMPLETED_STATUSES))
        elif status in ("rejected", "FAILED"):
            q = q.filter(AgentTask.status.in_(FAILED_STATUSES))
        else:
            q = q.filter(AgentTask.status == status)
    if agent_key and agent_key != "all":
        q = q.filter(AgentTask.agent_key == agent_key)
    if priority and priority != "all":
        q = q.filter(AgentTask.priority == priority)

    rows = q.order_by(desc(AgentTask.id)).limit(limit).all()
    PRIO_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    rows.sort(key=lambda t: (PRIO_RANK.get(t.priority, 5), -t.id))

    items = []
    for t in rows:
        a_info = AGENT_PROFILES.get(t.agent_key, {})
        items.append({
            "id": t.id,
            "parent_task_id": t.parent_task_id,
            "agent_key": t.agent_key,
            "agent_name": a_info.get("name", t.agent_key),
            "agent_emoji": a_info.get("emoji", "🤖"),
            "agent_role": a_info.get("role", ""),
            "agent_color": a_info.get("color", "#38bdf8"),
            "target_agent_key": t.target_agent_key,
            "customer_id": t.customer_id,
            "company_name": t.company_name,
            "city": t.city,
            "phone": t.phone,
            "task_type": t.task_type,
            "priority": t.priority,
            "status": t.status,
            "approval_required": bool(t.approval_required),
            "risk_level": t.risk_level or "low",
            "audited_by_manager": t.audited_by_manager,
            "audit_note": t.audit_note,
            "title": t.title,
            "summary": t.summary,
            "payload": _normalize_payload(_parse_json_safe(t.payload_json, {}), t.company_name),
            "structured_output": refresh_customer_links(_parse_json_safe(t.output_data_json, {})),
            "evidence": _parse_json_safe(t.evidence_json, []),
            "tool_calls": _parse_json_safe(t.tool_calls_json, []),
            "model_id": t.model_id,
            "input_tokens": t.input_tokens or 0,
            "output_tokens": t.output_tokens or 0,
            "cost_usd": t.cost_usd or 0.0,
            "duration_ms": t.duration_ms or 0,
            "error_message": t.error_message,
            "created_at": t.created_at.isoformat() if t.created_at else None,
            "resolved_at": t.resolved_at.isoformat() if t.resolved_at else None,
        })
    return {"items": items, "total": len(items)}


@router.get("/messages")
def list_agent_messages(
    agent_key: Optional[str] = Query(None),
    limit: int = Query(80, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Yapısal görev devirleri (Structured Handoff) ve denetim kayıtları."""
    q = db.query(AgentMessage)
    if agent_key and agent_key != "all":
        q = q.filter((AgentMessage.from_agent == agent_key) | (AgentMessage.to_agent == agent_key))
    rows = q.order_by(desc(AgentMessage.id)).limit(limit).all()

    items = []
    for m in rows:
        fa = AGENT_PROFILES.get(m.from_agent, {"name": m.from_agent, "emoji": "🤖", "color": "#94a3b8"})
        ta = (
            {"name": "Can Murat (Siz)", "emoji": "⭐", "color": "#f8fafc"}
            if m.to_agent == "can_murat"
            else AGENT_PROFILES.get(m.to_agent, {"name": m.to_agent, "emoji": "🤖", "color": "#94a3b8"})
        )
        items.append({
            "id": m.id,
            "from_agent": m.from_agent,
            "from_name": fa["name"],
            "from_emoji": fa["emoji"],
            "from_color": fa["color"],
            "to_agent": m.to_agent,
            "to_name": ta["name"],
            "to_emoji": ta["emoji"],
            "to_color": ta["color"],
            "customer_id": m.customer_id,
            "task_id": m.task_id,
            "message_type": m.message_type,
            "message": m.message,
            "expected_output": m.expected_output,
            "input_reference": m.input_reference,
            "priority": m.priority or "medium",
            "handoff_status": m.handoff_status or "delivered",
            "created_at": m.created_at.isoformat() if m.created_at else None,
        })
    return {"items": items, "total": len(items)}


@router.post("/run-cycle")
def trigger_agent_cycle(
    payload: Optional[dict] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Tek ajan veya tüm ekip için Merkezi Orchestrator üzerinden gerçek tool tabanlı çalıştırma."""
    scope = (payload or {}).get("agent_key") or "all"
    return run_smart_scheduler_tick(db, force_scope=scope)


@router.post("/chains/run")
def run_agent_workflow_chain(
    payload: Optional[dict] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Uçtan uca satış hattı zinciri: Hakan -> Kaan -> Selin -> Emre -> Deniz -> Hakan."""
    body = payload or {}
    goal = (body.get("user_goal") or "").strip() or (
        "Amasya'da yeni nakliye firmaları bul, mevcut CRM ile karşılaştır, temiz kayıtları çıkar, "
        "satış potansiyellerini değerlendir ve uygun olanlar için VIP bağlantı taslakları hazırla."
    )
    return CentralAgentOrchestrator.run_workflow_chain(
        db=db,
        user_goal=goal,
        city=body.get("city"),
        sector=body.get("sector"),
        dry_run=bool(body.get("dry_run", False)),
    )


@router.post("/toggle-autonomous")
def toggle_autonomous_mode(
    payload: Optional[dict] = None,
    current_user=Depends(get_current_user),
):
    if payload and "enabled" in payload:
        AUTONOMOUS_STATE["enabled"] = bool(payload["enabled"])
    else:
        AUTONOMOUS_STATE["enabled"] = not AUTONOMOUS_STATE["enabled"]
    return {"autonomous": AUTONOMOUS_STATE}


@router.get("/schedules")
def list_agent_schedules(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    configs = ensure_schedule_configs(db)
    return {
        "cost_limit_usd": float(settings.AGENT_DAILY_COST_LIMIT_USD or 2.0),
        "today_cost_usd": get_today_ai_cost_usd(db),
        "items": [
            {
                "agent_key": c.agent_key,
                "name": AGENT_PROFILES.get(c.agent_key, {}).get("name", c.agent_key),
                "emoji": AGENT_PROFILES.get(c.agent_key, {}).get("emoji", "🤖"),
                "enabled": c.enabled,
                "trigger_mode": c.trigger_mode,
                "interval_minutes": c.interval_minutes,
                "run_hour_utc": c.run_hour_utc,
                "last_run_at": c.last_run_at.isoformat() if c.last_run_at else None,
            }
            for c in configs
        ],
    }


@router.put("/schedules/{agent_key}")
def update_agent_schedule(
    agent_key: str,
    payload: dict,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    ensure_schedule_configs(db)
    cfg = db.query(AgentScheduleConfig).filter(AgentScheduleConfig.agent_key == agent_key).first()
    if not cfg:
        raise HTTPException(status_code=404, detail="Ajan zamanlama kaydı bulunamadı.")
    if "enabled" in payload:
        cfg.enabled = bool(payload["enabled"])
    if "trigger_mode" in payload and payload["trigger_mode"] in ("daily", "interval", "event_only"):
        cfg.trigger_mode = payload["trigger_mode"]
    if "interval_minutes" in payload and payload["interval_minutes"] is not None:
        cfg.interval_minutes = max(10, min(1440, int(payload["interval_minutes"])))
    if "run_hour_utc" in payload:
        val = payload["run_hour_utc"]
        cfg.run_hour_utc = None if val in (None, "") else max(0, min(23, int(val)))
    db.commit()
    return {
        "agent_key": cfg.agent_key,
        "enabled": cfg.enabled,
        "trigger_mode": cfg.trigger_mode,
        "interval_minutes": cfg.interval_minutes,
        "run_hour_utc": cfg.run_hour_utc,
    }


@router.get("/test-center/scenarios")
def list_test_center_scenarios(current_user=Depends(get_current_user)):
    """8 ajan x 5 = 40 DRY-RUN test senaryosunu listeler."""
    return {
        "total": len(DRY_RUN_TEST_SUITE),
        "items": [
            {
                "test_id": s["id"],
                "agent_key": s["agent_key"],
                "agent_name": AGENT_PROFILES.get(s["agent_key"], {}).get("name", s["agent_key"]),
                "agent_emoji": AGENT_PROFILES.get(s["agent_key"], {}).get("emoji", "🤖"),
                "name": s["name"],
                "expected_tool": s["expected_tool"],
                "checks": s["checks"],
            }
            for s in DRY_RUN_TEST_SUITE
        ],
    }


@router.post("/test-center/run")
def run_test_center(
    payload: Optional[dict] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Seçilen ajan veya tüm 40 senaryo için DRY-RUN test çalıştırır (DB'ye yazmaz)."""
    agent_key = (payload or {}).get("agent_key") or "all"
    return run_dry_run_tests(db, agent_key=agent_key)


@router.post("/tasks/{task_id}/edit-approve")
def edit_and_approve_agent_task(
    task_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Onay ekranında 'DÜZENLE + ONAYLA' akışı: mesaj/özet güncellenip onaylanır."""
    task = db.query(AgentTask).filter(AgentTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Görev bulunamadı")
    pl = _parse_json_safe(task.payload_json, {})
    if payload.get("whatsapp_message") is not None:
        msg = str(payload["whatsapp_message"])
        pl["whatsapp_message"] = msg
        if "wa_message" in pl:
            pl["wa_message"] = msg
        if isinstance(pl.get("vip_drafts"), list) and pl["vip_drafts"]:
            pl["vip_drafts"][0]["whatsapp_message"] = msg
    if payload.get("summary") is not None:
        task.summary = str(payload["summary"])
    if payload.get("suggested_stage") is not None:
        pl["suggested_stage"] = str(payload["suggested_stage"]).strip().lower()
    task.payload_json = json.dumps(pl, ensure_ascii=False)
    db.commit()
    return approve_agent_task(task_id=task_id, payload=payload, db=db, current_user=current_user)


@router.post("/tasks/{task_id}/approve")
def approve_agent_task(
    task_id: int,
    payload: Optional[dict] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    task = db.query(AgentTask).filter(AgentTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Görev bulunamadı")
    task.status = "COMPLETED"
    task.resolved_at = datetime.utcnow()
    created_customer_id = task.customer_id

    if task.task_type == "whatsapp_pipeline_update":
        from app.modules.whatsapp.pipeline_agent import apply_tuna_pipeline_task
        pl = _parse_json_safe(task.payload_json, {})
        override_st = (payload or {}).get("override_stage") or (payload or {}).get("suggested_stage")
        applied_cid = apply_tuna_pipeline_task(
            db=db,
            task=task,
            payload=pl,
            override_stage=override_st,
            current_user_id=getattr(current_user, "id", None),
        )
        if applied_cid:
            created_customer_id = applied_cid
    elif task.task_type == "lead_discovery" and not task.customer_id:
        pl = _parse_json_safe(task.payload_json, {})
        d10 = clean_phone_10(task.phone)
        fmt_p = format_phone_tr(d10) if d10 else task.phone
        new_cust = Customer(
            company_name=(task.company_name or "Yeni Firma")[:490],
            city=task.city or "Samsun",
            address=pl.get("address"),
            phone=fmt_p,
            landline_phone=None if is_gsm_10(d10) else fmt_p,
            website=pl.get("website"),
            sector=(pl.get("sector") or "")[:190] or None,
            google_place_id=pl.get("google_place_id"),
            google_maps_url=pl.get("google_maps_url"),
            latitude=pl.get("latitude"),
            longitude=pl.get("longitude"),
            source="kaan_ai_discovery",
            sales_notes=f"[Kaan AI Keşif] {pl.get('search_query') or ''}",
            is_active=True,
            potential_score=65 if is_gsm_10(d10) else 45,
        )
        db.add(new_cust)
        db.flush()
        task.customer_id = new_cust.id
        created_customer_id = new_cust.id

    # Onay tek başına mesaj GÖNDERMEZ. Ön yüz WhatsApp'ı gerçekten açtıysa sent_via_whatsapp=true gelir;
    # müşteri yalnızca o durumda "VIP link gönderildi" işaretlenir / etkileşim kaydı açılır.
    sent_via_whatsapp = bool((payload or {}).get("sent_via_whatsapp"))
    if sent_via_whatsapp and task.customer_id:
        if task.task_type in VIP_LINK_TASK_TYPES:
            mark_vip_link_sent(
                db,
                task.customer_id,
                getattr(current_user, "id", None),
                note=f"[AI Ekip - {task.agent_key.title()}] Onaylandı; VIP link WhatsApp ile gönderildi.",
                status="sent",
            )
        elif task.task_type in WA_MESSAGE_TASK_LABELS:
            # VIP gönderim tarihini sıfırlamadan sadece temas kaydı aç
            db.add(CustomerInteraction(
                customer_id=task.customer_id,
                user_id=getattr(current_user, "id", None),
                interaction_type="whatsapp",
                notes=f"[AI Ekip - {task.agent_key.title()}] {WA_MESSAGE_TASK_LABELS[task.task_type]} WhatsApp ile gönderildi.",
            ))
            cust = db.query(Customer).filter(Customer.id == task.customer_id).first()
            if cust:
                cust.last_contact_date = date.today()

    db.add(AgentMessage(
        from_agent="hakan",
        to_agent=task.agent_key,
        customer_id=task.customer_id,
        task_id=task.id,
        message_type="audit_pass",
        message=f"✅ Can Murat onayladı: '{task.title}' işleme alındı.",
        handoff_status="approved",
        created_at=datetime.utcnow(),
    ))
    db.commit()
    return {"id": task.id, "status": task.status, "customer_id": created_customer_id}


@router.post("/tasks/{task_id}/reject")
def reject_agent_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    task = db.query(AgentTask).filter(AgentTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Görev bulunamadı")
    task.status = "CANCELLED"
    task.resolved_at = datetime.utcnow()
    db.add(AgentMessage(
        from_agent="hakan",
        to_agent=task.agent_key,
        customer_id=task.customer_id,
        task_id=task.id,
        message_type="audit_block",
        message=f"❌ Can Murat reddetti: '{task.title}'.",
        handoff_status="rejected",
        created_at=datetime.utcnow(),
    ))
    db.commit()
    return {"id": task.id, "status": task.status}


# ── Reklam videoları için tonlamalı spiker sesi (Gemini TTS) ──────────────────
# Anahtar sunucuda kalır; istemci sadece metni gönderir, WAV (24 kHz mono) alır.
TTS_DEFAULT_MODEL = "gemini-2.5-flash-preview-tts"
TTS_DEFAULT_STYLE = (
    "Aşağıdaki cümleyi bir IVECO ticari araç reklamı için Türkçe seslendir. "
    "Doğal, sıcak ve güven veren bir erkek sesi kullan; abartılı spiker tonu olmasın. "
    "Anlamlı kelimeleri hafifçe vurgula, cümle sonunu kendinden emin bitir. "
    "Sadece cümleyi oku, başka bir şey söyleme:\n"
)


@router.post("/tts")
def synthesize_ad_voice(body: dict, current_user=Depends(get_current_user)):
    import base64
    import re
    import struct
    import httpx

    text = str(body.get("text") or "").strip()
    if not text or len(text) > 400:
        raise HTTPException(status_code=400, detail="Metin 1-400 karakter olmalı")
    style = str(body.get("style") or TTS_DEFAULT_STYLE)[:800]
    voice = str(body.get("voice") or "Charon")
    model = str(body.get("model") or TTS_DEFAULT_MODEL)
    if not re.fullmatch(r"[A-Za-z]{3,20}", voice) or not re.fullmatch(r"gemini-[\w.-]{3,60}", model):
        raise HTTPException(status_code=400, detail="Geçersiz ses veya model adı")
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY sunucuda tanımlı değil")

    payload = {
        "contents": [{"parts": [{"text": style + text}]}],
        "generationConfig": {
            "responseModalities": ["AUDIO"],
            "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}},
        },
    }
    try:
        r = httpx.post(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            json=payload, headers={"x-goog-api-key": api_key}, timeout=90,
        )
    except httpx.HTTPError as e:
        raise HTTPException(status_code=502, detail=f"Gemini'ye ulaşılamadı: {type(e).__name__}")
    if r.status_code != 200:
        raise HTTPException(status_code=502, detail=f"Gemini TTS hata {r.status_code}: {r.text[:300]}")
    try:
        pcm = base64.b64decode(r.json()["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
    except Exception:
        raise HTTPException(status_code=502, detail="Gemini ses döndürmedi")
    rate = 24000
    wav = (b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVEfmt "
           + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16)
           + b"data" + struct.pack("<I", len(pcm)) + pcm)
    return {"audio_b64": base64.b64encode(wav).decode(), "sample_rate": rate, "model": model, "voice": voice}
