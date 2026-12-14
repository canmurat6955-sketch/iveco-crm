"""
Kaan — günlük müşteri bulucu.

Her gün Orta Karadeniz'de (Samsun, Ordu, Tokat, Amasya, Çorum, Sinop) ilçe ilçe, araç kullanan
sektörleri Google'da arar; CRM'de olanları, kapalı işletmeleri, telefonsuzları ve araç alıcısı
olmayanları eler; firmanın web sitesini okur, puanlar ve en iyi 30 adayı listeler.

Kurallar:
- Hiçbir bilgi uydurulmaz: ad, telefon, adres Google'dan; yetkili yalnızca firmanın kendi sitesinden.
- Günde en fazla MAX_QUERIES_PER_DAY ücretli sorgu (ayda 1.000 ücretsiz sınırının altında kalır).
- Aday, kullanıcı "Müşteri yap" demeden CRM müşterisi olmaz.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
import html as html_lib
import ipaddress
import json
import re
import socket
import threading
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import urljoin, urlparse

import httpx
from sqlalchemy import desc
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import settings
from app.modules.agents.models import AgentTask
from app.modules.crm.models import Customer, CustomerContact
from app.modules.crm.vip_outreach_service import (
    clean_phone_10,
    format_phone_tr,
    is_gsm_10,
    norm_city_tr,
    norm_company_strict,
    tr_ascii,
)
from app.modules.discovery.models import DiscoveredCompany

DAILY_TARGET = 30
MAX_QUERIES_PER_DAY = 30
MIN_QUERIES_PER_DAY = 12  # yedek dolu olsa bile her il günde ~2 kez taranır
MIN_SCORE = 50
MAX_PER_SECTOR = 7  # liste tek sektöre / tek ile yığılmasın (aday azsa sınır gevşer)
MAX_PER_CITY = 10
TASK_TYPE = "kaan_daily_leads"
STATUS_POOL = "pool"  # iyi aday ama bugünün 30'una girmedi; sonraki günlerde önce buradan alınır
SOURCE_TAG = "kaan_gunluk"

TERRITORY: Dict[str, List[str]] = {
    "Samsun": ["İlkadım", "Tekkeköy", "Atakum", "Bafra", "Çarşamba", "Canik", "Terme", "Vezirköprü", "Havza", "Kavak", "Ladik", "Alaçam"],
    "Ordu": ["Altınordu", "Ünye", "Fatsa", "Perşembe", "Gölköy", "Korgan", "Kumru", "Aybastı", "Ulubey"],
    "Tokat": ["Merkez", "Erbaa", "Turhal", "Niksar", "Zile", "Reşadiye"],
    "Çorum": ["Merkez", "Sungurlu", "Osmancık", "Alaca", "İskilip", "Kargı"],
    "Amasya": ["Merkez", "Merzifon", "Suluova", "Taşova", "Gümüşhacıköy"],
    "Sinop": ["Merkez", "Boyabat", "Gerze", "Ayancık", "Durağan"],
}

# words: ASCII'ye çevrilmiş adın içinde kelime başında aranır
SECTORS: List[Dict[str, Any]] = [
    {"key": "nakliye", "label": "Nakliye & Lojistik", "base": 52,
     "queries": ["nakliyat firması", "lojistik taşımacılık firması", "yük taşıma nakliye ambarı"],
     "words": ["nakliy", "lojistik", "tasimac", "tasiyici", "ambar", "kargo", "transport"],
     "vehicle": "Daily 70C / Eurocargo / S-Way çekici",
     "why": "İşi yük taşımak; aracı doğrudan gelir kaynağı"},
    {"key": "hafriyat", "label": "Hafriyat & Kum-Çakıl", "base": 54,
     "queries": ["hafriyat firması", "kum çakıl ocağı", "iş makinesi kiralama hafriyat"],
     "words": ["hafriyat", "is makin", "kum", "cakil", "tas ocagi", "maden", "mermer", "agrega", "kirma", "asfalt", "yikim", "kazi"],
     "vehicle": "T-Way damperli / Eurocargo damperli",
     "why": "Malzeme ve toprak taşımak için damperli araç kullanır"},
    {"key": "beton", "label": "Hazır Beton", "base": 54,
     "queries": ["hazır beton santrali", "beton parke büz imalatı", "beton firması"],
     "words": ["beton", "parke", "buz", "bims", "briket", "cimento"],
     "vehicle": "T-Way mikser / damperli",
     "why": "Mikser ve damperli araçla sevkiyat yapar"},
    {"key": "akaryakit", "label": "Akaryakıt & Tüp Dağıtım (ADR)", "base": 50,
     "queries": ["akaryakıt dağıtım tanker firması", "tüp gaz bayisi", "madeni yağ toptan"],
     "words": ["petrol", "akaryakit", "tup", "gaz", "lpg", "aygaz", "ipragaz", "tanker", "madeni yag", "madeni yaglar"],
     "vehicle": "ADR'li Eurocargo / Daily 70C",
     "why": "Yakıt veya tüp dağıtımı için ADR'li araca ihtiyaç duyar"},
    {"key": "gida", "label": "Gıda & İçecek Dağıtım", "base": 50,
     "queries": ["gıda toptancısı", "içecek su meşrubat toptan dağıtım", "un bakliyat toptan"],
     "words": ["gida", "mesrubat", "icecek", "su bayi", "toptan", "bakliyat", "un fabrika", "unlu mamul", "dagitim", "pazarlama", "cay", "seker", "kuruyemis"],
     "vehicle": "Daily 35C / Daily 70C kapalı kasa",
     "why": "Market ve bayilere her gün dağıtım yapar"},
    {"key": "soguk", "label": "Et, Süt, Balık & Soğuk Zincir", "base": 53,
     "queries": ["et entegre tesisi", "süt ürünleri mandıra", "balık su ürünleri toptan soğuk hava deposu"],
     "words": ["et entegre", "et ve et", "sut", "mandira", "peynir", "balik", "su urunleri", "soguk hava", "tavuk", "pilic", "yumurta", "dondurma", "mezbaha", "besi", "et urun"],
     "vehicle": "Daily 35C / 70C frigorifik",
     "why": "Ürünü bozulmadan taşımak için frigorifik araç gerekir"},
    {"key": "yapi", "label": "Yapı Malzemesi & Kereste", "base": 50,
     "queries": ["yapı malzemeleri toptan", "inşaat demiri satış", "kereste tomruk satış"],
     "words": ["yapi malzeme", "yapi market", "insaat malzeme", "demir", "kereste", "orman urun", "tomruk", "nalbur", "hirdavat", "tugla", "kiremit", "izolasyon", "boru", "cati"],
     "vehicle": "Daily 70C / Eurocargo açık kasa",
     "why": "Şantiyelere malzeme teslim eder"},
    {"key": "tarim", "label": "Yem, Tarım & Fındık", "base": 49,
     "queries": ["yem fabrikası yem satış", "tarım ürünleri zahire alım satım", "fındık alım satım fabrikası"],
     "words": ["yem", "tarim", "zahire", "hububat", "gubre", "findik", "celtik", "pirinc", "tohum", "fide", "sebze", "meyve", "narenciye", "ziraat", "hayvancilik"],
     "vehicle": "Daily 70C / Eurocargo ilaveli kasa",
     "why": "Ürünü tarladan depoya ve müşteriye taşır"},
    {"key": "kurtarma", "label": "Oto Kurtarma", "base": 54,
     "queries": ["oto kurtarma çekici", "yol yardım kurtarıcı", "ağır vasıta kurtarma"],
     "words": ["kurtar", "cekici", "yol yardim", "vinc"],
     "vehicle": "Daily 70C / Eurocargo kayar kasa",
     "why": "İşi tamamen çekici aracıyla yapar"},
    {"key": "insaat", "label": "İnşaat & Taahhüt", "base": 44,
     "queries": ["inşaat taahhüt firması", "altyapı yol yapım firması", "prefabrik çelik yapı firması"],
     "words": ["insaat", "taahhut", "altyapi", "prefabrik", "celik yapi", "yapi"],
     "vehicle": "Daily 70C / T-Way damperli",
     "why": "Şantiyeye malzeme ve ekipman taşır"},
    {"key": "imalat", "label": "Fabrika & İmalat", "base": 47,
     "queries": ["fabrika imalat sanayi", "mobilya imalatı fabrika", "plastik ambalaj metal imalat"],
     "words": ["fabrika", "imalat", "sanayi", "mobilya", "plastik", "ambalaj", "metal", "makina", "makine", "tekstil", "uretim", "pvc", "aluminyum", "cam", "kagit", "orme"],
     "vehicle": "Daily 70C / Eurocargo tenteli",
     "why": "Ürettiği malı kendi sevk eder"},
    {"key": "atik", "label": "Geri Dönüşüm & Hurda", "base": 49,
     "queries": ["geri dönüşüm firması", "hurda alım satım", "atık toplama vidanjör"],
     "words": ["geri donusum", "hurda", "atik", "vidanjor", "katı atik"],
     "vehicle": "Daily 70C / Eurocargo açık kasa",
     "why": "Malzemeyi sahadan kendi aracıyla toplar"},
]
SECTOR_BY_KEY = {s["key"]: s for s in SECTORS}

# Araç almayan ya da satış hedefi olmayan yerler (şube, kamu, rakip bayi, galeri, perakende)
EXCLUDE_WORDS = [
    "yurtici kargo", "aras kargo", "mng kargo", "surat kargo", "ptt", "ups", "dhl", "trendyol", "hepsijet", "sendeo", "kolay gelsin", "kargoist", "fedex",
    "a101", "bim", "sok market", "migros", "carrefour", "tarim kredi", "koctas", "bauhaus",
    "belediye", "mudurlug", "kaymakam", "valilig", "universite", "okul", "lisesi", "hastane", "dernegi", "odasi", "vakfi", "sendika", "cami",
    "oto galeri", "oto servis", "oto yikama", "yedek parca", "rent a car", "oto kiralama", "lastik", "ford", "mercedes", "iveco", "isuzu", "renault", "fiat", "otokar", "volvo", "scania", "temsa",
    "muhasebe", "mali musavir", "sigorta", "noter", "avukat", "kuafor", "eczane", "kafe", "cafe", "restoran", "lokanta", "kebap", "pide", "otel", "pansiyon",
    "opet", "shell", "petrol ofisi", "total energies", "dinlenme tesis", "taksi", "bufe", "bakkal", "kirtasiye",
    "yazilim", "reklam", "matbaa", "mimarlik", "tasarim", "peyzaj", "sarj istasyon", "elektrikli", "organize sanayi bolge", "sanayi sitesi", "kucuk sanayi", "kooperatifi baskan", "sube", "subesi", "bolge mudur",
]
# Tek başına iş koluysa elenir; "X Hafriyat İnşaat Turizm Ltd." gibi çok işli firmalarda elenmez
SOFT_EXCLUDE_WORDS = ["otomotiv", "turizm", "emlak", "otopark"]
EXCLUDE_TYPES = {
    "restaurant", "cafe", "bar", "lodging", "hotel", "school", "university", "hospital", "pharmacy", "bank", "atm", "mosque",
    "local_government_office", "city_hall", "police", "post_office", "car_dealer", "car_repair", "car_wash", "car_rental",
    "real_estate_agency", "insurance_agency", "accounting", "lawyer", "supermarket", "convenience_store", "shopping_mall",
    "hair_care", "gym", "park", "tourist_attraction", "bus_station", "gas_station", "taxi_stand", "bakery", "electric_vehicle_charging_station",
}
SOCIAL_HOSTS = ("facebook.", "instagram.", "twitter.", "x.com", "linkedin.", "youtube.", "wa.me", "whatsapp.", "google.", "goo.gl", "sahibinden.", "linktr.ee", "tiktok.", "g.page", "armut.")

FLEET_WORDS = ["araç filomuz", "araç filosu", "filomuz", "araç parkı", "öz mal", "özmal", "kendi araçlarımız", "araçlarımızla", "tır filosu", "kamyonlarımız"]
SHIP_WORDS = ["sevkiyat", "nakliye", "dağıtım ağı", "teslimat", "soğuk zincir", "frigorifik", "damperli", "kamyon", "tanker", "tırlarımız", "bayilerimize"]

FIELD_MASK = ",".join("places." + f for f in (
    "id", "displayName", "formattedAddress", "addressComponents", "nationalPhoneNumber", "websiteUri",
    "googleMapsUri", "businessStatus", "primaryType", "types", "userRatingCount", "rating", "location",
))

_LOCK = threading.Lock()
_STATE: Dict[str, Any] = {"running": False, "error": None}


# ── Yardımcılar ──────────────────────────────────────────────────────────────

def _tr_now() -> datetime:
    return datetime.utcnow() + timedelta(hours=3)


def _tr_day(dt: Optional[datetime] = None) -> str:
    return (dt or _tr_now()).strftime("%Y-%m-%d")


def _has_word(hay: str, words: List[str]) -> Optional[str]:
    """Kelime BAŞINDA eşleşme: 'un' -> 'un fabrika' yakalar, 'uzun' yakalamaz."""
    for w in words:
        if re.search(r"(?<![a-z0-9])" + re.escape(w), hay):
            return w
    return None


def _exact_word(hay: str, words: List[str]) -> Optional[str]:
    for w in words:
        if re.search(r"(?<![a-z0-9])" + re.escape(w) + (r"(?![a-z0-9])" if len(w) <= 5 else ""), hay):
            return w
    return None


def build_query_plan(cycle: int = 0) -> List[Dict[str, str]]:
    """İlçe x sektör listesi. Ardışık sorgular farklı il ve farklı sektöre denk gelir; her turda arama kelimesi değişir."""
    depth = max(len(v) for v in TERRITORY.values())
    places = [(c, d[i]) for i in range(depth) for c, d in TERRITORY.items() if i < len(d)]
    plan = []
    for r in range(len(SECTORS)):
        for pi, (city, district) in enumerate(places):
            s = SECTORS[(pi + r) % len(SECTORS)]
            phrase = s["queries"][cycle % len(s["queries"])]
            where = city if district == "Merkez" else f"{district} {city}"
            plan.append({"city": city, "district": district, "sector": s["key"], "text": f"{where} {phrase}"})
    return plan


def query_at(position: int) -> Dict[str, str]:
    size = len(SECTORS) * sum(len(v) for v in TERRITORY.values())
    return build_query_plan(position // size)[position % size]


def _component(place: Dict[str, Any], kind: str) -> Optional[str]:
    for c in place.get("addressComponents") or []:
        if kind in (c.get("types") or []):
            return c.get("longText")
    return None


def classify(name: str, searched: str) -> Tuple[Optional[str], bool]:
    """(sektör, adından doğrulandı mı). Aranan sektör önce denenir, sonra diğerleri."""
    n = tr_ascii(name)
    order = [SECTOR_BY_KEY[searched]] + [s for s in SECTORS if s["key"] != searched]
    for s in order:
        if _has_word(n, s["words"]):
            return s["key"], True
    return searched, False


def is_excluded(name: str, types: List[str], primary: Optional[str]) -> Optional[str]:
    n = tr_ascii(name)
    hit = _exact_word(n, EXCLUDE_WORDS)
    if not hit and not any(_has_word(n, s["words"]) for s in SECTORS):
        hit = _exact_word(n, SOFT_EXCLUDE_WORDS)
    if hit:
        return f"ad:{hit}"
    if primary in EXCLUDE_TYPES:
        return f"tür:{primary}"
    return None


# ── Web sitesi okuma ─────────────────────────────────────────────────────────

def _public_host(url: str) -> bool:
    """Yalnızca internete açık adresler: iç ağ / localhost adreslerine istek atılmaz."""
    p = urlparse(url)
    if p.scheme not in ("http", "https") or not p.hostname:
        return False
    try:
        infos = socket.getaddrinfo(p.hostname, p.port or (443 if p.scheme == "https" else 80), proto=socket.IPPROTO_TCP)
        return bool(infos) and all(ipaddress.ip_address(i[4][0]).is_global for i in infos)
    except Exception:
        return False


def _get_html(client: httpx.Client, url: str) -> Tuple[str, str]:
    for _ in range(4):
        if not _public_host(url):
            return "", url
        with client.stream("GET", url) as r:
            if r.is_redirect:
                url = urljoin(url, r.headers.get("location") or "")
                continue
            if r.status_code != 200 or "html" not in (r.headers.get("content-type") or "").lower():
                return "", url
            buf = b""
            for chunk in r.iter_bytes():
                buf += chunk
                if len(buf) > 600_000:
                    break
            return buf.decode(r.encoding or "utf-8", errors="replace"), url
    return "", url


def _visible_text(raw: str) -> str:
    raw = re.sub(r"(?is)<(script|style|noscript|svg)[^>]*>.*?</\1>", " ", raw)
    raw = re.sub(r"(?i)<(br|/p|/div|/li|/h\d|/td|/tr|/span|/strong)[^>]*>", "\n", raw)
    txt = html_lib.unescape(re.sub(r"<[^>]+>", " ", raw))
    return re.sub(r"[ \t\xa0]+", " ", txt)


_ROLE = r"(?:Şirket Sahibi|Firma Sahibi|Firma Yetkilisi|Yetkili Kişi|Şirket Müdürü|Genel Müdür|Kurucu Ortak|Kurucumuz|Kurucusu|Kurucu|Yönetim Kurulu Başkanı|İşletme Sahibi|Yetkili)"
_NAME = r"((?:[A-ZÇĞİÖŞÜ][a-zçğıöşü]{1,14}|[A-ZÇĞİÖŞÜ]{2,15})(?:[ ](?:[A-ZÇĞİÖŞÜ][a-zçğıöşü]{1,14}|[A-ZÇĞİÖŞÜ]{2,15})){1,2})"
_CONTACT_RES = [
    re.compile(_ROLE + r"[ ]*[:\-–][ ]*\n?[ ]*" + _NAME + r"(?=[ ]*(?:\n|$|[,.;|(\-–]))"),
    re.compile(r"(?:^|\n)[ ]*" + _NAME + r"[ ]*(?:\n[ ]*|[ ]*[,\-–(][ ]*)" + _ROLE + r"(?![a-zçğıöşü])"),
]
_NOT_NAME = [
    "hizmet", "iletisim", "hakkimizda", "firma", "sirket", "nakliy", "lojistik", "insaat", "ticaret", "sanayi", "limited", "ltd", "turkiye",
    "samsun", "ordu", "tokat", "amasya", "corum", "sinop", "genel", "mudur", "yonetim", "kurul", "baskan", "adres", "telefon", "servis", "bayi",
    "gida", "beton", "kalite", "misyon", "vizyon", "anasayfa", "ana sayfa", "kurumsal", "urun", "proje", "bolge", "satis", "destek", "musteri",
    "yetkili", "kurucu", "ortak", "sahibi", "mesaj", "devam", "tum", "bize", "haber", "referans", "galeri", "kvkk", "gizlilik", "politika", "cerez",
    "sayin", "teknik", "merkez", "sube", "fabrika", "tarim", "petrol", "grup", "holding", "a.s", "cad", "sok", "mah", "pazarlama", "uretim", "egitim",
]


def extract_contact(text: str) -> Optional[str]:
    for rx in _CONTACT_RES:
        for m in rx.finditer(text):
            name = re.sub(r"\s+", " ", m.group(1)).strip()
            if not _has_word(tr_ascii(name), _NOT_NAME):
                return name
    return None


def read_website(url: Optional[str]) -> Dict[str, Any]:
    out: Dict[str, Any] = {"ok": False, "fleet": None, "ship": [], "contact": None, "email": None, "text": ""}
    host = (urlparse(url or "").hostname or "").lower()
    if not host or any(s in host + "." for s in SOCIAL_HOSTS):
        return out
    try:
        headers = {"User-Agent": "Mozilla/5.0 (compatible; CRM-lead-check/1.0)", "Accept-Language": "tr-TR,tr;q=0.9"}
        with httpx.Client(timeout=httpx.Timeout(6.0, connect=4.0), headers=headers, follow_redirects=False, verify=False) as cl:
            raw, final = _get_html(cl, url)
            if not raw:
                return out
            pages = [raw]
            base_host = urlparse(final).hostname
            subs: List[str] = []
            for m in re.finditer(r"""(?is)<a[^>]+href=["']([^"'#]+)["'][^>]*>(.*?)</a>""", raw):
                label = tr_ascii(re.sub(r"<[^>]+>", " ", m.group(2)) + " " + m.group(1))
                if any(k in label for k in ("iletisim", "hakkimizda", "kurumsal", "contact", "about")):
                    full = urljoin(final, html_lib.unescape(m.group(1)))
                    if urlparse(full).hostname == base_host and full != final and full not in subs:
                        subs.append(full)
            for s in subs[:2]:
                try:
                    pages.append(_get_html(cl, s)[0])
                except Exception:
                    pass
        text = "\n".join(_visible_text(p) for p in pages if p)
        low = text.replace("İ", "i").replace("I", "ı").lower()
        out.update(ok=len(text) > 150, text=low[:60000])
        out["fleet"] = next((w for w in FLEET_WORDS if w in low), None)
        out["ship"] = [w for w in SHIP_WORDS if w in low][:4]
        out["contact"] = extract_contact(text)
        mails = re.findall(r"[\w.+-]+@[\w-]+\.[\w.-]+", text)
        out["email"] = next((m.strip(".") for m in mails if not re.search(r"\.(png|jpg|webp|svg)$|example|domain|sentry|wix", m, re.I)), None)
    except Exception:
        pass
    return out


# ── Puanlama ─────────────────────────────────────────────────────────────────

_CORP_RE = re.compile(r"(?<![a-z])(ltd|limited|a\.?s\.?|anonim|san\.?|sanayi ve ticaret|tic\.?|holding|grup|group)(?![a-z])")


def score_lead(c: Dict[str, Any], site: Dict[str, Any]) -> Tuple[int, List[str]]:
    """Puan ve gerekçeler; her gerekçe Google'da ya da firmanın sitesinde görülen bir bilgiye dayanır."""
    s = SECTOR_BY_KEY[c["sector_key"]]
    score, why = s["base"], [s["why"]]
    if is_gsm_10(c["phone10"]):
        score += 10
    if "evden eve" in tr_ascii(c["company_name"]):
        score -= 8  # ev taşıma: genelde tek araçlık küçük işletme
    if _CORP_RE.search(tr_ascii(c["company_name"])):
        score += 8
        why.append("Şirket yapısında (Ltd./A.Ş.), fatura ve KDV avantajı kullanabilir")
    n = int(c.get("review_count") or 0)
    if n >= 20:
        score += 8
        why.append(f"Google'da {n} yorumla aktif işletme")
    elif n >= 5:
        score += 5
        why.append(f"Google'da {n} yorum var")
    if site.get("ok"):
        score += 4
    if site.get("fleet"):
        score += 14
        why.append(f"Sitesinde “{site['fleet']}” ifadesi var")
    elif site.get("ship"):
        score += 6
        why.append(f"Sitesinde “{', '.join(site['ship'][:2])}” geçiyor")
    if not c["name_match"]:
        score -= 12
    return max(0, min(100, score)), why


