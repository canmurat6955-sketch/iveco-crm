import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { crmApi } from '../../api/client';
import {
  buildCustomerVipPortalLink,
  detectCustomerSectorKey,
  launchNativeWhatsApp,
} from '../../utils/whatsapp';
import toast from 'react-hot-toast';
import {
  FiSend, FiCheckCircle, FiSearch, FiRefreshCw, FiPhone,
  FiExternalLink, FiMapPin, FiUser, FiCopy, FiRotateCcw,
  FiSliders, FiEye, FiX
} from 'react-icons/fi';

// Backend zamanları saat dilimi eki olmadan UTC döndürür; 'Z' eklenmezse tarayıcı yerel saat sanar.
function formatVipDate(value) {
  if (!value) return '';
  const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return ` · ${d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
}

const DAILY_GOAL_OPTIONS = [20, 30, 50, 100];

const SECTOR_PROFILES = [
  { id: 'auto', label: '✨ Otomatik (Firmaya Göre)', desc: '' },
  { id: 'all', label: '🏢 Genel Vitrin (Tüm Modeller)', desc: 'ticari araç ve filo' },
  { id: 'sanayi_imalat', label: '🏭 İmalat, Ambalaj & Fabrika Sevkiyat', desc: 'fabrika sevkiyatı ve ürün dağıtımı' },
  { id: 'kargo_dagitim', label: '🚛 Nakliye, Kargo & Dağıtım', desc: 'şehir içi ve şehirlerarası dağıtım' },
  { id: 'agir_nakliye', label: '🛣️ Uzun Yol & Uluslararası Tır / Lojistik', desc: 'uzun yol çekici ve ağır nakliye' },
  { id: 'hafriyat_santiye', label: '🚜 Hafriyat, Beton & Şantiye', desc: 'mikser, damper ve şantiye' },
  { id: 'insaat_malzeme', label: '🏗️ İnşaat, Nalbur & Yapı Malzemeleri', desc: 'yapı malzemesi ve şantiye sevkiyatı' },
  { id: 'gida_frigo', label: '❄️ Gıda, Soğuk Zincir & Frigo', desc: 'frigorifik ve soğuk zincir dağıtımı' },
  { id: 'tarim_yem', label: '🌾 Tarım, Yem, Fındık & Hayvancılık', desc: 'tarım, yem ve tonajlı taşımacılık' },
  { id: 'oto_kurtarma', label: '🛞 Oto Kurtarma & Yol Yardım', desc: 'oto kurtarma ve kayar kasa' },
];

const VEHICLE_GROUPS = [
  { id: 'daily35_chassis', label: '🛻 Daily 3.5T Şasi', short: 'Daily 3.5T Şasi' },
  { id: 'daily35_van', label: '🚐 Daily Panelvan', short: 'Daily Panelvan' },
  { id: 'daily70', label: '🚛 Daily 70C (7 Ton)', short: 'Daily 70C' },
  { id: 'eurocargo', label: '🚚 Eurocargo (10–18T)', short: 'Eurocargo' },
  { id: 'sway', label: '🛣️ S-Way Çekici', short: 'S-Way Çekici' },
  { id: 'tway', label: '🚜 T-Way (Mikser/Hafriyat)', short: 'T-Way' },
];

const VEHICLE_PRESETS = [
  { id: 'all', label: '🌟 Tümü', groups: [] },
  { id: 'fabrika', label: '🏭 Fabrika & Sevkiyat', groups: ['daily70', 'eurocargo', 'daily35_chassis'] },
  { id: 'agir', label: '🛣️ Tır & Lojistik', groups: ['sway', 'eurocargo'] },
  { id: 'santiye', label: '🚜 Şantiye & Beton', groups: ['tway', 'sway'] },
  { id: 'esnaf', label: '📦 Şehir İçi Dağıtım', groups: ['daily35_chassis', 'daily35_van', 'daily70'] },
];

const SCENARIO_OPTIONS = [
  { id: 'job_specific', label: '🎯 İş Özelinde Kurumsal' },
  { id: 'tax_kdv', label: '🧾 %20 KDV & Şasi Faturası' },
  { id: 'tradein', label: '🔄 Takas & 15 Dk Ön Fiyat' },
  { id: 'friendly', label: '🤝 Samimi Esnaf' },
  { id: 'exporter_eur', label: '🇪🇺 İhracatçı Euro Kredisi' },
];

const OPEN_TAB_OPTIONS = [
  { id: 'catalog', label: '📋 Fiyat Listesi & Katalog' },
  { id: 'krediler', label: '💳 Kredi & Taksit Hesaplayıcı' },
  { id: 'ustyapi', label: '🏗️ Üstyapı & Kasa Örnekleri' },
];

function buildConfiguredMessage(cust, cfg, link) {
  const companyName = (cfg.companyName || cust?.company_name || 'Değerli İş Ortağımız').trim();
  const contactName = (cfg.contactName || '').trim();
  const greeting = contactName
    ? `Sayın *${contactName}* (${companyName})`
    : `Sayın *${companyName}* Yetkilisi`;

  const resolvedSector = cfg.sector === 'auto' ? detectCustomerSectorKey(cust) : cfg.sector;
  const sectorObj = SECTOR_PROFILES.find((s) => s.id === resolvedSector);
  const customJob = (cfg.customJobDesc || '').trim();
  const jobDesc = customJob
    ? `*${customJob}*`
    : (sectorObj?.desc ? `*${sectorObj.desc}*` : 'ticari araç ve filo');

  const selectedGroupLabels = (cfg.groups || [])
    .map((gid) => VEHICLE_GROUPS.find((g) => g.id === gid)?.short)
    .filter(Boolean);
  const vehicleFocusText = selectedGroupLabels.length > 0
    ? `*${selectedGroupLabels.join(', ')}*`
    : '2026 model IVECO ticari araç';

  const discountLine = cfg.enableDiscount && Number(cfg.discountValue) > 0
    ? `\n🎁 *Size Özel VIP İndirim:* ${cfg.discountType === 'percent' ? `%${cfg.discountValue}` : `${Number(cfg.discountValue).toLocaleString('tr-TR')} TL`} (${cfg.discountTitle || 'Özel Müşteri İskontosu'}) linkinizde otomatik tanımlıdır.`
    : '';

  const eurLine = cfg.eurLoan
    ? `\n🇪🇺 *İhracatçıya Özel Euro (€) Kredisi* seçenekleri de ekranınızda aktif edilmiştir.`
    : '';

  if (cfg.scenario === 'tax_kdv') {
    return (
      `${greeting},\n\n` +
      `Ben IVECO ERC Samsun Otomotiv *Satış Sorumlusu Can Murat* (0544 622 59 31).\n\n` +
      `${jobDesc} operasyonunuzda yıl sonu yüksek KDV ve vergi ödemek yerine ${vehicleFocusText} ile filonuzu yenileyebilmeniz için firmanıza özel canlı ekranı hazırladım:\n\n` +
      `🧾 *%20 İndirilecek KDV:* Ticari araç faturasındaki KDV'nin tamamı tek seferde mahsup edilir.\n` +
      `⚡ *Üstyapıyı Beklemeden Hemen Şasi Faturası:* Kasa/frigo imalatını beklemeden şasi faturanızı hemen kesip vergi avantajını bu dönem kullanabilirsiniz.\n` +
      `💳 *Finansman:* 1.000.000 TL 12 Ay %0 Faiz (83.333 TL/Ay) + takas imkanı.${discountLine}${eurLine}\n\n` +
      `👇 *Firmanıza özel fiyat, KDV ve taksit tablosunu incelemek (isterseniz tek tuşla muhasebecinize iletmek) için tıklayın:*\n` +
      `${link}\n\n` +
      `İyi çalışmalar dilerim.\n*Can Murat — 0544 622 59 31 | IVECO ERC Samsun*`
    );
  }

  if (cfg.scenario === 'tradein') {
    return (
      `${greeting},\n\n` +
      `Ben IVECO ERC Samsun Otomotiv *Satış Sorumlusu Can Murat* (0544 622 59 31).\n\n` +
      `Mevcut aracınızı takasa verip ${vehicleFocusText} grubundan sıfır 2026 modele geçmek isterseniz, telefon trafiğine girmeden 10 saniyede hesap yapabileceğiniz size özel ekranı hazırladım:\n\n` +
      `🔄 Elinizdeki aracın takas değerini düşüp *1.000.000 TL %0 Faizle* kalan taksitinizi anında görün.\n` +
      `📸 Dilerseniz aracınızın 4 resmini (dıştan, içten, KM, ruhsat) ekrandan yükleyin, 15 dakikada net takas ön fiyatınızı iletelim.${discountLine}${eurLine}\n\n` +
      `👇 *Size özel canlı fiyat ve takas ekranınız:*\n` +
      `${link}\n\n` +
      `*Satış Sorumlusu Can Murat — 0544 622 59 31*`
    );
  }

  if (cfg.scenario === 'friendly') {
    const friendlyGreet = contactName ? `${contactName} abi selamlar` : `Merhaba, hayırlı işler`;
    return (
      `${friendlyGreet}, bol kazançlar dilerim. 🙏\n\n` +
      `Ben IVECO ERC Samsun'dan *Can Murat* (0544 622 59 31). ${jobDesc} işinize uygun ${vehicleFocusText} 2026 güncel fiyatları, takas düşümü ve 1M TL %0 faiz taksit tablosunu tek ekranda topladım.${discountLine}${eurLine}\n\n` +
      `Kimseyi aramadan 10 saniyede kendiniz bakabilir, kafanıza yatan model olursa tek tuşla bana düşürebilirsiniz:\n` +
      `👉 ${link}\n\n` +
      `Hayırlı işler, selamlar!\n*Can Murat — 0544 622 59 31*`
    );
  }

  if (cfg.scenario === 'exporter_eur') {
    return (
      `${greeting},\n\n` +
      `Ben IVECO ERC Samsun Otomotiv *Satış Sorumlusu Can Murat* (0544 622 59 31).\n\n` +
      `İhracatçı ve döviz geliri olan firmalarımıza özel *Euro (€) bazlı ticari araç finansmanı* ve ${vehicleFocusText} grubundaki 2026 model güncel fiyat / %20 KDV avantaj tablomuzu firmanız adına hazırladım.${discountLine}\n\n` +
      `👇 *Euro (€) kredi simülasyonu ve firmanıza özel teklif ekranını açmak için tıklayın:*\n` +
      `${link}\n\n` +
      `Saygılarımla,\n*Satış Sorumlusu Can Murat — 0544 622 59 31*\n*IVECO ERC Samsun Otomotiv*`
    );
  }

  // Default: 'job_specific' (İş Özelinde Kurumsal)
  return (
    `${greeting},\n\n` +
    `Ben IVECO ERC Samsun Otomotiv *Satış Sorumlusu Can Murat* (0544 622 59 31).\n\n` +
    `Firmanızın ${jobDesc} operasyonuna uygun olarak süzdüğüm ${vehicleFocusText} 2026 güncel fiyat listesi, takas + %0 faizli kredi hesaplayıcısı ve tek tuşla mali müşavirinize iletebileceğiniz %20 KDV / amortisman özetini içeren size özel bağlantıyı paylaşıyorum:${discountLine}${eurLine}\n\n` +
    `👉 ${link}\n\n` +
    `İhtiyacınıza özel proforma çalışması veya yerinizde görüşme için bu mesajdan ya da bağlantı üzerinden doğrudan dönüş yapabilirsiniz.\n\n` +
    `İyi çalışmalar dilerim.\n*Satış Sorumlusu Can Murat — 0544 622 59 31*\n*IVECO ERC Samsun Otomotiv*`
  );
}

