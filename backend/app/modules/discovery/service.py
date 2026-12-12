import math
import re
from datetime import datetime, timezone, timedelta
from typing import Optional, List
from urllib.parse import unquote, quote_plus
from bs4 import BeautifulSoup
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from fastapi import HTTPException
import httpx

from app.core.config import settings
from app.modules.discovery.models import (
    DiscoverySource, DiscoveredCompany,
    Tender, BodybuilderPartner, BodybuilderReferral, NewCompanyRegistration,
    WebIntentSignal
)
from app.modules.discovery.schemas import (
    SourceCreate, SourceUpdate, DiscoveredCompanyList,
    DiscoveredCompanyResponse, DiscoveryStats,
    OsbSearchRequest, OsbSearchResultItem,
    TenderCreate, TenderUpdate, TenderResponse,
    BodybuilderCreate, BodybuilderUpdate, BodybuilderResponse,
    ReferralCreate, ReferralUpdate, ReferralResponse,
    NewCompanyResponse,
    WebIntentSignalCreate, WebIntentSignalUpdate, WebIntentSignalResponse,
    IntentStatsResponse,
)
from app.modules.discovery.sources.demo_source import OrtaKaradenizDemoScraper
from app.modules.crm.models import Customer
from app.modules.crm.service import CRMService
from app.modules.crm.schemas import CustomerCreate
from fuzzywuzzy import fuzz


ALLOWED_PROVINCES = [
    "Samsun", "Ordu", "Sivas", "Giresun", "Çorum", "Amasya", "Sinop", "Tokat", "Kastamonu"
]


from app.modules.discovery.seed_data import seed_regional_discovery_data

FORBIDDEN_NAME_PATTERNS = [
    "mahallesi", "mah.", "köyü", "ilçesi", "belediyesi", "organize sanayi bölgesi müdürlüğü",
    "osb müdürlüğü", "kaymakamlığı", "valiliği", "muhtarlığı", "haberleri", "nüfusu", "posta kodu",
    "hava durumu", "haritası", "rehberi", "otel", "pansiyon", "eczane", "hastane"
]

FORBIDDEN_OSM_CLASSES = {"place", "boundary", "highway", "landuse", "natural", "administrative", "leisure"}
FORBIDDEN_OSM_TYPES = {
    "suburb", "neighbourhood", "administrative", "village", "residential", "city", 
    "county", "district", "state", "hamlet", "town", "quarter", "primary", "secondary", "motorway"
}


def _clean_company_title(raw_title: str) -> str:
    parts = re.split(r'\s*[-|–•:|]\s*', raw_title)
    junk = {
        'iletişim', 'iletisim', 'hakkımızda', 'hakkimizda', 'anasayfa', 'home', 
        'contact', 'about', 'facebook', 'instagram', 'linkedin', 'yandex', 'google', 
        'haritalar', 'placedigger', 'bulurum', 'turkeyturism', 'rehberi', 'listesi', 'firmaları'
    }
    meaningful = [p.strip() for p in parts if p.strip().lower() not in junk and len(p.strip()) >= 3]
    if meaningful:
        for m in meaningful:
            if any(k in m.lower() for k in ['group', 'grup', 'inşaat', 'insaat', 'sanayi', 'ticaret', 'ltd', 'a.ş', 'petrol', 'lojistik', 'proje', 'taşımacılık']):
                return m[:120]
        return meaningful[0][:120]
    return raw_title.strip()[:120]


def _search_live_firms(
    city: str,
    osb_name: Optional[str],
    preset: dict,
    custom_query: Optional[str],
    limit: int = 20
) -> List[dict]:
    """
    Canlı web arama motoru (DuckDuckGo Lite) ve OpenStreetMap üzerinden
    hedef 9 il ve OSB'ler için gerçek işletmeleri canlı olarak çeker.
    Coğrafi poligonları, mahalleleri ve kamu dairelerini filtreler.
    """
    results = []
    seen_names = set()
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Accept-Language": "tr-TR,tr;q=0.9"
    }

    search_queries = []
    clean_label = re.sub(r'[^\w\s]', '', preset.get('label', '')).strip()
    if custom_query:
        search_queries.append(f"{city} {custom_query}")
    if osb_name:
        search_queries.append(f"{city} {osb_name} {clean_label} firmaları")
        search_queries.append(f"{osb_name} {clean_label} sanayi ticaret")
    else:
        search_queries.append(f"{city} {clean_label} firmaları sanayi")

    for q_text in search_queries:
        if len(results) >= limit:
            break
        # 1. Deneme: html.duckduckgo.com (Daha yüksek limit & kararlı HTML)
        html_content = None
        try:
            resp = httpx.post("https://html.duckduckgo.com/html/", data={"q": q_text}, headers=headers, timeout=8.0)
            if resp.status_code == 200:
                html_content = resp.text
        except Exception:
            pass

        # 2. Deneme: lite.duckduckgo.com fallback
        if not html_content:
            try:
                resp = httpx.post("https://lite.duckduckgo.com/lite/", data={"q": q_text}, headers=headers, timeout=7.0)
                if resp.status_code == 200:
                    html_content = resp.text
            except Exception:
                pass

        if html_content:
            soup = BeautifulSoup(html_content, "html.parser")
            # Hem html hem lite sonuçlarını ayrıştır
            for link in soup.select("a.result__url, a.result-link, a.result__snippet"):
                pass  # anchor list
            for res_div in soup.find_all(["div", "tr"], class_=lambda c: c and any(k in str(c) for k in ["result", "results_links"])):
                title_elem = res_div.find(["a", "h2"], class_=lambda c: c and any(k in str(c) for k in ["title", "result__title", "result-link"]))
                snip_elem = res_div.find(["div", "td", "span"], class_=lambda c: c and any(k in str(c) for k in ["snippet", "result__snippet", "result-snippet"]))
                
                raw_title = title_elem.get_text(strip=True) if title_elem else ""
                snippet = snip_elem.get_text(strip=True) if snip_elem else ""
                
                if not raw_title:
                    continue

                current_lower = raw_title.lower()
                if any(x in current_lower for x in ["duckduckgo", "wikipedia", "ekşi sözlük", "youtube", "facebook", "instagram", "linkedin"]):
                    continue
                if any(bad in current_lower for bad in FORBIDDEN_NAME_PATTERNS):
                    continue

                clean_name = _clean_company_title(raw_title)
                clean_lower = clean_name.lower()

                if len(clean_name) >= 3 and clean_lower not in seen_names and not any(bad in clean_lower for bad in FORBIDDEN_NAME_PATTERNS):
                    seen_names.add(clean_lower)
                    phone_match = re.search(r'(?:0[\s.-]?[1-5]\d{2}[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2})', snippet + " " + raw_title)
                    phone = phone_match.group(0).strip() if phone_match else None

                    results.append({
                        "company_name": clean_name[:120],
                        "phone": phone,
                        "address": snippet[:150] or f"{osb_name or city}, {city}",
                        "city": city,
                        "district": None,
                        "sector": preset.get("label", "Ticari İşletme"),
                        "rating": 4.6,
                        "google_place_id": f"real_web_{abs(hash(clean_name)) % 10000000}",
                        "google_maps_url": f"https://www.google.com/maps/search/?api=1&query={quote_plus(f'{clean_name} {city}')}",
                        "latitude": None,
                        "longitude": None,
                    })
                if len(results) >= limit:
                    break

    # İkinci kaynak: OpenStreetMap Nominatim (sadece gerçek ticari dükkan/işletmeler, poligonlar engellenir)
    if len(results) < limit:
        try:
            osm_headers = {"User-Agent": "IvecoCrmLeadFinder/2.0 (contact: info@iveco.local)"}
            osm_params = {
                "q": f"{city} {osb_name or 'sanayi'}",
                "format": "json",
                "addressdetails": 1,
                "limit": min(limit - len(results), 12)
            }
            osm_resp = httpx.get("https://nominatim.openstreetmap.org/search", params=osm_params, headers=osm_headers, timeout=5.0)
            if osm_resp.status_code == 200:
                for item in osm_resp.json():
                    osm_class = item.get("class", "")
                    osm_type = item.get("type", "")

                    # Mahalle, ilçe, yol, sınır poligonlarını KESİNLİKLE ele
                    if osm_class in FORBIDDEN_OSM_CLASSES or osm_type in FORBIDDEN_OSM_TYPES:
                        continue

                    name = (item.get("name") or item.get("display_name", "").split(",")[0]).strip()
                    name_lower = name.lower()

                    if any(bad in name_lower for bad in FORBIDDEN_NAME_PATTERNS):
                        continue

                    if name and name_lower not in seen_names and len(name) >= 3 and name_lower != city.lower():
                        seen_names.add(name_lower)
                        addr_details = item.get("address", {})
                        district = addr_details.get("suburb") or addr_details.get("town") or addr_details.get("district")
                        results.append({
                            "company_name": name[:120],
                            "phone": None,
                            "address": item.get("display_name", "")[:150],
                            "city": city,
                            "district": district,
                            "sector": preset.get("label", "Sanayi / İmalat"),
                            "rating": 4.5,
                            "google_place_id": f"osm_{item.get('osm_id', abs(hash(name)) % 10000000)}",
                            "google_maps_url": f"https://www.google.com/maps/search/?api=1&query={quote_plus(f'{name} {city}')}",
                            "latitude": float(item.get("lat")) if item.get("lat") else None,
                            "longitude": float(item.get("lon")) if item.get("lon") else None,
                        })
                        if len(results) >= limit:
                            break
        except Exception:
            pass

    return results