# ── Mükerrer kontrolü ────────────────────────────────────────────────────────

def _domain(url: Optional[str]) -> str:
    host = (urlparse(url if "//" in (url or "") else f"http://{url or ''}").hostname or "").lower()
    host = host[4:] if host.startswith("www.") else host
    return "" if any(s in host + "." for s in SOCIAL_HOSTS) else host


class KnownIndex:
    """CRM'deki ve daha önce bulunmuş firmalar: telefon, Google kimliği, site, il içinde ad."""

    def __init__(self, db: Session):
        self.phones: Set[str] = set()
        self.place_ids: Set[str] = set()
        self.domains: Set[str] = set()
        self.names: Set[Tuple[str, str]] = set()
        for name, p1, p2, city, web, pid in db.query(
            Customer.company_name, Customer.phone, Customer.landline_phone, Customer.city, Customer.website, Customer.google_place_id
        ).all():
            self.add(name, city, [p1, p2], web, pid)
        for (p,) in db.query(CustomerContact.phone).filter(CustomerContact.phone.isnot(None)).all():
            self.add(None, None, [p], None, None)
        for name, p, city, web, raw in db.query(
            DiscoveredCompany.company_name, DiscoveredCompany.phone, DiscoveredCompany.city, DiscoveredCompany.website, DiscoveredCompany.raw_data
        ).all():
            self.add(name, city, [p], web, raw.get("google_place_id") if isinstance(raw, dict) else None)

    def add(self, name, city, phones, web, pid) -> None:
        for p in phones:
            # Bir hücrede birden çok numara olabilir
            for part in re.split(r"[/,;|\n]|\s-\s", str(p or "")):
                d = clean_phone_10(part)
                if d:
                    self.phones.add(d)
        if pid:
            self.place_ids.add(pid)
        if web and _domain(web):
            self.domains.add(_domain(web))
        key = norm_company_strict(name) if name else ""
        if len(key) >= 4:
            self.names.add((norm_city_tr(city or ""), key))

    def has(self, c: Dict[str, Any]) -> bool:
        key = norm_company_strict(c["company_name"])
        return (
            c["phone10"] in self.phones
            or c["google_place_id"] in self.place_ids
            or bool(_domain(c.get("website")) and _domain(c.get("website")) in self.domains)
            or (c["city"], key) in self.names
            or ("", key) in self.names
        )


