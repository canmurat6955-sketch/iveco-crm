import { cleanCompanyName, shortenPortalLink } from '../../utils/shortLink';
import { GRACE_BANKS } from '../../data/kuveytGraceTable';
import { ADR_VEHICLES, splitVehicleTaxes } from '../../data/adrVehicles';
import React, { useState, useMemo, useEffect } from 'react';
import {
  DEFAULT_PARTNER_PROTOCOLS,
  getSavedCustomPartners,
  saveCustomPartner,
  deleteCustomPartner,
  buildPartnerShareUrl,
  buildPartnerAnnouncementText
} from '../../data/partnerProtocols';
import { BANK_LIST } from '../../data/bankCampaigns';
import { REGIONAL_PROSPECTS_DIRECTORY, PROSPECT_CATEGORY_TABS } from '../../data/regionalProspectsDirectory';
import { crmApi, discoveryApi } from '../../api/client';
import { getPublicOrigin, PUBLIC_ORIGIN } from '../../utils/publicUrl';
import { openWhatsAppChat } from '../../utils/openExternal';
import { logSent } from '../../utils/sentLog';
import {
  FiCopy, FiExternalLink, FiPlus, FiCheck, FiSend, FiTag,
  FiTrash2, FiChevronDown, FiChevronUp, FiShare2, FiUsers, FiSearch, FiVideo
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import WhatsAppGuideVideoModal from '../../pages/Discovery/components/WhatsAppGuideVideoModal';

const SECTOR_OPTIONS = [
  { id: 'all', label: 'Tüm 2026 modeller (genel vitrin)' },
  { id: 'insaat_malzeme', label: 'İnşaat, nalbur & müteahhitlik' },
  { id: 'tarim_yem', label: 'Tarım, arıcılık & yem' },
  { id: 'kargo_dagitim', label: 'Nakliye, kargo & dağıtım' },
  { id: 'gida_frigo', label: 'Gıda & Soğuk Zincir' },
  { id: 'hafriyat_santiye', label: 'Hafriyat & Şantiye' },
  { id: 'oto_kurtarma', label: 'Oto kurtarma & yol yardım' },
  { id: 'agir_nakliye', label: 'Uzun yol & uluslararası tır' }
];

const VEHICLE_GROUP_OPTIONS = [
  { id: 'daily35_chassis', label: 'Daily 3.5T şasi' },
  { id: 'daily35_van', label: 'Daily panelvan' },
  { id: 'daily70', label: 'Daily 70C (7 ton)' },
  { id: 'eurocargo', label: 'Eurocargo (10–18T)' },
  { id: 'sway', label: 'S-Way çekici' },
  { id: 'tway', label: 'T-Way (mikser/hafriyat)' }
];

const VEHICLE_GROUP_PRESETS = [
  { id: 'all', label: 'Tümü açık', groups: [] },
  { id: 'beton_insaat', label: 'Beton santrali & inşaat (S-Way + T-Way + Daily)', groups: ['tway', 'sway', 'daily35_chassis'] },
  { id: 'santiye', label: 'Sadece şantiye (T-Way + S-Way)', groups: ['tway', 'sway'] },
  { id: 'lojistik', label: 'Lojistik filo (S-Way + Eurocargo + 70C)', groups: ['sway', 'eurocargo', 'daily70'] },
  { id: 'esnaf', label: 'Şehir içi dağıtım (Daily şasi + panelvan + 70C)', groups: ['daily35_chassis', 'daily35_van', 'daily70'] }
];

const SOCIAL_CHANNELS = [
  {
    id: 'wa_durum',
    label: 'WhatsApp durum',
    shortDesc: 'WhatsApp durum (status) hikayesi için takip linki',
    refCode: 'wa_durum',
    badgeText: 'WhatsApp Durum Ziyaretçisi',
    color: '#22c55e'
  },
  {
    id: 'wa_musteri',
    label: 'WhatsApp müşteri',
    shortDesc: 'Fiyat soran müşteriye anında atılacak genel katalog & kredi linki',
    refCode: 'wa_musteri',
    badgeText: 'WhatsApp Müşteri Linki Ziyaretçisi',
    color: '#38bdf8'
  },
  {
    id: 'wa_ozel',
    label: 'WhatsApp özel müşteriler (VIP)',
    shortDesc: 'Müşterinin ismine/firmasına ve isteğe bağlı özel indirime sahip VIP link',
    refCode: 'wa_ozel',
    badgeText: 'WhatsApp Özel Müşteri Ziyaretçisi',
    color: '#f59e0b'
  },
  {
    id: 'mail_kurumsal',
    label: 'E-Posta / kurumsal mail',
    shortDesc: 'Satın alma, filo ve muhasebe birimlerine hazır konu başlığı + kurumsal mail metni + takip linki',
    refCode: 'mail_kurumsal',
    badgeText: 'Kurumsal E-Posta Ziyaretçisi',
    color: '#a855f7'
  },
  {
    id: 'banka_kanal',
    label: 'Bankacılara özel (tek banka linki)',
    shortDesc: 'Sadece seçilen bankanın (Garanti, DenizBank vb.) kredi oranlarını gösterir',
    refCode: 'banka_garanti',
    badgeText: 'Banka Özel Link Ziyaretçisi',
    color: '#38bdf8'
  },
  {
    id: 'smmm_kanal',
    label: 'Mali müşavir / muhasebeci',
    shortDesc: 'Mali müşavirlere ve mükelleflerine özel %20 KDV + Kampanya Tablosu linki',
    refCode: 'smmm_kanal',
    badgeText: 'Mali Müşavir / SMMM Linki Ziyaretçisi',
    color: '#10b981'
  },
  {
    id: 'wa_grup',
    label: 'Nakliye WA grupları',
    shortDesc: 'Kamyoncu, nakliyeci ve lojistik WhatsApp grupları için duyuru linki',
    refCode: 'wa_grup',
    badgeText: 'Nakliye WhatsApp Grubu Ziyaretçisi',
    color: '#eab308'
  },
  {
    id: 'fb_grup',
    label: 'Facebook grupları',
    shortDesc: 'Facebook kamyoncu, nakliyeci, esnaf ve alım-satım grupları için paylaşım linki',
    refCode: 'fb_grup',
    badgeText: 'Facebook Grubu Ziyaretçisi',
    color: '#1877F2'
  },
  {
    id: 'instagram',
    label: 'Instagram',
    shortDesc: 'Biyografi (bio), hikaye (link etiketi) ve reels paylaşım linki',
    refCode: 'instagram',
    badgeText: 'Instagram Ziyaretçisi',
    color: '#ec4899'
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    shortDesc: 'Kurumsal filo yöneticileri ve şirket sahipleri için paylaşım linki',
    refCode: 'linkedin',
    badgeText: 'LinkedIn Ziyaretçisi',
    color: '#0ea5e9'
  }
];

const QUICK_TL_DISCOUNTS = [25000, 40000, 50000, 75000, 100000];
const QUICK_PCT_DISCOUNTS = [1.5, 2, 3, 4, 5];
const TAX_OUTREACH_SENT_KEY = 'iveco_year_end_tax_sent_v1';
const ADR_OUTREACH_PASTE_KEY = 'iveco_adr_outreach_paste_v1';
const ADR_OUTREACH_SENT_KEY = 'iveco_adr_outreach_sent_v1';

// "Firma adı; Yetkili adı; 05xx xxx xx xx" satırlarını hedef listesine çevirir.
// Telefon satırın herhangi bir yerinde olabilir; yetkili adı boş bırakılabilir.
function parseAdrPaste(text) {
  const lines = String(text || '').split(/\r?\n/);
  const targets = [];
  let skipped = 0;
  const seen = new Set();
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    const emailMatch = line.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    const email = emailMatch ? emailMatch[0] : '';
    let rest = email ? line.replace(email, ' ') : line;
    const phoneMatch = rest.match(/(\+?\d[\d\s().-]{8,}\d)/);
    const digits = phoneMatch ? phoneMatch[1].replace(/\D/g, '') : '';
    const phoneKey = digits.length >= 10 ? digits.slice(-10) : '';
    if (!phoneKey) { skipped += 1; return; }
    rest = rest.replace(phoneMatch[1], ' ');
    const parts = rest.split(/\t|;|\||,| - /).map(p => p.trim()).filter(Boolean);
    const name = parts[0] || '';
    const contact = parts[1] || '';
    const lower = line.toLowerCase();
    const isAccountant = /muhasebe|smmm|mali m/.test(lower);
    if (seen.has(phoneKey)) return;
    seen.add(phoneKey);
    targets.push({
      key: `adr_${phoneKey}_${idx}`,
      phoneKey,
      phone: `0${phoneKey.slice(0, 3)} ${phoneKey.slice(3, 6)} ${phoneKey.slice(6, 8)} ${phoneKey.slice(8)}`,
      isGsm: phoneKey.startsWith('5'),
      email,
      name,
      contact,
      isAccountant
    });
  });
  return { targets, skipped };
}

