"""
8 Agentlık IVECO ERC AI Satış Ekibi Otonom Motoru.
Tüm 8 agent gerçek PostgreSQL / SQLite CRM verileriyle çalışır, birbirine iş paslar ve
Can Murat'ın onay kutusuna hazır aksiyonlar bırakır.
"""

from datetime import datetime, timedelta
import json
import re
from urllib.parse import urlencode
from typing import Dict, Any, List, Optional

from sqlalchemy.orm import Session
from sqlalchemy import desc, text

from app.modules.agents.models import AgentTask, AgentMessage, AgentRunLog
from app.modules.crm.models import Customer, CustomerContact
from app.modules.crm.vip_outreach_service import (
    clean_phone_10,
    is_gsm_10,
    norm_city_tr,
    tr_ascii,
)

PUBLIC_PORTAL_BASE = "https://iveco-crm.onrender.com/fiyat-listesi"

# Global runtime state for autonomous background loop
AUTONOMOUS_STATE = {
    "enabled": True,
    "interval_minutes": 15,
    "last_run_at": None,
    "is_running": False,
}

AGENT_ROSTER: List[Dict[str, str]] = [
    {
        "key": "kaan",
        "name": "Kaan",
        "emoji": "🔍",
        "role": "Data & Pazar İstihbarat Avcısı",
        "color": "#38bdf8",
        "desc": "Keşif havuzu, ihaleler ve bölge şehirlerindeki potansiyel filo alıcılarını tespit edip Selin'e aktarır.",
    },
    {
        "key": "selin",
        "name": "Selin",
        "emoji": "🗂️",
        "role": "CRM & Veri Kalite Sorumlusu",
        "color": "#a78bfa",
        "desc": "Şehir, telefon, sektör ve araç grubu etiketlerini tam kelime kontrolüyle temizler; hazır firmaları Deniz'e paslar.",
    },
    {
        "key": "deniz",
        "name": "Deniz",
        "emoji": "📣",
        "role": "Kampanya & VIP Link Sorumlusu",
        "color": "#22c55e",
        "desc": "VIP link atılmamış GSM'li firmalar için iş özelinde araç grubu, kampanya, VIP link ve WhatsApp mesajı hazırlar.",
    },
    {
        "key": "emre",
        "name": "Emre",
        "emoji": "🎯",
        "role": "Aktif Satış & Niyet Radarı Sorumlusu",
        "color": "#f59e0b",
        "desc": "Canlı Niyet Radarı'nı izler; linke tıklayan, süre geçiren veya takas/kredi hesaplayan sıcak müşterileri anında yakalar.",
    },
    {
        "key": "kerem",
        "name": "Kerem",
        "emoji": "💰",
        "role": "Takas, Finansman & Vergi (KDV/TCO) Uzmanı",
        "color": "#10b981",
        "desc": "Sıcak müşteriler için %0 faiz / 6 ay ertelemeli kredi, takas ön değerleme ve %20 KDV + amortisman özetini hesaplar.",
    },
    {
        "key": "buse",
        "name": "Buse",
        "emoji": "📋",
        "role": "Satış Destek, Proforma & Üstyapı Koordinatörü",
        "color": "#ec4899",
        "desc": "2026 şasi fiyatı + uygun üstyapı/kasa önerisiyle tek tıkla Proforma & Mali Müşavir taslağı oluşturur.",
    },
    {
        "key": "merve",
        "name": "Merve",
        "emoji": "🔄",
        "role": "Filo Yenileme & Müşteri Sadakat Sorumlusu",
        "color": "#06b6d4",
        "desc": "48 saat dönmeyen VIP linkleri ve 5+ yaş eski araçlı filoları tarayıp yeniden ısındırma takibi çıkarır.",
    },
    {
        "key": "hakan",
        "name": "Hakan",
        "emoji": "👔",
        "role": "Satış Müdürü & Ekip Koordinatörü (Denetçi)",
        "color": "#eab308",
        "desc": "7 agentı denetler (çift gönderim & yanlış sektör kalkanı) ve sana Günlük Yönetici Özeti sunar.",
    },
]

AGENT_MAP = {a["key"]: a for a in AGENT_ROSTER}


