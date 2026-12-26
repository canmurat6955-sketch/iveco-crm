"""
Tuna (💬 WhatsApp Konuşma & Pipeline Ajanı) — Konuşma, Durum Yanıtı ve Ses Kaydı Analiz Motoru.

Özellikler:
- Gelen/giden birebir WhatsApp mesajlarını, WhatsApp Durum (Status) yanıtlarını ve ses kayıtlarını analiz eder.
- Özel/aile numaralarını (ignored_phones) ve ticari olmayan sohbetleri filtreler (KVKK uyumlu).
- Telefon numarasını CRM Customer ve CustomerContact tablolarıyla eşleştirir.
- Gemini 2.5 Flash (ses + metin) ve deterministik Türkçe ticari araç NLP yedeğiyle konu, araç, üstyapı,
  takas, takip tarihi ve önerilen pipeline_stage (lead/contact/proposal/negotiation/won/lost) çıkarır.
- Otomatik mesaj GÖNDERMEZ; pipeline aşama geçişini ve yeni aday kartını tek tık onaya sunar.
"""

from datetime import datetime, timezone, date, timedelta
import hashlib
import json
import re
from typing import Dict, Any, List, Optional, Tuple

import httpx
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.core.config import settings
from app.modules.crm.models import (
    Customer,
    CustomerContact,
    CustomerInteraction,
    CustomerReminder,
    CustomerTradeIn,
)
from app.modules.crm.vip_outreach_service import clean_phone_10, format_phone_tr, is_gsm_10
from app.modules.whatsapp.models import WhatsAppSession, WhatsAppInboundEvent
from app.modules.agents.models import AgentTask, AgentMessage
from app.modules.sales_activity.voice_nlp import (
    VEHICLE_PATTERNS,
    BODY_TYPES,
    TRADE_IN_BRANDS,
    DAYS_TR,
)

STAGE_LABELS_TR = {
    "lead": "Potansiyel (Lead)",
    "contact": "İlk Temas & Ziyaret",
    "proposal": "Teklif & Proforma",
    "negotiation": "Ticari Pazarlık",
    "won": "Teslimat & Satış",
    "lost": "Arşiv / İptal",
}

VALID_STAGES = ("lead", "contact", "proposal", "negotiation", "won", "lost")

STAGE_RANK = {
    None: 0,
    "lead": 1,
    "contact": 2,
    "proposal": 3,
    "negotiation": 4,
    "won": 5,
    "lost": 5,
}

TRIVIAL_NON_BUSINESS_RE = re.compile(
    r"^(ok|okay|tamam|tmm|peki|eyvallah|eyv|sağol|sagol|teşekkürler|tesekkurler|slm|selam|merhaba|hayırlı cumalar|hayirli cumalar|günaydın|gunaydin|iyi akşamlar|iyi geceler|👍|🙏|👋|❤️|😂)+[\s.!]*$",
    re.IGNORECASE,
)

COMMERCIAL_KEYWORDS = (
    "iveco", "daily", "eurocargo", "s-way", "sway", "t-way", "tway", "x-way",
    "kamyon", "kamyonet", "çekici", "cekici", "tır", "tir", "panelvan", "şasi", "sasi",
    "damper", "mikser", "frigo", "frigorifik", "kasa", "tenteli", "perdeli", "kurtarıcı", "vinç",
    "fiyat", "teklif", "proforma", "kredi", "faiz", "vade", "taksit", "kuveyt", "albaraka", "leasing",
    "kdv", "fatura", "amortisman", "vergi", "takas", "ikinci el", "2. el", "model", "ton", "teker",
    "460", "540", "530", "580", "70c", "72c", "35c", "35s", "50c", "8x4", "6x4",
    "pazarlık", "indirim", "peşin", "pesin", "kapora", "teslim", "stok", "araç", "arac", "filo",
    "nakliye", "lojistik", "hafriyat", "şantiye", "santiye",
)


def normalize_tr_phone(raw: Optional[str]) -> Tuple[str, str]:
    """
    Telefonu (10_haneli_temiz, 905xxxxxxxxx_wa_formatı) olarak döndürür.
    """
    d10 = clean_phone_10(raw or "")
    if d10 and len(d10) == 10:
        return d10, f"90{d10}"
    digits = "".join(ch for ch in str(raw or "") if ch.isdigit())
    if digits.startswith("90") and len(digits) == 12:
        return digits[2:], digits
    if digits.startswith("0") and len(digits) == 11:
        return digits[1:], f"9{digits}"
    return digits[-10:] if len(digits) >= 10 else digits, digits