# ── Google araması ───────────────────────────────────────────────────────────

def search_places(client: httpx.Client, text: str) -> List[Dict[str, Any]]:
    r = client.post(
        "https://places.googleapis.com/v1/places:searchText",
        headers={"X-Goog-Api-Key": settings.GOOGLE_MAPS_API_KEY.strip(), "X-Goog-FieldMask": FIELD_MASK},
        json={"textQuery": text, "languageCode": "tr", "regionCode": "TR", "pageSize": 20},
    )
    if r.status_code != 200:
        from app.modules.agents.tool_registry import _humanize_places_error
        raise RuntimeError(f"Google araması yanıt vermedi (HTTP {r.status_code}): {_humanize_places_error(r.text[:300])}")
    return r.json().get("places") or []


def to_candidate(pl: Dict[str, Any], q: Dict[str, str]) -> Tuple[Optional[Dict[str, Any]], str]:
    name = ((pl.get("displayName") or {}).get("text") or "").strip()
    if not name:
        return None, "adsız"
    if (pl.get("businessStatus") or "OPERATIONAL") != "OPERATIONAL":
        return None, "kapalı"
    city = norm_city_tr(_component(pl, "administrative_area_level_1") or "")
    if city not in TERRITORY:
        return None, "bölge dışı"
    phone10 = clean_phone_10(pl.get("nationalPhoneNumber"))
    if not phone10 or phone10[:3] in ("444", "850", "800"):
        return None, "telefonsuz"
    if is_excluded(name, pl.get("types") or [], pl.get("primaryType")):
        return None, "hedef değil"
    sector, matched = classify(name, q["sector"])
    loc = pl.get("location") or {}
    return {
        "company_name": name[:490],
        "city": city,
        "district": re.sub(r"^\S+ Merkez$", "Merkez", _component(pl, "administrative_area_level_2") or "") or None,
        "address": pl.get("formattedAddress"),
        "phone10": phone10,
        "website": (pl.get("websiteUri") or "")[:490] or None,
        "google_place_id": pl.get("id"),
        "google_maps_url": pl.get("googleMapsUri"),
        "review_count": pl.get("userRatingCount") or 0,
        "rating": pl.get("rating"),
        "latitude": loc.get("latitude"),
        "longitude": loc.get("longitude"),
        "sector_key": sector,
        "name_match": matched,
        "query": q["text"],
    }, "ok"


