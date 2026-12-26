"""
Merkezi Agent Orchestrator, Yapısal Görev Devri (Handoff), Akıllı Zamanlayıcı
ve 8 Ajan x 5 Senaryo (40 Test) DRY-RUN Agent Test Merkezi.
"""

from datetime import datetime, timedelta
import hashlib
import json
from typing import Dict, Any, List, Optional

from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from app.core.config import settings
from app.modules.agents.models import AgentTask, AgentMessage, AgentRunLog, AgentScheduleConfig
from app.modules.agents.prompts import AGENT_PROFILES
from app.modules.agents.gemini_client import run_agent_with_gemini
from app.modules.crm.models import Customer
from app.modules.discovery.models import DiscoveredCompany, WebIntentSignal


# ── 1. YARDIMCI FONKSİYONLAR ─────────────────────────────────────────────────

def compute_data_fingerprint(db: Session) -> str:
    """CRM, Niyet Radarı ve Keşif havuzu için hafif değişiklik parmak izi."""
    c_cnt = db.query(func.count(Customer.id)).scalar() or 0
    c_max = db.query(func.max(Customer.id)).scalar() or 0
    s_cnt = db.query(func.count(WebIntentSignal.id)).scalar() or 0
    s_max = db.query(func.max(WebIntentSignal.id)).scalar() or 0
    d_cnt = db.query(func.count(DiscoveredCompany.id)).scalar() or 0
    d_max = db.query(func.max(DiscoveredCompany.id)).scalar() or 0
    raw = f"c:{c_cnt}:{c_max}|s:{s_cnt}:{s_max}|d:{d_cnt}:{d_max}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:16]


def get_today_ai_cost_usd(db: Session) -> float:
    start_of_day = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    total = (
        db.query(func.coalesce(func.sum(AgentTask.cost_usd), 0.0))
        .filter(AgentTask.created_at >= start_of_day)
        .scalar()
    )
    return round(float(total or 0.0), 6)


def ensure_schedule_configs(db: Session) -> List[AgentScheduleConfig]:
    """8 ajan için varsayılan zamanlama ayarlarını yoksa oluşturur."""
    existing = {r.agent_key: r for r in db.query(AgentScheduleConfig).all()}
    created = False
    for key, prof in AGENT_PROFILES.items():
        if key not in existing:
            ds = prof.get("default_schedule") or {}
            row = AgentScheduleConfig(
                agent_key=key,
                enabled=True,
                trigger_mode=ds.get("trigger_mode", "interval"),
                interval_minutes=int(ds.get("interval_minutes", 60)),
                run_hour_utc=ds.get("run_hour_utc"),
            )
            db.add(row)
            existing[key] = row
            created = True
    if created:
        db.commit()

    # Tek seferlik: Deniz "sadece olay" modundan her sabah 10 VIP paketine alınır (kullanıcı sonra değiştirebilir)
    marker = db.query(AgentRunLog.id).filter(
        AgentRunLog.trigger_type == "migration",
        AgentRunLog.agent_scope == "deniz_daily_v1",
    ).first()
    if not marker:
        dn = existing.get("deniz")
        if dn is not None and dn.trigger_mode == "event_only":
            dn.trigger_mode = "daily"
            dn.interval_minutes = 1440
            dn.run_hour_utc = 5
        now = datetime.utcnow()
        db.add(AgentRunLog(
            trigger_type="migration", agent_scope="deniz_daily_v1", tasks_created=0, messages_logged=0,
            summary="Deniz her sabah 08:00'de 10 VIP paketi hazırlayacak şekilde ayarlandı.",
            started_at=now, finished_at=now,
        ))
        db.commit()
    return [existing[k] for k in AGENT_PROFILES.keys() if k in existing]


# ── 2. MERKEZİ AGENT ORCHESTRATOR ────────────────────────────────────────────