export default function VipOutreachPlanner() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [city, setCity] = useState('all');
  const [statusFilter, setStatusFilter] = useState('ready'); // ready | sent | landline_only | all
  const [sourceFilter, setSourceFilter] = useState('all');   // all | erc_oto_excel | crm
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);

  // Varsayılan (Hızlı Gönderim + Konfigüratör Başlangıç) Ayarları
  const [defaultCfg, setDefaultCfg] = useState({
    sector: 'all',
    customJobDesc: '',
    groups: [],
    scenario: 'job_specific',
    openTab: 'catalog',
    eurLoan: false,
    enableDiscount: false,
    discountType: 'amount',
    discountValue: 50000,
    discountTitle: 'VIP Müşteri İskontosu',
  });
  const [showGlobalConfig, setShowGlobalConfig] = useState(true);

  // Müşteri Özelinde Konfigürasyon Modalı
  const [configCustomer, setConfigCustomer] = useState(null);
  const [modalCfg, setModalCfg] = useState(null);
  const [customMessage, setCustomMessage] = useState('');
  const [isMessageManuallyEdited, setIsMessageManuallyEdited] = useState(false);

  const [dailyGoal, setDailyGoal] = useState(() => {
    try {
      return Number(localStorage.getItem('iveco_vip_daily_goal')) || 30;
    } catch {
      return 30;
    }
  });
  const [busyId, setBusyId] = useState(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const loadPlan = useCallback(async () => {
    setLoading(true);
    try {
      const res = await crmApi.getVipOutreachPlan({
        city: city === 'all' ? undefined : city,
        status_filter: statusFilter,
        source_filter: sourceFilter,
        search: search || undefined,
        page,
        page_size: 30,
      });
      setData(res.data);
    } catch {
      toast.error('VIP planlama listesi yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [city, statusFilter, sourceFilter, search, page]);

  useEffect(() => {
    loadPlan();
  }, [loadPlan]);

  // Tarayıcı localStorage'da kayıtlı eski Vergi Radarı / Dashboard gönderimlerini otomatik canlı CRM'e aktar
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('iveco_year_end_tax_sent_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const phones = Object.keys(parsed || {}).filter(Boolean);
      if (phones.length === 0) return;
      const syncFlag = 'iveco_tax_sent_synced_count_v1';
      if (Number(window.localStorage.getItem(syncFlag) || 0) === phones.length) return;
      crmApi.bulkMarkVipSent({ phones, note: '[Tarayıcı Geçmişi] Daha önce gönderilen VIP/Vergi Radarı linki eşitlendi.' })
        .then((res) => {
          window.localStorage.setItem(syncFlag, String(phones.length));
          const newly = res.data?.newly_marked || 0;
          if (newly > 0) {
            toast.success(`🔄 Tarayıcınızdan ${newly} eski VIP gönderimi canlı CRM ile eşitlendi!`);
            loadPlan();
          }
        })
        .catch(() => {});
    } catch {}
  }, [loadPlan]);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Modal için canlı link & otomatik mesaj üretimi
  const modalGeneratedLink = useMemo(() => {
    if (!configCustomer || !modalCfg) return '';
    const resolvedSec = modalCfg.sector === 'auto' ? detectCustomerSectorKey(configCustomer) : modalCfg.sector;
    return buildCustomerVipPortalLink(configCustomer, resolvedSec, {
      ...modalCfg,
      eurLoan: modalCfg.eurLoan || modalCfg.scenario === 'exporter_eur',
      refCode: 'wa_ozel',
    });
  }, [configCustomer, modalCfg]);

  useEffect(() => {
    if (!configCustomer || !modalCfg || isMessageManuallyEdited) return;
    setCustomMessage(buildConfiguredMessage(configCustomer, {
      ...modalCfg,
      eurLoan: modalCfg.eurLoan || modalCfg.scenario === 'exporter_eur',
    }, modalGeneratedLink));
  }, [configCustomer, modalCfg, modalGeneratedLink, isMessageManuallyEdited]);

  const openCustomerConfigurator = (cust) => {
    const autoSec = detectCustomerSectorKey(cust);
    setConfigCustomer(cust);
    setModalCfg({
      ...defaultCfg,
      companyName: cust.company_name || '',
      contactName: cust.primary_contact_name || '',
      sector: defaultCfg.sector === 'auto' ? autoSec : defaultCfg.sector,
    });
    setIsMessageManuallyEdited(false);
  };

  const toggleGroupIn = (setter, gid) => {
    setter((prev) => {
      const exists = (prev.groups || []).includes(gid);
      return {
        ...prev,
        groups: exists ? prev.groups.filter((x) => x !== gid) : [...(prev.groups || []), gid],
      };
    });
  };

  const handleGoalChange = (g) => {
    setDailyGoal(g);
    try {
      localStorage.setItem('iveco_vip_daily_goal', String(g));
    } catch {}
  };

  const handleSyncExisting = async () => {
    setSyncing(true);
    try {
      const res = await crmApi.syncExistingVipLinks();
      const d = res.data || {};
      toast.success(`Tarama tamamlandı: ${d.opened_marked || 0} inceleyen, ${d.sent_marked || 0} gönderilmiş kayıt eşitlendi`);
      loadPlan();
    } catch {
      toast.error('Eşitleme sırasında hata oluştu');
    } finally {
      setSyncing(false);
    }
  };

  const finalizeSentInDb = async (cust, noteText) => {
    await crmApi.markVipLinkSent(cust.id, {
      status: 'sent',
      note: noteText,
    });
    setData((prev) => {
      if (!prev) return prev;
      const wasPending = !cust.vip_link_status;
      return {
        ...prev,
        summary: {
          ...prev.summary,
          ready_gsm_pending: Math.max(0, (prev.summary?.ready_gsm_pending || 0) - (wasPending ? 1 : 0)),
          already_sent_or_opened: (prev.summary?.already_sent_or_opened || 0) + (wasPending ? 1 : 0),
          already_sent: (prev.summary?.already_sent || 0) + (wasPending ? 1 : 0),
          sent_today: (prev.summary?.sent_today || 0) + (wasPending ? 1 : 0),
        },
        items: statusFilter === 'ready'
          ? prev.items.filter((x) => x.id !== cust.id)
          : prev.items.map((x) =>
              x.id === cust.id
                ? { ...x, vip_link_status: x.vip_link_status === 'opened' ? 'opened' : 'sent', vip_link_sent_at: new Date().toISOString() }
                : x
            ),
      };
    });
  };

  const handleQuickSendVip = async (cust) => {
    if (!cust.phone) {
      toast.error('Bu müşterinin GSM numarası bulunmuyor');
      return;
    }
    setBusyId(cust.id);
    try {
      const cfg = {
        ...defaultCfg,
        companyName: cust.company_name || '',
        contactName: cust.primary_contact_name || '',
        eurLoan: defaultCfg.eurLoan || defaultCfg.scenario === 'exporter_eur',
      };
      const resolvedSec = cfg.sector === 'auto' ? detectCustomerSectorKey(cust) : cfg.sector;
      const link = buildCustomerVipPortalLink(cust, resolvedSec, { ...cfg, refCode: 'wa_ozel' });
      const msg = buildConfiguredMessage(cust, cfg, link);
      launchNativeWhatsApp(cust.phone, msg);
      await finalizeSentInDb(cust, `[VIP Planlama - ${cfg.scenario}${cfg.groups.length ? ' / ' + cfg.groups.join(',') : ''}] Özel VIP link WhatsApp ile gönderildi.`);
      toast.success(`✅ ${cust.company_name} — VIP link açıldı ve "Atıldı" işaretlendi`);
    } catch {
      toast.error('Gönderim durumu kaydedilemedi');
    } finally {
      setBusyId(null);
    }
  };

  const handleModalSendVip = async () => {
    if (!configCustomer || !configCustomer.phone) {
      toast.error('Bu müşterinin GSM numarası bulunmuyor');
      return;
    }
    setBusyId(configCustomer.id);
    try {
      launchNativeWhatsApp(configCustomer.phone, customMessage);
      const grpNote = modalCfg?.groups?.length ? ` [${modalCfg.groups.join(',')}]` : '';
      const discNote = modalCfg?.enableDiscount ? ` [İskonto: ${modalCfg.discountValue}${modalCfg.discountType === 'percent' ? '%' : 'TL'}]` : '';
      await finalizeSentInDb(
        configCustomer,
        `[VIP Konfigüratör - ${modalCfg?.scenario}]${grpNote}${discNote} İş özelinde VIP link WhatsApp ile gönderildi.`
      );
      toast.success(`✅ ${configCustomer.company_name} — Konfigüre edilmiş VIP link gönderildi!`);
      setConfigCustomer(null);
    } catch {
      toast.error('Gönderim durumu kaydedilemedi');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAlreadySent = async (cust) => {
    setBusyId(cust.id);
    try {
      await crmApi.markVipLinkSent(cust.id, {
        status: 'sent',
        note: '[VIP Planlama] Daha önce gönderildi olarak manuel işaretlendi.',
      });
      toast.success(`✓ ${cust.company_name} "VIP Atıldı" olarak işaretlendi`);
      loadPlan();
    } catch {
      toast.error('İşaretlenemedi');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetSent = async (cust) => {
    setBusyId(cust.id);
    try {
      await crmApi.resetVipLinkSent(cust.id);
      toast.success(`↺ ${cust.company_name} tekrar gönderim kuyruğuna alındı`);
      loadPlan();
    } catch {
      toast.error('Sıfırlanamadı');
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkMarkSubmit = async () => {
    const lines = bulkText.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (lines.length === 0) {
      toast.error('Lütfen en az bir telefon numarası veya firma adı yapıştırın');
      return;
    }
    const phones = [];
    const names = [];
    for (const line of lines) {
      const digits = line.replace(/\D/g, '');
      if (digits.length >= 10) phones.push(digits);
      else if (line.length >= 4) names.push(line);
    }
    setBulkSubmitting(true);
    try {
      const res = await crmApi.bulkMarkVipSent({ phones, names, note: '[Toplu İşaretleme] Daha önce WhatsApp ile VIP link gönderildi.' });
      const d = res.data || {};
      toast.success(`✅ ${d.newly_marked || 0} yeni müşteri "VIP Atıldı" işaretlendi (${d.already_marked || 0} zaten işaretliydi).`);
      setBulkText('');
      setShowBulkModal(false);
      loadPlan();
    } catch {
      toast.error('Toplu işaretleme sırasında hata oluştu');
    } finally {
      setBulkSubmitting(false);
    }
  };

  const handleCopyConfiguredLink = (cust) => {
    const resolvedSec = defaultCfg.sector === 'auto' ? detectCustomerSectorKey(cust) : defaultCfg.sector;
    const link = buildCustomerVipPortalLink(cust, resolvedSec, {
      ...defaultCfg,
      companyName: cust.company_name,
      contactName: cust.primary_contact_name || '',
      eurLoan: defaultCfg.eurLoan || defaultCfg.scenario === 'exporter_eur',
      refCode: 'wa_ozel',
    });
    navigator.clipboard.writeText(link);
    toast.success(`📋 ${cust.company_name} konfigüre edilmiş VIP linki kopyalandı`);
  };

  const summary = data?.summary || {};
  const cityBreakdown = data?.city_breakdown || [];
  const items = data?.items || [];
  const sentToday = summary.sent_today || 0;
  const goalPct = Math.min(100, Math.round((sentToday / Math.max(1, dailyGoal)) * 100));
  const topCities = cityBreakdown.slice(0, 10);

  return (
    <div style={{ padding: '16px', maxWidth: '1400px', margin: '0 auto', color: '#f8fafc' }}>
      {/* Üst Başlık */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
        gap: '12px', marginBottom: '16px', padding: '16px 20px', borderRadius: '14px',
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95) 0%, rgba(30, 58, 138, 0.45) 100%)',
        border: '1px solid rgba(56, 189, 248, 0.3)',
      }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#f8fafc' }}>
            👑 VIP Link Gönderim & Konfigürasyon Merkezi
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#94a3b8' }}>
            Her müşteriye kendi işine, tonajına ve araç grubuna özel VIP link &amp; mesaj konfigüre edin — gönderilenler otomatik işaretlenir.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 14px', borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.16)', border: '1px solid rgba(16, 185, 129, 0.45)',
              color: '#6ee7b7', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer',
            }}
          >
            <FiCheckCircle size={14} /> Toplu Atıldı İşaretle
          </button>
          <button
            type="button"
            onClick={handleSyncExisting}
            disabled={syncing}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 14px', borderRadius: '10px',
              background: 'rgba(245, 158, 11, 0.16)', border: '1px solid rgba(245, 158, 11, 0.45)',
              color: '#fbbf24', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer',
            }}
          >
            <FiRefreshCw className={syncing ? 'spin' : ''} size={14} />
            {syncing ? 'Taranıyor...' : 'Atılan VIP Linkleri Eşitle'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/customers')}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 14px', borderRadius: '10px',
              background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.14)',
              color: '#e2e8f0', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer',
            }}
          >
            Müşteri Listesi
          </button>
        </div>
      </div>

      {/* KPI Özet Kartları */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '12px', marginBottom: '14px',
      }}>
        <div
          onClick={() => { setStatusFilter('ready'); setPage(1); }}
          style={{
            padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
            background: statusFilter === 'ready' ? 'rgba(16, 185, 129, 0.18)' : 'rgba(15, 23, 42, 0.85)',
            border: `1px solid ${statusFilter === 'ready' ? '#10b981' : 'rgba(148,163,184,0.2)'}`,
          }}
        >
          <div style={{ fontSize: '0.75rem', color: '#6ee7b7', fontWeight: 700 }}>🟢 GÖNDERİME HAZIR (GSM VAR)</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px', color: '#ecfdf5' }}>
            {(summary.ready_gsm_pending || 0).toLocaleString('tr-TR')}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Henüz VIP link atılmamış cep telefonlu firma</div>
        </div>

        <div
          onClick={() => { setStatusFilter('sent'); setPage(1); }}
          style={{
            padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
            background: statusFilter === 'sent' ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 23, 42, 0.85)',
            border: `1px solid ${statusFilter === 'sent' ? '#38bdf8' : 'rgba(148,163,184,0.2)'}`,
          }}
        >
          <div style={{ fontSize: '0.75rem', color: '#7dd3fc', fontWeight: 700 }}>✅ VIP LİNK ATILDI / İNCELEDİ</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px', color: '#f0f9ff' }}>
            {(summary.already_sent_or_opened || 0).toLocaleString('tr-TR')}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
            👀 {summary.already_opened || 0} tıklayıp inceledi • 📤 {summary.already_sent || 0} gönderildi
          </div>
        </div>

        <div
          onClick={() => { setStatusFilter('landline_only'); setPage(1); }}
          style={{
            padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
            background: statusFilter === 'landline_only' ? 'rgba(245, 158, 11, 0.18)' : 'rgba(15, 23, 42, 0.85)',
            border: `1px solid ${statusFilter === 'landline_only' ? '#f59e0b' : 'rgba(148,163,184,0.2)'}`,
          }}
        >
          <div style={{ fontSize: '0.75rem', color: '#fcd34d', fontWeight: 700 }}>☎️ SADECE SABİT HAT</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px', color: '#fffbeb' }}>
            {(summary.landline_only || 0).toLocaleString('tr-TR')}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Aranıp GSM istenecek firmalar</div>
        </div>

        <div style={{
          padding: '14px 16px', borderRadius: '12px',
          background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(168, 85, 247, 0.35)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', color: '#d8b4fe', fontWeight: 700 }}>🎯 BUGÜNKÜ HEDEF</span>
            <div style={{ display: 'flex', gap: '4px' }}>
              {DAILY_GOAL_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => handleGoalChange(g)}
                  style={{
                    padding: '2px 6px', borderRadius: '6px', fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer',
                    background: dailyGoal === g ? '#a855f7' : 'rgba(255,255,255,0.08)',
                    color: dailyGoal === g ? '#fff' : '#cbd5e1', border: 'none',
                  }}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, marginTop: '4px', color: '#faf5ff' }}>
            {sentToday} / {dailyGoal} <span style={{ fontSize: '0.85rem', color: '#c084fc' }}>({goalPct}%)</span>
          </div>
          <div style={{ height: '7px', borderRadius: '99px', background: 'rgba(255,255,255,0.1)', marginTop: '6px', overflow: 'hidden' }}>
            <div style={{ width: `${goalPct}%`, height: '100%', background: 'linear-gradient(90deg, #a855f7, #22c55e)', transition: 'width 0.3s' }} />
          </div>
        </div>
      </div>

      {/* İŞ ÖZELİNDE VARSAYILAN VIP LİNK KONFİGÜRATÖRÜ */}
      <div style={{
        marginBottom: '14px', padding: '14px 16px', borderRadius: '12px',
        background: 'linear-gradient(135deg, rgba(15,23,42,0.92), rgba(2,132,199,0.12))',
        border: '1px solid rgba(56, 189, 248, 0.3)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: showGlobalConfig ? '12px' : 0 }}>
          <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#7dd3fc', display: 'flex', alignItems: 'center', gap: '7px' }}>
            <FiSliders size={15} /> ⚙️ Varsayılan VIP Link &amp; Mesaj Konfigüratörü
            <span style={{ fontSize: '0.73rem', fontWeight: 500, color: '#94a3b8' }}>
              (Hızlı gönderimde bunlar kullanılır • Her müşteri için satırdaki &quot;Konfigüre Et&quot; ile tek tek de özelleştirebilirsiniz)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowGlobalConfig((v) => !v)}
            style={{
              padding: '4px 10px', borderRadius: '7px', background: 'rgba(255,255,255,0.08)',
              border: 'none', color: '#cbd5e1', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
            }}
          >
            {showGlobalConfig ? 'Gizle ▲' : 'Göster ▼'}
          </button>
        </div>

        {showGlobalConfig && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {/* Satır 1: Senaryo + İş Profili + Açılış Sekmesi */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                  🎯 İş / Sektör Profili
                </label>
                <select
                  value={defaultCfg.sector}
                  onChange={(e) => setDefaultCfg((p) => ({ ...p, sector: e.target.value }))}
                  style={{
                    width: '100%', padding: '8px 10px', borderRadius: '9px',
                    background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.28)',
                    color: '#f8fafc', fontSize: '0.8rem', fontWeight: 600,
                  }}
                >
                  {SECTOR_PROFILES.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                  🗣️ Mesaj Senaryosu
                </label>
                <select
                  value={defaultCfg.scenario}
                  onChange={(e) => setDefaultCfg((p) => ({ ...p, scenario: e.target.value }))}
                  style={{
                    width: '100%', padding: '8px 10px', borderRadius: '9px',
                    background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.28)',
                    color: '#f8fafc', fontSize: '0.8rem', fontWeight: 600,
                  }}
                >
                  {SCENARIO_OPTIONS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                  📄 Linkte İlk Açılacak Sekme
                </label>
                <select
                  value={defaultCfg.openTab}
                  onChange={(e) => setDefaultCfg((p) => ({ ...p, openTab: e.target.value }))}
                  style={{
                    width: '100%', padding: '8px 10px', borderRadius: '9px',
                    background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.28)',
                    color: '#f8fafc', fontSize: '0.8rem', fontWeight: 600,
                  }}
                >
                  {OPEN_TAB_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Satır 2: Araç Grubu Paketleri & Tekli Seçim */}
            <div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>🚛 Linkte Gösterilecek Araçlar:</span>
                {VEHICLE_PRESETS.map((pr) => {
                  const active = JSON.stringify([...(defaultCfg.groups || [])].sort()) === JSON.stringify([...pr.groups].sort());
                  return (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => setDefaultCfg((p) => ({ ...p, groups: [...pr.groups] }))}
                      style={{
                        padding: '4px 9px', borderRadius: '7px', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer',
                        background: active ? '#0284c7' : 'rgba(255,255,255,0.06)',
                        color: active ? '#fff' : '#cbd5e1', border: 'none',
                      }}
                    >
                      {pr.label}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {VEHICLE_GROUPS.map((g) => {
                  const sel = (defaultCfg.groups || []).includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => toggleGroupIn(setDefaultCfg, g.id)}
                      style={{
                        padding: '5px 10px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                        background: sel ? 'rgba(34,197,94,0.22)' : 'rgba(2,6,23,0.6)',
                        color: sel ? '#4ade80' : '#94a3b8',
                        border: `1px solid ${sel ? '#22c55e' : 'rgba(148,163,184,0.2)'}`,
                      }}
                    >
                      {sel ? '✓ ' : ''}{g.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Satır 3: Euro Kredisi & VIP İskonto */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', paddingTop: '4px' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 700, color: '#93c5fd', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={defaultCfg.eurLoan}
                  onChange={(e) => setDefaultCfg((p) => ({ ...p, eurLoan: e.target.checked }))}
                />
                🇪🇺 İhracatçı Euro (€) Kredisi Aktif
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 700, color: '#fcd34d', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={defaultCfg.enableDiscount}
                  onChange={(e) => setDefaultCfg((p) => ({ ...p, enableDiscount: e.target.checked }))}
                />
                🏷️ Özel VIP İskonto Tanımla
              </label>

              {defaultCfg.enableDiscount && (
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="number"
                    value={defaultCfg.discountValue}
                    onChange={(e) => setDefaultCfg((p) => ({ ...p, discountValue: Number(e.target.value) || 0 }))}
                    style={{
                      width: '105px', padding: '5px 8px', borderRadius: '7px',
                      background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(251,191,36,0.45)',
                      color: '#fde68a', fontSize: '0.78rem', fontWeight: 700,
                    }}
                  />
                  <select
                    value={defaultCfg.discountType}
                    onChange={(e) => setDefaultCfg((p) => ({ ...p, discountType: e.target.value }))}
                    style={{
                      padding: '5px 8px', borderRadius: '7px',
                      background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(251,191,36,0.45)',
                      color: '#fde68a', fontSize: '0.78rem', fontWeight: 700,
                    }}
                  >
                    <option value="amount">TL</option>
                    <option value="percent">%</option>
                  </select>
                  <input
                    type="text"
                    value={defaultCfg.discountTitle}
                    onChange={(e) => setDefaultCfg((p) => ({ ...p, discountTitle: e.target.value }))}
                    placeholder="İskonto başlığı"
                    style={{
                      width: '180px', padding: '5px 8px', borderRadius: '7px',
                      background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(251,191,36,0.35)',
                      color: '#f8fafc', fontSize: '0.78rem',
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* İl Bazlı Planlama Şeridi */}
      <div style={{
        marginBottom: '12px', padding: '12px 14px', borderRadius: '12px',
        background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(148, 163, 184, 0.18)',
      }}>
        <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <FiMapPin size={13} color="#38bdf8" /> İL BAZLI GÖNDERİM PLANLAMA:
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <button
            type="button"
            onClick={() => { setCity('all'); setPage(1); }}
            style={{
              padding: '6px 11px', borderRadius: '9px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer',
              background: city === 'all' ? '#0284c7' : 'rgba(255,255,255,0.05)',
              color: city === 'all' ? '#fff' : '#cbd5e1',
              border: `1px solid ${city === 'all' ? '#38bdf8' : 'rgba(255,255,255,0.1)'}`,
            }}
          >
            🇹🇷 Tüm İller ({(summary.ready_gsm_pending || 0).toLocaleString('tr-TR')})
          </button>
          {topCities.map((c) => (
            <button
              key={c.city}
              type="button"
              onClick={() => { setCity(c.city); setPage(1); }}
              style={{
                padding: '6px 11px', borderRadius: '9px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer',
                background: city === c.city ? '#0284c7' : 'rgba(255,255,255,0.05)',
                color: city === c.city ? '#fff' : '#e2e8f0',
                border: `1px solid ${city === c.city ? '#38bdf8' : 'rgba(255,255,255,0.1)'}`,
              }}
            >
              {c.city}{' '}
              <span style={{ color: city === c.city ? '#bae6fd' : '#34d399', fontWeight: 800 }}>
                {c.ready_gsm}
              </span>
              {c.sent_or_opened > 0 && (
                <span style={{ color: '#94a3b8', fontSize: '0.7rem', marginLeft: '4px' }}>
                  (✓{c.sent_or_opened})
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setCity('other'); setPage(1); }}
            style={{
              padding: '6px 11px', borderRadius: '9px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer',
              background: city === 'other' ? '#0284c7' : 'rgba(255,255,255,0.05)',
              color: city === 'other' ? '#fff' : '#cbd5e1',
              border: `1px solid ${city === 'other' ? '#38bdf8' : 'rgba(255,255,255,0.1)'}`,
            }}
          >
            Diğer İller
          </button>
        </div>
      </div>

      {/* Arama & Liste Filtre Barı */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center',
        marginBottom: '12px', padding: '10px 14px', borderRadius: '12px',
        background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(148,163,184,0.18)',
      }}>
        <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '380px' }}>
          <FiSearch size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Firma adı, sektör, ilçe veya telefon ara..."
            style={{
              width: '100%', padding: '8px 10px 8px 32px', borderRadius: '9px',
              background: 'rgba(2, 6, 23, 0.7)', border: '1px solid rgba(148,163,184,0.25)',
              color: '#f8fafc', fontSize: '0.82rem',
            }}
          />
        </div>

        <select
          value={sourceFilter}
          onChange={(e) => { setSourceFilter(e.target.value); setPage(1); }}
          style={{
            padding: '8px 10px', borderRadius: '9px',
            background: 'rgba(2, 6, 23, 0.85)', border: '1px solid rgba(148,163,184,0.25)',
            color: '#f8fafc', fontSize: '0.8rem', fontWeight: 600,
          }}
        >
          <option value="all">Tüm Kaynaklar</option>
          <option value="erc_oto_excel">Sadece ERC OTO Excel</option>
          <option value="crm">Sadece Mevcut CRM</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          style={{
            padding: '8px 10px', borderRadius: '9px',
            background: 'rgba(2, 6, 23, 0.85)', border: '1px solid rgba(148,163,184,0.25)',
            color: '#f8fafc', fontSize: '0.8rem', fontWeight: 600,
          }}
        >
          <option value="ready">🟢 Gönderime Hazır (GSM Var)</option>
          <option value="sent">✅ VIP Link Atıldı / İnceledi</option>
          <option value="landline_only">☎️ Sadece Sabit Hat</option>
          <option value="all">📋 Tümü</option>
        </select>
      </div>

      {/* Müşteri Listesi */}
      <div style={{
        borderRadius: '14px', background: 'rgba(15, 23, 42, 0.85)',
        border: '1px solid rgba(148, 163, 184, 0.18)', overflow: 'hidden',
      }}>
        <div style={{
          padding: '10px 16px', borderBottom: '1px solid rgba(148,163,184,0.15)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px',
          fontSize: '0.8rem', color: '#94a3b8',
        }}>
          <span>
            Gösterilen: <strong style={{ color: '#f8fafc' }}>{(data?.total || 0).toLocaleString('tr-TR')}</strong> müşteri
            {' '}• Sayfa <strong style={{ color: '#f8fafc' }}>{data?.page || 1}</strong> / {data?.total_pages || 1}
          </span>
          {data?.total_pages > 1 && (
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{
                  padding: '5px 10px', borderRadius: '7px', background: 'rgba(255,255,255,0.08)',
                  color: '#f8fafc', border: 'none', cursor: page <= 1 ? 'not-allowed' : 'pointer', opacity: page <= 1 ? 0.4 : 1,
                }}
              >
                ← Önceki
              </button>
              <button
                type="button"
                disabled={page >= (data?.total_pages || 1)}
                onClick={() => setPage((p) => p + 1)}
                style={{
                  padding: '5px 10px', borderRadius: '7px', background: 'rgba(255,255,255,0.08)',
                  color: '#f8fafc', border: 'none', cursor: page >= (data?.total_pages || 1) ? 'not-allowed' : 'pointer',
                  opacity: page >= (data?.total_pages || 1) ? 0.4 : 1,
                }}
              >
                Sonraki →
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>Yükleniyor...</div>
        ) : items.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
            Bu filtreye uygun müşteri bulunamadı.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {items.map((c) => {
              const isSent = c.vip_link_status === 'sent' || c.vip_link_status === 'opened';
              return (
                <div
                  key={c.id}
                  style={{
                    display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
                    gap: '10px', padding: '12px 16px',
                    borderBottom: '1px solid rgba(148,163,184,0.1)',
                    background: isSent ? 'rgba(56, 189, 248, 0.04)' : 'transparent',
                  }}
                >
                  <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                      <span
                        onClick={() => navigate(`/customers/${c.id}`)}
                        style={{ fontWeight: 800, fontSize: '0.92rem', color: '#f8fafc', cursor: 'pointer' }}
                      >
                        {c.company_name}
                      </span>
                      {c.sector && (
                        <span style={{ padding: '2px 7px', borderRadius: '6px', fontSize: '0.67rem', fontWeight: 700, background: 'rgba(148,163,184,0.15)', color: '#cbd5e1' }}>
                          {c.sector}
                        </span>
                      )}
                      {c.vip_link_status === 'opened' && (
                        <span style={{ padding: '2px 7px', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 800, background: 'rgba(16,185,129,0.2)', color: '#34d399' }}>
                          👀 VIP Linki İnceledi{formatVipDate(c.vip_link_opened_at)}
                        </span>
                      )}
                      {c.vip_link_status === 'sent' && (
                        <span style={{ padding: '2px 7px', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 800, background: 'rgba(56,189,248,0.2)', color: '#7dd3fc' }}>
                          ✅ VIP Link Atıldı{formatVipDate(c.vip_link_sent_at)}
                        </span>
                      )}
                      {c.source === 'erc_oto_excel' && (
                        <span style={{ padding: '2px 6px', borderRadius: '6px', fontSize: '0.66rem', fontWeight: 700, background: 'rgba(245,158,11,0.16)', color: '#fbbf24' }}>
                          ERC
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '4px', fontSize: '0.78rem', color: '#94a3b8' }}>
                      <span>📍 {c.city}{c.district ? ` / ${c.district}` : ''}</span>
                      {c.primary_contact_name && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#cbd5e1' }}>
                          <FiUser size={11} /> {c.primary_contact_name}
                          {c.contacts_count > 1 ? ` (+${c.contacts_count - 1})` : ''}
                        </span>
                      )}
                      {c.phone && (
                        <span style={{ color: c.has_gsm ? '#4ade80' : '#fcd34d', fontWeight: 700 }}>
                          {c.has_gsm ? '📱' : '☎️'} {c.phone}
                        </span>
                      )}
                      {c.landline_phone && (
                        <span style={{ color: '#94a3b8' }}>☎️ {c.landline_phone}</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {c.has_gsm && (
                      <>
                        <button
                          type="button"
                          onClick={() => openCustomerConfigurator(c)}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '5px',
                            padding: '8px 12px', borderRadius: '9px', cursor: 'pointer',
                            background: 'rgba(56, 189, 248, 0.18)', border: '1px solid rgba(56, 189, 248, 0.45)',
                            color: '#7dd3fc', fontWeight: 800, fontSize: '0.77rem',
                          }}
                        >
                          <FiSliders size={13} /> Konfigüre Et
                        </button>
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => handleQuickSendVip(c)}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '6px',
                            padding: '8px 13px', borderRadius: '9px', border: 'none', cursor: 'pointer',
                            background: isSent ? 'rgba(34,197,94,0.2)' : '#22c55e',
                            color: isSent ? '#86efac' : '#052e16',
                            fontWeight: 900, fontSize: '0.78rem',
                          }}
                        >
                          <FiSend size={13} /> {isSent ? 'Tekrar At' : 'Hızlı VIP At'}
                        </button>
                      </>
                    )}

                    {!c.has_gsm && c.phone && (
                      <a
                        href={`tel:${c.phone.replace(/\s+/g, '')}`}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '5px',
                          padding: '8px 12px', borderRadius: '9px', textDecoration: 'none',
                          background: 'rgba(245, 158, 11, 0.2)', color: '#fcd34d',
                          fontWeight: 800, fontSize: '0.78rem',
                        }}
                      >
                        <FiPhone size={13} /> Sabit Hattan Ara
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopyConfiguredLink(c)}
                      title="Konfigüre VIP Linki Kopyala"
                      style={{
                        padding: '8px 9px', borderRadius: '9px',
                        background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                        color: '#cbd5e1', cursor: 'pointer',
                      }}
                    >
                      <FiCopy size={13} />
                    </button>

                    {!isSent ? (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleMarkAlreadySent(c)}
                        title="Daha önce attıysanız 'Atıldı' olarak işaretle"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '4px',
                          padding: '8px 10px', borderRadius: '9px',
                          background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)',
                          color: '#7dd3fc', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                        }}
                      >
                        <FiCheckCircle size={13} /> Atıldı
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleResetSent(c)}
                        title="Tekrar gönderim kuyruğuna al"
                        style={{
                          padding: '8px 9px', borderRadius: '9px',
                          background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                          color: '#94a3b8', cursor: 'pointer',
                        }}
                      >
                        <FiRotateCcw size={13} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => navigate(`/customers/${c.id}`)}
                      title="Müşteri Kartını Aç"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '4px',
                        padding: '8px 10px', borderRadius: '9px',
                        background: 'rgba(139,92,246,0.16)', border: '1px solid rgba(139,92,246,0.35)',
                        color: '#c4b5fd', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      Kart <FiExternalLink size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MÜŞTERİ ÖZELİNDE VIP LİNK & MESAJ KONFİGÜRATÖR MODALI */}
      {configCustomer && modalCfg && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(2, 6, 23, 0.82)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '14px',
          overflowY: 'auto',
        }}>
          <div style={{
            width: '100%', maxWidth: '760px', maxHeight: '92vh', overflowY: 'auto',
            borderRadius: '16px', padding: '20px',
            background: '#0f172a', border: '1px solid rgba(56, 189, 248, 0.4)', color: '#f8fafc',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', marginBottom: '14px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 900, color: '#f8fafc' }}>
                  ⚙️ İş Özelinde VIP Link &amp; Mesaj Konfigüratörü
                </h2>
                <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '3px' }}>
                  {configCustomer.company_name} • 📍 {configCustomer.city} • 📱 {configCustomer.phone}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfigCustomer(null)}
                style={{
                  padding: '6px', borderRadius: '8px', background: 'rgba(255,255,255,0.08)',
                  border: 'none', color: '#cbd5e1', cursor: 'pointer',
                }}
              >
                <FiX size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* 1. Hitap & Yetkili */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                    🏢 Linkte &amp; Mesajda Görünecek Firma Adı
                  </label>
                  <input
                    type="text"
                    value={modalCfg.companyName}
                    onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, companyName: e.target.value })); }}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: '9px', boxSizing: 'border-box',
                      background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.3)', color: '#f8fafc', fontSize: '0.82rem',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                    👤 Yetkili Adı (Opsiyonel — örn. Mehmet Bey)
                  </label>
                  <input
                    type="text"
                    value={modalCfg.contactName}
                    onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, contactName: e.target.value })); }}
                    placeholder="Örn: Ahmet Bey"
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: '9px', boxSizing: 'border-box',
                      background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.3)', color: '#f8fafc', fontSize: '0.82rem',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                    ✍️ İşe Özel Tanım (Opsiyonel — örn. cam ve ayna sevkiyatı)
                  </label>
                  <input
                    type="text"
                    value={modalCfg.customJobDesc || ''}
                    onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, customJobDesc: e.target.value })); }}
                    placeholder="Boş bırakırsanız aşağıdaki sektör profili kullanılır"
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: '9px', boxSizing: 'border-box',
                      background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.3)', color: '#f8fafc', fontSize: '0.82rem',
                    }}
                  />
                </div>
              </div>

              {/* 2. İş Profili, Senaryo, Açılış Sekmesi */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                    🎯 İş / Sektör Profili
                  </label>
                  <select
                    value={modalCfg.sector}
                    onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, sector: e.target.value })); }}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: '9px',
                      background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.3)', color: '#f8fafc', fontSize: '0.8rem',
                    }}
                  >
                    {SECTOR_PROFILES.filter((s) => s.id !== 'auto').map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                    🗣️ Mesaj Senaryosu
                  </label>
                  <select
                    value={modalCfg.scenario}
                    onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, scenario: e.target.value })); }}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: '9px',
                      background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.3)', color: '#f8fafc', fontSize: '0.8rem',
                    }}
                  >
                    {SCENARIO_OPTIONS.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: '4px' }}>
                    📄 Açılacak İlk Sekme
                  </label>
                  <select
                    value={modalCfg.openTab}
                    onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, openTab: e.target.value })); }}
                    style={{
                      width: '100%', padding: '8px 10px', borderRadius: '9px',
                      background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.3)', color: '#f8fafc', fontSize: '0.8rem',
                    }}
                  >
                    {OPEN_TAB_OPTIONS.map((t) => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 3. Araç Grupları */}
              <div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginBottom: '6px' }}>
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>🚛 Sadece Seçili Araçları Göster:</span>
                  {VEHICLE_PRESETS.map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, groups: [...pr.groups] })); }}
                      style={{
                        padding: '3px 8px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer',
                        background: 'rgba(255,255,255,0.08)', color: '#e2e8f0', border: 'none',
                      }}
                    >
                      {pr.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {VEHICLE_GROUPS.map((g) => {
                    const sel = (modalCfg.groups || []).includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => { setIsMessageManuallyEdited(false); toggleGroupIn(setModalCfg, g.id); }}
                        style={{
                          padding: '5px 10px', borderRadius: '8px', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                          background: sel ? 'rgba(34,197,94,0.22)' : 'rgba(2,6,23,0.65)',
                          color: sel ? '#4ade80' : '#94a3b8',
                          border: `1px solid ${sel ? '#22c55e' : 'rgba(148,163,184,0.22)'}`,
                        }}
                      >
                        {sel ? '✓ ' : ''}{g.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Euro Kredisi & VIP İskonto */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 700, color: '#93c5fd', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={modalCfg.eurLoan}
                    onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, eurLoan: e.target.checked })); }}
                  />
                  🇪🇺 Euro (€) Kredisi Aktif
                </label>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 700, color: '#fcd34d', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={modalCfg.enableDiscount}
                    onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, enableDiscount: e.target.checked })); }}
                  />
                  🏷️ Özel VIP İskonto
                </label>

                {modalCfg.enableDiscount && (
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="number"
                      value={modalCfg.discountValue}
                      onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, discountValue: Number(e.target.value) || 0 })); }}
                      style={{
                        width: '100px', padding: '5px 8px', borderRadius: '7px',
                        background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(251,191,36,0.45)',
                        color: '#fde68a', fontSize: '0.78rem', fontWeight: 700,
                      }}
                    />
                    <select
                      value={modalCfg.discountType}
                      onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, discountType: e.target.value })); }}
                      style={{
                        padding: '5px 8px', borderRadius: '7px',
                        background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(251,191,36,0.45)',
                        color: '#fde68a', fontSize: '0.78rem', fontWeight: 700,
                      }}
                    >
                      <option value="amount">TL</option>
                      <option value="percent">%</option>
                    </select>
                    <input
                      type="text"
                      value={modalCfg.discountTitle}
                      onChange={(e) => { setIsMessageManuallyEdited(false); setModalCfg((p) => ({ ...p, discountTitle: e.target.value })); }}
                      placeholder="İskonto başlığı"
                      style={{
                        width: '165px', padding: '5px 8px', borderRadius: '7px',
                        background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(251,191,36,0.35)',
                        color: '#f8fafc', fontSize: '0.78rem',
                      }}
                    />
                  </div>
                )}
              </div>

              {/* 5. Oluşan VIP Link Önizleme */}
              <div style={{
                padding: '9px 12px', borderRadius: '10px',
                background: 'rgba(2,6,23,0.8)', border: '1px solid rgba(56,189,248,0.28)',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap',
              }}>
                <div style={{ fontSize: '0.73rem', color: '#7dd3fc', wordBreak: 'break-all', flex: '1 1 300px' }}>
                  🔗 {modalGeneratedLink}
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <a
                    href={modalGeneratedLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '4px',
                      padding: '5px 9px', borderRadius: '7px', textDecoration: 'none',
                      background: 'rgba(56,189,248,0.18)', color: '#7dd3fc', fontSize: '0.73rem', fontWeight: 700,
                    }}
                  >
                    <FiEye size={12} /> Önizle
                  </a>
                  <button
                    type="button"
                    onClick={() => { navigator.clipboard.writeText(modalGeneratedLink); toast.success('📋 VIP link kopyalandı'); }}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '4px',
                      padding: '5px 9px', borderRadius: '7px', border: 'none', cursor: 'pointer',
                      background: 'rgba(255,255,255,0.1)', color: '#e2e8f0', fontSize: '0.73rem', fontWeight: 700,
                    }}
                  >
                    <FiCopy size={12} /> Kopyala
                  </button>
                </div>
              </div>

              {/* 6. Düzenlenebilir WhatsApp Mesajı */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <label style={{ fontSize: '0.74rem', color: '#86efac', fontWeight: 700 }}>
                    💬 Gönderilecek WhatsApp Mesajı (İstediğiniz gibi düzenleyebilirsiniz):
                  </label>
                  {isMessageManuallyEdited && (
                    <button
                      type="button"
                      onClick={() => setIsMessageManuallyEdited(false)}
                      style={{
                        padding: '2px 8px', borderRadius: '6px', background: 'rgba(255,255,255,0.08)',
                        border: 'none', color: '#cbd5e1', fontSize: '0.7rem', cursor: 'pointer',
                      }}
                    >
                      ↺ Otomatik Metne Dön
                    </button>
                  )}
                </div>
                <textarea
                  rows={9}
                  value={customMessage}
                  onChange={(e) => { setIsMessageManuallyEdited(true); setCustomMessage(e.target.value); }}
                  style={{
                    width: '100%', padding: '10px 12px', borderRadius: '10px', boxSizing: 'border-box',
                    background: 'rgba(2, 6, 23, 0.9)', border: '1px solid rgba(34, 197, 94, 0.35)',
                    color: '#f8fafc', fontSize: '0.82rem', lineHeight: 1.45, resize: 'vertical',
                  }}
                />
              </div>

              {/* Aksiyonlar */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setConfigCustomer(null)}
                  style={{
                    padding: '9px 14px', borderRadius: '9px', background: 'rgba(255,255,255,0.08)',
                    border: 'none', color: '#cbd5e1', fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  Kapat
                </button>
                <button
                  type="button"
                  onClick={() => { navigator.clipboard.writeText(customMessage); toast.success('📋 Mesaj ve VIP link kopyalandı'); }}
                  style={{
                    padding: '9px 14px', borderRadius: '9px', background: 'rgba(56,189,248,0.18)',
                    border: '1px solid rgba(56,189,248,0.4)', color: '#7dd3fc', fontWeight: 800, cursor: 'pointer',
                  }}
                >
                  📋 Mesajı Kopyala
                </button>
                <button
                  type="button"
                  disabled={busyId === configCustomer.id}
                  onClick={handleModalSendVip}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    padding: '9px 18px', borderRadius: '9px', background: '#22c55e',
                    border: 'none', color: '#052e16', fontWeight: 900, fontSize: '0.84rem', cursor: 'pointer',
                  }}
                >
                  <FiSend size={14} /> WhatsApp&apos;tan Gönder &amp; Atıldı İşaretle
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toplu Atıldı İşaretleme Modalı */}
      {showBulkModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(2, 6, 23, 0.78)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
        }}>
          <div style={{
            width: '100%', maxWidth: '540px', borderRadius: '14px', padding: '20px',
            background: '#0f172a', border: '1px solid rgba(56, 189, 248, 0.35)', color: '#f8fafc',
          }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 800 }}>
              ✅ Daha Önce VIP Link Attıklarınızı Toplu İşaretleyin
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: '0.8rem', color: '#94a3b8' }}>
              WhatsApp&apos;tan veya dışarıdan daha önce VIP link attığınız kişilerin <strong>telefon numaralarını veya firma adlarını</strong> alt alta yapıştırın; sistem CRM&apos;de eşleştirip hepsini tek seferde &quot;VIP Atıldı&quot; olarak işaretler.
            </p>
            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'Örnek:\n0532 123 45 67\n0544 987 65 43\nHSM Hafriyat\n...'}
              style={{
                width: '100%', padding: '10px', borderRadius: '10px',
                background: 'rgba(2, 6, 23, 0.85)', border: '1px solid rgba(148,163,184,0.3)',
                color: '#f8fafc', fontSize: '0.83rem', resize: 'vertical', boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                style={{
                  padding: '8px 14px', borderRadius: '9px', background: 'rgba(255,255,255,0.08)',
                  border: 'none', color: '#cbd5e1', fontWeight: 700, cursor: 'pointer',
                }}
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={bulkSubmitting}
                onClick={handleBulkMarkSubmit}
                style={{
                  padding: '8px 16px', borderRadius: '9px', background: '#22c55e',
                  border: 'none', color: '#052e16', fontWeight: 900, cursor: 'pointer',
                }}
              >
                {bulkSubmitting ? 'İşaretleniyor...' : 'Hepsini VIP Atıldı İşaretle'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