def _has_tr_word(haystack: str, words: List[str]) -> bool:
    for w in words:
        esc = re.escape(w)
        if re.search(rf"(^|[^a-z0-9çğıöşü]){esc}($|[^a-z0-9çğıöşü])", haystack, re.IGNORECASE):
            return True
    return False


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
        AgentTask.status.in_(["pending_approval", "approved"]),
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


# ── 1. KAAN: Data & Pazar İstihbarat Avcısı ───────────────────────────────────
def run_kaan(db: Session) -> Dict[str, int]:
    created = 0
    msgs = 0
    try:
        with db.begin_nested():
            rows = db.execute(text(
                "SELECT id, company_name, city, sector, phone, enrichment_score "
                "FROM discovered_companies "
                "WHERE status = 'new' AND matched_customer_id IS NULL "
                "ORDER BY enrichment_score DESC NULLS LAST, id DESC LIMIT 5"
            )).fetchall()
    except Exception:
        rows = []

    if rows:
        for r in rows:
            did, cname, ccity, csec, cphone, score = r
            if _has_open_task(db, "lead_discovery", phone=cphone):
                continue
            existing_title = db.query(AgentTask).filter(
                AgentTask.task_type == "lead_discovery",
                AgentTask.company_name == cname,
                AgentTask.status == "pending_approval",
            ).first()
            if existing_title:
                continue
            t = AgentTask(
                agent_key="kaan",
                target_agent_key="selin",
                company_name=cname,
                city=norm_city_tr(ccity) if ccity else "Samsun",
                phone=cphone,
                task_type="lead_discovery",
                priority="medium",
                status="pending_approval",
                title=f"Yeni Keşif Adayı: {cname}",
                summary=f"B2B Keşif havuzunda yeni potansiyel firma bulundu (Skor: {score or 0}). CRM'e alınıp Selin tarafından sınıflandırılmaya hazır.",
                payload_json=json.dumps({
                    "discovered_id": did,
                    "sector": csec,
                    "score": score or 0,
                }, ensure_ascii=False),
            )
            db.add(t)
            db.flush()
            _log_msg(
                db, "kaan", "selin",
                f"Yeni potansiyel filo adayı yakaladım: {cname} ({ccity or 'Bölge'}). Telefon ve sektör doğrulaması için sana paslıyorum.",
                "handoff", task_id=t.id,
            )
            created += 1
            msgs += 1
    else:
        # Bölgedeki telefonsuz/eksik veri potansiyeli hakkında Selin'e istihbarat bırak
        landline_only_samsun = db.query(Customer).filter(
            Customer.is_active == True,
            Customer.city == "Samsun",
            Customer.phone.isnot(None),
        ).limit(500).all()
        sabit_cnt = sum(1 for c in landline_only_samsun if not is_gsm_10(clean_phone_10(c.phone)))
        if sabit_cnt > 0:
            _log_msg(
                db, "kaan", "selin",
                f"Bölge taraması tamam: Samsun havuzunda sadece sabit hatlı {sabit_cnt}+ firma var; GSM zenginleştirme listesine öncelik verelim.",
                "alert",
            )
            msgs += 1

    return {"tasks": created, "messages": msgs}


# ── 2. SELİN: CRM & Veri Kalite Sorumlusu ─────────────────────────────────────
def run_selin(db: Session) -> Dict[str, int]:
    created = 0
    msgs = 0
    # Eksik sektörlü veya küçük harfli şehirli ilk 80 müşteriyi güvenle temizle
    candidates = db.query(Customer).filter(
        Customer.is_active == True,
        Customer.sector.is_(None),
    ).order_by(Customer.id.desc()).limit(80).all()

    enriched_sectors = 0
    cities_fixed = 0
    for c in candidates:
        if c.city:
            nc = norm_city_tr(c.city)
            if nc != c.city:
                c.city = nc
                cities_fixed += 1
        prof = classify_business_profile(c.company_name, c.sector)
        if prof["sector_label"]:
            c.sector = prof["sector_label"]
            enriched_sectors += 1

    if enriched_sectors > 0 or cities_fixed > 0:
        _log_msg(
            db, "selin", "deniz",
            f"Veri kalitesi taraması bitti: {enriched_sectors} firmanın gerçek iş/sektör profilini tam kelime kontrolüyle etiketledim ({cities_fixed} şehir düzeltildi). VIP link paketine hazırlar!",
            "handoff",
        )
        msgs += 1

    return {"tasks": created, "messages": msgs}


