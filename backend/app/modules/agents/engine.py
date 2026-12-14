"""
IVECO ERC AI Satış Ekibi kural motoru.
Deterministik iş kuralları (Deniz, Emre, Kerem, Buse, Merve, Hakan) ve sabah özeti.
Zamanlama orchestrator.run_smart_scheduler_tick içinde; Kaan/Selin Gemini + tool_registry üzerinden çalışır.
"""

from datetime import datetime, timedelta, timezone
import json
import re
from urllib.parse import urlencode
from typing import Dict, Any, List, Optional

from sqlalchemy.orm import Session
from sqlalchemy import desc, text

from app.core.config import settings
from app.modules.agents.models import AgentTask, AgentMessage
from app.modules.crm.models import Customer, CustomerContact
from app.modules.agents.customer_links import clean_link_name, ensure_message_link, participation_wording, refresh_customer_links
from app.modules.crm.vip_outreach_service import (
    clean_phone_10,
    is_gsm_10,
    norm_city_tr,
)

PUBLIC_PORTAL_BASE = f"{settings.PUBLIC_ORIGIN.rstrip('/')}/fiyat-listesi"

# Onay bekleyen görev durumu (yeni orkestratörle aynı). Eski kayıtlarda 'pending_approval' de olabilir.
WAITING = "WAITING_FOR_APPROVAL"
OPEN_STATUSES = ("WAITING_FOR_APPROVAL", "pending_approval")

# Sıcak sinyaller diğer görevlerden uzun bekler; arşivden 2 gün önce telefona hatırlatma gider.
HOT_TASK_TYPES = ("hot_intent_followup", "tradein_finance_pack")
LONG_KEEP_TASK_TYPES = HOT_TASK_TYPES + ("proforma_draft",)  # 14 gün bekler (aktif satış fırsatı)
DEFAULT_ARCHIVE_DAYS = 7
HOT_ARCHIVE_DAYS = 14
HOT_REMINDER_DAYS = 12
DAILY_BRIEF_HOUR_UTC = 5  # 08:00 Türkiye


def _notify_safe(db: Session, **kwargs) -> None:
    try:
        from app.modules.notifications.push import notify
        notify(db, **kwargs)
    except Exception as exc:
        print(f"[Agent Notify] Hata: {exc}")


# Global runtime state for autonomous background loop
AUTONOMOUS_STATE = {
    "enabled": True,
    "interval_minutes": 15,
    "last_run_at": None,
    "is_running": False,
}

def _has_tr_word(haystack: str, words: List[str]) -> bool:
    for w in words:
        esc = re.escape(w)
        if re.search(rf"(^|[^a-z0-9çğıöşü]){esc}($|[^a-z0-9çğıöşü])", haystack, re.IGNORECASE):
            return True
    return False


def generate_ai_whatsapp_message(prompt: str, fallback: str) -> str:
    """
    GEMINI_API_KEY tanımlıysa Gemini (settings.GEMINI_MODEL_ID) ile firmaya özel, şablon kokmayan
    doğal Türkçe WhatsApp mesajı üretir; anahtar yoksa veya hata olursa fallback döner.
    """
    api_key = (getattr(settings, "GEMINI_API_KEY", "") or "").strip()
    if not api_key:
        return fallback
    try:
        import httpx
        model_id = (getattr(settings, "GEMINI_MODEL_ID", "") or "gemini-3.5-flash-lite").strip()
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_id}:generateContent?key={api_key}"
        resp = httpx.post(
            url,
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {"temperature": 0.65, "maxOutputTokens": 320},
            },
            timeout=8.0,
        )
        if resp.status_code == 200:
            data = resp.json()
            cands = data.get("candidates") or []
            if cands:
                parts = (cands[0].get("content") or {}).get("parts") or []
                txt = "".join(p.get("text", "") for p in parts).strip()
                if len(txt) >= 40:
                    return txt
    except Exception:
        pass
    return fallback


import threading as _threading

_INSTANT_LOCK = _threading.Lock()
_INSTANT_STATE = {"rerun": False}


def _instant_worker() -> None:
    from app.core.database import SessionLocal
    while True:
        _INSTANT_STATE["rerun"] = False
        db = SessionLocal()
        try:
            run_emre(db)
            run_kerem(db)
            run_hakan(db)
            db.commit()
        except Exception as exc:
            db.rollback()
            print(f"[Instant Agent Trigger] Hata: {exc}")
        finally:
            db.close()
        if not _INSTANT_STATE["rerun"]:
            break


def _instant_runner() -> None:
    try:
        _instant_worker()
    finally:
        _INSTANT_LOCK.release()
        # Kilit bırakılırken yeni sinyal geldiyse kaçırma
        if _INSTANT_STATE["rerun"] and _INSTANT_LOCK.acquire(blocking=False):
            _threading.Thread(target=_instant_runner, daemon=True).start()


def trigger_instant_signal_agents_async(signal_id: Optional[int] = None) -> None:
    """
    Müşteri portalda sıcak bir hareket yaptığında 15 dk beklemeden arka planda
    Emre -> Kerem -> Hakan zincirini tetikler. Aynı anda yalnızca TEK zincir çalışır;
    o sırada gelen sinyaller tek bir ek turda toplanır (mükerrer görev oluşmaz).
    """
    _INSTANT_STATE["rerun"] = True
    if not _INSTANT_LOCK.acquire(blocking=False):
        return  # zaten çalışıyor; tur bitince rerun bayrağı sayesinde yeniden taranır
    _threading.Thread(target=_instant_runner, daemon=True).start()


