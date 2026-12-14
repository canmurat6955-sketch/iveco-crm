"""
Müşteriye giden ajan mesajlarındaki portal linkleri: güncel adres, temiz firma adı.
Onay kutusunda bekleyen eski mesajlar da gösterilirken buradan geçer (kayıt değiştirilmez).
"""
import re
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlsplit

from app.core.config import settings
from app.modules.crm.short_links import clean_link_name, short_customer_path

OLD_PORTAL_ORIGINS = ("https://iveco-crm.onrender.com", "https://iveco-fiyat-listesi.vercel.app")

_PARTICIPATION_RE = re.compile(r"kuveyt|albaraka|vak[ıi]f kat[ıi]l[ıi]m", re.IGNORECASE)
_ZERO_RATE_RE = re.compile(r"%0 faiz\b", re.IGNORECASE)


def participation_wording(text: str, company_name: Any) -> str:
    """Katılım bankasına giden metinde faiz değil kâr payı yazılır."""
    if text and _PARTICIPATION_RE.search(str(company_name or "")):
        return _ZERO_RATE_RE.sub("%0 kâr payı", text)
    return text


def _origin() -> str:
    return settings.PUBLIC_ORIGIN.rstrip("/")


_LINK_RE = re.compile(
    "(?:" + "|".join(re.escape(o) for o in dict.fromkeys((*OLD_PORTAL_ORIGINS, _origin()))) + r")/(?:fiyat-listesi|p/|m/|b/)[^\s<>\"'*]*"
)


def _refresh_link(match: "re.Match") -> str:
    url = match.group(0)
    link = url.rstrip(".,;:!?)")
    tail = url[len(link):]
    parts = urlsplit(link)
    params = dict(parse_qsl(parts.query))
    for key in ("company", "name"):
        if key in params:
            params[key] = clean_link_name(params[key])
    if params.get("name") and params.get("name") == params.get("company"):
        params.pop("name")
    short = short_customer_path(params) if parts.path == "/fiyat-listesi" else None
    if short:
        return f"{_origin()}{short}{tail}"
    query = urlencode(params)
    return f"{_origin()}{parts.path}{'?' + query if query else ''}{tail}"


_ANY_URL_RE = re.compile(r"https?://[^\s<>\"'*]*")


def ensure_message_link(message: Any, vip_link: Any) -> Any:
    """Yapay zeka linki kesmiş ya da değiştirmişse mesaja paketteki tam linki koyar."""
    if not (isinstance(message, str) and message.strip() and vip_link):
        return message

    def fix(match: "re.Match") -> str:
        url = match.group(0)
        # Adresin ortasında kesilmiş link de ("https://iveco-crm.onr") portal linkidir
        cut = any(f"{o}/fiyat-listesi".startswith(url) for o in (*OLD_PORTAL_ORIGINS, _origin()))
        if not cut and not (_LINK_RE.match(url) and "/p/" not in url):
            return url
        return vip_link + url[len(url.rstrip(".,;:!?)")):]

    fixed = _ANY_URL_RE.sub(fix, message)
    return fixed if vip_link in fixed else f"{message.rstrip()}\n\n{vip_link}"


def refresh_customer_links(value: Any) -> Any:
    """Metin, liste ya da sözlük içindeki tüm portal linklerini günceller."""
    if isinstance(value, str):
        return _LINK_RE.sub(_refresh_link, value) if "://" in value else value
    if isinstance(value, list):
        return [refresh_customer_links(v) for v in value]
    if isinstance(value, dict):
        return {k: refresh_customer_links(v) for k, v in value.items()}
    return value