# ── Günlük çalışma ───────────────────────────────────────────────────────────

def _load(raw: Optional[str]) -> Dict[str, Any]:
    try:
        return json.loads(raw or "{}") or {}
    except Exception:
        return {}


def _today_task(db: Session) -> Optional[AgentTask]:
    return (
        db.query(AgentTask)
        .filter(AgentTask.task_type == TASK_TYPE, AgentTask.idempotency_key == f"kaan:{_tr_day()}")
        .order_by(desc(AgentTask.id))
        .first()
    )


def _next_position(db: Session) -> int:
    last = db.query(AgentTask.payload_json).filter(AgentTask.task_type == TASK_TYPE).order_by(desc(AgentTask.id)).first()
    return int(_load(last[0]).get("next_position") or 0) if last else 0


def _is_today(row: DiscoveredCompany) -> bool:
    return (row.enrichment_details or {}).get("lead_day") == _tr_day()


def _todays_leads(db: Session) -> List[DiscoveredCompany]:
    since = datetime.utcnow() - timedelta(hours=30)
    rows = db.query(DiscoveredCompany).filter(DiscoveredCompany.discovered_at >= since, DiscoveredCompany.status != STATUS_POOL).all()
    return [r for r in rows if _is_today(r)]


def _pick_from_pool(db: Session, limit: int, already: List[DiscoveredCompany]) -> List[DiscoveredCompany]:
    """Yedekten en yüksek puanlıları il ve sektöre dağıtarak seçer; bu arada CRM'e eklenmiş olanları ayıklar."""
    rows = (
        db.query(DiscoveredCompany)
        .filter(DiscoveredCompany.status == STATUS_POOL)
        .order_by(desc(DiscoveredCompany.enrichment_score), DiscoveredCompany.id)
        .limit(400)
        .all()
    )
    if not rows or limit <= 0:
        return []
    phones: Set[str] = set()
    for p1, p2 in db.query(Customer.phone, Customer.landline_phone).all():
        phones.update(x for x in (clean_phone_10(p1), clean_phone_10(p2)) if x)
    good = []
    for r in rows:
        if clean_phone_10(r.phone) in phones:
            r.status = "matched"
        else:
            good.append(r)
    by_sector: Dict[Any, int] = {}
    by_city: Dict[Any, int] = {}
    for r in already:
        by_sector[r.sector] = by_sector.get(r.sector, 0) + 1
        by_city[r.city] = by_city.get(r.city, 0) + 1
    chosen, rest = [], []
    for r in good:
        if len(chosen) < limit and by_sector.get(r.sector, 0) < MAX_PER_SECTOR and by_city.get(r.city, 0) < MAX_PER_CITY:
            chosen.append(r)
            by_sector[r.sector] = by_sector.get(r.sector, 0) + 1
            by_city[r.city] = by_city.get(r.city, 0) + 1
        else:
            rest.append(r)
    return chosen + rest[: limit - len(chosen)]