def classify_business_profile(company_name: str, sector: Optional[str] = None) -> Dict[str, Any]:
    """
    Tam kelime eşleşmesiyle firmanın gerçek iş profilini, uygun araç gruplarını ve
    üstyapı önerisini hatasız belirler ('TİCARET' içindeki 'et' asla gıda olmaz).
    """
    raw = f"{sector or ''} {company_name or ''}".lower()
    if _has_tr_word(raw, [
        "cam", "ayna", "ambalaj", "plastik", "plast", "imalat", "fabrika", "tekstil",
        "makina", "makine", "kimya", "alüminyum", "aluminyum", "pvc", "doğrama", "dograma",
        "mobilya", "orman", "kereste", "metal", "çelik", "celik", "kablo", "elektrik"
    ]):
        return {
            "sector_label": "Sanayi, İmalat & Fabrika Sevkiyat",
            "job_desc": "üretim ve ürün sevkiyatı",
            "groups": ["daily70", "eurocargo", "daily35_chassis"],
            "vehicle_label": "Daily 70C / Eurocargo / Daily 3.5T Şasi",
            "bodywork": "Tenteli / Kapalı Kasa / Açık Sac Kasa",
            "campaign": "%20 KDV + 1M TL %0 Faiz (Şasi Faturası Avantajı)",
        }
    if _has_tr_word(raw, ["hafriyat", "şantiye", "santiye", "maden", "madencilik", "beton", "agrega", "damper", "mermer"]):
        return {
            "sector_label": "Hafriyat, Beton & Şantiye",
            "job_desc": "şantiye, beton ve hafriyat",
            "groups": ["tway", "sway"],
            "vehicle_label": "T-Way (8x4 Mikser/Damper) & S-Way Çekici",
            "bodywork": "Transmikser / Hardox Hafriyat Damperi",
            "campaign": "T-Way 325.000 TL Nakit İndirimi + %20 KDV Kalkanı",
        }
    if _has_tr_word(raw, ["uluslararası", "uluslararasi", "tır", "tir", "lojistik", "ağır nakliye", "agir nakliye"]):
        return {
            "sector_label": "Uzun Yol & Uluslararası Lojistik",
            "job_desc": "uzun yol ve filo lojistik",
            "groups": ["sway", "eurocargo"],
            "vehicle_label": "S-Way 500/580 Çekici & Eurocargo",
            "bodywork": "Çekici / Mega Tenteli Dorse Uyumlu",
            "campaign": "S-Way Euro Fiyat Avantajı + İhracatçı Euro (€) Kredisi",
        }
    if _has_tr_word(raw, [
        "gıda", "gida", "frigo", "frigorifik", "soğuk zincir", "soguk zincir",
        "süt", "sut", "et entegre", "kasap", "tavuk", "piliç", "pilic",
        "balık", "balik", "balıkçılık", "balikcilik", "su ürünleri", "meşrubat", "mesrubat",
        "dondurma", "market", "süpermarket", "kuruyemiş", "kuruyemis", "bakliyat", "ekmek", "fırın"
    ]):
        return {
            "sector_label": "Gıda & Soğuk Zincir Dağıtım",
            "job_desc": "gıda ve soğuk zincir dağıtımı",
            "groups": ["daily35_chassis", "daily70", "eurocargo"],
            "vehicle_label": "Daily 3.5T / Daily 70C / Eurocargo",
            "bodywork": "Frigorifik Soğutuculu Kasa (ATP Uyumlu)",
            "campaign": "1M TL 12 Ay %0 Faiz + Hemen Şasi Faturası",
        }
    if _has_tr_word(raw, ["inşaat", "insaat", "nalbur", "nalburiye", "hırdavat", "hirdavat", "yapı", "yapi", "çimento", "cimento", "taahhüt", "taahhut", "demir"]):
        return {
            "sector_label": "İnşaat & Yapı Malzemeleri",
            "job_desc": "yapı malzemesi ve şantiye sevkiyatı",
            "groups": ["daily70", "eurocargo", "tway"],
            "vehicle_label": "Daily 70C / Eurocargo / T-Way",
            "bodywork": "Açık Ahşap/Sac Kasa / Vinçli Kasa",
            "campaign": "1M TL %0 Faiz + %20 KDV & Tam Amortisman",
        }
    if _has_tr_word(raw, ["kargo", "dağıtım", "dagitim", "nakliyat", "nakliye", "taşımacılık", "tasimacilik", "taşıyıcılar", "tasiyicilar"]):
        return {
            "sector_label": "Nakliye, Kargo & Dağıtım",
            "job_desc": "nakliye ve dağıtım",
            "groups": ["daily35_chassis", "daily70", "eurocargo"],
            "vehicle_label": "Daily 3.5T / Daily 70C / Eurocargo",
            "bodywork": "Alüminyum Kapalı Kasa / Kayan Perde",
            "campaign": "1M TL 12 Ay %0 Faiz + 4 Resimle 15 Dk Takas",
        }
    if _has_tr_word(raw, ["tarım", "tarim", "yem", "fındık", "findik", "çeltik", "celtik", "gübre", "gubre", "hayvancılık", "hayvancilik", "ziraat"]):
        return {
            "sector_label": "Tarım, Yem & Hayvancılık",
            "job_desc": "tarım, yem ve tonajlı taşımacılık",
            "groups": ["daily70", "eurocargo", "daily35_chassis"],
            "vehicle_label": "Daily 70C / Eurocargo / Daily 3.5T",
            "bodywork": "Yüksek İlaveli Açık / Tenteli Kasa",
            "campaign": "6 Ay Ödemesiz Kredi + 1M TL %0 Faiz",
        }
    if _has_tr_word(raw, ["kurtarma", "yol yardım", "yol yardim", "oto çekici", "oto cekici"]):
        return {
            "sector_label": "Oto Kurtarma & Yol Yardım",
            "job_desc": "oto kurtarma ve yol yardım",
            "groups": ["daily70", "eurocargo"],
            "vehicle_label": "Daily 70C & Eurocargo",
            "bodywork": "Hidrolik Kayar Kasa + Çeki Vinci",
            "campaign": "1M TL %0 Faiz + Hızlı Şasi Teslimatı",
        }
    return {
        "sector_label": None,
        "job_desc": "ticari araç ve filo",
        "groups": [],
        "vehicle_label": "2026 Model IVECO Ticari Araç Serisi",
        "bodywork": "İşe Özel Üstyapı (Kasa / Frigo / Tenteli / Damper)",
        "campaign": "1M TL 12 Ay %0 Faiz + %20 KDV Avantajı",
    }


def _log_msg(db: Session, from_a: str, to_a: str, text_msg: str, msg_type: str = "handoff", customer_id: Optional[int] = None, task_id: Optional[int] = None) -> AgentMessage:
    m = AgentMessage(
        from_agent=from_a,
        to_agent=to_a,
        customer_id=customer_id,
        task_id=task_id,
        message_type=msg_type,
        message=text_msg,
        created_at=datetime.utcnow(),
    )
    db.add(m)
    return m


def _has_open_task(db: Session, task_type: str, customer_id: Optional[int] = None, phone: Optional[str] = None) -> bool:
    q = db.query(AgentTask).filter(
        AgentTask.task_type == task_type,
        AgentTask.status.in_(OPEN_STATUSES),
    )
    if customer_id:
        if q.filter(AgentTask.customer_id == customer_id).first():
            return True
    if phone:
        d = clean_phone_10(phone)
        if d:
            recent = q.order_by(desc(AgentTask.id)).limit(200).all()
            for t in recent:
                if clean_phone_10(t.phone) == d:
                    return True
    return False


