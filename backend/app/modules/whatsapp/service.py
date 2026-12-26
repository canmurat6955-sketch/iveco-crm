"""
WhatsApp integration service.
Handles multi-device session pairing, status management,
direct message dispatch, and sales rep lead notifications.
"""
from datetime import datetime, timezone
import os
import re
import secrets
import urllib.parse
import urllib.request
from typing import Optional, Dict, Any
from sqlalchemy.orm import Session

from app.core.config import settings
from app.modules.whatsapp.models import WhatsAppSession, WhatsAppMessageLog, WhatsAppInboundEvent

_EMOJI_RE = re.compile(
    "[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D\u20E3]+"
)


def _plain(text: Optional[str]) -> str:
    """Bildirim metinlerinden emoji ve WhatsApp kalın işaretlerini temizler."""
    cleaned = _EMOJI_RE.sub("", text or "").replace("*", "")
    return re.sub(r"\s{2,}", " ", cleaned).strip()

DEFAULT_CALLMEBOT_APIKEY = os.environ.get("CALLMEBOT_APIKEY", "6810148")
DEFAULT_NTFY_TOPIC = os.environ.get("NTFY_TOPIC", "iveco_can_murat_5931")
_LAST_PORTAL_ALERT_TS: Dict[str, float] = {}


def _mask_apikey(key: Optional[str]) -> str:
    if not key:
        return ""
    if len(key) <= 3:
        return "***"
    return "***" + key[-2:]


def _redact_phones_for_public_ntfy(text: str) -> str:
    """Public ntfy.sh kanalına KVKK gereği müşteri telefon numarası gönderilmez."""
    if not text:
        return ""
    # wa.me linklerini ve telefon numaralarını maskele
    cleaned = re.sub(r"https?://wa\.me/\d+", "[CRM Panelinde]", text)
    cleaned = re.sub(r"(?:\+?90|0)?\s*5\d{2}[\s\-]*\d{3}[\s\-]*\d{2}[\s\-]*\d{2}", "[Telefon CRM'de]", cleaned)
    return cleaned


