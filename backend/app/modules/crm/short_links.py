"""
Müşteriye giden kısa portal linkleri: /m/<müşteri no>-<doğrulama>-<araç/sektör harfleri>
Kod hesabı ve harfler frontend/src/utils/shortLink.js ile birebir aynı olmalı.
Doğrulama kodu telefondan üretilir: numarayı değiştiren başka müşterinin adını göremez.
"""
import re
from typing import Any, Dict, Optional
from urllib.parse import urlencode

_LETTERS = {
    "daily35_chassis": "d", "daily35_van": "v", "daily70": "k", "eurocargo": "e", "sway": "s", "tway": "t",
}
_SECTORS = {
    "hafriyat_santiye": "1", "gida_frigo": "2", "kargo_dagitim": "3", "insaat_malzeme": "4",
    "tarim_yem": "5", "oto_kurtarma": "6", "agir_nakliye": "7", "sanayi_imalat": "8",
}
DEFAULT_REF = "wa_ozel"
_B36 = "0123456789abcdefghijklmnopqrstuvwxyz"


# "MOBS MOBİLYA (👑 WhatsApp Özel Müşteri Ziyaretçisi)" -> "MOBS MOBİLYA"
_CHANNEL_SUFFIX_RE = re.compile(r"\s*\([^)]*(?:WhatsApp|Ziyaretçi)[^)]*\)", re.IGNORECASE)


def clean_link_name(name: Any) -> str:
    raw = str(name or "").strip()
    return re.sub(r"\s{2,}", " ", _CHANNEL_SUFFIX_RE.sub(" ", raw)).strip() or raw


def _last10(phone: Any) -> str:
    digits = re.sub(r"\D", "", str(phone or ""))
    return digits[-10:] if len(digits) >= 10 else ""


def short_code(cid: Any, phone: Any) -> str:
    h = 0x811C9DC5
    for ch in f"{cid}:{_last10(phone)}":
        h = ((h ^ ord(ch)) * 0x01000193) & 0xFFFFFFFF
    h %= 36 ** 4
    out = ""
    for _ in range(4):
        h, r = divmod(h, 36)
        out = _B36[r] + out
    return out


def short_customer_path(params: Dict[str, str]) -> Optional[str]:
    """Uzun linkin parametrelerinden kısa yolu üretir; müşteri no ya da telefon yoksa None."""
    q = dict(params)
    cid, phone = q.pop("cid", ""), q.pop("phone", "")
    if not str(cid).isdigit() or not _last10(phone):
        return None
    # Firma ve yetkili adı link açılırken müşteri kaydından okunur
    q.pop("company", None)
    q.pop("name", None)
    letters = ""
    groups = [g for g in q.get("groups", "").split(",") if g]
    if all(g in _LETTERS for g in groups):
        letters += "".join(_LETTERS[g] for g in groups)
        q.pop("groups", None)
    if q.get("sector") in _SECTORS:
        letters += _SECTORS[q.pop("sector")]
    if q.get("ref") == DEFAULT_REF:
        q.pop("ref")
    path = f"/m/{cid}-{short_code(cid, phone)}{'-' + letters if letters else ''}"
    return f"{path}?{urlencode(q)}" if q else path