# ── 3. DENİZ: Kampanya & VIP Link Sorumlusu ──────────────────────────────────
def run_deniz(db: Session, batch_limit: int = 8) -> Dict[str, int]:
    """
    VIP link atılmamış, GSM'li, temiz firmalardan iş özelinde VIP link + WhatsApp mesaj paketi hazırlar.
    Mevcut bekleyen vip_outreach_ready görevi 15'ten fazlaysa şişirmez.
    """
    existing_pending = db.query(AgentTask).filter(
        AgentTask.task_type == "vip_outreach_ready",
        AgentTask.status.in_(OPEN_STATUSES),
    ).count()
    if existing_pending >= 15:
        return {"tasks": 0, "messages": 0}

    need = min(batch_limit, 15 - existing_pending)
    priority_cities = ["Samsun", "Ordu", "Çorum", "Tokat", "Amasya", "Giresun", "Sinop"]

    customers = db.query(Customer).filter(
        Customer.is_active == True,
        Customer.vip_link_status.is_(None),
        Customer.phone.isnot(None),
        Customer.city.in_(priority_cities),
    ).order_by(Customer.id.desc()).limit(400).all()

    created = 0
    msgs = 0
    prepared_names = []

    for c in customers:
        if created >= need:
            break
        d10 = clean_phone_10(c.phone)
        if not is_gsm_10(d10):
            continue
        if _has_open_task(db, "vip_outreach_ready", customer_id=c.id, phone=d10):
            continue

        company = clean_link_name(c.company_name)
        prof = classify_business_profile(c.company_name, c.sector)
        # İlk yetkiliyi bul
        ct = db.query(CustomerContact).filter(CustomerContact.customer_id == c.id).first()
        contact_name = clean_link_name(ct.contact_name) if (ct and ct.contact_name) else ""
        if contact_name == company:
            contact_name = ""

        params = {
            "cid": str(c.id),
            "company": company,
            "phone": f"0{d10}",
            "ref": "wa_ozel",
        }
        if contact_name:
            params["name"] = contact_name
        if prof["groups"]:
            params["groups"] = ",".join(prof["groups"])
        vip_link = refresh_customer_links(f"{PUBLIC_PORTAL_BASE}?{urlencode(params)}")

        greeting = f"Sayın *{contact_name}* ({company})" if contact_name else f"Sayın *{company}* Yetkilisi"
        fallback_msg = (
            f"{greeting},\n\n"
            f"Ben IVECO ERC Samsun Otomotiv *Satış Sorumlusu Can Murat* (0544 622 59 31).\n\n"
            f"Firmanızın *{prof['job_desc']}* operasyonuna uygun *{prof['vehicle_label']}* 2026 güncel fiyat listesi, "
            f"{prof['campaign']} ve 10 saniyede takas + kredi hesaplama ekranını size özel hazırladım:\n\n"
            f"👉 {vip_link}\n\n"
            f"İhtiyacınıza özel proforma çalışması veya yerinizde görüşme için doğrudan bu mesajdan dönüş yapabilirsiniz.\n\n"
            f"İyi çalışmalar dilerim.\n*Satış Sorumlusu Can Murat — 0544 622 59 31*"
        )
        wa_message = generate_ai_whatsapp_message(
            f"IVECO ERC Samsun Satış Sorumlusu Can Murat (0544 622 59 31) adına '{company}' ({c.city}) firmasına "
            f"({contact_name or 'Yetkili'}) kısa, samimi ama kurumsal, baskısız ve merak uyandıran Türkçe WhatsApp mesajı yaz. "
            f"İş alanı: {prof['job_desc']}. Uygun araç: {prof['vehicle_label']}. Kampanya: {prof['campaign']}. "
            f"Mesajın içinde mutlaka şu link aynen yer alsın: {vip_link}. En fazla 5 kısa satır olsun, gereksiz süsleme yapma.",
            fallback_msg,
        )
        wa_message = participation_wording(ensure_message_link(wa_message, vip_link), company)

        t = AgentTask(
            agent_key="deniz",
            target_agent_key="hakan",
            customer_id=c.id,
            company_name=c.company_name,
            city=c.city,
            phone=c.phone,
            task_type="vip_outreach_ready",
            priority="medium",
            status=WAITING,
            title=f"VIP Paket Hazır: {c.company_name} ({c.city})",
            summary=f"Önerilen Araç: {prof['vehicle_label']} • Kampanya: {prof['campaign']}",
            payload_json=json.dumps({
                "vip_link": vip_link,
                "wa_message": wa_message,
                "vehicle_groups": prof["groups"],
                "vehicle_label": prof["vehicle_label"],
                "job_desc": prof["job_desc"],
                "campaign": prof["campaign"],
                "contact_name": contact_name,
            }, ensure_ascii=False),
        )
        db.add(t)
        created += 1
        prepared_names.append(f"{c.company_name} ({c.city})")

    if created > 0:
        _log_msg(
            db, "deniz", "hakan",
            f"{created} yeni GSM'li firma için iş özelinde VIP link & WhatsApp paketi hazırladım ({', '.join(prepared_names[:3])}{'...' if created > 3 else ''}). Denetimin için onaya gönderdim.",
            "handoff",
        )
        msgs += 1

    return {"tasks": created, "messages": msgs}


# ── 4. EMRE: Aktif Satış & Niyet Radarı Sorumlusu ────────────────────────────
# Sıcaklık, portalın her ziyarete verdiği intent_score'a (neredeyse hep 90+) veya notlardaki
# "kredi" kelimesine (portal adı "Fiyat & Kredi Portalı") göre DEĞİL, ziyaretçinin yaptığı
# gerçek hareketlere göre belirlenir. Etiketler search_query'de "[Canlı Ayak İzi - ...]" olarak gelir.
HOT_ACTION_MARKERS = (
    "dip fiyat", "son oluru", "teklif iste", "teklif isteği", "whatsapp tıklandı", "whatsapp görüşme",
    "telefonla ara", "randevu", "iskonto talebi", "numarasını tanımladı", "resimle takas",
    "muhasebecime", "anahtar teslim", "proforma teklifi açıldı",
)
CALC_ACTION_MARKERS = (
    "kredi planı inceleme", "taksit & takas hesapla", "takas + kredi hesap", "peşinat/takas sürgüsü",
    "vade seçildi", "peşinat seçildi",
)