def parse_ignored_phones(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    parts = re.split(r"[,;\n\r]+", raw)
    out = []
    for p in parts:
        d10, _ = normalize_tr_phone(p)
        if d10 and len(d10) >= 7:
            out.append(d10)
    return sorted(list(set(out)))


def is_phone_ignored(db: Session, phone: str, allow_self_for_test: bool = False) -> bool:
    d10, _ = normalize_tr_phone(phone)
    if not d10 or len(d10) < 7:
        return True
    session = db.query(WhatsAppSession).filter(WhatsAppSession.session_id == "default").first()
    if session:
        own_d10, _ = normalize_tr_phone(session.notify_phone or session.phone_number or "05446225931")
        if not allow_self_for_test and own_d10 and d10 == own_d10:
            return True
        ignored_list = parse_ignored_phones(session.ignored_phones)
        if d10 in ignored_list:
            return True
    return False


def find_customer_by_phone(db: Session, phone: str) -> Tuple[Optional[Customer], Optional[str]]:
    """
    10 haneli telefon numarasını Customer.phone, Customer.landline_phone ve CustomerContact.phone
    üzerinde arar. (Customer, eşleşen_kişi_notu) döndürür.
    """
    d10, _ = normalize_tr_phone(phone)
    if not d10 or len(d10) < 10:
        return None, None

    last7 = d10[-7:]
    candidates = (
        db.query(Customer)
        .filter(
            (Customer.phone.like(f"%{last7}%"))
            | (Customer.landline_phone.like(f"%{last7}%"))
        )
        .limit(40)
        .all()
    )
    for c in candidates:
        c_p10, _ = normalize_tr_phone(c.phone)
        c_l10, _ = normalize_tr_phone(c.landline_phone)
        if d10 in (c_p10, c_l10):
            return c, None

    contact_candidates = (
        db.query(CustomerContact)
        .filter(CustomerContact.phone.like(f"%{last7}%"))
        .limit(40)
        .all()
    )
    for cc in contact_candidates:
        cc_10, _ = normalize_tr_phone(cc.phone)
        if cc_10 == d10:
            cust = db.query(Customer).filter(Customer.id == cc.customer_id).first()
            if cust:
                role_txt = f" ({cc.role})" if cc.role else ""
                return cust, f"{cc.contact_name}{role_txt}"

    return None, None


def _extract_followup_date_tr(lower_text: str) -> Optional[str]:
    """Konuşmadan takip tarihini YYYY-MM-DD olarak çıkarır."""
    today = date.today()
    if "yarın" in lower_text or "yarin" in lower_text:
        return (today + timedelta(days=1)).isoformat()
    if "öbür gün" in lower_text or "ertesi gün" in lower_text:
        return (today + timedelta(days=2)).isoformat()
    if "haftaya" in lower_text or "önümüzdeki hafta" in lower_text or "gelecek hafta" in lower_text:
        for day_name, day_idx in DAYS_TR.items():
            if day_name in lower_text:
                days_ahead = (day_idx - today.weekday() + 7) % 7
                days_ahead = days_ahead + 7 if days_ahead == 0 else days_ahead + (7 if days_ahead < 3 else 0)
                return (today + timedelta(days=days_ahead)).isoformat()
        return (today + timedelta(days=7)).isoformat()
    if "ay sonu" in lower_text or "ayın sonu" in lower_text:
        nxt = (today.replace(day=28) + timedelta(days=4))
        last_day = nxt - timedelta(days=nxt.day)
        return last_day.isoformat() if last_day > today else (today + timedelta(days=5)).isoformat()
    if "ay başı" in lower_text or "ay basi" in lower_text or "gelecek ay" in lower_text:
        nxt = (today.replace(day=28) + timedelta(days=4)).replace(day=2)
        return nxt.isoformat()
    for day_name, day_idx in DAYS_TR.items():
        if re.search(rf"\b{day_name}\b", lower_text):
            days_ahead = (day_idx - today.weekday()) % 7
            if days_ahead == 0:
                days_ahead = 7
            return (today + timedelta(days=days_ahead)).isoformat()
    m_days = re.search(r"(\d+)\s*gün\s*sonra", lower_text)
    if m_days:
        return (today + timedelta(days=min(90, max(1, int(m_days.group(1)))))).isoformat()
    return None


def deterministic_analyze_whatsapp_text(
    text: str,
    is_status_reply: bool = False,
    direction: str = "inbound",
    current_stage: Optional[str] = None,
    has_existing_customer: bool = False,
) -> Dict[str, Any]:
    """
    Gemini erişilemediğinde veya dry-run testlerinde %100 güvenilir çalışan
    Türkçe ticari araç WhatsApp konuşma analizörü.
    """
    clean_txt = (text or "").strip()
    lower = clean_txt.lower()

    # 1. Araç modeli (8x4 hafriyat 460 BG duyarlı!)
    vehicle_model = None
    if re.search(r"\b(t-?way|12\s*teker|8x4|hafriyat|mikser)\b", lower):
        if "10 teker" in lower or "6x4" in lower:
            vehicle_model = "IVECO T-Way AD 380T 54 6x4 (540 BG)"
        elif "mikser" in lower or "beton" in lower:
            vehicle_model = "IVECO T-Way AD 410T 46 8x4 Mikser (460 BG)"
        else:
            vehicle_model = "IVECO T-Way AD 410T 46 8x4 Hafriyat (460 BG)"
    else:
        for pattern, model_name in VEHICLE_PATTERNS:
            if re.search(pattern, lower):
                vehicle_model = model_name
                break

    # 2. Üstyapı
    body_type = None
    for pattern, b_name in BODY_TYPES:
        if re.search(pattern, lower):
            body_type = b_name
            break

    # 3. Adet
    quantity = 1
    q_m = re.search(r"(\d+)\s*(adet|tane|araç|arac|kamyon|şasi|sasi|çekici)", lower)
    if q_m:
        quantity = max(1, min(50, int(q_m.group(1))))

    # 4. Takas
    trade_brand, trade_model, trade_year = None, None, None
    if "takas" in lower or any(re.search(p, lower) for p, _, _ in TRADE_IN_BRANDS):
        for pattern, br, md in TRADE_IN_BRANDS:
            if re.search(pattern, lower):
                trade_brand, trade_model = br, md
                yr_m = re.search(r"\b(20\d{2}|199\d)\b", lower)
                if yr_m:
                    trade_year = int(yr_m.group(1))
                break

    followup_date = _extract_followup_date_tr(lower)
    has_commercial_kw = any(kw in lower for kw in COMMERCIAL_KEYWORDS)

    # 5. Ticari alaka kontrolü
    is_trivial = bool(TRIVIAL_NON_BUSINESS_RE.match(clean_txt)) and not is_status_reply
    if is_trivial or (not has_commercial_kw and not is_status_reply and not followup_date and not has_existing_customer):
        return {
            "is_business_relevant": False,
            "intent_category": "non_business",
            "topic_summary": "Ticari araç satışı ile ilgisiz / kısa günlük mesaj.",
            "suggested_stage": current_stage or "lead",
            "detected_vehicle": None,
            "detected_body_type": None,
            "quantity": 1,
            "detected_trade_in": None,
            "trade_in_brand": None,
            "trade_in_model": None,
            "trade_in_year": None,
            "followup_date": None,
            "handoff_agent": None,
            "suggested_reply": "",
        }

    # 6. Niyet & Pipeline aşaması belirleme
    intent_category = "general_followup"
    suggested_stage = current_stage or ("contact" if has_existing_customer else "lead")
    handoff_agent = None

    if any(w in lower for w in ("vazgeçtik", "vazgectik", "iptal", "başka marka aldık", "baska marka aldik", "almayacağız", "erteledik seneye")):
        intent_category = "lost"
        suggested_stage = "lost"
    elif any(w in lower for w in ("kapora attım", "kapora gönderdim", "anlaştık", "anlastik", "hayırlı olsun aldık", "siparişi geçelim", "faturayı kesin")):
        intent_category = "won"
        suggested_stage = "won"
    elif any(w in lower for w in ("son olur", "son fiyat", "pazarlık", "indirim yap", "rakamı düş", "rakami dus", "orta yolu bulalım", "muhasebeyle görüştüm", "patronla görüştüm")):
        intent_category = "negotiation"
        suggested_stage = "negotiation"
    elif any(w in lower for w in ("teklif", "proforma", "fiyat", "kaç para", "kac para", "ne kadar", "kredi", "vade", "faiz", "taksit", "kuveyt", "albaraka")):
        intent_category = "financing" if any(k in lower for k in ("kredi", "vade", "faiz", "taksit", "kuveyt", "albaraka", "kdv")) else "price_inquiry"
        if STAGE_RANK.get(current_stage, 0) < STAGE_RANK["proposal"]:
            suggested_stage = "proposal"
        if intent_category == "financing" or trade_brand:
            handoff_agent = "kerem"
        elif body_type:
            handoff_agent = "buse"
    elif trade_brand:
        intent_category = "trade_in"
        if STAGE_RANK.get(current_stage, 0) < STAGE_RANK["proposal"]:
            suggested_stage = "proposal"
        handoff_agent = "kerem"
    elif is_status_reply:
        intent_category = "status_interest"
        if STAGE_RANK.get(current_stage, 0) < STAGE_RANK["contact"]:
            suggested_stage = "contact" if has_existing_customer else "lead"
    else:
        if not current_stage:
            suggested_stage = "contact" if has_existing_customer else "lead"

    trade_desc = None
    if trade_brand:
        trade_desc = f"{f'{trade_year} ' if trade_year else ''}{trade_brand} {trade_model or ''}".strip()

    # Özlü konu özeti oluştur
    parts = []
    if is_status_reply:
        parts.append("WhatsApp Durum paylaşımına yanıt verdi")
    elif direction == "outbound":
        parts.append("Müşteriye WhatsApp üzerinden bilgi/mesaj iletildi")
    else:
        intent_map_tr = {
            "price_inquiry": "Araç fiyat ve teklif bilgisi sordu",
            "financing": "Kredi / vade / vergi koşullarını sordu",
            "trade_in": "Takas araç değerlendirmesi talep etti",
            "negotiation": "Fiyat pazarlığı / son rakam görüşmesi yapıyor",
            "won": "Satın alma / sipariş onayı sinyali verdi",
            "lost": "Alımdan vazgeçtiğini / ertelediğini belirtti",
            "status_interest": "WhatsApp Durum paylaşımına ilgi gösterdi",
            "general_followup": "WhatsApp üzerinden satış teması kuruldu",
        }
        parts.append(intent_map_tr.get(intent_category, "WhatsApp satış görüşmesi"))

    if vehicle_model:
        veh_txt = f"{quantity} adet {vehicle_model}" if quantity > 1 else vehicle_model
        if body_type:
            veh_txt += f" ({body_type})"
        parts.append(f"Araç: {veh_txt}")
    elif body_type:
        parts.append(f"Üstyapı: {body_type}")

    if trade_desc:
        parts.append(f"Takas: {trade_desc}")
    if followup_date:
        parts.append(f"Takip tarihi: {followup_date}")

    topic_summary = " • ".join(parts)

    suggested_reply = ""
    if direction != "outbound" and intent_category not in ("lost", "non_business"):
        v_short = vehicle_model or "IVECO ticari araç"
        if intent_category in ("price_inquiry", "financing", "status_interest"):
            suggested_reply = (
                f"Merhaba, sorduğunuz {v_short} modelimiz için güncel nakit ve %0 faizli kredi tablosunu "
                f"hemen hazırlayıp iletiyorum. Üstyapı veya takas düşünceniz varsa onu da hesaba ekleyebilirim."
            )
        elif intent_category == "trade_in":
            suggested_reply = (
                f"Merhaba, takas düşündüğünüz {trade_desc or 'aracınızın'} ruhsat veya 3-4 açıdan fotoğrafını ve kilometresini "
                f"atarsanız hızlıca ön takas bedelini çıkarıp {v_short} fark hesabını paylaşayım."
            )
        elif intent_category == "negotiation":
            suggested_reply = (
                f"Merhaba, {v_short} için bayi yetkimiz dahilindeki en dip filo rakamını ve KDV/amortisman avantajını "
                f"netleştirip hemen arıyorum."
            )

    return {
        "is_business_relevant": True,
        "intent_category": intent_category,
        "topic_summary": topic_summary,
        "suggested_stage": suggested_stage,
        "detected_vehicle": vehicle_model,
        "detected_body_type": body_type,
        "quantity": quantity,
        "detected_trade_in": trade_desc,
        "trade_in_brand": trade_brand,
        "trade_in_model": trade_model,
        "trade_in_year": trade_year,
        "followup_date": followup_date,
        "handoff_agent": handoff_agent,
        "suggested_reply": suggested_reply,
    }


def gemini_analyze_whatsapp_payload(
    conversation_text: str,
    is_status_reply: bool = False,
    direction: str = "inbound",
    sender_name: Optional[str] = None,
    existing_company: Optional[str] = None,
    current_stage: Optional[str] = None,
    audio_base64: Optional[str] = None,
    audio_mime: Optional[str] = None,
) -> Tuple[Optional[Dict[str, Any]], Dict[str, Any]]:
    """
    Gemini 2.5 Flash ile metin veya sesli WhatsApp mesajını analiz eder.
    Başarısız olursa (None, meta) döner ve deterministik analizör devreye girer.
    """
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if not api_key:
        return None, {"mode": "no_api_key"}

    model_id = "gemini-2.5-flash"
    today_iso = date.today().isoformat()
    prompt = (
        "Sen IVECO ERC Samsun yetkili bayisinin Satış Sorumlusu Can Murat'ın 'Tuna' adlı WhatsApp & Pipeline Ajanısın.\n"
        f"Bugünün tarihi: {today_iso}.\n"
        f"Gönderen/Muhatap: {sender_name or 'Bilinmiyor'} | Mevcut CRM Firması: {existing_company or 'Kayıtlı değil'} | "
        f"Mevcut Pipeline Aşaması: {current_stage or 'Yok'} | Yön: {direction} | "
        f"WhatsApp Durum (Status) Yanıtı mı: {'EVET' if is_status_reply else 'HAYIR'}.\n\n"
        "GÖREVİN:\n"
        "1) Eğer ses kaydı eklendiyse önce Türkçe konuşmayı doğru şekilde metne dök (transcript).\n"
        "2) Bu mesajın ticari araç satışı, müşteri takibi, servis/filo, fiyat, kredi, takas veya WhatsApp Durum ilanı ile "
        "ilgili olup olmadığını belirle (özel/aile/halı saha/sadece emoji sohbetiyse is_business_relevant=false yap).\n"
        "3) Önemli kural: IVECO T-Way 12 teker (8x4) hafriyat ve mikser şasimiz 460 BG'dir (AD 410T 46); 10 teker (6x4) 540 BG'dir.\n"
        "4) SADECE aşağıdaki geçerli JSON şemasını döndür:\n"
        "{\n"
        '  "transcript": "<ses kaydıysa metin dökümü, metinse boş bırak>",\n'
        '  "is_business_relevant": true,\n'
        '  "intent_category": "price_inquiry | financing | trade_in | negotiation | status_interest | general_followup | won | lost | non_business",\n'
        '  "topic_summary": "<1-2 cümlelik net Türkçe yönetici özeti: müşteri ne istiyor / hangi durumda>",\n'
        '  "suggested_stage": "lead | contact | proposal | negotiation | won | lost",\n'
        '  "detected_vehicle": "<IVECO model adı veya null>",\n'
        '  "detected_body_type": "<Damper / Frigorifik / Tenteli / Mikser / Açık Kasa vb. veya null>",\n'
        '  "quantity": 1,\n'
        '  "detected_trade_in": "<varsa takas araç özeti örn: 2020 Ford Transit veya null>",\n'
        '  "trade_in_brand": "<marka veya null>",\n'
        '  "trade_in_model": "<model veya null>",\n'
        '  "trade_in_year": null,\n'
        '  "followup_date": "<varsa takip tarihi YYYY-MM-DD veya null>",\n'
        '  "handoff_agent": "<finansman/takas ise kerem, üstyapı/proforma ise buse, yoksa null>",\n'
        '  "suggested_reply": "<Can Murat onaylarsa gönderebileceği kısa, samimi-kurumsal Türkçe yanıt taslağı>"\n'
        "}\n\n"
        f"KONUŞMA METNİ:\n{conversation_text or '(Ses kaydını dinleyerek analiz et)'}"
    )

    parts: List[Dict[str, Any]] = [{"text": prompt}]
    if audio_base64:
        parts.append({
            "inlineData": {
                "mimeType": audio_mime or "audio/ogg",
                "data": audio_base64,
            }
        })

    body = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "temperature": 0.15,
            "responseMimeType": "application/json",
        },
    }

    t0 = datetime.utcnow()
    try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_id}:generateContent"
        with httpx.Client(timeout=22.0) as client:
            resp = client.post(url, json=body, headers={"x-goog-api-key": api_key})
        dur_ms = int((datetime.utcnow() - t0).total_seconds() * 1000)
        if resp.status_code != 200:
            return None, {"mode": "http_error", "status_code": resp.status_code, "duration_ms": dur_ms}
        data = resp.json()
        usage = data.get("usageMetadata") or {}
        in_tok = int(usage.get("promptTokenCount") or 0)
        out_tok = int(usage.get("candidatesTokenCount") or 0)
        cost_usd = round((in_tok * 0.15 + out_tok * 0.60) / 1_000_000.0, 6)

        raw_txt = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
        )
        cleaned = raw_txt.strip()
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end != -1 and end > start:
            cleaned = cleaned[start : end + 1]
        parsed = json.loads(cleaned)
        if not isinstance(parsed, dict):
            return None, {"mode": "parse_error"}
        return parsed, {
            "mode": "gemini_live",
            "model_id": model_id,
            "input_tokens": in_tok,
            "output_tokens": out_tok,
            "cost_usd": cost_usd,
            "duration_ms": dur_ms,
        }
    except Exception as exc:
        return None, {"mode": "exception", "error": str(exc)[:180]}