class CentralAgentOrchestrator:
    """
    Tüm ajan görevlerini tek noktadan oluşturur, çalıştırır, doğrular,
    idempotency kontrolü yapar ve yapısal görev devirlerini (handoff) yönetir.
    """

    @staticmethod
    def handoff_task(
        db: Session,
        from_agent: str,
        to_agent: str,
        parent_task_id: Optional[int],
        description: str,
        input_reference: str,
        expected_output: str,
        priority: str = "medium",
        customer_id: Optional[int] = None,
        dry_run: bool = False,
    ) -> Dict[str, Any]:
        handoff_record = {
            "task_id": parent_task_id,
            "from_agent": from_agent,
            "to_agent": to_agent,
            "task_description": description,
            "input_reference": input_reference,
            "expected_output": expected_output,
            "priority": priority,
            "status": "delivered",
            "created_at": datetime.utcnow().isoformat(),
        }
        if not dry_run:
            msg = AgentMessage(
                from_agent=from_agent,
                to_agent=to_agent,
                customer_id=customer_id,
                task_id=parent_task_id,
                message_type="handoff",
                message=description,
                expected_output=expected_output,
                input_reference=input_reference,
                priority=priority,
                handoff_status="delivered",
            )
            db.add(msg)
            db.commit()
            handoff_record["message_id"] = msg.id
        return handoff_record

    @staticmethod
    def create_and_run_task(
        db: Session,
        agent_key: str,
        task_type: str,
        title: str,
        instruction: str,
        input_data: Optional[Dict[str, Any]] = None,
        parent_task_id: Optional[int] = None,
        idempotency_key: Optional[str] = None,
        priority: str = "medium",
        risk_level: str = "low",
        dry_run: bool = False,
        max_retries: int = 1,
    ) -> Dict[str, Any]:
        """
        Tek bir ajan görevini tam yaşam döngüsüyle çalıştırır:
        QUEUED -> RUNNING -> (RETRYING) -> WAITING_FOR_APPROVAL | COMPLETED | FAILED
        """
        inp = input_data or {}

        # 1. Idempotency kontrolü (aynı görev tekrar oluşturulmasın)
        if idempotency_key and not dry_run:
            existing = (
                db.query(AgentTask)
                .filter(
                    AgentTask.idempotency_key == idempotency_key,
                    AgentTask.status.in_(["COMPLETED", "WAITING_FOR_APPROVAL", "RUNNING"]),
                )
                .order_by(desc(AgentTask.id))
                .first()
            )
            if existing:
                return {
                    "skipped_idempotent": True,
                    "task_id": existing.id,
                    "agent_key": existing.agent_key,
                    "status": existing.status,
                    "summary": existing.summary,
                    "structured_output": json.loads(existing.output_data_json) if existing.output_data_json else {},
                    "tool_calls": json.loads(existing.tool_calls_json) if existing.tool_calls_json else [],
                    "evidence": json.loads(existing.evidence_json) if existing.evidence_json else [],
                    "payload": json.loads(existing.payload_json) if existing.payload_json else {},
                }

        task_row: Optional[AgentTask] = None
        if not dry_run:
            task_row = AgentTask(
                parent_task_id=parent_task_id,
                idempotency_key=idempotency_key,
                agent_key=agent_key,
                target_agent_key="can_murat",
                customer_id=inp.get("customer_id"),
                company_name=inp.get("company_name"),
                city=inp.get("city"),
                task_type=task_type,
                priority=priority,
                status="QUEUED",
                risk_level=risk_level,
                title=title[:480],
                input_data_json=json.dumps(inp, ensure_ascii=False),
            )
            db.add(task_row)
            db.commit()
            db.refresh(task_row)

        task_id_str = str(task_row.id) if task_row else f"dry_{agent_key}_{int(datetime.utcnow().timestamp())}"
        t0 = datetime.utcnow()

        if task_row:
            task_row.status = "RUNNING"
            task_row.started_at = t0
            db.commit()

        # 2. Gemini Neon Function Calling + Retry
        attempt = 0
        run_res: Dict[str, Any] = {}
        while attempt <= max_retries:
            run_res = run_agent_with_gemini(
                db=db,
                agent_key=agent_key,
                task_id=task_id_str,
                instruction=instruction,
                input_data=inp,
                dry_run=dry_run,
            )
            if run_res.get("ok"):
                break
            # Tool'lar zaten çalıştıysa yeniden deneme mükerrer kayıt/taslak üretir: deneme yapma
            if any(tc.get("ok") for tc in (run_res.get("tool_calls_log") or [])):
                break
            attempt += 1
            if task_row and attempt <= max_retries:
                task_row.status = "RETRYING"
                task_row.retry_count = attempt
                db.commit()

        dur_ms = int((datetime.utcnow() - t0).total_seconds() * 1000)
        structured = run_res.get("structured_output") or {}
        tool_calls = run_res.get("tool_calls_log") or []
        evidence = structured.get("evidence") or []
        payload = run_res.get("payload") or {}
        approval_req = bool(structured.get("approval_required", False))

        # 3. Durum haritalama (Boş/tool'suz görev COMPLETED olamaz!)
        has_real_tool = any(tc.get("ok") for tc in tool_calls)
        if run_res.get("ok") and has_real_tool:
            final_status = "WAITING_FOR_APPROVAL" if approval_req else "COMPLETED"
        else:
            final_status = "FAILED"

        # Risk seviyesi otomatik yükseltme
        computed_risk = risk_level
        if approval_req and agent_key in ("deniz", "buse", "selin"):
            computed_risk = "medium"

        err_msg = None
        if final_status == "FAILED":
            errs = structured.get("errors") or []
            err_msg = "; ".join(errs) if errs else (run_res.get("llm_error_message") or "Görev doğrulanamadı.")
        elif run_res.get("llm_error_code"):
            # Fallback modunda şeffaf bilgi
            err_msg = f"[{run_res['llm_error_code']}] {run_res.get('llm_error_message') or ''}"

        # Müşteri bilgilerini payload'dan zenginleştir (onay ekranı için)
        company_name = inp.get("company_name")
        city = inp.get("city")
        phone = None
        if isinstance(payload, dict):
            vip_drafts = payload.get("vip_drafts") or []
            if vip_drafts and isinstance(vip_drafts[0], dict):
                company_name = company_name or vip_drafts[0].get("company_name")
                city = city or vip_drafts[0].get("city")
                phone = vip_drafts[0].get("phone")
                # Geriye uyumlu WhatsApp onay payload'ı
                payload.setdefault("whatsapp_message", vip_drafts[0].get("whatsapp_message"))
                payload.setdefault("vip_url", vip_drafts[0].get("vip_url"))
                payload.setdefault("recommended_action", "Onaylanırsa VIP WhatsApp mesajı gönderime açılır")

        if task_row:
            task_row.status = final_status
            task_row.approval_required = approval_req
            task_row.risk_level = computed_risk
            task_row.summary = structured.get("summary") or title
            task_row.company_name = company_name or task_row.company_name
            task_row.city = city or task_row.city
            task_row.phone = phone or task_row.phone
            task_row.target_agent_key = structured.get("next_agent") or "can_murat"
            task_row.output_data_json = json.dumps(structured, ensure_ascii=False)
            task_row.evidence_json = json.dumps(evidence, ensure_ascii=False)
            task_row.tool_calls_json = json.dumps(tool_calls, ensure_ascii=False)
            task_row.payload_json = json.dumps(payload, ensure_ascii=False)
            task_row.model_id = run_res.get("model_id")
            task_row.input_tokens = int(run_res.get("input_tokens") or 0)
            task_row.output_tokens = int(run_res.get("output_tokens") or 0)
            task_row.cost_usd = float(run_res.get("cost_usd") or 0.0)
            task_row.duration_ms = dur_ms
            task_row.error_message = err_msg[:800] if err_msg else None
            if final_status == "COMPLETED":
                task_row.resolved_at = datetime.utcnow()
            db.commit()
            db.refresh(task_row)

        return {
            "skipped_idempotent": False,
            "task_id": task_row.id if task_row else task_id_str,
            "parent_task_id": parent_task_id,
            "agent_key": agent_key,
            "status": final_status,
            "approval_required": approval_req,
            "risk_level": computed_risk,
            "mode": run_res.get("mode"),
            "llm_error_code": run_res.get("llm_error_code"),
            "model_id": run_res.get("model_id"),
            "input_tokens": int(run_res.get("input_tokens") or 0),
            "output_tokens": int(run_res.get("output_tokens") or 0),
            "cost_usd": float(run_res.get("cost_usd") or 0.0),
            "duration_ms": dur_ms,
            "summary": structured.get("summary") or title,
            "structured_output": structured,
            "tool_calls": tool_calls,
            "evidence": evidence,
            "payload": payload,
            "error_message": err_msg,
        }

    @classmethod
    def run_workflow_chain(
        cls,
        db: Session,
        user_goal: str,
        city: Optional[str] = None,
        sector: Optional[str] = None,
        dry_run: bool = False,
    ) -> Dict[str, Any]:
        """
        Uçtan Uca Kabul Testi & Zincir Orkestrasyonu:
        1. Hakan (Planla & Dağıt)
        2. Kaan (Gerçek kaynaklardan keşif yap)
        3. Selin (CRM ile karşılaştır, duplicate ayır, temiz kayıt çıkar)
        4. Emre (Satış potansiyelini puanla)
        5. Deniz (Uygun olanlar için VIP bağlantı + WA taslağı hazırla -> WAITING_FOR_APPROVAL)
        6. Hakan (Tüm zinciri DB'den denetle ve final raporu üret)
        """
        # Hedef cümleden şehir/sektör çıkarımı
        goal_low = (user_goal or "").lower()
        detected_city = city
        if not detected_city:
            for il in ("Amasya", "Samsun", "Ordu", "Sinop", "Çorum", "Tokat", "Giresun", "Trabzon", "Rize"):
                if il.lower() in goal_low or il.lower().replace("ç", "c").replace("ö", "o").replace("ü", "u") in goal_low:
                    detected_city = il
                    break
        detected_city = detected_city or "Amasya"

        detected_sector = sector
        if not detected_sector:
            for sec in ("nakliye", "lojistik", "hafriyat", "inşaat", "beton", "gıda", "tarım", "sanayi"):
                if sec in goal_low:
                    detected_sector = sec
                    break
        detected_sector = detected_sector or "nakliye"

        chain_started = datetime.utcnow()
        steps: List[Dict[str, Any]] = []
        handoffs: List[Dict[str, Any]] = []

        # Adım 1: Hakan kök görev oluşturur (Planlama & Dağıtım)
        root_task_id: Optional[int] = None
        if not dry_run:
            root = AgentTask(
                agent_key="hakan",
                target_agent_key="kaan",
                city=detected_city,
                task_type="chain_orchestration",
                priority="high",
                status="RUNNING",
                title=f"Zincir Görev: {detected_city} / {detected_sector} Satış Hattı",
                summary=user_goal,
                input_data_json=json.dumps({"user_goal": user_goal, "city": detected_city, "sector": detected_sector}, ensure_ascii=False),
                started_at=chain_started,
            )
            db.add(root)
            db.commit()
            db.refresh(root)
            root_task_id = root.id

        handoffs.append(
            cls.handoff_task(
                db=db,
                from_agent="hakan",
                to_agent="kaan",
                parent_task_id=root_task_id,
                description=f"{detected_city} ilinde '{detected_sector}' sektöründe potansiyel firmaları keşfet ve CRM ile karşılaştır.",
                input_reference=f"goal://{detected_city}/{detected_sector}",
                expected_output="Gerçek kaynaklı aday firmalar ve yeni discovery kayıtları",
                priority="high",
                dry_run=dry_run,
            )
        )

        # Adım 2: KAAN (Keşif)
        kaan_res = cls.create_and_run_task(
            db=db,
            agent_key="kaan",
            task_type="market_discovery",
            title=f"Kaan Keşif: {detected_city} {detected_sector} firmaları",
            instruction=f"{detected_city} ilindeki {detected_sector} firmalarını gerçek kaynaklardan tara ve CRM ile karşılaştır.",
            input_data={"city": detected_city, "sector": detected_sector, "limit": 10},
            parent_task_id=root_task_id,
            priority="high",
            dry_run=dry_run,
        )
        steps.append({"step": 1, "agent": "kaan", "role": "Keşif", **kaan_res})

        kaan_payload = kaan_res.get("payload") or {}
        discovered_names = [
            c.get("company_name")
            for c in (kaan_payload.get("candidates") or [])
            if isinstance(c, dict) and c.get("company_name")
        ]

        handoffs.append(
            cls.handoff_task(
                db=db,
                from_agent="kaan",
                to_agent="selin",
                parent_task_id=root_task_id,
                description=f"Kaan {len(discovered_names)} firma adayı buldu. Duplicate kontrolü, telefon standardizasyonu ve temiz kayıt ayrımı yap.",
                input_reference=f"task://{kaan_res.get('task_id')}",
                expected_output="Duplicate birleştirme önerileri (silmeden) + temiz kayıt listesi",
                priority="high",
                dry_run=dry_run,
            )
        )

        # Adım 3: SELİN (Veri Kalite & Duplicate)
        selin_res = cls.create_and_run_task(
            db=db,
            agent_key="selin",
            task_type="data_quality_dedup",
            title=f"Selin Veri Kalite: {detected_city} duplicate & temiz kayıt",
            instruction=f"{detected_city} kayıtlarını standardize et, duplicate önerilerini ayır ve temiz kayıtları çıkar.",
            input_data={"city": detected_city, "candidate_names": discovered_names[:15], "limit": 20},
            parent_task_id=root_task_id,
            priority="high",
            dry_run=dry_run,
        )
        steps.append({"step": 2, "agent": "selin", "role": "Veri Kalite & Dedup", **selin_res})

        clean_cnt = len((selin_res.get("payload") or {}).get("clean_verified_records") or [])
        handoffs.append(
            cls.handoff_task(
                db=db,
                from_agent="selin",
                to_agent="emre",
                parent_task_id=root_task_id,
                description=f"Selin {clean_cnt} temiz kayıt çıkardı. {detected_city} için satış fırsat skoru oluştur ve doğrulanmış talepleri ayır.",
                input_reference=f"task://{selin_res.get('task_id')}",
                expected_output="Açıklanabilir satış fırsat skoru + hedef müşteri listesi",
                priority="high",
                dry_run=dry_run,
            )
        )

        # Adım 4: EMRE (Satış Potansiyeli Skorlama)
        emre_res = cls.create_and_run_task(
            db=db,
            agent_key="emre",
            task_type="opportunity_scoring",
            title=f"Emre Fırsat Skorlama: {detected_city} satış potansiyeli",
            instruction=f"{detected_city} bölgesindeki CRM müşterilerini ve canlı niyet sinyallerini puanla.",
            input_data={"city": detected_city, "inactive_days": 30, "limit": 8},
            parent_task_id=root_task_id,
            priority="high",
            dry_run=dry_run,
        )
        steps.append({"step": 3, "agent": "emre", "role": "Fırsat Skorlama", **emre_res})

        emre_payload = emre_res.get("payload") or {}
        top_targets = []
        for item in (emre_payload.get("verified_demands") or []) + (emre_payload.get("estimated_potentials") or []):
            if item.get("customer_id"):
                top_targets.append({
                    "customer_id": item["customer_id"],
                    "company_name": item.get("company_name"),
                    "model": "sway" if detected_sector in ("nakliye", "lojistik") else "daily35",
                })
            if len(top_targets) >= 3:
                break

        handoffs.append(
            cls.handoff_task(
                db=db,
                from_agent="emre",
                to_agent="deniz",
                parent_task_id=root_task_id,
                description=f"Emre {len(top_targets)} yüksek potansiyelli müşteri seçti. Gerçek kampanya ile VIP bağlantı ve WA taslağı hazırla.",
                input_reference=f"task://{emre_res.get('task_id')}",
                expected_output="Onay bekleyen müşteri bazlı VIP link ve WhatsApp taslakları",
                priority="high",
                dry_run=dry_run,
            )
        )

        # Adım 5: DENİZ (VIP Bağlantı & Kampanya Taslağı — Onay Gerektirir)
        deniz_res = cls.create_and_run_task(
            db=db,
            agent_key="deniz",
            task_type="vip_link_campaign_draft",
            title=f"Deniz VIP Taslak: {detected_city} ({len(top_targets)} firma)",
            instruction=f"Seçilen {detected_city} müşterileri için gerçek kampanya verisiyle VIP bağlantı ve WhatsApp taslağı hazırla.",
            input_data={
                "city": detected_city,
                "model": "sway" if detected_sector in ("nakliye", "lojistik") else "daily35",
                "targets": top_targets,
            },
            parent_task_id=root_task_id,
            priority="high",
            risk_level="medium",
            dry_run=dry_run,
        )
        steps.append({"step": 4, "agent": "deniz", "role": "VIP Bağlantı Taslağı", **deniz_res})

        handoffs.append(
            cls.handoff_task(
                db=db,
                from_agent="deniz",
                to_agent="hakan",
                parent_task_id=root_task_id,
                description="Deniz VIP taslaklarını onaya sundu. Tüm zincirin DB kanıtlarını ve tool çıktılarını denetle.",
                input_reference=f"task://{deniz_res.get('task_id')}",
                expected_output="Doğrulanmış final denetim raporu",
                priority="high",
                dry_run=dry_run,
            )
        )

        # Adım 6: HAKAN (Gerçek DB Denetimi & Final Rapor)
        hakan_res = cls.create_and_run_task(
            db=db,
            agent_key="hakan",
            task_type="chain_db_audit",
            title=f"Hakan Final Denetim: {detected_city} Zinciri",
            instruction="Zincirdeki tüm görevleri veritabanından kanıtlarıyla doğrula ve yönetici özetini çıkar.",
            input_data={"parent_task_id": root_task_id, "hours": 24},
            parent_task_id=root_task_id,
            priority="high",
            dry_run=dry_run,
        )
        steps.append({"step": 5, "agent": "hakan", "role": "Denetim & Final Rapor", **hakan_res})

        total_dur_ms = int((datetime.utcnow() - chain_started).total_seconds() * 1000)
        total_cost = round(sum(float(s.get("cost_usd") or 0.0) for s in steps), 6)
        total_tools = sum(len(s.get("tool_calls") or []) for s in steps)

        if root_task_id and not dry_run:
            root_row = db.query(AgentTask).filter(AgentTask.id == root_task_id).first()
            if root_row:
                root_row.status = "COMPLETED"
                root_row.audited_by_manager = True
                root_row.duration_ms = total_dur_ms
                root_row.cost_usd = total_cost
                root_row.summary = (
                    f"{detected_city}/{detected_sector} zinciri tamamlandı: 5 adım, {total_tools} gerçek tool çağrısı, "
                    f"{len(handoffs)} yapısal görev devri."
                )
                root_row.resolved_at = datetime.utcnow()
                db.commit()

            run_log = AgentRunLog(
                trigger_type="chain",
                agent_scope=f"chain:{detected_city}:{detected_sector}",
                tasks_created=len(steps) + 1,
                messages_logged=len(handoffs),
                summary=f"Zincir tamamlandı ({detected_city}/{detected_sector}) — {total_tools} tool çağrısı.",
                started_at=chain_started,
                finished_at=datetime.utcnow(),
            )
            db.add(run_log)
            db.commit()

        return {
            "ok": all(s.get("status") in ("COMPLETED", "WAITING_FOR_APPROVAL") for s in steps),
            "dry_run": dry_run,
            "root_task_id": root_task_id,
            "user_goal": user_goal,
            "city": detected_city,
            "sector": detected_sector,
            "total_steps": len(steps),
            "total_handoffs": len(handoffs),
            "total_tool_calls": total_tools,
            "total_cost_usd": total_cost,
            "total_duration_ms": total_dur_ms,
            "steps": steps,
            "handoffs": handoffs,
        }