# ── 3. DENİZ: Kampanya & VIP Link Sorumlusu ──────────────────────────────────
def run_deniz(db: Session, batch_limit: int = 8) -> Dict[str, int]:
    """
    VIP link atılmamış, GSM'li, temiz firmalardan iş özelinde VIP link + WhatsApp mesaj paketi hazırlar.
    Mevcut bekleyen vip_outreach_ready görevi 15'ten fazlaysa şişirmez.
    """
    existing_pending = db.query(AgentTask).filter(
        AgentTask.task_type == "vip_outreach_ready",
        AgentTask.status == "pending_approval",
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

        prof = classify_business_profile(c.company_name, c.sector)
        # İlk yetkiliyi bul
        ct = db.query(CustomerContact).filter(CustomerContact.customer_id == c.id).first()
        contact_name = ct.contact_name.strip() if (ct and ct.contact_name) else ""

        params = {
            "cid": str(c.id),
            "company": c.company_name,
            "phone": f"0{d10}",
            "ref": "wa_ozel",
        }
        if contact_name:
            params["name"] = contact_name
        if prof["groups"]:
            params["groups"] = ",".join(prof["groups"])
        vip_link = f"{PUBLIC_PORTAL_BASE}?{urlencode(params)}"

        greeting = f"Sayın *{contact_name}* ({c.company_name})" if contact_name else f"Sayın *{c.company_name}* Yetkilisi"
        wa_message = (
            f"{greeting},\n\n"
            f"Ben IVECO ERC Samsun Otomotiv *Satış Sorumlusu Can Murat* (0544 622 59 31).\n\n"
            f"Firmanızın *{prof['job_desc']}* operasyonuna uygun *{prof['vehicle_label']}* 2026 güncel fiyat listesi, "
            f"{prof['campaign']} ve 10 saniyede takas + kredi hesaplama ekranını size özel hazırladım:\n\n"
            f"👉 {vip_link}\n\n"
            f"İhtiyacınıza özel proforma çalışması veya yerinizde görüşme için doğrudan bu mesajdan dönüş yapabilirsiniz.\n\n"
            f"İyi çalışmalar dilerim.\n*Satış Sorumlusu Can Murat — 0544 622 59 31*"
        )

        t = AgentTask(
            agent_key="deniz",
            target_agent_key="hakan",
            customer_id=c.id,
            company_name=c.company_name,
            city=c.city,
            phone=c.phone,
            task_type="vip_outreach_ready",
            priority="medium",
            status="pending_approval",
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
                "intent_score, matched_customer_id, notes, created_at "
                "FROM web_intent_signals "
                "WHERE created_at >= :since "
                "ORDER BY id DESC LIMIT 60"
            ), {"since": since}).fetchall()
    except Exception:
        rows = []

    seen_keys = set()
    for r in rows:
        sid, src, cname, ccity, cphone, model, dur, score, mcid, notes, cat = r
        notes_str = notes or ""
        has_tradein_photos = "TRADEIN_PHOTOS_JSON" in notes_str or "Resimli Takas" in notes_str
        has_calc = any(k in notes_str.lower() for k in ("takas", "kredi", "taksit", "teklif", "proforma"))
        is_hot = has_tradein_photos or has_calc or (dur or 0) >= 60 or (score or 0) >= 90

        d10 = clean_phone_10(cphone)
        if not is_hot:
            continue
        if not d10 and not mcid:
            continue

        dedup_key = f"cid:{mcid}" if mcid else f"p:{d10}"
        if dedup_key in seen_keys:
            continue
        seen_keys.add(dedup_key)

        if _has_open_task(db, "hot_intent_followup", customer_id=mcid, phone=d10):
            continue

        clean_cname = re.sub(r"\s*\([^)]*WhatsApp[^)]*\)\s*", "", cname or "").strip() or "Sıcak Ziyaretçi"
        prio = "critical" if has_tradein_photos else "high"
        reason = "📸 4 Resimli Takas + Kredi Talebi" if has_tradein_photos else (
            "💳 Kredi / Takas Hesaplaması Yaptı" if has_calc else f"🔥 Sayfada {dur or 0} sn İnceleme"
        )

        wa_reply = (
            f"Merhaba *{clean_cname}*,\n\n"
            f"Az önce 2026 IVECO fiyat & finansman ekranımızda *{model or 'ticari araçlarımızı'}* incelediğinizi gördüm. "
            f"{'Gönderdiğiniz takas bilgilerini inceledim; ' if has_tradein_photos else ''}"
            f"size özel net dip fiyat, takas düşümü ve 1M TL %0 faiz / KDV avantaj tablosunu hemen paylaşabilirim. "
            f"Uygun olduğunuzda 2 dakika görüşelim mi?\n\n"
            f"*Satış Sorumlusu Can Murat — 0544 622 59 31*"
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
            status="pending_approval",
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
        created += 1
        msgs += 1
        if created >= 6:
            break

    return {"tasks": created, "messages": msgs}


# ── 5. KEREM: Takas, Finansman & Vergi (KDV/TCO) Uzmanı ──────────────────────
def run_kerem(db: Session) -> Dict[str, int]:
    """Emre'nin yakaladığı sıcak sinyalleri alıp Kredi + %20 KDV + Amortisman paketi hesaplar ve Buse'ye paslar."""
    created = 0
    msgs = 0
    hot_tasks = db.query(AgentTask).filter(
        AgentTask.task_type == "hot_intent_followup",
        AgentTask.status == "pending_approval",
    ).order_by(desc(AgentTask.id)).limit(10).all()

    for ht in hot_tasks:
        if _has_open_task(db, "tradein_finance_pack", customer_id=ht.customer_id, phone=ht.phone):
            continue
        try:
            hp = json.loads(ht.payload_json or "{}")
        except Exception:
            hp = {}
        model = hp.get("target_model") or "Daily 35C / 70C"
        est_price = 5800000 if "t-way" in model.lower() else (
            4800000 if "s-way" in model.lower() else (
                3600000 if "eurocargo" in model.lower() else (
                    2950000 if "70c" in model.lower() else 2150000
                )
            )
        )
        kdv_shield = round(est_price * 0.20 / 1.20)
        amortisman_y1 = round((est_price - kdv_shield) * 0.20)
        zero_rate_monthly = round(1000000 / 12)

        t = AgentTask(
            agent_key="kerem",
            target_agent_key="buse",
            customer_id=ht.customer_id,
            company_name=ht.company_name,
            city=ht.city,
            phone=ht.phone,
            task_type="tradein_finance_pack",
            priority=ht.priority,
            status="pending_approval",
            title=f"💰 Finans & KDV Paketi: {ht.company_name}",
            summary=(
                f"{model} için ~{kdv_shield:,} TL %20 İndirilecek KDV + ~{amortisman_y1:,} TL 1. Yıl Tam Amortisman + "
                f"1M TL 12 Ay %0 Faiz ({zero_rate_monthly:,} TL/ay) hazırlandı."
            ).replace(",", "."),
            payload_json=json.dumps({
                "source_task_id": ht.id,
                "target_model": model,
                "estimated_price_tl": est_price,
                "kdv_shield_tl": kdv_shield,
                "amortisman_y1_tl": amortisman_y1,
                "zero_rate_monthly_tl": zero_rate_monthly,
                "has_tradein_photos": hp.get("has_tradein_photos", False),
            }, ensure_ascii=False),
        )
        db.add(t)
        db.flush()
        _log_msg(
            db, "kerem", "buse",
            f"{ht.company_name} için {model} KDV kalkanı (~{kdv_shield:,} TL) ve 1M TL %0 faiz planını çıkardım. Proforma ve üstyapı önerisini birleştirir misin?".replace(",", "."),
            "handoff", customer_id=ht.customer_id, task_id=t.id,
        )
        created += 1
        msgs += 1

    return {"tasks": created, "messages": msgs}


# ── 6. BUSE: Satış Destek, Proforma & Üstyapı Koordinatörü ───────────────────
def run_buse(db: Session) -> Dict[str, int]:
    """Kerem'in finans paketlerini alıp uygun üstyapı + Proforma taslağına dönüştürür ve Hakan'a onaya sunar."""
    created = 0
    msgs = 0
    fin_tasks = db.query(AgentTask).filter(
        AgentTask.task_type == "tradein_finance_pack",
        AgentTask.status == "pending_approval",
    ).order_by(desc(AgentTask.id)).limit(10).all()

    for ft in fin_tasks:
        if _has_open_task(db, "proforma_draft", customer_id=ft.customer_id, phone=ft.phone):
            continue
        try:
            fp = json.loads(ft.payload_json or "{}")
        except Exception:
            fp = {}
        prof = classify_business_profile(ft.company_name or "")
        model = fp.get("target_model") or prof["vehicle_label"]

        t = AgentTask(
            agent_key="buse",
            target_agent_key="hakan",
            customer_id=ft.customer_id,
            company_name=ft.company_name,
            city=ft.city,
            phone=ft.phone,
            task_type="proforma_draft",
            priority=ft.priority,
            status="pending_approval",
            title=f"📋 Proforma & Üstyapı Taslağı: {ft.company_name}",
            summary=f"Model: {model} • Önerilen Üstyapı: {prof['bodywork']} • Hemen Şasi Faturası + Mali Müşavir KDV Özeti hazır.",
            payload_json=json.dumps({
                "finance_task_id": ft.id,
                "target_model": model,
                "recommended_bodywork": prof["bodywork"],
                "kdv_shield_tl": fp.get("kdv_shield_tl"),
                "proforma_url": f"/customers/{ft.customer_id}/proforma/new" if ft.customer_id else "/proforma/quick",
            }, ensure_ascii=False),
        )
        db.add(t)
        db.flush()
        _log_msg(
            db, "buse", "hakan",
            f"{ft.company_name} için {model} + {prof['bodywork']} proforma taslağı hazır. Son denetim ve Can Murat onayı için gönderiyorum.",
            "handoff", customer_id=ft.customer_id, task_id=t.id,
        )
        created += 1
        msgs += 1

    return {"tasks": created, "messages": msgs}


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
            status="pending_approval",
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

    unaudited = db.query(AgentTask).filter(
        AgentTask.status == "pending_approval",
        AgentTask.audited_by_manager == False,
    ).all()

    for t in unaudited:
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
    pending_total = db.query(AgentTask).filter(AgentTask.status == "pending_approval").count()
    hot_pending = db.query(AgentTask).filter(
        AgentTask.status == "pending_approval",
        AgentTask.task_type.in_(["hot_intent_followup", "tradein_finance_pack", "proforma_draft"]),
    ).count()
    vip_ready_pending = db.query(AgentTask).filter(
        AgentTask.status == "pending_approval",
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


def run_agent_cycle(db: Session, trigger_type: str = "manual", agent_scope: str = "all") -> Dict[str, Any]:
    """Tüm 8 agentı sırayla (veya tek seçili agentı) çalıştırır ve loglar."""
    AUTONOMOUS_STATE["is_running"] = True
    run_log = AgentRunLog(
        trigger_type=trigger_type,
        agent_scope=agent_scope,
        started_at=datetime.utcnow(),
    )
    db.add(run_log)
    db.flush()

    runners = {
        "kaan": run_kaan,
        "selin": run_selin,
        "deniz": run_deniz,
        "emre": run_emre,
        "kerem": run_kerem,
        "buse": run_buse,
        "merve": run_merve,
        "hakan": run_hakan,
    }

    order = list(runners.keys()) if agent_scope == "all" else ([agent_scope] if agent_scope in runners else [])
    total_tasks = 0
    total_msgs = 0
    details = {}

    try:
        for key in order:
            res = runners[key](db)
            total_tasks += res.get("tasks", 0)
            total_msgs += res.get("messages", 0)
            details[key] = res
            db.flush()

        run_log.tasks_created = total_tasks
        run_log.messages_logged = total_msgs
        run_log.finished_at = datetime.utcnow()
        run_log.summary = f"{len(order)} agent çalıştı: +{total_tasks} yeni görev, +{total_msgs} ekip mesajı."
        db.commit()
        AUTONOMOUS_STATE["last_run_at"] = run_log.finished_at.isoformat()
    except Exception as e:
        db.rollback()
        AUTONOMOUS_STATE["is_running"] = False
        raise e

    AUTONOMOUS_STATE["is_running"] = False
    return {
        "run_id": run_log.id,
        "trigger_type": trigger_type,
        "agent_scope": agent_scope,
        "tasks_created": total_tasks,
        "messages_logged": total_msgs,
        "summary": run_log.summary,
        "details": details,
    }