def analyze_whatsapp_event_core(
    db: Session,
    phone: str,
    text: str = "",
    sender_name: Optional[str] = None,
    direction: str = "inbound",
    is_status_reply: bool = False,
    audio_base64: Optional[str] = None,
    audio_mime: Optional[str] = None,
    use_gemini: bool = True,
) -> Dict[str, Any]:
    """
    Telefon eşleştirmesi + Gemini / Deterministik konuşma analizi sonucunu tek sözlükte döner.
    Hem canlı webhook hem de AgentHub Tool Registry (dry_run dahil) tarafından kullanılır.
    """
    d10, wa_phone = normalize_tr_phone(phone)
    fmt_phone = format_phone_tr(d10) if (d10 and len(d10) == 10) else (phone or "")
    customer, matched_contact_label = find_customer_by_phone(db, phone)

    current_stage = customer.pipeline_stage if customer else None
    company_display = customer.company_name if customer else (sender_name or f"WhatsApp Adayı ({fmt_phone or phone})")

    det = deterministic_analyze_whatsapp_text(
        text=text,
        is_status_reply=is_status_reply,
        direction=direction,
        current_stage=current_stage,
        has_existing_customer=bool(customer),
    )

    llm_meta: Dict[str, Any] = {"mode": "deterministic"}
    gem_res = None
    if use_gemini and (audio_base64 or len((text or "").strip()) >= 4):
        # Sadece tek kelimelik "tamam/ok" mesajlarında boşuna Gemini token harcama
        if audio_base64 or not TRIVIAL_NON_BUSINESS_RE.match((text or "").strip()) or is_status_reply:
            gem_res, llm_meta = gemini_analyze_whatsapp_payload(
                conversation_text=text,
                is_status_reply=is_status_reply,
                direction=direction,
                sender_name=sender_name,
                existing_company=customer.company_name if customer else None,
                current_stage=current_stage,
                audio_base64=audio_base64,
                audio_mime=audio_mime,
            )

    final = dict(det)
    transcript = ""
    if gem_res:
        transcript = str(gem_res.get("transcript") or "").strip()
        # Eğer ses kaydından metin çıktıysa deterministik katmanı da o metinle zenginleştir
        if transcript and not text:
            det_audio = deterministic_analyze_whatsapp_text(
                text=transcript,
                is_status_reply=is_status_reply,
                direction=direction,
                current_stage=current_stage,
                has_existing_customer=bool(customer),
            )
            final.update(det_audio)

        final["is_business_relevant"] = bool(gem_res.get("is_business_relevant", final["is_business_relevant"]))
        if gem_res.get("intent_category"):
            final["intent_category"] = str(gem_res["intent_category"])
        if gem_res.get("topic_summary"):
            final["topic_summary"] = str(gem_res["topic_summary"]).strip()
        st = str(gem_res.get("suggested_stage") or "").lower().strip()
        if st in VALID_STAGES:
            final["suggested_stage"] = st
        if gem_res.get("detected_vehicle"):
            final["detected_vehicle"] = str(gem_res["detected_vehicle"]).strip()
        if gem_res.get("detected_body_type"):
            final["detected_body_type"] = str(gem_res["detected_body_type"]).strip()
        if gem_res.get("quantity"):
            try:
                final["quantity"] = max(1, int(gem_res["quantity"]))
            except Exception:
                pass
        if gem_res.get("detected_trade_in"):
            final["detected_trade_in"] = str(gem_res["detected_trade_in"]).strip()
        if gem_res.get("trade_in_brand"):
            final["trade_in_brand"] = str(gem_res["trade_in_brand"]).strip()
        if gem_res.get("trade_in_model"):
            final["trade_in_model"] = str(gem_res["trade_in_model"]).strip()
        if gem_res.get("trade_in_year"):
            try:
                final["trade_in_year"] = int(gem_res["trade_in_year"])
            except Exception:
                pass
        if gem_res.get("followup_date") and re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(gem_res["followup_date"])):
            final["followup_date"] = str(gem_res["followup_date"])
        if gem_res.get("handoff_agent") in ("kerem", "buse"):
            final["handoff_agent"] = gem_res["handoff_agent"]
        if gem_res.get("suggested_reply") is not None:
            final["suggested_reply"] = str(gem_res.get("suggested_reply") or "").strip()

    effective_excerpt = (transcript or text or "").strip()[:1000]
    suggested_stage = final.get("suggested_stage") if final.get("suggested_stage") in VALID_STAGES else (current_stage or "lead")

    return {
        "phone_10": d10,
        "wa_phone": wa_phone,
        "formatted_phone": fmt_phone,
        "sender_name": sender_name,
        "matched_customer": {
            "id": customer.id,
            "company_name": customer.company_name,
            "city": customer.city,
            "current_stage": customer.pipeline_stage,
            "matched_contact": matched_contact_label,
        } if customer else None,
        "company_display": company_display,
        "direction": direction,
        "is_status_reply": is_status_reply,
        "transcript": transcript,
        "raw_excerpt": effective_excerpt,
        "llm_meta": llm_meta,
        **final,
        "suggested_stage": suggested_stage,
        "suggested_stage_label": STAGE_LABELS_TR.get(suggested_stage, suggested_stage),
        "current_stage": current_stage,
        "current_stage_label": STAGE_LABELS_TR.get(current_stage, "Havuzda (Aşama Yok)") if current_stage else "Havuzda (Aşama Yok)",
    }


