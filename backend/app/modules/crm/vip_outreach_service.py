"""
VIP Link Planlama Merkezi, Otomatik Mükerrer Birleştirme ve ERC OTO Toplu Senkronizasyon Servisi.
"""

from datetime import datetime, timezone, date, timedelta
import re
from collections import defaultdict
from typing import Optional, List, Dict, Any

from sqlalchemy.orm import Session
from sqlalchemy import text, func

from app.modules.crm.models import Customer, CustomerContact, CustomerInteraction


TR_ASCII_MAP = str.maketrans("ÇĞİÖŞÜIçğıöşü", "cgiosuicgiosu")

CITY_CANONICAL = {
    "adana": "Adana", "adiyaman": "Adıyaman", "afyon": "Afyonkarahisar", "afyonkarahisar": "Afyonkarahisar",
    "agri": "Ağrı", "aksaray": "Aksaray", "amasya": "Amasya", "ankara": "Ankara", "antalya": "Antalya",
    "ardahan": "Ardahan", "artvin": "Artvin", "aydin": "Aydın", "balikesir": "Balıkesir", "bartin": "Bartın",
    "batman": "Batman", "bayburt": "Bayburt", "bilecik": "Bilecik", "bingol": "Bingöl", "bitlis": "Bitlis",
    "bolu": "Bolu", "burdur": "Burdur", "bursa": "Bursa", "canakkale": "Çanakkale", "cankiri": "Çankırı",
    "corum": "Çorum", "denizli": "Denizli", "diyarbakir": "Diyarbakır", "duzce": "Düzce", "edirne": "Edirne",
    "elazig": "Elazığ", "erzincan": "Erzincan", "erzurum": "Erzurum", "eskisehir": "Eskişehir",
    "gaziantep": "Gaziantep", "giresun": "Giresun", "gumushane": "Gümüşhane", "hakkari": "Hakkari",
    "hatay": "Hatay", "igdir": "Iğdır", "isparta": "Isparta", "istanbul": "İstanbul", "izmir": "İzmir",
    "kahramanmaras": "Kahramanmaraş", "karabuk": "Karabük", "karaman": "Karaman", "kars": "Kars",
    "kastamonu": "Kastamonu", "kayseri": "Kayseri", "kilis": "Kilis", "kirikkale": "Kırıkkale",
    "kirklareli": "Kırklareli", "kirsehir": "Kırşehir", "kocaeli": "Kocaeli", "konya": "Konya",
    "kutahya": "Kütahya", "malatya": "Malatya", "manisa": "Manisa", "mardin": "Mardin", "mersin": "Mersin",
    "icel": "Mersin", "mugla": "Muğla", "mus": "Muş", "nevsehir": "Nevşehir", "nigde": "Niğde",
    "ordu": "Ordu", "osmaniye": "Osmaniye", "rize": "Rize", "sakarya": "Sakarya", "samsun": "Samsun",
    "sanliurfa": "Şanlıurfa", "siirt": "Siirt", "sinop": "Sinop", "sirnak": "Şırnak", "sivas": "Sivas",
    "tekirdag": "Tekirdağ", "tokat": "Tokat", "trabzon": "Trabzon", "tunceli": "Tunceli", "usak": "Uşak",
    "van": "Van", "yalova": "Yalova", "yozgat": "Yozgat", "zonguldak": "Zonguldak",
}

VIP_SUFFIX_RE = re.compile(r"\s*\([^)]*WhatsApp[^)]*\)\s*", re.IGNORECASE)

CHILD_FK_TABLES = [
    ("customer_interactions", "customer_id"),
    ("customer_contacts", "customer_id"),
    ("proforma_invoices", "customer_id"),
    ("customer_fleet_vehicles", "customer_id"),
    ("customer_reminders", "customer_id"),
    ("customer_trade_ins", "customer_id"),
    ("customer_attachments", "customer_id"),
    ("proposal_trackings", "customer_id"),
    ("discovered_companies", "matched_customer_id"),
    ("tenders", "matched_customer_id"),
    ("bodybuilder_referrals", "crm_customer_id"),
    ("new_company_registrations", "matched_customer_id"),
    ("web_intent_signals", "matched_customer_id"),
    ("sales_activities", "customer_id"),
    ("visits", "customer_id"),
    ("route_stops", "customer_id"),
    ("call_logs", "customer_id"),
    ("whatsapp_messages", "customer_id"),
    ("customer_vehicle_interests", "customer_id"),
]


def tr_ascii(s: Optional[str]) -> str:
    if not s:
        return ""
    return str(s).translate(TR_ASCII_MAP).lower()