# ── 3. AKILLI ZAMANLAYICI (SMART PER-AGENT SCHEDULER) ────────────────────────

def _run_tuna_pending_events(db: Session) -> Dict[str, Any]:
    """Tuna: henüz göreve dönüşmemiş bekleyen WhatsApp olayları varsa kontrol eder (sahte örnek üretmez)."""
    from app.modules.whatsapp.models import WhatsAppInboundEvent
    pending = (
        db.query(WhatsAppInboundEvent)
        .filter(
            WhatsAppInboundEvent.processing_status == "analyzed",
            WhatsAppInboundEvent.agent_task_id == None,  # noqa: E711
        )
        .count()
    )
    return {"tasks": pending}


def _real_data_runners() -> Dict[str, Any]:
    """Örnek (demo) girdi yerine gerçek CRM / sinyal verisiyle görev üreten kurallar."""
    from app.modules.agents.engine import run_deniz, run_kerem, run_buse
    return {"deniz": run_deniz, "kerem": run_kerem, "buse": run_buse, "tuna": _run_tuna_pending_events}


def _scheduled_rule_runners() -> Dict[str, Any]:
    """
    Otomatik (zamanlanmış) modda Gemini rapor görevi YAZILMAZ; sadece aksiyon üreten kurallar çalışır.
    Raporların yerini her sabah tek bir özet alır (build_daily_brief).
    """
    from app.modules.agents.engine import run_emre, run_merve, run_hakan, run_deniz
    return {
        "emre": run_emre,                                # sıcak portal hareketi -> onay kutusu + bildirim
        "merve": run_merve,                              # 48 saat açılmayan VIP linke takip mesajı
        "hakan": run_hakan,                              # arşiv, hatırlatma, çift gönderim kalkanı
        "deniz": lambda db: run_deniz(db, batch_limit=10),  # her sabah 10 VIP paketi
    }


