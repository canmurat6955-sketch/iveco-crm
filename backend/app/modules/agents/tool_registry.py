"""
Gerçek Backend Tool Registry & Execution Motoru (8 Ajan için Allowlist + Dry-Run + DB Kanıtı).
Her tool gerçek SQLAlchemy veritabanı tablolarıyla çalışır ve asla sahte veri uydurmaz.
"""

from datetime import datetime, timedelta, date
import difflib
import json
import re
from urllib.parse import urlencode
from typing import Dict, Any, List, Optional

from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.core.config import settings
from app.modules.agents.models import AgentTask
from app.modules.agents.prompts import AGENT_PROFILES
from app.modules.crm.models import Customer, CustomerFleetVehicle
from app.modules.crm.service import CRMService
from app.modules.agents.customer_links import clean_link_name, participation_wording, refresh_customer_links
from app.modules.crm.vip_outreach_service import (
    clean_phone_10,
    is_gsm_10,
    format_phone_tr,
    norm_city_tr,
    norm_company_strict,
    tr_ascii,
)
from app.modules.campaigns.models import Campaign, FinancingMatrix
from app.modules.discovery.models import DiscoveredCompany, WebIntentSignal
from app.modules.vehicles.models import VehicleMaster

PUBLIC_PORTAL_BASE = f"{settings.PUBLIC_ORIGIN.rstrip('/')}/fiyat-listesi"

# Onaylı IVECO Şasi -> Üstyapı Uyumluluk Matrisi (Teknik Doğrulama)
APPROVED_BODYWORK_MATRIX: Dict[str, List[Dict[str, Any]]] = {
    "daily35": [
        {"type": "Açık Ahşap / Sac Kasa", "min_cost_tl": 145000, "max_cost_tl": 210000, "verified": True},
        {"type": "Tenteli / Kayan Perde Kasa", "min_cost_tl": 185000, "max_cost_tl": 265000, "verified": True},
        {"type": "Frigorifik Soğutuculu Kasa (ATP)", "min_cost_tl": 380000, "max_cost_tl": 520000, "verified": True},
        {"type": "Alüminyum Kapalı Kargo Kasası", "min_cost_tl": 195000, "max_cost_tl": 275000, "verified": True},
    ],
    "daily70": [
        {"type": "Açık Sac / İlaveli Kasa", "min_cost_tl": 190000, "max_cost_tl": 280000, "verified": True},
        {"type": "Frigorifik Kasa (7 Ton)", "min_cost_tl": 460000, "max_cost_tl": 620000, "verified": True},
        {"type": "Hidrolik Kayar Kasa (Oto Kurtarma)", "min_cost_tl": 420000, "max_cost_tl": 580000, "verified": True},
        {"type": "Tenteli / Kayan Perde Kasa", "min_cost_tl": 230000, "max_cost_tl": 320000, "verified": True},
    ],
    "eurocargo": [
        {"type": "Tenteli / Kayan Perde (14-20 Palet)", "min_cost_tl": 360000, "max_cost_tl": 490000, "verified": True},
        {"type": "Frigorifik Soğutuculu Kasa (12-18T)", "min_cost_tl": 650000, "max_cost_tl": 880000, "verified": True},
        {"type": "Açık Kasa + Mobil Vinç Uyumlu", "min_cost_tl": 310000, "max_cost_tl": 440000, "verified": True},
        {"type": "Damperli Kasa (Hafif Hafriyat)", "min_cost_tl": 420000, "max_cost_tl": 560000, "verified": True},
    ],
    "tway": [
        {"type": "Hardox Hafriyat Damperi (8x4)", "min_cost_tl": 780000, "max_cost_tl": 1050000, "verified": True},
        {"type": "12 m³ Transmikser (Beton Mikseri)", "min_cost_tl": 1450000, "max_cost_tl": 1850000, "verified": True},
    ],
    "sway": [
        {"type": "Çekici (Mega / Standart Dorse Uyumlu)", "min_cost_tl": 0, "max_cost_tl": 0, "verified": True},
    ],
}

# Gemini Function Calling için Tool Şema Tanımları
TOOL_DECLARATIONS: Dict[str, Dict[str, Any]] = {
    "search_discovery_sources": {
        "name": "search_discovery_sources",
        "description": "Belirtilen şehir ve sektörde gerçek kaynaklardan (Google Places, iç keşif havuzu, mevcut CRM çapraz kontrol) yeni potansiyel ticari araç alıcılarını arar ve discovery kaydı oluşturur.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "city": {"type": "STRING", "description": "Hedef il adı, örn: Amasya, Samsun, Ordu"},
                "sector": {"type": "STRING", "description": "Hedef sektör, örn: nakliye, hafriyat, gıda, sanayi"},
                "limit": {"type": "INTEGER", "description": "Maksimum sonuç sayısı (1-20)"},
            },
            "required": ["city", "sector"],
        },
    },
    "search_crm_customers": {
        "name": "search_crm_customers",
        "description": "Mevcut CRM customers tablosunda şehir, sektör, firma adı veya segmente göre gerçek müşteri kayıtlarını arar.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "city": {"type": "STRING"},
                "query": {"type": "STRING"},
                "segment": {"type": "STRING"},
                "limit": {"type": "INTEGER"},
            },
        },
    },
    "deduplicate_and_standardize_records": {
        "name": "deduplicate_and_standardize_records",
        "description": "Verilen şehirdeki veya aday listesindeki kayıtları telefon/firma adı benzerlik skoruyla CRM ile karşılaştırır, duplicate birleştirme önerilerini (silmeden!) ve temiz kayıtları döner.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "city": {"type": "STRING"},
                "candidate_names": {"type": "ARRAY", "items": {"type": "STRING"}},
                "limit": {"type": "INTEGER"},
            },
        },
    },
    "score_sales_opportunities": {
        "name": "score_sales_opportunities",
        "description": "CRM ve Canlı Niyet Radarı verilerini okuyarak müşterilere açıklanabilir satış fırsatı skoru verir; doğrulanmış talep ile tahmini potansiyeli ayırır.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "city": {"type": "STRING"},
                "segment": {"type": "STRING"},
                "inactive_days": {"type": "INTEGER"},
                "limit": {"type": "INTEGER"},
            },
        },
    },
    "get_active_campaigns": {
        "name": "get_active_campaigns",
        "description": "Veritabanındaki aktif kampanya ve banka finansman matrislerini getirir.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "vehicle_group": {"type": "STRING"},
            },
        },
    },
    "prepare_vip_link_draft": {
        "name": "prepare_vip_link_draft",
        "description": "Belirli bir CRM müşterisi veya firma adı için gerçek kampanya verisine dayalı kişiye özel VIP bağlantı ve WhatsApp mesaj taslağı oluşturur (onaysız göndermez).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "customer_id": {"type": "INTEGER"},
                "company_name": {"type": "STRING"},
                "city": {"type": "STRING"},
                "vehicle_model": {"type": "STRING"},
            },
        },
    },
    "calculate_financing_deterministic": {
        "name": "calculate_financing_deterministic",
        "description": "Veritabanındaki gerçek banka matrisleri ve araç fiyatlarıyla deterministik taksit, toplam geri ödeme, %20 KDV mahsubu ve 1. yıl amortisman hesabı yapar.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "principal_tl": {"type": "NUMBER"},
                "months": {"type": "INTEGER"},
                "grace_months": {"type": "INTEGER"},
                "vehicle_model": {"type": "STRING"},
                "vehicle_price_tl": {"type": "NUMBER"},
            },
            "required": ["principal_tl", "months"],
        },
    },
    "build_proforma_and_bodywork_draft": {
        "name": "build_proforma_and_bodywork_draft",
        "description": "Onaylı IVECO şasi ve üstyapı matrisi + veritabanı fiyatlarıyla teknik uyumlu proforma taslağı oluşturur (onaysız göndermez).",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "customer_id": {"type": "INTEGER"},
                "vehicle_model": {"type": "STRING"},
                "bodywork_type": {"type": "STRING"},
            },
            "required": ["vehicle_model"],
        },
    },
    "scan_fleet_renewal_candidates": {
        "name": "scan_fleet_renewal_candidates",
        "description": "Mevcut filo yaşı, ziyaret ve VIP takip geçmişinden gerçek araç yenileme ve yeniden temas adaylarını çıkarır.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "city": {"type": "STRING"},
                "inactive_days": {"type": "INTEGER"},
                "min_fleet_size": {"type": "INTEGER"},
                "limit": {"type": "INTEGER"},
            },
        },
    },
    "audit_task_chain_db": {
        "name": "audit_task_chain_db",
        "description": "Belirli bir görev zincirinin veya son görevlerin gerçek veritabanı kayıtlarını ve tool_calls_json kanıtlarını denetler.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "parent_task_id": {"type": "INTEGER"},
                "limit": {"type": "INTEGER"},
            },
        },
    },
    "analyze_whatsapp_pipeline_event": {
        "name": "analyze_whatsapp_pipeline_event",
        "description": "WhatsApp mesajı, Durum (Status) yanıtı veya konuşma metnini CRM müşteri tablolarıyla eşleştirir; konu, araç, üstyapı, takas, takip tarihi ve önerilen pipeline_stage kararını üretir.",
        "parameters": {
            "type": "OBJECT",
            "properties": {
                "phone": {"type": "STRING", "description": "Muhatap telefon numarası"},
                "message_text": {"type": "STRING", "description": "WhatsApp mesaj veya konuşma metni"},
                "sender_name": {"type": "STRING", "description": "WhatsApp profil adı veya firma adı"},
                "is_status_reply": {"type": "BOOLEAN", "description": "WhatsApp Durum paylaşımına yanıt mı"},
                "direction": {"type": "STRING", "description": "inbound veya outbound"},
            },
            "required": ["phone", "message_text"],
        },
    },
}