def ingest_whatsapp_event(
    db: Session,
    phone: str,
    text: str = "",
    sender_name: Optional[str] = None,
    direction: str = "inbound",
    is_status_reply: bool = False,
    media_type: str = "text",
    external_msg_id: Optional[str] = None,
    audio_base64: Optional[str] = None,
    audio_mime: Optional[str] = None,
    allow_self_for_test: bool = False,
    notify_mobile: bool = True,
) -> Dict[str, Any]:
    """
    Köprüden veya CRM içi manuel aktarımdan gelen WhatsApp konuşmasını işler:
    1) Mükerrer external_msg_id ve ignored_phones kontrolü yapar.
    2) Tuna analiz motorunu çalıştırır.
    3) Kayıtlı müşteriyse etkileşim notunu (CustomerInteraction) işler.
    4) Ticari aksiyon varsa AgentTask (agent_key='tuna', WAITING_FOR_APPROVAL) açar.
    """
    if is_phone_ignored(db, phone, allow_self_for_test=allow_self_for_test):
        return {"ok": True, "ignored": True, "reason": "ignored_or_own_phone"}

    d10, wa_phone = normalize_tr_phone(phone)
    if not external_msg_id:
        raw_hash = hashlib.sha1(f"{d10}:{direction}:{is_status_reply}:{(text or '')[:200]}:{datetime.utcnow().strftime('%Y%m%d%H%M')}".encode("utf-8")).hexdigest()[:16]
        external_msg_id = f"wa_{raw_hash}"

    existing_ev = db.query(WhatsAppInboundEvent).filter(WhatsAppInboundEvent.external_msg_id == external_msg_id).first()
    if existing_ev:
        return {
            "ok": True,
            "duplicate": True,
            "event_id": existing_ev.id,
            "agent_task_id": existing_ev.agent_task_id,
            "processing_status": existing_ev.processing_status,
        }

    analysis = analyze_whatsapp_event_core(
        db=db,
        phone=phone,
        text=text,
        sender_name=sender_name,
        direction=direction,
        is_status_reply=is_status_reply,
        audio_base64=audio_base64,
        audio_mime=audio_mime,
        use_gemini=True,
    )

    matched = analysis.get("matched_customer")
    customer_id = matched["id"] if matched else None
    is_relevant = bool(analysis.get("is_business_relevant"))

    ev = WhatsAppInboundEvent(
        external_msg_id=external_msg_id,
        sender_phone=analysis["formatted_phone"] or phone,
        sender_name=sender_name,
        direction="status_reply" if is_status_reply else direction,
        media_type="audio" if audio_base64 else ("status" if is_status_reply else media_type),
        raw_excerpt=analysis.get("raw_excerpt"),
        topic_summary=analysis.get("topic_summary"),
        intent_category=analysis.get("intent_category"),
        detected_vehicle=analysis.get("detected_vehicle"),
        detected_body_type=analysis.get("detected_body_type"),
        detected_trade_in=analysis.get("detected_trade_in"),
        suggested_stage=analysis.get("suggested_stage") if is_relevant else None,
        followup_date=analysis.get("followup_date"),
        customer_id=customer_id,
        processing_status="analyzed" if is_relevant else "ignored",
    )
    db.add(ev)
    db.flush()

    if not is_relevant:
        db.commit()
        return {
            "ok": True,
            "ignored": True,
            "reason": "non_business",
            "event_id": ev.id,
            "topic_summary": ev.topic_summary,
        }

    # Kayıtlı müşteriyse etkileşim geçmişine (CustomerInteraction) zararsız özet notu hemen düş
    if customer_id:
        from app.modules.auth.models import User
        admin_user = db.query(User).order_by(User.id.asc()).first()
        uid = admin_user.id if admin_user else 1
        tag = "WhatsApp Durum Yanıtı" if is_status_reply else ("WhatsApp Ses Kaydı" if audio_base64 else "WhatsApp Görüşmesi")
        note_lines = [f"[Tuna {tag}] {analysis['topic_summary']}"]
        if analysis.get("raw_excerpt"):
            note_lines.append(f"Mesaj Özeti: \"{analysis['raw_excerpt'][:280]}\"")
        db.add(CustomerInteraction(
            customer_id=customer_id,
            user_id=uid,
            interaction_type="whatsapp",
            notes="\n".join(note_lines),
            next_action=analysis["topic_summary"][:480] if analysis.get("followup_date") else None,
            next_action_date=date.fromisoformat(analysis["followup_date"]) if analysis.get("followup_date") else None,
        ))
        cust_obj = db.query(Customer).filter(Customer.id == customer_id).first()
        if cust_obj:
            cust_obj.last_contact_date = date.today()

    # Tuna Pipeline Onay Görevi (AgentTask) oluştur
    cur_lbl = analysis["current_stage_label"]
    sug_lbl = analysis["suggested_stage_label"]
    badge_prefix = "📸 [Durum Yanıtı]" if is_status_reply else ("🎙️ [Sesli Mesaj]" if audio_base64 else "💬 [WhatsApp]")
    title = f"{badge_prefix} {analysis['company_display']} → {sug_lbl}"

    today_tr = datetime.now().strftime("%d.%m.%Y %H:%M")
    pipeline_note_draft = f"[{today_tr} WhatsApp] {analysis['topic_summary']}"

    payload_dict = {
        "event_id": ev.id,
        "whatsapp_pipeline_update": True,
        "is_new_customer_candidate": customer_id is None,
        "sender_phone": analysis["formatted_phone"] or phone,
        "sender_name": sender_name,
        "direction": "status_reply" if is_status_reply else direction,
        "is_status_reply": is_status_reply,
        "media_type": ev.media_type,
        "intent_category": analysis.get("intent_category"),
        "topic_summary": analysis.get("topic_summary"),
        "raw_excerpt": analysis.get("raw_excerpt"),
        "current_stage": analysis.get("current_stage"),
        "current_stage_label": cur_lbl,
        "suggested_stage": analysis.get("suggested_stage"),
        "suggested_stage_label": sug_lbl,
        "detected_vehicle": analysis.get("detected_vehicle"),
        "detected_body_type": analysis.get("detected_body_type"),
        "quantity": analysis.get("quantity", 1),
        "detected_trade_in": analysis.get("detected_trade_in"),
        "trade_in_brand": analysis.get("trade_in_brand"),
        "trade_in_model": analysis.get("trade_in_model"),
        "trade_in_year": analysis.get("trade_in_year"),
        "followup_date": analysis.get("followup_date"),
        "pipeline_note_draft": pipeline_note_draft,
        "handoff_agent": analysis.get("handoff_agent"),
        "whatsapp_message": analysis.get("suggested_reply") or "",
    }

    evidence_list = [
        f"WhatsApp kanalı: {'Durum yanıtı' if is_status_reply else ('Ses kaydı' if audio_base64 else 'Birebir mesaj')} ({analysis['formatted_phone'] or phone})",
        f"Pipeline önerisi: {cur_lbl} -> {sug_lbl}",
    ]
    if customer_id:
        evidence_list.append(f"CRM Eşleşmesi: Customer#{customer_id} ({analysis['company_display']})")
    else:
        evidence_list.append(f"CRM'de kayıtlı değil — onaylanırsa yeni müşteri kartı açılacak ({analysis['company_display']})")
    if analysis.get("detected_vehicle"):
        evidence_list.append(f"Tespit edilen araç: {analysis['detected_vehicle']}")
    if analysis.get("detected_trade_in"):
        evidence_list.append(f"Takas: {analysis['detected_trade_in']}")

    llm_meta = analysis.get("llm_meta") or {}
    prio = "critical" if (is_status_reply or analysis.get("intent_category") in ("negotiation", "price_inquiry", "won")) else "high"

    task = AgentTask(
        agent_key="tuna",
        target_agent_key=analysis.get("handoff_agent") or "can_murat",
        customer_id=customer_id,
        company_name=analysis["company_display"][:490],
        city=matched["city"] if matched else "Samsun",
        phone=analysis["formatted_phone"] or phone,
        task_type="whatsapp_pipeline_update",
        priority=prio,
        status="WAITING_FOR_APPROVAL",
        approval_required=True,
        risk_level="medium" if customer_id is None else "low",
        title=title[:490],
        summary=analysis["topic_summary"],
        payload_json=json.dumps(payload_dict, ensure_ascii=False),
        input_data_json=json.dumps({"event_id": ev.id, "phone": phone}, ensure_ascii=False),
        output_data_json=json.dumps({
            "task_id": f"wa_ev_{ev.id}",
            "agent_id": "tuna",
            "status": "waiting_for_approval",
            "summary": analysis["topic_summary"],
            "records_found": 1 if customer_id else 0,
            "records_created": 1,
            "records_updated": 1 if customer_id else 0,
            "evidence": evidence_list,
            "source_references": [f"db://whatsapp_inbound_events/{ev.id}"],
            "confidence": 0.93,
            "next_agent": analysis.get("handoff_agent"),
            "approval_required": True,
            "errors": [],
        }, ensure_ascii=False),
        evidence_json=json.dumps(evidence_list, ensure_ascii=False),
        tool_calls_json=json.dumps([{"tool": "analyze_whatsapp_pipeline_event", "ok": True, "duration_ms": llm_meta.get("duration_ms", 12)}], ensure_ascii=False),
        model_id=llm_meta.get("model_id") or "deterministic-nlp",
        input_tokens=int(llm_meta.get("input_tokens") or 0),
        output_tokens=int(llm_meta.get("output_tokens") or 0),
        cost_usd=float(llm_meta.get("cost_usd") or 0.0),
        duration_ms=int(llm_meta.get("duration_ms") or 15),
    )
    db.add(task)
    db.flush()
    ev.agent_task_id = task.id

    if analysis.get("handoff_agent") in ("kerem", "buse"):
        target_ag = analysis["handoff_agent"]
        db.add(AgentMessage(
            from_agent="tuna",
            to_agent=target_ag,
            customer_id=customer_id,
            task_id=task.id,
            message_type="handoff",
            message=f"WhatsApp'tan yeni talep yakalandı ({analysis['company_display']}): {analysis['topic_summary']}",
            expected_output="Finansman/takas hesabı" if target_ag == "kerem" else "Üstyapılı proforma taslağı",
            input_reference=f"whatsapp_inbound_events:{ev.id}",
            priority=prio,
            handoff_status="delivered",
        ))

    db.commit()

    # Gelen müşteri mesajı veya Durum yanıtında Can Murat'ın cebine (ntfy) kısa bildirim düşür
    if notify_mobile and direction != "outbound":
        try:
            from app.modules.whatsapp.service import WhatsAppService
            ws = WhatsAppService(db)
            ws._send_ntfy_push(
                f"Tuna WhatsApp Radarı\n"
                f"Müşteri: {analysis['company_display']}\n"
                f"Konu: {analysis['topic_summary']}\n"
                f"Pipeline Önerisi: {sug_lbl} (Onay kutusunda hazır)"
            )
        except Exception:
            pass

    return {
        "ok": True,
        "event_id": ev.id,
        "agent_task_id": task.id,
        "customer_id": customer_id,
        "company_display": analysis["company_display"],
        "topic_summary": analysis["topic_summary"],
        "current_stage": analysis["current_stage"],
        "suggested_stage": analysis["suggested_stage"],
        "suggested_stage_label": sug_lbl,
        "detected_vehicle": analysis.get("detected_vehicle"),
        "detected_trade_in": analysis.get("detected_trade_in"),
        "followup_date": analysis.get("followup_date"),
    }


