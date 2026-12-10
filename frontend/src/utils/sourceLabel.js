// Müşteri kaynak anahtarlarının ekranda gösterilen karşılıkları
const SOURCE_LABELS = {
  erc_oto_excel: 'ERC Oto Excel',
  sinop_tso: 'Sinop TSO',
  corum_tb: 'Çorum TB',
  ticaret_odasi_corum: 'Çorum ticaret odası',
  ordu_ihracatci: 'Ordu ihracatçı listesi',
  ordu_potansiyel: 'Ordu potansiyel listesi',
  import: 'İçe aktarma',
  import_ihracat: 'İhracatçı listesi',
  manual: 'Manuel',
  manual_log: 'Manuel',
  manual_intel: 'Saha istihbaratı',
  discovery: 'Firma keşfi',
  discovery_whatsapp: 'WhatsApp keşif',
  kaan_ai_discovery: 'AI keşif',
  google_ai_intelligence: 'Google AI istihbarat',
  google_places: 'Google Haritalar',
  google_scan: 'Google tarama',
  google_search_intent: 'Google arama',
  web_search: 'Web araması',
  whatsapp_campaign: 'WhatsApp kampanya',
  whatsapp_status_finder: 'WhatsApp durum',
  call_lead: 'Telefon',
  card_scanner: 'Kartvizit',
  kisilerim: 'Kişilerim',
  proforma_link: 'Proforma linki',
  meta_api: 'Meta',
  ihale_radari: 'İhale radarı',
  ticaret_sicil: 'Ticaret sicil',
  ust_yapici: 'Üst yapıcı',
  crm_web: 'CRM',
  crm_db: 'CRM',
};

export function sourceLabel(source) {
  if (!source) return '—';
  if (SOURCE_LABELS[source]) return SOURCE_LABELS[source];
  const text = String(source).replace(/_/g, ' ').trim();
  return text.charAt(0).toLocaleUpperCase('tr-TR') + text.slice(1);
}