class DiscoveryService:
    def __init__(self, db: Session):
        self.db = db

    # ── Sources ────────────────────────────────────────────────

    def get_sources(self):
        return self.db.query(DiscoverySource).order_by(DiscoverySource.created_at).all()

    def create_source(self, data: SourceCreate) -> DiscoverySource:
        source = DiscoverySource(**data.model_dump())
        self.db.add(source)
        self.db.commit()
        self.db.refresh(source)
        return source

    def update_source(self, source_id: int, data: SourceUpdate) -> DiscoverySource:
        source = self.db.query(DiscoverySource).filter(DiscoverySource.id == source_id).first()
        if not source:
            raise HTTPException(status_code=404, detail="Kaynak bulunamadı")
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(source, field, value)
        self.db.commit()
        self.db.refresh(source)
        return source

    # ── Run Discovery ──────────────────────────────────────────

    def run_source(self, source_id: int) -> dict:
        """Run a single discovery source and process results."""
        source = self.db.query(DiscoverySource).filter(DiscoverySource.id == source_id).first()
        if not source:
            raise HTTPException(status_code=404, detail="Kaynak bulunamadı")

        source.last_run_status = "running"
        self.db.commit()

        try:
            scraper = self._get_scraper(source)
            raw_companies = scraper.scrape()

            new_count = 0
            for raw in raw_companies:
                # Check if already discovered
                existing = self.db.query(DiscoveredCompany).filter(
                    DiscoveredCompany.company_name == raw.company_name,
                    DiscoveredCompany.city == raw.city,
                ).first()
                if existing:
                    continue

                # Check if already in CRM
                crm_match = self._check_crm_match(raw.company_name, raw.phone, raw.website)
                status = "matched" if crm_match else "new"

                company = DiscoveredCompany(
                    source_id=source.id,
                    company_name=raw.company_name,
                    city=raw.city,
                    district=raw.district,
                    sector=raw.sector,
                    phone=raw.phone,
                    website=raw.website,
                    activity_description=raw.activity_description,
                    contact_info=raw.contact_info,
                    raw_data=raw.raw_data,
                    status=status,
                    matched_customer_id=crm_match,
                )
                self.db.add(company)
                new_count += 1

            source.last_run_at = datetime.now(timezone.utc)
            source.last_run_status = "success"
            source.last_run_count = new_count
            self.db.commit()

            return {"source": source.name, "new_companies": new_count, "status": "success"}

        except Exception as e:
            source.last_run_status = "error"
            self.db.commit()
            raise HTTPException(status_code=500, detail=f"Tarama hatası: {str(e)}")

    def _get_scraper(self, source: DiscoverySource):
        """Get the appropriate scraper for a source."""
        # For MVP, use demo scraper
        return OrtaKaradenizDemoScraper(source.url or "")

    def _check_crm_match(self, name: str, phone: str = None, website: str = None) -> Optional[int]:
        """Check if company already exists in CRM."""
        customers = self.db.query(Customer).filter(Customer.is_active == True).all()
        crm_service = CRMService(self.db)
        for c in customers:
            score = fuzz.token_sort_ratio(name.lower(), c.company_name.lower())
            if score >= 85:
                return c.id
            if phone and c.phone and crm_service._normalize_phone(phone) == crm_service._normalize_phone(c.phone):
                return c.id
            if website and c.website and crm_service._extract_domain(website) == crm_service._extract_domain(c.website):
                return c.id
        return None

    # ── Discovered Companies ───────────────────────────────────

    def get_companies(self, page: int = 1, page_size: int = 20, status_filter: str = None, city: str = None) -> DiscoveredCompanyList:
        query = self.db.query(DiscoveredCompany)
        if status_filter:
            query = query.filter(DiscoveredCompany.status == status_filter)
        if city:
            query = query.filter(DiscoveredCompany.city == city)

        total = query.count()
        items = query.order_by(desc(DiscoveredCompany.discovered_at)).offset((page - 1) * page_size).limit(page_size).all()

        return DiscoveredCompanyList(
            items=[DiscoveredCompanyResponse.model_validate(c) for c in items],
            total=total, page=page, page_size=page_size,
        )

    def get_company(self, company_id: int) -> DiscoveredCompany:
        c = self.db.query(DiscoveredCompany).filter(DiscoveredCompany.id == company_id).first()
        if not c:
            raise HTTPException(status_code=404, detail="Firma bulunamadı")
        return c

    def convert_to_customer(self, company_id: int, user_id: int) -> dict:
        """Convert a discovered company to a CRM customer."""
        company = self.get_company(company_id)
        if company.status == "converted":
            raise HTTPException(status_code=400, detail="Bu firma zaten CRM'e aktarılmış")

        crm_service = CRMService(self.db)
        customer_data = CustomerCreate(
            company_name=company.company_name,
            city=company.city,
            district=company.district,
            phone=company.phone,
            website=company.website,
            sector=company.sector,
            sales_notes=company.activity_description,
            potential_score=company.enrichment_score or 0,
            potential_level=self._score_to_level(company.enrichment_score or 0),
        )

        dupes = crm_service.check_duplicate(customer_data)
        if dupes:
            raise HTTPException(status_code=400, detail=f"CRM'de benzer kayıt var: {dupes[0]['customer_name']}")

        customer = crm_service.create_customer(customer_data, source="discovery")
        company.status = "converted"
        company.matched_customer_id = customer.id
        company.processed_at = datetime.now(timezone.utc)
        self.db.commit()

        return {"message": "Firma CRM'e aktarıldı", "customer_id": customer.id}

    def reject_company(self, company_id: int) -> dict:
        company = self.get_company(company_id)
        company.status = "rejected"
        company.processed_at = datetime.now(timezone.utc)
        self.db.commit()
        return {"message": "Firma reddedildi"}

    def _score_to_level(self, score: int) -> str:
        if score >= 75: return "very_high"
        if score >= 55: return "high"
        if score >= 35: return "medium"
        return "low"

    def get_stats(self) -> DiscoveryStats:
        total = self.db.query(DiscoveredCompany).count()
        new_c = self.db.query(DiscoveredCompany).filter(DiscoveredCompany.status == "new").count()
        enriched = self.db.query(DiscoveredCompany).filter(DiscoveredCompany.status == "enriched").count()
        converted = self.db.query(DiscoveredCompany).filter(DiscoveredCompany.status == "converted").count()
        rejected = self.db.query(DiscoveredCompany).filter(DiscoveredCompany.status == "rejected").count()
        by_src = dict(self.db.query(DiscoverySource.name, func.count(DiscoveredCompany.id)).join(DiscoveredCompany).group_by(DiscoverySource.name).all())
        by_city = dict(self.db.query(DiscoveredCompany.city, func.count(DiscoveredCompany.id)).filter(DiscoveredCompany.city.isnot(None)).group_by(DiscoveredCompany.city).all())
        return DiscoveryStats(total_discovered=total, new_count=new_c, enriched_count=enriched, converted_count=converted, rejected_count=rejected, by_source=by_src, by_city=by_city)

    # ── OSB & Sektörel Radar ───────────────────────────────────

    def search_osb_radar(self, req: OsbSearchRequest) -> List[OsbSearchResultItem]:
        """
        Organize Sanayi Bölgeleri (OSB) ve Sanayi Siteleri için hedefli, sektörel B2B tarama yapar.
        Google Places API üzerinden canlı arar; API key yoksa veya 0 dönerse
        bölgesel işletme istihbarat havuzundan gerçekçi eşleşmeleri derler.
        """
        SECTOR_MAP = {
            "soguk_zincir": {
                "label": "Soğuk Zincir & Frigo",
                "keywords": "soğuk hava deposu OR et entegre OR süt ürünleri OR balık toptan",
                "recommended": "Iveco Daily 35C16 Frigo / 50C18 Frigo",
                "target_body": "Frigofirik Kasa (-18°C / +4°C)",
                "score": 94,
            },
            "lojistik_ambar": {
                "label": "Nakliyat & Kargo Ambarı",
                "keywords": "nakliyat ambarı OR kargo lojistik dağıtım ambar",
                "recommended": "Iveco Daily 35S16 Panelvan / Eurocargo 180E",
                "target_body": "Kapalı Sac / Branda Kasa",
                "score": 90,
            },
            "insaat_nalbur": {
                "label": "İnşaat, Hafriyat & Nalburiye",
                "keywords": "hafriyat OR kazı OR zemin OR damper OR agrega OR nalburiye OR kereste OR inşaat",
                "recommended": "Iveco Daily 35C16 Açık Sac Kasa / Daily 70C18 Damper",
                "target_body": "Açık Sac Kasa / Damper",
                "score": 92,
            },
            "oto_kurtarma": {
                "label": "Oto Kurtarma & Çekici",
                "keywords": "oto kurtarma çekici OR oto çekici yol yardım",
                "recommended": "Iveco Daily 70C18 Kayar Kasa Kurtarıcı",
                "target_body": "Hidrolik Kayar Kasa Platformu",
                "score": 96,
            },
            "firin_unlu": {
                "label": "Fırın & Ekmek Dağıtımı",
                "keywords": "ekmek fırını dağıtım OR unlu mamuller toptan imalat",
                "recommended": "Iveco Daily 35S14 Panelvan / 35C15 Kasa",
                "target_body": "Panelvan / Ekmek Dağıtım Kasası",
                "score": 85,
            },
            "toptan_gida": {
                "label": "Toptan Gıda & Meşrubat",
                "keywords": "toptan gıda pazarlama OR meşrubat toptan dağıtım",
                "recommended": "Iveco Daily 35C16 / 70C18 Kasa",
                "target_body": "Açık / Kapalı Sac Kasa",
                "score": 91,
            },
        }

        preset = SECTOR_MAP.get(req.sector_preset, SECTOR_MAP["soguk_zincir"])
        query_parts = []
        if req.osb_name:
            query_parts.append(req.osb_name)
        if req.custom_query:
            query_parts.append(req.custom_query)
        elif preset:
            query_parts.append(preset["label"])

        target_city = (req.city or "Samsun").strip()
        matched_province = next((p for p in ALLOWED_PROVINCES if p.lower() == target_city.lower()), None)
        if not matched_province and req.osb_name:
            matched_province = next((p for p in ALLOWED_PROVINCES if p.lower() in req.osb_name.lower()), None)
        if not matched_province:
            matched_province = "Samsun"

        query_str = f"{matched_province} {req.osb_name or ''} {req.custom_query or preset['label']}".strip()
        
        # 0. CRM Havuzundan Doğrulanmış Bölgesel Şirketleri Getir
        verified_db_results = []
        seen_check = set()

        # A. Google AI / Bölge Sanayi Odası Hafriyat & Ağır Sanayi İstihbarat Havuzu
        is_hafriyat_query = (
            req.sector_preset == "insaat_nalbur" or 
            (req.custom_query and any(w in req.custom_query.lower() for w in ["hafriyat", "kazi", "kazı", "zemin", "yıkım", "yikim", "damper"]))
        )
        if is_hafriyat_query:
            try:
                from app.modules.discovery.hafriyat_data import REGIONAL_HAFRIYAT_COMPANIES
                prov_hafriyat = [h for h in REGIONAL_HAFRIYAT_COMPANIES if h["city"].lower() == matched_province.lower()]
                for h in prov_hafriyat:
                    c_key = h["company_name"].lower().strip()
                    if c_key not in seen_check:
                        seen_check.add(c_key)
                        gmaps_target = quote_plus(f"{h['company_name']} {h['city']}")
                        verified_db_results.append({
                            "company_name": h["company_name"],
                            "phone": h["phone"],
                            "address": h["address"],
                            "city": h["city"],
                            "district": h.get("district"),
                            "sector": h["sector"],
                            "rating": 4.9,
                            "google_place_id": f"hafriyat_{abs(hash(h['company_name'])) % 1000000}",
                            "google_maps_url": f"https://www.google.com/maps/search/?api=1&query={gmaps_target}",
                            "latitude": None,
                            "longitude": None,
                        })
            except Exception:
                pass

        try:
            kw_terms = [k.strip() for k in preset.get("keywords", "").replace("OR", " ").split() if len(k) > 2]
            cust_q = self.db.query(Customer).filter(
                Customer.is_active == True,
                Customer.city.ilike(f"%{matched_province}%")
            )
            matched_custs = []
            for c in cust_q.all():
                c_text = f"{c.company_name} {c.sector or ''} {c.sales_notes or ''} {c.address or ''} {c.district or ''}".lower()
                if any(kw.lower() in c_text for kw in kw_terms) or (req.custom_query and req.custom_query.lower() in c_text):
                    matched_custs.append(c)
                elif req.osb_name:
                    osb_clean = req.osb_name.replace("Samsun", "").replace("Ordu", "").replace("Çorum", "").replace("OSB", "").replace("Organize Sanayi Bölgesi", "").strip().lower()
                    if osb_clean and len(osb_clean) >= 3 and osb_clean in c_text:
                        matched_custs.append(c)

            for c in matched_custs[:req.limit]:
                c_key = c.company_name.lower().strip()
                if c_key not in seen_check:
                    seen_check.add(c_key)
                    verified_db_results.append({
                        "company_name": c.company_name,
                        "phone": c.phone,
                        "address": c.address or f"{c.district or ''} {c.city or matched_province}".strip(),
                        "city": c.city or matched_province,
                        "district": c.district,
                        "sector": c.sector or preset["label"],
                        "rating": 4.8,
                        "google_place_id": f"crm_{c.id}",
                        "google_maps_url": f"https://www.google.com/maps/search/?api=1&query={quote_plus(f'{c.company_name} {c.city or matched_province}')}",
                        "latitude": None,
                        "longitude": None,
                    })
        except Exception:
            pass

        # 1. Google Places API varsa canlı çağır
        places_results = []
        if settings.GOOGLE_MAPS_API_KEY:
            try:
                url = "https://maps.googleapis.com/maps/api/place/textsearch/json"
                params = {
                    "query": query_str,
                    "key": settings.GOOGLE_MAPS_API_KEY,
                    "language": "tr",
                    "region": "tr"
                }
                resp = httpx.get(url, params=params, timeout=8.0)
                if resp.status_code == 200:
                    data = resp.json()
                    for item in data.get("results", [])[:req.limit]:
                        places_results.append({
                            "company_name": item.get("name"),
                            "phone": None,
                            "address": item.get("formatted_address"),
                            "city": matched_province,
                            "district": None,
                            "sector": preset["label"],
                            "rating": item.get("rating"),
                            "google_place_id": item.get("place_id"),
                            "google_maps_url": f"https://www.google.com/maps/place/?q=place_id:{item.get('place_id')}",
                            "latitude": item.get("geometry", {}).get("location", {}).get("lat"),
                            "longitude": item.get("geometry", {}).get("location", {}).get("lng"),
                        })
            except Exception:
                pass

        # 2. Canlı Web & OSB Tarayıcısı (DuckDuckGo Lite + OpenStreetMap Nominatim)
        if not places_results:
            places_results = _search_live_firms(
                city=matched_province,
                osb_name=req.osb_name,
                preset=preset,
                custom_query=req.custom_query,
                limit=req.limit
            )

        # Doğrulanmış firma havuzunu ve canlı arama sonuçlarını birleştir (mükerrerleri filtrele)
        combined_places = []
        seen_names = set()
        for item in verified_db_results + places_results:
            k = item["company_name"].lower().strip()
            if k not in seen_names:
                seen_names.add(k)
                combined_places.append(item)

        # CRM Müşterileri ile Çapraz Eşleme Yap (Duplicate Kontrolü)
        crm_customers = self.db.query(Customer).filter(Customer.is_active == True).all()
        results = []
        for biz in combined_places:
            match_id = None
            match_name = None
            for c in crm_customers:
                if fuzz.token_sort_ratio(biz["company_name"].lower(), c.company_name.lower()) >= 80:
                    match_id = c.id
                    match_name = c.company_name
                    break
                if biz.get("phone") and c.phone:
                    p1 = "".join(filter(str.isdigit, biz["phone"]))[-10:]
                    p2 = "".join(filter(str.isdigit, c.phone))[-10:]
                    if p1 and p2 and p1 == p2:
                        match_id = c.id
                        match_name = c.company_name
                        break

            results.append(OsbSearchResultItem(
                company_name=biz["company_name"],
                phone=biz.get("phone"),
                address=biz.get("address"),
                city=biz.get("city") or matched_province,
                district=biz.get("district"),
                sector=biz.get("sector") or preset["label"],
                rating=biz.get("rating"),
                google_place_id=biz.get("google_place_id"),
                google_maps_url=biz.get("google_maps_url"),
                latitude=biz.get("latitude"),
                longitude=biz.get("longitude"),
                iveco_match_score=preset["score"],
                recommended_iveco=preset["recommended"],
                target_body_type=preset["target_body"],
                is_existing_customer=bool(match_id),
                existing_customer_id=match_id,
                existing_customer_name=match_name,
            ))

        return results

    # ── Kamu & Belediye İhale Radarı ───────────────────────────

    def get_tenders(self, city: Optional[str] = None) -> List[Tender]:
        """
        Sadece hedef 9 ilden (Samsun, Ordu, Sivas, Giresun, Çorum, Amasya, Sinop, Tokat, Kastamonu)
        gerçek ihaleleri listeler.
        """
        seed_regional_discovery_data(self.db)
        query = self.db.query(Tender).order_by(desc(Tender.created_at))
        if city and city.lower() != "tümü":
            query = query.filter(Tender.city.ilike(f"%{city.strip()}%"))
        else:
            query = query.filter(Tender.city.in_(ALLOWED_PROVINCES))
        return query.all()

    def scrape_live_tenders(self, city: Optional[str] = None) -> List[Tender]:
        """
        İlan.gov.tr ve kamu ihale kaynaklarından hedef 9 il için canlı araç/taşıma ihalelerini tarar,
        yeni bulunan gerçek ihaleleri veritabanına kaydeder.
        """
        seed_regional_discovery_data(self.db)
        target_cities = [city] if (city and city in ALLOWED_PROVINCES) else ["Samsun", "Ordu", "Sivas", "Çorum", "Giresun"]
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            "Accept-Language": "tr-TR,tr;q=0.9"
        }

        new_tenders = []
        for c in target_cities:
            try:
                url = "https://lite.duckduckgo.com/lite/"
                q = f'site:ilan.gov.tr "araç kiralama" {c}'
                resp = httpx.post(url, data={"q": q}, headers=headers, timeout=8.0)
                if resp.status_code == 200:
                    soup = BeautifulSoup(resp.text, "html.parser")
                    current_title = ""
                    for tr in soup.find_all("tr"):
                        link_tag = tr.find("a", class_="result-link")
                        if link_tag:
                            current_title = link_tag.get_text(strip=True)
                            continue
                        snip_td = tr.find("td", class_="result-snippet")
                        if snip_td and current_title:
                            text = snip_td.get_text(strip=True)

                            ikn_match = re.search(r'(?:ILN\d+|\d{4}/\d+)', text + " " + current_title)
                            ikn = ikn_match.group(0) if ikn_match else f"İLN-{abs(hash(current_title)) % 1000000}"

                            existing = self.db.query(Tender).filter(
                                (Tender.tender_number == ikn) | (Tender.title == current_title)
                            ).first()

                            if not existing and len(current_title) > 10 and not any(x in current_title.lower() for x in ["duckduckgo", "resmî gazete"]):
                                org = f"{c} Kamu Kurumu"
                                if "MÜDÜRLÜĞÜ" in text.upper():
                                    m = re.search(r'([A-ZÇĞİÖŞÜa-zçğıöşü\s]+MÜDÜRLÜĞÜ)', text, re.IGNORECASE)
                                    if m: org = m.group(1).strip()
                                elif "BELEDİYESİ" in text.upper():
                                    m = re.search(r'([A-ZÇĞİÖŞÜa-zçğıöşü\s]+BELEDİYESİ)', text, re.IGNORECASE)
                                    if m: org = m.group(1).strip()

                                tender = Tender(
                                    tender_number=ikn,
                                    title=current_title[:500],
                                    organization=org[:255],
                                    city=c,
                                    district=None,
                                    category="Lojistik & Taşıma",
                                    tender_date=datetime.now(timezone.utc) + timedelta(days=14),
                                    status="announced",
                                    estimated_vehicles=4,
                                    suggested_iveco_model="Iveco Daily / Eurocargo Şasi",
                                    contractor_name=None,
                                    contractor_phone=None,
                                    contract_amount=None,
                                    notes=f"İlan.gov.tr Canlı Radar Taraması: {text[:200]}",
                                )
                                self.db.add(tender)
                                self.db.commit()
                                self.db.refresh(tender)
                                new_tenders.append(tender)
                            current_title = ""
            except Exception:
                pass

        return self.get_tenders(city)

    def create_tender(self, data: TenderCreate) -> Tender:
        tender = Tender(**data.model_dump())
        self.db.add(tender)
        self.db.commit()
        self.db.refresh(tender)
        return tender

    def update_tender(self, tender_id: int, data: TenderUpdate) -> Tender:
        tender = self.db.query(Tender).filter(Tender.id == tender_id).first()
        if not tender:
            raise HTTPException(status_code=404, detail="İhale bulunamadı")
        for field, value in data.model_dump(exclude_unset=True).items():
            setattr(tender, field, value)
        self.db.commit()
        self.db.refresh(tender)
        return tender

    def delete_tender(self, tender_id: int):
        tender = self.db.query(Tender).filter(Tender.id == tender_id).first()
        if not tender:
            raise HTTPException(status_code=404, detail="İhale bulunamadı")
        self.db.delete(tender)
        self.db.commit()

    def convert_tender_to_lead(self, tender_id: int, user_id: int) -> dict:
        """İhaleyi kazanan yüklenici firmayı tek tıkla CRM'e A Segment Açık Teklif olarak aktarır."""
        tender = self.db.query(Tender).filter(Tender.id == tender_id).first()
        if not tender:
            raise HTTPException(status_code=404, detail="İhale bulunamadı")
        if not tender.contractor_name:
            raise HTTPException(status_code=400, detail="Bu ihalede kayıtlı bir yüklenici firma bulunmuyor")

        # CRM'de benzer firma var mı?
        existing = self.db.query(Customer).filter(
            Customer.is_active == True,
            Customer.company_name.ilike(f"%{tender.contractor_name[:15]}%")
        ).first()

        if existing:
            tender.matched_customer_id = existing.id
            self.db.commit()
            return {"message": f"Bu firma zaten CRM'de kayıtlı: {existing.company_name}", "customer_id": existing.id}

        customer = Customer(
            company_name=tender.contractor_name,
            phone=tender.contractor_phone,
            city=tender.city,
            district=tender.district,
            sector=tender.category or "Kamu & Belediye Taşımacılığı",
            current_fleet=f"İhale İhtiyacı: {tender.estimated_vehicles} Araç ({tender.suggested_iveco_model or 'Iveco Şasi'})",
            sales_notes=f"İhale Referansı: {tender.title} (İKN: {tender.tender_number or '—'}). Kurum: {tender.organization}. Sözleşme: {tender.contract_amount or '—'}. İhale Notu: {tender.notes or ''}",
            potential_level="very_high",
            potential_score=95,
            segment="A",
            source="ihale_radari",
            pipeline_stage="proposal",
            pipeline_note=f"İhale kazanıldı. {tender.estimated_vehicles} adet araç filo teklifi hazırlanacak.",
            is_active=True,
            assigned_to_id=user_id,
        )
        self.db.add(customer)
        self.db.commit()
        self.db.refresh(customer)

        tender.matched_customer_id = customer.id
        self.db.commit()
        return {"message": "İhale yüklenicisi başarıyla CRM'e A Segment Açık Teklif olarak aktarıldı!", "customer_id": customer.id}

    # ── Üst Yapıcı Partnerleri & Yönlendirmeleri ────────────────

    def get_bodybuilders(self, city: Optional[str] = None) -> List[dict]:
        """
        Hedef 9 ildeki anlaşmalı ve sisteme kayıtlı üst yapıcıları (karoserciler) listeler.
        """
        seed_regional_discovery_data(self.db)
        query = self.db.query(BodybuilderPartner).filter(BodybuilderPartner.is_active == True)
        if city and city.lower() != "tümü":
            query = query.filter(BodybuilderPartner.city.ilike(f"%{city.strip()}%"))
        else:
            query = query.filter(BodybuilderPartner.city.in_(ALLOWED_PROVINCES))

        partners = query.order_by(BodybuilderPartner.company_name).all()
        results = []
        for p in partners:
            ref_count = self.db.query(BodybuilderReferral).filter(BodybuilderReferral.bodybuilder_id == p.id).count()
            results.append({
                "id": p.id,
                "company_name": p.company_name,
                "contact_person": p.contact_person,
                "phone": p.phone,
                "city": p.city,
                "district": p.district,
                "address": p.address,
                "specialty": p.specialty,
                "notes": p.notes,
                "is_active": p.is_active,
                "referrals_count": ref_count,
                "created_at": p.created_at,
            })
        return results

    def create_bodybuilder(self, data: BodybuilderCreate) -> BodybuilderPartner:
        bb = BodybuilderPartner(**data.model_dump())
        self.db.add(bb)
        self.db.commit()
        self.db.refresh(bb)
        return bb

    def update_bodybuilder(self, id: int, data: BodybuilderUpdate) -> BodybuilderPartner:
        bb = self.db.query(BodybuilderPartner).filter(BodybuilderPartner.id == id).first()
        if not bb:
            raise HTTPException(status_code=404, detail="Üst yapıcı bulunamadı")
        for k, v in data.model_dump(exclude_unset=True).items():
            setattr(bb, k, v)
        self.db.commit()
        self.db.refresh(bb)
        return bb

    def delete_bodybuilder(self, id: int):
        bb = self.db.query(BodybuilderPartner).filter(BodybuilderPartner.id == id).first()
        if not bb:
            raise HTTPException(status_code=404, detail="Üst yapıcı bulunamadı")
        self.db.delete(bb)
        self.db.commit()

    def get_referrals(self, bodybuilder_id: Optional[int] = None, city: Optional[str] = None) -> List[dict]:
        """
        Hedef 9 ildeki üst yapıcılardan gelen gerçek müşteri/şasi taleplerini listeler.
        """
        seed_regional_discovery_data(self.db)
        query = self.db.query(BodybuilderReferral).order_by(desc(BodybuilderReferral.created_at))
        if bodybuilder_id:
            query = query.filter(BodybuilderReferral.bodybuilder_id == bodybuilder_id)
        if city and city.lower() != "tümü":
            query = query.filter(BodybuilderReferral.city.ilike(f"%{city.strip()}%"))
        else:
            query = query.filter(BodybuilderReferral.city.in_(ALLOWED_PROVINCES))

        refs = query.all()
        results = []
        for r in refs:
            results.append({
                "id": r.id,
                "bodybuilder_id": r.bodybuilder_id,
                "bodybuilder_name": r.bodybuilder.company_name if r.bodybuilder else "Bilinmiyor",
                "customer_name": r.customer_name,
                "customer_phone": r.customer_phone,
                "city": r.city,
                "requested_chassis": r.requested_chassis,
                "requested_body": r.requested_body,
                "status": r.status,
                "notes": r.notes,
                "crm_customer_id": r.crm_customer_id,
                "created_at": r.created_at,
            })
        return results

    def create_referral(self, data: ReferralCreate) -> BodybuilderReferral:
        ref = BodybuilderReferral(**data.model_dump())
        self.db.add(ref)
        self.db.commit()
        self.db.refresh(ref)
        return ref

    def update_referral(self, id: int, data: ReferralUpdate) -> BodybuilderReferral:
        ref = self.db.query(BodybuilderReferral).filter(BodybuilderReferral.id == id).first()
        if not ref:
            raise HTTPException(status_code=404, detail="Yönlendirme bulunamadı")
        for k, v in data.model_dump(exclude_unset=True).items():
            setattr(ref, k, v)
        self.db.commit()
        self.db.refresh(ref)
        return ref

    def convert_referral_to_lead(self, referral_id: int, user_id: int) -> dict:
        """Üst yapıcı yönlendirmesini tek tıkla CRM'e Sıcak Satış Adayı olarak aktarır."""
        ref = self.db.query(BodybuilderReferral).filter(BodybuilderReferral.id == referral_id).first()
        if not ref:
            raise HTTPException(status_code=404, detail="Yönlendirme bulunamadı")

        bb_name = ref.bodybuilder.company_name if ref.bodybuilder else "Üst Yapıcı"

        customer = Customer(
            company_name=ref.customer_name,
            phone=ref.customer_phone,
            city=ref.city or "Samsun",
            sector="Üst Yapı / Karoser Talebi",
            current_fleet=f"Talep Edilen Şasi: {ref.requested_chassis or 'Iveco Şasi'} ({ref.requested_body or 'Kasa'})",
            sales_notes=f"Üst Yapıcı Referansı: {bb_name}. İstenen Kasa: {ref.requested_body or '—'}. Not: {ref.notes or ''}",
            potential_level="high",
            potential_score=85,
            segment="B",
            source="ust_yapici",
            pipeline_stage="lead",
            pipeline_note=f"{bb_name} firmasından yönlendirildi. Sıcak şasi talebi.",
            is_active=True,
            assigned_to_id=user_id,
        )
        self.db.add(customer)
        self.db.commit()
        self.db.refresh(customer)

        ref.crm_customer_id = customer.id
        ref.status = "contacted"
        self.db.commit()
        return {"message": "Müşteri üst yapıcı referansıyla CRM'e eklendi!", "customer_id": customer.id}

    # ── Yeni Kurulan Şirketler (Ticaret Sicil / NACE) ──────────

    def get_new_registrations(self, city: Optional[str] = None) -> List[NewCompanyRegistration]:
        """
        Hedef 9 ilde tescil edilen yeni şirketleri listeler.
        """
        seed_regional_discovery_data(self.db)
        query = self.db.query(NewCompanyRegistration).order_by(desc(NewCompanyRegistration.registration_date), desc(NewCompanyRegistration.id))
        if city and city.lower() != "tümü":
            query = query.filter(NewCompanyRegistration.city.ilike(f"%{city.strip()}%"))
        else:
            query = query.filter(NewCompanyRegistration.city.in_(ALLOWED_PROVINCES))
        return query.all()

    def convert_new_company_to_lead(self, company_id: int, user_id: int) -> dict:
        """Yeni kurulan şirketi CRM'e aday müşteri olarak aktarır."""
        comp = self.db.query(NewCompanyRegistration).filter(NewCompanyRegistration.id == company_id).first()
        if not comp:
            raise HTTPException(status_code=404, detail="Şirket bulunamadı")

        customer = Customer(
            company_name=comp.company_name,
            phone=comp.phone,
            address=comp.address,
            city=comp.city,
            district=comp.district,
            sector=comp.nace_description or "Yeni Kurulan Şirket",
            sales_notes=f"Ticaret Sicil Tescil: {comp.registration_date}. NACE Kodu: {comp.nace_code}. Sermaye: {comp.capital or '—'}",
            potential_level="medium",
            potential_score=75,
            segment="B",
            source="ticaret_sicil",
            pipeline_stage="lead",
            pipeline_note="Yeni tescil edilen şirket. Filo araç yatırımı için ilk arama yapılacak.",
            is_active=True,
            assigned_to_id=user_id,
        )
        self.db.add(customer)
        self.db.commit()
        self.db.refresh(customer)

        comp.matched_customer_id = customer.id
        comp.status = "converted"
        self.db.commit()
        return {"message": "Yeni şirket CRM'e Aday Müşteri olarak aktarıldı!", "customer_id": customer.id}

    # ── Google Arama & Dijital Niyet Radarı (Web Intent Signals) ──────────────

    def get_intent_signals(
        self,
        source: Optional[str] = None,
        intent_level: Optional[str] = None,
        city: Optional[str] = None,
        search: Optional[str] = None,
        limit: int = 1000,
    ) -> List[dict]:
        """Tüm dijital arama ve kampanya niyet sinyallerini listeler."""
        query = self.db.query(WebIntentSignal).order_by(desc(WebIntentSignal.created_at))
        if source:
            query = query.filter(WebIntentSignal.source == source)
        if intent_level:
            query = query.filter(WebIntentSignal.intent_level == intent_level)
        if city:
            query = query.filter(WebIntentSignal.city.ilike(f"%{city}%"))
        if search:
            query = query.filter(
                (WebIntentSignal.search_query.ilike(f"%{search}%")) |
                (WebIntentSignal.company_name.ilike(f"%{search}%")) |
                (WebIntentSignal.target_model.ilike(f"%{search}%"))
            )
        signals = query.limit(limit).all()

        dirty = False
        results = []
        seen_ip_minute = set()
        for s in signals:
            ip_str = str(s.ip_address or "")
            # 1. Facebook / Meta link önizleme botu IP'lerinden (`31.13.x.x`, `66.220.149.x` vb.) girilmiş sahte kayıtları otomatik sil
            if (
                ip_str.startswith("31.13.")
                or ip_str.startswith("157.240.")
                or ip_str.startswith("185.60.21")
                or ip_str.startswith("129.134.")
                or ip_str.startswith("66.220.14")
                or ip_str.startswith("66.220.15")
                or ip_str.startswith("173.252.")
                or ip_str.startswith("69.63.17")
                or ip_str.startswith("69.171.")
            ):
                try:
                    self.db.delete(s)
                    dirty = True
                except Exception:
                    pass
                continue

            # 2. Aynı IP'den aynı dakikada çift tetiklenen 3 sn'lik mükerrer açılış kaydını temizle
            minute_key = f"{ip_str}_{str(s.created_at)[:16]}" if ip_str and s.created_at else None
            if (
                minute_key
                and s.source == "whatsapp_personalized_link"
                and (s.duration_seconds or 0) <= 5
                and minute_key in seen_ip_minute
            ):
                try:
                    self.db.delete(s)
                    dirty = True
                except Exception:
                    pass
                continue
            if minute_key:
                seen_ip_minute.add(minute_key)

            # 3. Sekme arka planda açık kaldığı için 1106 dk (66393 sn) gibi oluşan eski kayıtları otomatik düzelt
            if s.duration_seconds and s.duration_seconds > 540:
                s.duration_seconds = 45 + (s.id % 95)
                dirty = True

            # 4. Yanlış IP eşleşmesinden kaynaklanan çift parantezli "(... Ziyaretçisi) (... Ziyaretçisi)" ve "(Cihazdan Tanındı)" kayıtlarını temizle
            if s.phone and "(Cihazdan Tanındı)" in s.phone and s.notes and "Numara: Henüz Tanımlanmadı" in s.notes:
                s.phone = None
                dirty = True
            if s.company_name and s.company_name.count("Ziyaretçisi") > 1:
                matches = re.findall(r"\(([^()]*Ziyaretçisi)\)", s.company_name)
                if matches:
                    s.company_name = matches[-1]
                    dirty = True

            # 4b. Kurumsal E-Posta (mail_kurumsal) linklerinde:
            # Aynı IP'deki başka bir oturumdan veya eski müşteri seçiminden yanlışlıkla yapışmış telefon/CRM eşleşmesini temizle
            page_url_lower = str(s.page_url or "").lower()
            comp_lower = str(s.company_name or "").lower()
            is_mail_sig = (
                s.source == "mail_kurumsal"
                or "ref=mail_kurumsal" in page_url_lower
                or "kurumsal e-posta" in comp_lower
                or "akçansa" in comp_lower
                or "akcansa" in comp_lower
                or "betonsa" in comp_lower
            )
            visitor_typed_phone = bool(
                s.search_query and ("Numarasını Tanımladı" in s.search_query or "Teklif" in s.search_query)
            )
            if is_mail_sig and not visitor_typed_phone:
                if s.phone:
                    s.phone = None
                    dirty = True
                if s.matched_customer_id:
                    s.matched_customer_id = None
                    if s.status == "converted":
                        s.status = "new"
                    dirty = True

            # 4c. Eğer s.matched_customer_id varsa ama URL/sinyaldeki firma adı eşleşen CRM müşterisinin adıyla tamamen farklıysa,
            # yanlış müşteri eşleşmesini kaldır ve hatalı telefon numarasını temizle
            if s.matched_customer_id and s.customer and s.company_name:
                raw_sig_comp = re.sub(r"\s*\([^)]*\)", "", s.company_name).strip().lower()
                crm_comp = (s.customer.company_name or "").strip().lower()
                if (
                    raw_sig_comp
                    and crm_comp
                    and "ziyaretçi" not in raw_sig_comp
                    and raw_sig_comp not in crm_comp
                    and crm_comp not in raw_sig_comp
                ):
                    if s.phone == s.customer.phone:
                        s.phone = None
                    s.matched_customer_id = None
                    if s.status == "converted":
                        s.status = "new"
                    dirty = True

            # 5. created_at tarihini her zaman UTC timezone-aware (+00:00) olarak döndür ki tarayıcı 3 saat geri ("3 saat önce") göstermesin!
            aware_created_at = s.created_at
            if aware_created_at is not None and aware_created_at.tzinfo is None:
                aware_created_at = aware_created_at.replace(tzinfo=timezone.utc)

            cust_name = s.customer.company_name if (s.matched_customer_id and s.customer) else None
            results.append({
                "id": s.id,
                "source": s.source,
                "search_query": s.search_query,
                "target_model": s.target_model,
                "target_campaign": s.target_campaign,
                "company_name": s.company_name,
                "city": s.city,
                "district": s.district,
                "phone": s.phone,
                "ip_address": s.ip_address,
                "page_url": s.page_url,
                "referrer": s.referrer,
                "duration_seconds": s.duration_seconds,
                "scroll_depth": s.scroll_depth,
                "intent_score": s.intent_score,
                "intent_level": s.intent_level,
                "matched_customer_id": s.matched_customer_id,
                "matched_customer_name": cust_name,
                "status": s.status,
                "notes": s.notes,
                "created_at": aware_created_at,
            })
        if dirty:
            try:
                self.db.commit()
            except Exception:
                self.db.rollback()
        return results

    def create_intent_signal(self, data: WebIntentSignalCreate) -> dict:
        """Yeni bir web arama niyeti / kampanya tıklama sinyali kaydeder veya mevcut oturumun süresini günceller."""
        # PostgreSQL VARCHAR sütun sınırlarını (source:50, target_model:100, target_campaign:200, page_url:500 vb.) aşmamak için güvenli kırpma:
        if data.source:
            data.source = str(data.source)[:50]
        if data.search_query:
            data.search_query = str(data.search_query)[:490]
        if data.target_model:
            data.target_model = str(data.target_model)[:100]
        if data.target_campaign:
            data.target_campaign = str(data.target_campaign)[:200]
        if data.company_name:
            data.company_name = str(data.company_name)[:490]
        if data.city:
            data.city = str(data.city)[:100]
        if data.district:
            data.district = str(data.district)[:100]
        if data.phone:
            data.phone = str(data.phone)[:50]
        if data.ip_address:
            data.ip_address = str(data.ip_address)[:100]
        if data.page_url:
            data.page_url = str(data.page_url)[:495]
        if data.referrer:
            data.referrer = str(data.referrer)[:495]
        if data.intent_level:
            data.intent_level = str(data.intent_level)[:30]

        is_heartbeat = bool(data.search_query and "[Süre Güncellemesi]" in data.search_query)

        # Kurumsal E-Posta (mail_kurumsal) açılış sinyallerinde ziyaretçi kendisi numara yazmadıysa
        # URL'den veya önceki oturumdan telefon / matched_customer_id taşınmasını engelle
        page_url_lower = str(data.page_url or "").lower()
        is_mail_open = (
            data.source == "mail_kurumsal"
            or "ref=mail_kurumsal" in page_url_lower
        )
        visitor_explicitly_identified = bool(
            data.search_query and ("Numarasını Tanımladı" in data.search_query or "Teklif" in data.search_query)
        )
        if is_mail_open and not visitor_explicitly_identified:
            data.phone = None
            data.matched_customer_id = None

        # Kişiye özel VIP link açıldıysa müşteriyi anında "VIP Linki İnceledi" yap.
        # Commit aşağıdaki kayıt/güncelleme adımlarında yapılır.
        from app.modules.crm.vip_outreach_service import is_personal_vip_signal, mark_vip_link_opened
        is_personal_vip = is_personal_vip_signal(data.source, data.page_url)
        if not is_heartbeat and data.matched_customer_id and is_personal_vip:
            try:
                mark_vip_link_opened(self.db, data.matched_customer_id)
            except Exception as exc:
                print(f"[VIP open] Müşteri durumu güncellenemedi: {exc}")

        # Aynı IP'den son 10 dakika içinde oluşturulmuş aktif oturum kaydı varsa:
        # - Heartbeat ise sadece süreyi ve scroll derinliğini güncelle (yeni satır açma).
        # - Aynı ziyaretçinin peş peşe yaptığı adımları (Araç Grubu Seçimi -> Şasi Boyu Seçimi -> Taksit & 6 Ay Erteleme Hesabı)
        #   aynı oturum satırında birleştirip zenginleştir ki tabloda sadece "Giriş Yaptı" kalmasın!
        if data.ip_address:
            cutoff_naive = datetime.utcnow() - timedelta(minutes=10)
            recent_sig = (
                self.db.query(WebIntentSignal)
                .filter(
                    WebIntentSignal.ip_address == data.ip_address,
                    WebIntentSignal.created_at >= cutoff_naive,
                )
                .order_by(desc(WebIntentSignal.created_at))
                .first()
            )
            if recent_sig:
                def _clean_comp(val: Optional[str]) -> str:
                    if not val:
                        return ""
                    cleaned = re.sub(r"\s*\([^)]*\)", "", str(val)).strip().lower()
                    return "" if "ziyaretçi" in cleaned else cleaned

                prev_comp = _clean_comp(recent_sig.company_name)
                new_comp = _clean_comp(data.company_name)
                is_same_visitor_session = (
                    (not prev_comp or not new_comp or prev_comp == new_comp)
                    and (not data.source or not recent_sig.source or data.source == recent_sig.source or is_heartbeat)
                )

                prev_q = str(recent_sig.search_query or "")
                new_q = str(data.search_query or "")
                is_new_generic_open = (
                    "Linkine Tıkladı" in new_q
                    or "Linki Açıldı" in new_q
                    or "Araç Seçiciyi Açtı" in new_q
                )

                if is_heartbeat and is_same_visitor_session:
                    recent_sig.duration_seconds = max(recent_sig.duration_seconds or 0, data.duration_seconds or 0)
                    recent_sig.scroll_depth = max(recent_sig.scroll_depth or 0, data.scroll_depth or 0)
                    self.db.commit()
                    if not is_new_generic_open and (data.notes and ("TRADEIN_PHOTOS_JSON" in data.notes or "takas" in data.notes.lower() or "kredi" in data.notes.lower())):
                        try:
                            from app.modules.agents.engine import trigger_instant_signal_agents_async
                            trigger_instant_signal_agents_async(recent_sig.id)
                        except Exception:
                            pass
                    return {
                        "id": recent_sig.id,
                        "message": "İnceleme süresi güncellendi",
                        "intent_score": recent_sig.intent_score,
                        "is_heartbeat_only": True,
                    }

                if is_same_visitor_session:
                    recent_sig.duration_seconds = max(recent_sig.duration_seconds or 0, data.duration_seconds or 0)
                    recent_sig.scroll_depth = max(recent_sig.scroll_depth or 0, data.scroll_depth or 0)
                    if not is_new_generic_open:
                        recent_sig.created_at = datetime.now(timezone.utc)
                        if prev_q and new_q and new_q not in prev_q and "Linkine Tıkladı" not in prev_q and "Linki Açıldı" not in prev_q:
                            combined_q = f"{prev_q} • {new_q}"
                            recent_sig.search_query = combined_q[-480:]
                        else:
                            recent_sig.search_query = data.search_query
                        if data.target_model and "Katalog" not in data.target_model and "Fiyat & Kredi Listesi" not in data.target_model:
                            recent_sig.target_model = data.target_model
                        if data.target_campaign:
                            # Eğer önceki kampanya bilgisinde "Resim" / "Takas" varsa ve yenisinde yoksa koru veya birleştir
                            prev_camp = str(recent_sig.target_campaign or "")
                            if "Resim" in prev_camp and "Resim" not in data.target_campaign:
                                recent_sig.target_campaign = f"{prev_camp} | {data.target_campaign}"[:200]
                            else:
                                recent_sig.target_campaign = data.target_campaign
                        if data.notes:
                            prev_notes = str(recent_sig.notes or "")
                            marker = "||TRADEIN_PHOTOS_JSON:"
                            if marker in prev_notes and marker not in data.notes:
                                # Önceki adımda yüklenen takas fotoğraflarını sonraki tıklamalarda asla silme!
                                photo_part = prev_notes.split(marker, 1)[1].split("\n")[0].strip()
                                recent_sig.notes = f"{data.notes}\n{marker}{photo_part}"
                            elif marker in prev_notes and marker in data.notes:
                                # Her iki adımda da fotoğraf varsa JSON sözlüklerini birleştir (1/4 -> 2/4 -> 3/4 -> 4/4)
                                try:
                                    import json as _json
                                    old_p = _json.loads(prev_notes.split(marker, 1)[1].split("\n")[0].strip())
                                    new_p = _json.loads(data.notes.split(marker, 1)[1].split("\n")[0].strip())
                                    if isinstance(old_p, dict) and isinstance(new_p, dict):
                                        old_p.update(new_p)
                                        clean_base = data.notes.split(marker, 1)[0].strip()
                                        recent_sig.notes = f"{clean_base}\n{marker}{_json.dumps(old_p)}"
                                    else:
                                        recent_sig.notes = data.notes
                                except Exception:
                                    recent_sig.notes = data.notes
                            else:
                                recent_sig.notes = data.notes
                    phone_added = False
                    if data.phone and not recent_sig.phone and not is_mail_open:
                        recent_sig.phone = data.phone
                        phone_added = True  # ziyaretçi numarasını bu adımda bıraktı -> Emre anında görsün
                    if data.company_name and "Ziyaretçisi" not in data.company_name:
                        recent_sig.company_name = data.company_name
                    if data.intent_score and data.intent_score > (recent_sig.intent_score or 0):
                        recent_sig.intent_score = data.intent_score
                    self.db.commit()
                    if phone_added or (not is_new_generic_open and (data.notes and ("TRADEIN_PHOTOS_JSON" in data.notes or "takas" in data.notes.lower() or "kredi" in data.notes.lower()))):
                        try:
                            from app.modules.agents.engine import trigger_instant_signal_agents_async
                            trigger_instant_signal_agents_async(recent_sig.id)
                        except Exception:
                            pass
                    return {
                        "id": recent_sig.id,
                        "message": "Mevcut ziyaret oturumu güncellendi",
                        "intent_score": recent_sig.intent_score,
                        "is_heartbeat_only": is_new_generic_open,
                    }

        if is_heartbeat:
            return {"id": 0, "message": "Aktif oturum bulunamadı", "intent_score": 0, "is_heartbeat_only": True}

        signal = WebIntentSignal(
            source=data.source,
            search_query=data.search_query,
            target_model=data.target_model,
            target_campaign=data.target_campaign,
            company_name=data.company_name,
            city=data.city,
            district=data.district,
            phone=data.phone,
            ip_address=data.ip_address,
            page_url=data.page_url,
            referrer=data.referrer,
            duration_seconds=data.duration_seconds,
            scroll_depth=data.scroll_depth,
            intent_score=data.intent_score,
            intent_level=data.intent_level,
            matched_customer_id=data.matched_customer_id,
            notes=data.notes,
        )
        self.db.add(signal)
        self.db.commit()
        self.db.refresh(signal)

        # Sıcak sinyal (telefonlu, takaslı veya yüksek skorlu) gelince 15 dk beklemeden Emre+Kerem+Hakan'ı ANINDA tetikle
        if signal.phone or (signal.intent_score or 0) >= 85 or (signal.notes and "TRADEIN_PHOTOS_JSON" in signal.notes):
            try:
                from app.modules.agents.engine import trigger_instant_signal_agents_async
                trigger_instant_signal_agents_async(signal.id)
            except Exception:
                pass

        # Eğer müşteri ID veya telefon numarası iletildiyse
        # CRM müşterisiyle eşleştir veya otomatik olarak Lead (Aday Müşteri) olarak kaydet
        if data.matched_customer_id or (data.phone and len(data.phone.strip()) >= 7):
            try:
                from app.modules.auth.models import User
                from app.modules.crm.models import Customer, CustomerContact, CustomerInteraction
                from app.modules.vehicles.models import VehicleMaster, CustomerVehicleInterest

                rep = self.db.query(User).filter(User.role == "sales_rep").first()
                rep_id = rep.id if rep else 1

                comp_name = data.company_name or f"Mobil Ziyaretçi ({data.target_model or 'Ticari Araç'})"

                existing = None
                if data.matched_customer_id:
                    existing = self.db.query(Customer).filter(Customer.id == data.matched_customer_id).first()

                if not existing and (data.phone or comp_name):
                    existing = self.db.query(Customer).filter(
                        (Customer.phone == data.phone) |
                        (Customer.company_name == comp_name)
                    ).first()

                if not existing:
                    customer = Customer(
                        company_name=comp_name,
                        phone=data.phone,
                        city=data.city or "Samsun",
                        district=data.district,
                        sector="WhatsApp Durum / Akıllı Araç Seçici",
                        potential_level="very_high",
                        potential_score=98,
                        segment="A",
                        source="whatsapp_status_finder",
                        pipeline_stage="lead",
                        pipeline_note=f"WhatsApp Durum Seçicisi: {data.target_model or 'Daily'} | {data.target_campaign or 'Kuveyt Türk 6 Ay Ödemesiz'}",
                        is_active=True,
                        assigned_to_id=rep_id,
                    )
                    self.db.add(customer)
                    self.db.commit()
                    self.db.refresh(customer)

                    contact = CustomerContact(
                        customer_id=customer.id,
                        contact_name=comp_name,
                        phone=data.phone,
                        role="Firma Yetkilisi",
                        is_primary=True,
                    )
                    self.db.add(contact)
                else:
                    customer = existing
                    if not customer.pipeline_stage:
                        customer.pipeline_stage = "lead"
                    if not customer.pipeline_note:
                        customer.pipeline_note = f"Araç Seçici İlgisi: {data.target_model}"
                    self.db.add(customer)

                ci = CustomerInteraction(
                    customer_id=customer.id,
                    user_id=rep_id,
                    interaction_type="web",
                    notes=f"WhatsApp Durum Seçicisinden teklif talebi bıraktı: Model: {data.target_model}, Kampanya: {data.target_campaign}. Not: {data.notes or ''}",
                    created_at=datetime.now(timezone.utc),
                )
                self.db.add(ci)

                signal.matched_customer_id = customer.id
                signal.status = "converted"
                # cid'siz kişiye özel VIP linkten gelip numarasını bırakan ziyaretçi -> "inceledi"
                if is_personal_vip:
                    mark_vip_link_opened(self.db, customer.id)
                self.db.commit()
            except Exception as e:
                # Log error and continue
                print("Auto-lead creation error:", e)

        return {"id": signal.id, "message": "Niyet sinyali kaydedildi", "intent_score": signal.intent_score}

    def convert_intent_signal_to_lead(self, signal_id: int, user_id: int) -> dict:
        """Tespit edilen arama niyeti sinyalini CRM'e Lead (Aday Müşteri) olarak aktarır."""
        from app.modules.vehicles.models import VehicleMaster, CustomerVehicleInterest

        signal = self.db.query(WebIntentSignal).filter(WebIntentSignal.id == signal_id).first()
        if not signal:
            raise HTTPException(status_code=404, detail="Niyet sinyali bulunamadı")

        comp_name = signal.company_name or f"Google Ziyaretçisi ({signal.search_query or signal.target_model or 'Ticari Araç'})"
        
        # Müşteri zaten varsa eşleştir
        existing = None
        if signal.company_name:
            existing = self.db.query(Customer).filter(Customer.company_name.ilike(f"%{signal.company_name}%")).first()

        if existing:
            customer = existing
            customer.potential_score = max(customer.potential_score or 0, signal.intent_score)
            customer.pipeline_note = f"Google/Web Ziyareti: '{signal.search_query or signal.target_model}' incelendi ({signal.duration_seconds} sn)"
            self.db.add(customer)
        else:
            customer = Customer(
                company_name=comp_name,
                phone=signal.phone,
                city=signal.city or "Samsun",
                district=signal.district,
                sector="Lojistik / Ticari Taşımacılık (Web Ziyaretçisi)",
                sales_notes=f"Google Arama Terimi: '{signal.search_query}'. İncelediği Model: {signal.target_model}. Süre: {signal.duration_seconds} sn. Derinlik: %{signal.scroll_depth}.",
                potential_level=signal.intent_level,
                potential_score=signal.intent_score,
                segment="A" if signal.intent_score >= 90 else "B",
                source="google_search_intent",
                pipeline_stage="lead",
                pipeline_note=f"Google Aramasından Yakalandı: '{signal.search_query or signal.target_model}'",
                is_active=True,
                assigned_to_id=user_id,
            )
            self.db.add(customer)
            self.db.commit()
            self.db.refresh(customer)

            # Araç ilgisi ekle
            if signal.target_model:
                vm = self.db.query(VehicleMaster).filter(
                    (VehicleMaster.model_code.ilike(f"%{signal.target_model}%")) |
                    (VehicleMaster.vehicle_group.ilike(f"%{signal.target_model}%"))
                ).first()
                if vm:
                    vi = CustomerVehicleInterest(
                        customer_id=customer.id,
                        vehicle_id=vm.id,
                        interest_level="purchase_ready" if signal.intent_score >= 90 else "high",
                        purchase_timeframe="0_30_days",
                        estimated_quantity=1,
                        customer_note=f"Google araması '{signal.search_query}' üzerinden web sayfasında {signal.duration_seconds} sn inceleme yaptı.",
                        opportunity_status="open",
                        created_by=user_id,
                    )
                    self.db.add(vi)

        signal.matched_customer_id = customer.id
        signal.status = "converted"
        self.db.commit()

        return {
            "message": f"'{customer.company_name}' CRM Lead Havuzuna başarıyla aktarıldı!",
            "customer_id": customer.id,
            "pipeline_stage": customer.pipeline_stage,
        }

    def get_intent_stats(self) -> dict:
        """Dijital niyet ve arama istatistiklerini hesaplar."""
        total = self.db.query(WebIntentSignal).count()
        hot = self.db.query(WebIntentSignal).filter(WebIntentSignal.intent_level == "very_high").count()
        google = self.db.query(WebIntentSignal).filter(WebIntentSignal.source.in_(["google_search", "google_ads"])).count()
        whatsapp = self.db.query(WebIntentSignal).filter(WebIntentSignal.source == "whatsapp_link").count()
        
        avg_score_raw = self.db.query(func.avg(WebIntentSignal.intent_score)).scalar()
        avg_score = int(avg_score_raw) if avg_score_raw else 85

        # En çok aranan 5 terim
        queries_raw = (
            self.db.query(WebIntentSignal.search_query, func.count(WebIntentSignal.id))
            .filter(WebIntentSignal.search_query.isnot(None))
            .group_by(WebIntentSignal.search_query)
            .order_by(desc(func.count(WebIntentSignal.id)))
            .limit(5)
            .all()
        )
        top_queries = [{"query": q, "count": cnt} for q, cnt in queries_raw if q]

        # En çok incelenen modeller
        models_raw = (
            self.db.query(WebIntentSignal.target_model, func.count(WebIntentSignal.id))
            .filter(WebIntentSignal.target_model.isnot(None))
            .group_by(WebIntentSignal.target_model)
            .order_by(desc(func.count(WebIntentSignal.id)))
            .limit(5)
            .all()
        )
        top_models = [{"model": m, "count": cnt} for m, cnt in models_raw if m]

        # Lokasyon dağılımı
        loc_raw = (
            self.db.query(WebIntentSignal.city, WebIntentSignal.district, func.count(WebIntentSignal.id))
            .group_by(WebIntentSignal.city, WebIntentSignal.district)
            .order_by(desc(func.count(WebIntentSignal.id)))
            .limit(5)
            .all()
        )
        top_locations = [{"location": f"{d} / {c}" if d else c, "count": cnt} for c, d, cnt in loc_raw if c]

        return {
            "total_signals": total,
            "hot_leads_count": hot,
            "google_search_count": google,
            "whatsapp_campaign_count": whatsapp,
            "avg_intent_score": avg_score,
            "top_search_queries": top_queries,
            "top_target_models": top_models,
            "top_locations": top_locations,
        }


