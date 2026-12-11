"""
Web push (PWA) bildirimleri: VAPID anahtarı, abonelik kaydı ve gönderim.

VAPID anahtarı ortam değişkeninden (VAPID_PRIVATE_KEY_PEM) okunur; yoksa ilk kullanımda
üretilip app_settings tablosuna yazılır, böylece her deploy'da abonelikler geçerli kalır.
"""
import base64
import json
import threading
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.modules.notifications.models import AppSetting, Notification, PushSubscription

_VAPID_SETTING_KEY = "vapid_private_key_pem"
_VAPID_CLAIM_SUB = "https://iveco-crm.onrender.com"
_vapid_cache: Dict[str, Any] = {}
_vapid_lock = threading.Lock()


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _load_or_create_vapid(db: Session):
    """Vapid02 nesnesi ve tarayıcıya verilecek public key (base64url) döner."""
    with _vapid_lock:
        if _vapid_cache.get("vapid") is not None:
            return _vapid_cache["vapid"], _vapid_cache["public_key"]

        from py_vapid import Vapid02
        from cryptography.hazmat.primitives import serialization
        import os

        pem = (os.environ.get("VAPID_PRIVATE_KEY_PEM") or "").strip().replace("\\n", "\n")
        if not pem:
            row = db.query(AppSetting).filter(AppSetting.key == _VAPID_SETTING_KEY).first()
            if row and row.value:
                pem = row.value
            else:
                v = Vapid02()
                v.generate_keys()
                pem = v.private_pem().decode("ascii")
                db.add(AppSetting(key=_VAPID_SETTING_KEY, value=pem))
                db.commit()

        vapid = Vapid02.from_pem(pem.encode("ascii"))
        raw_pub = vapid.public_key.public_bytes(
            encoding=serialization.Encoding.X962,
            format=serialization.PublicFormat.UncompressedPoint,
        )
        public_key = _b64url(raw_pub)
        _vapid_cache["vapid"] = vapid
        _vapid_cache["public_key"] = public_key
        return vapid, public_key


def get_public_key(db: Session) -> str:
    return _load_or_create_vapid(db)[1]


def save_subscription(db: Session, user_id: Optional[int], sub: Dict[str, Any], user_agent: Optional[str]) -> PushSubscription:
    endpoint = str(sub.get("endpoint") or "").strip()
    keys = sub.get("keys") or {}
    p256dh = str(keys.get("p256dh") or "").strip()
    auth = str(keys.get("auth") or "").strip()
    if not endpoint or not p256dh or not auth:
        raise ValueError("Eksik abonelik bilgisi")
    row = db.query(PushSubscription).filter(PushSubscription.endpoint == endpoint).first()
    if row:
        row.p256dh, row.auth, row.user_id = p256dh, auth, user_id
        row.user_agent = (user_agent or "")[:300] or row.user_agent
    else:
        row = PushSubscription(
            user_id=user_id, endpoint=endpoint, p256dh=p256dh, auth=auth,
            user_agent=(user_agent or "")[:300] or None,
        )
        db.add(row)
    db.commit()
    db.refresh(row)
    return row


def delete_subscription(db: Session, endpoint: str) -> int:
    n = db.query(PushSubscription).filter(PushSubscription.endpoint == endpoint).delete(synchronize_session=False)
    db.commit()
    return n


def _send_all(targets: List[Dict[str, Any]], payload: Dict[str, Any], vapid) -> Dict[str, Any]:
    """Ağ çağrıları: DB oturumu dışında çalışır. Geçersiz abonelikleri listede döner."""
    from pywebpush import webpush, WebPushException

    sent, dead = 0, []
    data = json.dumps(payload, ensure_ascii=False)
    for t in targets:
        try:
            webpush(
                subscription_info={"endpoint": t["endpoint"], "keys": {"p256dh": t["p256dh"], "auth": t["auth"]}},
                data=data,
                vapid_private_key=vapid,
                vapid_claims={"sub": _VAPID_CLAIM_SUB},
                ttl=24 * 3600,
                timeout=8,
            )
            sent += 1
        except WebPushException as exc:
            status = getattr(getattr(exc, "response", None), "status_code", None)
            if status in (404, 410):
                dead.append(t["endpoint"])
            else:
                print(f"[WebPush] Gönderim hatası ({status}): {str(exc)[:160]}")
        except Exception as exc:
            print(f"[WebPush] Gönderim hatası: {str(exc)[:160]}")
    return {"sent": sent, "dead": dead}


def _cleanup_dead(endpoints: List[str]) -> None:
    if not endpoints:
        return
    from app.core.database import SessionLocal
    db = SessionLocal()
    try:
        db.query(PushSubscription).filter(PushSubscription.endpoint.in_(endpoints)).delete(synchronize_session=False)
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()


def send_push(db: Session, title: str, body: str, url: str = "/dashboard", tag: Optional[str] = None,
              background: bool = True) -> Dict[str, Any]:
    """Tüm abonelere bildirim yollar. background=True ise ağ çağrısı ayrı thread'de yapılır."""
    targets = [
        {"endpoint": s.endpoint, "p256dh": s.p256dh, "auth": s.auth}
        for s in db.query(PushSubscription).all()
    ]
    if not targets:
        return {"sent": 0, "subscribers": 0}
    try:
        vapid, _ = _load_or_create_vapid(db)
    except Exception as exc:
        print(f"[WebPush] VAPID yüklenemedi: {exc}")
        return {"sent": 0, "subscribers": len(targets), "error": str(exc)[:160]}
    payload = {"title": title[:120], "body": body[:300], "url": url, "tag": tag or "iveco-crm"}

    if background:
        def _run():
            res = _send_all(targets, payload, vapid)
            _cleanup_dead(res["dead"])
        threading.Thread(target=_run, daemon=True).start()
        return {"queued": len(targets), "subscribers": len(targets)}

    res = _send_all(targets, payload, vapid)
    _cleanup_dead(res["dead"])
    return {"sent": res["sent"], "subscribers": len(targets), "removed": len(res["dead"])}


def notify(db: Session, title: str, message: str, notification_type: str = "agent_alert",
           url: str = "/dashboard", related_entity_type: Optional[str] = None,
           related_entity_id: Optional[int] = None, push: bool = True, tag: Optional[str] = None) -> None:
    """Uygulama içi bildirim kaydı (commit çağıranın) + telefona web push."""
    db.add(Notification(
        user_id=None,
        title=title[:490],
        message=message,
        notification_type=notification_type,
        related_entity_type=related_entity_type,
        related_entity_id=related_entity_id,
        channel="dashboard",
        sent_at=datetime.now(timezone.utc),
    ))
    if push:
        try:
            send_push(db, title, message, url=url, tag=tag)
        except Exception as exc:
            print(f"[WebPush] notify hatası: {exc}")