def norm_city_tr(city: Optional[str]) -> str:
    if not city:
        return ""
    raw = str(city).strip()
    k = re.sub(r"[^a-z]", "", tr_ascii(raw))
    return CITY_CANONICAL.get(k, raw)


def clean_phone_10(phone: Optional[str]) -> str:
    if not phone:
        return ""
    d = re.sub(r"\D", "", str(phone))
    if d.startswith("0090"):
        d = d[4:]
    elif d.startswith("90") and len(d) >= 12:
        d = d[2:]
    elif d.startswith("0") and len(d) == 11:
        d = d[1:]
    if len(d) != 10:
        return ""
    if len(set(d)) <= 2:
        return ""
    if d in ("5555555555", "5000000000", "5320000000", "5330000000", "5420000000", "1234567890", "0123456789"):
        return ""
    if d.startswith("0") or d.startswith("1"):
        return ""
    return d


def is_gsm_10(d10: str) -> bool:
    return len(d10) == 10 and d10.startswith("5")


def format_phone_tr(d10: str) -> str:
    if len(d10) != 10:
        return ""
    return f"0{d10[:3]} {d10[3:6]} {d10[6:8]} {d10[8:10]}"


def strip_vip_suffix(name: Optional[str]) -> str:
    if not name:
        return ""
    cleaned = VIP_SUFFIX_RE.sub(" ", str(name)).strip()
    cleaned = re.sub(r"\s{2,}", " ", cleaned)
    return cleaned or str(name).strip()


def norm_company_strict(name: Optional[str]) -> str:
    s = tr_ascii(strip_vip_suffix(name))
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    stop = {"ltd", "sti", "as", "limited", "sirketi", "anonim", "san", "tic", "sanayi", "ticaret", "ve"}
    tokens = [t for t in s.split() if t and t not in stop]
    return " ".join(tokens)


def _vip_rank(status: Optional[str]) -> int:
    if status == "opened":
        return 2
    if status == "sent":
        return 1
    return 0


def safe_merge_customer(db: Session, primary: Customer, sec: Customer) -> None:
    """Zero-data-loss merge of `sec` into `primary` across all 19 referencing tables."""
    if primary.id == sec.id:
        return

    # 1. Re-point all child foreign keys safely
    for table_name, fk_col in CHILD_FK_TABLES:
        try:
            with db.begin_nested():
                db.execute(
                    text(f"UPDATE {table_name} SET {fk_col} = :pid WHERE {fk_col} = :sid"),
                    {"pid": primary.id, "sid": sec.id},
                )
        except Exception:
            pass

    # 2. Merge phones cleanly (GSM preferred in `phone`, landline in `landline_phone`)
    p_d = clean_phone_10(primary.phone)
    p_land = clean_phone_10(primary.landline_phone)
    s_d = clean_phone_10(sec.phone)
    s_land = clean_phone_10(sec.landline_phone)

    all_gsms = []
    all_lands = []
    for d in (p_d, p_land, s_d, s_land):
        if not d:
            continue
        if is_gsm_10(d):
            if d not in all_gsms:
                all_gsms.append(d)
        else:
            if d not in all_lands:
                all_lands.append(d)

    if all_gsms:
        primary.phone = format_phone_tr(all_gsms[0])
        if all_lands:
            primary.landline_phone = format_phone_tr(all_lands[0])
    elif all_lands:
        primary.phone = format_phone_tr(all_lands[0])
        if len(all_lands) > 1 and not primary.landline_phone:
            primary.landline_phone = format_phone_tr(all_lands[1])

    # Extra GSMs beyond the first -> store as contact if not already present
    existing_contact_phones = {
        clean_phone_10(ct.phone)
        for ct in db.query(CustomerContact).filter(CustomerContact.customer_id == primary.id).all()
        if ct.phone
    }
    for extra_gsm in all_gsms[1:]:
        if extra_gsm not in existing_contact_phones:
            db.add(CustomerContact(
                customer_id=primary.id,
                contact_name=strip_vip_suffix(sec.company_name)[:190] or "Ek Yetkili",
                role="Birleştirilen Numara",
                phone=format_phone_tr(extra_gsm),
                notes=f"Mükerrer birleştirme (eski ID: {sec.id})",
                is_primary=False,
            ))
            existing_contact_phones.add(extra_gsm)

    # 3. Fill missing scalar fields
    if not primary.email and sec.email:
        primary.email = sec.email
    if not primary.website and sec.website:
        primary.website = sec.website
    if not primary.sector and sec.sector:
        primary.sector = sec.sector
    if not primary.city and sec.city:
        primary.city = norm_city_tr(sec.city)
    if not primary.district and sec.district:
        primary.district = sec.district
    if not primary.address and sec.address:
        primary.address = sec.address
    if not primary.tax_number and sec.tax_number:
        primary.tax_number = sec.tax_number
    if not primary.pipeline_stage and sec.pipeline_stage:
        primary.pipeline_stage = sec.pipeline_stage
    if not primary.segment and sec.segment:
        primary.segment = sec.segment
    if not primary.potential_level and sec.potential_level:
        primary.potential_level = sec.potential_level
    if (sec.potential_score or 0) > (primary.potential_score or 0):
        primary.potential_score = sec.potential_score
    if sec.last_contact_date and (not primary.last_contact_date or sec.last_contact_date > primary.last_contact_date):
        primary.last_contact_date = sec.last_contact_date

    # 4. Preserve VIP link sent/opened status
    if _vip_rank(sec.vip_link_status) > _vip_rank(primary.vip_link_status):
        primary.vip_link_status = sec.vip_link_status
    if sec.vip_link_sent_at and (not primary.vip_link_sent_at or _to_naive_utc(sec.vip_link_sent_at) > _to_naive_utc(primary.vip_link_sent_at)):
        primary.vip_link_sent_at = sec.vip_link_sent_at
    if sec.vip_link_opened_at and (not primary.vip_link_opened_at or _to_naive_utc(sec.vip_link_opened_at) > _to_naive_utc(primary.vip_link_opened_at)):
        primary.vip_link_opened_at = sec.vip_link_opened_at

    # 5. Merge sales notes cleanly without duplicating
    if sec.sales_notes and sec.sales_notes.strip():
        cur_notes = (primary.sales_notes or "").strip()
        if sec.sales_notes.strip() not in cur_notes:
            primary.sales_notes = (cur_notes + "\n" + sec.sales_notes.strip()).strip() if cur_notes else sec.sales_notes.strip()

    # 6. Delete secondary record
    db.delete(sec)
    db.flush()