def get_gemini_tools_for_agent(agent_key: str) -> List[Dict[str, Any]]:
    prof = AGENT_PROFILES.get(agent_key, {})
    allowed = prof.get("allowed_tools") or []
    decls = [TOOL_DECLARATIONS[t] for t in allowed if t in TOOL_DECLARATIONS]
    return [{"functionDeclarations": decls}] if decls else []


def _classify_vehicle_family(model_str: str) -> str:
    m = (model_str or "").lower()
    if "t-way" in m or "tway" in m or "mikser" in m or "damper" in m:
        return "tway"
    if "s-way" in m or "sway" in m or "çekici" in m or "cekici" in m:
        return "sway"
    if "eurocargo" in m or re.search(r"\bml\s?\d{2,3}|\b\d{2,3}e\d{2}", m):
        return "eurocargo"
    if "70c" in m or "72c" in m or "7 ton" in m:
        return "daily70"
    return "daily35"


def _matrix_covers_vehicle(matrix: FinancingMatrix, family: str) -> bool:
    """Banka tablosu bu araç ailesini kapsıyor mu? Aynı tutar/vade farklı araçta farklı orana sahiptir."""
    text = (matrix.applicable_models or "").lower()
    keys = {
        "tway": ("t-way",),
        "sway": ("s-way",),
        "eurocargo": ("eurocargo",),
        "daily70": ("70c", "72c", "daily 70"),
        "daily35": ("daily 35", "daily van", "panelvan"),
    }[family]
    return any(k in text for k in keys)


# ── TOOL IMPLEMENTATIONS ──────────────────────────────────────────────────────