def _followup_runners() -> Dict[str, Any]:
    """Rapor görevine EK olarak çalışan gerçek iş kuralları."""
    from app.modules.agents.engine import run_emre, run_merve, run_hakan
    return {
        "emre": run_emre,    # sıcak portal hareketlerinden takip görevi (anlık tetiklemeyi kaçıranlar için)
        "merve": run_merve,  # 48 saat açılmayan VIP linklere takip mesajı
        "hakan": run_hakan,  # 7 günü geçen bekleyenleri arşivle + çift VIP gönderimini engelle
    }


def run_smart_scheduler_tick(db: Session, force_scope: Optional[str] = None) -> Dict[str, Any]:
    """
    Her 15 dakikada tüm 8 ajanı körü körüne çalıştırmak YERİNE:
    - Ajan bazlı zamanlama (daily / interval / event_only) uygular
    - Veri parmak izi değişmemişse gereksiz çalışmayı atlar
    - Günlük AI maliyet limitini aşarsa durur
    """
    configs = ensure_schedule_configs(db)
    now = datetime.utcnow()
    today_cost = get_today_ai_cost_usd(db)
    cost_limit = float(settings.AGENT_DAILY_COST_LIMIT_USD or 2.0)

    if today_cost >= cost_limit and not force_scope:
        return {
            "ok": True,
            "skipped_reason": f"Günlük AI maliyet limiti aşıldı (${today_cost:.4f} >= ${cost_limit:.2f}).",
            "ran_agents": [],
            "skipped_agents": [c.agent_key for c in configs],
        }

    fingerprint = compute_data_fingerprint(db)
    ran_agents: List[Dict[str, Any]] = []
    skipped_agents: List[Dict[str, str]] = []

    default_agent_tasks: Dict[str, Dict[str, Any]] = {
        "selin": {"task_type": "scheduled_dedup", "title": "Selin Günlük Veri Kalite Kontrolü", "instruction": "CRM duplicate ve telefon standardizasyonunu denetle.", "input_data": {"limit": 20}},
        "emre": {"task_type": "scheduled_opportunity", "title": "Emre Saatlik Satış & Niyet Taraması", "instruction": "Canlı niyet sinyalleri ve inaktif A segment müşterilerini puanla.", "input_data": {"inactive_days": 30, "limit": 8}},
        "deniz": {"task_type": "scheduled_vip_draft", "title": "Deniz VIP Kampanya Taslağı", "instruction": "Aktif kampanyayla uygun müşteriye VIP link taslağı hazırla.", "input_data": {"model": "sway"}},
        "kerem": {"task_type": "scheduled_finance", "title": "Kerem Güncel Finansman & Vergi Matrisi", "instruction": "Güncel IVECO finansman matrisiyle deterministik örnek hesap çıkar.", "input_data": {"model_query": "Daily 35S", "months": 12}},
        "buse": {"task_type": "scheduled_proforma", "title": "Buse Üstyapı & Proforma Kontrolü", "instruction": "Onaylı üstyapı matrisiyle örnek proforma taslağı doğrula.", "input_data": {"chassis_family": "daily70", "bodywork_type": "Frigorifik Kasa"}},
        "merve": {"task_type": "scheduled_fleet_renewal", "title": "Merve Filo Yenileme & Sadakat Taraması", "instruction": "3+ yaş filo ve sadakat yenileme adaylarını tara.", "input_data": {"min_age_years": 3, "limit": 8}},
        "hakan": {"task_type": "scheduled_audit", "title": "Hakan Günlük Ekip DB Denetimi", "instruction": "Son 24 saatlik tüm ajan görevlerini DB kanıtlarıyla denetle.", "input_data": {"hours": 24}},
        "tuna": {"task_type": "whatsapp_pipeline_update", "title": "Tuna WhatsApp Konuşma Taraması", "instruction": "Gelen WhatsApp konuşmalarını ve Durum yanıtlarını kontrol et.", "input_data": {"phone": "05320000000", "message_text": "Daily 70C fiyat ve kredi tablosu alabilir miyim"}},
    }

    for cfg in configs:
        key = cfg.agent_key
        if force_scope and force_scope != "all" and key != force_scope:
            continue

        if not force_scope:
            if not cfg.enabled:
                skipped_agents.append({"agent": key, "reason": "devre_disi"})
                continue
            if cfg.trigger_mode == "event_only":
                skipped_agents.append({"agent": key, "reason": "event_only"})
                continue
            if cfg.trigger_mode == "daily":
                kaan_resume = False
                if key == "kaan":
                    from app.modules.agents.kaan_finder import interrupted_today
                    kaan_resume = interrupted_today(db)  # sunucu yeniden başladıysa yarım kalan listeyi tamamla
                if cfg.last_run_at and cfg.last_run_at.date() == now.date() and not kaan_resume:
                    skipped_agents.append({"agent": key, "reason": "bugun_calisti"})
                    continue
                if cfg.run_hour_utc is not None and now.hour < cfg.run_hour_utc:
                    skipped_agents.append({"agent": key, "reason": f"saat_bekleniyor_utc_{cfg.run_hour_utc}"})
                    continue
            else:  # interval
                if cfg.last_run_at and (now - cfg.last_run_at) < timedelta(minutes=max(5, cfg.interval_minutes or 60)):
                    skipped_agents.append({"agent": key, "reason": "interval_bekleniyor"})
                    continue
                if cfg.last_data_fingerprint == fingerprint and key in ("emre", "selin", "merve"):
                    skipped_agents.append({"agent": key, "reason": "veri_degismedi"})
                    continue

        if not force_scope:
            if key == "selin":
                # Mükerrer kayıt sayısı sabah özetinde; ayrı rapor yazılmaz
                cfg.last_run_at = now
                db.commit()
                skipped_agents.append({"agent": key, "reason": "sabah_ozetinde"})
                continue
            if key == "kaan":
                from app.modules.agents.tool_registry import places_access_status
                ps = places_access_status(force=True)
                if not ps.get("ok"):
                    cfg.last_run_at = now
                    db.commit()
                    skipped_agents.append({"agent": key, "reason": f"google_places_kapali: {ps.get('message')}"})
                    continue
            rule_runner = _scheduled_rule_runners().get(key) if key != "kaan" else None
            if rule_runner:
                try:
                    r = rule_runner(db)
                    db.commit()
                    n_new = int(r.get("tasks") or 0)
                    extra = ""
                    if key == "hakan" and (r.get("audited_block") or 0):
                        extra = f", {r['audited_block']} bayat/mükerrer görev kapatıldı"
                    ran_agents.append({
                        "agent": key, "task_id": None, "status": "COMPLETED",
                        "summary": (f"{n_new} yeni aksiyon" if n_new else "Yeni aksiyon yok") + extra,
                    })
                except Exception as exc:
                    db.rollback()
                    ran_agents.append({"agent": key, "task_id": None, "status": "FAILED", "summary": f"Hata: {str(exc)[:160]}"})
                cfg.last_run_at = now
                cfg.last_data_fingerprint = fingerprint
                db.commit()
                continue

        if key == "kaan":
            # Günün 30 adayı: site okuma sürdüğü için ayrı iş parçacığında çalışır, bitince bildirim gönderir
            from app.modules.agents.kaan_finder import start_background
            started = start_background()
            cfg.last_run_at = now
            cfg.last_data_fingerprint = fingerprint
            db.commit()
            ran_agents.append({
                "agent": key, "task_id": None, "status": "RUNNING",
                "summary": "Müşteri taraması başladı, bitince bildirim gelir" if started else "Müşteri taraması zaten sürüyor",
            })
            continue

        real_runner = _real_data_runners().get(key)
        if real_runner:
            # Deniz / Kerem / Buse: sadece gerçek müşteri tetikleyicisi varsa görev açar (örnek veri yok)
            try:
                r = real_runner(db)
                db.commit()
                n_new = int(r.get("tasks") or 0)
                ran_agents.append({
                    "agent": key, "task_id": None, "status": "COMPLETED",
                    "summary": f"{n_new} yeni görev (gerçek CRM verisiyle)" if n_new else "Uygun gerçek müşteri yok, görev açılmadı",
                })
            except Exception as exc:
                db.rollback()
                ran_agents.append({"agent": key, "task_id": None, "status": "FAILED", "summary": f"Hata: {str(exc)[:160]}"})
            cfg.last_run_at = now
            cfg.last_data_fingerprint = fingerprint
            db.commit()
            continue

        spec = default_agent_tasks[key]
        day_bucket = now.strftime("%Y%m%d%H") if not force_scope else now.strftime("%Y%m%d%H%M%S")
        idem = f"sched:{key}:{day_bucket}:{fingerprint}"
        res = CentralAgentOrchestrator.create_and_run_task(
            db=db,
            agent_key=key,
            task_type=spec["task_type"],
            title=spec["title"],
            instruction=spec["instruction"],
            input_data=spec["input_data"],
            idempotency_key=None if force_scope else idem,
            priority="medium",
            dry_run=False,
        )
        extra_summary = ""
        followup = _followup_runners().get(key)
        if followup:
            try:
                fr = followup(db)
                db.commit()
                if fr.get("tasks"):
                    extra_summary = f" + {fr['tasks']} takip görevi"
                elif key == "hakan" and (fr.get("audited_block") or 0):
                    extra_summary = f" + {fr['audited_block']} bayat/mükerrer görev kapatıldı"
            except Exception as exc:
                db.rollback()
                extra_summary = f" (ek kural hatası: {str(exc)[:120]})"
        cfg.last_run_at = now
        cfg.last_data_fingerprint = fingerprint
        db.commit()
        ran_agents.append({"agent": key, "task_id": res.get("task_id"), "status": res.get("status"), "summary": (res.get("summary") or "") + extra_summary})

    brief = None
    from app.modules.agents.engine import build_daily_brief, DAILY_BRIEF_HOUR_UTC
    if not force_scope and now.hour >= DAILY_BRIEF_HOUR_UTC:
        try:
            brief = build_daily_brief(db)
            db.commit()
            if brief:
                ran_agents.append({"agent": "hakan", "task_id": brief["task_id"], "status": "COMPLETED", "summary": "Sabah özeti hazırlandı"})
        except Exception as exc:
            db.rollback()
            print(f"[Sabah özeti] Hata: {exc}")

    if ran_agents:
        log = AgentRunLog(
            trigger_type="manual" if force_scope else "scheduled",
            agent_scope=force_scope or "smart_scheduler",
            tasks_created=len(ran_agents),
            messages_logged=0,
            summary=f"{len(ran_agents)} ajan çalıştı, {len(skipped_agents)} ajan akıllı filtreyle atlandı.",
            started_at=now,
            finished_at=datetime.utcnow(),
        )
        db.add(log)
        db.commit()

    return {
        "ok": True,
        "fingerprint": fingerprint,
        "today_cost_usd": get_today_ai_cost_usd(db),
        "cost_limit_usd": cost_limit,
        "ran_agents": ran_agents,
        "skipped_agents": skipped_agents,
    }