def classify_signal_heat(search_query: Optional[str], notes: Optional[str], duration_seconds: Optional[int]) -> Optional[str]:
    """
    'critical' : takas fotoğrafı yükledi
    'high'     : doğrudan temas/teklif hareketi (dip fiyat sordu, teklif istedi, numarasını bıraktı...)
    'medium'   : kredi/takas hesabı yaptı VE en az 60 sn kaldı
    None       : sıcak değil (sadece linke tıkladı / gezindi)
    """
    # Türkçe güvenli küçük harf: Python'da "İ".lower() noktalı "i̇" üretir ("Teklif İste" eşleşmezdi)
    q = (search_query or "").replace("İ", "i").replace("I", "ı").lower()
    n = notes or ""
    if "TRADEIN_PHOTOS_JSON" in n or "Resimli Takas" in n:
        return "critical"
    if any(m in q for m in HOT_ACTION_MARKERS):
        return "high"
    if any(m in q for m in CALC_ACTION_MARKERS) and (duration_seconds or 0) >= 60:
        return "medium"
    return None


def _has_task_since(db: Session, task_type: str, since: Any, customer_id: Optional[int] = None, phone: Optional[str] = None) -> bool:
    """Bu kişi için, verilen andan SONRA (durumu ne olursa olsun) aynı türde görev açılmış mı?
    Onaylanan/reddedilen eski sinyal için tekrar tekrar görev açılmasını engeller."""
    if since is None:
        return False
    if isinstance(since, str):
        try:
            since = datetime.fromisoformat(since.replace("Z", "+00:00"))
        except ValueError:
            return False
    if getattr(since, "tzinfo", None) is not None:
        since = since.astimezone(timezone.utc).replace(tzinfo=None)
    q = db.query(AgentTask).filter(AgentTask.task_type == task_type, AgentTask.created_at >= since)
    if customer_id and q.filter(AgentTask.customer_id == customer_id).first():
        return True
    d = clean_phone_10(phone) if phone else ""
    if d:
        for t in q.order_by(desc(AgentTask.id)).limit(200).all():
            if clean_phone_10(t.phone) == d:
                return True
    return False


def run_emre(db: Session) -> Dict[str, int]:
    """
    Son 7 gündeki sıcak Canlı Niyet Radarı sinyallerini tarar;
    takas resmi, kredi hesabı veya uzun inceleme yapanları anında yakalayıp
    Kerem (Takas/Finans) ve Buse (Proforma)'ye paslar.
    """
    created = 0
    msgs = 0
    since = datetime.utcnow() - timedelta(days=7)

    try:
        with db.begin_nested():
            rows = db.execute(text(
                "SELECT id, source, company_name, city, phone, target_model, duration_seconds, "
                "intent_score, matched_customer_id, notes, created_at, search_query "
                "FROM web_intent_signals "
                "WHERE created_at >= :since "
                "ORDER BY id DESC LIMIT 60"
            ), {"since": since}).fetchall()
    except Exception:
        rows = []

    seen_keys = set()
    for r in rows:
        sid, src, cname, ccity, cphone, model, dur, score, mcid, notes, cat, squery = r
        notes_str = notes or ""
        heat = classify_signal_heat(squery, notes_str, dur)
        if not heat:
            continue
        has_tradein_photos = heat == "critical"
        has_calc = heat == "medium"

        d10 = clean_phone_10(cphone)
        if not d10 and not mcid:
            continue

        dedup_key = f"cid:{mcid}" if mcid else f"p:{d10}"
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        if _has_open_task(db, "hot_intent_followup", customer_id=mcid, phone=d10):
            continue
        if _has_task_since(db, "hot_intent_followup", cat, customer_id=mcid, phone=d10):
            continue  # bu sinyal zaten işlendi (onaylandı/reddedildi)

        clean_cname = re.sub(r"\s*\([^)]*WhatsApp[^)]*\)\s*", "", cname or "").strip() or "Sıcak Ziyaretçi"
        prio = heat if heat in ("critical", "high") else "medium"
        last_action = (squery or "").split(" • ")[-1].replace("[Canlı Ayak İzi - ", "").rstrip("]").strip()
        reason = "📸 Resimli Takas Talebi" if has_tradein_photos else (
            f"💳 Kredi / Takas Hesabı ({dur or 0} sn)" if has_calc else (last_action or "🔥 Teklif / temas hareketi")
        )

        fallback_reply = (
            f"Merhaba *{clean_cname}*,\n\n"
            f"Az önce 2026 IVECO fiyat & finansman ekranımızda *{model or 'ticari araçlarımızı'}* incelediğinizi gördüm. "
            f"{'Gönderdiğiniz takas bilgilerini inceledim; ' if has_tradein_photos else ''}"
            f"size özel net dip fiyat, takas düşümü ve 1M TL %0 faiz / KDV avantaj tablosunu hemen paylaşabilirim. "
            f"Uygun olduğunuzda 2 dakika görüşelim mi?\n\n"
            f"*Satış Sorumlusu Can Murat — 0544 622 59 31*"
        )
        wa_reply = generate_ai_whatsapp_message(
            f"IVECO ERC Samsun Satış Sorumlusu Can Murat (0544 622 59 31) adına az önce portalımızda "
            f"'{model or 'IVECO 2026'}' modelini inceleyen '{clean_cname}' firmasına ({reason}) kısa, doğal, "
            f"insan gibi bir Türkçe WhatsApp dönüş mesajı yaz. En fazla 4 kısa satır, baskısız ve yardımsever olsun.",
            fallback_reply,
        )

        t = AgentTask(
            agent_key="emre",
            target_agent_key="kerem",
            customer_id=mcid,
            company_name=clean_cname,
            city=norm_city_tr(ccity) if ccity else "Samsun",
            phone=cphone,
            task_type="hot_intent_followup",
            priority=prio,
            status=WAITING,
            title=f"🔥 Sıcak Sinyal: {clean_cname}",
            summary=f"{reason} • Model: {model or 'Genel Katalog'} • Kaynak: {src}",
            payload_json=json.dumps({
                "signal_id": sid,
                "target_model": model,
                "duration_seconds": dur,
                "has_tradein_photos": has_tradein_photos,
                "wa_message": wa_reply,
                "notes_preview": notes_str.split("||TRADEIN_PHOTOS_JSON:")[0][:300],
            }, ensure_ascii=False),
        )
        db.add(t)
        db.flush()
        _log_msg(
            db, "emre", "kerem",
            f"🔥 Sıcak müşteri yakaladım: {clean_cname} ({reason} — {model or 'IVECO'}). Takas/kredi ve %20 KDV özetini çıkarır mısın?",
            "alert", customer_id=mcid, task_id=t.id,
        )
        _notify_safe(
            db,
            title=f"Sıcak müşteri: {clean_cname}",
            message=f"{reason} • {model or 'Genel katalog'}. Dashboard'dan tek dokunuşla WhatsApp'tan dönebilirsiniz.",
            notification_type="hot_lead",
            url="/dashboard",
            related_entity_type="agent_task",
            related_entity_id=t.id,
            tag=f"hot-{t.id}",
        )
        created += 1
        msgs += 1
        if created >= 6:
            break

    return {"tasks": created, "messages": msgs}