export default function PartnerLinkGeneratorCard({ isMobile: isMobileProp = false }) {
  const [viewportMobile, setViewportMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 900 : false
  );
  useEffect(() => {
    const onResize = () => setViewportMobile(window.innerWidth <= 900);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const isMobile = Boolean(isMobileProp || viewportMobile);
  const [isExpanded, setIsExpanded] = useState(true);
  const [isYilSonuAdOpen, setIsYilSonuAdOpen] = useState(false);
  // 'channels' = WhatsApp Durum / Müşteri / Özel Müşteri / Kurumsal Mail / Bankacılara Özel / Mali Müşavir / FB Grupları / Instagram / LinkedIn
  // 'partners' = Dernek, Oda & Birlik Protokolleri (SİMDER, SMMM, Arıcılar Birliği vb.)
  // 'tax_radar' = Madde 4: CRM'deki Eski Kayıtlara & Niyet Radarı'na "Yıl Sonu KDV / Vergi Uyarısı" Hızlı Tarama
  const [studioMode, setStudioMode] = useState('channels');

  // --- SEKME 1: SOSYAL MEDYA, E-POSTA & WHATSAPP MÜŞTERİ LİNK ÜRETİCİ STATE'LERİ ---
  const [selectedChannelId, setSelectedChannelId] = useState('wa_durum');
  const [selectedBankChannelId, setSelectedBankChannelId] = useState('garanti');
  const [bankOpenTab, setBankOpenTab] = useState('krediler'); // 'krediler' | 'fiyatlar'
  const [mailTemplate, setMailTemplate] = useState('kurumsal_filo'); // 'kurumsal_filo' | 'beton_santiye' | 'kdv_muhasebe' | 'takas_yenileme'
  const [vipEmail, setVipEmail] = useState('');
  const [hookStyle, setHookStyle] = useState('curiosity_short'); // 'curiosity_short' | 'tradein_hook' | 'tax_hook' | 'detailed'
  const [channelSector, setChannelSector] = useState('all');
  const [selectedVehicleGroups, setSelectedVehicleGroups] = useState([]); // [] = Tümü açık, örn: ['tway','sway','daily35_chassis']
  const [vipTone, setVipTone] = useState('friendly'); // 'friendly' | 'new_lead' | 'corporate'
  const [vipCustomerSearch, setVipCustomerSearch] = useState('');
  const [vipMatchedCustomers, setVipMatchedCustomers] = useState([]);
  const [vipSelectedCustomer, setVipSelectedCustomer] = useState(null);
  const [vipCompanyName, setVipCompanyName] = useState('');
  const [vipPhone, setVipPhone] = useState('');
  const [enableExporterEurLoan, setEnableExporterEurLoan] = useState(false);
  const [enableChannelDiscount, setEnableChannelDiscount] = useState(false);
  const [channelDiscountType, setChannelDiscountType] = useState('amount'); // 'amount' | 'percent'
  const [channelDiscountValue, setChannelDiscountValue] = useState(50000);
  const [channelDiscountTitle, setChannelDiscountTitle] = useState('Özel Müşteri İskontosu');

  // --- SEKME 2: DERNEK, ODA & BİRLİK (SİMDER, SMMM, ARICILAR BİRLİĞİ VB.) STATE'LERİ ---
  const [customPartners, setCustomPartners] = useState(() => getSavedCustomPartners());
  const allPresets = useMemo(() => [...DEFAULT_PARTNER_PROTOCOLS, ...customPartners], [customPartners]);
  const [selectedId, setSelectedId] = useState('simder');
  const [shortName, setShortName] = useState(DEFAULT_PARTNER_PROTOCOLS[0].shortName);
  const [fullName, setFullName] = useState(DEFAULT_PARTNER_PROTOCOLS[0].fullName);
  const [logoUrl, setLogoUrl] = useState(DEFAULT_PARTNER_PROTOCOLS[0].logoUrl);
  const [icon, setIcon] = useState(DEFAULT_PARTNER_PROTOCOLS[0].icon);
  const [discountType, setDiscountType] = useState(DEFAULT_PARTNER_PROTOCOLS[0].discountType);
  const [discountValue, setDiscountValue] = useState(DEFAULT_PARTNER_PROTOCOLS[0].discountValue);
  const [defaultSector, setDefaultSector] = useState(DEFAULT_PARTNER_PROTOCOLS[0].defaultSector);
  const [extraPerk, setExtraPerk] = useState(DEFAULT_PARTNER_PROTOCOLS[0].extraPerk);
  const [targetPhone, setTargetPhone] = useState('');

  // --- SEKME 3 (MADDE 4): ESKİ CRM KAYITLARI & NİYET RADARI YIL SONU KDV TARAMASI STATE'LERİ ---
  const [taxRadarTargets, setTaxRadarTargets] = useState([]);
  const [taxRadarLoading, setTaxRadarLoading] = useState(false);
  const [taxRadarSearch, setTaxRadarSearch] = useState('');
  const [taxRadarFilter, setTaxRadarFilter] = useState('unsent'); // 'all' | 'unsent' | 'crm' | 'radar'
  const [taxRadarTemplate, setTaxRadarTemplate] = useState('esnaf_kdv'); // 'esnaf_kdv' | 'kurumsal_vergi' | 'smmm_muhasebe' | 'ihracat_euro'
  const [sentTaxPhones, setSentTaxPhones] = useState(() => {
    try {
      const raw = window.localStorage.getItem(TAX_OUTREACH_SENT_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  // --- SEKME 4: ADR'Lİ ARAÇ (AKARYAKIT İSTASYONU) TOPLU GÖNDERİM STATE'LERİ ---
  const [adrPasteText, setAdrPasteText] = useState(() => {
    try { return window.localStorage.getItem(ADR_OUTREACH_PASTE_KEY) || ''; } catch { return ''; }
  });
  const [adrQuick, setAdrQuick] = useState('');
  const [adrTemplate, setAdrTemplate] = useState('auto'); // 'auto' | 'sahip' | 'muhasebeci'
  const [adrFilter, setAdrFilter] = useState('unsent'); // 'unsent' | 'all'
  const [adrSearch, setAdrSearch] = useState('');
  const [sentAdrPhones, setSentAdrPhones] = useState(() => {
    try {
      const raw = window.localStorage.getItem(ADR_OUTREACH_SENT_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try { window.localStorage.setItem(ADR_OUTREACH_PASTE_KEY, adrPasteText); } catch {}
  }, [adrPasteText]);

  const adrParsed = useMemo(() => parseAdrPaste(adrPasteText), [adrPasteText]);

  const filteredAdrTargets = useMemo(() => {
    const q = adrSearch.trim().toLowerCase();
    return adrParsed.targets.filter(t => {
      if (adrFilter === 'unsent' && sentAdrPhones[t.phoneKey]) return false;
      if (!q) return true;
      return [t.name, t.contact, t.phone, t.email].some(v => String(v || '').toLowerCase().includes(q));
    });
  }, [adrParsed, adrFilter, adrSearch, sentAdrPhones]);

  const origin = getPublicOrigin();

  // CRM'den müşteri arama (WhatsApp Özel Müşteriler için)
  useEffect(() => {
    const q = vipCustomerSearch.trim();
    if (q.length < 2) {
      setVipMatchedCustomers([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await crmApi.getCustomers({ search: q, page_size: 5 });
        const items = res.data?.items || res.data || [];
        setVipMatchedCustomers(items);
      } catch {
        setVipMatchedCustomers([]);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [vipCustomerSearch]);

  const activeChannel = useMemo(
    () => SOCIAL_CHANNELS.find(c => c.id === selectedChannelId) || SOCIAL_CHANNELS[0],
    [selectedChannelId]
  );

  const logVipSent = (channel, status, extra = {}) => {
    const isMail = selectedChannelId === 'mail_kurumsal';
    const sameCustomer =
      vipSelectedCustomer?.id &&
      vipCompanyName.trim() &&
      vipCompanyName.trim().toLowerCase() === cleanCompanyName(vipSelectedCustomer.company_name).toLowerCase();
    logSent({
      kind: isMail ? 'mail' : 'vip_link',
      channel,
      status,
      customer_id: sameCustomer ? vipSelectedCustomer.id : null,
      recipient_name: vipCompanyName.trim() || null,
      recipient_phone: isMail ? null : (vipPhone.trim() || null),
      recipient_email: isMail ? (vipEmail.trim() || null) : null,
      subject: isMail ? mailSubject : null,
      body: channelGeneratedMessage,
      link: channelGeneratedLink,
      source: `Dashboard · ${activeChannel.label}`,
      ...extra,
    });
  };

  const selectedBankObj = useMemo(
    () => BANK_LIST.find(b => b.id === selectedBankChannelId) || BANK_LIST[0],
    [selectedBankChannelId]
  );

  const toggleVehicleGroup = (groupId) => {
    setSelectedVehicleGroups(prev => {
      const exists = prev.includes(groupId);
      const next = exists ? prev.filter(id => id !== groupId) : [...prev, groupId];
      if (next.length === VEHICLE_GROUP_OPTIONS.length) return [];
      return next;
    });
  };

  // Sekme 1 için üretilen Link
  const channelGeneratedLink = useMemo(() => {
    const baseOrigin = (origin || PUBLIC_ORIGIN).replace(/\/$/, '');
    const params = new URLSearchParams();
    const isEurLoanActive = enableExporterEurLoan || hookStyle === 'exporter_eur' || (selectedChannelId === 'mail_kurumsal' && mailTemplate === 'ihracat_euro');

    if (selectedChannelId === 'banka_kanal') {
      params.set('bank', selectedBankObj.id);
      if (bankOpenTab === 'krediler') {
        params.set('tab', 'krediler');
      }
      if (isEurLoanActive) {
        params.set('loan', 'eur');
      }
      if (vipCompanyName.trim()) {
        params.set('bbranch', vipCompanyName.trim());
        params.set('company', `${selectedBankObj.shortName} - ${vipCompanyName.trim()}`);
      }
      const cleanPhone = vipPhone.replace(/\D/g, '');
      if (cleanPhone.length >= 10) {
        params.set('phone', cleanPhone);
      }
      if (selectedVehicleGroups.length > 0) {
        params.set('groups', selectedVehicleGroups.join(','));
      } else if (channelSector && channelSector !== 'all') {
        params.set('sector', channelSector);
      }
      if (enableChannelDiscount && Number(channelDiscountValue) > 0) {
        params.set('partner', 'vip_ozel');
        params.set('pshort', `${selectedBankObj.shortName} Müşterisi`);
        params.set('pname', `${selectedBankObj.name} portföy müşterisi özel indirimi`);
        params.set('pdisc', String(channelDiscountValue));
        params.set('pdisc_type', channelDiscountType);
        params.set('picon', selectedBankObj.icon || '');
      }
      params.set('ref', `banka_${selectedBankObj.id}`);
      return shortenPortalLink(`${baseOrigin}/fiyat-listesi?${params.toString()}`);
    }

    const isSameSelectedCustomer =
      vipSelectedCustomer?.id &&
      vipCompanyName.trim() &&
      vipCompanyName.trim().toLowerCase() === cleanCompanyName(vipSelectedCustomer.company_name).toLowerCase();

    if (isSameSelectedCustomer && selectedChannelId !== 'fb_grup' && selectedChannelId !== 'mail_kurumsal') {
      params.set('cid', String(vipSelectedCustomer.id));
    }
    if (vipCompanyName.trim()) {
      params.set('company', vipCompanyName.trim());
    }
    const cleanPhone = vipPhone.replace(/\D/g, '');
    if (cleanPhone.length >= 10 && selectedChannelId !== 'mail_kurumsal' && selectedChannelId !== 'fb_grup') {
      params.set('phone', cleanPhone);
    }
    if (selectedVehicleGroups.length > 0) {
      params.set('groups', selectedVehicleGroups.join(','));
    } else if (channelSector && channelSector !== 'all') {
      params.set('sector', channelSector);
    }
    if (isEurLoanActive) {
      params.set('loan', 'eur');
    }
    if (enableChannelDiscount && Number(channelDiscountValue) > 0) {
      const label = vipCompanyName.trim()
        ? `${vipCompanyName.trim()} özel indirimi`
        : (channelDiscountTitle.trim() || 'Özel kampanya indirimi');
      params.set('partner', 'vip_ozel');
      params.set('pshort', vipCompanyName.trim() || 'VIP Müşteri');
      params.set('pname', label);
      params.set('pdisc', String(channelDiscountValue));
      params.set('pdisc_type', channelDiscountType);
      params.set('picon', '');
    }
    params.set('ref', activeChannel.refCode);
    return shortenPortalLink(`${baseOrigin}/fiyat-listesi?${params.toString()}`, vipSelectedCustomer || {});
  }, [
    origin,
    selectedChannelId,
    selectedBankObj,
    bankOpenTab,
    activeChannel,
    vipSelectedCustomer,
    vipCompanyName,
    vipPhone,
    channelSector,
    selectedVehicleGroups,
    enableExporterEurLoan,
    hookStyle,
    mailTemplate,
    enableChannelDiscount,
    channelDiscountValue,
    channelDiscountType,
    channelDiscountTitle
  ]);

  const mailSubject = useMemo(() => {
    const compPrefix = vipCompanyName.trim() ? `${vipCompanyName.trim()} – ` : '';
    const discNote = enableChannelDiscount && Number(channelDiscountValue) > 0
      ? (channelDiscountType === 'percent' ? ` (%${channelDiscountValue} iskonto)` : ` (${Number(channelDiscountValue).toLocaleString('tr-TR')} TL indirim)`)
      : '';
    if (mailTemplate === 'ihracat_euro' || enableExporterEurLoan) {
      return `${compPrefix}IVECO 2026 fiyatları ve Euro kredisi seçenekleri${discNote}`;
    }
    if (mailTemplate === 'beton_santiye' || (selectedVehicleGroups.includes('tway') && selectedVehicleGroups.length <= 3)) {
      return `${compPrefix}IVECO T-Way mikser, damper ve çekici fiyatları${discNote}`;
    }
    if (mailTemplate === 'kdv_muhasebe') {
      return `${compPrefix}Yıl sonu KDV ve amortisman için IVECO şasi faturası${discNote}`;
    }
    if (mailTemplate === 'takas_yenileme') {
      return `${compPrefix}Filo yenileme: takas ve %0 faizli kredi hesabı${discNote}`;
    }
    return `${compPrefix}IVECO 2026 fiyat listesi ve finansman seçenekleri${discNote}`;
  }, [vipCompanyName, mailTemplate, selectedVehicleGroups, enableExporterEurLoan, enableChannelDiscount, channelDiscountValue, channelDiscountType]);

  // Sekme 1 için üretilen Hazır Paylaşım Mesajı
  const channelGeneratedMessage = useMemo(() => {
    const link = channelGeneratedLink;
    const isEurLoanActive = enableExporterEurLoan || hookStyle === 'exporter_eur' || (selectedChannelId === 'mail_kurumsal' && mailTemplate === 'ihracat_euro');
    const discountShortNote = enableChannelDiscount && Number(channelDiscountValue) > 0
      ? (channelDiscountType === 'percent'
          ? ` (%${channelDiscountValue} özel iskonto tanımlı)`
          : ` (${Number(channelDiscountValue).toLocaleString('tr-TR')} TL özel indirim tanımlı)`)
      : '';
    const discountLine = enableChannelDiscount && Number(channelDiscountValue) > 0
      ? (channelDiscountType === 'percent'
          ? `Size özel %${channelDiscountValue} iskonto sayfadaki fiyatlara yansıtıldı.\n\n`
          : `Size özel araç başı ${Number(channelDiscountValue).toLocaleString('tr-TR')} TL indirim sayfadaki fiyatlara yansıtıldı.\n\n`)
      : '';
    const eurBonusLine = isEurLoanActive
      ? `İhracatçı firmalar için Euro kredisi seçenekleri (Kuveyt Türk, Garanti BBVA, Albaraka, DenizBank) de sayfada hesaplanabiliyor.\n\n`
      : '';
    const sig = `Can Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`;

    // KURUMSAL E-POSTA / MAİL ŞABLONLARI (Düz Metin, Resmi Hitap, İmza Bloğu ve Özel Link)
    if (selectedChannelId === 'mail_kurumsal') {
      const targetCompany = vipCompanyName.trim() ? `Sayın ${vipCompanyName.trim()} yetkilisi,` : 'Merhaba,';
      const plainDiscountLine = enableChannelDiscount && Number(channelDiscountValue) > 0
        ? (channelDiscountType === 'percent'
            ? `Firmanıza özel %${channelDiscountValue} iskonto sayfadaki fiyatlara yansıtıldı.\n\n`
            : `Firmanıza özel araç başı ${Number(channelDiscountValue).toLocaleString('tr-TR')} TL indirim sayfadaki fiyatlara yansıtıldı.\n\n`)
        : '';
      const plainEurBonusLine = isEurLoanActive
        ? `Döviz geliri olan firmalar için Euro kredisi seçenekleri (Kuveyt Türk, Garanti BBVA, Albaraka, DenizBank) de sayfada araç bazında hesaplanabiliyor.\n\n`
        : '';

      const groupLabels = selectedVehicleGroups.length > 0
        ? VEHICLE_GROUP_OPTIONS.filter(g => selectedVehicleGroups.includes(g.id)).map(g => g.label.replace(/^[^\s]+\s/, '')).join(', ')
        : 'Daily (3,5–7 ton), Eurocargo (10–18 ton), S-Way çekici ve T-Way';

      const intro = `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n`;
      const signatureBlock =
        `Saygılarımla,\n\n` +
        `Can Murat\n` +
        `Satış Sorumlusu\n` +
        `IVECO ERC Samsun Otomotiv\n` +
        `0544 622 59 31`;

      if (mailTemplate === 'ihracat_euro') {
        return (
          `${targetCompany}\n\n` +
          intro +
          `Döviz geliri olan firmalar 32 sayılı karar kapsamında ticari aracı Euro kredisiyle alabiliyor. Bu konuda kısa bir bilgi paylaşmak istedim:\n\n` +
          `- Kuveyt Türk'te %0 kâr payı veya 6 ay ödemesiz seçenek var; Garanti BBVA, Albaraka ve DenizBank'ta 12–60 ay Euro paketleri mevcut.\n` +
          `- Kapsanan araçlar: ${groupLabels}.\n` +
          `- Faturadaki %20 KDV'nin tamamı mahsup ediliyor, 1. yıl %20 amortisman gider yazılabiliyor. Üstyapıyı beklemeden şasi faturasını hemen kesebiliyoruz.\n\n` +
          plainDiscountLine +
          `Euro taksitlerini araç bazında görebileceğiniz sayfa:\n\n` +
          `${link}\n\n` +
          signatureBlock
        );
      }

      if (mailTemplate === 'beton_santiye') {
        return (
          `${targetCompany}\n\n` +
          intro +
          `Beton, maden ve şantiye işleriniz için güncel T-Way, S-Way ve Daily fiyatlarını paylaşmak istedim. Örnek olarak:\n\n` +
          `- T-Way AD410T46 (460 BG) 8x4 mikser şasisi: liste 6.075.000 TL, peşin 5.750.000 TL (KDV dahil)\n` +
          `- T-Way AD410T46 (460 BG) 8x4 hafriyat / kaya damperi şasisi: liste 6.175.000 TL, peşin 5.850.000 TL (KDV dahil)\n\n` +
          `Faturadaki %20 KDV'nin tamamı mahsup ediliyor ve ticari araçta kıst amortisman olmadığı için 1. yıl %20 amortisman gider yazılabiliyor. Üstyapıyı beklemeden şasi faturasını hemen kesebiliyoruz.\n\n` +
          plainDiscountLine +
          plainEurBonusLine +
          `Tüm fiyatlar, KDV ve amortisman tablosu ile kredi hesabı bu sayfada:\n\n` +
          `${link}\n\n` +
          signatureBlock
        );
      }

      if (mailTemplate === 'kdv_muhasebe') {
        return (
          `${targetCompany}\n\n` +
          intro +
          `Yıl sonunda yüksek KDV ya da kurumlar/gelir vergisi ödemek yerine filonuzu yenilemeyi düşünürseniz diye kısa bir bilgi paylaşmak istedim:\n\n` +
          `- Ticari araç faturasındaki %20 KDV'nin tamamı ödenecek KDV'den tek seferde mahsup ediliyor.\n` +
          `- Ticari araçta kıst amortisman yok; fatura yılın hangi ayında kesilirse kesilsin 1. yıl %20 amortisman gider yazılabiliyor.\n` +
          `- Kasa, frigo, damper veya mikser imalatını beklemeden şasi faturasını hemen kesiyoruz.\n` +
          `- Finansman: 1.000.000 TL 12 ay %0 faiz (aylık 83.333 TL), Euro kredisi veya banka ticari kredi paketleri.\n\n` +
          plainDiscountLine +
          plainEurBonusLine +
          `Model bazında KDV tutarlarını ve aylık ödeme tablosunu mali müşavirinizle birlikte bu sayfadan inceleyebilirsiniz:\n\n` +
          `${link}\n\n` +
          signatureBlock
        );
      }

      if (mailTemplate === 'takas_yenileme') {
        return (
          `${targetCompany}\n\n` +
          intro +
          `Filonuzdaki araçları takasa verip 2026 model IVECO (${groupLabels}) ile yenilemeyi düşünürseniz, hesabı kolayca yapabileceğiniz bir sayfa hazırladım:\n\n` +
          `- Aracınızın takas değerini peşinat sayıp kalan tutar için 1.000.000 TL 12 ay %0 faiz, Euro kredisi veya banka taksitlerini görebilirsiniz.\n` +
          `- Aracı getirmeden 4 fotoğraf (dış, iç, KM, ruhsat) yüklerseniz 15 dakika içinde takas ön teklifi gönderiyoruz.\n` +
          `- Onay süreciniz boyunca seçtiğiniz aracı 24 saat ücretsiz firmanız adına ayırabilirsiniz.\n\n` +
          plainDiscountLine +
          plainEurBonusLine +
          `${link}\n\n` +
          signatureBlock
        );
      }

      // Default: 'kurumsal_filo'
      return (
        `${targetCompany}\n\n` +
        intro +
        `2026 araç yatırımlarınız için güncel fiyat listemizi, %20 KDV ve amortisman tablosunu ve kredi hesabını içeren bir sayfa hazırladım:\n\n` +
        `- Araçlar: ${groupLabels}\n` +
        `- Takas ve kredi hesabı: 1.000.000 TL 12 ay %0 faiz, Euro kredisi ve banka ticari kredi oranlarıyla aylık ödeme planı\n` +
        `- Üstyapıyı beklemeden şasi faturası, %20 KDV mahsubu ve 1. yıl amortisman dökümü (muhasebenize iletebilirsiniz)\n` +
        `- İlgilendiğiniz model için aynı gün proforma ya da 24 saat ücretsiz fiyat sabitleme\n\n` +
        plainDiscountLine +
        plainEurBonusLine +
        `${link}\n\n` +
        `Sorularınız için bu maile ya da telefonla dönebilirsiniz.\n\n` +
        signatureBlock
      );
    }

    // BANKACILARA ÖZEL (SADECE SEÇİLEN BANKANIN ORANLARI GÖRÜNEN TEK BANKA LİNKİ)
    if (selectedChannelId === 'banka_kanal') {
      const bankerGreeting = vipCompanyName.trim()
        ? `Sayın ${vipCompanyName.trim()} (${selectedBankObj.name}),`
        : `Merhaba,`;
      const isParticipation = ['kuveyt_turk', 'albaraka'].includes(selectedBankObj.id);
      const graceLine = GRACE_BANKS[selectedBankObj.id]
        ? `Öne çıkan kampanya: ilk 6 ay ödeme yok, sonra 18 aya kadar eşit taksit. Daily 35 ve Eurocargo'da 1–4 milyon TL, S-Way ve T-Way'de 3–6 milyon TL.\n\n`
        : '';
      const rateTermLabel = isParticipation ? 'kâr payı ve finansman' : 'faiz ve ticari kredi';
      if (hookStyle === 'curiosity_short') {
        return (
          `${bankerGreeting} kolay gelsin.\n\n` +
          `IVECO ERC Samsun'dan Satış Sorumlusu Can Murat. Ticari araç almak isteyen müşterileriniz için yalnızca ${selectedBankObj.name} ${rateTermLabel} oranlarının göründüğü bir fiyat ve taksit sayfası hazırladım${discountShortNote}. Müşterinizle doğrudan paylaşabilirsiniz; proformayı aynı gün hazırlıyoruz.\n\n` +
          graceLine +
          eurBonusLine +
          `${link}\n\n` +
          sig
        );
      }
      return (
        `${bankerGreeting}\n\n` +
        `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
        `Ticari araç alımı veya filo yenileme düşünen müşterileriniz için yalnızca ${selectedBankObj.name} ${rateTermLabel} paketlerinin göründüğü bir hesaplama sayfası hazırladım${discountShortNote}; diğer bankalar bu sayfada yer almıyor. ${isParticipation ? 'Finansman' : 'Kredi'} onayı çıkan müşterileriniz için üstyapıyı beklemeden aynı gün şasi proforması ve faturası kesebiliyoruz.\n\n` +
        graceLine +
        discountLine +
        eurBonusLine +
        `${link}\n\n` +
        `İyi çalışmalar,\n` +
        sig
      );
    }

    // WHATSAPP DURUM (STATUS): kısa tek cümle + link
    if (selectedChannelId === 'wa_durum') {
      if (hookStyle === 'exporter_eur' || enableExporterEurLoan) {
        return (
          `İhracatçı firmalar için Euro kredili 2026 IVECO taksitleri, Kuveyt Türk 6 ay ödemesiz seçeneği dahil${discountShortNote}:\n\n` +
          `${link}`
        );
      }
      if (hookStyle === 'tradein_hook') {
        return (
          `Aracınızı takasa verirseniz 2026 IVECO ayda ne kadara gelir? 1 milyon TL'ye 12 ay %0 faizle hesaplayabilirsiniz${discountShortNote}:\n\n` +
          `${link}`
        );
      }
      if (hookStyle === 'tax_hook') {
        return (
          `Yıl sonu vergi planlaması yapanlar için ticari araçta %20 KDV indirimi ve 12 ay %0 faiz tablosu${discountShortNote}:\n\n` +
          `${link}`
        );
      }
      if (hookStyle === 'detailed') {
        return (
          `2026 IVECO fiyat listesi, takas ve kredi hesaplama sayfamız${discountShortNote}:\n\n` +
          `${link}`
        );
      }
      return (
        `2026 IVECO fiyatları ve takaslı taksit hesabı${discountShortNote}:\n\n` +
        `${link}`
      );
    }

    // KİŞİYE ÖZEL VIP MÜŞTERİ LİNKİ (wa_ozel): 3 Üslup (friendly / new_lead / corporate) × Tüm Mesaj Kancaları
    if (selectedChannelId === 'wa_ozel') {
      const cleanComp = vipCompanyName.trim();
      const targetTitle = cleanComp || 'Değerli müşterimiz';
      const friendlyPrefix = cleanComp ? `${cleanComp} — ` : '';
      const stdGreet = cleanComp ? `Sayın ${cleanComp}, merhaba.` : 'Merhaba, hayırlı işler.';
      const corpGreet = `Sayın ${targetTitle} yönetimi,`;

      if (hookStyle === 'exporter_eur') {
        if (vipTone === 'friendly') {
          return (
            `${friendlyPrefix}Abi merhaba, hayırlı işler.\n\n` +
            `Döviz gelirin varsa ticari aracı 32 sayılı karar kapsamında Euro kredisiyle alabiliyorsun. Kuveyt Türk'te %0 kâr payı veya 6 ay ödemesiz seçenek; Garanti BBVA, Albaraka ve DenizBank'ta 12-60 ay Euro taksitleri var${discountShortNote}. Model bazında Euro taksitlerini kendin görebileceğin sayfayı aşağıya bıraktım:\n\n` +
            discountLine +
            `${link}\n\n` +
            sig
          );
        }
        if (vipTone === 'corporate') {
          return (
            `${corpGreet}\n\n` +
            `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
            `İhracat ve döviz gelirli filo yatırımlarınız için 32 sayılı karar kapsamında Kuveyt Türk (%0 kâr payı veya 6 ay ödemesiz) ile Garanti BBVA, Albaraka ve DenizBank (12-60 ay) Euro finansman tablosunu ve %20 KDV / 1. yıl tam amortisman şasi faturası özetini hazırladım${discountShortNote}:\n\n` +
            discountLine +
            `${link}\n\n` +
            `Saygılarımla,\n` +
            sig
          );
        }
        return (
          `${stdGreet}\n\n` +
          `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
          `Döviz geliri olan firmalar 32 sayılı karar kapsamında ticari aracı Euro kredisiyle alabiliyor. Kuveyt Türk'te %0 kâr payı veya 6 ay ödemesiz seçenek var; Garanti BBVA, Albaraka ve DenizBank'ta 12-60 ay Euro paketleri mevcut${discountShortNote}. Model bazında Euro taksitlerini aşağıdaki sayfada görebilirsiniz.\n\n` +
          discountLine +
          `${link}\n\n` +
          sig
        );
      }

      if (hookStyle === 'curiosity_short') {
        if (vipTone === 'friendly') {
          return (
            `${friendlyPrefix}Abi merhaba, hayırlı işler.\n\n` +
            `Telefonla bölmek istemedim. Elindeki aracı takasa düşüp kalan taksiti${isEurLoanActive ? ' (istersen Euro krediyle)' : ''} ve 2026 fiyatlarını kendin görebileceğin bir sayfa hazırladım${discountShortNote}. Lazım olunca bakarsın:\n\n` +
            `${link}\n\n` +
            sig
          );
        }
        if (vipTone === 'corporate') {
          return (
            `${corpGreet}\n\n` +
            `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. Filo yenileme ve vergi planlamanız kapsamında; %20 KDV mahsubu, 1. yıl tam amortisman (üstyapıyı beklemeden şasi faturası) ve 2026 kredi${isEurLoanActive ? ' / Euro finansman' : ''} tablosunu firmanız için tek sayfada hazırladım${discountShortNote}:\n\n` +
            `${link}\n\n` +
            `Saygılarımla,\n` +
            sig
          );
        }
        return (
          `${stdGreet}\n\n` +
          `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. Firmanız için 2026 model fiyat listemizi, banka kredi seçeneklerini${isEurLoanActive ? ' (Euro kredisi dahil)' : ''} ve takaslı taksit hesaplamasını tek ekranda inceleyebileceğiniz bir sayfa hazırladım${discountShortNote}:\n\n` +
          `${link}\n\n` +
          sig
        );
      }

      if (hookStyle === 'tradein_hook') {
        if (vipTone === 'friendly') {
          return (
            `${friendlyPrefix}Abi merhaba, hayırlı işler.\n\n` +
            `Elindeki aracı takasa versen kaça sayılır, üstüne 1 milyon TL 12 ay %0 faizle ayda ne ödersin diye kendin hesaplayabileceğin bir sayfa hazırladım${discountShortNote}.\n\n` +
            eurBonusLine +
            `İstersen aracın 4 fotoğrafını (dış, iç, KM, ruhsat) sayfadan gönder, 15 dakikada takas ön fiyatı vereyim:\n\n` +
            `${link}\n\n` +
            sig
          );
        }
        if (vipTone === 'corporate') {
          return (
            `${corpGreet}\n\n` +
            `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. Filonuzdaki mevcut araçların takas mahsubu sonrasında kalan tutar için kredi ödeme planını ve %20 KDV + 1. yıl tam amortisman vergi kalkanı hesabını aşağıdaki sayfada inceleyebilirsiniz${discountShortNote}.\n\n` +
            eurBonusLine +
            `Araçlarınızın 4 fotoğrafını iletmeniz halinde 15 dakika içinde kurumsal takas ön değerlemesi sunuyoruz:\n\n` +
            `${link}\n\n` +
            `Saygılarımla,\n` +
            sig
          );
        }
        return (
          `${stdGreet}\n\n` +
          `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. Mevcut aracınızı takasa vererek 1 milyon TL'ye 12 ay %0 faizle kalan aylık taksiti hesaplayabileceğiniz sayfamızı paylaşıyorum${discountShortNote}.\n\n` +
          eurBonusLine +
          `Aracınızın 4 fotoğrafını gönderirseniz 15 dakika içinde takas ön fiyatı iletiyoruz:\n\n` +
          `${link}\n\n` +
          sig
        );
      }

      if (hookStyle === 'tax_hook') {
        if (vipTone === 'friendly') {
          return (
            `${friendlyPrefix}Abi merhaba, hayırlı işler.\n\n` +
            `Vergi ödemek yerine aracı yenilemeyi düşünürsen kasa sırasını beklemeden şasi faturanı hemen kesebiliyoruz; faturadaki %20 KDV'nin tamamını ve 1. yıl tam amortismanı vergiden düşebiliyorsun${discountShortNote}.\n\n` +
            eurBonusLine +
            `Araç kartındaki "Teknik & KDV Detayı" kısmından kendi hesabını görüp muhasebecine gönderebilirsin:\n\n` +
            `${link}\n\n` +
            sig
          );
        }
        if (vipTone === 'corporate') {
          return (
            `${corpGreet}\n\n` +
            `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
            `Filo yenileme ve vergi planlamanız kapsamında ticari şasi alımlarındaki üç temel avantajı firmanız için tek sayfada topladım${discountShortNote}:\n` +
            `- Faturadaki %20 KDV'nin tamamı ödenecek KDV'den tek seferde mahsup edilir.\n` +
            `- Ticari araçta kıst amortisman sınırı olmaksızın 1. yıl %20 tam amortisman gider yazılır.\n` +
            `- Üstyapı imalatını beklemeden şasi faturası hemen kesilebilir; 1.000.000 TL 12 ay %0 faiz geçerlidir.\n\n` +
            eurBonusLine +
            `${link}\n\n` +
            `Saygılarımla,\n` +
            sig
          );
        }
        return (
          `${stdGreet}\n\n` +
          `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. Ticari araç yatırımlarınızda faturadaki %20 KDV'nin tamamı ödenecek KDV'den düşülebilmekte ve kıst amortisman sınırı olmadan 1. yıl %20 amortisman gider yazılabilmektedir${discountShortNote}.\n\n` +
          eurBonusLine +
          `Model bazında KDV, amortisman ve kredi hesabını aşağıdaki sayfadan inceleyip mali müşavirinizle paylaşabilirsiniz:\n\n` +
          `${link}\n\n` +
          sig
        );
      }

      // hookStyle === 'detailed'
      if (vipTone === 'friendly') {
        return (
          `${friendlyPrefix}Abi merhaba, hayırlı işler.\n\n` +
          `Senin için bir fiyat ve hesaplama sayfası hazırladım; 2026 fiyatlarına bakmak ya da takas/kredi hesabı yapmak için beni aramana gerek kalmasın diye.\n\n` +
          discountLine +
          eurBonusLine +
          `Elindeki aracı takasa düşüp 1 milyon TL 12 ay %0 faizle (aylık 83.333 TL) kalan taksiti görebilirsin. Aracının 4 fotoğrafını (dış, iç, KM, ruhsat) atarsan 15 dakikada takas fiyatı veririm.\n\n` +
          `${link}\n\n` +
          sig
        );
      }
      if (vipTone === 'corporate') {
        return (
          `${corpGreet}\n\n` +
          `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
          `2026 filo yenileme planınız için firmanıza özel fiyat listesi, %20 KDV ve amortisman özeti ile kredi hesaplama sayfasını hazırladım. Üstyapıyı beklemeden şasi faturası kesebildiğimizi de belirtmek isterim.\n\n` +
          discountLine +
          eurBonusLine +
          `${link}\n\n` +
          `Saygılarımla,\n` +
          sig
        );
      }
      return (
        `Sayın ${targetTitle},\n\n` +
        `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
        `Firmanız için 2026 model fiyat listesini, KDV ve kampanya tablosunu ve takaslı kredi hesaplamasını içeren sayfayı aşağıya bırakıyorum. Mevcut aracınızın 4 fotoğrafını gönderirseniz 15 dakika içinde takas ön değerlemesi yapabiliriz.\n\n` +
        discountLine +
        eurBonusLine +
        `${link}\n\n` +
        sig
      );
    }

    // İHRACATÇI EURO (€) KREDİSİ
    if (hookStyle === 'exporter_eur') {
      const greet = vipCompanyName.trim() ? `Sayın ${vipCompanyName.trim()} yönetimi, merhaba.` : 'Merhaba, hayırlı işler.';
      return (
        `${greet}\n\n` +
        `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
        `Döviz geliri olan firmalar 32 sayılı karar kapsamında ticari aracı Euro kredisiyle alabiliyor. Kuveyt Türk'te %0 kâr payı veya 6 ay ödemesiz seçenek var; Garanti BBVA, Albaraka ve DenizBank'ta 12-60 ay Euro paketleri mevcut${discountShortNote}. Model bazında Euro taksitlerini aşağıdaki sayfada görebilirsiniz. Üstyapıyı beklemeden şasi faturası da kesebiliyoruz.\n\n` +
        discountLine +
        `${link}\n\n` +
        sig
      );
    }

    // KISA MERAK MESAJI (reklam kokmayan, 2-3 cümle)
    if (hookStyle === 'curiosity_short') {
      if (selectedChannelId === 'wa_ozel' || selectedChannelId === 'wa_musteri') {
        const prefix = vipCompanyName.trim() ? `${vipCompanyName.trim()} — ` : '';
        return (
          `${prefix}Selamlar abi, hayırlı işler.\n\n` +
          `Telefonla bölmek istemedim. Elindeki aracı takasa düşüp kalan taksiti${isEurLoanActive ? ' (istersen Euro krediyle)' : ''} ve 2026 fiyatlarını kendin görebileceğin bir sayfa hazırladım${discountShortNote}. Lazım olunca bakarsın:\n\n` +
          `${link}\n\n` +
          sig
        );
      }
      if (selectedChannelId === 'wa_grup') {
        return (
          `Gruptaki herkese hayırlı işler, kazasız seferler.\n\n` +
          `Reklam için değil, işinize yarar diye paylaşıyorum: hangi ehliyetle hangi tonajı taşıyabileceğinizi ve elinizdeki aracı takasa verince ayda ne kadar taksit çıkacağını aşağıdaki sayfadan kendiniz hesaplayabilirsiniz${discountShortNote}.\n\n` +
          eurBonusLine +
          `${link}\n\n` +
          sig
        );
      }
      if (selectedChannelId === 'fb_grup') {
        const groupPrefix = vipCompanyName.trim() ? `${vipCompanyName.trim()} üyelerine ` : 'Gruptaki tüm abilerime ve kardeşlerime ';
        return (
          `${groupPrefix}hayırlı işler, kazasız seferler.\n\n` +
          `Daily 3.5 ton, Daily 7 ton, Eurocargo ve S-Way için 2026 fiyatlarını, takaslı taksit hesabını (1 milyon TL 12 ay %0 faiz) ve 24 farklı üstyapı örneğini bir sayfada topladım${discountShortNote}:\n\n` +
          `${link}\n\n` +
          `Can Murat – IVECO ERC Samsun, 0544 622 59 31`
        );
      }
      if (selectedChannelId === 'instagram') {
        return (
          `Aracınızı takasa verirseniz 2026 IVECO ayda kaça gelir? Kimseye sormadan kendiniz hesaplayabilirsiniz:\n\n` +
          `${link}\n\n` +
          `Can Murat – IVECO ERC Samsun, 0544 622 59 31`
        );
      }
      return (
        `Ticari araç yatırımı planlayanlar için: tonaj ve kasa uyumu, %20 KDV avantajı, Euro kredisi ve takaslı taksit hesabını tek sayfada görebileceğiniz bir araç hazırladık${discountShortNote}.\n\n` +
        `${link}\n\n` +
        `Can Murat – IVECO ERC Samsun Otomotiv, 0544 622 59 31`
      );
    }

    // TAKAS ("Aracım kaç para eder?")
    if (hookStyle === 'tradein_hook') {
      return (
        `Elinizdeki aracı takasa verseniz kaç para sayılır, üstüne ayda ne kadar ödersiniz? Bunu merak edenler için bir hesaplama sayfası hazırladık${discountShortNote}.\n\n` +
        eurBonusLine +
        `Araç kartındaki "Taksit & Takas Hesapla" ile takası düşüp 1 milyon TL'ye 12 ay %0 faizle kalan taksiti görebilirsiniz. Aracınızın 4 fotoğrafını gönderirseniz 15 dakika içinde takas ön fiyatı iletiyoruz.\n\n` +
        `${link}\n\n` +
        sig
      );
    }

    // %20 KDV, AMORTİSMAN & ŞASİ FATURASI
    if (hookStyle === 'tax_hook' || selectedChannelId === 'smmm_kanal') {
      if (selectedChannelId === 'smmm_kanal') {
        const greet = vipCompanyName.trim() ? `Sayın ${vipCompanyName.trim()},` : 'Değerli mali müşavirimiz,';
        return (
          `${greet}\n\n` +
          `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. Yıl sonunda yüksek KDV veya gelir/kurumlar vergisi çıkacak mükellefleriniz için ticari araç tarafındaki avantajları kısaca paylaşmak istedim${discountShortNote}:\n\n` +
          `1. Faturadaki %20 KDV'nin tamamı indirilecek KDV olarak tek seferde mahsup edilir.\n` +
          `2. Ticari araçta kıst amortisman sınırı yok; yılın son ayında kesilen faturada da 1. yıl %20 amortisman gider yazılır.\n` +
          `3. Kasa veya frigo imalatını beklemeden şasi faturasını hemen kesebiliyoruz.\n` +
          `4. Kampanya: 1.000.000 TL 12 ay %0 faiz (aylık 83.333 TL), ihracatçılar için Euro kredisi.\n\n` +
          `Model bazında KDV tutarlarını aşağıdaki sayfadan inceleyebilir, mükellefinizle paylaşabilirsiniz:\n\n` +
          `${link}\n\n` +
          `Saygılarımla,\n` +
          sig
        );
      }
      return (
        `Yıl sonunda vergi ödemek yerine filosunu yenilemeyi düşünen işletmeler için kısa bir not${discountShortNote}:\n\n` +
        `- 2026 model IVECO alımlarında faturadaki %20 KDV'nin tamamı ödenecek KDV'den düşülebiliyor.\n` +
        `- Ticari araçta kıst amortisman sınırı olmadığı için 1. yıl %20 amortisman gider yazılabiliyor.\n` +
        `- Üstyapıyı beklemeden şasi faturası kesiyoruz; 1.000.000 TL 12 ay %0 faiz kampanyası da geçerli.\n\n` +
        eurBonusLine +
        `Araç kartlarındaki "Teknik & KDV Detayı" bölümünden kendi hesabınızı görüp mali müşavirinize iletebilirsiniz:\n\n` +
        `${link}\n\n` +
        sig
      );
    }

    if (selectedChannelId === 'wa_musteri') {
      return (
        `Merhaba, hayırlı işler.\n\n` +
        `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. 2026 model Daily, Eurocargo, S-Way ve T-Way fiyat listemizi, banka kredi oranlarını ve takas hesaplamasını aşağıdaki sayfada bulabilirsiniz.\n\n` +
        discountLine +
        eurBonusLine +
        `Elinizdeki aracı takasa düşüp 1 milyon TL 12 ay %0 faizle kalan taksiti görebilir, isterseniz aracınızın 4 fotoğrafını gönderip 15 dakikada takas ön fiyatı alabilirsiniz.\n\n` +
        `${link}\n\n` +
        sig
      );
    }

    if (selectedChannelId === 'wa_grup') {
      return (
        `Gruptaki herkese hayırlı işler, kazasız seferler.\n\n` +
        `IVECO ERC Samsun'dan Can Murat. 2026 fiyatlarını, takas ve kredi hesaplamasını tek sayfada topladım; ihtiyacı olan bakabilir.\n\n` +
        discountLine +
        eurBonusLine +
        `- Ehliyete göre araçlar: Daily 3.5 ton (B), Daily 7 ton (C1/C), Eurocargo (C), S-Way çekici (CE), T-Way damper/mikser\n` +
        `- Takaslı taksit: 1 milyon TL 12 ay %0 faiz veya banka oranları\n` +
        `- Yıl sonu: şasi faturası hemen kesilir, %20 KDV indirilebilir\n` +
        `- Takas: aracınızın 4 fotoğrafıyla 15 dakikada ön fiyat\n\n` +
        `${link}\n\n` +
        sig
      );
    }

    if (selectedChannelId === 'fb_grup') {
      const groupTitle = vipCompanyName.trim() ? `${vipCompanyName.trim()} üyeleri için ` : '';
      return (
        `Gruptaki tüm abilerime ve kardeşlerime hayırlı işler, bol kazançlar.\n\n` +
        `${groupTitle}IVECO ERC Samsun Otomotiv olarak 2026 şasi fiyatlarını, takas ve kredi hesaplamasını tek sayfada topladık.\n\n` +
        discountLine +
        eurBonusLine +
        `- Ehliyete göre araçlar: Daily 3.5 ton (B), Daily 7 ton (C1/C), Eurocargo (C), S-Way çekici ve T-Way\n` +
        `- 24 gerçek üstyapı örneği: tente, kapalı kasa, frigo, damper, vinç, oto kurtarıcı\n` +
        `- %20 KDV ve amortisman tablosu, üstyapıyı beklemeden şasi faturası\n` +
        `- Takaslı taksit: 1.000.000 TL 12 ay %0 faiz, ihracatçılar için Euro kredisi\n` +
        `- Takas: aracınızın 4 fotoğrafıyla 15 dakikada ön fiyat\n\n` +
        `${link}\n\n` +
        `Can Murat – IVECO ERC Samsun Otomotiv, 0544 622 59 31`
      );
    }

    if (selectedChannelId === 'instagram') {
      return (
        `Aracınızı takasa verirseniz 2026 IVECO ayda kaça gelir? Kendiniz hesaplayabilirsiniz.\n\n` +
        discountLine +
        eurBonusLine +
        `Sayfada neler var:\n` +
        `- Takaslı kredi hesabı (1.000.000 TL 12 ay %0 faiz, ihracatçılar için Euro kredisi)\n` +
        `- Yıl sonu %20 KDV ve amortisman tablosu\n` +
        `- 4 fotoğrafla 15 dakikada takas ön değerlemesi\n` +
        `- Fiyatı 24 saat ücretsiz sabitleme\n\n` +
        `Link profilde ve hikayede:\n` +
        `${link}\n\n` +
        `Can Murat – IVECO ERC Samsun, 0544 622 59 31`
      );
    }

    // linkedin
    return (
      `Ticari araç ve filo yatırımı planlayan firmalar için hazırladığımız fiyat ve finansman sayfası yayında.\n\n` +
      discountLine +
      eurBonusLine +
      `Sayfada:\n` +
      `1. Tonaj, üstyapı ve ehliyete göre 2026 Daily (3.5-7 ton), Eurocargo, S-Way ve T-Way eşleştirmesi\n` +
      `2. Takas peşinatıyla %0 faizli TL kredisi ve ihracatçılar için Euro kredisi hesabı\n` +
      `3. Mali müşavirinize iletebileceğiniz %20 KDV, amortisman ve şasi faturası özeti\n` +
      `4. 4 fotoğrafla 15 dakikada takas değerlemesi ve 24 saat ücretsiz fiyat sabitleme\n\n` +
      `${link}\n\n` +
      `Can Murat – IVECO ERC Samsun Otomotiv, 0544 622 59 31\n\n` +
      `#IVECO #Lojistik #FiloYönetimi #TicariAraç #Samsun`
    );
  }, [
    selectedChannelId,
    selectedBankObj,
    mailTemplate,
    selectedVehicleGroups,
    hookStyle,
    channelGeneratedLink,
    vipCompanyName,
    vipTone,
    enableExporterEurLoan,
    enableChannelDiscount,
    channelDiscountType,
    channelDiscountValue
  ]);

  // --- SEKME 3 (MADDE 4): YENİ BÖLGE HEDEF LİSTELERİ (GSM & MAİL) + CRM & RADAR TARAMASI ---
  useEffect(() => {
    const normalizePhoneKey = (p) => {
      const digits = String(p || '').replace(/\D/g, '');
      if (digits.length < 10) return '';
      return digits.slice(-10);
    };

    const seedList = REGIONAL_PROSPECTS_DIRECTORY.map(item => {
      const pKey = normalizePhoneKey(item.phone);
      return {
        key: item.id,
        phoneKey: pKey || item.id,
        phone: item.phone || '',
        email: item.email || '',
        isGsm: pKey.startsWith('5'),
        customerId: null,
        name: item.name,
        contact: item.contact || '',
        city: item.city || 'Samsun',
        model: item.model || '2026 IVECO Şasi',
        groups: item.groups || [],
        category: item.category,
        sourceType: 'directory',
        sourceBadge: `${item.subGroup}`
      };
    });

    if (taxRadarTargets.length === 0) {
      setTaxRadarTargets(seedList);
    }

    if (studioMode !== 'tax_radar') return;
    let active = true;
    const loadTargets = async () => {
      setTaxRadarLoading(true);
      try {
        const [crmRes, radarRes] = await Promise.allSettled([
          crmApi.getCustomers({ page_size: 100 }),
          discoveryApi.getIntentSignals({ limit: 150 })
        ]);
        const mapByKey = new Map();
        seedList.forEach(s => mapByKey.set(s.phoneKey || s.key, s));

        if (radarRes.status === 'fulfilled') {
          const signals = radarRes.value?.data || [];
          signals.forEach(s => {
            const pKey = normalizePhoneKey(s.phone);
            if (!pKey) return;
            const rawName = (s.matched_customer_name || s.company_name || '').trim();
            const isAnon = !rawName || rawName.toLowerCase().includes('anonim') || rawName.toLowerCase().includes('ziyaretçi');
            if (!mapByKey.has(pKey)) {
              mapByKey.set(pKey, {
                key: `radar_${pKey}`,
                phoneKey: pKey,
                phone: s.phone,
                email: '',
                isGsm: pKey.startsWith('5'),
                customerId: s.matched_customer_id || null,
                name: isAnon ? 'Niyet Radarı Ziyaretçisi' : rawName,
                city: s.city || 'Samsun',
                model: s.target_model || '2026 IVECO Şasi',
                groups: [],
                category: 'radar',
                sourceType: 'radar',
                sourceBadge: 'Niyet Radarı'
              });
            }
          });
        }

        if (crmRes.status === 'fulfilled') {
          const items = crmRes.value?.data?.items || crmRes.value?.data || [];
          items.forEach(c => {
            const pKey = normalizePhoneKey(c.phone);
            const mapKey = pKey || `crm_${c.id}`;
            const existing = mapByKey.get(mapKey);
            if (existing && existing.sourceType === 'directory') return;
            mapByKey.set(mapKey, {
              key: `crm_${c.id}`,
              phoneKey: mapKey,
              phone: c.phone || '',
              email: c.email || existing?.email || '',
              isGsm: pKey.startsWith('5'),
              customerId: c.id,
              name: c.company_name || c.contact_person || existing?.name || 'Kayıtlı Müşteri',
              city: c.city || existing?.city || 'Samsun',
              model: existing?.model || c.interested_model || '2026 IVECO Şasi',
              groups: [],
              category: 'crm',
              sourceType: existing ? 'both' : 'crm',
              sourceBadge: existing ? 'CRM + radarda inceledi' : 'CRM kayıtlı müşteri'
            });
          });
        }

        if (active) {
          setTaxRadarTargets(Array.from(mapByKey.values()));
        }
      } catch {
        // ignore
      } finally {
        if (active) setTaxRadarLoading(false);
      }
    };
    loadTargets();
    return () => { active = false; };
  }, [studioMode]);

  const buildTaxRadarCustomerLink = (target) => {
    const baseOrigin = (origin || PUBLIC_ORIGIN).replace(/\/$/, '');
    const params = new URLSearchParams();
    if (target.customerId) params.set('cid', String(target.customerId));
    if (target.name && !target.name.includes('Ziyaretçisi')) params.set('company', target.name);
    if (target.phoneKey && /^\d{10}$/.test(target.phoneKey)) params.set('phone', target.phoneKey);
    if (Array.isArray(target.groups) && target.groups.length > 0) {
      params.set('groups', target.groups.join(','));
    }
    if (taxRadarTemplate === 'ihracat_euro') {
      params.set('loan', 'eur');
    }
    params.set('ref', target.category === 'smmm_odalar' ? 'smmm_kanal' : taxRadarTemplate === 'ihracat_euro' ? 'ihracat_euro' : 'yilsonu_kdv_tarama');
    return shortenPortalLink(`${baseOrigin}/fiyat-listesi?${params.toString()}`);
  };

  const buildTaxRadarCustomerMessage = (target) => {
    const link = buildTaxRadarCustomerLink(target);
    const hasRealName = target.name && !target.name.includes('Ziyaretçisi') && !target.name.includes('Kayıtlı Müşteri');
    const titlePrefix = hasRealName ? `${target.name} — ` : '';
    const modelNote = target.model && target.model !== 'Genel Fiyat Listesi' ? `${target.model} dahil ` : '';
    const sig = `Can Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`;

    if (taxRadarTemplate === 'ihracat_euro') {
      return (
        `${titlePrefix}Merhaba, hayırlı işler.\n\n` +
        `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
        `Döviz geliri olan firmalar 32 sayılı karar kapsamında ticari aracı Euro kredisiyle alabiliyor. Kuveyt Türk'te %0 kâr payı veya 6 ay ödemesiz seçenek var; Garanti BBVA, Albaraka ve DenizBank'ta 12-60 ay Euro paketleri mevcut. ${modelNote}2026 modellerin Euro taksitlerini aşağıdaki sayfada görebilirsiniz. Üstyapıyı beklemeden şasi faturası kesip %20 KDV avantajını bu dönem kullanmanız da mümkün.\n\n` +
        `${link}\n\n` +
        sig
      );
    }

    if (target.category === 'beton_hafriyat') {
      return (
        `${titlePrefix}Merhaba, hayırlı işler.\n\n` +
        `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
        `Beton, hafriyat ve şantiye işleriniz için T-Way, S-Way ve Daily fiyatlarını içeren bir sayfa hazırladım. Örnek olarak 12 teker T-Way mikser şasisi nakit 5.750.000 TL (liste 6.075.000 TL), 12 teker hafriyat şasisi nakit 5.850.000 TL (liste 6.175.000 TL). %20 KDV mahsubu tablosu da sayfada var.\n\n` +
        `${link}\n\n` +
        sig
      );
    }

    if (target.category === 'karoser_servis') {
      return (
        `${titlePrefix}Ustam selamlar, kolay gelsin.\n\n` +
        `IVECO ERC Samsun'dan Can Murat. Kasa yaptırmaya gelen ya da eski aracına masraf çıkıp sıfıra geçmek isteyen müşterin olursa beraber çalışalım. 2026 şasi ölçüleri, peşin ve kredili fiyatlar ile takas hesabı aşağıdaki sayfada, elinin altında dursun.\n\n` +
        `${link}\n\n` +
        sig
      );
    }

    if (taxRadarTemplate === 'kurumsal_vergi') {
      return (
        `Sayın ${hasRealName ? `${target.name} yönetimi` : 'yetkili'},\n\n` +
        `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
        `Yıl sonunda yüksek KDV veya kurumlar/gelir vergisi ödemek yerine filonuzu yenilemeyi düşünürseniz diye kısa bir bilgi paylaşmak istedim:\n\n` +
        `- Ticari araç faturasındaki %20 KDV'nin tamamı ödenecek KDV'den tek seferde mahsup edilir.\n` +
        `- Ticari araçta kıst amortisman sınırı yok; 1. yıl %20 amortisman gider yazılır.\n` +
        `- Kasa veya frigo imalatını beklemeden şasi faturasını hemen kesiyoruz, vergi avantajını bu yıl kullanabilirsiniz.\n` +
        `- Finansman: 1.000.000 TL 12 ay %0 faiz (aylık 83.333 TL) veya ihracatçılar için Euro kredisi.\n\n` +
        `Firmanıza göre hazırlanmış KDV ve kampanya tablosunu aşağıdaki sayfadan inceleyip mali müşavirinize iletebilirsiniz:\n\n` +
        `${link}\n\n` +
        `Saygılarımla,\n` +
        sig
      );
    }

    if (taxRadarTemplate === 'smmm_muhasebe' || target.category === 'smmm_odalar') {
      return (
        `${titlePrefix}Merhaba, hayırlı işler.\n\n` +
        `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. Yıl sonu KDV ve vergi hesabını mali müşavirinizle kolayca yapabilmeniz için ${modelNote}2026 model ticari araçlarımızın KDV hariç tutarlarını, %20 indirilecek KDV'yi, 1. yıl amortismanı ve 1 milyon TL %0 faiz kampanyasını bir tabloda topladım.\n\n` +
        `Kasa, frigo veya tente imalatını beklemeden şasi faturasını hemen kesip bu yılın vergisinden düşebiliyoruz.\n\n` +
        `${link}\n\n` +
        sig
      );
    }

    // Default: 'esnaf_kdv' (Samimi esnaf, yıl sonu KDV & şasi faturası)
    return (
      `${titlePrefix}Abi selamlar, hayırlı işler.\n\n` +
      `Sene sonu yaklaşıyor; vergi ödemek yerine aracı yenilemeyi düşünürsen diye haber vereyim dedim. Kasa sırasını beklemeden şasi faturanı hemen kesebiliyoruz. Böylece aracın %20 KDV'sinin tamamını ve 1. yıl amortismanını bu yılın vergisinden düşebiliyorsun.\n\n` +
      `Elindeki aracı takasa düşüp 1 milyon TL 12 ay %0 faizle (aylık 83.333 TL) kalan taksiti ve KDV tablosunu aşağıdaki sayfada görebilirsin.\n\n` +
      `${link}\n\n` +
      sig
    );
  };

  const buildAdrLink = (target) => {
    const baseOrigin = (origin || PUBLIC_ORIGIN).replace(/\/$/, '');
    return `${baseOrigin}/adr/${target.phoneKey ? `?t=${target.phoneKey}` : ''}`;
  };

  const buildAdrMessage = (target) => {
    const link = buildAdrLink(target);
    const greeting = target.contact ? `Sayın ${target.contact},` : 'Sayın yetkili,';
    const sig = `Saygılarımla,\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`;
    const useAccountant = adrTemplate === 'muhasebeci' || (adrTemplate === 'auto' && target.isAccountant);
    const year = new Date().getFullYear();
    const sample = splitVehicleTaxes(ADR_VEHICLES[0]);
    const tl = (n) => `${n.toLocaleString('tr-TR')} TL`;

    if (useAccountant) {
      return (
        `${greeting}\n\n` +
        `IVECO ERC Samsun'dan Can Murat. ADR'li taşıma yapan müşterileriniz için yıl sonu araç alımının vergi tablosunu paylaşmak istedim.\n\n` +
        `*31 Aralık ${year} tarihine kadar kesilen faturada:*\n` +
        `• %20 KDV'nin tamamı indirilir\n` +
        `• %4 ÖTV gider yazılabilir veya maliyete eklenebilir (VUK 262)\n` +
        `• Kamyon ve çekicide kıst amortisman yok, %20 tam yıl ayrılır\n\n` +
        `Örnek, Eurocargo 150E21: KDV ${tl(sample.kdv)}, ÖTV ${tl(sample.otv)}.\n\n` +
        `S-Way çekici, Eurocargo 150E21 ve 160E32 için KDV ve ÖTV ayrı tablo:\n` +
        `${link}\n\n` +
        sig
      );
    }

    return (
      `${greeting}\n\n` +
      `IVECO ERC Samsun'dan Can Murat. ADR'li taşımaya uyumlu araçlarımız için yıl sonu vergi avantajını kısaca paylaşmak istedim.\n\n` +
      `*31 Aralık ${year} tarihine kadar faturalanan araçta:*\n` +
      `• %20 KDV'nin tamamını indirirsiniz\n` +
      `• %4 ÖTV'yi gider yazabilirsiniz\n` +
      `• 1. yıl amortismanını tam ayırırsınız\n\n` +
      `Örnek, Eurocargo 150E21: KDV ${tl(sample.kdv)}, ÖTV ${tl(sample.otv)}.\n\n` +
      `ADR uyumlu modeller: Eurocargo 150E21, S-Way çekici (tüm modeller) ve Eurocargo 160E32.\n\n` +
      `Fiyatlar, KDV ve ÖTV ayrı ayrı:\n` +
      `${link}\n\n` +
      sig
    );
  };

  const markAdrSent = (target) => {
    const updated = { ...sentAdrPhones, [target.phoneKey]: new Date().toISOString() };
    setSentAdrPhones(updated);
    try { window.localStorage.setItem(ADR_OUTREACH_SENT_KEY, JSON.stringify(updated)); } catch {}
  };

  const handleSendAdrToTarget = (target) => {
    const msg = buildAdrMessage(target);
    openWhatsAppChat(target.phoneKey, msg);
    markAdrSent(target);
    crmApi.bulkMarkVipSent({
      phones: [target.phoneKey],
      names: [target.name].filter(Boolean),
      note: '[Dashboard ADR akaryakıt] ADR araç linki WhatsApp ile gönderildi.'
    }).catch(() => {});
    logSent({
      kind: 'vip_link',
      channel: 'whatsapp',
      recipient_name: target.name || target.contact || null,
      recipient_phone: target.phone,
      body: msg,
      link: buildAdrLink(target),
      source: 'Dashboard · ADR akaryakıt',
    });
    toast.success(`${target.name || target.contact || target.phone} için ADR mesajı WhatsApp'ta açıldı`);
  };

  const adrQuickTarget = parseAdrPaste(adrQuick).targets[0] || null;

  const handleSendAdrQuick = (e) => {
    e.preventDefault();
    if (!adrQuickTarget) {
      toast.error('Önce telefon numarasını yazın (05xx xxx xx xx)');
      return;
    }
    handleSendAdrToTarget(adrQuickTarget);
    setAdrQuick('');
  };

  const handleCopyAdrMessage = (target) => {
    const msg = buildAdrMessage(target);
    navigator.clipboard.writeText(msg);
    logSent({
      kind: 'vip_link',
      channel: 'copy',
      status: 'prepared',
      recipient_name: target.name || target.contact || null,
      recipient_phone: target.phone,
      body: msg,
      link: buildAdrLink(target),
      source: 'Dashboard · ADR akaryakıt',
    });
    toast.success('ADR mesajı ve özel link kopyalandı');
  };

  const handleSendTaxRadarToTarget = (target) => {
    const msg = buildTaxRadarCustomerMessage(target);
    openWhatsAppChat(target.phoneKey || target.phone, msg);
    const updated = { ...sentTaxPhones, [target.phoneKey]: new Date().toISOString() };
    setSentTaxPhones(updated);
    try {
      window.localStorage.setItem(TAX_OUTREACH_SENT_KEY, JSON.stringify(updated));
    } catch {}
    crmApi.bulkMarkVipSent({
      phones: [target.phoneKey || target.phone].filter(Boolean),
      names: [target.name].filter(Boolean),
      note: '[Dashboard Vergi Radarı] VIP link WhatsApp ile gönderildi.'
    }).catch(() => {});
    logSent({
      kind: 'vip_link',
      channel: 'whatsapp',
      customer_id: target.customerId || null,
      recipient_name: target.name,
      recipient_phone: target.phone || target.phoneKey,
      body: msg,
      link: buildTaxRadarCustomerLink(target),
      source: 'Dashboard · Vergi radarı',
    });
    toast.success(`${target.name} için özel mesaj WhatsApp'ta açıldı`);
  };

  const handleSendMailToTarget = (target) => {
    const baseOrigin = (origin || PUBLIC_ORIGIN).replace(/\/$/, '');
    const mailParams = new URLSearchParams();
    if (target.name && !target.name.includes('Ziyaretçisi')) mailParams.set('company', target.name);
    if (Array.isArray(target.groups) && target.groups.length > 0) {
      mailParams.set('groups', target.groups.join(','));
    }
    if (taxRadarTemplate === 'ihracat_euro') {
      mailParams.set('loan', 'eur');
    }
    mailParams.set('ref', 'mail_kurumsal');
    const link = `${baseOrigin}/fiyat-listesi?${mailParams.toString()}`;
    const cleanBody = buildTaxRadarCustomerMessage(target).replace(/\*/g, '').replace(buildTaxRadarCustomerLink(target), link);
    const hasRealName = target.name && !target.name.includes('Ziyaretçisi') && !target.name.includes('Kayıtlı Müşteri');
    const subject = `${hasRealName ? `${target.name} – ` : ''}IVECO 2026 fiyatları, KDV avantajı ve finansman`;
    const mailtoUrl = `mailto:${encodeURIComponent(target.email || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(cleanBody)}`;
    window.location.href = mailtoUrl;
    logSent({
      kind: 'mail',
      channel: 'mail_app',
      status: 'prepared',
      customer_id: target.customerId || null,
      recipient_name: target.name,
      recipient_email: target.email,
      subject,
      body: cleanBody,
      link,
      source: 'Dashboard · Vergi radarı',
    });
    const updated = { ...sentTaxPhones, [target.phoneKey]: new Date().toISOString() };
    setSentTaxPhones(updated);
    try {
      window.localStorage.setItem(TAX_OUTREACH_SENT_KEY, JSON.stringify(updated));
    } catch {}
    toast.success(`${target.name} için hazır kurumsal E-Posta açılıyor...`);
  };

  const filteredTaxRadarTargets = useMemo(() => {
    return taxRadarTargets.filter(t => {
      const isSent = Boolean(sentTaxPhones[t.phoneKey]);
      if (taxRadarFilter === 'unsent' && isSent) return false;
      if (taxRadarFilter === 'crm' && t.sourceType !== 'crm' && t.sourceType !== 'both') return false;
      if (taxRadarFilter === 'radar' && t.sourceType !== 'radar' && t.sourceType !== 'both') return false;
      if (taxRadarFilter === 'all_new' && t.sourceType !== 'directory') return false;
      if (['karoser_servis', 'beton_hafriyat', 'hal_gida_soguk', 'nakliye_ambar', 'smmm_odalar'].includes(taxRadarFilter)) {
        if (t.category !== taxRadarFilter) return false;
      }
      if (taxRadarSearch.trim()) {
        const q = taxRadarSearch.toLowerCase();
        const match =
          (t.name && t.name.toLowerCase().includes(q)) ||
          (t.phone && t.phone.toLowerCase().includes(q)) ||
          (t.email && t.email.toLowerCase().includes(q)) ||
          (t.city && t.city.toLowerCase().includes(q)) ||
          (t.model && t.model.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [taxRadarTargets, sentTaxPhones, taxRadarFilter, taxRadarSearch]);

  // --- SEKME 2 FONKSİYONLARI (DERNEK / ODA / KOOPERATİF / SMMM) ---
  const inferPartnerMetaFromName = (rawName) => {
    const lower = (rawName || '').toLocaleLowerCase('tr-TR');
    if (lower.includes('taşıyıcı') || lower.includes('tasiyici') || lower.includes('nakliye') || lower.includes('şoför') || lower.includes('sofor') || lower.includes('lojistik') || lower.includes('kooperatif') || lower.includes('kamyon') || lower.includes('ambar')) {
      return { icon: '', sector: 'nakliye_lojistik' };
    }
    if (lower.includes('inşaat') || lower.includes('insaat') || lower.includes('müteahhit') || lower.includes('muteahhit') || lower.includes('simder') || lower.includes('beton') || lower.includes('hafriyat') || lower.includes('şantiye')) {
      return { icon: '', sector: 'insaat_beton' };
    }
    if (lower.includes('gıda') || lower.includes('gida') || lower.includes('hal') || lower.includes('toptancı') || lower.includes('meyve') || lower.includes('sebze') || lower.includes('soğuk') || lower.includes('fırın') || lower.includes('market')) {
      return { icon: '', sector: 'gida_soguk' };
    }
    if (lower.includes('arıcı') || lower.includes('arici') || lower.includes('bal')) {
      return { icon: '', sector: 'tarim_yem' };
    }
    if (lower.includes('ziraat') || lower.includes('tarım') || lower.includes('tarim') || lower.includes('çiftçi') || lower.includes('yem') || lower.includes('süt') || lower.includes('hayvancılık')) {
      return { icon: '', sector: 'tarim_yem' };
    }
    if (lower.includes('smmm') || lower.includes('müşavir') || lower.includes('musavir') || lower.includes('muhasebe')) {
      return { icon: '', sector: 'all' };
    }
    return { icon: '', sector: 'all' };
  };

  const handleSelectPreset = (preset) => {
    setSelectedId(preset.id);
    setShortName(preset.shortName);
    setFullName(preset.fullName);
    setLogoUrl(preset.logoUrl || '');
    setIcon(preset.icon || '');
    setDiscountType(preset.discountType || 'amount');
    setDiscountValue(preset.discountValue ?? 50000);
    setDefaultSector(preset.defaultSector || 'all');
    setExtraPerk(preset.extraPerk || '');
  };

  const handleShortNameChange = (newVal) => {
    setSelectedId('custom');
    setShortName(newVal);
    setFullName(newVal);
    setLogoUrl('');
    const inferred = inferPartnerMetaFromName(newVal);
    setIcon(inferred.icon);
    setDefaultSector(inferred.sector);
  };

  const handleStartNewCustom = () => {
    setSelectedId('custom');
    setShortName('');
    setFullName('');
    setLogoUrl('');
    setIcon('');
    setDiscountType('amount');
    setDiscountValue(40000);
    setDefaultSector('nakliye_lojistik');
    setExtraPerk('');
    toast.success('Yeni dernek / kooperatif alanı temizlendi — kurum adını aşağıya yazabilirsin');
  };

  const currentConfig = useMemo(() => {
    const cleanShort = shortName.trim() || 'Özel protokol';
    const rawFull = fullName.trim();
    const shortLower = cleanShort.toLocaleLowerCase('tr-TR');
    const fullLower = rawFull.toLocaleLowerCase('tr-TR');

    // Eğer kısa ad değiştirilmiş ama tam kurum başlığında eski preset'in ("Arıcılar Birliği", "SİMDER" vb.) adı kalmışsa otomatik kısa adı kullan!
    const stalePresetKeywords = ['arıcılar', 'aricilar', 'simder', 'şoförler', 'ziraat odası', 'gıda toptancıları', 'samsun tso', 'smmm'];
    const hasStaleFull = stalePresetKeywords.some(kw => fullLower.includes(kw) && !shortLower.includes(kw));
    const effectiveFullName = (!rawFull || hasStaleFull) ? cleanShort : rawFull;

    const inferred = inferPartnerMetaFromName(cleanShort);
    const effectiveIcon = (icon === '🐝' && !shortLower.includes('arı') && !shortLower.includes('ari'))
      ? inferred.icon
      : (icon || inferred.icon || '');
    const effectiveSector = (defaultSector === 'tarim_yem' && !shortLower.includes('arı') && !shortLower.includes('ziraat') && !shortLower.includes('tarım') && !shortLower.includes('yem'))
      ? inferred.sector
      : defaultSector;

    const numDisc = Number(discountValue) || 0;
    const dynamicPerk = discountType === 'percent'
      ? `${cleanShort} üyelerine özel %${numDisc} kurumsal protokol iskontosu + 1M TL %0 faiz avantajı`
      : `${cleanShort} üyelerine özel araç başı ${numDisc.toLocaleString('tr-TR')} ₺ protokol indirimi + 1M TL %0 faiz avantajı`;

    return {
      id: selectedId,
      shortName: cleanShort,
      fullName: effectiveFullName,
      logoUrl,
      icon: effectiveIcon,
      discountType,
      discountValue: numDisc,
      defaultSector: effectiveSector,
      extraPerk: dynamicPerk
    };
  }, [selectedId, shortName, fullName, logoUrl, icon, discountType, discountValue, defaultSector]);

  const generatedLink = useMemo(() => buildPartnerShareUrl(origin, currentConfig), [origin, currentConfig]);
  const generatedAnnouncement = useMemo(() => buildPartnerAnnouncementText(origin, currentConfig), [origin, currentConfig]);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(generatedLink);
    logSent({
      kind: 'ozel_link',
      recipient_name: currentConfig.shortName,
      link: generatedLink,
      source: `Dashboard · ${currentConfig.shortName} özel link`,
      channel: 'copy',
      status: 'prepared',
    });
    toast.success(`${currentConfig.shortName} indirimli takip linki kopyalandı`);
  };

  const handleCopyAnnouncement = () => {
    navigator.clipboard.writeText(generatedAnnouncement);
    logSent({
      kind: 'ozel_link',
      recipient_name: currentConfig.shortName,
      link: generatedLink,
      source: `Dashboard · ${currentConfig.shortName} özel link`,
      channel: 'copy',
      status: 'prepared',
      body: generatedAnnouncement,
    });
    toast.success(`${currentConfig.shortName} hazır WhatsApp grup duyuru metni ve linki kopyalandı`);
  };

  const handleSaveAsPreset = () => {
    if (!shortName.trim()) {
      toast.error('Lütfen dernek veya birlik kısa adını yazın.');
      return;
    }
    const updated = saveCustomPartner(currentConfig);
    setCustomPartners(updated);
    if (updated.length > 0) {
      setSelectedId(updated[0].id);
    }
    toast.success(`"${shortName}" hızlı dernek/birlik listene kaydedildi`);
  };

  const handleDeleteCustom = (e, id) => {
    e.stopPropagation();
    const updated = deleteCustomPartner(id);
    setCustomPartners(updated);
    if (selectedId === id) {
      handleSelectPreset(DEFAULT_PARTNER_PROTOCOLS[0]);
    }
    toast.success('Özel protokol şablonu kaldırıldı.');
  };

  const handleSendToPhone = () => {
    const clean = targetPhone.replace(/\D/g, '');
    if (clean.length < 10) {
      toast.error('Doğrudan göndermek için geçerli bir telefon numarası yazın veya "Duyuru Metnini Kopyala" butonunu kullanın.');
      return;
    }
    openWhatsAppChat(clean, generatedAnnouncement);
    logSent({
      kind: 'ozel_link',
      recipient_name: currentConfig.shortName,
      link: generatedLink,
      source: `Dashboard · ${currentConfig.shortName} özel link`,
      channel: 'whatsapp',
      recipient_phone: clean,
      body: generatedAnnouncement,
    });
    toast.success(`WhatsApp açılıyor...`);
  };

  return (
    <div
      className="card glass-card mt-4 mb-6"
      style={{
        border: '1.5px solid rgba(56, 189, 248, 0.45)',
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.96) 0%, rgba(23, 37, 84, 0.92) 100%)',
        boxShadow: '0 12px 34px rgba(2, 132, 199, 0.18)',
        padding: isMobile ? '12px' : '18px 20px',
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        overflowX: 'hidden'
      }}
    >
      {/* Üst Başlık */}
      <div
        onClick={() => setIsExpanded(prev => !prev)}
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          cursor: 'pointer',
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #0284c7 0%, #10b981 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: '20px',
            boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)'
          }}>
            <FiShare2 size={20} />
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: isMobile ? '0.95rem' : '1.06rem', fontWeight: 900, color: '#f8fafc' }}>
                Canlı link, sosyal medya, mali müşavir & yıl sonu KDV tarama üretici
              </h3>
              <span style={{
                background: 'rgba(16, 185, 129, 0.2)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                color: '#34d399',
                fontSize: '11px',
                fontWeight: 800,
                padding: '2px 8px',
                borderRadius: '999px'
              }}>
                WA • Mali müşavir (SMMM) • Facebook grupları • SİMDER/oda • Yıl sonu KDV taraması
              </span>
            </div>
            <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>
              İstediğin mecrayı, mali müşavir protokolünü veya eski müşteri KDV taramasını seç; tıklayan herkes Canlı Müşteri Ayak İzine hangi linkten geldiğiyle düşsün!
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsYilSonuAdOpen(true);
            }}
            style={{
              background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
              border: '1px solid #fde047',
              color: '#0f172a',
              borderRadius: '8px',
              padding: '7px 13px',
              fontSize: '12px',
              fontWeight: 900,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(245, 158, 11, 0.4)'
            }}
          >
            <FiVideo size={15} /> Yıl Sonuna Son 2 Gün — KDV Reklam Videosu (İzle & İndir)
          </button>

          <button
            type="button"
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#cbd5e1',
              borderRadius: '8px',
              padding: '6px 10px',
              fontSize: '12px',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer'
            }}
          >
            {isExpanded ? <><FiChevronUp size={14} /> Daralt</> : <><FiChevronDown size={14} /> Link üreticiyi aç</>}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Üç Ana Mod Sekmesi */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? '1fr' : '1.1fr 1fr 1.15fr 1fr',
            gap: '8px',
            background: 'rgba(2, 6, 23, 0.65)',
            padding: '5px',
            borderRadius: '12px',
            border: '1px solid rgba(255,255,255,0.08)'
          }}>
            <button
              type="button"
              onClick={() => setStudioMode('channels')}
              style={{
                padding: '10px 10px',
                borderRadius: '8px',
                border: studioMode === 'channels' ? '1.5px solid #38bdf8' : 'none',
                background: studioMode === 'channels'
                  ? 'linear-gradient(135deg, rgba(2, 132, 199, 0.38) 0%, rgba(15, 23, 42, 0.9) 100%)'
                  : 'transparent',
                color: studioMode === 'channels' ? '#ffffff' : '#94a3b8',
                fontWeight: 900,
                fontSize: isMobile ? '0.76rem' : '0.79rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              1. WhatsApp • Mali müşavir • FB grupları • Sosyal
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('partners')}
              style={{
                padding: '10px 10px',
                borderRadius: '8px',
                border: studioMode === 'partners' ? '1.5px solid #f59e0b' : 'none',
                background: studioMode === 'partners'
                  ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.35) 0%, rgba(15, 23, 42, 0.9) 100%)'
                  : 'transparent',
                color: studioMode === 'partners' ? '#fde047' : '#94a3b8',
                fontWeight: 900,
                fontSize: isMobile ? '0.76rem' : '0.79rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              2. Dernek, oda & SMMM indirimli linkler
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('tax_radar')}
              style={{
                padding: '10px 10px',
                borderRadius: '8px',
                border: studioMode === 'tax_radar' ? '1.5px solid #10b981' : 'none',
                background: studioMode === 'tax_radar'
                  ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.38) 0%, rgba(15, 23, 42, 0.9) 100%)'
                  : 'transparent',
                color: studioMode === 'tax_radar' ? '#4ade80' : '#94a3b8',
                fontWeight: 900,
                fontSize: isMobile ? '0.76rem' : '0.79rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              3. Yıl sonu KDV & eski müşteri taraması (CRM+radar)
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('adr_akaryakit')}
              style={{
                padding: '10px 10px',
                borderRadius: '8px',
                border: studioMode === 'adr_akaryakit' ? '1.5px solid #f97316' : 'none',
                background: studioMode === 'adr_akaryakit'
                  ? 'linear-gradient(135deg, rgba(249, 115, 22, 0.38) 0%, rgba(15, 23, 42, 0.9) 100%)'
                  : 'transparent',
                color: studioMode === 'adr_akaryakit' ? '#fdba74' : '#94a3b8',
                fontWeight: 900,
                fontSize: isMobile ? '0.76rem' : '0.79rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px'
              }}
            >
              4. ADR'li firmalar (S-Way, 150E21, 160E32) toplu liste
            </button>
          </div>

          {studioMode === 'channels' ? (
            /* =====================================================================
               Mod 1: WhatsApp durum / müşteri / özel müşteri / Facebook grupları / Instagram / LinkedIn
               ===================================================================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0, maxWidth: '100%' }}>
              {/* 1. Mecra Seçimi */}
              <div style={{ minWidth: 0, maxWidth: '100%' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: '7px' }}>
                  1. Hangi kanal için link & mesaj üretmek istiyorsun?
                </div>
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fit, minmax(128px, 1fr))',
                  gap: '7px',
                  width: '100%',
                  minWidth: 0
                }}>
                  {SOCIAL_CHANNELS.map(ch => {
                    const isSel = selectedChannelId === ch.id;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => {
                          setSelectedChannelId(ch.id);
                          if (ch.id === 'mail_kurumsal' || ch.id === 'fb_grup') {
                            setVipSelectedCustomer(null);
                            setVipPhone('');
                          }
                        }}
                        style={{
                          padding: '10px 8px',
                          borderRadius: '8px',
                          background: isSel
                            ? 'linear-gradient(135deg, rgba(2, 132, 199, 0.35) 0%, rgba(15, 23, 42, 0.95) 100%)'
                            : 'rgba(15, 23, 42, 0.8)',
                          border: isSel ? `2px solid ${ch.color}` : '1px solid rgba(148, 163, 184, 0.2)',
                          color: isSel ? '#ffffff' : '#cbd5e1',
                          fontWeight: isSel ? 900 : 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                          textAlign: 'center',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '3px',
                          boxShadow: isSel ? `0 4px 14px ${ch.color}33` : 'none'
                        }}
                      >
                        <span>{ch.label}</span>
                        <span style={{ fontSize: '11px', color: isSel ? '#7dd3fc' : '#64748b', fontWeight: 600, lineHeight: 1.2 }}>
                          {ch.shortDesc.slice(0, 34)}...
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* BANKACILARA ÖZEL TEK BANKA SEÇİCİ KUTUSU */}
              {selectedChannelId === 'banka_kanal' && (
                <div style={{
                  background: `linear-gradient(135deg, ${selectedBankObj.color || '#0284c7'}28 0%, rgba(15, 23, 42, 0.95) 100%)`,
                  border: `1.5px solid ${selectedBankObj.color || '#38bdf8'}`,
                  borderRadius: '12px',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 900, color: '#fff' }}>
                        Hangi bankanın portföy yöneticisine / müşterisine link göndereceksin?
                      </div>
                      <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '2px' }}>
                        Seçtiğin bankanın linkini gönderdiğinde müşterinin ve bankacının ekranında <strong style={{ color: '#4ade80' }}>SADECE {selectedBankObj.name}</strong> oranları, vade paketleri ve logosu görünür; diğer bankalar gizlenir!
                      </div>
                    </div>

                    {/* Açılış Sekmesi Seçimi */}
                    <div style={{ display: 'flex', gap: '5px', background: 'rgba(2, 6, 23, 0.75)', padding: '4px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)' }}>
                      <button
                        type="button"
                        onClick={() => setBankOpenTab('krediler')}
                        style={{
                          padding: '5px 9px',
                          borderRadius: '6px',
                          border: bankOpenTab === 'krediler' ? '1px solid #38bdf8' : 'none',
                          background: bankOpenTab === 'krediler' ? 'rgba(2, 132, 199, 0.35)' : 'transparent',
                          color: bankOpenTab === 'krediler' ? '#fff' : '#94a3b8',
                          fontSize: '0.69rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        Doğrudan {selectedBankObj.shortName} kredi tablosu açılsın
                      </button>
                      <button
                        type="button"
                        onClick={() => setBankOpenTab('fiyatlar')}
                        style={{
                          padding: '5px 9px',
                          borderRadius: '6px',
                          border: bankOpenTab === 'fiyatlar' ? '1px solid #10b981' : 'none',
                          background: bankOpenTab === 'fiyatlar' ? 'rgba(16, 185, 129, 0.3)' : 'transparent',
                          color: bankOpenTab === 'fiyatlar' ? '#fff' : '#94a3b8',
                          fontSize: '0.69rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        Fiyat listesi açılsın ({selectedBankObj.shortName} kilitli)
                      </button>
                    </div>
                  </div>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
                    gap: '7px'
                  }}>
                    {BANK_LIST.map(bank => {
                      const isBankSel = selectedBankChannelId === bank.id;
                      return (
                        <button
                          key={bank.id}
                          type="button"
                          onClick={() => setSelectedBankChannelId(bank.id)}
                          style={{
                            padding: '8px 8px',
                            borderRadius: '8px',
                            border: isBankSel ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.14)',
                            background: isBankSel
                              ? bank.bgGradient
                              : 'rgba(2, 6, 23, 0.78)',
                            color: '#fff',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            gap: '2px',
                            textAlign: 'left',
                            boxShadow: isBankSel ? '0 6px 16px rgba(0,0,0,0.4)' : 'none'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                            <span style={{ fontSize: '0.75rem', fontWeight: 900 }}>
                              {bank.icon} {bank.shortName}
                            </span>
                            {isBankSel && (
                              <span style={{ fontSize: '11px', background: 'rgba(255,255,255,0.22)', padding: '1px 5px', borderRadius: '4px', fontWeight: 900 }}>
                                SEÇİLİ
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: '11px', color: isBankSel ? 'rgba(255,255,255,0.9)' : '#94a3b8', fontWeight: 600 }}>
                            {bank.badge}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Özel Müşteri Bilgileri & İsteğe Bağlı Özel İndirim / Sektör */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)',
                gap: '12px',
                background: 'rgba(15, 23, 42, 0.78)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '12px',
                padding: isMobile ? '10px' : '12px',
                width: '100%',
                maxWidth: '100%',
                boxSizing: 'border-box',
                minWidth: 0
              }}>
                {/* Sol Kutu: Müşteri / Firma / Facebook Grubu / Bankacı Seçimi */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', minWidth: 0, maxWidth: '100%' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#38bdf8', wordBreak: 'break-word', lineHeight: 1.35 }}>
                    {selectedChannelId === 'fb_grup'
                      ? 'Paylaşılacak Facebook grubu adı (opsiyonel - hangi gruptan geldiğini görmek için):'
                      : selectedChannelId === 'banka_kanal'
                        ? `${selectedBankObj.name} şube veya portföy yöneticisi adı (opsiyonel):`
                        : `Müşteri / firma bilgisi ${selectedChannelId === 'wa_ozel' ? '(müşteriye özel açılış başlığı)' : '(opsiyonel - doğrudan WA gönderimi için)'}:`}
                  </div>

                  {/* CRM'den Hızlı Müşteri Bul veya Facebook Grubu / Banka Şubesi Hızlı Etiketleri */}
                  {selectedChannelId === 'fb_grup' ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      {[
                        'Türkiye kamyoncular ve nakliyeciler',
                        'IVECO Daily & Eurocargo kullanıcıları',
                        'Karadeniz nakliyeciler & lojistik',
                        'Kamyon & çekici alım satım grubu',
                        'Oto kurtarıcı & çekici esnafları'
                      ].map(gName => (
                        <button
                          key={gName}
                          type="button"
                          onClick={() => setVipCompanyName(vipCompanyName === gName ? '' : gName)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            border: vipCompanyName === gName ? '1px solid #1877F2' : '1px solid rgba(255,255,255,0.1)',
                            background: vipCompanyName === gName ? 'rgba(24, 119, 242, 0.28)' : 'rgba(255,255,255,0.04)',
                            color: vipCompanyName === gName ? '#93c5fd' : '#94a3b8',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          {gName}
                        </button>
                      ))}
                    </div>
                  ) : selectedChannelId === 'banka_kanal' ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      {[
                        'Samsun ticari şube',
                        'İlkadım şubesi KOBİ portföy',
                        'Atakum şubesi ticari portföy',
                        'Samsun sanayi şubesi',
                        'Bafra / Çarşamba şubesi',
                        'Ordu / Trabzon / Çorum ticari şube'
                      ].map(bName => (
                        <button
                          key={bName}
                          type="button"
                          onClick={() => setVipCompanyName(vipCompanyName === bName ? '' : bName)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            border: vipCompanyName === bName ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.1)',
                            background: vipCompanyName === bName ? 'rgba(2, 132, 199, 0.28)' : 'rgba(255,255,255,0.04)',
                            color: vipCompanyName === bName ? '#7dd3fc' : '#94a3b8',
                            fontSize: '11px',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          {bName}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div style={{ position: 'relative', minWidth: 0, width: '100%' }}>
                      <input
                        type="text"
                        value={vipCustomerSearch}
                        onChange={(e) => setVipCustomerSearch(e.target.value)}
                        placeholder="Kayıtlı müşterilerden ara (örn: Yılmaz, 0532...)"
                        style={{
                          width: '100%',
                          minWidth: 0,
                          boxSizing: 'border-box',
                          padding: '7px 10px',
                          borderRadius: '8px',
                          background: 'rgba(2, 6, 23, 0.85)',
                          border: '1px solid rgba(56, 189, 248, 0.3)',
                          color: '#fff',
                          fontSize: '12px'
                        }}
                      />
                      {vipMatchedCustomers.length > 0 && (
                        <div style={{
                          marginTop: '4px',
                          background: '#020617',
                          border: '1px solid rgba(56, 189, 248, 0.45)',
                          borderRadius: '8px',
                          maxHeight: '130px',
                          overflowY: 'auto',
                          padding: '4px'
                        }}>
                          {vipMatchedCustomers.map(c => (
                            <div
                              key={c.id}
                              onClick={() => {
                                setVipSelectedCustomer(c);
                                setVipCompanyName(cleanCompanyName(c.company_name));
                                setVipPhone(c.phone || '');
                                if (c.email) setVipEmail(c.email);
                                setVipCustomerSearch('');
                                setVipMatchedCustomers([]);
                                toast.success(`${c.company_name} seçildi`);
                              }}
                              style={{
                                padding: '6px 8px',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                fontSize: '12px',
                                color: '#f8fafc',
                                display: 'flex',
                                justifyContent: 'space-between',
                                borderBottom: '1px solid rgba(255,255,255,0.05)'
                              }}
                            >
                              <strong>{c.company_name}</strong>
                              <span style={{ color: '#38bdf8' }}>{c.email || c.phone || c.city}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: (isMobile || selectedChannelId === 'fb_grup') ? 'minmax(0, 1fr)' : 'minmax(0, 1.2fr) minmax(0, 1fr)',
                    gap: '8px',
                    width: '100%',
                    minWidth: 0
                  }}>
                    <input
                      type="text"
                      value={vipCompanyName}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setVipCompanyName(nextVal);
                        if (
                          !nextVal ||
                          (vipSelectedCustomer &&
                            nextVal.trim().toLowerCase() !== cleanCompanyName(vipSelectedCustomer.company_name).toLowerCase())
                        ) {
                          setVipSelectedCustomer(null);
                          if (selectedChannelId === 'mail_kurumsal' || vipSelectedCustomer) {
                            setVipPhone('');
                          }
                        }
                      }}
                      placeholder={
                        selectedChannelId === 'fb_grup'
                          ? 'Facebook grup adını yazın veya boş bırakın (opsiyonel)'
                          : selectedChannelId === 'banka_kanal'
                            ? `${selectedBankObj.shortName} şube veya bankacı adı (opsiyonel)`
                            : selectedChannelId === 'mail_kurumsal'
                              ? 'Kurumsal firma veya satın alma yetkilisi adı (opsiyonel)'
                              : 'Firma veya müşteri adı (opsiyonel)'
                      }
                      style={{
                        width: '100%',
                        minWidth: 0,
                        boxSizing: 'border-box',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: 'rgba(2, 6, 23, 0.85)',
                        border: '1px solid rgba(148, 163, 184, 0.3)',
                        color: '#fff',
                        fontSize: '12px',
                        fontWeight: 700
                      }}
                    />
                    {selectedChannelId === 'mail_kurumsal' ? (
                      <input
                        type="email"
                        value={vipEmail}
                        onChange={(e) => setVipEmail(e.target.value)}
                        placeholder="Alıcı E-Posta (Örn: satinalma@firma.com)"
                        style={{
                          width: '100%',
                          minWidth: 0,
                          boxSizing: 'border-box',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          background: 'rgba(2, 6, 23, 0.85)',
                          border: '1px solid rgba(168, 85, 247, 0.45)',
                          color: '#d8b4fe',
                          fontSize: '12px',
                          fontWeight: 700
                        }}
                      />
                    ) : selectedChannelId !== 'fb_grup' ? (
                      <input
                        type="tel"
                        value={vipPhone}
                        onChange={(e) => setVipPhone(e.target.value)}
                        placeholder={selectedChannelId === 'banka_kanal' ? 'Bankacı WA tel (05xx...)' : 'WhatsApp Tel (05xx...)'}
                        style={{
                          width: '100%',
                          minWidth: 0,
                          boxSizing: 'border-box',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          background: 'rgba(2, 6, 23, 0.85)',
                          border: '1px solid rgba(34, 197, 94, 0.35)',
                          color: '#4ade80',
                          fontSize: '12px',
                          fontWeight: 700
                        }}
                      />
                    ) : null}
                  </div>

                  {selectedChannelId === 'wa_ozel' && (
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {[
                        { id: 'friendly', label: 'Samimi esnaf ("abi merhaba")' },
                        { id: 'new_lead', label: 'Standart kurumsal' },
                        { id: 'corporate', label: 'Filo & vergi kalkanı' }
                      ].map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setVipTone(t.id)}
                          style={{
                            flex: 1,
                            padding: '5px 8px',
                            borderRadius: '6px',
                            border: vipTone === t.id ? '1px solid #f59e0b' : '1px solid rgba(255,255,255,0.1)',
                            background: vipTone === t.id ? 'rgba(245, 158, 11, 0.22)' : 'rgba(255,255,255,0.04)',
                            color: vipTone === t.id ? '#fde047' : '#94a3b8',
                            fontSize: '11px',
                            fontWeight: 800,
                            cursor: 'pointer'
                          }}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sağ Kutu: Çoklu Araç Grubu Seçici & İsteğe Bağlı Özel İndirim Tanımlama */}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '8px', minWidth: 0, maxWidth: '100%' }}>
                  <div style={{ minWidth: 0, maxWidth: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px', flexWrap: 'wrap', gap: '4px' }}>
                      <label style={{ fontSize: '12px', fontWeight: 900, color: '#38bdf8' }}>
                        Linkte hangi araç grupları gözüksün?
                      </label>
                      <span style={{ fontSize: '11px', color: selectedVehicleGroups.length > 0 ? '#4ade80' : '#94a3b8', fontWeight: 800 }}>
                        {selectedVehicleGroups.length === 0
                          ? 'Tüm araç grupları açık'
                          : `Sadece ${selectedVehicleGroups.length} grup gösterilecek`}
                      </span>
                    </div>

                    {/* Hızlı Hazır Paketler (Örn: Beton Santrali = S-Way + T-Way + Daily) */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginBottom: '7px', maxWidth: '100%' }}>
                      {VEHICLE_GROUP_PRESETS.map(preset => {
                        const isPresetActive =
                          preset.groups.length === selectedVehicleGroups.length &&
                          preset.groups.every(g => selectedVehicleGroups.includes(g));
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setSelectedVehicleGroups(preset.groups);
                              setChannelSector('all');
                            }}
                            style={{
                              padding: '4px 7px',
                              borderRadius: '6px',
                              border: isPresetActive ? '1.5px solid #f59e0b' : '1px solid rgba(255,255,255,0.12)',
                              background: isPresetActive ? 'rgba(245, 158, 11, 0.25)' : 'rgba(2, 6, 23, 0.65)',
                              color: isPresetActive ? '#fde047' : '#cbd5e1',
                              fontSize: '11px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              maxWidth: '100%',
                              whiteSpace: 'normal',
                              textAlign: 'left',
                              lineHeight: 1.25
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Tek Tek Araç Grubu Seçme Kutucukları */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))',
                      gap: '5px',
                      width: '100%',
                      minWidth: 0
                    }}>
                      {VEHICLE_GROUP_OPTIONS.map(grp => {
                        const isChecked = selectedVehicleGroups.length === 0 || selectedVehicleGroups.includes(grp.id);
                        const isExplicitlyPicked = selectedVehicleGroups.includes(grp.id);
                        return (
                          <button
                            key={grp.id}
                            type="button"
                            onClick={() => toggleVehicleGroup(grp.id)}
                            style={{
                              width: '100%',
                              minWidth: 0,
                              boxSizing: 'border-box',
                              padding: '6px 8px',
                              borderRadius: '6px',
                              border: isExplicitlyPicked
                                ? '1.5px solid #22c55e'
                                : isChecked
                                  ? '1px solid rgba(56, 189, 248, 0.35)'
                                  : '1px solid rgba(255,255,255,0.08)',
                              background: isExplicitlyPicked
                                ? 'rgba(16, 185, 129, 0.22)'
                                : isChecked
                                  ? 'rgba(15, 23, 42, 0.85)'
                                  : 'rgba(2, 6, 23, 0.45)',
                              color: isChecked ? '#f8fafc' : '#64748b',
                              fontSize: '11px',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '4px',
                              textAlign: 'left'
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                              {grp.label}
                            </span>
                            <span style={{ color: isChecked ? '#4ade80' : '#475569', fontSize: '12px', fontWeight: 900, flexShrink: 0 }}>
                              {isChecked ? '✓' : '○'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* İhracatçı müşteri: Euro (€) kredisi seçeneğini öne çıkar */}
                  <div style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: enableExporterEurLoan ? 'rgba(37, 99, 235, 0.22)' : 'rgba(2, 6, 23, 0.6)',
                    border: enableExporterEurLoan ? '1.5px solid #60a5fa' : '1px solid rgba(255,255,255,0.08)',
                    boxSizing: 'border-box',
                    maxWidth: '100%'
                  }}>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 900, color: enableExporterEurLoan ? '#93c5fd' : '#cbd5e1' }}>
                      <span style={{ minWidth: 0, wordBreak: 'break-word', lineHeight: 1.3 }}>İhracatçı müşteri: Euro (€) kredisi seçeneğini öne çıkar (?loan=eur)</span>
                      <input
                        type="checkbox"
                        checked={enableExporterEurLoan}
                        onChange={(e) => setEnableExporterEurLoan(e.target.checked)}
                        style={{ accentColor: '#3b82f6', width: '16px', height: '16px', cursor: 'pointer', flexShrink: 0 }}
                      />
                    </label>
                    {enableExporterEurLoan && (
                      <div style={{ fontSize: '11px', color: '#bfdbfe', marginTop: '4px', lineHeight: 1.3 }}>
                       Müşteri linki açtığında Kuveyt Türk (%0 Kâr Payı / 6 Ay Ödemesiz), Garanti BBVA & Albaraka Türk & DenizBank <strong>Euro (€) Kredi Hesaplayıcısı</strong> otomatik seçili gelir ve mesaja Euro kredisi bilgisi eklenir.
                      </div>
                    )}
                  </div>

                  {/* Bu Linke Özel İndirim / Oran Aç-Kapat */}
                  <div style={{
                    padding: '8px 10px',
                    borderRadius: '8px',
                    background: enableChannelDiscount ? 'rgba(16, 185, 129, 0.14)' : 'rgba(2, 6, 23, 0.6)',
                    border: enableChannelDiscount ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid rgba(255,255,255,0.08)',
                    boxSizing: 'border-box',
                    maxWidth: '100%'
                  }}>
                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 800, color: enableChannelDiscount ? '#4ade80' : '#cbd5e1' }}>
                      <span style={{ minWidth: 0, wordBreak: 'break-word', lineHeight: 1.3 }}>Bu linke özel araç başı indirim / oran uygula</span>
                      <input
                        type="checkbox"
                        checked={enableChannelDiscount}
                        onChange={(e) => setEnableChannelDiscount(e.target.checked)}
                        style={{ accentColor: '#10b981', width: '16px', height: '16px', cursor: 'pointer', flexShrink: 0 }}
                      />
                    </label>

                    {enableChannelDiscount && (
                      <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          {[25000, 50000, 75000, 100000].map(val => (
                            <button
                              key={val}
                              type="button"
                              onClick={() => {
                                setChannelDiscountType('amount');
                                setChannelDiscountValue(val);
                              }}
                              style={{
                                padding: '3px 7px',
                                borderRadius: '4px',
                                border: channelDiscountType === 'amount' && Number(channelDiscountValue) === val ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.12)',
                                background: channelDiscountType === 'amount' && Number(channelDiscountValue) === val ? 'rgba(16, 185, 129, 0.28)' : 'rgba(255,255,255,0.05)',
                                color: '#4ade80',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer'
                              }}
                            >
                              -{val / 1000}B ₺
                            </button>
                          ))}
                          {[2, 3, 5].map(pct => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => {
                                setChannelDiscountType('percent');
                                setChannelDiscountValue(pct);
                              }}
                              style={{
                                padding: '3px 7px',
                                borderRadius: '4px',
                                border: channelDiscountType === 'percent' && Number(channelDiscountValue) === pct ? '1px solid #f59e0b' : '1px solid rgba(255,255,255,0.12)',
                                background: channelDiscountType === 'percent' && Number(channelDiscountValue) === pct ? 'rgba(245, 158, 11, 0.28)' : 'rgba(255,255,255,0.05)',
                                color: '#fde047',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer'
                              }}
                            >
                              %{pct}
                            </button>
                          ))}
                        </div>
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <input
                            type="number"
                            value={channelDiscountValue}
                            onChange={(e) => setChannelDiscountValue(e.target.value)}
                            style={{
                              width: '110px',
                              padding: '5px 8px',
                              borderRadius: '6px',
                              background: '#020617',
                              border: '1px solid #10b981',
                              color: '#4ade80',
                              fontWeight: 900,
                              fontSize: '13px'
                            }}
                          />
                          <span style={{ fontSize: '12px', color: '#a7f3d0', fontWeight: 700 }}>
                            {channelDiscountType === 'percent' ? '% Otomatik iskonto' : '₺ Araç başı indirim'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Üretilen Link & Hazır Paylaşım Kutusu */}
              <div style={{
                background: 'rgba(2, 6, 23, 0.82)',
                border: `1.5px solid ${activeChannel.color}66`,
                borderRadius: '12px',
                padding: isMobile ? '10px' : '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                width: '100%',
                maxWidth: '100%',
                minWidth: 0,
                boxSizing: 'border-box'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 900, color: '#f8fafc' }}>
                    {activeChannel.label} Takip Linki <span style={{ color: '#94a3b8', fontWeight: 600, fontSize: '12px' }}>({activeChannel.badgeText} olarak radara düşer)</span>
                  </div>
                  <a
                    href={channelGeneratedLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      fontSize: '12px',
                      fontWeight: 800,
                      color: '#38bdf8',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    Linki yeni sekmede aç <FiExternalLink size={12} />
                  </a>
                </div>

                <div style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  background: 'rgba(15, 23, 42, 0.92)',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                  color: '#38bdf8',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  wordBreak: 'break-all'
                }}>
                  {channelGeneratedLink}
                </div>

                {/* Sıkmayan / Merak Uyandıran Kanca Seçici veya Kurumsal Mail Şablon Seçici */}
                {selectedChannelId === 'mail_kurumsal' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div>
                      <div style={{ fontSize: '12px', fontWeight: 800, color: '#d8b4fe', marginBottom: '5px' }}>
                        Hazır kurumsal e-posta şablonu & konusu seç:
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)', gap: '6px' }}>
                        {[
                          { id: 'kurumsal_filo', label: 'Kurumsal satın alma & filo' },
                          { id: 'ihracat_euro', label: 'İhracatçı Euro (€) kredisi & filo' },
                          { id: 'beton_santiye', label: 'Beton santrali & hafriyat (12 teker)' },
                          { id: 'kdv_muhasebe', label: 'Muhasebe / %20 KDV & amortisman' },
                          { id: 'takas_yenileme', label: 'Filo yenileme, takas & %0 faiz' }
                        ].map(tpl => {
                          const active = mailTemplate === tpl.id;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => {
                                setMailTemplate(tpl.id);
                                if (tpl.id === 'beton_santiye') {
                                  setSelectedVehicleGroups(['tway', 'sway', 'daily35_chassis']);
                                }
                              }}
                              style={{
                                padding: '6px 8px',
                                borderRadius: '6px',
                                border: active ? '1.5px solid #a855f7' : '1px solid rgba(255,255,255,0.1)',
                                background: active ? 'rgba(168, 85, 247, 0.25)' : 'rgba(15, 23, 42, 0.7)',
                                color: active ? '#e9d5ff' : '#cbd5e1',
                                fontSize: '11px',
                                fontWeight: active ? 900 : 700,
                                cursor: 'pointer'
                              }}
                            >
                              {tpl.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* E-Posta Konu Başlığı (Subject) Kutusu */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '7px 10px',
                      borderRadius: '8px',
                      background: 'rgba(88, 28, 135, 0.28)',
                      border: '1px solid rgba(168, 85, 247, 0.45)',
                      flexWrap: 'wrap'
                    }}>
                      <div style={{ fontSize: '12px', color: '#f3e8ff', fontWeight: 800, flex: 1 }}>
                        <span style={{ color: '#c084fc', marginRight: '6px' }}>E-Posta Konusu:</span>
                        {mailSubject}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(mailSubject);
                          logVipSent('copy', 'prepared');
                          toast.success('E-Posta konu başlığı kopyalandı');
                        }}
                        style={{
                          padding: '4px 9px',
                          borderRadius: '6px',
                          background: 'rgba(168, 85, 247, 0.3)',
                          border: '1px solid rgba(216, 180, 254, 0.5)',
                          color: '#f3e8ff',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        Konuyu kopyala
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#fbbf24', marginBottom: '5px' }}>
                      Müşteriyi sıkmadan tıklatan mesaj kancası seç:
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)', gap: '6px' }}>
                      {[
                        { id: 'curiosity_short', label: '2 cümle merak (sıfır reklam)' },
                        { id: 'exporter_eur', label: 'İhracatçı Euro (€) kredisi' },
                        { id: 'tradein_hook', label: '"Aracım kaç para eder?" kancası' },
                        { id: 'tax_hook', label: '"%20 KDV vergi kalkanı" kancası' },
                        { id: 'detailed', label: 'Detaylı tanıtım metni' }
                      ].map(h => {
                        const active = hookStyle === h.id;
                        return (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => setHookStyle(h.id)}
                            style={{
                              padding: '6px 8px',
                              borderRadius: '6px',
                              border: active ? '1.5px solid #10b981' : '1px solid rgba(255,255,255,0.1)',
                              background: active ? 'rgba(16, 185, 129, 0.22)' : 'rgba(15, 23, 42, 0.7)',
                              color: active ? '#4ade80' : '#cbd5e1',
                              fontSize: '11px',
                              fontWeight: active ? 900 : 700,
                              cursor: 'pointer'
                            }}
                          >
                            {h.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Hazır Paylaşım Metni Önizleme */}
                <div style={{
                  padding: '9px 11px',
                  borderRadius: '8px',
                  background: 'rgba(15, 23, 42, 0.65)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  color: '#cbd5e1',
                  fontSize: '12px',
                  whiteSpace: 'pre-wrap',
                  maxHeight: selectedChannelId === 'mail_kurumsal' ? '150px' : '115px',
                  overflowY: 'auto',
                  lineHeight: 1.4
                }}>
                  {channelGeneratedMessage}
                </div>

                <div style={{
                  display: 'grid',
                  gridTemplateColumns: isMobile
                    ? '1fr'
                    : selectedChannelId === 'mail_kurumsal'
                      ? '1fr 1.2fr 1.1fr 1.1fr'
                      : '1fr 1.3fr 1fr',
                  gap: '8px'
                }}>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(channelGeneratedLink);
                      logVipSent('copy', 'prepared', { body: null });
                      toast.success(`${activeChannel.label} linki kopyalandı`);
                    }}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(56, 189, 248, 0.18)',
                      border: '1px solid rgba(56, 189, 248, 0.45)',
                      color: '#38bdf8',
                      fontWeight: 800,
                      fontSize: '12px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <FiCopy size={14} />  Sadece linki kopyala
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(channelGeneratedMessage);
                      logVipSent('copy', 'prepared');
                      toast.success(`${activeChannel.label} hazır metni + linki kopyalandı`);
                    }}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      border: 'none',
                      color: '#052e16',
                      fontWeight: 900,
                      fontSize: '12px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <FiCopy size={14} /> {selectedChannelId === 'mail_kurumsal' ? 'Mail metni + linki kopyala' : 'Hazır metni + linki kopyala'}
                  </button>

                  {selectedChannelId === 'mail_kurumsal' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const toAddr = vipEmail.trim();
                          const mailtoUrl = `mailto:${encodeURIComponent(toAddr)}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(channelGeneratedMessage)}`;
                          window.location.href = mailtoUrl;
                          logVipSent('mail_app', 'prepared');
                          toast.success('Varsayılan E-Posta uygulamanız (Outlook / Mail) konu ve metin hazır olarak açılıyor...');
                        }}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '8px',
                          background: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
                          border: 'none',
                          color: '#ffffff',
                          fontWeight: 900,
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        <FiSend size={14} />  Mail uygulamasında aç
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const toAddr = vipEmail.trim();
                          const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(toAddr)}&su=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(channelGeneratedMessage)}`;
                          window.open(gmailUrl, '_blank', 'noopener,noreferrer');
                          logVipSent('gmail', 'prepared');
                          toast.success('Gmail yeni mesaj ekranı konu + metin + link hazır olarak açıldı');
                        }}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '8px',
                          background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                          border: 'none',
                          color: '#ffffff',
                          fontWeight: 900,
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        Gmail’de hazır aç
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedChannelId === 'fb_grup') {
                          navigator.clipboard.writeText(channelGeneratedMessage);
                          toast.success('Gönderi metni kopyalandı. Facebook grubunda "Ctrl+V / Yapıştır" yapabilirsiniz.');
                          window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(channelGeneratedLink)}`, '_blank', 'noopener,noreferrer');
                          logVipSent('facebook', 'sent');
                          return;
                        }
                        const clean = vipPhone.replace(/\D/g, '');
                        if (clean.length >= 10) {
                          openWhatsAppChat(clean, channelGeneratedMessage);
                          logVipSent('whatsapp', 'sent', { recipient_phone: clean });
                          if (vipSelectedCustomer?.id) {
                            crmApi.markVipLinkSent(vipSelectedCustomer.id, {
                              status: 'sent',
                              note: '[Dashboard VIP Link Üretici] Özel VIP link WhatsApp ile gönderildi.'
                            }).catch(() => {});
                          } else {
                            crmApi.bulkMarkVipSent({
                              phones: [clean],
                              names: vipCompanyName ? [vipCompanyName] : [],
                              note: '[Dashboard VIP Link Üretici] Özel VIP link WhatsApp ile gönderildi.'
                            }).catch(() => {});
                          }
                          toast.success('WhatsApp açılıyor ve CRM\'de "VIP Atıldı" işaretlendi...');
                        } else {
                          navigator.clipboard.writeText(channelGeneratedMessage);
                          logVipSent('copy', 'prepared');
                          toast.success('Metin kopyalandı. (Doğrudan kişiye açmak için yukarıya telefon numarası yazabilirsin)');
                        }
                      }}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        background: selectedChannelId === 'fb_grup' ? '#1877F2' : '#22c55e',
                        border: 'none',
                        color: selectedChannelId === 'fb_grup' ? '#ffffff' : '#052e16',
                        fontWeight: 900,
                        fontSize: '12px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                    >
                      <FiSend size={14} /> {selectedChannelId === 'fb_grup'
                        ? 'Kopyala & Facebook’ta paylaş'
                        : (vipPhone.replace(/\D/g, '').length >= 10 ? 'WhatsApp’tan Gönder' : 'Kopyala & paylaş')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : studioMode === 'partners' ? (
            /* =====================================================================
               Mod 2: Dernek, oda ve birlik protokol linki (SİMDER, SMMM, arıcılar vb.)
               ===================================================================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* 1. Hazır Dernek / Oda Seçimi */}
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: '7px' }}>
                  1. Hazır dernek / oda protokolü seç veya yeni oluştur:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                  {allPresets.map(p => {
                    const active = selectedId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPreset(p)}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '999px',
                          background: active
                            ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
                            : 'rgba(15, 23, 42, 0.85)',
                          border: active ? '1.5px solid #fde047' : '1px solid rgba(148, 163, 184, 0.25)',
                          color: active ? '#0f172a' : '#e2e8f0',
                          fontWeight: active ? 900 : 700,
                          fontSize: '12px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <span>{p.icon || ''}</span>
                        <span>{p.shortName}</span>
                        <span style={{
                          fontSize: '11px',
                          padding: '1px 5px',
                          borderRadius: '6px',
                          background: active ? 'rgba(15,23,42,0.2)' : 'rgba(16, 185, 129, 0.18)',
                          color: active ? '#0f172a' : '#34d399',
                          fontWeight: 800
                        }}>
                          {p.discountType === 'percent' ? `%${p.discountValue}` : `-${(p.discountValue / 1000)}B ₺`}
                        </span>
                        {p.isCustom && (
                          <span
                            onClick={(e) => handleDeleteCustom(e, p.id)}
                            title="Bu şablonu sil"
                            style={{ marginLeft: '2px', opacity: 0.75, display: 'inline-flex', alignItems: 'center' }}
                          >
                            <FiTrash2 size={11} />
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleStartNewCustom}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '999px',
                      background: 'rgba(56, 189, 248, 0.15)',
                      border: '1px dashed #38bdf8',
                      color: '#38bdf8',
                      fontWeight: 800,
                      fontSize: '0.75rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <FiPlus size={13} /> Yeni dernek / birlik yaz
                  </button>
                </div>
              </div>

              {/* 2. Dernek Adı, İndirim Tutarı / Oranı ve Sektör Ayarları */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : '1.1fr 1.4fr 1fr',
                gap: '12px',
                background: 'rgba(15, 23, 42, 0.75)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '12px',
                padding: '12px'
              }}>
                {/* Sol: Dernek / Birlik Adı */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#94a3b8', marginBottom: '4px' }}>
                      Dernek / birlik kısa adı (rozette görünür):
                    </label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        type="text"
                        value={icon}
                        onChange={(e) => setIcon(e.target.value)}
                        placeholder=""
                        style={{
                          width: '42px',
                          textAlign: 'center',
                          padding: '8px 4px',
                          borderRadius: '8px',
                          background: 'rgba(2, 6, 23, 0.8)',
                          border: '1px solid rgba(148, 163, 184, 0.3)',
                          color: '#fff',
                          fontSize: '16px'
                        }}
                        title="Emoji / simge"
                      />
                      <input
                        type="text"
                        value={shortName}
                        onChange={(e) => handleShortNameChange(e.target.value)}
                        placeholder="Örn: S.S. Bafra 1 Nolu Motorlu Taşıyıcılar Kooperatifi"
                        style={{
                          flex: 1,
                          padding: '8px 10px',
                          borderRadius: '8px',
                          background: 'rgba(2, 6, 23, 0.8)',
                          border: '1px solid rgba(56, 189, 248, 0.35)',
                          color: '#fff',
                          fontSize: '13px',
                          fontWeight: 800
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#94a3b8', marginBottom: '4px' }}>
                      Tam kurum başlığı (sayfa üstünde yazar):
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Örn: SİMDER (Samsun İnşaatçılar ve Müteahhitler Derneği)"
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: 'rgba(2, 6, 23, 0.8)',
                        border: '1px solid rgba(148, 163, 184, 0.25)',
                        color: '#e2e8f0',
                        fontSize: '12px'
                      }}
                    />
                  </div>
                </div>

                {/* Orta: Araç Başına TL İndirim veya % Oran Seçici */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: 800, color: '#fbbf24' }}>
                      <FiTag style={{ marginRight: '4px' }} /> Uygulanacak özel üye indirimi:
                    </label>
                    <div style={{ display: 'flex', gap: '4px', background: 'rgba(2,6,23,0.8)', padding: '2px', borderRadius: '6px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setDiscountType('amount');
                          if (discountValue < 100) setDiscountValue(50000);
                        }}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '4px',
                          border: 'none',
                          background: discountType === 'amount' ? '#10b981' : 'transparent',
                          color: discountType === 'amount' ? '#052e16' : '#94a3b8',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        ₺ Sabit tutar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDiscountType('percent');
                          if (discountValue > 20) setDiscountValue(3);
                        }}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '4px',
                          border: 'none',
                          background: discountType === 'percent' ? '#f59e0b' : 'transparent',
                          color: discountType === 'percent' ? '#0f172a' : '#94a3b8',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        % Oranlı
                      </button>
                    </div>
                  </div>

                  {/* Hızlı Tutar / Oran Butonları */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                    {(discountType === 'amount' ? QUICK_TL_DISCOUNTS : QUICK_PCT_DISCOUNTS).map(val => {
                      const isSel = Number(discountValue) === val;
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setDiscountValue(val)}
                          style={{
                            padding: '5px 8px',
                            borderRadius: '6px',
                            background: isSel ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255,255,255,0.05)',
                            border: isSel ? '1.5px solid #10b981' : '1px solid rgba(255,255,255,0.1)',
                            color: isSel ? '#4ade80' : '#cbd5e1',
                            fontSize: '12px',
                            fontWeight: 800,
                            cursor: 'pointer'
                          }}
                        >
                          {discountType === 'amount' ? `${(val / 1000)} Bin ₺` : `%${val}`}
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input
                      type="number"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      step={discountType === 'amount' ? 5000 : 0.5}
                      min={0}
                      style={{
                        flex: 1,
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: 'rgba(2, 6, 23, 0.9)',
                        border: '1.5px solid rgba(16, 185, 129, 0.5)',
                        color: '#4ade80',
                        fontSize: '14px',
                        fontWeight: 900
                      }}
                    />
                    <span style={{ fontSize: '12px', fontWeight: 800, color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                      {discountType === 'amount' ? '₺ / Araç başı' : '% İskonto'}
                    </span>
                  </div>
                </div>

                {/* Sağ: Öne Çıkarılacak Sektör & Kaydet */}
                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '8px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 800, color: '#94a3b8', marginBottom: '4px' }}>
                      Açılışta öne çıkarılacak araç grubu:
                    </label>
                    <select
                      value={defaultSector}
                      onChange={(e) => setDefaultSector(e.target.value)}
                      style={{
                        width: '100%',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: 'rgba(2, 6, 23, 0.85)',
                        border: '1px solid rgba(148, 163, 184, 0.3)',
                        color: '#f8fafc',
                        fontSize: '12px',
                        fontWeight: 700
                      }}
                    >
                      {SECTOR_OPTIONS.map(s => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveAsPreset}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: 'rgba(56, 189, 248, 0.14)',
                      border: '1px solid rgba(56, 189, 248, 0.4)',
                      color: '#38bdf8',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <FiCheck size={14} /> Bu Dernek/Birliği Hızlı Listeme Kaydet
                  </button>
                </div>
              </div>

              {/* 3. Üretilen Özel Link & Tek Tıkla Paylaşım Aksiyonları */}
              <div style={{
                background: 'rgba(2, 6, 23, 0.78)',
                border: '1px solid rgba(16, 185, 129, 0.38)',
                borderRadius: '12px',
                padding: '12px 14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {(currentConfig.id === 'simder' || currentConfig.logoUrl) && (
                      <img
                        src={currentConfig.logoUrl || '/partners/simder-logo.png'}
                        alt={currentConfig.shortName}
                        style={{ height: '22px', background: '#fff', padding: '2px 6px', borderRadius: '4px' }}
                      />
                    )}
                    <div style={{ fontSize: '12px', fontWeight: 800, color: '#f8fafc' }}>
                      <span style={{ color: '#fbbf24' }}>{currentConfig.shortName}</span> İçin Üretilen Canlı İndirimli Link ({currentConfig.discountType === 'percent' ? `%${currentConfig.discountValue} İskontolu` : `Araç başı -${Number(currentConfig.discountValue).toLocaleString('tr-TR')} ₺ indirimli`}):
                    </div>
                  </div>
                  <a
                    href={generatedLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      fontSize: '12px',
                      fontWeight: 800,
                      color: '#38bdf8',
                      textDecoration: 'none',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    İndirimli sayfayı yeni sekmede gör <FiExternalLink size={12} />
                  </a>
                </div>

                <div style={{
                  padding: '8px 10px',
                  borderRadius: '8px',
                  background: 'rgba(15, 23, 42, 0.9)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  color: '#38bdf8',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  wordBreak: 'break-all'
                }}>
                  {generatedLink}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1.3fr 1.2fr', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(56, 189, 248, 0.18)',
                      border: '1px solid rgba(56, 189, 248, 0.45)',
                      color: '#38bdf8',
                      fontWeight: 800,
                      fontSize: '12px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <FiCopy size={14} />  Sadece indirimli linki kopyala
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyAnnouncement}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      border: 'none',
                      color: '#052e16',
                      fontWeight: 900,
                      fontSize: '12px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <FiCopy size={14} />  Dernek duyuru metni + linki kopyala
                  </button>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="tel"
                      value={targetPhone}
                      onChange={(e) => setTargetPhone(e.target.value)}
                      placeholder="Başkan / üye tel (opsiyonel)"
                      style={{
                        flex: 1,
                        minWidth: '120px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: 'rgba(15, 23, 42, 0.9)',
                        border: '1px solid rgba(34, 197, 94, 0.35)',
                        color: '#fff',
                        fontSize: '0.75rem'
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleSendToPhone}
                      style={{
                        padding: '8px 12px',
                        borderRadius: '8px',
                        background: '#22c55e',
                        border: 'none',
                        color: '#052e16',
                        fontWeight: 900,
                        fontSize: '12px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        whiteSpace: 'nowrap'
                      }}
                      title="Girilen numaraya WhatsApp'tan protokol duyurusunu gönder"
                    >
                      <FiSend size={13} /> WA Gönder
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : studioMode === 'adr_akaryakit' ? (
            /* =====================================================================
               Mod 4: ADR'li araç (akaryakıt istasyonu & muhasebeci) toplu liste
               ===================================================================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{
                background: 'rgba(249, 115, 22, 0.12)',
                border: '1px solid rgba(249, 115, 22, 0.4)',
                borderRadius: '12px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 900, color: '#fdba74' }}>
                      ADR uyumlu araçlar: yıl sonu KDV ve ÖTV avantajı mesajı
                    </div>
                    <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '2px' }}>
                      Yalnızca telefon numarası yeterli; isim yoksa mesaj "Sayın yetkili" ile başlar. Link 150E21, 160E32 ve S-Way modellerini KDV ve ÖTV ayrı gösterir.
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{
                      background: 'rgba(15, 23, 42, 0.9)',
                      border: '1px solid rgba(249, 115, 22, 0.4)',
                      color: '#fdba74',
                      fontSize: '12px',
                      fontWeight: 800,
                      padding: '4px 10px',
                      borderRadius: '999px'
                    }}>
                      Toplam: {adrParsed.targets.length} kayıt • Gönderilen: {adrParsed.targets.filter(t => sentAdrPhones[t.phoneKey]).length}
                      {adrParsed.skipped > 0 ? ` • Numarasız satır: ${adrParsed.skipped}` : ''}
                    </span>
                    {Object.keys(sentAdrPhones).length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSentAdrPhones({});
                          try { window.localStorage.removeItem(ADR_OUTREACH_SENT_KEY); } catch {}
                          toast.success('Gönderildi işaretleri sıfırlandı.');
                        }}
                        style={{
                          background: 'rgba(239, 68, 68, 0.16)',
                          border: '1px solid rgba(239, 68, 68, 0.4)',
                          color: '#fca5a5',
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '4px 8px',
                          borderRadius: '6px',
                          cursor: 'pointer'
                        }}
                      >
                        İşaretleri sıfırla
                      </button>
                    )}
                  </div>
                </div>

                {/* Tek numaraya hemen gönder */}
                <form onSubmit={handleSendAdrQuick} style={{ background: '#ffffff', border: '2px solid #16a34a', borderRadius: '10px', padding: '12px' }}>
                  <label htmlFor="adr-quick-phone" style={{ display: 'block', fontSize: '14px', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
                    Numarayı yazın, gönderin
                  </label>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <input
                      id="adr-quick-phone"
                      type="text"
                      inputMode="tel"
                      autoComplete="off"
                      value={adrQuick}
                      onChange={(e) => setAdrQuick(e.target.value)}
                      placeholder="05xx xxx xx xx"
                      style={{ flex: '1 1 200px', minWidth: 0, minHeight: '48px', padding: '8px 12px', borderRadius: '8px', background: '#ffffff', border: '1px solid #94a3b8', color: '#0f172a', fontSize: '16px' }}
                    />
                    <button
                      type="submit"
                      style={{ flex: '1 1 200px', minHeight: '48px', padding: '8px 16px', borderRadius: '8px', background: '#22c55e', border: 'none', color: '#052e16', fontSize: '15px', fontWeight: 900, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                    >
                      <FiSend size={16} /> WhatsApp'tan gönder
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyAdrMessage(adrQuickTarget || {})}
                      style={{ flex: '0 1 auto', minHeight: '48px', padding: '8px 14px', borderRadius: '8px', background: '#ffffff', border: '1px solid #94a3b8', color: '#0f172a', fontSize: '13px', fontWeight: 800, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                      <FiCopy size={14} /> Mesajı kopyala
                    </button>
                  </div>
                  {adrQuickTarget && sentAdrPhones[adrQuickTarget.phoneKey] && (
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#b45309', marginTop: '8px' }}>Bu numaraya daha önce gönderdiniz.</div>
                  )}
                  <details style={{ marginTop: '8px' }}>
                    <summary style={{ fontSize: '13px', fontWeight: 700, color: '#1d4ed8', cursor: 'pointer', padding: '4px 0' }}>Gidecek mesajı gör</summary>
                    <div style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere', fontSize: '13px', lineHeight: 1.5, color: '#0f172a', marginTop: '6px' }}>
                      {buildAdrMessage(adrQuickTarget || {})}
                    </div>
                  </details>
                </form>

                {/* Şablon seçici */}
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#fde047', marginBottom: '5px' }}>
                    Mesaj kime gidiyor?
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: '6px' }}>
                    {[
                      { id: 'auto', label: 'Otomatik (satırda "muhasebe" veya "SMMM" geçiyorsa muhasebeci şablonu)' },
                      { id: 'sahip', label: 'Firma yetkilisi (yıl sonu KDV, ÖTV, amortisman)' },
                      { id: 'muhasebeci', label: 'Muhasebeci / mali müşavir (VUK 262, kıst amortisman)' }
                    ].map(tpl => {
                      const active = adrTemplate === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setAdrTemplate(tpl.id)}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            border: active ? '1.5px solid #f97316' : '1px solid rgba(255,255,255,0.12)',
                            background: active ? 'rgba(249, 115, 22, 0.24)' : 'rgba(2, 6, 23, 0.78)',
                            color: active ? '#fdba74' : '#cbd5e1',
                            fontSize: '12px',
                            fontWeight: active ? 900 : 700,
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Liste yapıştırma */}
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#fde047', marginBottom: '5px' }}>
                    Çok numara varsa buraya yapıştırın (her satıra bir numara); her birinin yanında gönder düğmesi çıkar:
                  </div>
                  <textarea
                    value={adrPasteText}
                    onChange={(e) => setAdrPasteText(e.target.value)}
                    rows={isMobile ? 6 : 5}
                    placeholder={'Örnek:\n0532 000 11 22\nKaradeniz Petrol; Ahmet Yılmaz; 0532 111 22 33\nSahil Akaryakıt; ; 0542 444 55 66\nAkçay Muhasebe (SMMM); Fatma Demir; 0533 777 88 99'}
                    style={{
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: 'rgba(2, 6, 23, 0.88)',
                      border: '1px solid rgba(148, 163, 184, 0.3)',
                      color: '#fff',
                      fontSize: '0.75rem',
                      fontFamily: 'inherit',
                      resize: 'vertical'
                    }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                    <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                      Liste bu tarayıcıda saklanır; sayfayı kapatsanız da kalır.
                    </span>
                    {adrPasteText.trim() && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm('Yapıştırılan liste silinsin mi?')) setAdrPasteText('');
                        }}
                        style={{
                          background: 'transparent',
                          border: '1px solid rgba(148, 163, 184, 0.3)',
                          color: '#cbd5e1',
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '4px 8px',
                          borderRadius: '6px',
                          cursor: 'pointer'
                        }}
                      >
                        Listeyi temizle
                      </button>
                    )}
                  </div>
                </div>

                {/* Filtre & arama */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                    {[
                      { id: 'unsent', label: 'Gönderilmeyenler' },
                      { id: 'all', label: 'Tümü' }
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setAdrFilter(f.id)}
                        style={{
                          padding: '6px 9px',
                          borderRadius: '6px',
                          border: adrFilter === f.id ? '1.5px solid #f97316' : '1px solid rgba(255,255,255,0.1)',
                          background: adrFilter === f.id ? 'rgba(249, 115, 22, 0.24)' : 'rgba(2, 6, 23, 0.7)',
                          color: adrFilter === f.id ? '#fdba74' : '#cbd5e1',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ position: 'relative', width: '100%' }}>
                    <FiSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} size={13} />
                    <input
                      type="text"
                      value={adrSearch}
                      onChange={(e) => setAdrSearch(e.target.value)}
                      placeholder="Firma, yetkili veya telefona göre ara..."
                      style={{
                        width: '100%',
                        padding: '7px 10px 7px 28px',
                        borderRadius: '8px',
                        background: 'rgba(2, 6, 23, 0.88)',
                        border: '1px solid rgba(148, 163, 184, 0.3)',
                        color: '#fff',
                        fontSize: '0.75rem'
                      }}
                    />
                  </div>
                </div>

                {/* Hedef listesi */}
                <div style={{
                  maxHeight: '360px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  paddingRight: '4px'
                }}>
                  {adrParsed.targets.length === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                      Liste boş. Numaraları yapıştırınca gönder düğmeleri burada çıkar.
                    </div>
                  ) : filteredAdrTargets.length === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                      Bu filtrede kayıt kalmadı. "Tümü" sekmesine geçebilirsiniz.
                    </div>
                  ) : (
                    filteredAdrTargets.map(target => {
                      const isSent = Boolean(sentAdrPhones[target.phoneKey]);
                      const useAccountant = adrTemplate === 'muhasebeci' || (adrTemplate === 'auto' && target.isAccountant);
                      return (
                        <div
                          key={target.key}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '8px',
                            padding: '8px 11px',
                            borderRadius: '8px',
                            background: isSent ? 'rgba(16, 185, 129, 0.08)' : 'rgba(2, 6, 23, 0.85)',
                            border: isSent ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(148, 163, 184, 0.2)'
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '13px', fontWeight: 900, color: '#f8fafc', overflowWrap: 'anywhere' }}>
                                {target.name || target.contact || target.phone}
                              </span>
                              <span style={{
                                fontSize: '11px',
                                fontWeight: 800,
                                padding: '1px 6px',
                                borderRadius: '999px',
                                background: useAccountant ? 'rgba(168, 85, 247, 0.22)' : 'rgba(249, 115, 22, 0.22)',
                                color: useAccountant ? '#e9d5ff' : '#fdba74'
                              }}>
                                {useAccountant ? 'Muhasebeci' : 'Firma yetkilisi'}
                              </span>
                              {isSent && (
                                <span style={{
                                  fontSize: '11px',
                                  fontWeight: 900,
                                  color: '#4ade80',
                                  background: 'rgba(16, 185, 129, 0.2)',
                                  padding: '1px 6px',
                                  borderRadius: '999px'
                                }}>
                                  Gönderildi
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{ color: target.isGsm ? '#4ade80' : '#93c5fd', fontWeight: 800 }}>
                                {target.isGsm ? 'GSM:' : 'Sabit:'} {target.phone}
                              </span>
                              <span>• Hitap: {target.contact ? `Sayın ${target.contact}` : 'Sayın yetkili'}</span>
                              {target.email && <span style={{ color: '#d8b4fe', fontWeight: 800 }}>{target.email}</span>}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => handleCopyAdrMessage(target)}
                              style={{
                                padding: '7px 10px',
                                borderRadius: '8px',
                                background: 'rgba(56, 189, 248, 0.16)',
                                border: '1px solid rgba(56, 189, 248, 0.4)',
                                color: '#7dd3fc',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <FiCopy size={12} /> Kopyala
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSendAdrToTarget(target)}
                              style={{
                                padding: '7px 12px',
                                borderRadius: '8px',
                                background: isSent ? 'rgba(16, 185, 129, 0.25)' : '#22c55e',
                                border: isSent ? '1px solid #10b981' : 'none',
                                color: isSent ? '#4ade80' : '#052e16',
                                fontSize: '12px',
                                fontWeight: 900,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}
                            >
                              <FiSend size={12} /> {isSent ? 'Tekrar WA' : 'WhatsApp gönder'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* =====================================================================
               Mod 3: Eski CRM kayıtları ve niyet radarı – yıl sonu KDV taraması
               ===================================================================== */
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                borderRadius: '12px',
                padding: '10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 900, color: '#4ade80' }}>
                      Yıl sonu KDV & şasi faturası uyarısı — Eski müşteri & radar taraması
                    </div>
                    <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '2px' }}>
                      Sistemde daha önce fiyat sormuş, teklif almış veya Niyet Radarı'na düşmüş müşterilere <strong>"Üstyapıyı beklemeden şasi faturanızı hemen kesip %20 KDV + tam yıl amortismanı vergiden düşün"</strong> mesajını ismine özel takip linkiyle tek tıkla gönderin!
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{
                      background: 'rgba(15, 23, 42, 0.9)',
                      border: '1px solid rgba(56, 189, 248, 0.4)',
                      color: '#38bdf8',
                      fontSize: '12px',
                      fontWeight: 800,
                      padding: '4px 10px',
                      borderRadius: '999px'
                    }}>
                      Toplam: {taxRadarTargets.length} Numaralı Kayıt • Gönderilen: {Object.keys(sentTaxPhones).length}
                    </span>
                    {Object.keys(sentTaxPhones).length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSentTaxPhones({});
                          try { window.localStorage.removeItem(TAX_OUTREACH_SENT_KEY); } catch {}
                          toast.success('Gönderildi işaretleri sıfırlandı.');
                        }}
                        style={{
                          background: 'rgba(239, 68, 68, 0.16)',
                          border: '1px solid rgba(239, 68, 68, 0.4)',
                          color: '#fca5a5',
                          fontSize: '11px',
                          fontWeight: 800,
                          padding: '4px 8px',
                          borderRadius: '6px',
                          cursor: 'pointer'
                        }}
                      >
                        İşaretleri sıfırla
                      </button>
                    )}
                  </div>
                </div>

                {/* Mesaj Şablonu Seçici */}
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 800, color: '#fde047', marginBottom: '5px' }}>
                    1. Gönderilecek yıl sonu KDV, ihracatçı Euro kredisi & şasi faturası şablonunu seç:
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(4, 1fr)', gap: '6px' }}>
                    {[
                      { id: 'esnaf_kdv', label: 'Samimi esnaf (%20 KDV + hemen şasi faturası + 1M %0 faiz)' },
                      { id: 'kurumsal_vergi', label: 'Kurumsal filo (%20 KDV + kıst amortisman yok + kredi)' },
                      { id: 'ihracat_euro', label: 'İhracatçı Euro (€) kredisi (%0 kâr payı / 6 ay ödemesiz + %20 KDV)' },
                      { id: 'smmm_muhasebe', label: 'Muhasebe / mali müşavir KDV & kampanya tablosu özeti' }
                    ].map(tpl => {
                      const active = taxRadarTemplate === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setTaxRadarTemplate(tpl.id)}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            border: active ? '1.5px solid #10b981' : '1px solid rgba(255,255,255,0.12)',
                            background: active ? 'rgba(16, 185, 129, 0.24)' : 'rgba(2, 6, 23, 0.78)',
                            color: active ? '#4ade80' : '#cbd5e1',
                            fontSize: '12px',
                            fontWeight: active ? 900 : 700,
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Filtre & Arama Çubuğu */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                    {[
                      { id: 'unsent', label: 'Gönderilmeyenler' },
                      { id: 'all', label: 'Tümü' },
                      ...PROSPECT_CATEGORY_TABS,
                      { id: 'crm', label: 'CRM Kayıtları' },
                      { id: 'radar', label: 'Niyet Radarı' }
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTaxRadarFilter(f.id)}
                        style={{
                          padding: '6px 9px',
                          borderRadius: '6px',
                          border: taxRadarFilter === f.id ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.1)',
                          background: taxRadarFilter === f.id ? 'rgba(56, 189, 248, 0.24)' : 'rgba(2, 6, 23, 0.7)',
                          color: taxRadarFilter === f.id ? '#7dd3fc' : '#cbd5e1',
                          fontSize: '11px',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div style={{ position: 'relative', width: '100%' }}>
                    <FiSearch style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} size={13} />
                    <input
                      type="text"
                      value={taxRadarSearch}
                      onChange={(e) => setTaxRadarSearch(e.target.value)}
                      placeholder="Firma adı, GSM (05xx), e-posta (@), şehir veya sektöre göre ara..."
                      style={{
                        width: '100%',
                        padding: '7px 10px 7px 28px',
                        borderRadius: '8px',
                        background: 'rgba(2, 6, 23, 0.88)',
                        border: '1px solid rgba(148, 163, 184, 0.3)',
                        color: '#fff',
                        fontSize: '0.75rem'
                      }}
                    />
                  </div>
                </div>

                {/* Müşteri Listesi */}
                <div style={{
                  maxHeight: '360px',
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  paddingRight: '4px'
                }}>
                  {taxRadarLoading && filteredTaxRadarTargets.length === 0 ? (
                    <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                      Müşteri kayıtları taranıyor...
                    </div>
                  ) : filteredTaxRadarTargets.length === 0 ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                      Bu filtrede görüntülenecek müşteri kalmadı. "Tümü" sekmesine geçebilirsiniz.
                    </div>
                  ) : (
                    filteredTaxRadarTargets.slice(0, 120).map(target => {
                      const isSent = Boolean(sentTaxPhones[target.phoneKey]);
                      return (
                        <div
                          key={target.key}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '8px',
                            padding: '8px 11px',
                            borderRadius: '8px',
                            background: isSent ? 'rgba(16, 185, 129, 0.08)' : 'rgba(2, 6, 23, 0.85)',
                            border: isSent ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(148, 163, 184, 0.2)'
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '13px', fontWeight: 900, color: '#f8fafc' }}>
                                {target.name}
                              </span>
                              <span style={{
                                fontSize: '11px',
                                fontWeight: 800,
                                padding: '1px 6px',
                                borderRadius: '999px',
                                background: target.sourceType === 'directory'
                                  ? 'rgba(168, 85, 247, 0.22)'
                                  : target.sourceType === 'both'
                                    ? 'rgba(245, 158, 11, 0.22)'
                                    : target.sourceType === 'radar'
                                      ? 'rgba(56, 189, 248, 0.2)'
                                      : 'rgba(148, 163, 184, 0.2)',
                                color: target.sourceType === 'directory'
                                  ? '#e9d5ff'
                                  : target.sourceType === 'both'
                                    ? '#fde047'
                                    : target.sourceType === 'radar'
                                      ? '#7dd3fc'
                                      : '#cbd5e1'
                              }}>
                                {target.sourceBadge}
                              </span>
                              {isSent && (
                                <span style={{
                                  fontSize: '11px',
                                  fontWeight: 900,
                                  color: '#4ade80',
                                  background: 'rgba(16, 185, 129, 0.2)',
                                  padding: '1px 6px',
                                  borderRadius: '999px'
                                }}>
                                 Gönderildi
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                              {target.phone && (
                                <span style={{ color: target.isGsm ? '#4ade80' : '#93c5fd', fontWeight: 800 }}>
                                  {target.isGsm ? 'GSM:' : 'Sabit:'} {target.phone}
                                </span>
                              )}
                              {target.email && (
                                <span style={{ color: '#d8b4fe', fontWeight: 800 }}>
                                  {target.email}
                                </span>
                              )}
                              <span>• {target.city}</span>
                              <span>• {target.model}</span>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(buildTaxRadarCustomerMessage(target));
                                logSent({
                                  kind: 'vip_link',
                                  channel: 'copy',
                                  status: 'prepared',
                                  customer_id: target.customerId || null,
                                  recipient_name: target.name,
                                  recipient_phone: target.phone || target.phoneKey,
                                  body: buildTaxRadarCustomerMessage(target),
                                  link: buildTaxRadarCustomerLink(target),
                                  source: 'Dashboard · Vergi radarı',
                                });
                                toast.success(`${target.name} için mesaj + özel takip linki kopyalandı`);
                              }}
                              style={{
                                padding: '7px 10px',
                                borderRadius: '8px',
                                background: 'rgba(56, 189, 248, 0.16)',
                                border: '1px solid rgba(56, 189, 248, 0.4)',
                                color: '#7dd3fc',
                                fontSize: '11px',
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <FiCopy size={12} /> Kopyala
                            </button>

                            {target.email && (
                              <button
                                type="button"
                                onClick={() => handleSendMailToTarget(target)}
                                style={{
                                  padding: '7px 11px',
                                  borderRadius: '8px',
                                  background: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
                                  border: 'none',
                                  color: '#ffffff',
                                  fontSize: '12px',
                                  fontWeight: 900,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px'
                                }}
                              >
                                Mail gönder
                              </button>
                            )}

                            {(target.isGsm || !target.email) && target.phone && (
                              <button
                                type="button"
                                onClick={() => handleSendTaxRadarToTarget(target)}
                                style={{
                                  padding: '7px 12px',
                                  borderRadius: '8px',
                                  background: isSent ? 'rgba(16, 185, 129, 0.25)' : '#22c55e',
                                  border: isSent ? '1px solid #10b981' : 'none',
                                  color: isSent ? '#4ade80' : '#052e16',
                                  fontSize: '12px',
                                  fontWeight: 900,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px'
                                }}
                              >
                                <FiSend size={12} /> {isSent ? 'Tekrar WA' : 'WhatsApp gönder'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <WhatsAppGuideVideoModal
        mode="reklam"
        initialScenarioId="reklam_yilsonu_kdv"
        isOpen={isYilSonuAdOpen}
        onClose={() => setIsYilSonuAdOpen(false)}
      />
    </div>
  );
}
