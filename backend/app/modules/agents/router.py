"""
8 Agentlık IVECO ERC AI Satış Ekibi REST API.
"""

from datetime import datetime
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.core.database import get_db
from app.modules.auth.router import get_current_user
from app.modules.agents.models import AgentTask, AgentMessage, AgentRunLog
from app.modules.agents.engine import (
    AGENT_ROSTER,
    AGENT_MAP,
    AUTONOMOUS_STATE,
    run_agent_cycle,
)
from app.modules.crm.models import Customer
from app.modules.crm.vip_outreach_service import mark_vip_link_sent, clean_phone_10, is_gsm_10, format_phone_tr

router = APIRouter(prefix="/api/agents", tags=["AI Satış Ekibi (8 Agent)"])


@router.get("/overview")
def get_agents_overview(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """8 agentın canlı durumu, bekleyen görev sayıları, otonom mod ve son çalışma özetini döner."""
    pending_tasks = db.query(AgentTask).filter(AgentTask.status == "pending_approval").all()
    approved_today = db.query(AgentTask).filter(
        AgentTask.status == "approved",
        AgentTask.resolved_at >= datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0),
    ).count()

    by_agent_pending = {}
    for t in pending_tasks:
        by_agent_pending[t.agent_key] = by_agent_pending.get(t.agent_key, 0) + 1

    last_run = db.query(AgentRunLog).order_by(desc(AgentRunLog.id)).first()
    recent_runs = db.query(AgentRunLog).order_by(desc(AgentRunLog.id)).limit(8).all()

    agents = []
    for a in AGENT_ROSTER:
        last_msg = db.query(AgentMessage).filter(AgentMessage.from_agent == a["key"]).order_by(desc(AgentMessage.id)).first()
        agents.append({
            **a,
            "pending_count": by_agent_pending.get(a["key"], 0),
            "last_message": last_msg.message if last_msg else None,
            "last_active_at": last_msg.created_at.isoformat() if last_msg else None,
        })

    return {
        "autonomous": {
            **AUTONOMOUS_STATE,
            "last_run_at": last_run.finished_at.isoformat() if (last_run and last_run.finished_at) else AUTONOMOUS_STATE.get("last_run_at"),
            "last_run_summary": last_run.summary if last_run else None,
        },
        "stats": {
            "pending_approval": len(pending_tasks),
            "critical_pending": sum(1 for t in pending_tasks if t.priority == "critical"),
            "high_pending": sum(1 for t in pending_tasks if t.priority == "high"),
            "approved_today": approved_today,
            "total_messages": db.query(AgentMessage).count(),
        },
        "agents": agents,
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
        q = q.filter(AgentTask.status == status)
    if agent_key and agent_key != "all":
        q = q.filter(AgentTask.agent_key == agent_key)
    if priority and priority != "all":
        q = q.filter(AgentTask.priority == priority)

    rows = q.order_by(desc(AgentTask.id)).limit(limit).all()
    TASK_PRIORITY_ORDER = {
        "lead_discovery": 1,
        "hot_intent_followup": 2,
        "tradein_finance_pack": 3,
        "vip_outreach_ready": 4,
        "fleet_renewal": 5,
        "proforma_draft": 6,
    }
    PRIO_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    rows.sort(key=lambda t: (
        0 if t.priority == "critical" else 1,
        TASK_PRIORITY_ORDER.get(t.task_type, 9),
        PRIO_RANK.get(t.priority, 5),
        -t.id,
    ))
    items = []
    for t in rows:
        try:
            payload = json.loads(t.payload_json or "{}")
        except Exception:
            payload = {}
        a_info = AGENT_MAP.get(t.agent_key, {})
        items.append({
            "id": t.id,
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
            "audited_by_manager": t.audited_by_manager,
            "audit_note": t.audit_note,
            "title": t.title,
            "summary": t.summary,
            "payload": payload,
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
    """Agentlar arası canlı iletişim ve görev paslaşma akışını döner."""
    q = db.query(AgentMessage)
    if agent_key and agent_key != "all":
        q = q.filter((AgentMessage.from_agent == agent_key) | (AgentMessage.to_agent == agent_key))
    rows = q.order_by(desc(AgentMessage.id)).limit(limit).all()

    items = []
    for m in rows:
        fa = AGENT_MAP.get(m.from_agent, {"name": m.from_agent, "emoji": "🤖", "color": "#94a3b8"})
        ta = (
            {"name": "Can Murat (Siz)", "emoji": "⭐", "color": "#f8fafc"}
            if m.to_agent == "can_murat"
            else AGENT_MAP.get(m.to_agent, {"name": m.to_agent, "emoji": "🤖", "color": "#94a3b8"})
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
            "created_at": m.created_at.isoformat() if m.created_at else None,
        })
    return {"items": items, "total": len(items)}


@router.post("/run-cycle")
def trigger_agent_cycle(
    payload: Optional[dict] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    scope = (payload or {}).get("agent_key") or "all"
    return run_agent_cycle(db, trigger_type="manual", agent_scope=scope)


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
    task.status = "approved"
    task.resolved_at = datetime.utcnow()
    created_customer_id = task.customer_id

    # 1. Kaan'ın bulduğu yeni firmayı onayla -> GERÇEKTEN CRM'e yeni müşteri olarak ekle!
    if task.task_type == "lead_discovery" and not task.customer_id:
        try:
            pl = json.loads(task.payload_json or "{}")
        except Exception:
            pl = {}
        d10 = clean_phone_10(task.phone)
        fmt_p = format_phone_tr(d10) if d10 else task.phone
        new_cust = Customer(
            company_name=(task.company_name or "Yeni Firma")[:490],
            city=task.city or "Samsun",
            address=pl.get("address"),
            phone=fmt_p if is_gsm_10(d10) else fmt_p,
            landline_phone=None if is_gsm_10(d10) else fmt_p,
            website=pl.get("website"),
            sector=(pl.get("sector") or "")[:190] or None,
            google_place_id=pl.get("google_place_id"),
            google_maps_url=pl.get("google_maps_url"),
            latitude=pl.get("latitude"),
            longitude=pl.get("longitude"),
            source="kaan_ai_discovery",
            sales_notes=f"[Kaan AI Keşif] {pl.get('search_query') or ''} — Önerilen Araç: {pl.get('vehicle_label') or ''}",
            is_active=True,
            potential_score=65 if is_gsm_10(d10) else 45,
        )
        db.add(new_cust)
        db.flush()
        task.customer_id = new_cust.id
        created_customer_id = new_cust.id
        db.add(AgentMessage(
            from_agent="selin",
            to_agent="deniz",
            customer_id=new_cust.id,
            task_id=task.id,
            message_type="handoff",
            message=f"✅ Kaan'ın bulduğu '{new_cust.company_name}' ({new_cust.city}) CRM'e eklendi! {'GSM mevcut — VIP link sırasına alabilirsin.' if is_gsm_10(d10) else 'Sabit hatlı — aranıp GSM istenecek.'}",
            created_at=datetime.utcnow(),
        ))

    # 2. VIP gönderim / takip göreviyse canlı CRM'de otomatik "VIP Atıldı" işaretle!
    if task.task_type in ("vip_outreach_ready", "fleet_renewal") and task.customer_id:
        mark_vip_link_sent(
            db,
            task.customer_id,
            getattr(current_user, "id", None),
            note=f"[AI Ekip - {task.agent_key.title()}] Onaylandı ve WhatsApp ile gönderildi.",
            status="sent",
        )

    db.add(AgentMessage(
        from_agent="hakan",
        to_agent=task.agent_key,
        customer_id=task.customer_id,
        task_id=task.id,
        message_type="audit_pass",
        message=f"✅ Can Murat onayladı: '{task.title}' işleme alındı.",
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
    task.status = "rejected"
    task.resolved_at = datetime.utcnow()
    db.commit()
    return {"id": task.id, "status": task.status}