# ── 5. KEREM: Takas, Finansman & Vergi (KDV/TCO) Uzmanı ──────────────────────
def _kerem_price_estimate(model: str) -> int:
    m = (model or "").lower()
    if "t-way" in m:
        return 5800000
    if "s-way" in m:
        return 4800000
    if "eurocargo" in m:
        return 3600000
    if "70c" in m:
        return 2950000
    return 2150000


KEREM_LOOKBACK_DAYS = 14


def run_kerem(db: Session, signal_id: Optional[int] = None) -> Dict[str, int]:
    """
    SADECE müşteri takas fotoğrafı yüklediğinde çalışır (sinyal notunda TRADEIN_PHOTOS_JSON).
    Sinyali doğrudan okur: müşterinin daha önce açık bir sıcak görevi olsa bile (ör. önce kredi
    hesabı yapıp sonra resim yükledi) takas paketi kaçmaz. Mevcut sıcak görev 'kritik'e yükseltilir.
    """
    created = 0
    msgs = 0
    since = datetime.utcnow() - timedelta(days=KEREM_LOOKBACK_DAYS)
    try:
        with db.begin_nested():
            if signal_id:
                rows = db.execute(text(
                    "SELECT id, company_name, city, phone, target_model, matched_customer_id, notes, created_at, search_query, duration_seconds "
                    "FROM web_intent_signals WHERE id = :sid"
                ), {"sid": signal_id}).fetchall()
            else:
                rows = db.execute(text(
                    "SELECT id, company_name, city, phone, target_model, matched_customer_id, notes, created_at, search_query, duration_seconds "
                    "FROM web_intent_signals WHERE created_at >= :since AND notes LIKE :mk "
                    "ORDER BY id DESC LIMIT 40"
                ), {"since": since, "mk": "%TRADEIN_PHOTOS_JSON%"}).fetchall()
    except Exception:
        rows = []

    seen = set()
    for r in rows:
        sid, cname, ccity, cphone, model, mcid, notes, cat, squery, dur = r
        if classify_signal_heat(squery, notes or "", dur) != "critical":
            continue  # takas resmi yok -> Kerem devreye girmez
        d10 = clean_phone_10(cphone)
        if not d10 and not mcid:
            continue
        key = f"cid:{mcid}" if mcid else f"p:{d10}"
        if key in seen:
            continue
        seen.add(key)
        if _has_open_task(db, "tradein_finance_pack", customer_id=mcid, phone=cphone):
            continue
        if _has_task_since(db, "tradein_finance_pack", cat, customer_id=mcid, phone=cphone):
            continue  # bu resimli talep zaten işlendi

        clean_cname = re.sub(r"\s*\([^)]*WhatsApp[^)]*\)\s*", "", cname or "").strip() or "Sıcak Ziyaretçi"

        # Aynı kişinin açık sıcak görevini bul ve kritik seviyeye çek
        hot = None
        hq = db.query(AgentTask).filter(
            AgentTask.task_type == "hot_intent_followup",
            AgentTask.status.in_(OPEN_STATUSES),
        ).order_by(desc(AgentTask.id)).limit(200).all()
        for ht in hq:
            if (mcid and ht.customer_id == mcid) or (d10 and clean_phone_10(ht.phone) == d10):
                hot = ht
                break
        if hot is not None:
            try:
                hp = json.loads(hot.payload_json or "{}")
            except Exception:
                hp = {}
            if not hp.get("has_tradein_photos"):
                hp["has_tradein_photos"] = True
                hp["tradein_signal_id"] = sid
                hot.payload_json = json.dumps(hp, ensure_ascii=False)
                hot.priority = "critical"
                hot.summary = f"📸 Resimli Takas Talebi • {hot.summary or ''}".strip(" •")
            model = model or hp.get("target_model")

        model = model or "Daily 35C / 70C"
        est_price = _kerem_price_estimate(model)
        kdv_shield = round(est_price * 0.20 / 1.20)
        amortisman_y1 = round((est_price - kdv_shield) * 0.20)
        zero_rate_monthly = round(1000000 / 12)

        t = AgentTask(
            agent_key="kerem",
            target_agent_key="emre",
            customer_id=mcid,
            company_name=clean_cname,
            city=norm_city_tr(ccity) if ccity else (hot.city if hot else None),
            phone=cphone or (hot.phone if hot else None),
            task_type="tradein_finance_pack",
            priority="critical",
            status=WAITING,
            title=f"💰 Takas + KDV Konuşma Notu: {clean_cname}",
            summary=(
                f"Takas resmi geldi! Ararken kullanılacak özet: {model} için ~{kdv_shield:,} TL %20 KDV + "
                f"~{amortisman_y1:,} TL 1. yıl amortisman + 1M TL %0 faiz ({zero_rate_monthly:,} TL/ay)."
            ).replace(",", "."),
            payload_json=json.dumps({
                "signal_id": sid,
                "source_task_id": hot.id if hot else None,
                "target_model": model,
                "kdv_shield_tl": kdv_shield,
                "amortisman_y1_tl": amortisman_y1,
                "zero_rate_monthly_tl": zero_rate_monthly,
                "has_tradein_photos": True,
                "trigger": "tradein_photos",
            }, ensure_ascii=False),
        )
        db.add(t)
        db.flush()
        _log_msg(
            db, "kerem", "emre",
            f"📸 {clean_cname} takas resmi yükledi! Ararken söyleyeceğin KDV (~{kdv_shield:,} TL) ve 1M %0 faiz notunu hazırladım.".replace(",", "."),
            "handoff", customer_id=mcid, task_id=t.id,
        )
        _notify_safe(
            db,
            title=f"Takas resmi geldi: {clean_cname}",
            message=f"{model} • KDV ~{kdv_shield:,} TL, 1M TL %0 faiz notu hazır.".replace(",", "."),
            notification_type="tradein_pack",
            url="/dashboard",
            related_entity_type="agent_task",
            related_entity_id=t.id,
            tag=f"tradein-{t.id}",
        )
        created += 1
        msgs += 1
        if created >= 5:
            break

    return {"tasks": created, "messages": msgs}


# ── 6. BUSE: Satış Destek, Proforma & Üstyapı Koordinatörü ───────────────────
BUSE_STAGES = ("proposal", "negotiation")
BUSE_SCAN_DAYS = 3  # tarama modunda sadece son 3 günde aşamaya geçenler (eski kayıtlar şişirmesin)
STAGE_LABELS_TR = {"proposal": "Teklif", "negotiation": "Pazarlık"}