# Bir etkileşim/aktivite notunun gerçekten VIP link gönderimi olduğunu gösteren işaretler
# (sadece "whatsapp" türü yetmez: sıradan WhatsApp mesajları VIP link sayılmamalı)
VIP_SENT_MARKERS = ("vip link", "[vip", "fiyat-listesi", "onrender.com/m/", "dijital showroom")


def _is_vip_sent_text(*texts: Optional[str]) -> bool:
    for t in texts:
        low = (t or "").lower()
        if any(m in low for m in VIP_SENT_MARKERS):
            return True
    return False


def _to_naive_utc(value: Any) -> Optional[datetime]:
    """DB'den gelen datetime/str değerini karşılaştırılabilir naive UTC datetime'a çevirir."""
    if value is None:
        return None
    if isinstance(value, str):
        try:
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    if not isinstance(value, datetime):
        return None
    if value.tzinfo is not None:
        value = value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


# Kişiye özel gönderilen (grup / durum / banka yayını OLMAYAN) VIP link ref kodları.
# CRM'de kaydı olmayan numaraya atılan linkte cid bulunmaz; ziyaretçi numarasını girince otomatik müşteri olur.
PERSONAL_VIP_REFS = ("wa_ozel", "wa_musteri", "partner_vip_ozel")
_PERSONAL_REF_RE = re.compile(r"[?&]ref=(" + "|".join(PERSONAL_VIP_REFS) + r")(?:&|$)")


def is_personal_vip_signal(source: Optional[str], page_url: Optional[str]) -> bool:
    """Sinyal kişiye özel bir VIP linkten mi geldi? (?cid=<id> veya kişiye özel ref kodu)"""
    url = page_url or ""
    if re.search(r"[?&]cid=\d+", url):
        return True
    return (source or "") in PERSONAL_VIP_REFS or _PERSONAL_REF_RE.search(url) is not None


def mark_vip_link_opened(db: Session, customer_id: int, opened_at: Optional[datetime] = None) -> bool:
    """
    Müşteri kişiye özel VIP linkini açtığında çağrılır: durumu 'opened' yapar ve
    vip_link_opened_at'i günceller. vip_link_sent_at'e DOKUNMAZ (gönderim zamanı korunur).
    Commit çağırana aittir. Müşteri bulunamazsa False döner.
    """
    cust = db.query(Customer).filter(Customer.id == customer_id).first()
    if not cust:
        return False
    opened_at = _to_naive_utc(opened_at) or datetime.utcnow()
    cust.vip_link_status = "opened"
    prev = _to_naive_utc(cust.vip_link_opened_at)
    if not prev or opened_at > prev:
        cust.vip_link_opened_at = opened_at
    return True