def run_daily(db: Session, target: int = DAILY_TARGET, max_queries: int = MAX_QUERIES_PER_DAY) -> Dict[str, Any]:
    """Bugünün listesini `target` adaya tamamlar. Aynı gün yeniden çalışırsa kaldığı yerden devam eder."""
    t0 = datetime.utcnow()
    task = _today_task(db)
    if task is None:
        task = AgentTask(
            agent_key="kaan", target_agent_key="can_murat", task_type=TASK_TYPE, priority="high",
            idempotency_key=f"kaan:{_tr_day()}", title=f"Günün müşteri adayları — {_tr_now().strftime('%d.%m.%Y')}",
            payload_json=json.dumps({"next_position": _next_position(db), "queries": 0, "searched": [], "stats": {}}, ensure_ascii=False),
        )
        db.add(task)
    task.status, task.started_at, task.error_message = "RUNNING", t0, None
    db.commit()

    pl = _load(task.payload_json)
    stats: Dict[str, int] = pl.get("stats") or {}
    today = len(_todays_leads(db))
    known = KnownIndex(db)
    error: Optional[str] = None

    def save() -> None:
        pl["stats"] = stats
        task.payload_json = json.dumps(pl, ensure_ascii=False)
        db.commit()

    def pool_count() -> int:
        return db.query(DiscoveredCompany.id).filter(DiscoveredCompany.status == STATUS_POOL).count()

    with httpx.Client(timeout=15.0) as client:
        # Seçenek olsun diye hedefin biraz üstünde aday toplanır; artanlar yarına kalır
        while (today + pool_count() < target + 10 or int(pl["queries"]) < MIN_QUERIES_PER_DAY) and int(pl["queries"]) < max_queries:
            batch = []
            for _ in range(min(5, max_queries - int(pl["queries"]))):
                q = query_at(int(pl["next_position"]))
                # Sayaç sorgudan ÖNCE yazılır: süreç yarıda kesilse bile günlük sınır aşılmaz
                pl["next_position"] += 1
                pl["queries"] += 1
                save()
                try:
                    places = search_places(client, q["text"])
                except Exception as exc:
                    error = str(exc)[:300]
                    break
                pl["searched"].append(f"{q['text']} ({len(places)})")
                stats["bulunan"] = stats.get("bulunan", 0) + len(places)
                for p in places:
                    c, why = to_candidate(p, q)
                    if c and known.has(c):
                        c, why = None, "zaten kayıtlı"
                    if not c:
                        stats[why] = stats.get(why, 0) + 1
                        continue
                    known.add(c["company_name"], c["city"], [c["phone10"]], c["website"], c["google_place_id"])
                    batch.append(c)
            if batch:
                with ThreadPoolExecutor(max_workers=8) as ex:
                    sites = list(ex.map(lambda c: read_website(c["website"]), batch))
                for c, site in zip(batch, sites):
                    if not c["name_match"]:
                        # Ad iş kolunu söylemiyorsa firmanın sitesi söylemeli
                        words = [w for w in SECTOR_BY_KEY[c["sector_key"]]["words"] if len(w) > 3]
                        c["name_match"] = bool(site["ok"] and len([w for w in words if _has_word(tr_ascii(site["text"]), [w])]) >= 2)
                        if not c["name_match"]:
                            stats["iş kolu belirsiz"] = stats.get("iş kolu belirsiz", 0) + 1
                            continue
                    score, why = score_lead(c, site)
                    if score < MIN_SCORE:
                        stats["düşük puan"] = stats.get("düşük puan", 0) + 1
                        continue
                    s = SECTOR_BY_KEY[c["sector_key"]]
                    db.add(DiscoveredCompany(
                        company_name=c["company_name"], city=c["city"], district=(c["district"] or "")[:95] or None,
                        sector=s["label"], phone=format_phone_tr(c["phone10"]), website=c["website"],
                        activity_description=f"{s['label']}. {'. '.join(why)}. Uygun araç: {s['vehicle']}",
                        contact_info=site.get("contact"),
                        raw_data={k: c[k] for k in ("google_place_id", "google_maps_url", "address", "latitude", "longitude", "rating", "review_count", "query")}
                        | {"email": site.get("email"), "source": SOURCE_TAG},
                        status=STATUS_POOL, enrichment_score=score,
                        enrichment_details={"reasons": why, "vehicle": s["vehicle"], "sector_key": s["key"]},
                    ))
                    stats["uygun"] = stats.get("uygun", 0) + 1
            save()
            if error:
                break

    picked = _pick_from_pool(db, max(0, target - today), _todays_leads(db))
    for r in picked:
        r.status = "new"
        r.discovered_at = datetime.utcnow()
        r.enrichment_details = {**(r.enrichment_details or {}), "lead_day": _tr_day()}
        flag_modified(r, "enrichment_details")
    total = today + len(picked)

    cities: Dict[str, int] = {}
    db.flush()
    for r in _todays_leads(db):
        cities[r.city] = cities.get(r.city, 0) + 1
    by_city = ", ".join(f"{c} {n}" for c, n in sorted(cities.items(), key=lambda x: -x[1]))
    if total:
        task.summary = f"{total} yeni aday hazır ({by_city}). {pl['queries']} Google araması yapıldı, {stats.get('zaten kayıtlı', 0)} firma zaten kayıtlıydı."
    else:
        task.summary = error or "Bugün uygun yeni firma bulunamadı."
    task.status = "FAILED" if (error and not total) else "COMPLETED"
    task.error_message = error
    task.model_id = "deterministic"
    task.evidence_json = json.dumps([f"Google Haritalar: {s}" for s in pl["searched"]], ensure_ascii=False)
    task.duration_ms = int((datetime.utcnow() - t0).total_seconds() * 1000)
    task.resolved_at = datetime.utcnow()
    save()

    if picked:
        from app.modules.agents.engine import _notify_safe
        _notify_safe(
            db, title=f"Kaan {total} yeni müşteri adayı buldu", message=by_city or "Liste hazır",
            notification_type="agent_alert", url="/discovery?tab=kaan",
            related_entity_type="agent_task", related_entity_id=task.id, tag="kaan-daily",
        )
        db.commit()
    return {"task_id": task.id, "total": total, "added": len(picked), "queries": pl["queries"], "stats": stats, "error": error}


