"""
WhatsApp Integration & Tuna Pipeline Agent FastAPI Router.
"""
import secrets
from typing import Optional, List
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.whatsapp.service import WhatsAppService
from app.modules.whatsapp.pipeline_agent import ingest_whatsapp_event

# 1) CRM Kullanıcı Oturumlu Uçlar
router = APIRouter(
    prefix="/api/whatsapp",
    tags=["WhatsApp"],
)


class SendMessageRequest(BaseModel):
    phone: str
    message: str
    recipient_name: Optional[str] = None
    message_type: Optional[str] = "text"


class PairingConfirmRequest(BaseModel):
    phone: Optional[str] = None
    display_name: Optional[str] = None


class SettingsRequest(BaseModel):
    notify_phone: Optional[str] = None
    auto_notify_rep: Optional[bool] = None
    callmebot_apikey: Optional[str] = None
    ignored_phones: Optional[str] = None


class ManualAnalyzeRequest(BaseModel):
    phone: str
    message_text: str
    sender_name: Optional[str] = None
    is_status_reply: bool = False
    direction: str = "inbound"


class BridgeHeartbeatRequest(BaseModel):
    status: str  # qr_ready | connected | disconnected
    qr_data_url: Optional[str] = None
    bridge_phone: Optional[str] = None


class BridgeIngestRequest(BaseModel):
    external_msg_id: Optional[str] = None
    phone: str
    sender_name: Optional[str] = None
    direction: str = "inbound"
    is_status_reply: bool = False
    media_type: str = "text"
    message_text: Optional[str] = ""
    messages: Optional[List[str]] = None
    audio_base64: Optional[str] = None
    audio_mime: Optional[str] = None


def _verify_bridge_token(db: Session, x_bridge_token: Optional[str]) -> None:
    if not x_bridge_token:
        raise HTTPException(status_code=401, detail="X-Bridge-Token başlığı eksik.")
    service = WhatsAppService(db)
    session = service.get_or_create_session()
    expected = (session.bridge_token or "").strip()
    if not expected or not secrets.compare_digest(expected, x_bridge_token.strip()):
        raise HTTPException(status_code=403, detail="Geçersiz WhatsApp köprü anahtarı (X-Bridge-Token).")


@router.get("/status")
def get_whatsapp_status(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """WhatsApp oturum, yerel QR köprüsü ve Tuna Pipeline Ajanı durumunu döner."""
    service = WhatsAppService(db)
    return service.get_status()


@router.post("/qr")
def generate_pairing_qr(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Telefona okutulacak WhatsApp Web eşleştirme QR kodunu üretir."""
    service = WhatsAppService(db)
    return service.generate_qr_code()


@router.post("/confirm")
def confirm_pairing(
    req: PairingConfirmRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Cihaz eşleştirmesini doğrular ve aktif duruma geçirir."""
    service = WhatsAppService(db)
    return service.confirm_pairing(phone=req.phone, display_name=req.display_name)


@router.post("/disconnect")
def disconnect_whatsapp(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Aktif WhatsApp oturumunu sonlandırır."""
    service = WhatsAppService(db)
    return service.disconnect()


@router.post("/send")
def send_whatsapp_message(
    req: SendMessageRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Müşteriye bağlı hat üzerinden WhatsApp bildirimi gönderir."""
    service = WhatsAppService(db)
    return service.send_message(
        recipient_phone=req.phone,
        content=req.message,
        recipient_name=req.recipient_name,
        message_type=req.message_type or "text",
    )


@router.post("/settings")
def update_whatsapp_settings(
    req: SettingsRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Bildirim telefonu, CallMeBot API anahtarı, hariç tutulan numaralar ve takip ayarlarını günceller."""
    service = WhatsAppService(db)
    return service.update_settings(
        notify_phone=req.notify_phone,
        auto_notify_rep=req.auto_notify_rep,
        callmebot_apikey=req.callmebot_apikey,
        ignored_phones=req.ignored_phones,
    )


@router.post("/test")
def send_test_message(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Can Murat Onay'ın telefonuna anlık test uyarısı gönderir."""
    service = WhatsAppService(db)
    session = service.get_or_create_session()
    test_msg = (
        "IVECO CRM WhatsApp testi\n\n"
        "Bağlantı çalışıyor. Müşteriler teklif ya da portal üzerinde işlem yaptığında bildirimler bu numaraya gelecek."
    )
    return service.send_message(
        recipient_phone=session.notify_phone or "905446225931",
        content=test_msg,
        recipient_name="Can Murat Onay",
        message_type="test",
    )


@router.post("/pipeline/analyze")
def manual_analyze_whatsapp_chat(
    req: ManualAnalyzeRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    CRM arayüzünden yapıştırılan veya test edilen bir WhatsApp konuşmasını
    Tuna (WhatsApp & Pipeline Ajanı) ile anında analiz edip onay kutusuna düşürür.
    """
    return ingest_whatsapp_event(
        db=db,
        phone=req.phone,
        text=req.message_text,
        sender_name=req.sender_name,
        direction=req.direction,
        is_status_reply=req.is_status_reply,
        media_type="status" if req.is_status_reply else "text",
        allow_self_for_test=True,
        notify_mobile=False,
    )


# ── 2) YEREL QR KÖPRÜSÜ (BAILEYS READ-ONLY BRIDGE) WEBHOOK UÇLARI ────────────

@router.post("/bridge/heartbeat")
def bridge_heartbeat(
    req: BridgeHeartbeatRequest,
    x_bridge_token: Optional[str] = Header(default=None, alias="X-Bridge-Token"),
    db: Session = Depends(get_db),
):
    """Bilgisayardaki yerel WhatsApp QR dinleyicisinden durum ve gerçek QR verisini alır."""
    _verify_bridge_token(db, x_bridge_token)
    service = WhatsAppService(db)
    return service.record_bridge_heartbeat(
        status=req.status,
        qr_data_url=req.qr_data_url,
        bridge_phone=req.bridge_phone,
    )


@router.post("/bridge/ingest")
def bridge_ingest_event(
    req: BridgeIngestRequest,
    x_bridge_token: Optional[str] = Header(default=None, alias="X-Bridge-Token"),
    db: Session = Depends(get_db),
):
    """Bilgisayardaki yerel WhatsApp QR dinleyicisinden gelen konuşma penceresini veya ses kaydını Tuna ajanına iletir."""
    _verify_bridge_token(db, x_bridge_token)
    combined_text = (req.message_text or "").strip()
    if req.messages:
        joined = "\n".join(m.strip() for m in req.messages if m and m.strip())
        combined_text = f"{combined_text}\n{joined}".strip() if combined_text else joined

    return ingest_whatsapp_event(
        db=db,
        phone=req.phone,
        text=combined_text,
        sender_name=req.sender_name,
        direction=req.direction,
        is_status_reply=req.is_status_reply,
        media_type=req.media_type,
        external_msg_id=req.external_msg_id,
        audio_base64=req.audio_base64,
        audio_mime=req.audio_mime,
        allow_self_for_test=False,
        notify_mobile=True,
    )