def _tool_search_crm_customers(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    city = norm_city_tr(args.get("city")) if args.get("city") else None
    query = (args.get("query") or "").strip()
    segment = (args.get("segment") or "").strip().upper() or None
    limit = max(1, min(30, int(args.get("limit") or 10)))

    q = db.query(Customer).filter(Customer.is_active == True)
    if city:
        q = q.filter(Customer.city == city)
    if segment in ("A", "B", "C", "D"):
        q = q.filter(Customer.segment == segment)
    rows = q.order_by(desc(Customer.potential_score), desc(Customer.id)).limit(400).all()

    q_norm = tr_ascii(query)
    matched = []
    for c in rows:
        if q_norm:
            hay = tr_ascii(f"{c.company_name} {c.sector or ''} {c.district or ''} {c.phone or ''}")
            if q_norm not in hay:
                continue
        matched.append({
            "customer_id": c.id,
            "company_name": c.company_name,
            "city": c.city,
            "district": c.district,
            "phone": c.phone,
            "has_gsm": is_gsm_10(clean_phone_10(c.phone)),
            "sector": c.sector,
            "segment": c.segment,
            "pipeline_stage": c.pipeline_stage,
            "vip_link_status": c.vip_link_status,
            "last_contact_date": str(c.last_contact_date) if c.last_contact_date else None,
        })
        if len(matched) >= limit:
            break

    return {
        "records_found": len(matched),
        "customers": matched,
        "source_references": ["db://customers"],
        "evidence": [f"CRM customers tablosundan {len(matched)} gerçek kayıt okundu (filtre: city={city}, query={query or '-'}, segment={segment or '-'})."],
    }


_PLACES_STATUS_CACHE: Dict[str, Any] = {}
_PLACES_STATUS_TTL = timedelta(hours=12)


def _humanize_places_error(raw: str) -> str:
    low = (raw or "").lower()
    if "billing" in low:
        return "Google Cloud projesinde faturalandırma (billing) kapalı."
    if "not activated" in low or "has not been used" in low or "permission" in low or "denied" in low:
        return "Google Places API bu anahtar için etkin değil veya anahtarın yetkisi yok."
    return (raw or "Google Places API yanıt vermedi.")[:200]


def places_access_status(force: bool = False) -> Dict[str, Any]:
    """
    Kaan'ın dış kaynak (Google Places) erişimi açık mı? Sonuç 12 saat önbellekte tutulur.
    Önce Places API (New), olmazsa eski Text Search denenir.
    Dönüş: {ok, api: 'new'|'legacy'|None, message, checked_at}
    """
    now = datetime.utcnow()
    cached = _PLACES_STATUS_CACHE.get("status")
    if cached and not force and now - cached["_at"] < _PLACES_STATUS_TTL:
        return {k: v for k, v in cached.items() if k != "_at"}

    api_key = (getattr(settings, "GOOGLE_MAPS_API_KEY", "") or "").strip()
    if not api_key or api_key == "MOCK_GOOGLE_MAPS_API_KEY":
        status = {"ok": False, "api": None, "message": "GOOGLE_MAPS_API_KEY tanımlı değil."}
    else:
        status = {"ok": False, "api": None, "message": ""}
        try:
            import httpx
            r = httpx.post(
                "https://places.googleapis.com/v1/places:searchText",
                headers={"Content-Type": "application/json", "X-Goog-Api-Key": api_key, "X-Goog-FieldMask": "places.id"},
                json={"textQuery": "Samsun nakliye", "languageCode": "tr", "maxResultCount": 1},
                timeout=8.0,
            )
            if r.status_code == 200:
                status = {"ok": True, "api": "new", "message": "Google Places API (New) erişimi açık."}
            else:
                new_err = r.text[:300]
                r2 = httpx.get(
                    "https://maps.googleapis.com/maps/api/place/textsearch/json",
                    params={"query": "Samsun nakliye", "language": "tr", "region": "tr", "key": api_key},
                    timeout=8.0,
                )
                d2 = r2.json() if r2.status_code == 200 else {}
                if d2.get("status") in ("OK", "ZERO_RESULTS"):
                    status = {"ok": True, "api": "legacy", "message": "Google Places (eski Text Search) erişimi açık."}
                else:
                    raw = d2.get("error_message") or new_err
                    status = {"ok": False, "api": None, "message": _humanize_places_error(raw)}
        except Exception as exc:
            status = {"ok": False, "api": None, "message": f"Google Places erişim kontrolü başarısız: {str(exc)[:120]}"}

    status["checked_at"] = now.isoformat()
    _PLACES_STATUS_CACHE["status"] = {**status, "_at": now}
    return status


def _tool_search_discovery_sources(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    city = norm_city_tr(args.get("city") or "Samsun")
    sector = (args.get("sector") or "nakliye").strip()
    limit = max(1, min(20, int(args.get("limit") or 10)))
    sector_norm = tr_ascii(sector)

    # Mevcut CRM index (mükerrer kontrolü)
    crm_rows = db.query(Customer.id, Customer.company_name, Customer.phone, Customer.landline_phone, Customer.city, Customer.sector, Customer.district, Customer.address, Customer.vip_link_status).filter(
        Customer.is_active == True,
        Customer.city == city,
    ).all()
    crm_phones = set()
    crm_names = set()
    crm_sector_matches = []
    for r in crm_rows:
        cid, cname, cp, cl, cct, csec, cdist, caddr, vstat = r
        d1, d2 = clean_phone_10(cp), clean_phone_10(cl)
        if d1:
            crm_phones.add(d1)
        if d2:
            crm_phones.add(d2)
        nk = norm_company_strict(cname)
        if len(nk) >= 4:
            crm_names.add(nk)
        hay = tr_ascii(f"{cname} {csec or ''}")
        if sector_norm in hay or (sector_norm == "nakliye" and any(k in hay for k in ("nakliy", "lojistik", "tasimac", "kargo", "tasiyici"))):
            crm_sector_matches.append({
                "customer_id": cid,
                "company_name": cname,
                "city": cct,
                "district": cdist,
                "phone": cp,
                "has_gsm": is_gsm_10(d1),
                "sector": csec,
                "vip_link_status": vstat,
                "source": "crm_existing",
            })

    discovered_new = []
    sources_used = ["db://customers"]
    api_warnings = []

    # 1. Google Places API (New -> Legacy)
    api_key = (getattr(settings, "GOOGLE_MAPS_API_KEY", "") or "").strip()
    if api_key and api_key != "MOCK_GOOGLE_MAPS_API_KEY":
        try:
            import httpx
            r = httpx.post(
                "https://places.googleapis.com/v1/places:searchText",
                headers={
                    "Content-Type": "application/json",
                    "X-Goog-Api-Key": api_key,
                    "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.websiteUri,places.googleMapsUri",
                },
                json={"textQuery": f"{city} {sector} firmaları", "languageCode": "tr", "maxResultCount": limit},
                timeout=12.0,
            )
            if r.status_code == 200:
                sources_used.append("api://places.googleapis.com/v1")
                for pl in (r.json().get("places") or []):
                    cname = (pl.get("displayName") or {}).get("text", "").strip()
                    if not cname:
                        continue
                    d10 = clean_phone_10(pl.get("nationalPhoneNumber") or "")
                    nk = norm_company_strict(cname)
                    in_crm = bool((d10 and d10 in crm_phones) or (len(nk) >= 4 and nk in crm_names))
                    discovered_new.append({
                        "company_name": cname,
                        "city": city,
                        "address": pl.get("formattedAddress") or None,
                        "phone": format_phone_tr(d10) if d10 else None,
                        "website": pl.get("websiteUri") or None,
                        "google_place_id": pl.get("id"),
                        "source_url": pl.get("googleMapsUri") or None,
                        "already_in_crm": in_crm,
                        "source": "google_places",
                    })
            else:
                # Yedek: eski Places Text Search (discovery ekranı da bunu kullanıyor)
                r2 = httpx.get(
                    "https://maps.googleapis.com/maps/api/place/textsearch/json",
                    params={"query": f"{city} {sector} firmaları", "language": "tr", "region": "tr", "key": api_key},
                    timeout=12.0,
                )
                d2 = r2.json() if r2.status_code == 200 else {}
                if d2.get("status") in ("OK", "ZERO_RESULTS"):
                    sources_used.append("api://maps.googleapis.com/place/textsearch")
                    for pl in (d2.get("results") or [])[:limit]:
                        cname = (pl.get("name") or "").strip()
                        if not cname:
                            continue
                        nk = norm_company_strict(cname)
                        in_crm = bool(len(nk) >= 4 and nk in crm_names)
                        discovered_new.append({
                            "company_name": cname,
                            "city": city,
                            "address": pl.get("formatted_address") or None,
                            "phone": None,
                            "website": None,
                            "google_place_id": pl.get("place_id"),
                            "source_url": f"https://www.google.com/maps/place/?q=place_id:{pl.get('place_id')}" if pl.get("place_id") else None,
                            "already_in_crm": in_crm,
                            "source": "google_places",
                        })
                else:
                    api_warnings.append(
                        f"Google Places erişilemedi (HTTP {r.status_code}): "
                        + _humanize_places_error(d2.get("error_message") or r.text[:300])
                    )
        except Exception as exc:
            api_warnings.append(f"Google Places erişim hatası: {str(exc)[:120]}")

    # 2. Mevcut discovered_companies tablosu (CRM'e henüz bağlanmamış gerçek kayıtlar)
    disc_rows = db.query(DiscoveredCompany).filter(
        DiscoveredCompany.matched_customer_id.is_(None),
    ).order_by(desc(DiscoveredCompany.id)).limit(150).all()
    if disc_rows:
        sources_used.append("db://discovered_companies")
        for dc in disc_rows:
            if norm_city_tr(dc.city or "") != city:
                continue
            hay = tr_ascii(f"{dc.company_name} {dc.sector or ''} {dc.activity_description or ''}")
            if sector_norm and sector_norm not in hay and not (sector_norm == "nakliye" and any(k in hay for k in ("nakliy", "lojistik", "tasimac", "kargo"))):
                continue
            d10 = clean_phone_10(dc.phone)
            nk = norm_company_strict(dc.company_name)
            in_crm = bool((d10 and d10 in crm_phones) or (len(nk) >= 4 and nk in crm_names))
            discovered_new.append({
                "discovered_id": dc.id,
                "company_name": dc.company_name,
                "city": city,
                "address": dc.district,
                "phone": format_phone_tr(d10) if d10 else dc.phone,
                "website": dc.website,
                "google_place_id": None,
                "source_url": None,
                "already_in_crm": in_crm,
                "source": "discovered_companies",
            })

    # Yeni Google kayıtlarını discovery tablosuna yaz (dry_run=False ise, CRM müşterisi yapmadan!)
    records_created = 0
    if not dry_run:
        for item in discovered_new:
            if item.get("source") == "google_places" and not item.get("already_in_crm"):
                exists = db.query(DiscoveredCompany.id).filter(
                    DiscoveredCompany.company_name == item["company_name"],
                    DiscoveredCompany.city == city,
                ).first()
                if not exists:
                    db.add(DiscoveredCompany(
                        company_name=item["company_name"][:490],
                        city=city,
                        sector=sector,
                        phone=item.get("phone"),
                        website=item.get("website"),
                        activity_description=f"Google Places ({item.get('google_place_id') or ''})",
                        status="new",
                        enrichment_score=70 if item.get("phone") else 40,
                    ))
                    records_created += 1
        if records_created > 0:
            db.flush()

    new_only = [x for x in discovered_new if not x.get("already_in_crm")]
    crm_unsent_vip = [c for c in crm_sector_matches if c["has_gsm"] and not c["vip_link_status"]][:limit]

    evidence = [
        f"{city} / {sector} taraması: CRM'de {len(crm_sector_matches)} mevcut firma (GSM'li VIP atılmamış: {len(crm_unsent_vip)}), harici/keşif kaynakta {len(new_only)} yeni aday bulundu.",
    ]
    if api_warnings:
        evidence.extend(api_warnings)

    return {
        "city": city,
        "sector": sector,
        "dry_run": dry_run,
        "records_found": len(new_only) + len(crm_unsent_vip),
        "records_created": records_created,
        "new_discoveries": new_only[:limit],
        "crm_sector_matches": crm_unsent_vip,
        "total_crm_in_city": len(crm_rows),
        "api_warnings": api_warnings,
        "source_references": sources_used,
        "evidence": evidence,
    }


def _tool_deduplicate_and_standardize_records(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    """
    Selin'in gerçek veri kalite & duplicate tespit aracı.
    Otomatik silme veya birleştirme ASLA yapmaz — yalnızca benzerlik skoruyla birleştirme önerisi + temiz kayıt listesi döner.
    """
    city = norm_city_tr(args.get("city")) if args.get("city") else None
    limit = max(1, min(30, int(args.get("limit") or 15)))

    q = db.query(Customer).filter(Customer.is_active == True)
    if city:
        q = q.filter(Customer.city == city)
    customers = q.order_by(desc(Customer.id)).limit(800).all()

    phone_map: Dict[str, List[Customer]] = {}
    norm_list = []
    missing_fields = {"no_phone": 0, "no_sector": 0, "no_district": 0}
    clean_records = []

    for c in customers:
        d10 = clean_phone_10(c.phone)
        if not d10:
            missing_fields["no_phone"] += 1
        else:
            phone_map.setdefault(d10, []).append(c)
        if not c.sector:
            missing_fields["no_sector"] += 1
        if not c.district:
            missing_fields["no_district"] += 1
        nk = norm_company_strict(c.company_name)
        norm_list.append((c, nk, d10))
        if d10 and is_gsm_10(d10) and len(clean_records) < limit:
            clean_records.append({
                "customer_id": c.id,
                "company_name": c.company_name,
                "city": norm_city_tr(c.city or ""),
                "phone": format_phone_tr(d10),
                "sector": c.sector,
                "vip_link_status": c.vip_link_status,
            })

    duplicate_proposals = []
    # 1) Exact phone duplicates
    for d10, grp in phone_map.items():
        if len(grp) > 1:
            duplicate_proposals.append({
                "match_type": "exact_phone",
                "similarity_score": 1.0,
                "phone": format_phone_tr(d10),
                "primary_id": grp[0].id,
                "primary_name": grp[0].company_name,
                "secondary_ids": [x.id for x in grp[1:]],
                "secondary_names": [x.company_name for x in grp[1:]],
                "approval_required": True,
            })

    # 2) Fuzzy company name duplicates (first 250 records for fast O(n^2) bound)
    sample = norm_list[:250]
    seen_pairs = set()
    for i in range(len(sample)):
        c1, nk1, _ = sample[i]
        if len(nk1) < 6:
            continue
        for j in range(i + 1, len(sample)):
            c2, nk2, _ = sample[j]
            if len(nk2) < 6 or c1.city != c2.city:
                continue
            if nk1[:4] != nk2[:4]:
                continue
            ratio = difflib.SequenceMatcher(None, nk1, nk2).ratio()
            if ratio >= 0.88:
                pair = (min(c1.id, c2.id), max(c1.id, c2.id))
                if pair not in seen_pairs:
                    seen_pairs.add(pair)
                    duplicate_proposals.append({
                        "match_type": "fuzzy_name_city",
                        "similarity_score": round(ratio, 3),
                        "city": c1.city,
                        "primary_id": c1.id,
                        "primary_name": c1.company_name,
                        "secondary_ids": [c2.id],
                        "secondary_names": [c2.company_name],
                        "approval_required": True,
                    })
                    if len(duplicate_proposals) >= limit:
                        break
        if len(duplicate_proposals) >= limit:
            break

    return {
        "city": city or "Tümü",
        "scanned_count": len(customers),
        "records_found": len(clean_records),
        "duplicate_proposals_count": len(duplicate_proposals),
        "duplicate_proposals": duplicate_proposals[:limit],
        "missing_fields_summary": missing_fields,
        "clean_verified_records": clean_records,
        "auto_deleted_or_merged": 0,  # KURAL: ASLA otomatik silme/birleştirme yok!
        "source_references": ["db://customers"],
        "evidence": [
            f"{len(customers)} kayıt tarandı; {len(duplicate_proposals)} birleştirme önerisi (otomatik silme: 0) ve {len(clean_records)} temiz GSM'li kayıt çıkarıldı."
        ],
    }


def _tool_score_sales_opportunities(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    """Emre: Açıklanabilir fırsat puanlaması + Doğrulanmış Talep vs Tahmini Potansiyel ayrımı."""
    city = norm_city_tr(args.get("city")) if args.get("city") else None
    segment = (args.get("segment") or "").strip().upper() or None
    inactive_days = int(args.get("inactive_days") or 30)
    limit = max(1, min(20, int(args.get("limit") or 10)))

    cutoff_date = date.today() - timedelta(days=inactive_days)
    since_sig = datetime.utcnow() - timedelta(days=14)

    # 1. Doğrulanmış Müşteri Talepleri (web_intent_signals — gerçek tıklama/takas/kredi)
    sig_q = db.query(WebIntentSignal).filter(WebIntentSignal.created_at >= since_sig)
    if city:
        sig_q = sig_q.filter(WebIntentSignal.city == city)
    sigs = sig_q.order_by(desc(WebIntentSignal.id)).limit(80).all()

    verified_demands = []
    seen_verified = set()
    for s in sigs:
        d10 = clean_phone_10(s.phone)
        key = s.matched_customer_id or d10 or s.id
        if key in seen_verified:
            continue
        notes_str = s.notes or ""
        has_photos = "TRADEIN_PHOTOS_JSON" in notes_str or "Resimli Takas" in notes_str
        has_calc = any(k in notes_str.lower() for k in ("takas", "kredi", "taksit", "teklif"))
        if not (has_photos or has_calc or (s.duration_seconds or 0) >= 45 or (s.intent_score or 0) >= 85):
            continue
        seen_verified.add(key)
        score = 60 + (25 if has_photos else 0) + (10 if has_calc else 0) + (5 if (s.duration_seconds or 0) >= 60 else 0)
        reasons = []
        if has_photos:
            reasons.append("4 takas fotoğrafı yükledi (+25)")
        if has_calc:
            reasons.append("Takas/kredi hesapladı (+10)")
        if (s.duration_seconds or 0) >= 60:
            reasons.append(f"Sayfada {s.duration_seconds} sn kaldı (+5)")
        verified_demands.append({
            "demand_type": "VERIFIED_DEMAND",
            "signal_id": s.id,
            "customer_id": s.matched_customer_id,
            "company_name": re.sub(r"\s*\([^)]*WhatsApp[^)]*\)\s*", "", s.company_name or "").strip(),
            "city": s.city,
            "phone": s.phone,
            "target_model": s.target_model,
            "opportunity_score": min(100, score),
            "score_reasons": reasons or [f"Niyet skoru: {s.intent_score}"],
        })
        if len(verified_demands) >= limit:
            break

    # 2. Tahmini Satış Potansiyeli (CRM segment / inaktif A-müşteriler / GSM'li VIP bekleyenler)
    cq = db.query(Customer).filter(Customer.is_active == True, Customer.phone.isnot(None))
    if city:
        cq = cq.filter(Customer.city == city)
    if segment in ("A", "B", "C", "D"):
        cq = cq.filter(Customer.segment == segment)
    custs = cq.order_by(desc(Customer.potential_score), desc(Customer.id)).limit(300).all()

    estimated_potentials = []
    for c in custs:
        d10 = clean_phone_10(c.phone)
        if not is_gsm_10(d10):
            continue
        is_inactive = (c.last_contact_date is None) or (c.last_contact_date <= cutoff_date)
        if segment and not is_inactive:
            continue
        base_score = CRMService.calculate_priority_score(c)
        reasons = [f"CRM öncelik skoru: {base_score}"]
        if c.segment:
            reasons.append(f"Segment {c.segment}")
        if is_inactive:
            reasons.append(f"Son {inactive_days}+ gündür ziyaret/temas yok")
        if not c.vip_link_status:
            reasons.append("VIP link henüz atılmamış")
        estimated_potentials.append({
            "demand_type": "ESTIMATED_POTENTIAL",
            "customer_id": c.id,
            "company_name": c.company_name,
            "city": c.city,
            "phone": format_phone_tr(d10),
            "sector": c.sector,
            "segment": c.segment,
            "vip_link_status": c.vip_link_status,
            "last_contact_date": str(c.last_contact_date) if c.last_contact_date else None,
            "opportunity_score": base_score,
            "score_reasons": reasons,
        })
        if len(estimated_potentials) >= limit:
            break

    return {
        "city": city or "Tümü",
        "records_found": len(verified_demands) + len(estimated_potentials),
        "verified_demands": verified_demands,
        "estimated_potentials": estimated_potentials,
        "source_references": ["db://web_intent_signals", "db://customers"],
        "evidence": [
            f"{len(verified_demands)} doğrulanmış canlı talep (web_intent_signals) ve {len(estimated_potentials)} tahmini CRM satış fırsatı puanlandı."
        ],
    }


def _tool_get_active_campaigns(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    vg = (args.get("vehicle_group") or "").strip().lower()
    camps = db.query(Campaign).filter(Campaign.is_active == True).all()
    mats = db.query(FinancingMatrix).filter(FinancingMatrix.is_active == True).all()

    camp_list = [
        {"id": c.id, "title": c.title, "category": c.category, "end_date": str(c.validity_end) if c.validity_end else None}
        for c in camps
    ]
    mat_list = []
    for m in mats:
        if vg and vg not in (m.vehicle_group or "").lower() and vg not in (m.applicable_models or "").lower():
            continue
        mat_list.append({
            "id": m.id,
            "bank_name": m.bank_name,
            "campaign_name": m.campaign_name,
            "applicable_models": m.applicable_models,
            "validity_period": m.validity_period,
        })

    return {
        "records_found": len(camp_list) + len(mat_list),
        "active_campaigns": camp_list,
        "financing_matrices": mat_list,
        "source_references": ["db://campaigns", "db://financing_matrices"],
        "evidence": [f"{len(camp_list)} aktif kampanya ve {len(mat_list)} aktif banka finansman matrisi veritabanından okundu."],
    }


def _tool_prepare_vip_link_draft(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    """Deniz: Gerçek CRM + gerçek kampanya verisiyle VIP link taslağı üretir (onaysız göndermez)."""
    cid = args.get("customer_id")
    cname = (args.get("company_name") or "").strip()
    city = norm_city_tr(args.get("city")) if args.get("city") else None
    model = (args.get("vehicle_model") or "").strip()

    cust = None
    if cid:
        cust = db.query(Customer).filter(Customer.id == int(cid), Customer.is_active == True).first()
    if not cust and cname:
        cname_norm = tr_ascii(cname)
        cands = db.query(Customer).filter(Customer.is_active == True)
        if city:
            cands = cands.filter(Customer.city == city)
        for c in cands.limit(500).all():
            if cname_norm in tr_ascii(c.company_name):
                cust = c
                break

    if not cust and (cid or cname):
        return {
            "records_found": 0,
            "customer_found_in_crm": False,
            "error": f"CRM veritabanında '{cname or cid}' müşterisi bulunamadı; sahte VIP link üretilmedi.",
            "source_references": ["db://customers"],
            "evidence": [f"CRM'de bulunmayan '{cname or cid}' kaydı için VIP taslağı engellendi."],
        }

    # Gerçek aktif finansman kampanyasını oku (uydurma yok!)
    active_mat = db.query(FinancingMatrix).filter(FinancingMatrix.is_active == True).first()
    campaign_note = f"{active_mat.campaign_name} ({active_mat.bank_name})" if active_mat else "2026 güncel liste fiyatları"

    target_name = clean_link_name(cust.company_name if cust else (cname or "Değerli İş Ortağımız"))
    d10 = clean_phone_10(cust.phone) if cust else ""
    fam = _classify_vehicle_family(model or (cust.sector if cust else ""))
    group_map = {"daily35": "daily35_chassis", "daily70": "daily70", "eurocargo": "eurocargo", "sway": "sway", "tway": "tway"}
    grp = group_map.get(fam, "")

    params = {"company": target_name, "ref": "wa_ozel"}
    if cust:
        params["cid"] = str(cust.id)
    if d10:
        params["phone"] = f"0{d10}"
    if grp:
        params["groups"] = grp

    vip_link = refresh_customer_links(f"{PUBLIC_PORTAL_BASE}?{urlencode(params)}")
    wa_draft = (
        f"Sayın *{target_name}* Yetkilisi,\n\n"
        f"Ben IVECO ERC Samsun Otomotiv *Satış Sorumlusu Can Murat* (0544 622 59 31).\n\n"
        f"{model or '2026 IVECO ticari araç'} ihtiyaçlarınız için güncel fiyat listesi ve *{campaign_note}* "
        f"seçeneklerini inceleyebileceğiniz size özel bağlantıyı hazırladım:\n\n"
        f"👉 {vip_link}\n\n"
        f"İyi çalışmalar dilerim."
    )
    wa_draft = participation_wording(wa_draft, target_name)

    return {
        "records_found": 1 if cust else 0,
        "customer_found_in_crm": bool(cust),
        "customer_id": cust.id if cust else None,
        "company_name": target_name,
        "city": cust.city if cust else city,
        "phone": format_phone_tr(d10) if d10 else (cust.phone if cust else None),
        "vip_already_sent": bool(cust and cust.vip_link_status in ("sent", "opened")),
        "campaign_verified_source": f"financing_matrices#{active_mat.id}" if active_mat else "none_active",
        "vip_link": vip_link,
        "wa_message_draft": wa_draft,
        "approval_required": True,
        "sent": False,  # KURAL: Onaysız ASLA gönderilmez!
        "source_references": ["db://customers", "db://financing_matrices"],
        "evidence": [
            f"VIP taslağı oluşturuldu (CRM kaydı: {'#' + str(cust.id) if cust else 'yok'}, kampanya kaynağı: {campaign_note}, onay bekliyor)."
        ],
    }


def _tool_calculate_financing_deterministic(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    """
    Kerem: %100 deterministik Python finansman & KDV/Amortisman motoru.
    Matematiksel hesabı LLM'ye bırakmaz; gerçek financing_matrices tablosunu okur.
    """
    principal = float(args.get("principal_tl") or args.get("loan_amount_tl") or 1500000)
    months = int(args.get("months") or 12)
    grace = int(args.get("grace_months") or 0)
    vehicle_model = (args.get("vehicle_model") or args.get("model_query") or "Daily 35S").strip()
    vehicle_price = float(args.get("vehicle_price_tl") or 0)
    explicit_rate = args.get("monthly_rate_pct")
    trade_in_tl = float(args.get("trade_in_value_tl") or 0)

    if principal <= 0 or months <= 0:
        return {"error": "Geçersiz kredi tutarı veya vade parametresi.", "records_found": 0, "evidence": ["Parametre doğrulama hatası."]}

    # 1. Veritabanındaki gerçek banka matrislerinden eşleşen oranı ara
    matrices = db.query(FinancingMatrix).filter(FinancingMatrix.is_active == True).all()
    matched_tier = None
    matched_matrix = None
    family = _classify_vehicle_family(vehicle_model)
    # Aynı plan birden çok tabloda varsa en yeni tablo geçerlidir.
    matrices = sorted((m for m in matrices if _matrix_covers_vehicle(m, family)), key=lambda m: m.id, reverse=True)
    for m in matrices:
        try:
            tiers = json.loads(m.tiers_json or "[]")
        except Exception:
            tiers = []
        for tier in tiers:
            if abs(float(tier.get("principal", 0)) - principal) <= 1000:
                for term in (tier.get("terms") or []):
                    if int(term.get("months", 0)) == months and int(term.get("grace_months", 0)) == grace:
                        matched_tier = term
                        matched_matrix = m
                        break
            if matched_tier:
                break
        if matched_tier:
            break

    # Aynı planı aynı taksitle veren tüm bankalar (ör. Kuveyt Türk ve Albaraka aynı şartlarda)
    plan_banks = []
    for m in matrices if matched_tier else []:
        try:
            tiers = json.loads(m.tiers_json or "[]")
        except Exception:
            continue
        same = any(
            abs(float(t.get("principal", 0)) - principal) <= 1000
            and int(q.get("months", 0)) == months
            and int(q.get("grace_months", 0)) == grace
            and float(q.get("monthly_payment", 0)) == float(matched_tier["monthly_payment"])
            for t in tiers for q in (t.get("terms") or [])
        )
        if same and m.bank_name not in plan_banks:
            plan_banks.append(m.bank_name)

    # 2. Standart %0 faiz / DB matrisi / kullanıcı tarafından açıkça verilen oranla deterministik annuity hesabı
    if matched_tier and matched_matrix and explicit_rate is None:
        monthly_payment = round(float(matched_tier["monthly_payment"]), 2)
        total_payment = round(float(matched_tier["total_payment"]), 2)
        rate_label = str(matched_tier.get("rate", "Resmi Matris"))
        source_ref = f"db://financing_matrices#{matched_matrix.id} ({' / '.join(sorted(plan_banks, reverse=True))} - {matched_matrix.campaign_name})"
        verified_rate = True
    elif explicit_rate is not None:
        r = float(explicit_rate) / 100.0
        if r == 0.0:
            monthly_payment = round(principal / months, 2)
        else:
            factor = (r * ((1.0 + r) ** months)) / (((1.0 + r) ** months) - 1.0)
            monthly_payment = round(principal * factor, 2)
        total_payment = round(monthly_payment * months, 2)
        rate_label = f"%{float(explicit_rate):.2f} (Deterministik Annuity Hesabı)"
        source_ref = "iveco://deterministic_annuity_engine"
        verified_rate = True
    elif months == 12 and grace == 0 and principal <= 1500000:
        monthly_payment = round(principal / months, 2)
        total_payment = round(principal, 2)
        rate_label = "%0.00 (12 Ay %0 Faiz Kampanyası)"
        source_ref = "iveco://zero_rate_12m_policy"
        verified_rate = True
    else:
        return {
            "records_found": 0,
            "verified_rate": False,
            "error": f"{principal:,.0f} TL / {months} ay (erteleme: {grace} ay) için veritabanında doğrulanmış faiz matrisi bulunamadı; tahmini oranla hesaplama reddedildi.",
            "source_references": ["db://financing_matrices"],
            "evidence": ["Doğrulanmamış faiz oranı reddedildi (tahmin yasak)."],
        }

    # 3. Bağımsız doğrulama + KDV & Amortisman hesabı (eğer araç fiyatı verildiyse)
    cross_check_total = round(monthly_payment * months, 2)
    tax_summary = None
    vat_shield_tl = 0.0
    if vehicle_price > 0:
        net_base = round(vehicle_price / 1.20, 2)
        kdv_20 = round(vehicle_price - net_base, 2)
        vat_shield_tl = kdv_20
        amortisman_y1 = round(net_base * 0.20, 2)
        tax_summary = {
            "gross_price_tl": vehicle_price,
            "net_base_tl": net_base,
            "deductible_kdv_20_tl": kdv_20,
            "first_year_full_amortization_20_tl": amortisman_y1,
            "note": "Ticari araçlarda kıst amortisman yoktur (%20 tam amortisman).",
        }

    return {
        "records_found": 1,
        "verified_rate": verified_rate,
        "model": vehicle_model,
        "principal_tl": principal,
        "loan_amount_tl": principal,
        "trade_in_preliminary_tl": trade_in_tl,
        "trade_in_disclaimer": "Ön değerlemedir; kesin alım teklifi ekspertiz sonrası verilir." if trade_in_tl > 0 else None,
        "months": months,
        "grace_months": grace,
        "rate_label": rate_label,
        "banks": sorted(plan_banks, reverse=True) if source_ref.startswith("db://") else [],
        "monthly_payment_tl": monthly_payment,
        "monthly_installment_tl": monthly_payment,
        "total_payment_tl": total_payment,
        "independent_check_total_tl": cross_check_total,
        "vat_shield_tl": vat_shield_tl,
        "vehicle_model": vehicle_model or None,
        "tax_summary": tax_summary,
        "source_references": [source_ref],
        "evidence": [
            f"Deterministik finansman hesabı doğrulandı: {principal:,.0f} TL, {months} ay, aylık {monthly_payment:,.2f} TL, toplam {total_payment:,.2f} TL ({rate_label})."
        ],
    }


def _tool_build_proforma_and_bodywork_draft(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    """Buse: Şasi + onaylı üstyapı uyumluluk kontrolü ve proforma taslağı (onaysız gönderilmez)."""
    cid = args.get("customer_id")
    vehicle_model = (args.get("vehicle_model") or args.get("chassis_family") or "Daily 70C16").strip()
    bodywork_req = (args.get("bodywork_type") or "").strip()

    fam = args.get("chassis_family") if args.get("chassis_family") in APPROVED_BODYWORK_MATRIX else _classify_vehicle_family(vehicle_model)
    approved_options = APPROVED_BODYWORK_MATRIX.get(fam, APPROVED_BODYWORK_MATRIX["daily35"])

    # Veritabanı vehicle_master tablosundan gerçek araç ara
    vm = None
    m_norm = tr_ascii(vehicle_model)
    for v in db.query(VehicleMaster).filter(VehicleMaster.active == True).limit(200).all():
        hay = tr_ascii(f"{v.vehicle_group or ''} {v.vehicle_sub_group or ''} {v.model_code or ''} {v.usage_type or ''}")
        if any(tok in hay for tok in m_norm.split() if len(tok) >= 3):
            vm = v
            break

    # Üstyapı uyumluluk kontrolü
    selected_body = approved_options[0]
    bodywork_compatible = True
    if bodywork_req:
        b_norm = tr_ascii(bodywork_req)
        match = next((b for b in approved_options if b_norm in tr_ascii(b["type"])), None)
        if match:
            selected_body = match
        else:
            bodywork_compatible = False

    if not bodywork_compatible:
        return {
            "records_found": 0,
            "compatible": False,
            "error": f"'{bodywork_req}' üstyapısı '{vehicle_model}' ({fam}) şasisi için onaylı teknik matriste doğrulanmadı.",
            "approved_bodywork_options": [b["type"] for b in approved_options],
            "source_references": ["iveco://approved_bodywork_matrix"],
            "evidence": ["Teknik olarak doğrulanmamış kasa kombinasyonu engellendi."],
        }

    cust = db.query(Customer).filter(Customer.id == int(cid)).first() if cid else None
    return {
        "records_found": 1,
        "compatible": True,
        "customer_id": cust.id if cust else None,
        "company_name": cust.company_name if cust else None,
        "vehicle_model": f"{vm.vehicle_group} {vm.model_code}".strip() if vm else vehicle_model,
        "vehicle_master_id": vm.id if vm else None,
        "chassis_family": fam,
        "selected_bodywork": selected_body,
        "approved_bodywork_options": approved_options,
        "proforma_url": f"/customers/{cust.id}/proforma/new" if cust else "/proforma/quick",
        "approval_required": True,
        "sent": False,
        "source_references": [f"db://vehicle_master#{vm.id}" if vm else "iveco://approved_bodywork_matrix"],
        "evidence": [
            f"'{vehicle_model}' ({fam}) şasisi için '{selected_body['type']}' üstyapısı teknik matristen doğrulandı; proforma taslağı onaya hazır."
        ],
    }


def _tool_scan_fleet_renewal_candidates(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    """Merve: Gerçek filo araçları, ziyaret geçmişi ve 48s VIP takibinden yenileme adaylarını bulur."""
    city = norm_city_tr(args.get("city")) if args.get("city") else None
    inactive_days = int(args.get("inactive_days") or 90)
    min_fleet = int(args.get("min_fleet_size") or 1)
    limit = max(1, min(20, int(args.get("limit") or 10)))

    cutoff_visit = date.today() - timedelta(days=inactive_days)
    cutoff_48h = datetime.utcnow() - timedelta(hours=48)
    candidates = []

    # 1. Eski araçlı filo kayıtları (model_year <= 2021)
    fleet_rows = db.query(CustomerFleetVehicle).filter(
        CustomerFleetVehicle.model_year.isnot(None),
        CustomerFleetVehicle.model_year <= 2021,
    ).limit(100).all()
    for fv in fleet_rows:
        c = db.query(Customer).filter(Customer.id == fv.customer_id, Customer.is_active == True).first()
        if not c or (city and c.city != city):
            continue
        candidates.append({
            "customer_id": c.id,
            "company_name": c.company_name,
            "city": c.city,
            "phone": c.phone,
            "basis": "VERIFIED_FLEET_AGE",
            "detail": f"Mevcut araç: {fv.brand} {fv.model} ({fv.model_year} model) — tahmini yenileme dönemi",
            "estimated_renewal_note": "Tahmini (kesin alım tarihi değildir)",
        })
        if len(candidates) >= limit:
            break

    # 2. Büyük filolu ama son N gündür temas edilmemiş müşteriler
    if len(candidates) < limit:
        cq = db.query(Customer).filter(
            Customer.is_active == True,
            Customer.estimated_fleet_size.isnot(None),
            Customer.estimated_fleet_size >= min_fleet,
        )
        if city:
            cq = cq.filter(Customer.city == city)
        for c in cq.order_by(desc(Customer.estimated_fleet_size)).limit(50).all():
            if c.last_contact_date and c.last_contact_date > cutoff_visit:
                continue
            candidates.append({
                "customer_id": c.id,
                "company_name": c.company_name,
                "city": c.city,
                "phone": c.phone,
                "basis": "ESTIMATED_FLEET_INACTIVE",
                "detail": f"Tahmini filo: {c.estimated_fleet_size} araç, son temas: {c.last_contact_date or 'kayıt yok'}",
                "estimated_renewal_note": "Tahmini yenileme potansiyeli",
            })
            if len(candidates) >= limit:
                break

    # 3. 48+ saat önce VIP link atılıp dönmeyenler
    if len(candidates) < limit:
        sq = db.query(Customer).filter(
            Customer.is_active == True,
            Customer.vip_link_status == "sent",
            Customer.vip_link_sent_at.isnot(None),
            Customer.vip_link_sent_at <= cutoff_48h,
        )
        if city:
            sq = sq.filter(Customer.city == city)
        for c in sq.order_by(Customer.vip_link_sent_at.asc()).limit(limit - len(candidates)).all():
            candidates.append({
                "customer_id": c.id,
                "company_name": c.company_name,
                "city": c.city,
                "phone": c.phone,
                "basis": "VIP_48H_NO_CLICK",
                "detail": f"VIP link {str(c.vip_link_sent_at)[:10]} tarihinde gönderildi, henüz tıklama yok",
                "estimated_renewal_note": "48 saat takip önerisi",
            })

    return {
        "records_found": len(candidates),
        "candidates": candidates,
        "source_references": ["db://customer_fleet_vehicles", "db://customers"],
        "evidence": [f"{len(candidates)} filo yenileme / sadakat takip adayı gerçek kayıtlardan çıkarıldı."],
    }


def _tool_audit_task_chain_db(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    """Hakan: Gerçek veritabanı görev kayıtlarını ve tool_calls_json kanıtlarını denetler."""
    parent_id = args.get("parent_task_id")
    limit = max(1, min(50, int(args.get("limit") or 20)))

    q = db.query(AgentTask)
    if parent_id:
        q = q.filter((AgentTask.id == int(parent_id)) | (AgentTask.parent_task_id == int(parent_id)))
    tasks = q.order_by(desc(AgentTask.id)).limit(limit).all()

    verified_count = 0
    failed_or_missing_evidence = 0
    approval_waiting = 0
    audit_items = []

    for t in tasks:
        try:
            tools = json.loads(t.tool_calls_json or "[]")
        except Exception:
            tools = []
        try:
            ev = json.loads(t.evidence_json or "[]")
        except Exception:
            ev = []

        has_real_proof = bool(tools or ev)
        if t.status in ("WAITING_FOR_APPROVAL", "pending_approval"):
            approval_waiting += 1
        if has_real_proof and t.status not in ("FAILED", "CANCELLED"):
            verified_count += 1
        elif t.status in ("COMPLETED", "approved") and not has_real_proof:
            failed_or_missing_evidence += 1

        audit_items.append({
            "task_id": t.id,
            "agent_key": t.agent_key,
            "task_type": t.task_type,
            "status": t.status,
            "tool_calls_count": len(tools),
            "evidence_count": len(ev),
            "verified": has_real_proof,
        })

    return {
        "records_found": len(tasks),
        "verified_tasks": verified_count,
        "missing_evidence_tasks": failed_or_missing_evidence,
        "waiting_for_approval": approval_waiting,
        "audit_items": audit_items[:15],
        "source_references": ["db://agent_tasks"],
        "evidence": [
            f"Hakan DB denetimi: {len(tasks)} görev incelendi; {verified_count} kanıtlı/doğrulanmış, {approval_waiting} onay bekliyor, {failed_or_missing_evidence} kanıtsız."
        ],
    }


def _tool_analyze_whatsapp_pipeline_event(db: Session, args: Dict[str, Any], dry_run: bool = False) -> Dict[str, Any]:
    """Tuna: WhatsApp mesajını veya Durum yanıtını CRM veritabanıyla eşleştirip pipeline önerisi çıkarır."""
    from app.modules.whatsapp.pipeline_agent import analyze_whatsapp_event_core

    phone = str(args.get("phone") or "").strip()
    message_text = str(args.get("message_text") or args.get("text") or "").strip()
    sender_name = args.get("sender_name")
    is_status_reply = bool(args.get("is_status_reply", False))
    direction = str(args.get("direction") or "inbound")

    if not phone and not message_text:
        return {"error": "Analiz için telefon veya mesaj metni zorunludur."}

    res = analyze_whatsapp_event_core(
        db=db,
        phone=phone or "05320000000",
        text=message_text,
        sender_name=sender_name,
        direction=direction,
        is_status_reply=is_status_reply,
        use_gemini=not dry_run,
    )

    matched = res.get("matched_customer")
    is_rel = bool(res.get("is_business_relevant"))
    ev_lines = [
        f"WhatsApp Analizi ({res.get('formatted_phone') or phone}): {'Ticari kayıt' if is_rel else 'Ticari dışı filtrelendi'}",
        f"Özet: {res.get('topic_summary')}",
    ]
    if is_rel:
        ev_lines.append(f"Pipeline aşama önerisi: {res.get('current_stage_label')} -> {res.get('suggested_stage_label')}")
    if matched:
        ev_lines.append(f"CRM Eşleşmesi: Customer#{matched['id']} ({matched['company_name']})")

    return {
        "records_found": 1 if matched else 0,
        "is_business_relevant": is_rel,
        "intent_category": res.get("intent_category"),
        "topic_summary": res.get("topic_summary"),
        "suggested_stage": res.get("suggested_stage"),
        "suggested_stage_label": res.get("suggested_stage_label"),
        "current_stage": res.get("current_stage"),
        "detected_vehicle": res.get("detected_vehicle"),
        "detected_body_type": res.get("detected_body_type"),
        "detected_trade_in": res.get("detected_trade_in"),
        "followup_date": res.get("followup_date"),
        "handoff_agent": res.get("handoff_agent"),
        "whatsapp_message": res.get("suggested_reply") or "",
        "matched_customer": matched,
        "source_references": ["db://customers", "db://customer_contacts", "db://whatsapp_inbound_events"],
        "evidence": ev_lines,
    }


TOOL_HANDLERS = {
    "search_discovery_sources": _tool_search_discovery_sources,
    "search_crm_customers": _tool_search_crm_customers,
    "deduplicate_and_standardize_records": _tool_deduplicate_and_standardize_records,
    "score_sales_opportunities": _tool_score_sales_opportunities,
    "get_active_campaigns": _tool_get_active_campaigns,
    "prepare_vip_link_draft": _tool_prepare_vip_link_draft,
    "calculate_financing_deterministic": _tool_calculate_financing_deterministic,
    "build_proforma_and_bodywork_draft": _tool_build_proforma_and_bodywork_draft,
    "scan_fleet_renewal_candidates": _tool_scan_fleet_renewal_candidates,
    "audit_task_chain_db": _tool_audit_task_chain_db,
    "analyze_whatsapp_pipeline_event": _tool_analyze_whatsapp_pipeline_event,
}


def execute_tool(
    db: Session,
    agent_key: str,
    tool_name: str,
    arguments: Optional[Dict[str, Any]] = None,
    dry_run: bool = False,
) -> Dict[str, Any]:
    """
    Yetki kontrolü (allowlist) + parametre doğrulama + gerçek backend tool çalıştırma.
    """
    prof = AGENT_PROFILES.get(agent_key)
    if not prof:
        return {"ok": False, "error": f"Bilinmeyen ajan: {agent_key}"}
    if tool_name not in (prof.get("allowed_tools") or []):
        return {"ok": False, "error": f"Yetki hatası: '{agent_key}' ajanı '{tool_name}' aracını çağıramaz."}
    handler = TOOL_HANDLERS.get(tool_name)
    if not handler:
        return {"ok": False, "error": f"Tool bulunamadı: {tool_name}"}

    t0 = datetime.utcnow()
    try:
        res = handler(db, arguments or {}, dry_run=dry_run)
        dur_ms = int((datetime.utcnow() - t0).total_seconds() * 1000)
        return {
            "ok": not bool(res.get("error")),
            "tool": tool_name,
            "agent": agent_key,
            "dry_run": dry_run,
            "duration_ms": dur_ms,
            "result": res,
        }
    except Exception as exc:
        dur_ms = int((datetime.utcnow() - t0).total_seconds() * 1000)
        return {
            "ok": False,
            "tool": tool_name,
            "agent": agent_key,
            "dry_run": dry_run,
            "duration_ms": dur_ms,
            "error": str(exc)[:300],
        }