def _has_recent_proforma(db: Session, customer_id: int, days: int = 14) -> bool:
    try:
        from app.modules.crm.models import ProformaInvoice
        cutoff = datetime.utcnow() - timedelta(days=days)
        rows = db.query(ProformaInvoice.created_at).filter(ProformaInvoice.customer_id == customer_id).all()
        for (ca,) in rows:
            if ca is None:
                continue
            if getattr(ca, "tzinfo", None) is not None:
                ca = ca.astimezone(timezone.utc).replace(tzinfo=None)
            if ca >= cutoff:
                return True
    except Exception:
        return False
    return False


def run_buse(db: Session, customer_id: Optional[int] = None) -> Dict[str, int]:
    """
    ÖNCE KONUŞMA KURALI: Buse soğuk ziyaretçiye proforma çıkarmaz!
    Müşteri Pipeline'da 'proposal' (Teklif) veya 'negotiation' (Pazarlık) aşamasına GEÇTİĞİ ANDA
    (customer_id ile) o müşteri için proforma & üstyapı taslağı hazırlar ve telefona bildirir.
    customer_id verilmezse yalnızca son 3 günde aşamaya geçmiş, gerçek proforması olmayan müşterileri tarar.
    """
    created = 0
    msgs = 0
    q = db.query(Customer).filter(
        Customer.is_active == True,
        Customer.pipeline_stage.in_(list(BUSE_STAGES)),
    )
    if customer_id:
        ready_deals = q.filter(Customer.id == customer_id).all()
    else:
        cutoff = datetime.utcnow() - timedelta(days=BUSE_SCAN_DAYS)
        ready_deals = q.filter(Customer.updated_at >= cutoff).order_by(desc(Customer.updated_at)).limit(5).all()

    for c in ready_deals:
        if _has_open_task(db, "proforma_draft", customer_id=c.id):
            continue
        if _has_recent_proforma(db, c.id):
            continue  # resmi proforma zaten düzenlenmiş
        prof = classify_business_profile(c.company_name, c.sector)
        stage_tr = STAGE_LABELS_TR.get(c.pipeline_stage, c.pipeline_stage)
        t = AgentTask(
            agent_key="buse",
            target_agent_key="hakan",
            customer_id=c.id,
            company_name=c.company_name,
            city=c.city,
            phone=c.phone,
            task_type="proforma_draft",
            priority="high",
            status=WAITING,
            title=f"📋 Proforma Hazır ({stage_tr} Aşaması): {c.company_name}",
            summary=f"Müşteri {stage_tr.lower()} aşamasına geçti • Önerilen: {prof['vehicle_label']} + {prof['bodywork']}.",
            payload_json=json.dumps({
                "recommended_bodywork": prof["bodywork"],
                "recommended_vehicle": prof["vehicle_label"],
                "proforma_url": f"/customers/{c.id}/proforma/new",
                "stage": c.pipeline_stage,
                "trigger": "stage_change" if customer_id else "scan",
            }, ensure_ascii=False),
        )
        db.add(t)
        db.flush()
        _log_msg(
            db, "buse", "hakan",
            f"{stage_tr} aşamasına geçen {c.company_name} için proforma kısayolu ve üstyapı önerisi hazır.",
            "handoff", customer_id=c.id, task_id=t.id,
        )
        _notify_safe(
            db,
            title=f"Proforma taslağı hazır: {c.company_name}",
            message=f"{stage_tr} aşaması • {prof['vehicle_label']} + {prof['bodywork']}.",
            notification_type="proforma_draft",
            url=f"/customers/{c.id}",
            related_entity_type="agent_task",
            related_entity_id=t.id,
            tag=f"proforma-{t.id}",
        )
        created += 1
        msgs += 1

    return {"tasks": created, "messages": msgs}


def _buse_worker(customer_id: int) -> None:
    from app.core.database import SessionLocal
    db = SessionLocal()
    try:
        run_buse(db, customer_id=customer_id)
        db.commit()
    except Exception as exc:
        db.rollback()
        print(f"[Buse Trigger] Hata: {exc}")
    finally:
        db.close()


def trigger_buse_on_stage_change(customer_id: Optional[int], old_stage: Optional[str], new_stage: Optional[str]) -> bool:
    """
    Pipeline aşaması teklif/pazarlık'a GEÇTİĞİNDE (önceden bu aşamalarda değilse) Buse'yi arka planda
    tek müşteri için çalıştırır. Çağıran taraf commit'ten SONRA çağırmalı.
    """
    if not customer_id or new_stage not in BUSE_STAGES or old_stage in BUSE_STAGES:
        return False
    _threading.Thread(target=_buse_worker, args=(customer_id,), daemon=True).start()
    return True


# ── 7. MERVE: Filo Yenileme & Müşteri Sadakat Sorumlusu ──────────────────────
def run_merve(db: Session) -> Dict[str, int]:
    """
    1) VIP linki 48+ saat önce atılıp henüz tıklamayan müşterilere nazik takip hatırlatması çıkarır.
    2) Eski araçlı (model yılı <= 2021) filo yenileme fırsatlarını tespit eder.
    """
    created = 0
    msgs = 0
    cutoff_48h = datetime.utcnow() - timedelta(hours=48)

    stale_sent = db.query(Customer).filter(
        Customer.is_active == True,
        Customer.vip_link_status == "sent",
        Customer.vip_link_sent_at.isnot(None),
        Customer.vip_link_sent_at <= cutoff_48h,
        Customer.phone.isnot(None),
    ).order_by(Customer.vip_link_sent_at.asc()).limit(5).all()

    for c in stale_sent:
        if _has_open_task(db, "fleet_renewal", customer_id=c.id):
            continue
        wa_followup = (
            f"Sayın *{c.company_name}* Yetkilisi, tekrar merhaba.\n\n"
            f"Geçtiğimiz günlerde paylaştığım 2026 IVECO fiyat, takas ve 1M TL %0 faiz bağlantısını inceleme fırsatınız oldu mu? "
            f"Mevcut aracınız için takas ön değeri veya yıl sonu %20 KDV avantajıyla ilgili sorularınız olursa 2 dakika görüşebiliriz.\n\n"
            f"*Satış Sorumlusu Can Murat — 0544 622 59 31*"
        )
        t = AgentTask(
            agent_key="merve",
            target_agent_key="emre",
            customer_id=c.id,
            company_name=c.company_name,
            city=c.city,
            phone=c.phone,
            task_type="fleet_renewal",
            priority="medium",
            status=WAITING,
            title=f"🔄 48 Saat VIP Takibi: {c.company_name}",
            summary="VIP link 48+ saat önce gönderildi, henüz tıklama yok. Nazik hatırlatma mesajı hazır.",
            payload_json=json.dumps({"wa_message": wa_followup, "reason": "48h_vip_followup"}, ensure_ascii=False),
        )
        db.add(t)
        db.flush()
        _log_msg(
            db, "merve", "emre",
            f"48 saat unutma kalkanı: {c.company_name} VIP linkini henüz açmadı, nazik takip mesajını hazırlayıp onay kutusuna bıraktım.",
            "handoff", customer_id=c.id, task_id=t.id,
        )
        created += 1
        msgs += 1

    return {"tasks": created, "messages": msgs}


