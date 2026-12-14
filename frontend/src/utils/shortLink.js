// Müşteriye giden kısa portal linkleri:
//   /m/9650-k7xa-dke   müşteri 9650, doğrulama k7xa, gösterilecek araçlar/sektör dke
//   /b/kuveyt?s=...    banka linki
// Kod hesabı ve harfler backend/app/modules/crm/short_links.py ile birebir aynı olmalı.
const SEGMENTS = {
  d: ['groups', 'daily35_chassis'], v: ['groups', 'daily35_van'], k: ['groups', 'daily70'],
  e: ['groups', 'eurocargo'], s: ['groups', 'sway'], t: ['groups', 'tway'],
  1: ['sector', 'hafriyat_santiye'], 2: ['sector', 'gida_frigo'], 3: ['sector', 'kargo_dagitim'],
  4: ['sector', 'insaat_malzeme'], 5: ['sector', 'tarim_yem'], 6: ['sector', 'oto_kurtarma'],
  7: ['sector', 'agir_nakliye'], 8: ['sector', 'sanayi_imalat'],
};
const DEFAULT_REF = 'wa_ozel';

// "X (👑 WhatsApp Özel Müşteri Ziyaretçisi)" -> "X"
export function cleanCompanyName(name) {
  const raw = String(name || '').trim();
  return raw.replace(/\s*\([^)]*(?:WhatsApp|Ziyaretçi)[^)]*\)/gi, ' ').replace(/\s{2,}/g, ' ').trim() || raw;
}

const last10 = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
};

export function shortCode(cid, phone) {
  let h = 0x811c9dc5;
  for (const ch of `${cid}:${last10(phone)}`) {
    h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  }
  return (h % 36 ** 4).toString(36).padStart(4, '0');
}

const letterOf = (kind, value) =>
  Object.keys(SEGMENTS).find((k) => SEGMENTS[k][0] === kind && SEGMENTS[k][1] === value);

const sameText = (a, b) =>
  cleanCompanyName(a).toLocaleLowerCase('tr-TR') === cleanCompanyName(b).toLocaleLowerCase('tr-TR');

/**
 * Uzun portal linkini kısaltır. Müşteri kayıtlı değilse ya da telefonu yoksa link olduğu gibi kalır.
 * cust: CRM kaydı; linkteki firma/yetkili adı kayıttakinden farklıysa kısa linkte de taşınır.
 */
export function shortenPortalLink(link, cust = {}) {
  let url;
  try { url = new URL(link); } catch { return link; }
  if (url.pathname !== '/fiyat-listesi') return link;
  const q = url.searchParams;

  const bank = q.get('bank');
  if (bank && q.get('ref') === `banka_${bank}`) {
    q.delete('bank'); q.delete('ref');
    if (q.get('bbranch')) {
      q.delete('company');
      q.set('s', q.get('bbranch')); q.delete('bbranch');
    }
    if (q.get('phone')) { q.set('t', last10(q.get('phone'))); q.delete('phone'); }
    const rest = q.toString();
    return `${url.origin}/b/${bank}${rest ? `?${rest}` : ''}`;
  }

  const cid = q.get('cid');
  const phone = q.get('phone');
  if (!/^\d+$/.test(cid || '') || !last10(phone)) return link;

  const letters = [];
  const groups = (q.get('groups') || '').split(',').filter(Boolean).map((g) => letterOf('groups', g));
  if (groups.every(Boolean)) { letters.push(...groups); q.delete('groups'); }
  const sector = letterOf('sector', q.get('sector'));
  if (sector) { letters.push(sector); q.delete('sector'); }

  q.delete('cid'); q.delete('phone');
  if (!cust.company_name || sameText(q.get('company'), cust.company_name)) q.delete('company');
  if (q.get('name') && cust.primary_contact_name && sameText(q.get('name'), cust.primary_contact_name)) q.delete('name');
  if (q.get('ref') === DEFAULT_REF) q.delete('ref');
  const rest = q.toString();
  const seg = letters.length ? `-${letters.join('')}` : '';
  return `${url.origin}/m/${cid}-${shortCode(cid, phone)}${seg}${rest ? `?${rest}` : ''}`;
}

/** /m/... kodunu açar: { cid, code, params } ; params kayıt bulunamasa da geçerlidir. */
export function parseCustomerCode(token) {
  const m = /^(\d+)(?:-([0-9a-z]{4}))?(?:-([a-z0-9]+))?/i.exec(token || '');
  if (!m) return null;
  const params = { cid: m[1], ref: DEFAULT_REF };
  const groups = [];
  for (const ch of (m[3] || '').toLowerCase()) {
    const seg = SEGMENTS[ch];
    if (seg?.[0] === 'groups') groups.push(seg[1]);
    if (seg?.[0] === 'sector') params.sector = seg[1];
  }
  if (groups.length) params.groups = groups.join(',');
  return { cid: m[1], code: (m[2] || '').toLowerCase(), params };
}