def sync_existing_vip_links(db: Session) -> Dict[str, Any]:
    """
    Geçmiş kayıtlardan VIP link durumunu eşitler (sadece yükseltir, hiçbir durumu düşürmez):
    - 'opened': müşterinin kişiye özel VIP linkinden (?cid= veya wa_ozel/wa_musteri/partner_vip_ozel) gelen portal sinyali varsa.
      Telefon / firma adı benzerliği ile tahmini eşleştirme YAPILMAZ.
    - 'sent': notunda VIP link gönderim işareti olan WhatsApp etkileşimi veya satış aktivitesi varsa.
    Açılma zamanı vip_link_opened_at'e yazılır; vip_link_sent_at sadece boşsa gönderim kaydının zamanıyla doldurulur.
    """
    customers = db.query(Customer).filter(Customer.is_active == True).all()
    by_id: Dict[int, Customer] = {c.id: c for c in customers}

    cleaned_names = 0
    opened_ids = set()
    sent_ids = set()

    for c in customers:
        if c.company_name and "WhatsApp Özel Müşteri" in c.company_name:
            c.company_name = strip_vip_suffix(c.company_name)
            cleaned_names += 1

    # 1. Kişiye özel VIP linkten gelen portal sinyalleri -> 'opened'
    try:
        with db.begin_nested():
            rows = db.execute(text(
                "SELECT matched_customer_id, source, page_url, created_at "
                "FROM web_intent_signals WHERE matched_customer_id IS NOT NULL"
            )).fetchall()
        for mcid, source, page_url, created_at in rows:
            if mcid not in by_id or not is_personal_vip_signal(source, page_url):
                continue
            mark_vip_link_opened(db, mcid, created_at)
            opened_ids.add(mcid)
    except Exception as exc:
        print(f"[VIP sync] web_intent_signals taranamadı: {exc}")

    def _mark_sent(cid: int, created_at: Any) -> None:
        c = by_id[cid]
        if _vip_rank(c.vip_link_status) < 1:
            c.vip_link_status = "sent"
        if not c.vip_link_sent_at:
            c.vip_link_sent_at = _to_naive_utc(created_at) or datetime.utcnow()
        sent_ids.add(cid)

    # 2. CRM etkileşimleri (VIP Planlama / WhatsApp butonu notları) -> 'sent'
    try:
        with db.begin_nested():
            rows = db.execute(text(
                "SELECT customer_id, interaction_type, notes, created_at FROM customer_interactions"
            )).fetchall()
        for cid, itype, notes, created_at in rows:
            # Portal ziyaretleri 'web' türüyle ve "VIP Link" geçen notla yazılır: gönderim sayılmaz
            if cid in by_id and (itype or "").lower() == "whatsapp" and _is_vip_sent_text(notes):
                _mark_sent(cid, created_at)
    except Exception as exc:
        print(f"[VIP sync] customer_interactions taranamadı: {exc}")

    # 3. Satış aktiviteleri -> 'sent'
    try:
        with db.begin_nested():
            rows = db.execute(text(
                "SELECT customer_id, activity_type, message_content, notes, created_at FROM sales_activities"
            )).fetchall()
        for cid, atype, msg, notes, created_at in rows:
            if cid in by_id and (atype or "").lower() == "whatsapp" and _is_vip_sent_text(msg, notes):
                _mark_sent(cid, created_at)
    except Exception as exc:
        print(f"[VIP sync] sales_activities taranamadı: {exc}")

    db.commit()
    return {
        "opened_marked": len(opened_ids),
        "sent_marked": len(sent_ids - opened_ids),
        "cleaned_names": cleaned_names,
    }


