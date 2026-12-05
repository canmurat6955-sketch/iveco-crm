"""
8 Agentlık IVECO ERC AI Satış Ekibi Veritabanı Modelleri (Orchestrator + Task Queue + Handoff + Schedule).
"""

from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Boolean, Float
from app.core.database import Base


class AgentTask(Base):
    __tablename__ = "agent_tasks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    parent_task_id = Column(Integer, nullable=True, index=True)
    idempotency_key = Column(String(160), nullable=True, index=True)

    agent_key = Column(String(40), nullable=False, index=True)          # kaan, selin, deniz, emre, kerem, buse, merve, hakan
    target_agent_key = Column(String(40), nullable=True, index=True)    # handoff hedefi veya 'can_murat'
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="SET NULL"), nullable=True, index=True)
    company_name = Column(String(500), nullable=True)
    city = Column(String(100), nullable=True)
    phone = Column(String(50), nullable=True)

    task_type = Column(String(60), nullable=False, index=True)
    priority = Column(String(20), default="medium", index=True)         # critical, high, medium, low
    # Standart durumlar: PENDING, QUEUED, RUNNING, WAITING_FOR_AGENT, WAITING_FOR_APPROVAL,
    # COMPLETED, FAILED, RETRYING, CANCELLED, NEEDS_USER_INPUT (geriye uyumlu: pending_approval, approved, rejected)
    status = Column(String(30), default="WAITING_FOR_APPROVAL", index=True)
    audited_by_manager = Column(Boolean, default=False)
    audit_note = Column(String(500), nullable=True)
    approval_required = Column(Boolean, default=False)
    risk_level = Column(String(20), default="low")                      # low | medium | high

    title = Column(String(500), nullable=False)
    summary = Column(Text, nullable=True)
    payload_json = Column(Text, nullable=True)                          # Geriye uyumlu UI payload
    input_data_json = Column(Text, nullable=True)                       # Görev girdi parametreleri
    output_data_json = Column(Text, nullable=True)                      # Standart JSON çıktı sözleşmesi
    evidence_json = Column(Text, nullable=True)                         # Gerçek DB/Tool kanıtları
    tool_calls_json = Column(Text, nullable=True)                       # Çalıştırılan tool logları

    retry_count = Column(Integer, default=0)
    error_message = Column(Text, nullable=True)
    model_id = Column(String(80), nullable=True)
    input_tokens = Column(Integer, default=0)
    output_tokens = Column(Integer, default=0)
    cost_usd = Column(Float, default=0.0)
    duration_ms = Column(Integer, default=0)

    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    started_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    resolved_at = Column(DateTime, nullable=True)


class AgentMessage(Base):
    """Yapısal görev devri (Structured Handoff) ve denetim kayıtları."""
    __tablename__ = "agent_messages"

    id = Column(Integer, primary_key=True, autoincrement=True)
    from_agent = Column(String(40), nullable=False, index=True)
    to_agent = Column(String(40), nullable=False, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="SET NULL"), nullable=True)
    task_id = Column(Integer, ForeignKey("agent_tasks.id", ondelete="SET NULL"), nullable=True)
    message_type = Column(String(40), default="handoff")  # handoff, audit_pass, audit_block, alert, report
    message = Column(Text, nullable=False)
    expected_output = Column(Text, nullable=True)
    input_reference = Column(String(255), nullable=True)
    priority = Column(String(20), default="medium")
    handoff_status = Column(String(30), default="delivered")
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class AgentRunLog(Base):
    """Otonom veya manuel ekip çalıştırma geçmişi."""
    __tablename__ = "agent_run_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    trigger_type = Column(String(30), default="scheduled")  # scheduled | manual | event | chain | dry_run
    agent_scope = Column(String(40), default="all")
    tasks_created = Column(Integer, default=0)
    messages_logged = Column(Integer, default=0)
    summary = Column(Text, nullable=True)
    started_at = Column(DateTime, default=datetime.utcnow)
    finished_at = Column(DateTime, nullable=True)


class AgentScheduleConfig(Base):
    """Ajan bazlı otonom çalışma zamanlaması ve maliyet sınırı ayarları."""
    __tablename__ = "agent_schedule_configs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    agent_key = Column(String(40), unique=True, nullable=False, index=True)
    enabled = Column(Boolean, default=True)
    trigger_mode = Column(String(40), default="interval")   # daily | interval | event_only
    interval_minutes = Column(Integer, default=60)
    run_hour_utc = Column(Integer, nullable=True)           # Günlük çalışma saati (UTC)
    last_data_fingerprint = Column(String(120), nullable=True)
    last_run_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