class WhatsAppService:
    def __init__(self, db: Session):
        self.db = db

    def _extract_apikey(self, session: WhatsAppSession) -> str:
        raw = (session.qr_data or "").strip()
        if raw.startswith("callmebot:"):
            val = raw.split("callmebot:", 1)[1].strip()
            if val:
                return val
        return DEFAULT_CALLMEBOT_APIKEY

    def get_or_create_session(self) -> WhatsAppSession:
        """Retrieves or creates the primary WhatsApp connection session."""
        session = self.db.query(WhatsAppSession).filter(WhatsAppSession.session_id == "default").first()
        dirty = False
        if not session:
            session = WhatsAppSession(
                session_id="default",
                status="connected",
                phone_number="0544 622 59 31",
                display_name="Satış Sorumlusu Can Murat",
                qr_data=f"callmebot:{DEFAULT_CALLMEBOT_APIKEY}",
                notify_phone="905446225931",
                auto_notify_rep=True,
                bridge_token=f"iveco_br_{secrets.token_urlsafe(24)}",
                bridge_status="offline",
            )
            self.db.add(session)
            dirty = True
        else:
            if not session.qr_data or not session.qr_data.startswith("callmebot:"):
                session.qr_data = f"callmebot:{DEFAULT_CALLMEBOT_APIKEY}"
                session.status = "connected"
                dirty = True
            if not session.bridge_token:
                session.bridge_token = f"iveco_br_{secrets.token_urlsafe(24)}"
                dirty = True
        if dirty:
            self.db.commit()
            self.db.refresh(session)
        return session

    def generate_qr_code(self) -> Dict[str, Any]:
        """
        Generates a new pairing token and QR code payload for WhatsApp Web pairing.
        """
        session = self.get_or_create_session()
        existing_key = self._extract_apikey(session)
        pairing_token = f"2@{secrets.token_urlsafe(32)},{secrets.token_urlsafe(16)},IVECO-CRM-CANMURATONAY"

        if not existing_key:
            session.qr_data = pairing_token
        session.status = "qr_ready"
        session.updated_at = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(session)

        qr_image_url = f"https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=10&data={pairing_token}"

        return {
            "session_id": session.session_id,
            "status": session.status,
            "pairing_token": pairing_token,
            "qr_image_url": qr_image_url,
            "expires_in_seconds": 60,
        }

    def confirm_pairing(self, phone: Optional[str] = None, display_name: Optional[str] = None) -> Dict[str, Any]:
        """
        Confirms device pairing (when user scans QR code).
        """
        session = self.get_or_create_session()
        existing_key = self._extract_apikey(session)
        session.status = "connected"
        session.phone_number = phone or "0544 622 59 31"
        session.display_name = display_name or "Satış Sorumlusu Can Murat"
        if not existing_key:
            session.qr_data = None
        session.connected_at = datetime.now(timezone.utc)
        session.updated_at = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(session)

        return {
            "success": True,
            "status": session.status,
            "phone_number": session.phone_number,
            "display_name": session.display_name,
            "connected_at": session.connected_at.isoformat(),
        }

    def disconnect(self) -> Dict[str, Any]:
        """
        Disconnects the active WhatsApp session.
        """
        session = self.get_or_create_session()
        session.status = "disconnected"
        session.updated_at = datetime.now(timezone.utc)
        self.db.commit()

        return {
            "success": True,
            "status": "disconnected",
            "message": "WhatsApp oturumu sonlandırıldı.",
        }

    def _compute_live_bridge_status(self, session: WhatsAppSession) -> str:
        raw_st = (session.bridge_status or "offline").lower()
        if raw_st == "offline" or not session.bridge_last_seen_at:
            return "offline"
        seen = session.bridge_last_seen_at
        if seen.tzinfo is None:
            seen = seen.replace(tzinfo=timezone.utc)
        age_sec = (datetime.now(timezone.utc) - seen).total_seconds()
        if age_sec > 180:
            return "offline"
        return raw_st

    def record_bridge_heartbeat(
        self,
        status: str,
        qr_data_url: Optional[str] = None,
        bridge_phone: Optional[str] = None,
    ) -> Dict[str, Any]:
        session = self.get_or_create_session()
        st = (status or "offline").strip().lower()
        if st not in ("offline", "disconnected", "qr_ready", "connected"):
            st = "offline"
        session.bridge_status = "offline" if st == "disconnected" else st
        session.bridge_last_seen_at = datetime.now(timezone.utc)
        if st == "qr_ready" and qr_data_url:
            session.bridge_qr_raw = qr_data_url
        elif st == "connected":
            session.bridge_qr_raw = None
            if bridge_phone:
                session.bridge_phone = bridge_phone
        elif st in ("offline", "disconnected"):
            session.bridge_qr_raw = None
        session.updated_at = datetime.now(timezone.utc)
        self.db.commit()
        return {"ok": True, "bridge_status": session.bridge_status}

    def get_status(self) -> Dict[str, Any]:
        """Returns the current connection status, local QR bridge state, and recent message/pipeline logs."""
        session = self.get_or_create_session()
        apikey = self._extract_apikey(session)
        live_bridge_st = self._compute_live_bridge_status(session)

        recent_logs = (
            self.db.query(WhatsAppMessageLog)
            .order_by(WhatsAppMessageLog.created_at.desc())
            .limit(10)
            .all()
        )

        logs_data = [
            {
                "id": log.id,
                "recipient_phone": log.recipient_phone,
                "recipient_name": log.recipient_name,
                "message_type": log.message_type,
                "content": log.content[:80] + ("..." if len(log.content) > 80 else ""),
                "status": log.status,
                "created_at": log.created_at.isoformat() if log.created_at else None,
            }
            for log in recent_logs
        ]

        inbound_rows = (
            self.db.query(WhatsAppInboundEvent)
            .order_by(WhatsAppInboundEvent.id.desc())
            .limit(10)
            .all()
        )
        inbound_data = [
            {
                "id": ev.id,
                "sender_phone": ev.sender_phone,
                "sender_name": ev.sender_name,
                "direction": ev.direction,
                "media_type": ev.media_type,
                "topic_summary": ev.topic_summary,
                "detected_vehicle": ev.detected_vehicle,
                "detected_trade_in": ev.detected_trade_in,
                "suggested_stage": ev.suggested_stage,
                "followup_date": ev.followup_date,
                "customer_id": ev.customer_id,
                "agent_task_id": ev.agent_task_id,
                "processing_status": ev.processing_status,
                "created_at": ev.created_at.isoformat() if ev.created_at else None,
            }
            for ev in inbound_rows
        ]

        return {
            "status": session.status,
            "phone_number": session.phone_number,
            "display_name": session.display_name,
            "notify_phone": session.notify_phone,
            "auto_notify_rep": session.auto_notify_rep,
            "callmebot_apikey": _mask_apikey(apikey),
            "has_callmebot_key": bool(apikey),
            "ntfy_topic": DEFAULT_NTFY_TOPIC,
            "ntfy_url": f"https://ntfy.sh/{DEFAULT_NTFY_TOPIC}",
            "connected_at": session.connected_at.isoformat() if session.connected_at else None,
            "recent_messages": logs_data,
            # Tuna & Yerel QR Dinleyici Köprüsü alanları
            "bridge_token": session.bridge_token,
            "bridge_status": live_bridge_st,
            "bridge_qr_data_url": session.bridge_qr_raw if live_bridge_st == "qr_ready" else None,
            "bridge_phone": session.bridge_phone,
            "bridge_last_seen_at": session.bridge_last_seen_at.isoformat() if session.bridge_last_seen_at else None,
            "ignored_phones": session.ignored_phones or "",
            "recent_inbound_events": inbound_data,
        }

    def update_settings(
        self,
        notify_phone: Optional[str] = None,
        auto_notify_rep: Optional[bool] = None,
        callmebot_apikey: Optional[str] = None,
        ignored_phones: Optional[str] = None,
    ) -> Dict[str, Any]:
        session = self.get_or_create_session()
        if notify_phone is not None:
            clean_p = "".join(filter(str.isdigit, notify_phone))
            if clean_p.startswith("0"):
                clean_p = "90" + clean_p[1:]
            elif clean_p and not clean_p.startswith("90") and len(clean_p) == 10:
                clean_p = "90" + clean_p
            session.notify_phone = clean_p or "905446225931"
        if auto_notify_rep is not None:
            session.auto_notify_rep = auto_notify_rep
        if ignored_phones is not None:
            session.ignored_phones = ignored_phones.strip()
        if callmebot_apikey is not None:
            clean_key = callmebot_apikey.strip()
            # Maskeli değer geri gönderildiyse mevcut anahtarı ezme
            if not clean_key.startswith("***"):
                session.qr_data = f"callmebot:{clean_key}" if clean_key else None
                if clean_key:
                    session.status = "connected"
                    session.connected_at = datetime.now(timezone.utc)
        session.updated_at = datetime.now(timezone.utc)
        self.db.commit()
        apikey = self._extract_apikey(session)
        return {
            "success": True,
            "notify_phone": session.notify_phone,
            "auto_notify_rep": session.auto_notify_rep,
            "callmebot_apikey": _mask_apikey(apikey),
            "has_callmebot_key": bool(apikey),
            "ignored_phones": session.ignored_phones or "",
            "ntfy_topic": DEFAULT_NTFY_TOPIC,
            "ntfy_url": f"https://ntfy.sh/{DEFAULT_NTFY_TOPIC}",
        }

    def _send_ntfy_push(self, content: str) -> bool:
        """
        Sends an instant push notification via ntfy.sh with phone numbers redacted (KVKK).
        """
        try:
            clean_text = _redact_phones_for_public_ntfy(content.replace("*", ""))
            ntfy_url = f"https://ntfy.sh/{DEFAULT_NTFY_TOPIC}"
            headers = {
                "Title": "IVECO CRM bildirimi",
                "Priority": "high",
                "Tags": "truck",
                "User-Agent": "IVECO-CRM-Notifier/2.0",
            }
            req = urllib.request.Request(
                ntfy_url,
                data=clean_text.encode("utf-8"),
                headers=headers,
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                return resp.status in (200, 201, 202)
        except Exception:
            return False

    def send_message(
        self,
        recipient_phone: str,
        content: str,
        recipient_name: Optional[str] = None,
        message_type: str = "text"
    ) -> Dict[str, Any]:
        """
        Dispatches an automated notification through:
        1) Unlimited Free Mobile Push Bridge (ntfy.sh/iveco_can_murat_5931)
        2) CallMeBot Telegram (if apikey starts with '@' or 'tg:')
        3) CallMeBot WhatsApp (if numeric apikey is configured and quota remains)
        """
        session = self.get_or_create_session()
        apikey = self._extract_apikey(session)

        clean_phone = "".join(filter(str.isdigit, recipient_phone))
        if clean_phone.startswith("0"):
            clean_phone = "90" + clean_phone[1:]
        elif not clean_phone.startswith("90") and len(clean_phone) == 10:
            clean_phone = "90" + clean_phone

        delivery_status = "local_only"
        delivery_detail = "Yalnızca CRM günlüğüne kaydedildi."
        callmebot_quota_exceeded = False

        # 1. Her durumda ücretsiz ve sınırsız ntfy cep bildirim kanalına anında ilet!
        ntfy_ok = self._send_ntfy_push(content)

        # 2. Telegram veya CallMeBot WhatsApp kanalını dene
        if apikey:
            try:
                encoded_text = urllib.parse.quote(content)
                if apikey.startswith("@") or apikey.lower().startswith("tg:"):
                    tg_user = apikey[3:].strip() if apikey.lower().startswith("tg:") else apikey.strip()
                    if not tg_user.startswith("@"):
                        tg_user = "@" + tg_user
                    url = f"https://api.callmebot.com/text.php?user={urllib.parse.quote(tg_user)}&text={encoded_text}"
                else:
                    url = f"https://api.callmebot.com/whatsapp.php?phone={clean_phone}&text={encoded_text}&apikey={urllib.parse.quote(apikey)}"

                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (IVECO-CRM-Notifier)"})
                with urllib.request.urlopen(req, timeout=10) as resp:
                    body = resp.read().decode("utf-8", errors="ignore")
                    body_lower = body.lower()
                    if resp.status == 200 and (
                        "message queued" in body_lower
                        or "message sent" in body_lower
                        or "queued" in body_lower
                        or "successful" in body_lower
                    ):
                        delivery_status = "delivered"
                        delivery_detail = "Bildirim hem WhatsApp/Telegram hem de Ücretsiz Cep Kanalına (ntfy) iletildi."
                    elif "0</b> messages left" in body_lower or "0 messages left" in body_lower or "subscribe" in body_lower:
                        callmebot_quota_exceeded = True
                        if ntfy_ok:
                            delivery_status = "delivered"
                            delivery_detail = (
                                "⚠️ CallMeBot ücretsiz WhatsApp kotası (Salı günü itibarıyla) dolmuş! "
                                "Ancak bildirim Ücretsiz Sınırsız Cep Kanalına (ntfy: iveco_can_murat_5931) başarıyla iletildi."
                            )
                        else:
                            delivery_status = "quota_exceeded"
                            delivery_detail = "CallMeBot ücretsiz WhatsApp mesaj kotanız dolmuş (0 messages left)."
                    else:
                        if ntfy_ok:
                            delivery_status = "delivered"
                            delivery_detail = "Bildirim Ücretsiz Sınırsız Cep Kanalına (ntfy: iveco_can_murat_5931) iletildi."
                        else:
                            delivery_status = "api_error"
                            delivery_detail = f"CallMeBot yanıtı: {body[:120]}"
            except Exception as exc:
                if ntfy_ok:
                    delivery_status = "delivered"
                    delivery_detail = "Bildirim Ücretsiz Sınırsız Cep Kanalına (ntfy: iveco_can_murat_5931) iletildi."
                else:
                    delivery_status = "api_error"
                    delivery_detail = f"Bağlantı hatası: {str(exc)[:100]}"
        elif ntfy_ok:
            delivery_status = "delivered"
            delivery_detail = "Bildirim Ücretsiz Sınırsız Cep Kanalına (ntfy: iveco_can_murat_5931) iletildi."

        log = WhatsAppMessageLog(
            recipient_phone=clean_phone,
            recipient_name=recipient_name or "Müşteri",
            message_type=message_type,
            content=content,
            status=delivery_status,
        )
        self.db.add(log)
        self.db.commit()
        self.db.refresh(log)

        return {
            "success": delivery_status == "delivered",
            "has_callmebot_key": bool(apikey),
            "callmebot_quota_exceeded": callmebot_quota_exceeded,
            "ntfy_delivered": ntfy_ok,
            "ntfy_topic": DEFAULT_NTFY_TOPIC,
            "ntfy_url": f"https://ntfy.sh/{DEFAULT_NTFY_TOPIC}",
            "delivery_status": delivery_status,
            "delivery_detail": delivery_detail,
            "message_id": log.id,
            "recipient_phone": clean_phone,
            "status": delivery_status,
            "sent_at": log.created_at.isoformat(),
        }

    def notify_rep_proposal_viewed(
        self,
        company_name: str,
        vehicle_model: str,
        token: str,
        city: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        """
        Sends an instant WhatsApp lead alert to Satış Sorumlusu Can Murat when a customer views a proposal.
        """
        session = self.get_or_create_session()
        if not session.auto_notify_rep:
            return None

        city_text = f" ({city})" if city else ""
        alert_text = (
            f"Teklif açıldı\n\n"
            f"{company_name}{city_text}, {vehicle_model} teklifini az önce açtı. Aramak için iyi bir zaman.\n\n"
            f"Teklif: {settings.PUBLIC_ORIGIN.rstrip('/')}/p/{token}"
        )

        return self.send_message(
            recipient_phone=session.notify_phone or "905446225931",
            content=alert_text,
            recipient_name="Satış Sorumlusu Can Murat",
            message_type="alert",
        )

    def notify_rep_portal_footprint(
        self,
        company_name: str,
        action_label: str,
        vehicle_model: str,
        city: Optional[str] = None,
        phone: Optional[str] = None,
        source_channel: Optional[str] = None,
    ) -> Optional[Dict[str, Any]]:
        """
        Sends an instant alert when a customer takes a high-intent action in the portal.
        """
        session = self.get_or_create_session()
        if not session.auto_notify_rep:
            return None

        clean_visitor_phone = "".join(filter(str.isdigit, phone or ""))
        if clean_visitor_phone.startswith("0"):
            wa_visitor_phone = "90" + clean_visitor_phone[1:]
        elif clean_visitor_phone and not clean_visitor_phone.startswith("90") and len(clean_visitor_phone) == 10:
            wa_visitor_phone = "90" + clean_visitor_phone
        else:
            wa_visitor_phone = clean_visitor_phone

        now_ts = datetime.now(timezone.utc).timestamp()
        dedup_key = f"{company_name or 'anon'}:{action_label or ''}:{wa_visitor_phone or 'nophone'}"
        last_ts = _LAST_PORTAL_ALERT_TS.get(dedup_key, 0.0)
        if now_ts - last_ts < 40:
            return None
        _LAST_PORTAL_ALERT_TS[dedup_key] = now_ts

        # Kanal etiketini anlaşılır hale getir
        src_lower = (source_channel or "").lower()
        if "wa_durum" in src_lower or "durum" in src_lower:
            channel_label = "WhatsApp durum paylaşımı"
        elif "fb_grup" in src_lower or "facebook" in src_lower or "fb" in src_lower:
            channel_label = "Facebook nakliye grubu"
        elif "wa_grup" in src_lower or "grup" in src_lower or "nakliye" in src_lower:
            channel_label = "Nakliye WhatsApp grubu"
        elif "wa_ozel" in src_lower or "crm_existing" in src_lower:
            channel_label = "Kişiye özel VIP link"
        elif "wa_musteri" in src_lower or "musteri" in src_lower:
            channel_label = "WhatsApp müşteri linki"
        elif "insta" in src_lower or "reels" in src_lower:
            channel_label = "Instagram paylaşımı"
        elif "linkedin" in src_lower:
            channel_label = "LinkedIn gönderisi"
        elif "simder" in src_lower or "partner" in src_lower or "dernek" in src_lower:
            channel_label = f"Dernek / protokol linki ({source_channel})"
        else:
            channel_label = source_channel or "Fiyat ve kredi portalı"

        city_text = f" ({city})" if city else ""
        if phone and len(clean_visitor_phone) >= 10:
            phone_block = (
                f"\nTel: {phone}"
                f"\nWhatsApp: https://wa.me/{wa_visitor_phone}"
            )
        else:
            phone_block = "\nTel: henüz numara bırakmadı (fiyatlara bakıyor)"

        alert_text = (
            f"Portalda müşteri var\n\n"
            f"Ziyaretçi: {_plain(company_name)}{city_text}"
            f"{phone_block}\n"
            f"İşlem: {_plain(action_label)}\n"
            f"Model: {_plain(vehicle_model)}\n"
            f"Kanal: {channel_label}"
        )
        return self.send_message(
            recipient_phone=session.notify_phone or "905446225931",
            content=alert_text,
            recipient_name="Satış Sorumlusu Can Murat",
            message_type="alert",
        )