def deduplicate_crm_auto(db: Session, max_groups: int = 20) -> Dict[str, Any]:
    """
    CRM içindeki şehir yazım hatalarını (örn. 'samsun' -> 'Samsun') düzeltir,
    (👑 WhatsApp Özel Müşteri Ziyaretçisi) eklerini temizler ve
    aynı telefon veya aynı (firma adı + şehir) kayıtlarını veri kaybı olmadan birleştirir.
    """
    customers = db.query(Customer).filter(Customer.is_active == True).order_by(Customer.id.asc()).all()

    cities_normalized = 0
    names_cleaned = 0

    for c in customers:
        if c.city:
            nc = norm_city_tr(c.city)
            if nc != c.city:
                c.city = nc
                cities_normalized += 1
        if c.company_name and "WhatsApp Özel Müşteri" in c.company_name:
            c.company_name = strip_vip_suffix(c.company_name)
            names_cleaned += 1

    db.flush()

    def _primary_score(c: Customer):
        return (
            1 if c.pipeline_stage else 0,
            _vip_rank(c.vip_link_status),
            1 if is_gsm_10(clean_phone_10(c.phone)) else 0,
            1 if c.source != "web_intent_signal" else 0,
            len(c.company_name or ""),
            -c.id,
        )

    removed_ids = set()
    groups_merged = 0

    # Pass 1: Merge by exact 10-digit phone
    by_phone: Dict[str, List[Customer]] = defaultdict(list)
    for c in customers:
        d = clean_phone_10(c.phone)
        if d:
            by_phone[d].append(c)

    for d, group in by_phone.items():
        if groups_merged >= max_groups:
            break
        alive = [c for c in group if c.id not in removed_ids]
        if len(alive) < 2:
            continue
        alive.sort(key=_primary_score, reverse=True)
        primary = alive[0]
        for sec in alive[1:]:
            safe_merge_customer(db, primary, sec)
            removed_ids.add(sec.id)
        groups_merged += 1

    # Pass 2: Merge by exact (norm_company_strict, norm_city)
    by_name_city: Dict[tuple, List[Customer]] = defaultdict(list)
    for c in customers:
        if c.id in removed_ids:
            continue
        nk = norm_company_strict(c.company_name)
        ct = norm_city_tr(c.city)
        if len(nk) >= 5 and ct:
            by_name_city[(nk, ct)].append(c)

    for key, group in by_name_city.items():
        if groups_merged >= max_groups:
            break
        alive = [c for c in group if c.id not in removed_ids]
        if len(alive) < 2:
            continue
        alive.sort(key=_primary_score, reverse=True)
        primary = alive[0]
        for sec in alive[1:]:
            safe_merge_customer(db, primary, sec)
            removed_ids.add(sec.id)
        groups_merged += 1

    db.commit()
    return {
        "cities_normalized": cities_normalized,
        "names_cleaned": names_cleaned,
        "groups_merged": groups_merged,
        "records_removed": len(removed_ids),
    }