# ── 8. HAKAN: Satış Müdürü & Ekip Koordinatörü (Denetçi) ─────────────────────
def run_hakan(db: Session) -> Dict[str, Any]:
    """
    1) Bekleyen tüm görevleri denetler:
       - Zaten VIP link atılmış müşteriye yeni vip_outreach_ready görevi açıldıysa OTOMATİK ENGELLER (çift gönderim kalkanı).
       - Temiz görevleri `audited_by_manager=True` onaylar.
    2) Can Murat için canlı Yönetici Özeti (daily_briefing) üretir.
    """
    msgs = 0
    audited_pass = 0
    audited_block = 0

    # Bayat görevleri otomatik kapat (onay kutusu şişmesin).
    # Sıcak sinyaller 14 gün bekler; 12. günde telefona "2 gün sonra arşivlenecek" hatırlatması gider.
    now_utc = datetime.utcnow()
    stale_cutoff = now_utc - timedelta(days=DEFAULT_ARCHIVE_DAYS)
    hot_cutoff = now_utc - timedelta(days=HOT_ARCHIVE_DAYS)
    stale_tasks = db.query(AgentTask).filter(
        AgentTask.status.in_(OPEN_STATUSES),
        AgentTask.created_at < stale_cutoff,
    ).all()
    for st in stale_tasks:
        is_hot = st.task_type in LONG_KEEP_TASK_TYPES
        if is_hot and st.created_at >= hot_cutoff:
            continue
        st.status = "rejected"
        st.audit_note = f"Hakan (Müdür): {HOT_ARCHIVE_DAYS if is_hot else DEFAULT_ARCHIVE_DAYS} günü geçtiği için otomatik arşivlendi."
        st.resolved_at = now_utc
        audited_block += 1

    reminder_cutoff = now_utc - timedelta(days=HOT_REMINDER_DAYS)
    to_remind = db.query(AgentTask).filter(
        AgentTask.status.in_(OPEN_STATUSES),
        AgentTask.task_type.in_(HOT_TASK_TYPES),
        AgentTask.created_at < reminder_cutoff,
        AgentTask.created_at >= hot_cutoff,
    ).all()
    for rt in to_remind:
        try:
            rp = json.loads(rt.payload_json or "{}")
        except Exception:
            rp = {}
        if rp.get("archive_reminder_sent"):
            continue
        rp["archive_reminder_sent"] = now_utc.isoformat()
        rt.payload_json = json.dumps(rp, ensure_ascii=False)
        _notify_safe(
            db,
            title=f"2 gün sonra arşivlenecek: {rt.company_name or 'sıcak müşteri'}",
            message=f"{rt.summary or rt.title} — {HOT_REMINDER_DAYS} gündür dönüş yapılmadı.",
            notification_type="hot_lead_reminder",
            url="/dashboard",
            related_entity_type="agent_task",
            related_entity_id=rt.id,
            tag=f"hot-reminder-{rt.id}",
        )

    # Önce konuşma kuralı: Daha konuşulmamış soğuk ziyaretçilere açılmış eski proforma/finans taslaklarını temizle
    premature = db.query(AgentTask).filter(
        AgentTask.status.in_(OPEN_STATUSES),
        AgentTask.task_type.in_(["proforma_draft", "tradein_finance_pack"]),
    ).all()
    for pt in premature:
        if pt.task_type == "proforma_draft":
            cust = db.query(Customer).filter(Customer.id == pt.customer_id).first() if pt.customer_id else None
            if cust and cust.pipeline_stage in ("won", "lost"):
                pt.status = "rejected"
                pt.audit_note = f"Hakan (Müdür): Müşteri {'kazanıldı' if cust.pipeline_stage == 'won' else 'kaybedildi'}, proforma taslağı kapatıldı."
                pt.resolved_at = datetime.utcnow()
                audited_block += 1
            elif not cust or cust.pipeline_stage not in ("proposal", "negotiation"):
                pt.status = "rejected"
                pt.audit_note = "Hakan (Müdür): Müşteriyle önce konuşulmalı, erken proforma kaldırıldı."
                pt.resolved_at = datetime.utcnow()
                audited_block += 1
            elif _has_recent_proforma(db, cust.id, days=max(1, (datetime.utcnow() - (pt.created_at or datetime.utcnow())).days + 1)):
                pt.status = "rejected"
                pt.audit_note = "Hakan (Müdür): Resmi proforma düzenlendi, taslak görevi kapatıldı."
                pt.resolved_at = datetime.utcnow()
                audited_block += 1
        elif pt.task_type == "tradein_finance_pack":
            try:
                p = json.loads(pt.payload_json or "{}")
            except Exception:
                p = {}
            if not p.get("has_tradein_photos"):
                pt.status = "rejected"
                pt.audit_note = "Hakan (Müdür): Takas resmi yok, önce telefon/WhatsApp teması öncelikli."
                pt.resolved_at = datetime.utcnow()
                audited_block += 1

    unaudited = db.query(AgentTask).filter(
        AgentTask.status.in_(OPEN_STATUSES),
        AgentTask.audited_by_manager == False,
    ).all()

    for t in unaudited:
        if t.status not in OPEN_STATUSES:
            continue  # bu turda arşivlendi/kaldırıldı (oturum autoflush kapalı olabilir)
        if t.task_type == "vip_outreach_ready" and t.customer_id:
            cust = db.query(Customer).filter(Customer.id == t.customer_id).first()
            if cust and cust.vip_link_status in ("sent", "opened"):
                t.status = "rejected"
                t.audited_by_manager = True
                t.audit_note = "Hakan (Müdür) Engelledi: Bu müşteriye daha önce VIP link gönderilmiş!"
                t.resolved_at = datetime.utcnow()
                _log_msg(
                    db, "hakan", t.agent_key,
                    f"⛔ Çift gönderim engellendi: {t.company_name} zaten VIP link almış, kuyruktan çıkardım.",
                    "audit_block", customer_id=t.customer_id, task_id=t.id,
                )
                audited_block += 1
                msgs += 1
                continue

        t.audited_by_manager = True
        t.audit_note = "✅ Hakan (Satış Müdürü) denetiminden geçti — Can Murat onayına hazır."
        audited_pass += 1

    # Canlı Yönetici Özeti hesapla
    total_cust = db.query(Customer).filter(Customer.is_active == True).count()
    vip_sent = db.query(Customer).filter(Customer.is_active == True, Customer.vip_link_status.in_(["sent", "opened"])).count()
    pending_total = db.query(AgentTask).filter(AgentTask.status.in_(OPEN_STATUSES)).count()
    hot_pending = db.query(AgentTask).filter(
        AgentTask.status.in_(OPEN_STATUSES),
        AgentTask.task_type.in_(["hot_intent_followup", "tradein_finance_pack", "proforma_draft"]),
    ).count()
    vip_ready_pending = db.query(AgentTask).filter(
        AgentTask.status.in_(OPEN_STATUSES),
        AgentTask.task_type == "vip_outreach_ready",
    ).count()

    briefing_text = (
        f"👔 Satış Müdürü Hakan Günlük Özet — Toplam {total_cust:,} aktif CRM müşterisi | "
        f"{vip_sent:,} VIP gönderildi/incelendi | Onay kutunda {hot_pending} sıcak fırsat/proforma ve "
        f"{vip_ready_pending} iş-özelinde hazır VIP paketi bekliyor."
    ).replace(",", ".")

    if audited_pass > 0 or audited_block > 0:
        _log_msg(
            db, "hakan", "can_murat",
            f"Denetim tamam: {audited_pass} görev onaylandı, {audited_block} mükerrer engellendi. {briefing_text}",
            "report",
        )
        msgs += 1

    return {
        "tasks": 0,
        "messages": msgs,
        "audited_pass": audited_pass,
        "audited_block": audited_block,
        "briefing": briefing_text,
        "pending_total": pending_total,
    }