# ── Arka planda başlatma ─────────────────────────────────────────────────────

def is_running() -> bool:
    return bool(_STATE["running"])


def interrupted_today(db: Session) -> bool:
    """Sunucu yeniden başladığı için yarıda kalan bugünkü tarama var mı?"""
    t = _today_task(db)
    return bool(t and t.status == "RUNNING" and not is_running())


def _worker() -> None:
    from app.core.database import SessionLocal
    db = SessionLocal()
    try:
        run_daily(db)
        _STATE["error"] = None
    except Exception as exc:
        db.rollback()
        _STATE["error"] = str(exc)[:200]
        print(f"[Kaan] Hata: {exc}")
        try:
            t = _today_task(db)
            if t:
                t.status, t.error_message = "FAILED", str(exc)[:500]
                db.commit()
        except Exception:
            db.rollback()
    finally:
        db.close()
        with _LOCK:
            _STATE["running"] = False


def start_background() -> bool:
    """Taramayı ayrı iş parçacığında başlatır (site okuma bir dakikayı bulabilir). Zaten çalışıyorsa False."""
    with _LOCK:
        if _STATE["running"]:
            return False
        _STATE["running"] = True
    threading.Thread(target=_worker, daemon=True).start()
    return True


def convert_lead(db: Session, lead_id: int) -> Dict[str, Any]:
    """Adayı tüm bilgileriyle CRM müşterisi yapar. Aynı telefon CRM'de varsa yeni kayıt açmaz, mevcut müşteriye bağlar."""
    r = db.query(DiscoveredCompany).filter(DiscoveredCompany.id == lead_id).first()
    if not r or (r.raw_data or {}).get("source") != SOURCE_TAG:
        return {"error": "Aday bulunamadı"}
    if r.matched_customer_id:
        return {"customer_id": r.matched_customer_id, "existing": True}
    raw, det, d10 = r.raw_data or {}, r.enrichment_details or {}, clean_phone_10(r.phone)
    existing = next((
        cid for cid, p1, p2 in db.query(Customer.id, Customer.phone, Customer.landline_phone).filter(Customer.is_active == True).all()
        if d10 and d10 in (clean_phone_10(p1), clean_phone_10(p2))
    ), None)
    cid = existing
    if not cid:
        score = int(r.enrichment_score or 0)
        cust = Customer(
            company_name=r.company_name, city=r.city, district=r.district, address=raw.get("address"),
            phone=r.phone, landline_phone=None if is_gsm_10(d10) else r.phone, email=raw.get("email"), website=r.website,
            sector=r.sector, sales_notes=f"[Kaan] {r.activity_description or ''}",
            potential_score=score, potential_level="very_high" if score >= 75 else "high" if score >= 55 else "medium",
            google_place_id=raw.get("google_place_id"), google_formatted_address=raw.get("address"),
            google_maps_url=raw.get("google_maps_url"), latitude=raw.get("latitude"), longitude=raw.get("longitude"),
            source="kaan_ai_discovery", is_active=True,
        )
        db.add(cust)
        db.flush()
        cid = cust.id
        if r.contact_info:
            db.add(CustomerContact(customer_id=cid, contact_name=r.contact_info[:190], role="Yetkili", phone=r.phone, notes="Firmanın web sitesinden alındı", is_primary=True))
    r.status, r.matched_customer_id, r.processed_at = "converted", cid, datetime.utcnow()
    db.commit()
    return {"customer_id": cid, "existing": bool(existing), "vehicle": det.get("vehicle")}


