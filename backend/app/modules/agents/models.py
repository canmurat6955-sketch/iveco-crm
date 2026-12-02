"""
8 Agentlık IVECO ERC AI Satış Ekibi Veritabanı Modelleri.
"""

from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Boolean
from app.core.database import Base


class AgentTask(Base):
    __tablename__ = "agent_tasks"

    id = Column(Integer, primary_key=True, autoincrement=True)
    agent_key = Column(String(40), nullable=False, index=True)          # kaan, selin, deniz, emre, kerem, buse, merve, hakan
    target_agent_key = Column(String(40), nullable=True, index=True)    # iş paslanan agent veya 'can_murat'
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="SET NULL"), nullable=True, index=True)
    company_name = Column(String(500), nullable=True)
    city = Column(String(100), nullable=True)
    phone = Column(String(50), nullable=True)

    task_type = Column(String(60), nullable=False, index=True)
    # vip_outreach_ready | hot_intent_followup | tradein_finance_pack | proforma_draft | fleet_renewal | data_cleanup | lead_discovery | daily_briefing
    priority = Column(String(20), default="medium", index=True)         # critical, high, medium, low
    status = Column(String(30), default="pending_approval", index=True) # pending_approval, approved, rejected, completed
    audited_by_manager = Column(Boolean, default=False)
    audit_note = Column(String(500), nullable=True)

    title = Column(String(500), nullable=False)
    summary = Column(Text, nullable=True)
    payload_json = Column(Text, nullable=True)                          # JSON: vip_link, wa_message, vehicle_groups, kdv_summary, etc.

    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    resolved_at = Column(DateTime, nullable=True)


class AgentMessage(Base):
    """Agentların birbirleriyle yaptığı gerçek zamanlı görev paslaşma ve denetim mesajları."""
    __tablename__ = "agent_messages"

    id = Column(Integer, primary_key=True, autoincrement=True)
    from_agent = Column(String(40), nullable=False, index=True)
    to_agent = Column(String(40), nullable=False, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="SET NULL"), nullable=True)
    task_id = Column(Integer, ForeignKey("agent_tasks.id", ondelete="SET NULL"), nullable=True)
    message_type = Column(String(40), default="handoff")  # handoff, audit_pass, audit_block, alert, report
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class AgentRunLog(Base):
    """Otonom veya manuel ekip çalıştırma geçmişi."""
    __tablename__ = "agent_run_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    trigger_type = Column(String(30), default="scheduled")  # scheduled | manual | event
    agent_scope = Column(String(40), default="all")
    tasks_created = Column(Integer, default=0)
    messages_logged = Column(Integer, default=0)
    summary = Column(Text, nullable=True)
    started_at = Column(DateTime, default=datetime.utcnow)
    finished_at = Column(DateTime, nullable=True)