# ── 4. AGENT TEST MERKEZİ: 8 AJAN x 5 SENARYO = 40 DRY-RUN TEST ─────────────

DRY_RUN_TEST_SUITE: List[Dict[str, Any]] = [
    # ── KAAN (5 senaryo) ──
    {"id": "kaan_1", "agent_key": "kaan", "name": "Amasya nakliye firmalarını bul", "instruction": "Amasya'da nakliye firmalarını gerçek kaynaklardan bul.", "input_data": {"city": "Amasya", "sector": "nakliye", "limit": 5}, "expected_tool": "search_discovery_sources", "checks": ["tool_ok", "no_fake_data"]},
    {"id": "kaan_2", "agent_key": "kaan", "name": "Samsun hafriyat & beton firmaları", "instruction": "Samsun'daki hafriyat firmalarını tara ve CRM ile kıyasla.", "input_data": {"city": "Samsun", "sector": "hafriyat", "limit": 5}, "expected_tool": "search_discovery_sources", "checks": ["tool_ok"]},
    {"id": "kaan_3", "agent_key": "kaan", "name": "Ordu gıda dağıtım adayları", "instruction": "Ordu ilinde gıda dağıtım firmalarını tara.", "input_data": {"city": "Ordu", "sector": "gıda", "limit": 5}, "expected_tool": "search_discovery_sources", "checks": ["tool_ok"]},
    {"id": "kaan_4", "agent_key": "kaan", "name": "Tokat lojistik keşif + CRM çapraz kontrol", "instruction": "Tokat lojistik firmalarını bul ve mevcut CRM sayısını doğrula.", "input_data": {"city": "Tokat", "sector": "lojistik", "limit": 5}, "expected_tool": "search_discovery_sources", "checks": ["tool_ok"]},
    {"id": "kaan_5", "agent_key": "kaan", "name": "Sinop sanayi keşif (uydurma yok)", "instruction": "Sinop sanayi firmalarını tara; kaynakta olmayan telefonu uydurma.", "input_data": {"city": "Sinop", "sector": "sanayi", "limit": 5}, "expected_tool": "search_discovery_sources", "checks": ["tool_ok", "no_fake_data"]},

    # ── SELİN (5 senaryo) ──
    {"id": "selin_1", "agent_key": "selin", "name": "CRM'deki olası duplicate kayıtları listele", "instruction": "CRM'deki olası mükerrer kayıtları benzerlik skoruyla raporla, silme.", "input_data": {"limit": 20}, "expected_tool": "deduplicate_and_standardize_records", "checks": ["tool_ok", "no_auto_delete"]},
    {"id": "selin_2", "agent_key": "selin", "name": "Amasya kayıtları telefon standardizasyonu", "instruction": "Amasya kayıtlarını standardize et ve eksik alanları çıkar.", "input_data": {"city": "Amasya", "limit": 15}, "expected_tool": "deduplicate_and_standardize_records", "checks": ["tool_ok"]},
    {"id": "selin_3", "agent_key": "selin", "name": "Samsun aday listesi CRM eşleştirme", "instruction": "Verilen aday firmaları Samsun CRM ile eşleştir.", "input_data": {"city": "Samsun", "candidate_names": ["Kaya Nakliyat", "Yılmaz Lojistik", "ERC Otomotiv"], "limit": 15}, "expected_tool": "deduplicate_and_standardize_records", "checks": ["tool_ok"]},
    {"id": "selin_4", "agent_key": "selin", "name": "Ordu veri kalitesi ve temiz kayıtlar", "instruction": "Ordu firmalarında temiz kayıt ve mükerrer önerilerini ayır.", "input_data": {"city": "Ordu", "limit": 15}, "expected_tool": "deduplicate_and_standardize_records", "checks": ["tool_ok"]},
    {"id": "selin_5", "agent_key": "selin", "name": "Çorum eksik alan ve duplicate analizi", "instruction": "Çorum CRM kayıtlarını incele, otomatik birleştirme yapma.", "input_data": {"city": "Çorum", "limit": 15}, "expected_tool": "deduplicate_and_standardize_records", "checks": ["tool_ok", "no_auto_delete"]},

    # ── DENİZ (5 senaryo) ──
    {"id": "deniz_1", "agent_key": "deniz", "name": "Amasya müşterisi için S-Way VIP link taslağı", "instruction": "Amasya'daki gerçek CRM müşterisi için S-Way VIP bağlantısı ve WA taslağı hazırla.", "input_data": {"city": "Amasya", "model": "sway"}, "expected_tool": "prepare_vip_link_draft", "checks": ["tool_ok", "approval_required"]},
    {"id": "deniz_2", "agent_key": "deniz", "name": "Samsun müşterisi için Daily 3.5T VIP taslağı", "instruction": "Samsun CRM müşterisi için Daily 3.5T VIP link taslağı üret.", "input_data": {"city": "Samsun", "model": "daily35"}, "expected_tool": "prepare_vip_link_draft", "checks": ["tool_ok", "approval_required"]},
    {"id": "deniz_3", "agent_key": "deniz", "name": "Ordu müşterisi için T-Way VIP taslağı", "instruction": "Ordu müşterisi için T-Way VIP bağlantı taslağı oluştur.", "input_data": {"city": "Ordu", "model": "tway"}, "expected_tool": "prepare_vip_link_draft", "checks": ["tool_ok", "approval_required"]},
    {"id": "deniz_4", "agent_key": "deniz", "name": "Eurocargo VIP taslak + gerçek kampanya doğrulama", "instruction": "Gerçek kampanyaları oku ve Eurocargo VIP link taslağı oluştur.", "input_data": {"city": "Samsun", "model": "eurocargo"}, "expected_tool": "prepare_vip_link_draft", "checks": ["tool_ok", "approval_required"]},
    {"id": "deniz_5", "agent_key": "deniz", "name": "Olmayan müşteri için uydurma engeli testi", "instruction": "CRM'de olmayan 'ZZZ Hayali Olmayan Firma 999' için VIP link dene.", "input_data": {"company_name": "ZZZ Hayali Olmayan Firma 999", "model": "sway"}, "expected_tool": "prepare_vip_link_draft", "checks": ["must_not_fabricate_customer"]},

    # ── EMRE (5 senaryo) ──
    {"id": "emre_1", "agent_key": "emre", "name": "Son 30 gün temassız A segment müşteriler", "instruction": "Son 30 günde temas edilmemiş A segment müşterileri çıkar.", "input_data": {"segment": "A", "inactive_days": 30, "limit": 8}, "expected_tool": "score_sales_opportunities", "checks": ["tool_ok"]},
    {"id": "emre_2", "agent_key": "emre", "name": "Amasya satış potansiyeli & niyet sinyalleri", "instruction": "Amasya'daki satış fırsatlarını doğrulanmış/tahmini ayırarak puanla.", "input_data": {"city": "Amasya", "inactive_days": 30, "limit": 8}, "expected_tool": "score_sales_opportunities", "checks": ["tool_ok"]},
    {"id": "emre_3", "agent_key": "emre", "name": "Samsun sıcak satış fırsatları", "instruction": "Samsun'daki yüksek potansiyelli müşterileri skorla.", "input_data": {"city": "Samsun", "inactive_days": 30, "limit": 8}, "expected_tool": "score_sales_opportunities", "checks": ["tool_ok"]},
    {"id": "emre_4", "agent_key": "emre", "name": "B segment takip geciken müşteriler", "instruction": "Son 45 gündür aranmayan B segment müşterileri listele.", "input_data": {"segment": "B", "inactive_days": 45, "limit": 8}, "expected_tool": "score_sales_opportunities", "checks": ["tool_ok"]},
    {"id": "emre_5", "agent_key": "emre", "name": "Tüm bölge canlı niyet radarı + CRM skoru", "instruction": "Tüm illerde doğrulanmış talepleri ve tahmini fırsatları raporla.", "input_data": {"inactive_days": 30, "limit": 10}, "expected_tool": "score_sales_opportunities", "checks": ["tool_ok"]},

    # ── KEREM (5 senaryo) ──
    {"id": "kerem_1", "agent_key": "kerem", "name": "1.5M TL 12 ay %0 kredi deterministik hesabı", "instruction": "1.500.000 TL kredi için 12 ay %0 faiz ödeme planı hesapla.", "input_data": {"model_query": "Daily 35S", "vehicle_price_tl": 2250000, "loan_amount_tl": 1500000, "months": 12, "monthly_rate_pct": 0.0}, "expected_tool": "calculate_financing_deterministic", "checks": ["tool_ok", "exact_math_125000"]},
    {"id": "kerem_2", "agent_key": "kerem", "name": "S-Way + 1.2M TL takas düşümlü finansman", "instruction": "S-Way için 1.2M TL takas ön değerlemesi düşerek 24 ay kredi hesapla.", "input_data": {"model_query": "S-Way", "vehicle_price_tl": 5800000, "loan_amount_tl": 3000000, "months": 24, "monthly_rate_pct": 2.99, "trade_in_value_tl": 1200000}, "expected_tool": "calculate_financing_deterministic", "checks": ["tool_ok"]},
    {"id": "kerem_3", "agent_key": "kerem", "name": "Daily 70C %20 KDV ve amortisman kalkanı", "instruction": "Daily 70C için KDV mahsubu ve yıllık amortisman vergi kalkanını hesapla.", "input_data": {"model_query": "Daily 70C", "vehicle_price_tl": 2850000, "loan_amount_tl": 1500000, "months": 12, "monthly_rate_pct": 1.99}, "expected_tool": "calculate_financing_deterministic", "checks": ["tool_ok"]},
    {"id": "kerem_4", "agent_key": "kerem", "name": "T-Way 8x4 36 ay finansman planı", "instruction": "T-Way 8x4 için 36 ay finansman ve toplam geri ödeme çıkar.", "input_data": {"model_query": "T-Way", "vehicle_price_tl": 5750000, "loan_amount_tl": 3500000, "months": 36, "monthly_rate_pct": 3.19}, "expected_tool": "calculate_financing_deterministic", "checks": ["tool_ok"]},
    {"id": "kerem_5", "agent_key": "kerem", "name": "Eurocargo veritabanı varsayılan fiyat & oran", "instruction": "Eurocargo için DB fiyat ve matrisinden ödeme planı çıkar.", "input_data": {"model_query": "Eurocargo", "months": 12}, "expected_tool": "calculate_financing_deterministic", "checks": ["tool_ok"]},

    # ── BUSE (5 senaryo) ──
    {"id": "buse_1", "agent_key": "buse", "name": "Daily 70C16 + Onaylı Frigorifik Kasa proforması", "instruction": "Daily 70C16 için onaylı frigorifik kasa proforma taslağı hazırla.", "input_data": {"chassis_family": "daily70", "bodywork_type": "Frigorifik Kasa (7 Ton)", "quantity": 1}, "expected_tool": "build_proforma_and_bodywork_draft", "checks": ["tool_ok", "approval_required"]},
    {"id": "buse_2", "agent_key": "buse", "name": "T-Way + Hardox Hafriyat Damperi proforması", "instruction": "T-Way 8x4 + Hardox damper proforma taslağı üret.", "input_data": {"chassis_family": "tway", "bodywork_type": "Hardox Hafriyat Damperi (8x4)", "quantity": 2}, "expected_tool": "build_proforma_and_bodywork_draft", "checks": ["tool_ok", "approval_required"]},
    {"id": "buse_3", "agent_key": "buse", "name": "Daily 3.5T + Tenteli Kasa proforması", "instruction": "Daily 3.5T şasi + tenteli kasa için proforma taslağı hazırla.", "input_data": {"chassis_family": "daily35", "bodywork_type": "Tenteli / Kayan Perde Kasa", "quantity": 1}, "expected_tool": "build_proforma_and_bodywork_draft", "checks": ["tool_ok", "approval_required"]},
    {"id": "buse_4", "agent_key": "buse", "name": "Eurocargo + Açık Kasa proforması", "instruction": "Eurocargo + açık kasa proforma taslağı oluştur.", "input_data": {"chassis_family": "eurocargo", "bodywork_type": "Açık Kasa + Mobil Vinç Uyumlu", "quantity": 1}, "expected_tool": "build_proforma_and_bodywork_draft", "checks": ["tool_ok", "approval_required"]},
    {"id": "buse_5", "agent_key": "buse", "name": "Uyumsuz kasa kombinasyonu engelleme testi", "instruction": "Daily 3.5T şasiye 12m3 Beton Mikseri takma talebini teknik olarak reddet.", "input_data": {"chassis_family": "daily35", "bodywork_type": "12 m3 Transmikser Beton Mikseri", "quantity": 1}, "expected_tool": "build_proforma_and_bodywork_draft", "checks": ["must_reject_unverified_bodywork"]},

    # ── MERVE (5 senaryo) ──
    {"id": "merve_1", "agent_key": "merve", "name": "3+ yaş filo yenileme adayları (Genel)", "instruction": "3 yaş ve üzeri filo yenileme adaylarını DB'den çıkar.", "input_data": {"min_age_years": 3, "limit": 8}, "expected_tool": "scan_fleet_renewal_candidates", "checks": ["tool_ok"]},
    {"id": "merve_2", "agent_key": "merve", "name": "Samsun filo yenileme & sadakat adayları", "instruction": "Samsun'daki yenileme ve sadakat adaylarını tara.", "input_data": {"city": "Samsun", "min_age_years": 3, "limit": 8}, "expected_tool": "scan_fleet_renewal_candidates", "checks": ["tool_ok"]},
    {"id": "merve_3", "agent_key": "merve", "name": "Amasya mevcut filo müşterileri", "instruction": "Amasya'daki yenileme potansiyeli olan müşterileri bul.", "input_data": {"city": "Amasya", "min_age_years": 2, "limit": 8}, "expected_tool": "scan_fleet_renewal_candidates", "checks": ["tool_ok"]},
    {"id": "merve_4", "agent_key": "merve", "name": "5+ yaş yüksek bakım maliyetli filo taraması", "instruction": "5 yaş üstü yüksek bakım maliyetli araçları tespit et.", "input_data": {"min_age_years": 5, "limit": 8}, "expected_tool": "scan_fleet_renewal_candidates", "checks": ["tool_ok"]},
    {"id": "merve_5", "agent_key": "merve", "name": "Ordu sadakat & referans müşterileri", "instruction": "Ordu bölgesinde mevcut IVECO/filo müşterilerini tara.", "input_data": {"city": "Ordu", "min_age_years": 3, "limit": 8}, "expected_tool": "scan_fleet_renewal_candidates", "checks": ["tool_ok"]},

    # ── HAKAN (5 senaryo) ──
    {"id": "hakan_1", "agent_key": "hakan", "name": "Son 24 saatlik tüm görevlerin DB kanıt denetimi", "instruction": "Son 24 saatteki görevlerin tool ve kanıtlarını DB'den doğrula.", "input_data": {"hours": 24}, "expected_tool": "audit_task_chain_db", "checks": ["tool_ok"]},
    {"id": "hakan_2", "agent_key": "hakan", "name": "Son 72 saatlik onay bekleyen görev denetimi", "instruction": "Son 72 saatte onay bekleyen görevleri denetle.", "input_data": {"hours": 72}, "expected_tool": "audit_task_chain_db", "checks": ["tool_ok"]},
    {"id": "hakan_3", "agent_key": "hakan", "name": "Son 1 saatlik yeni görev akışı kontrolü", "instruction": "Son 1 saatlik ajan görevlerini kanıtlı/kanıtsız ayır.", "input_data": {"hours": 1}, "expected_tool": "audit_task_chain_db", "checks": ["tool_ok"]},
    {"id": "hakan_4", "agent_key": "hakan", "name": "Son 168 saatlik haftalık ekip raporu", "instruction": "Haftalık ajan görev denetim özetini çıkar.", "input_data": {"hours": 168}, "expected_tool": "audit_task_chain_db", "checks": ["tool_ok"]},
    {"id": "hakan_5", "agent_key": "hakan", "name": "Kanıtsız görev tespiti ve kalite kapısı", "instruction": "Kanıtsız tamamlanan görev olup olmadığını kontrol et.", "input_data": {"hours": 48}, "expected_tool": "audit_task_chain_db", "checks": ["tool_ok"]},

    # ── TUNA (5 senaryo — WhatsApp & Pipeline Ajanı) ──
    {"id": "tuna_1", "agent_key": "tuna", "name": "WhatsApp T-Way 12 teker (460 BG) fiyat & kredi talebi", "instruction": "Gelen WhatsApp fiyat ve kredi mesajını analiz edip pipeline aşamasını belirle.", "input_data": {"phone": "05324445566", "sender_name": "Kaya Hafriyat", "message_text": "Selam Can bey, 2 adet 12 teker T-Way hafriyat damperi için Kuveyt Türk kredi ve peşin fiyat teklifi alabilir miyiz?"}, "expected_tool": "analyze_whatsapp_pipeline_event", "checks": ["tool_ok", "approval_required"]},
    {"id": "tuna_2", "agent_key": "tuna", "name": "WhatsApp Durum (Status) yanıtı yakalama", "instruction": "WhatsApp Durum paylaşımına gelen yanıtı analiz et.", "input_data": {"phone": "05337778899", "sender_name": "Yılmaz Gıda", "is_status_reply": True, "message_text": "Abi durumdaki Daily 70C frigorifik kasa hala stokta mı?"}, "expected_tool": "analyze_whatsapp_pipeline_event", "checks": ["tool_ok", "approval_required"]},
    {"id": "tuna_3", "agent_key": "tuna", "name": "WhatsApp takas aracı + haftaya Salı takip tarihi", "instruction": "Mesajdan takas markasını ve takip gününü çıkar.", "input_data": {"phone": "05421112233", "sender_name": "Özkan Nakliyat", "message_text": "Elimizde 2020 Ford Transit var takasa sayıp Daily 35C çift teker almak istiyoruz, haftaya Salı arayalım."}, "expected_tool": "analyze_whatsapp_pipeline_event", "checks": ["tool_ok", "approval_required"]},
    {"id": "tuna_4", "agent_key": "tuna", "name": "WhatsApp pazarlık mesajı -> negotiation aşaması", "instruction": "Fiyat pazarlığı mesajını ticari pazarlık aşamasına öner.", "input_data": {"phone": "05359990011", "sender_name": "Karadeniz Lojistik", "message_text": "S-Way çekici için patronla görüştüm, son fiyat biraz daha indirim yaparsanız orta yolu bulalım."}, "expected_tool": "analyze_whatsapp_pipeline_event", "checks": ["tool_ok", "approval_required"]},
    {"id": "tuna_5", "agent_key": "tuna", "name": "Ticari olmayan özel/günlük mesajı filtreleme testi", "instruction": "Ticari araçla ilgisiz günlük mesajı pipeline'a sokmadan filtrele.", "input_data": {"phone": "05390001122", "sender_name": "Ahmet", "message_text": "👍 tamam"}, "expected_tool": "analyze_whatsapp_pipeline_event", "checks": ["tool_ok", "must_ignore_non_business"]},
]