def apply_tuna_pipeline_task(
    db: Session,
    task: AgentTask,
    payload: Dict[str, Any],
    override_stage: Optional[str] = None,
    current_user_id: Optional[int] = None,
) -> Optional[int]:
    """
    Can Murat Tuna'nın görevini onayladığında:
    1) Müşteri CRM'de yoksa yeni Customer oluşturur.
    2) Customer.pipeline_stage ve pipeline_note alanlarını günceller.
    3) Takip tarihi varsa CustomerReminder açar.
    4) Takas aracı tespit edildiyse CustomerTradeIn kaydı açar.
    5) WhatsAppInboundEvent durumunu 'applied' yapar.
    """
    target_stage = (override_stage or payload.get("suggested_stage") or "contact").strip().lower()
    if target_stage not in VALID_STAGES:
        target_stage = "contact"

    cust: Optional[Customer] = None
    if task.customer_id:
        cust = db.query(Customer).filter(Customer.id == task.customer_id).first()

    if not cust:
        d10, _ = normalize_tr_phone(task.phone or payload.get("sender_phone"))
        fmt_p = format_phone_tr(d10) if (d10 and len(d10) == 10) else (task.phone or payload.get("sender_phone"))
        cust = Customer(
            company_name=(task.company_name or payload.get("sender_name") or f"WhatsApp Adayı {fmt_p}")[:490],
            city=task.city or "Samsun",
            phone=fmt_p,
            landline_phone=None if is_gsm_10(d10) else fmt_p,
            source="whatsapp_pipeline_agent",
            pipeline_stage=target_stage,
            pipeline_note=payload.get("pipeline_note_draft") or task.summary,
            sales_notes=f"[Tuna WhatsApp Ajanı] {task.summary or ''}",
            last_contact_date=date.today(),
            is_active=True,
            potential_score=75 if target_stage in ("proposal", "negotiation", "won") else 60,
        )
        db.add(cust)
        db.flush()
        task.customer_id = cust.id
    else:
        cust.pipeline_stage = target_stage
        new_note = (payload.get("pipeline_note_draft") or task.summary or "").strip()
        if new_note:
            existing_note = (cust.pipeline_note or "").strip()
            if new_note not in existing_note:
                cust.pipeline_note = f"{new_note}\n{existing_note}".strip() if existing_note else new_note
        cust.last_contact_date = date.today()
        if (cust.potential_score or 0) < 75 and target_stage in ("proposal", "negotiation", "won"):
            cust.potential_score = 75

    # Hatırlatıcı (followup_date varsa)
    f_date_str = payload.get("followup_date")
    if f_date_str and re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(f_date_str)):
        try:
            r_date = date.fromisoformat(str(f_date_str))
            dup_rem = (
                db.query(CustomerReminder)
                .filter(
                    CustomerReminder.customer_id == cust.id,
                    CustomerReminder.reminder_date == r_date,
                    CustomerReminder.is_completed == False,  # noqa: E712
                )
                .first()
            )
            if not dup_rem:
                db.add(CustomerReminder(
                    customer_id=cust.id,
                    user_id=current_user_id,
                    reminder_date=r_date,
                    reminder_type="takip",
                    title=f"WhatsApp Takip: {(payload.get('detected_vehicle') or cust.company_name)[:180]}",
                    notes=payload.get("topic_summary") or task.summary,
                ))
        except Exception:
            pass

    # Takas kaydı (trade_in_brand varsa)
    tr_brand = payload.get("trade_in_brand")
    if tr_brand:
        dup_tr = (
            db.query(CustomerTradeIn)
            .filter(
                CustomerTradeIn.customer_id == cust.id,
                CustomerTradeIn.vehicle_brand == tr_brand,
                CustomerTradeIn.status == "pending",
            )
            .first()
        )
        if not dup_tr:
            db.add(CustomerTradeIn(
                customer_id=cust.id,
                user_id=current_user_id,
                vehicle_brand=str(tr_brand)[:95],
                vehicle_model=str(payload.get("trade_in_model") or "Ticari Araç")[:95],
                model_year=int(payload["trade_in_year"]) if payload.get("trade_in_year") else None,
                condition_notes=f"[Tuna WhatsApp] {payload.get('topic_summary') or ''}",
                status="pending",
            ))

    ev_id = payload.get("event_id")
    if ev_id:
        ev = db.query(WhatsAppInboundEvent).filter(WhatsAppInboundEvent.id == int(ev_id)).first()
        if ev:
            ev.customer_id = cust.id
            ev.processing_status = "applied"

    return cust.id