def build_daily_brief(db: Session, force: bool = False) -> Optional[Dict[str, Any]]:
    """
    Ajanların ayrı ayrı yazdığı raporların yerine her sabah tek bir özet üretir (Gemini kullanmaz).
    Gün içinde bir kez oluşturulur; force=True ile yeniden üretilebilir.
    """
    now = datetime.utcnow()
    day_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    if not force:
        exists = db.query(AgentTask.id).filter(
            AgentTask.task_type == "daily_brief",
            AgentTask.created_at >= day_start,
        ).first()
        if exists:
            return None

    open_q = db.query(AgentTask).filter(AgentTask.status.in_(OPEN_STATUSES))
    hot = open_q.filter(AgentTask.task_type.in_(HOT_TASK_TYPES)).order_by(desc(AgentTask.id)).all()
    followups = open_q.filter(AgentTask.task_type == "fleet_renewal").count()
    vip_ready = open_q.filter(AgentTask.task_type.in_(("vip_outreach_ready", "scheduled_vip_draft"))).count()
    proformas = open_q.filter(AgentTask.task_type.in_(("proforma_draft", "scheduled_proforma"))).count()

    since_24h = now - timedelta(hours=24)
    visits_24h = 0
    hot_24h = 0
    try:
        rows = db.execute(text(
            "SELECT search_query, notes, duration_seconds FROM web_intent_signals WHERE created_at >= :since"
        ), {"since": since_24h}).fetchall()
        visits_24h = len(rows)
        hot_24h = sum(1 for r in rows if classify_signal_heat(r[0], r[1], r[2]))
    except Exception:
        pass
    vip_sent_24h = db.query(Customer).filter(Customer.vip_link_sent_at >= since_24h).count()

    dup_count = 0
    try:
        from app.modules.agents.tool_registry import _tool_deduplicate_and_standardize_records
        dup_count = int(_tool_deduplicate_and_standardize_records(db, {"limit": 20}, dry_run=True).get("duplicate_proposals_count") or 0)
    except Exception:
        pass

    kaan_line = ""
    try:
        from app.modules.agents.tool_registry import places_access_status
        from app.modules.discovery.models import DiscoveredCompany
        ps = places_access_status()
        new_disc = db.query(DiscoveredCompany).filter(DiscoveredCompany.discovered_at >= now - timedelta(days=7)).count()
        kaan_line = (
            f"Kaan: son 7 günde {new_disc} yeni firma keşfedildi."
            if ps.get("ok") else f"Kaan durduruldu: {ps.get('message')}"
        )
    except Exception:
        pass

    hot_names = [f"{t.company_name or 'İsimsiz'}" for t in hot[:3]]
    lines = [
        f"Sıcak müşteri bekliyor: {len(hot)}" + (f" ({', '.join(hot_names)}{'...' if len(hot) > 3 else ''})" if hot else ""),
        f"48 saat takip mesajı: {followups}",
        f"Hazır VIP paketi: {vip_ready}",
        f"Proforma taslağı: {proformas}",
        f"Son 24 saatte portal hareketi: {visits_24h} (sıcak: {hot_24h}), gönderilen VIP link: {vip_sent_24h}",
        f"Olası mükerrer kayıt: {dup_count}",
    ]
    if kaan_line:
        lines.append(kaan_line)
    summary = "\n".join(lines)
    title = f"Sabah özeti — {(now + timedelta(hours=3)).strftime('%d.%m.%Y')}"

    payload = {
        "hot_pending": len(hot),
        "hot_names": hot_names,
        "followups_pending": followups,
        "vip_ready": vip_ready,
        "proformas_pending": proformas,
        "portal_visits_24h": visits_24h,
        "portal_hot_24h": hot_24h,
        "vip_sent_24h": vip_sent_24h,
        "duplicate_proposals_count": dup_count,
        "kaan": kaan_line,
    }
    t = AgentTask(
        agent_key="hakan",
        target_agent_key="can_murat",
        task_type="daily_brief",
        priority="medium",
        status="COMPLETED",
        audited_by_manager=True,
        title=title,
        summary=summary,
        payload_json=json.dumps(payload, ensure_ascii=False),
        evidence_json=json.dumps(["db://agent_tasks", "db://web_intent_signals", "db://customers"], ensure_ascii=False),
        model_id="deterministic",
        resolved_at=now,
    )
    db.add(t)
    db.flush()
    _log_msg(db, "hakan", "can_murat", f"{title}\n{summary}", "report", task_id=t.id)

    push_body = f"{len(hot)} sıcak müşteri, {followups} takip mesajı, {vip_ready} VIP paketi bekliyor."
    _notify_safe(
        db,
        title=title,
        message=push_body,
        notification_type="daily_brief",
        url="/ai-ekip",
        related_entity_type="agent_task",
        related_entity_id=t.id,
        tag="daily-brief",
    )
    return {"task_id": t.id, "summary": summary}