# ── Ekran için liste ─────────────────────────────────────────────────────────

def list_leads(db: Session, days: int = 7) -> Dict[str, Any]:
    since = datetime.utcnow() - timedelta(days=days)
    rows = (
        db.query(DiscoveredCompany)
        .filter(DiscoveredCompany.discovered_at >= since, DiscoveredCompany.status.in_(("new", "converted", "rejected")))
        .order_by(desc(DiscoveredCompany.enrichment_score), DiscoveredCompany.id)
        .all()
    )
    items = []
    for r in rows:
        raw, det = r.raw_data or {}, r.enrichment_details or {}
        if raw.get("source") != SOURCE_TAG or not det.get("lead_day"):
            continue
        items.append({
            "id": r.id, "day": det["lead_day"], "company_name": r.company_name, "city": r.city, "district": r.district,
            "sector": r.sector, "phone": r.phone, "is_gsm": is_gsm_10(clean_phone_10(r.phone)), "website": r.website,
            "contact_name": r.contact_info, "email": raw.get("email"), "address": raw.get("address"),
            "maps_url": raw.get("google_maps_url"), "rating": raw.get("rating"), "review_count": raw.get("review_count"),
            "score": r.enrichment_score, "reasons": det.get("reasons") or [], "vehicle": det.get("vehicle"),
            "status": r.status, "customer_id": r.matched_customer_id,
        })
    t = _today_task(db)
    return {
        "today": _tr_day(), "target": DAILY_TARGET, "running": is_running(),
        "summary": t.summary if t else None, "error": (t.error_message if t else None) or _STATE["error"],
        "queries_today": int(_load(t.payload_json).get("queries") or 0) if t else 0, "query_limit": MAX_QUERIES_PER_DAY,
        "pool": db.query(DiscoveredCompany.id).filter(DiscoveredCompany.status == STATUS_POOL).count(),
        "items": items,
    }
