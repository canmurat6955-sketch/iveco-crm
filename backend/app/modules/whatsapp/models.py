"""
WhatsApp integration models.
Stores session state, local QR bridge heartbeat/config, and outgoing/incoming message logs.
"""
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text, ForeignKey
from app.core.database import Base


class WhatsAppSession(Base):
    __tablename__ = "whatsapp_sessions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    session_id = Column(String(100), unique=True, nullable=False, default="default")
    status = Column(String(50), default="disconnected", index=True)  # disconnected, qr_ready, connected
    phone_number = Column(String(50), nullable=True)
    display_name = Column(String(100), nullable=True)
    qr_data = Column(Text, nullable=True)
    auto_notify_rep = Column(Boolean, default=True)
    notify_phone = Column(String(50), default="905446225931")

    # Yerel QR Dinleyici Köprü (Baileys Read-Only Bridge) alanları
    bridge_token = Column(String(120), nullable=True)
    bridge_status = Column(String(40), default="offline")  # offline | qr_ready | connected
    bridge_qr_raw = Column(Text, nullable=True)
    bridge_phone = Column(String(50), nullable=True)
    bridge_last_seen_at = Column(DateTime, nullable=True)
    ignored_phones = Column(Text, nullable=True)  # Virgülle ayrılmış özel/aile numaraları (KVKK filtresi)

    connected_at = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


class WhatsAppMessageLog(Base):
    __tablename__ = "whatsapp_message_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    recipient_phone = Column(String(50), nullable=False)
    recipient_name = Column(String(100), nullable=True)
    message_type = Column(String(50), default="text")  # proposal, catalog, alert, test
    content = Column(Text, nullable=False)
    status = Column(String(50), default="sent")  # pending, sent, delivered, failed
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class WhatsAppInboundEvent(Base):
    """
    Yerel WhatsApp QR köprüsünden (veya manuel aktarımdan) gelen iş mesajları,
    WhatsApp Durum (Status) yanıtları ve ses kaydı analiz özetleri.
    """
    __tablename__ = "whatsapp_inbound_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    external_msg_id = Column(String(160), unique=True, nullable=False, index=True)
    sender_phone = Column(String(50), nullable=False, index=True)
    sender_name = Column(String(200), nullable=True)
    direction = Column(String(30), default="inbound")  # inbound | outbound | status_reply
    media_type = Column(String(30), default="text")    # text | audio | status | mixed

    raw_excerpt = Column(Text, nullable=True)          # Kısa konuşma özeti / transkript (KVKK uyumlu, maks 1200 krk)
    topic_summary = Column(Text, nullable=True)        # Ajanın çıkardığı konu özeti
    intent_category = Column(String(60), nullable=True)  # price_inquiry | financing | trade_in | negotiation | status_interest | followup | won | lost | non_business
    detected_vehicle = Column(String(200), nullable=True)
    detected_body_type = Column(String(120), nullable=True)
    detected_trade_in = Column(String(200), nullable=True)
    suggested_stage = Column(String(30), nullable=True)  # lead | contact | proposal | negotiation | won | lost
    followup_date = Column(String(30), nullable=True)    # YYYY-MM-DD

    customer_id = Column(Integer, ForeignKey("customers.id", ondelete="SET NULL"), nullable=True, index=True)
    agent_task_id = Column(Integer, ForeignKey("agent_tasks.id", ondelete="SET NULL"), nullable=True, index=True)
    processing_status = Column(String(30), default="analyzed", index=True)  # analyzed | ignored | applied

    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), index=True)