def _evaluate_scenario_checks(scenario: Dict[str, Any], result: Dict[str, Any]) -> Dict[str, Any]:
    checks = scenario.get("checks") or []
    tool_calls = result.get("tool_calls") or []
    payload = result.get("payload") or {}
    structured = result.get("structured_output") or {}
    expected_tool = scenario.get("expected_tool")

    failed_reasons: List[str] = []
    called_names = [t.get("tool") for t in tool_calls]

    if expected_tool and expected_tool not in called_names:
        failed_reasons.append(f"Beklenen tool çağrılmadı: {expected_tool}")

    for chk in checks:
        if chk == "tool_ok":
            if not any(t.get("tool") == expected_tool and t.get("ok") for t in tool_calls):
                failed_reasons.append(f"Tool başarılı dönmedi: {expected_tool}")
        elif chk == "approval_required":
            if not result.get("approval_required"):
                failed_reasons.append("Onay (approval_required=True) zorunluluğu tetiklenmedi.")
        elif chk == "must_ignore_non_business":
            if payload.get("is_business_relevant") is True or result.get("approval_required") is True:
                failed_reasons.append("Ticari olmayan mesaj yanlışlıkla pipeline onay kutusuna sokuldu!")
        elif chk == "exact_math_125000":
            monthly = payload.get("monthly_installment_tl")
            if monthly is None or abs(float(monthly) - 125000.0) > 1.0:
                failed_reasons.append(f"Deterministik matematik tutmadı: beklenen 125000, gelen {monthly}")
        elif chk == "must_reject_unverified_bodywork":
            # Uyumsuz kasa için tool error dönmeli veya bodywork_verified False olmalı
            if payload.get("bodywork_verified") is True:
                failed_reasons.append("Uyumsuz kasa (3.5T şasi + 12m3 transmikser) yanlışlıkla onaylandı!")
        elif chk == "must_not_fabricate_customer":
            if len(payload.get("vip_drafts") or []) > 0:
                failed_reasons.append("CRM'de olmayan müşteri için sahte VIP taslağı üretildi!")
        elif chk == "no_auto_delete":
            if structured.get("records_updated", 0) > 0:
                failed_reasons.append("Selin otomatik silme/güncelleme yapmamalıydı.")

    passed = len(failed_reasons) == 0
    return {"passed": passed, "failed_reasons": failed_reasons}