def bulk_sync_erc_batch(db: Session, records: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Temizlenmiş ve normalize edilmiş ERC OTO müşteri kayıtlarını mevcut CRM ile çapraz tarayarak
    mükerrerleri birleştirir (eksik GSM/sabit hat/adres/yetkili bilgilerini doldurur) ve yenileri ekler.
    """
    existing = db.query(Customer).filter(Customer.is_active == True).all()
    by_phone: Dict[str, Customer] = {}
    by_name_city: Dict[tuple, Customer] = {}

    for c in existing:
        for f in (c.phone, c.landline_phone):
            d = clean_phone_10(f)
            if d and d not in by_phone:
                by_phone[d] = c
        nk = norm_company_strict(c.company_name)
        ct = norm_city_tr(c.city)
        if len(nk) >= 4 and (nk, ct) not in by_name_city:
            by_name_city[(nk, ct)] = c

    # Existing contacts cache per customer_id
    contacts_by_cid: Dict[int, set] = defaultdict(set)
    for ct in db.query(CustomerContact.customer_id, CustomerContact.contact_name, CustomerContact.phone).all():
        cid, cname, cphone = ct[0], tr_ascii(ct[1] or ""), clean_phone_10(ct[2])
        if cname:
            contacts_by_cid[cid].add(("n", cname))
        if cphone:
            contacts_by_cid[cid].add(("p", cphone))

    merged_count = 0
    created_count = 0
    contacts_added = 0

    for rec in records:
        company_name = (rec.get("company_name") or "").strip()
        if len(company_name) < 2:
            continue

        city = norm_city_tr(rec.get("city") or "")
        district = (rec.get("district") or "").strip() or None
        address = (rec.get("address") or "").strip() or None
        sector = (rec.get("sector") or "").strip() or None
        codes = rec.get("codes") or ([rec["code"]] if rec.get("code") else [])
        code_note = f"ERC Bayi Kodu: {', '.join(str(x) for x in codes)}" if codes else ""

        gsms = [d for d in (clean_phone_10(x) for x in (rec.get("gsms") or [])) if is_gsm_10(d)]
        lands = [d for d in (clean_phone_10(x) for x in (rec.get("landlines") or [])) if d and not is_gsm_10(d)]
        # Deduplicate preserving order
        gsms = list(dict.fromkeys(gsms))
        lands = list(dict.fromkeys(lands))

        primary_phone = format_phone_tr(gsms[0]) if gsms else (format_phone_tr(lands[0]) if lands else None)
        landline_phone = format_phone_tr(lands[0]) if (gsms and lands) else (format_phone_tr(lands[1]) if (not gsms and len(lands) > 1) else None)

        nk = norm_company_strict(company_name)
        matched: Optional[Customer] = None

        # Match by phone first
        for d in gsms + lands:
            if d in by_phone:
                matched = by_phone[d]
                break
        # Match by company + city
        if not matched and len(nk) >= 4 and (nk, city) in by_name_city:
            matched = by_name_city[(nk, city)]

        if matched:
            merged_count += 1
            cur_p = clean_phone_10(matched.phone)
            cur_l = clean_phone_10(matched.landline_phone)

            # Upgrade landline-only or empty phone to GSM
            if gsms and not is_gsm_10(cur_p):
                if cur_p and not cur_l:
                    matched.landline_phone = format_phone_tr(cur_p)
                matched.phone = format_phone_tr(gsms[0])
            elif not cur_p and primary_phone:
                matched.phone = primary_phone

            if not matched.landline_phone and lands:
                matched.landline_phone = format_phone_tr(lands[0])

            if not matched.city and city:
                matched.city = city
            if not matched.district and district:
                matched.district = district
            if not matched.address and address:
                matched.address = address
            if not matched.sector and sector:
                matched.sector = sector

            if code_note:
                cur_notes = matched.sales_notes or ""
                if code_note not in cur_notes:
                    matched.sales_notes = (cur_notes + "\n" + code_note).strip() if cur_notes else code_note

            target_cust = matched
        else:
            created_count += 1
            target_cust = Customer(
                company_name=company_name[:490],
                city=city or None,
                district=district[:95] if district else None,
                address=address,
                phone=primary_phone,
                landline_phone=landline_phone,
                sector=sector[:195] if sector else None,
                sales_notes=code_note or None,
                source="erc_oto_excel",
                is_active=True,
                potential_score=0,
            )
            db.add(target_cust)

            if len(nk) >= 4 and (nk, city) not in by_name_city:
                by_name_city[(nk, city)] = target_cust

        # Update phone lookup index
        for d in gsms + lands:
            if d not in by_phone:
                by_phone[d] = target_cust

        # Add Yetkili contacts (deduplicated, using ORM relationship to avoid per-row flush!)
        cid_key = target_cust.id if target_cust.id is not None else id(target_cust)
        cset = contacts_by_cid[cid_key]
        for ct in (rec.get("contacts") or []):
            cname = (ct.get("name") or "").strip()
            cphone_d = clean_phone_10(ct.get("phone"))
            if not cname and not cphone_d:
                continue
            cname_norm = tr_ascii(cname)
            if cname_norm and ("n", cname_norm) in cset:
                continue
            if not cname_norm and cphone_d and ("p", cphone_d) in cset:
                continue
            new_ct = CustomerContact(
                contact_name=(cname or "Yetkili")[:195],
                role="Yetkili",
                phone=format_phone_tr(cphone_d) if cphone_d else None,
                notes="ERC OTO Excel",
                is_primary=(len(cset) == 0),
            )
            if target_cust.id is not None:
                new_ct.customer_id = target_cust.id
                db.add(new_ct)
            else:
                target_cust.contacts.append(new_ct)
            if cname_norm:
                cset.add(("n", cname_norm))
            if cphone_d:
                cset.add(("p", cphone_d))
            contacts_added += 1

    db.commit()
    return {
        "merged": merged_count,
        "created": created_count,
        "contacts_added": contacts_added,
    }


def get_vip_outreach_plan(
    db: Session,
    city: Optional[str] = None,
    status_filter: str = "ready",  # ready | sent | landline_only | all
    source_filter: str = "all",    # all | erc_oto_excel | crm
    search: Optional[str] = None,
    page: int = 1,
    page_size: int = 30,
) -> Dict[str, Any]:
    """
    VIP Link Gönderim Planlama Merkezi verisi:
    - Genel özet (GSM hazır, atılmış/incelenmiş, bugün atılan, sabit hatlı)
    - İl bazlı canlı dağılım
    - Filtrelenmiş, sayfalı gönderim kuyruğu
    """
    all_rows = db.query(
        Customer.id,
        Customer.company_name,
        Customer.city,
        Customer.district,
        Customer.phone,
        Customer.landline_phone,
        Customer.sector,
        Customer.source,
        Customer.vip_link_status,
        Customer.vip_link_sent_at,
        Customer.vip_link_opened_at,
        Customer.sales_notes,
        Customer.pipeline_stage,
    ).filter(Customer.is_active == True).all()

    # "Bugün" Türkiye saatine (UTC+3, yaz saati yok) göre; DB'deki zamanlar naive UTC
    tr_offset = timedelta(hours=3)
    today_tr = (datetime.utcnow() + tr_offset).date()

    summary = {
        "total_customers": len(all_rows),
        "ready_gsm_pending": 0,
        "already_sent": 0,
        "already_opened": 0,
        "already_sent_or_opened": 0,
        "landline_only": 0,
        "no_phone": 0,
        "sent_today": 0,
    }

    city_map: Dict[str, Dict[str, int]] = defaultdict(lambda: {
        "total": 0, "ready_gsm": 0, "sent_or_opened": 0, "landline_only": 0
    })

    search_norm = tr_ascii(search.strip()) if search and search.strip() else ""
    search_digits = re.sub(r"\D", "", search or "") if search else ""
    city_filter_norm = norm_city_tr(city) if city and city not in ("all", "other", "") else city

    TOP_CITIES = {"Samsun", "Ordu", "Çorum", "Tokat", "Amasya", "Giresun", "Sinop", "İstanbul", "Ankara", "Kastamonu", "Sivas"}

    filtered = []
    for r in all_rows:
        cid, cname, ccity, cdistrict, cphone, cland, csector, csource, vstatus, vsent_at, vopened_at, cnotes, cstage = r
        norm_ct = norm_city_tr(ccity) if ccity else "Belirtilmemiş"
        d_phone = clean_phone_10(cphone)
        d_land = clean_phone_10(cland)
        has_gsm = is_gsm_10(d_phone)
        has_landline = (bool(d_phone) and not has_gsm) or bool(d_land)
        is_sent_or_opened = vstatus in ("sent", "opened")

        sent_utc = _to_naive_utc(vsent_at)
        if sent_utc and (sent_utc + tr_offset).date() == today_tr:
            summary["sent_today"] += 1

        if is_sent_or_opened:
            summary["already_sent_or_opened"] += 1
            if vstatus == "opened":
                summary["already_opened"] += 1
            else:
                summary["already_sent"] += 1
            city_map[norm_ct]["sent_or_opened"] += 1
        elif has_gsm:
            summary["ready_gsm_pending"] += 1
            city_map[norm_ct]["ready_gsm"] += 1
        elif has_landline:
            summary["landline_only"] += 1
            city_map[norm_ct]["landline_only"] += 1
        else:
            summary["no_phone"] += 1

        city_map[norm_ct]["total"] += 1

        # Apply filters for list output
        if source_filter == "erc_oto_excel" and csource != "erc_oto_excel":
            continue
        if source_filter == "crm" and csource == "erc_oto_excel":
            continue

        if city_filter_norm and city_filter_norm != "all":
            if city_filter_norm == "other":
                if norm_ct in TOP_CITIES:
                    continue
            elif norm_ct != city_filter_norm:
                continue

        if status_filter == "ready":
            if not has_gsm or is_sent_or_opened:
                continue
        elif status_filter == "sent":
            if not is_sent_or_opened:
                continue
        elif status_filter == "landline_only":
            if has_gsm or not has_landline:
                continue

        if search_norm:
            hay = tr_ascii(f"{cname or ''} {norm_ct} {cdistrict or ''} {csector or ''} {cnotes or ''}")
            phone_match = bool(search_digits and len(search_digits) >= 4 and (search_digits in (d_phone + d_land)))
            if search_norm not in hay and not phone_match:
                continue

        filtered.append({
            "id": cid,
            "company_name": cname,
            "city": norm_ct,
            "district": cdistrict,
            "phone": cphone,
            "landline_phone": cland,
            "has_gsm": has_gsm,
            "sector": csector,
            "source": csource,
            "vip_link_status": vstatus,
            "vip_link_sent_at": vsent_at.isoformat() if vsent_at else None,
            "vip_link_opened_at": vopened_at.isoformat() if vopened_at else None,
            "pipeline_stage": cstage,
            "sales_notes": cnotes,
        })

    # Sort: for 'sent' newest sent first; for 'ready' prioritize Samsun/Black Sea then alphabetical
    PRIORITY_ORDER = {
        "Samsun": 1, "Ordu": 2, "Çorum": 3, "Tokat": 4, "Amasya": 5, "Giresun": 6, "Sinop": 7,
        "Kastamonu": 8, "Sivas": 9, "İstanbul": 10, "Ankara": 11
    }
    if status_filter == "sent":
        # En son hareket (açılma veya gönderim) en üstte
        filtered.sort(
            key=lambda x: (max(x["vip_link_opened_at"] or "", x["vip_link_sent_at"] or ""), x["id"]),
            reverse=True,
        )
    else:
        filtered.sort(key=lambda x: (PRIORITY_ORDER.get(x["city"], 99), tr_ascii(x["company_name"])))

    total_filtered = len(filtered)
    total_pages = max(1, (total_filtered + page_size - 1) // page_size)
    page = max(1, min(page, total_pages))
    start = (page - 1) * page_size
    page_items = filtered[start:start + page_size]

    # Attach primary contact name for the current page items
    if page_items:
        page_ids = [x["id"] for x in page_items]
        contacts = db.query(CustomerContact).filter(CustomerContact.customer_id.in_(page_ids)).all()
        cmap = defaultdict(list)
        for ct in contacts:
            cmap[ct.customer_id].append(ct)
        for item in page_items:
            cts = cmap.get(item["id"], [])
            item["contacts_count"] = len(cts)
            item["primary_contact_name"] = cts[0].contact_name if cts else None

    city_breakdown = [
        {"city": k, **v}
        for k, v in sorted(city_map.items(), key=lambda kv: (-kv[1]["ready_gsm"], -kv[1]["total"]))
    ]

    return {
        "summary": summary,
        "city_breakdown": city_breakdown,
        "items": page_items,
        "total": total_filtered,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def mark_vip_link_sent(
    db: Session,
    customer_id: int,
    user_id: Optional[int],
    note: Optional[str] = None,
    status: str = "sent",
) -> Dict[str, Any]:
    cust = db.query(Customer).filter(Customer.id == customer_id).first()
    if not cust:
        return {"error": "Müşteri bulunamadı"}
    now = datetime.utcnow()
    if _vip_rank(status) >= _vip_rank(cust.vip_link_status):
        cust.vip_link_status = status
    cust.vip_link_sent_at = now
    cust.last_contact_date = date.today()
    if user_id:
        db.add(CustomerInteraction(
            customer_id=cust.id,
            user_id=user_id,
            interaction_type="whatsapp",
            notes=note or "[VIP Planlama] Kişiye özel VIP Dijital Showroom linki WhatsApp ile gönderildi.",
        ))
    db.commit()
    return {
        "id": cust.id,
        "vip_link_status": cust.vip_link_status,
        "vip_link_sent_at": cust.vip_link_sent_at.isoformat() if cust.vip_link_sent_at else None,
    }


def reset_vip_link_status(db: Session, customer_id: int) -> Dict[str, Any]:
    cust = db.query(Customer).filter(Customer.id == customer_id).first()
    if not cust:
        return {"error": "Müşteri bulunamadı"}
    cust.vip_link_status = None
    cust.vip_link_sent_at = None
    db.commit()
    return {"id": cust.id, "vip_link_status": None, "vip_link_sent_at": None}


def bulk_mark_vip_sent_by_phones(
    db: Session,
    phones: List[str],
    names: Optional[List[str]] = None,
    note: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Tarayıcı geçmişinden (localStorage), Dashboard VIP Link Üretici'den veya toplu yapıştırmadan
    gelen telefon numaraları / firma isimlerini canlı CRM müşterileriyle eşleştirip
    vip_link_status='sent' olarak işaretler.
    """
    target_phones = {d for d in (clean_phone_10(p) for p in (phones or [])) if d}
    target_names = {norm_company_strict(n) for n in (names or []) if len(norm_company_strict(n)) >= 5}

    if not target_phones and not target_names:
        return {"newly_marked": 0, "already_marked": 0, "total_matched": 0}

    customers = db.query(Customer).filter(Customer.is_active == True).all()
    by_id = {c.id: c for c in customers}
    matched_customers: Dict[int, Customer] = {}

    for c in customers:
        for f in (c.phone, c.landline_phone):
            d = clean_phone_10(f)
            if d and d in target_phones:
                matched_customers[c.id] = c
                break
        if c.id not in matched_customers and target_names:
            nk = norm_company_strict(c.company_name)
            if nk and nk in target_names:
                matched_customers[c.id] = c

    # Also match CustomerContact phones
    if target_phones:
        for ct in db.query(CustomerContact.customer_id, CustomerContact.phone).all():
            d = clean_phone_10(ct[1])
            if d and d in target_phones and ct[0] in by_id:
                matched_customers[ct[0]] = by_id[ct[0]]

    now = datetime.utcnow()
    newly_marked = 0
    already_marked = 0

    for c in matched_customers.values():
        if c.vip_link_status in ("sent", "opened"):
            already_marked += 1
        else:
            c.vip_link_status = "sent"
            c.vip_link_sent_at = now
            newly_marked += 1

    if newly_marked > 0:
        db.commit()

    return {
        "newly_marked": newly_marked,
        "already_marked": already_marked,
        "total_matched": len(matched_customers),
    }
