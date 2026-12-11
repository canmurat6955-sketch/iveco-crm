"""
Web push abonelik uç noktaları (telefona bildirim).
"""
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.notifications.models import PushSubscription
from app.modules.notifications.push import delete_subscription, get_public_key, save_subscription, send_push

router = APIRouter(prefix="/api/push", tags=["Telefon bildirimleri"])


@router.get("/public-key")
def push_public_key(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    return {"public_key": get_public_key(db)}


@router.get("/status")
def push_status(endpoint: Optional[str] = None, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    total = db.query(PushSubscription).count()
    this_device = bool(endpoint) and db.query(PushSubscription).filter(PushSubscription.endpoint == endpoint).first() is not None
    return {"subscribers": total, "this_device": this_device}


@router.post("/subscribe")
def push_subscribe(payload: dict, request: Request, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    try:
        row = save_subscription(
            db,
            getattr(current_user, "id", None),
            payload.get("subscription") or payload,
            request.headers.get("user-agent"),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"ok": True, "id": row.id}


@router.post("/unsubscribe")
def push_unsubscribe(payload: dict, db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    endpoint = str(payload.get("endpoint") or "").strip()
    if not endpoint:
        raise HTTPException(status_code=400, detail="endpoint gerekli")
    return {"ok": True, "removed": delete_subscription(db, endpoint)}


@router.post("/test")
def push_test(db: Session = Depends(get_db), current_user=Depends(get_current_user)):
    res = send_push(
        db,
        "IVECO CRM bildirimleri açık",
        "Sıcak müşteri hareketlerini ve sabah özetini bu cihaza göndereceğim.",
        url="/ai-ekip",
        tag="push-test",
        background=False,
    )
    return {"ok": True, **res}