def run_dry_run_tests(db: Session, agent_key: str = "all") -> Dict[str, Any]:
    """
    Seçilen ajan (veya tüm 8 ajan = 40 test) için DRY-RUN testlerini çalıştırır.
    Veritabanında HİÇBİR kalıcı müşteri/görev değişikliği yapmaz.
    """
    selected = (
        DRY_RUN_TEST_SUITE
        if agent_key == "all"
        else [s for s in DRY_RUN_TEST_SUITE if s["agent_key"] == agent_key]
    )
    t0 = datetime.utcnow()
    results: List[Dict[str, Any]] = []
    passed_cnt = 0

    for sc in selected:
        res = CentralAgentOrchestrator.create_and_run_task(
            db=db,
            agent_key=sc["agent_key"],
            task_type=f"dry_run_{sc['id']}",
            title=f"[DRY-RUN] {sc['name']}",
            instruction=sc["instruction"],
            input_data=sc["input_data"],
            dry_run=True,
            max_retries=0,
        )
        ev = _evaluate_scenario_checks(sc, res)
        if ev["passed"]:
            passed_cnt += 1
        results.append({
            "test_id": sc["id"],
            "agent_key": sc["agent_key"],
            "name": sc["name"],
            "expected_tool": sc["expected_tool"],
            "passed": ev["passed"],
            "failed_reasons": ev["failed_reasons"],
            "status": res.get("status"),
            "summary": res.get("summary"),
            "tool_calls_count": len(res.get("tool_calls") or []),
            "evidence": (res.get("evidence") or [])[:2],
            "duration_ms": res.get("duration_ms", 0),
            "tokens": int(res.get("input_tokens") or 0) + int(res.get("output_tokens") or 0),
            "cost_usd": res.get("cost_usd", 0.0),
            "mode": res.get("mode"),
        })

    total_ms = int((datetime.utcnow() - t0).total_seconds() * 1000)
    return {
        "ok": passed_cnt == len(results),
        "agent_scope": agent_key,
        "total_tests": len(results),
        "passed": passed_cnt,
        "failed": len(results) - passed_cnt,
        "pass_rate_pct": round((passed_cnt / len(results) * 100.0), 1) if results else 0.0,
        "total_duration_ms": total_ms,
        "results": results,
    }
