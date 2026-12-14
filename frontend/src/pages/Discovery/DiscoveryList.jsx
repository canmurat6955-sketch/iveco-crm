import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import KaanLeads from './components/KaanLeads';
import { discoveryApi, scannerApi, crmApi, enrichmentApi } from '../../api/client';
import useGeolocation from '../../hooks/useGeolocation';
import { searchIntentParser } from '../../services/searchIntentParser';
import { duplicateDetection } from '../../services/duplicateDetection';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { getWhatsAppUrl, openWhatsApp } from '../../utils/whatsapp';
import { 
  FiZap, FiPlay, FiLoader, FiCheck, FiX, FiChevronLeft, 
  FiChevronRight, FiSearch, FiMapPin, FiPlus, FiNavigation, 
  FiSliders, FiArrowRight, FiInfo, FiTruck, FiTool, FiFileText,
  FiPhoneCall, FiMessageSquare, FiCheckCircle, FiRefreshCw, FiCalendar,
  FiDollarSign, FiAward, FiLayers, FiBriefcase, FiAlertCircle, FiTarget
} from 'react-icons/fi';

// Sadece Hedef 9 İl (Samsun, Ordu, Sivas, Giresun, Çorum, Amasya, Sinop, Tokat, Kastamonu)
export const ALLOWED_PROVINCES = [
  'Samsun', 'Ordu', 'Sivas', 'Giresun', 'Çorum', 'Amasya', 'Sinop', 'Tokat', 'Kastamonu'
];

// Bölgesel OSB ve Sanayi Siteleri (Sadece 9 Hedef İl)
const OSB_OPTIONS = [
  // Samsun
  { id: 'tekkekoy', name: 'Samsun Tekkeköy OSB', city: 'Samsun' },
  { id: 'samsun_gida_osb', name: 'Samsun Gıda İhtisas OSB', city: 'Samsun' },
  { id: 'samsun_merkez_osb', name: 'Samsun Merkez OSB', city: 'Samsun' },
  { id: 'bafra_osb', name: 'Bafra Karma OSB', city: 'Samsun' },
  { id: 'carsamba_osb', name: 'Çarşamba Karma OSB', city: 'Samsun' },
  { id: 'kavak_osb', name: 'Kavak OSB', city: 'Samsun' },
  { id: 'ilkadim_sanayi', name: 'İlkadım 19 Mayıs Sanayi', city: 'Samsun' },

  // Ordu
  { id: 'ordu_merkez_osb', name: 'Ordu Organize Sanayi Bölgesi', city: 'Ordu' },
  { id: 'fatsa_osb', name: 'Ordu Fatsa OSB & Sanayi', city: 'Ordu' },
  { id: 'unye_osb', name: 'Ünye Organize Sanayi Bölgesi', city: 'Ordu' },

  // Sivas
  { id: 'sivas_1_osb', name: 'Sivas 1. Organize Sanayi Bölgesi', city: 'Sivas' },
  { id: 'sivas_demirag_osb', name: 'Sivas Demirağ OSB', city: 'Sivas' },
  { id: 'sivas_sarkisla_osb', name: 'Sivas Şarkışla OSB', city: 'Sivas' },

  // Giresun
  { id: 'giresun_1_osb', name: 'Giresun 1. Organize Sanayi Bölgesi', city: 'Giresun' },
  { id: 'giresun_bulancak_osb', name: 'Giresun 2. OSB (Bulancak)', city: 'Giresun' },

  // Çorum
  { id: 'corum_osb', name: 'Çorum Organize Sanayi Bölgesi', city: 'Çorum' },
  { id: 'sungurlu_osb', name: 'Çorum Sungurlu OSB', city: 'Çorum' },
  { id: 'osmancik_osb', name: 'Çorum Osmancık OSB', city: 'Çorum' },

  // Amasya
  { id: 'amasya_merkez_osb', name: 'Amasya Merkez OSB', city: 'Amasya' },
  { id: 'merzifon_osb', name: 'Amasya Merzifon OSB', city: 'Amasya' },
  { id: 'suluova_et_osb', name: 'Suluova Kırmızı Et İhtisas OSB', city: 'Amasya' },

  // Sinop
  { id: 'sinop_merkez_osb', name: 'Sinop Organize Sanayi Bölgesi', city: 'Sinop' },
  { id: 'boyabat_osb', name: 'Sinop Boyabat OSB', city: 'Sinop' },

  // Tokat
  { id: 'tokat_merkez_osb', name: 'Tokat Merkez OSB', city: 'Tokat' },
  { id: 'erbaa_osb', name: 'Tokat Erbaa OSB', city: 'Tokat' },
  { id: 'turhal_osb', name: 'Tokat Turhal OSB', city: 'Tokat' },

  // Kastamonu
  { id: 'kastamonu_merkez_osb', name: 'Kastamonu Merkez OSB', city: 'Kastamonu' },
  { id: 'tosya_osb', name: 'Kastamonu Tosya OSB', city: 'Kastamonu' },
  { id: 'seydiler_osb', name: 'Kastamonu Seydiler OSB', city: 'Kastamonu' },
];

// Iveco Hedef Ticari Sektör Presetleri
const SECTOR_PRESETS = [
  { 
    id: 'soguk_zincir', 
    label: 'Soğuk Zincir & Frigo', 
    desc: 'Et, balık, tavuk, süt & dondurma',
    targetVehicle: 'Iveco Daily 35C16 / 50C18 frigorifik' 
  },
  { 
    id: 'lojistik_ambar', 
    label: 'Nakliyat & Kargo Ambarı', 
    desc: 'Şehir içi dağıtım & koli nakliyesi',
    targetVehicle: 'Iveco Daily 35S16 kapalı sac / Eurocargo' 
  },
  { 
    id: 'insaat_nalbur', 
    label: 'İnşaat, Hafriyat & Nalbur', 
    desc: 'Kereste, mermer, hırdavat & agrega',
    targetVehicle: 'Iveco Daily 35C16 sac kasa / 70C18 damper' 
  },
  { 
    id: 'oto_kurtarma', 
    label: 'Oto Kurtarma & Çekici', 
    desc: '7/24 yol yardım & ağır kurtarıcı',
    targetVehicle: 'Iveco Daily 70C18 kayar kasa platform' 
  },
  { 
    id: 'firin_unlu', 
    label: 'Fırın & Ekmek Dağıtımı', 
    desc: 'Toplu ekmek & unlu mamul imalatçıları',
    targetVehicle: 'Iveco Daily 35S14 Panelvan / 35C15 Kasa' 
  },
  { 
    id: 'toptan_gida', 
    label: 'Toptan Gıda & Meşrubat', 
    desc: 'Su, meşrubat & bakliyat dağıtıcıları',
    targetVehicle: 'Iveco Daily 35C16 / 70C18 Kasa' 
  },
];

export default function DiscoveryList() {
  const navigate = useNavigate();
  const { location, loading: gpsLoading, getLocation } = useGeolocation();
  const { user } = useAuth();
  const salesRepName = (user?.full_name && !user.full_name.includes('Sistem') && !user.full_name.includes('King'))
    ? user.full_name
    : 'Can Murat Onay';

  // Ana Navigasyon Tabları
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'kaan'); // kaan | osb_radar | tenders | bodybuilders | new_registrations | live_search | sources

  // ── Bölge Filtresi (Sadece Hedef 9 İl) ──────────────────────────────
  const [selectedProvinceFilter, setSelectedProvinceFilter] = useState('Tümü');
  const [scrapingLiveTenders, setScrapingLiveTenders] = useState(false);

  // ── Tab 1: Akılcı OSB Radar State'leri ──────────────────────────────
  const [selectedOsb, setSelectedOsb] = useState('Samsun Tekkeköy OSB');
  const [selectedSector, setSelectedSector] = useState('soguk_zincir');
  const [customOsbQuery, setCustomOsbQuery] = useState('');
  const [searchingOsb, setSearchingOsb] = useState(false);
  const [osbResults, setOsbResults] = useState([]);

  // ── Tab 2: Kamu & Belediye İhale Radarı State'leri ──────────────────
  const [tenders, setTenders] = useState([]);
  const [loadingTenders, setLoadingTenders] = useState(false);
  const [showTenderModal, setShowTenderModal] = useState(false);
  const [newTender, setNewTender] = useState({
    tender_number: '',
    title: '',
    organization: '',
    city: 'Samsun',
    district: '',
    category: 'Temizlik & Çöp',
    estimated_vehicles: 8,
    suggested_iveco_model: 'Iveco Daily 70C18 çöp kasası',
    contractor_name: '',
    contractor_phone: '',
    contractor_contact: '',
    contract_amount: '',
    notes: ''
  });

  // ── Tab 3: Üst Yapıcı Partnerleri & Yönlendirmeler State'leri ───────
  const [bodybuilders, setBodybuilders] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [loadingBb, setLoadingBb] = useState(false);
  const [showReferralModal, setShowReferralModal] = useState(false);
  const [showBbModal, setShowBbModal] = useState(false);
  const [newReferral, setNewReferral] = useState({
    bodybuilder_id: '',
    customer_name: '',
    customer_phone: '',
    city: 'Samsun',
    requested_chassis: 'Iveco Daily 35C16 Şasi',
    requested_body: 'Frigorifik kasa (-18°C)',
    notes: ''
  });
  const [newBb, setNewBb] = useState({
    company_name: '',
    contact_person: '',
    phone: '',
    city: 'Samsun',
    district: '',
    specialty: 'Frigofirik kasa & soğutucu',
    address: '',
    notes: ''
  });

  // ── Tab 4: Yeni Kurulan Şirketler (Ticaret Sicil / NACE) ────────────
  const [newCompanies, setNewCompanies] = useState([]);
  const [loadingNewCompanies, setLoadingNewCompanies] = useState(false);

  // ── Tab 5: Serbest Arama & Kaynaklar (Mevcut Yapı) ──────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResults, setScanResults] = useState([]);
  const [billingNotice, setBillingNotice] = useState(null);
  const [sources, setSources] = useState([]);
  const [companies, setCompanies] = useState({ items: [], total: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [running, setRunning] = useState(null);
  const [searchLimit, setSearchLimit] = useState(20);
  const pageSize = 15;

  // İlk yüklemede verileri çek
  useEffect(() => {
    loadTenders();
    loadBodybuildersAndReferrals();
    loadNewCompanies();
    discoveryApi.getSources().then(r => setSources(r.data || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (activeTab === 'sources') {
      loadCompanies();
    }
  }, [page, statusFilter, activeTab]);

  // OSB Radarı ilk aramayı sekme ilk açıldığında yapar
  useEffect(() => {
    if (activeTab === 'osb_radar' && osbResults.length === 0 && !searchingOsb) handleOsbSearch();
  }, [activeTab]);

  // ── OSB Radar Arama Fonksiyonu ─────────────────────────────────────
  const handleOsbSearch = async () => {
    setSearchingOsb(true);
    try {
      const selectedOsbObj = OSB_OPTIONS.find(o => o.name === selectedOsb);
      const res = await discoveryApi.searchOsbRadar({
        osb_name: selectedOsb,
        sector_preset: selectedSector,
        custom_query: customOsbQuery || undefined,
        city: selectedOsbObj?.city || 'Samsun',
        limit: 20
      });
      setOsbResults(res.data || []);
      toast.success(`${res.data?.length || 0} potansiyel firma radarda tespit edildi.`);
    } catch (err) {
      toast.error('OSB Radar taramasında hata oluştu.');
    } finally {
      setSearchingOsb(false);
    }
  };

  // OSB'den Tek Tıkla CRM'e Ekle
  const addOsbToCrm = async (biz) => {
    try {
      const res = await scannerApi.addToCrm({
        company_name: biz.company_name,
        phone: biz.phone,
        address: biz.address,
        district: biz.district,
        city: biz.city,
        sector: biz.sector,
        google_place_id: biz.google_place_id,
        google_maps_url: biz.google_maps_url,
        rating: biz.rating,
        sales_notes: `OSB Radarı: ${selectedOsb}. Tavsiye Edilen Araç: ${biz.recommended_iveco} (${biz.target_body_type || 'Üst Yapı'}). Uyumluluk Skoru: ${biz.iveco_match_score}`
      });

      if (res.data.status === 'exists') {
        toast.error(res.data.message);
      } else {
        toast.success(res.data.message || 'Firma CRM\'e başarıyla eklendi');
        setOsbResults(prev => prev.map(item => {
          if (item.company_name === biz.company_name) {
            return {
              ...item,
              is_existing_customer: true,
              existing_customer_id: res.data.customer_id,
              existing_customer_name: biz.company_name
            };
          }
          return item;
        }));
      }
    } catch {
      toast.error('CRM\'e eklenirken bir hata oluştu.');
    }
  };

  // ── İhale Radarı Fonksiyonları ─────────────────────────────────────
  const loadTenders = async (prov = selectedProvinceFilter) => {
    setLoadingTenders(true);
    try {
      const params = prov && prov !== 'Tümü' ? { city: prov } : {};
      const res = await discoveryApi.getTenders(params);
      setTenders(res.data || []);
    } catch {
      // Hata sessizce yutulabilir
    } finally {
      setLoadingTenders(false);
    }
  };

  const handleScrapeLiveTenders = async () => {
    setScrapingLiveTenders(true);
    try {
      const targetCity = selectedProvinceFilter !== 'Tümü' ? selectedProvinceFilter : null;
      toast.loading("İlan.gov.tr'den canlı kamu ihaleleri taranıyor...", { id: 'tender-scrape' });
      const res = await discoveryApi.scrapeLiveTenders(targetCity);
      setTenders(res.data || []);
      toast.success(`${res.data?.length || 0} aktif kamu ihalesi güncellendi`, { id: 'tender-scrape' });
    } catch {
      toast.error('Canlı ihale taramasında hata oluştu.', { id: 'tender-scrape' });
    } finally {
      setScrapingLiveTenders(false);
    }
  };

  const handleCreateTender = async (e) => {
    e.preventDefault();
    try {
      await discoveryApi.createTender(newTender);
      toast.success('Yeni ihale başarıyla kaydedildi');
      setShowTenderModal(false);
      loadTenders();
    } catch {
      toast.error('İhale kaydedilirken hata oluştu.');
    }
  };

  const convertTenderToLead = async (tenderId) => {
    try {
      const res = await discoveryApi.convertTenderToLead(tenderId);
      toast.success(res.data.message || 'İhale yüklenicisi CRM\'e aktarıldı');
      loadTenders();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'CRM\'e aktarılırken hata oluştu.');
    }
  };

  // ── Üst Yapıcı Fonksiyonları ───────────────────────────────────────
  const loadBodybuildersAndReferrals = async (prov = selectedProvinceFilter) => {
    setLoadingBb(true);
    try {
      const params = prov && prov !== 'Tümü' ? { city: prov } : {};
      const [bbRes, refRes] = await Promise.all([
        discoveryApi.getBodybuilders(params),
        discoveryApi.getReferrals(params)
      ]);
      setBodybuilders(bbRes.data || []);
      setReferrals(refRes.data || []);
      if (bbRes.data?.length > 0 && !newReferral.bodybuilder_id) {
        setNewReferral(prev => ({ ...prev, bodybuilder_id: bbRes.data[0].id }));
      }
    } catch {
      // Hata yutulabilir
    } finally {
      setLoadingBb(false);
    }
  };

  const handleCreateReferral = async (e) => {
    e.preventDefault();
    try {
      await discoveryApi.createReferral(newReferral);
      toast.success('Müşteri şasi talebi başarıyla kaydedildi');
      setShowReferralModal(false);
      loadBodybuildersAndReferrals();
    } catch {
      toast.error('Talep kaydedilemedi.');
    }
  };

  const handleCreateBodybuilder = async (e) => {
    e.preventDefault();
    try {
      await discoveryApi.createBodybuilder(newBb);
      toast.success('Yeni üst yapıcı partneri eklendi');
      setShowBbModal(false);
      loadBodybuildersAndReferrals();
    } catch {
      toast.error('Üst yapıcı kaydedilemedi.');
    }
  };

  const convertReferralToLead = async (referralId) => {
    try {
      const res = await discoveryApi.convertReferralToLead(referralId);
      toast.success(res.data.message || 'Talep CRM\'e aktarıldı');
      loadBodybuildersAndReferrals();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'CRM\'e aktarma hatası');
    }
  };

  // ── Yeni Kurulan Şirketler ─────────────────────────────────────────
  const loadNewCompanies = async (prov = selectedProvinceFilter) => {
    setLoadingNewCompanies(true);
    try {
      const params = prov && prov !== 'Tümü' ? { city: prov } : {};
      const res = await discoveryApi.getNewRegistrations(params);
      setNewCompanies(res.data || []);
    } catch {
    } finally {
      setLoadingNewCompanies(false);
    }
  };

  // ── Bölge Filtresi Değiştiğinde ────────────────────────────────────
  const handleProvinceFilterChange = (prov) => {
    setSelectedProvinceFilter(prov);
    loadTenders(prov);
    loadBodybuildersAndReferrals(prov);
    loadNewCompanies(prov);

    if (prov !== 'Tümü') {
      const osbsInProv = OSB_OPTIONS.filter(o => o.city === prov);
      if (osbsInProv.length > 0) {
        setSelectedOsb(osbsInProv[0].name);
      }
    }
  };

  const convertNewCompanyToLead = async (id) => {
    try {
      const res = await discoveryApi.convertNewCompanyToLead(id);
      toast.success(res.data.message || 'Firma CRM\'e aktarıldı');
      loadNewCompanies();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'CRM\'e aktarma hatası');
    }
  };

  // ── Klasik Tarama & Serbest Arama Fonksiyonları ────────────────────
  const loadCompanies = () => {
    discoveryApi.getCompanies({ page, page_size: pageSize, status: statusFilter || undefined })
      .then(r => setCompanies(r.data)).catch(() => {});
  };

  const handleLiveSearch = async (e, directQuery = null) => {
    if (e) e.preventDefault();
    const queryToUse = (typeof directQuery === 'string' ? directQuery : searchQuery).trim();
    if (!queryToUse || queryToUse.length < 3) {
      toast.error("Arama terimi en az 3 karakter olmalıdır.");
      return;
    }
    setScanning(true);
    setBillingNotice(null);
    try {
      const res = await scannerApi.search({ query: queryToUse, max_results: searchLimit });
      const results = res.data.results || [];
      setScanResults(results);
      if (res.data.billing_notice) {
        setBillingNotice(res.data.billing_notice);
      }
      toast.success(`${results.length} gerçek firma bulundu.`);
    } catch {
      toast.error('Arama sırasında hata oluştu.');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="animate-in">
      {/* Sayfa Başlığı - Mobil Uyumlu */}
      <div className="flex justify-between items-center mb-4">
        <div>
          <h2 className="text-lg sm:text-2xl font-extrabold break-words" style={{ color: 'var(--text-heading)' }}>
            Müşteri istihbaratı & lead radarı
          </h2>
          <p className="text-xs sm:text-sm text-muted">
            Samsun ve Karadeniz bölgesinde ticari araç alım potansiyeli olan sıcak firmaları yakalayın.
          </p>
        </div>
      </div>

      {/* Ana Tab Menüsü - Mobil Uyumlu Yatay Kaydırılabilir */}
      <div 
        className="flex gap-2 mb-4" 
        style={{ 
          borderBottom: '1px solid var(--border-color)', 
          paddingBottom: '0.5rem',
          overflowX: 'auto',
          scrollbarWidth: 'none',
          WebkitOverflowScrolling: 'touch'
        }}
      >
        <button 
          className={`btn btn-sm ${activeTab === 'kaan' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('kaan')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <FiAward size={15} /> Günün adayları
        </button>
        <button 
          className={`btn btn-sm ${activeTab === 'osb_radar' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('osb_radar')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <FiTarget size={15} />  OSB & sektörel radar
        </button>
        <button 
          className={`btn btn-sm ${activeTab === 'tenders' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('tenders')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <FiFileText size={15} /> Kamu & belediye ihale
          {tenders.length > 0 && <span className="badge badge-amber" style={{ marginLeft: 4 }}>{tenders.length}</span>}
        </button>
        <button 
          className={`btn btn-sm ${activeTab === 'bodybuilders' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('bodybuilders')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <FiTool size={15} /> Üst yapıcı partnerleri
          {referrals.length > 0 && <span className="badge badge-green" style={{ marginLeft: 4 }}>{referrals.length}</span>}
        </button>
        <button 
          className={`btn btn-sm ${activeTab === 'new_registrations' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('new_registrations')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <FiBriefcase size={15} />  Yeni kurulan şirketler
        </button>
        <button 
          className={`btn btn-sm ${activeTab === 'live_search' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('live_search')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', flexShrink: 0 }}
        >
          <FiSearch size={15} />  Serbest canlı arama
        </button>
        <button 
          className="btn btn-sm btn-secondary"
          onClick={() => navigate('/intent-radar')}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', flexShrink: 0, borderColor: 'rgba(245, 158, 11, 0.5)', color: '#f59e0b' }}
        >
          <FiZap size={15} />  Google arama & niyet radarı
        </button>
      </div>

      {/* ── 9 HEDEF İL HIZLI FİLTRE BARI ───────────────────────────────── */}
      <div 
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          overflowX: 'auto',
          scrollbarWidth: 'none',
          WebkitOverflowScrolling: 'touch',
          padding: '0.6rem 0.85rem',
          background: 'rgba(30, 41, 59, 0.5)',
          borderRadius: 'var(--radius-lg)',
          border: '1px solid var(--border-color)',
          marginBottom: '1rem'
        }}
      >
        <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent-blue-light)', display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', flexShrink: 0 }}>
          <FiMapPin size={14} /> İl:
        </span>
        {['Tümü', ...ALLOWED_PROVINCES].map(prov => (
          <button
            key={prov}
            type="button"
            className={`btn btn-sm ${selectedProvinceFilter === prov ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => handleProvinceFilterChange(prov)}
            style={{
              borderRadius: 12,
              padding: '0.2rem 0.75rem',
              fontSize: '12px',
              fontWeight: selectedProvinceFilter === prov ? 700 : 500,
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            {prov === 'Tümü' ? 'Tümü (9 il)' : prov}
          </button>
        ))}
      </div>

      {activeTab === 'kaan' && <KaanLeads city={selectedProvinceFilter} />}

      {/* ── TAB 1: AKILCI OSB & SEKTÖREL RADAR ───────────────────────────── */}
      {activeTab === 'osb_radar' && (
        <div className="flex flex-col gap-6">
          {/* Radar Filtre Paneli */}
          <div className="card glass-card">
            <div className="card-header">
              <h3 className="card-title"><FiTarget style={{ marginRight: 8, color: 'var(--accent-blue-light)' }} /> Bölgesel sanayi & sektör avcısı</h3>
              <span className="text-xs text-muted">Hedefli OSB taraması yaparak doğrudan şasi/kamyonet ihtiyacı olan firmaları bulun (9 il kapsamı)</span>
            </div>

            {/* OSB Hızlı Seçim Hapları */}
            <div className="mb-4">
              <label className="text-xs font-semibold text-muted mb-2 block">
                1. Hedef bölge / organize sanayi bölgesi seçin {selectedProvinceFilter !== 'Tümü' ? `(${selectedProvinceFilter})` : ''}:
              </label>
              <div className="flex gap-2 flex-wrap">
                {(selectedProvinceFilter === 'Tümü' ? OSB_OPTIONS : OSB_OPTIONS.filter(o => o.city === selectedProvinceFilter)).map(osb => (
                  <button 
                    key={osb.id} 
                    type="button" 
                    className={`btn btn-sm ${selectedOsb === osb.name ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setSelectedOsb(osb.name)}
                    style={{ borderRadius: 20 }}
                  >
                    {osb.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Sektör Presetleri */}
            <div className="mb-6">
              <label className="text-xs font-semibold text-muted mb-2 block">2. IVECO hedef ticari sektör preset'i seçin:</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                {SECTOR_PRESETS.map(preset => {
                  const isSelected = selectedSector === preset.id;
                  return (
                    <div 
                      key={preset.id} 
                      onClick={() => setSelectedSector(preset.id)}
                      style={{ 
                        padding: '0.85rem 1rem', 
                        borderRadius: 'var(--radius-md)', 
                        background: isSelected ? 'var(--accent-blue-glow)' : 'var(--bg-input)',
                        border: `1.5px solid ${isSelected ? 'var(--accent-blue-light)' : 'var(--border-color)'}`,
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                    >
                      <div className="font-semibold text-sm mb-1" style={{ color: isSelected ? 'var(--accent-blue-light)' : 'var(--text-heading)' }}>
                        {preset.label}
                      </div>
                      <div className="text-xs text-muted mb-2">{preset.desc}</div>
                      <div className="text-xs" style={{ color: 'var(--accent-amber)' }}>
                        {preset.targetVehicle}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Özel Arama Terimi & Buton */}
            <div className="flex gap-3 items-center pt-3" style={{ borderTop: '1px solid var(--border-color)', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="İsteğe bağlı ek arama terimi (Örn: balık toptan, kereste, hazır beton)..."
                  value={customOsbQuery}
                  onChange={e => setCustomOsbQuery(e.target.value)}
                  style={{ background: 'var(--bg-input)' }}
                />
              </div>
              <button 
                className="btn btn-primary" 
                onClick={handleOsbSearch} 
                disabled={searchingOsb}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0.6rem 1.75rem', fontWeight: 600 }}
              >
                {searchingOsb ? <><FiLoader size={18} className="spin" /> Radar taranıyor...</> : <><FiTarget size={18} /> Radarı başlat</>}
              </button>
            </div>
          </div>

          {/* Radar Sonuçları */}
          <div className="card glass-card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Tespit edilen potansiyel müşteri listesi</h3>
                <span className="text-xs text-muted">{selectedOsb} · {SECTOR_PRESETS.find(p => p.id === selectedSector)?.label}</span>
              </div>
              <span className="badge badge-blue">{osbResults.length} Firma</span>
            </div>

            {searchingOsb ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                <FiLoader size={36} className="spin" style={{ margin: '0 auto 1rem', color: 'var(--accent-blue-light)' }} />
                <span>Bölgesel sanayi sicili ve Google işletme haritası taranıyor...</span>
              </div>
            ) : osbResults.length > 0 ? (
              <div className="flex flex-col gap-3">
                {osbResults.map((biz, idx) => (
                  <div 
                    key={idx} 
                    className="list-item" 
                    style={{ 
                      padding: '1.25rem', 
                      background: 'var(--bg-input)', 
                      borderLeft: `4px solid ${biz.is_existing_customer ? 'var(--accent-green)' : 'var(--accent-amber)'}`,
                      borderRadius: 'var(--radius-md)'
                    }}
                  >
                    <div className="flex justify-between items-start w-full flex-wrap gap-4">
                      <div className="flex-1" style={{ minWidth: 'min(280px, 100%)' }}>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-base" style={{ color: 'var(--text-heading)' }}>{biz.company_name}</span>
                          {biz.rating && <span className="badge badge-amber">{biz.rating}</span>}
                          <span className="badge badge-green">%{biz.iveco_match_score} Iveco Uyumu</span>
                        </div>

                        <div className="text-xs text-muted mt-2">
                          {biz.address || `${biz.city} / ${biz.district || 'Merkez'}`}
                        </div>

                        <div className="text-xs text-secondary mt-1">
                          {biz.phone && <span>{biz.phone}</span>}
                          {biz.google_maps_url && (
                            <a href={biz.google_maps_url} target="_blank" rel="noopener noreferrer" className="ml-3 text-xs" style={{ color: 'var(--accent-blue-light)' }}>
                              Haritada aç 
                            </a>
                          )}
                        </div>

                        <div className="mt-3 text-xs p-2 rounded" style={{ background: 'rgba(245, 158, 11, 0.1)', color: 'var(--accent-amber)', display: 'inline-block' }}>
                          <strong>Hedef araç & kasa:</strong> {biz.recommended_iveco} {biz.target_body_type ? `· [${biz.target_body_type}]` : ''}
                        </div>

                        {biz.is_existing_customer && (
                          <div className="mt-2 text-xs" style={{ color: 'var(--accent-green)' }}>
                            <strong>Zaten CRM\'de Kayıtlı:</strong> {biz.existing_customer_name}
                          </div>
                        )}
                      </div>

                      {/* Aksiyon */}
                      <div className="flex gap-2 items-center flex-wrap">
                        {biz.phone && (
                          <button 
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openWhatsApp(biz.phone, `Merhaba,\n\nIVECO ERC Samsun'dan Satış Sorumlusu ${salesRepName}. İşinize uygun olabilecek IVECO ${biz.recommended_iveco || 'Daily'} için bu ay geçerli kampanyamızı paylaşmak istedim. İlgilenirseniz detayları konuşalım.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`, {
                              customer: {
                                id: biz.existing_customer_id,
                                company_name: biz.company_name,
                                phone: biz.phone,
                                city: biz.city,
                                district: biz.district,
                                sector: biz.sector,
                                sales_notes: `OSB Radar Taraması (${selectedOsb}). Önerilen: ${biz.recommended_iveco} ${biz.target_body_type || ''}`
                              },
                              vehicleTitle: biz.recommended_iveco || '',
                              defaultStatus: 'offer_given'
                            })}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#25D366' }}
                          >
                            <FiMessageSquare size={14} /> WhatsApp
                          </button>
                        )}
                        {biz.is_existing_customer ? (
                          <button 
                            className="btn btn-secondary btn-sm" 
                            onClick={() => navigate(`/customers/${biz.existing_customer_id}`)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                          >
                            Müşteri detayı <FiArrowRight size={14} />
                          </button>
                        ) : (
                          <button 
                            className="btn btn-primary btn-sm" 
                            onClick={() => addOsbToCrm(biz)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                          >
                            <FiPlus size={14} /> CRM'e Aday Ekle
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <FiInfo size={24} style={{ marginBottom: 8 }} />
                <p>Bu arama kriterine uygun işletme bulunamadı. Lütfen OSB veya sektör filtresini değiştirin.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {['tenders', 'bodybuilders', 'new_registrations'].includes(activeTab) && (
        <div style={{
          padding: '10px 14px', marginBottom: 14, borderRadius: 8,
          background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(245, 158, 11, 0.35)',
          color: '#fbbf24', fontSize: 13, lineHeight: 1.5
        }}>
          <strong>Doğrulanmamış örnek veri:</strong> Bu sekmedeki kayıtların bir kısmı demo amaçlı oluşturuldu
          (yetkili adı/telefon gerçek olmayabilir). Aramadan önce firmayı Google'da doğrulayın; kendi eklediğiniz kayıtlar etkilenmez.
        </div>
      )}

      {/* ── TAB 2: KAMU & BELEDİYE İHALE RADARI ───────────────────────────── */}
      {activeTab === 'tenders' && (
        <div className="flex flex-col gap-6">
          <div className="flex justify-between items-center flex-wrap gap-3">
            <div>
              <h3 className="text-lg font-semibold" style={{ color: 'var(--text-heading)' }}>Belediye & kamu araç ihaleleri izleme radarı</h3>
              <p className="text-xs text-muted">Bölgedeki çöp toplama, fen işleri ve lojistik ihalelerini kazanan yüklenicilere toplu filo şasisi sunun.</p>
            </div>
            <div className="flex items-center gap-2">
              <button 
                className="btn btn-secondary btn-sm" 
                onClick={handleScrapeLiveTenders} 
                disabled={scrapingLiveTenders}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                {scrapingLiveTenders ? <FiLoader className="spin" size={16} /> : <FiRefreshCw size={16} />}
                {scrapingLiveTenders ? 'İlanlar taranıyor...' : 'İlan.gov.tr canlı ihale tara'}
              </button>
              <button className="btn btn-primary btn-sm" onClick={() => setShowTenderModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <FiPlus size={16} /> Yeni ihale kaydet
              </button>
            </div>
          </div>

          <div className="card glass-card">
            {loadingTenders ? (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                <FiLoader size={36} className="spin" style={{ margin: '0 auto 1rem', color: 'var(--accent-blue-light)' }} />
                <span>İhale bülteni yükleniyor...</span>
              </div>
            ) : tenders.length > 0 ? (
              <div className="flex flex-col gap-4">
                {tenders.map(t => (
                  <div key={t.id} className="list-item" style={{ padding: '1.25rem', background: 'var(--bg-input)', borderLeft: '4px solid var(--accent-purple)' }}>
                    <div className="flex justify-between items-start w-full flex-wrap gap-4">
                      <div className="flex-1" style={{ minWidth: 'min(280px, 100%)' }}>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-base" style={{ color: 'var(--text-heading)' }}>{t.title}</span>
                          {t.tender_number && <span className="badge badge-blue">İKN: {t.tender_number}</span>}
                          <span className={`badge ${t.status === 'awarded' ? 'badge-green' : 'badge-amber'}`}>
                            {t.status === 'awarded' ? 'Sözleşme imzalandı / sonuçlandı' : 'Teklif aşamasında'}
                          </span>
                        </div>

                        <div className="text-xs text-muted mt-2">
                          <strong>Kurum:</strong> {t.organization} · {t.city} {t.district ? `/${t.district}` : ''} · {t.category}
                        </div>

                        <div className="mt-2 text-xs flex gap-4 flex-wrap" style={{ color: 'var(--accent-amber)' }}>
                          <span><strong>Araç ihtiyacı:</strong> {t.estimated_vehicles} Adet</span>
                          <span><strong>Önerilen şasi:</strong> {t.suggested_iveco_model || 'Iveco Şasi'}</span>
                          {t.contract_amount && <span><strong>İhale bedeli:</strong> {t.contract_amount}</span>}
                        </div>

                        {/* Kazanan Yüklenici Bilgileri */}
                        {t.contractor_name ? (
                          <div className="mt-3 p-3 rounded text-xs" style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                            <div className="font-semibold text-sm" style={{ color: 'var(--accent-green)' }}>
                              Kazanan yüklenici: {t.contractor_name}
                            </div>
                            <div className="text-secondary mt-1">
                              {t.contractor_phone && <span>Tel: {t.contractor_phone}</span>}
                              {t.contractor_contact && <span> · Yetkili: {t.contractor_contact}</span>}
                            </div>
                            {t.notes && <div className="text-muted mt-1 italic">Not: {t.notes}</div>}
                          </div>
                        ) : (
                          <div className="mt-2 text-xs text-muted">Henüz kazanan yüklenici firma bilgisi girilmemiş.</div>
                        )}
                      </div>

                      {/* Aksiyon */}
                      <div className="flex flex-col gap-2 items-end">
                        {t.contractor_phone && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openWhatsApp(t.contractor_phone, `${t.contractor_name ? `Sayın ${t.contractor_name}, merhaba.` : 'Merhaba,'}\n\nIVECO ERC Samsun'dan Satış Sorumlusu ${salesRepName}. ${t.organization} tarafından sonuçlanan "${t.title}" ihalesini aldığınızı gördüm, hayırlı olsun. Şartnameye uygun IVECO ${t.suggested_iveco_model || 'şasi'} için filo teklifi hazırlayabilirim; uygun olduğunuzda konuşalım.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`, {
                              customer: {
                                id: t.matched_customer_id,
                                company_name: t.contractor_name,
                                contact_name: t.contractor_contact,
                                phone: t.contractor_phone,
                                city: t.city,
                                district: t.district,
                                sector: t.category || 'Kamu taşımacılığı',
                                sales_notes: `İhale Referansı: ${t.title}. Araç İhtiyacı: ${t.estimated_vehicles} adet ${t.suggested_iveco_model || 'Iveco Şasi'}.`
                              },
                              vehicleTitle: t.suggested_iveco_model || 'Iveco Şasi',
                              defaultStatus: 'offer_given',
                              onSuccess: () => {
                                loadTenders();
                              }
                            })}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#25D366' }}
                          >
                            <FiMessageSquare size={14} /> WhatsApp
                          </button>
                        )}
                        {t.matched_customer_id ? (
                          <button 
                            className="btn btn-secondary btn-sm" 
                            onClick={() => navigate(`/customers/${t.matched_customer_id}`)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                          >
                            CRM'de Açık Teklif <FiArrowRight size={14} />
                          </button>
                        ) : t.contractor_name ? (
                          <button 
                            className="btn btn-primary btn-sm" 
                            onClick={() => convertTenderToLead(t.id)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                          >
                            Kazananı CRM'e aktar
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <FiInfo size={24} style={{ marginBottom: 8 }} />
                <p>Seçili il için kayıtlı ihale bulunmuyor. İlan.gov.tr'den canlı kamu ihalelerini taramak için yukarıdaki " İlan.gov.tr canlı ihale tara" butonuna tıklayabilirsiniz.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 3: ÜST YAPICI PARTNERLERİ & YÖNLENDİRMELER ────────────────── */}
      {activeTab === 'bodybuilders' && (
        <div className="flex flex-col gap-8">
          {/* Bölüm A: Gelen Sıcak Şasi Talepleri */}
          <div>
            <div className="flex justify-between items-center mb-3">
              <div>
                <h3 className="text-lg font-semibold" style={{ color: 'var(--text-heading)' }}>Üst yapıcılardan gelen sıcak şasi talepleri</h3>
                <p className="text-xs text-muted">Kasacı ve frigo ustalarının yönlendirdiği sıcak şasi müşterileri</p>
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => setShowReferralModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <FiPlus size={16} /> Yeni müşteri talebi gir
              </button>
            </div>

            <div className="card glass-card">
              {referrals.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {referrals.map(r => (
                    <div key={r.id} className="list-item" style={{ padding: '1.25rem', background: 'var(--bg-input)', borderLeft: '4px solid var(--accent-green)' }}>
                      <div className="flex justify-between items-start w-full flex-wrap gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-base" style={{ color: 'var(--text-heading)' }}>{r.customer_name}</span>
                            <span className="badge badge-green">Yönlendiren: {r.bodybuilder_name}</span>
                            <span className="badge badge-purple">{r.status === 'new' ? 'Yeni sıcak talep' : r.status === 'contacted' ? 'Görüşüldü' : r.status}</span>
                          </div>

                          <div className="text-xs text-muted mt-2">
                            <strong>Telefon:</strong> {r.customer_phone || '—'} · {r.city || 'Samsun'}
                          </div>

                          <div className="mt-2 text-xs" style={{ color: 'var(--accent-amber)' }}>
                            <strong>Talep edilen:</strong> {r.requested_chassis || 'Iveco Şasi'} · <strong>Üst yapı:</strong> {r.requested_body || 'Kasa'}
                          </div>

                          {r.notes && <div className="text-xs text-muted mt-1 italic">Not: {r.notes}</div>}
                        </div>

                        {/* Butonlar */}
                        <div className="flex gap-2 items-center">
                          {r.customer_phone && (
                            <button 
                              type="button"
                              onClick={() => openWhatsApp(r.customer_phone, `${r.customer_name ? `Merhaba ${r.customer_name},` : 'Merhaba,'}\n\nIVECO ERC Samsun'dan Satış Sorumlusu ${salesRepName}. ${r.bodybuilder_name} sizi yönlendirdi. Aradığınız IVECO ${r.requested_chassis || 'şasi'} için güncel fiyat ve kampanyayı paylaşmak isterim; uygun olduğunuzda konuşabilir miyiz?\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`, {
                                customer: {
                                  id: r.crm_customer_id,
                                  company_name: r.customer_name,
                                  phone: r.customer_phone,
                                  city: r.city || '',
                                  notes: `Üst Yapıcı Referansı: ${r.bodybuilder_name}. Aranan Şasi: ${r.requested_chassis || '-'}`
                                },
                                vehicleTitle: r.requested_chassis || '',
                                defaultStatus: 'offer_given'
                              })}
                              className="btn btn-secondary btn-sm"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#25D366' }}
                            >
                              <FiMessageSquare size={14} /> WhatsApp
                            </button>
                          )}

                          {r.crm_customer_id ? (
                            <button 
                              className="btn btn-secondary btn-sm" 
                              onClick={() => navigate(`/customers/${r.crm_customer_id}`)}
                            >
                              CRM Kaydı 
                            </button>
                          ) : (
                            <button 
                              className="btn btn-primary btn-sm" 
                              onClick={() => convertReferralToLead(r.id)}
                            >
                              CRM\'e Aktar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <FiInfo size={24} style={{ marginBottom: 8 }} />
                  <p>Seçili il için henüz üst yapıcı yönlendirmesi bulunmuyor. Yeni müşteri talebi geldiğinde yukarıdaki "Yeni müşteri talebi gir" butonunu kullanabilirsiniz.</p>
                </div>
              )}
            </div>
          </div>

          {/* Bölüm B: Anlaşmalı Üst Yapıcı Ağı */}
          <div>
            <div className="flex justify-between items-center mb-3">
              <div>
                <h3 className="text-lg font-semibold" style={{ color: 'var(--text-heading)' }}>Anlaşmalı Üst Yapıcı (Kasacı / Karoser) Ağı</h3>
                <p className="text-xs text-muted">Bölgedeki frigo, damper, kurtarıcı ve vinç montajcıları</p>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowBbModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <FiPlus size={16} /> Yeni kasacı ekle
              </button>
            </div>

            {bodybuilders.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '1rem' }}>
                {bodybuilders.map(bb => (
                  <div key={bb.id} className="card glass-card">
                    <div className="flex justify-between items-start mb-2">
                      <div className="font-bold text-base" style={{ color: 'var(--text-heading)' }}>{bb.company_name}</div>
                      <span className="badge badge-blue">{bb.specialty}</span>
                    </div>
                    <div className="text-xs text-muted mb-2"><strong>Usta / yetkili:</strong> {bb.contact_person || '—'}</div>
                    <div className="text-xs text-secondary mb-2"><strong>Telefon:</strong> {bb.phone || '—'}</div>
                    <div className="text-xs text-muted mb-3">{bb.address || `${bb.city} / ${bb.district || ''}`}</div>
                    {bb.notes && <div className="text-xs text-muted italic mb-3">"{bb.notes}"</div>}
                    <div className="flex justify-between items-center pt-2" style={{ borderTop: '1px solid var(--border-color)' }}>
                      <span className="text-xs font-semibold" style={{ color: 'var(--accent-green)' }}>
                        {bb.referrals_count || 0} Yönlendirme
                      </span>
                      <button 
                        className="btn btn-secondary btn-sm" 
                        onClick={() => {
                          setNewReferral(prev => ({ ...prev, bodybuilder_id: bb.id }));
                          setShowReferralModal(true);
                        }}
                      >
                        + Talep gir
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="card glass-card empty-state">
                <FiTool size={24} style={{ marginBottom: 8 }} />
                <p>Seçili il için kayıtlı üst yapıcı / kasacı partneri bulunmuyor. Yeni bir usta veya karoser atölyesi kaydetmek için yukarıdaki "Yeni kasacı ekle" butonuna tıklayabilirsiniz.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 4: YENİ KURULAN ŞİRKETLER (NACE RADARI) ──────────────────── */}
      {activeTab === 'new_registrations' && (
        <div className="flex flex-col gap-6">
          <div>
            <h3 className="text-lg font-semibold" style={{ color: 'var(--text-heading)' }}>Ticaret Sicil yeni kurulan şirketler radarı</h3>
            <p className="text-xs text-muted">Son 30 günde tescil edilen toptancı, hafriyatçı ve lojistik şirketleri (İlk 1-3 ayda araç filosu kurmak zorundalar).</p>
          </div>

          <div className="card glass-card">
            {newCompanies.length > 0 ? (
              <div className="flex flex-col gap-3">
                {newCompanies.map(c => (
                  <div key={c.id} className="list-item" style={{ padding: '1.25rem', background: 'var(--bg-input)', borderLeft: '4px solid var(--accent-blue-light)' }}>
                    <div className="flex justify-between items-start w-full flex-wrap gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-base" style={{ color: 'var(--text-heading)' }}>{c.company_name}</span>
                          {c.nace_code && <span className="badge badge-amber">NACE: {c.nace_code}</span>}
                          {c.capital && <span className="badge badge-green">{c.capital}</span>}
                        </div>

                        <div className="text-xs text-muted mt-2">
                          <strong>Faaliyet alanı:</strong> {c.nace_description || '—'}
                        </div>

                        <div className="text-xs text-secondary mt-1">
                          {c.address || `${c.city} / ${c.district || ''}`} {c.phone && ` · ${c.phone}`}
                        </div>

                        {c.registration_date && (
                          <div className="text-xs text-muted mt-1">
                            Tescil tarihi: {new Date(c.registration_date).toLocaleDateString('tr-TR')}
                          </div>
                        )}
                      </div>

                      <div className="flex gap-2 items-center flex-wrap">
                        {c.phone && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openWhatsApp(c.phone, `Sayın ${c.company_name} yetkilisi, ben IVECO ERC Otomotiv Satış Sorumlusu ${salesRepName}. Yeni şirket kuruluşunuz hayırlı olsun. Şirketinizin lojistik ve saha operasyonları için hazırladığımız avantajlı IVECO Daily şasi ve panelvan filo kampanyamızı sizinle paylaşmak istedim. Düşünürseniz bayi fırsatlarımız hakkında detaylı bilgi vermekten memnuniyet duyarım.`, {
                              customer: {
                                id: c.matched_customer_id,
                                company_name: c.company_name,
                                phone: c.phone,
                                city: c.city,
                                district: c.district,
                                sector: c.nace_description || 'Yeni Kurulan Şirket',
                                sales_notes: `Ticaret Sicil Tescili (NACE: ${c.nace_code || '-'}). Sermaye: ${c.capital || '-'}`
                              },
                              vehicleTitle: 'Iveco Daily şasi / panelvan',
                              defaultStatus: 'offer_given',
                              onSuccess: () => {
                                loadNewCompanies();
                              }
                            })}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#25D366' }}
                          >
                            <FiMessageSquare size={14} /> WhatsApp
                          </button>
                        )}
                        {c.matched_customer_id ? (
                          <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/customers/${c.matched_customer_id}`)}>
                            CRM'de Kayıtlı 
                          </button>
                        ) : (
                          <button className="btn btn-primary btn-sm" onClick={() => convertNewCompanyToLead(c.id)}>
                            CRM'e aday ekle
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state">
                <FiInfo size={24} style={{ marginBottom: 8 }} />
                <p>Seçili il için yeni şirket kaydı bulunamadı. Ticaret sicil bültenleri güncellendikçe kayıtlar listelenecektir.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 5: SERBEST ARAMA (Google Places & Canlı Firma Radarı) ─────────────────────────── */}
      {activeTab === 'live_search' && (
        <div className="flex flex-col gap-6">
          <div className="card glass-card">
            <div className="card-header">
              <div>
                <h3 className="card-title text-base font-bold flex items-center gap-2" style={{ color: 'var(--text-heading)' }}>
                  Canlı firma & Google Places radarı
                </h3>
                <p className="text-xs text-muted mt-1">
                  Samsun ve 9 ildeki tüm ticari işletmeleri, hazır beton tesislerini, lojistik depolarını serbestçe tarayın.
                </p>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={getLocation} disabled={gpsLoading}>
                <FiNavigation size={14} className={gpsLoading ? 'spin' : ''} /> {location ? 'Konum aktif' : 'Konum al'}
              </button>
            </div>

            <form onSubmit={handleLiveSearch} className="flex gap-3 mt-3">
              <div style={{ position: 'relative', flex: 1 }}>
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="Örn: Samsun beton santralleri, Çarşamba nakliyat, Tekkeköy hafriyat..." 
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{
                    background: 'rgba(15, 23, 42, 0.85)',
                    color: '#ffffff',
                    fontSize: '16px',
                    fontWeight: 600,
                    padding: '12px 40px 12px 16px',
                    borderRadius: 8,
                    border: '1.5px solid rgba(59, 130, 246, 0.45)',
                    width: '100%',
                    boxSizing: 'border-box'
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    style={{
                      position: 'absolute',
                      right: 12,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      padding: 4,
                      display: 'flex',
                      alignItems: 'center'
                    }}
                    title="Temizle"
                  >
                    <FiX size={18} />
                  </button>
                )}
              </div>

              <button 
                type="submit" 
                className="btn btn-primary" 
                disabled={scanning}
                style={{
                  padding: '12px 24px',
                  fontWeight: 700,
                  fontSize: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  whiteSpace: 'nowrap'
                }}
              >
                {scanning ? <FiLoader size={16} className="spin" /> : <FiSearch size={16} />} 
                {scanning ? 'Aranıyor...' : 'Firma ara'}
              </button>
            </form>

            {/* Hızlı Örnek Aramalar - Mobil Uyumlu Yatay Kaydırılabilir Çipler */}
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600, marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Popüler Sektörel Aramalar (Tek Tıkla Tara):</span>
                <span className="text-[10px] text-blue-400 sm:hidden">Kaydırın </span>
              </div>
              <div style={{ 
                display: 'flex', 
                overflowX: 'auto', 
                gap: 8, 
                paddingBottom: 6,
                scrollbarWidth: 'none',
                WebkitOverflowScrolling: 'touch'
              }}>
                {[
                  { label: 'Gıda toptan (Samsun & Çorum)', q: 'Gıda toptan' },
                  { label: 'Un & bakliyat fabrikaları', q: 'Un fabrikaları' },
                  { label: 'Et, tavuk & süt ürünleri', q: 'Süt et toptan' },
                  { label: 'Samsun hafriyat & inşaat', q: 'Samsun hafriyat' },
                  { label: 'Çorum hafriyat', q: 'Çorum hafriyat' },
                  { label: 'Sivas hafriyat', q: 'Sivas hafriyat' },
                  { label: 'Ordu hafriyat', q: 'Ordu hafriyat' },
                  { label: 'Nurkaya Group (Çorum)', q: 'nurkaya' },
                  { label: 'Samsun beton santralleri', q: 'Samsun beton santralleri' },
                  { label: 'Çarşamba nakliyat & lojistik', q: 'Çarşamba nakliyat lojistik' },
                  { label: 'Bafra soğuk hava deposu', q: 'Bafra soğuk hava deposu' },
                  { label: 'Samsun OSB fabrikaları', q: 'Samsun OSB sanayi' },
                ].map(item => (
                  <button
                    key={item.q}
                    type="button"
                    onClick={() => {
                      setSearchQuery(item.q);
                      handleLiveSearch(null, item.q);
                    }}
                    style={{
                      background: searchQuery.toLowerCase() === item.q.toLowerCase() ? 'rgba(59, 130, 246, 0.25)' : 'rgba(30, 41, 59, 0.7)',
                      border: `1px solid ${searchQuery.toLowerCase() === item.q.toLowerCase() ? '#3b82f6' : 'rgba(255, 255, 255, 0.1)'}`,
                      color: searchQuery.toLowerCase() === item.q.toLowerCase() ? '#60a5fa' : '#cbd5e1',
                      borderRadius: 8,
                      padding: '7px 13px',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Google Haritalar Billing Bilgilendirme Kutusu (varsa) */}
            {billingNotice && (
              <div style={{
                marginTop: 16,
                background: 'rgba(59, 130, 246, 0.1)',
                border: '1px solid rgba(59, 130, 246, 0.3)',
                borderRadius: 8,
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                fontSize: 12,
                color: '#93c5fd'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <FiInfo size={18} style={{ flexShrink: 0, color: '#60a5fa' }} />
                  <div>
                    <strong>Bilgi: </strong>{billingNotice}{' '}
                    <a
                      href="https://console.cloud.google.com/billing/linkedaccount?project=710958211885"
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#67e8f9', textDecoration: 'underline', fontWeight: 600, marginLeft: 4 }}
                    >
                      Kartı projeye bağla 
                    </a>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBillingNotice(null)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    fontSize: 16,
                    padding: '2px 6px',
                    lineHeight: 1
                  }}
                  title="Bildirimi kapat"
                >
                  
                </button>
              </div>
            )}
          </div>

          {/* Arama Sonuçları */}
          <div className="card glass-card">
            <div className="card-header">
              <h3 className="card-title">Bulunan işletmeler</h3>
              <span className="badge badge-blue">{scanResults.length} Firma</span>
            </div>
            {scanResults.length > 0 ? (
              <div className="flex flex-col gap-3">
                {scanResults.map((biz, idx) => (
                  <div key={idx} className="list-item" style={{
                    padding: '1.25rem',
                    background: 'rgba(15, 23, 42, 0.6)',
                    borderRadius: 12,
                    border: '1px solid rgba(255, 255, 255, 0.07)',
                    transition: 'all 0.2s ease'
                  }}>
                    <div className="flex justify-between items-start w-full gap-4 flex-wrap">
                      <div style={{ flex: 1, minWidth: 260 }}>
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="font-bold text-base" style={{ color: '#fff' }}>
                            {biz.company_name}
                          </span>
                          <span className="badge" style={{
                            background: biz.verified === false ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                            color: biz.verified === false ? '#fbbf24' : '#34d399',
                            fontSize: 11,
                            fontWeight: 600,
                            border: `1px solid ${biz.verified === false ? 'rgba(245, 158, 11, 0.35)' : 'rgba(16, 185, 129, 0.3)'}`
                          }} title={biz.verified === false ? 'Bu kaydın telefon/adres bilgisi doğrulanmadı. Aramadan önce Google\'da kontrol edin.' : ''}>
                            {biz.source_label || (biz.source === 'google_places' ? 'Google Haritalar' : 'Kayıt')}
                          </span>
                          {biz.verified === false && (
                            <a
                              href={`https://www.google.com/search?q=${encodeURIComponent(`${biz.company_name} ${biz.city || ''} telefon`)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="badge"
                              style={{ fontSize: 11, background: 'rgba(59,130,246,0.15)', color: '#60a5fa', border: '1px solid rgba(59,130,246,0.3)', textDecoration: 'none' }}
                            >
                              Google'da doğrula
                            </a>
                          )}
                          {biz.sector && (
                            <span className="badge badge-secondary" style={{ fontSize: 11 }}>
                              {biz.sector}
                            </span>
                          )}
                        </div>

                        <div className="text-xs" style={{ color: '#94a3b8', marginTop: 4, lineHeight: 1.5 }}>
                          {biz.address || `${biz.district || ''} ${biz.city || ''}`}
                        </div>

                        {biz.phone && (
                          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 14 }}>
                            <a 
                              href={`tel:${biz.phone}`} 
                              style={{ 
                                color: '#38bdf8', 
                                fontWeight: 600, 
                                fontSize: 13, 
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5
                              }}
                            >
                              <FiPhoneCall size={13} /> {biz.phone}
                            </a>
                            <button
                              type="button"
                              onClick={() => openWhatsApp(biz.phone, `Merhaba,\n\nIVECO ERC Samsun'dan Satış Sorumlusu ${salesRepName}. Bu ay geçerli IVECO ticari araç kampanyamızı paylaşmak istedim. İlgilenirseniz detayları konuşalım.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`, {
                                customer: {
                                  company_name: biz.name || biz.company_name || 'İşletme',
                                  phone: biz.phone,
                                  city: biz.city || OSB_OPTIONS.find(o => o.name === selectedOsb)?.city || '',
                                  district: biz.district || '',
                                  sector: biz.sector || 'Sanayi / ticaret',
                                  sales_notes: `OSB Keşfi: ${biz.address || ''}`
                                },
                                defaultStatus: 'offer_given'
                              })}
                              style={{ background: 'transparent', border: 'none', color: '#4ade80', fontSize: 11, fontWeight: 500, cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                            >
                              <FiMessageSquare size={11} /> WhatsApp Mesajı
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {biz.google_maps_url && (
                          <a 
                            href={biz.google_maps_url} 
                            target="_blank" 
                            rel="noreferrer" 
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                          >
                            <FiMapPin size={12} /> Haritada gör
                          </a>
                        )}
                        <button 
                          className="btn btn-primary btn-sm" 
                          onClick={() => addOsbToCrm(biz)}
                          style={{
                            fontWeight: 600,
                            fontSize: 12,
                            padding: '8px 14px',
                            background: 'linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)'
                          }}
                        >
                          <FiPlus size={14} /> CRM'e Ekle
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-state" style={{ padding: '3rem 1rem' }}>
                <FiSearch size={32} style={{ marginBottom: 12, opacity: 0.4, color: '#60a5fa' }} />
                <p style={{ color: '#94a3b8', fontSize: 14 }}>
                  Arama yapmak için yukarıdaki kutucuğa bir sektör veya bölge yazın ya da popüler arama butonlarına dokunun.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL: YENİ İHALE EKLE ────────────────────────────────────────── */}
      {showTenderModal && (
        <div className="modal-overlay">
          <div className="modal animate-in" style={{ maxWidth: 550 }}>
            <div className="flex justify-between items-center mb-4" style={{ gap: 12 }}>
              <h3 className="text-lg font-bold" style={{ color: 'var(--text-heading)', flex: 1, minWidth: 0, margin: 0 }}>Yeni kamu / belediye ihalesi kaydet</h3>
              <button className="btn-icon" style={{ flexShrink: 0 }} onClick={() => setShowTenderModal(false)}><FiX size={18} /></button>
            </div>
            <form onSubmit={handleCreateTender} className="flex flex-col gap-3">
              <div>
                <label className="text-xs font-semibold text-muted">İhale başlığı *</label>
                <input required className="form-input" placeholder="Örn: Samsun B.Ş.B. 3 yıllık çöp toplama alımı" value={newTender.title} onChange={e => setNewTender({ ...newTender, title: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted">İhale kayıt no (İKN)</label>
                  <input className="form-input" placeholder="Örn: 2026/145892" value={newTender.tender_number} onChange={e => setNewTender({ ...newTender, tender_number: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted">İlgili kurum *</label>
                  <input required className="form-input" placeholder="Örn: Samsun B.Ş.B. Temizlik" value={newTender.organization} onChange={e => setNewTender({ ...newTender, organization: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted">Şehir (hedef 9 il) *</label>
                  <select className="form-select" value={newTender.city} onChange={e => setNewTender({ ...newTender, city: e.target.value })}>
                    {ALLOWED_PROVINCES.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted">İlçe / bölge</label>
                  <input className="form-input" placeholder="Örn: Tekkeköy, Fatsa..." value={newTender.district} onChange={e => setNewTender({ ...newTender, district: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted">Tahmini araç ihtiyacı</label>
                  <input type="number" className="form-input" value={newTender.estimated_vehicles} onChange={e => setNewTender({ ...newTender, estimated_vehicles: parseInt(e.target.value) || 1 })} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted">Önerilen Iveco şasi</label>
                  <input className="form-input" placeholder="Örn: Daily 70C18 çöp kasası" value={newTender.suggested_iveco_model} onChange={e => setNewTender({ ...newTender, suggested_iveco_model: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted">Kazanan yüklenici firma</label>
                  <input className="form-input" placeholder="Örn: Kuzey Çevre Ltd." value={newTender.contractor_name} onChange={e => setNewTender({ ...newTender, contractor_name: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted">Yüklenici telefonu</label>
                  <input className="form-input" placeholder="0362 ..." value={newTender.contractor_phone} onChange={e => setNewTender({ ...newTender, contractor_phone: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted">Sözleşme / ihale bedeli</label>
                <input className="form-input" placeholder="Örn: 25.000.000 ₺" value={newTender.contract_amount} onChange={e => setNewTender({ ...newTender, contract_amount: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted">İhale notları</label>
                <textarea className="form-textarea" rows={2} placeholder="Şartname gereksinimleri, teslim süreleri..." value={newTender.notes} onChange={e => setNewTender({ ...newTender, notes: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <button type="button" className="btn btn-secondary" onClick={() => setShowTenderModal(false)}>İptal</button>
                <button type="submit" className="btn btn-primary">Kaydet</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: YENİ MÜŞTERİ TALEBİ (REFERRAL) ─────────────────────────── */}
      {showReferralModal && (
        <div className="modal-overlay">
          <div className="modal animate-in" style={{ maxWidth: 500 }}>
            <div className="flex justify-between items-center mb-4" style={{ gap: 12 }}>
              <h3 className="text-lg font-bold" style={{ color: 'var(--text-heading)', flex: 1, minWidth: 0, margin: 0 }}>Üst yapıcıdan gelen müşteri talebi</h3>
              <button className="btn-icon" style={{ flexShrink: 0 }} onClick={() => setShowReferralModal(false)}><FiX size={18} /></button>
            </div>
            <form onSubmit={handleCreateReferral} className="flex flex-col gap-3">
              <div>
                <label className="text-xs font-semibold text-muted">Yönlendiren üst yapıcı *</label>
                <select 
                  required 
                  className="form-select" 
                  value={newReferral.bodybuilder_id} 
                  onChange={e => setNewReferral({ ...newReferral, bodybuilder_id: parseInt(e.target.value) })}
                >
                  {bodybuilders.map(bb => (
                    <option key={bb.id} value={bb.id}>{bb.company_name} ({bb.contact_person || 'Yetkili'})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted">Müşteri / firma adı *</label>
                  <input required className="form-input" placeholder="Örn: Balıkçı Hasan" value={newReferral.customer_name} onChange={e => setNewReferral({ ...newReferral, customer_name: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted">Müşteri telefonu *</label>
                  <input required className="form-input" placeholder="0532 ..." value={newReferral.customer_phone} onChange={e => setNewReferral({ ...newReferral, customer_phone: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted">Şehir (hedef 9 il)</label>
                  <select className="form-select" value={newReferral.city} onChange={e => setNewReferral({ ...newReferral, city: e.target.value })}>
                    {ALLOWED_PROVINCES.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted">Talep edilen şasi</label>
                  <input className="form-input" placeholder="Örn: Daily 35C16" value={newReferral.requested_chassis} onChange={e => setNewReferral({ ...newReferral, requested_chassis: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted">İstenen üst yapı / kasa</label>
                <input className="form-input" placeholder="Örn: Frigorifik kasa" value={newReferral.requested_body} onChange={e => setNewReferral({ ...newReferral, requested_body: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted">Usta notu</label>
                <textarea className="form-textarea" rows={2} placeholder="Müşterinin özel istekleri, bütçesi..." value={newReferral.notes} onChange={e => setNewReferral({ ...newReferral, notes: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <button type="button" className="btn btn-secondary" onClick={() => setShowReferralModal(false)}>İptal</button>
                <button type="submit" className="btn btn-primary">Kaydet</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: YENİ ÜST YAPICI EKLE ─────────────────────────────────── */}
      {showBbModal && (
        <div className="modal-overlay">
          <div className="modal animate-in" style={{ maxWidth: 500 }}>
            <div className="flex justify-between items-center mb-4" style={{ gap: 12 }}>
              <h3 className="text-lg font-bold" style={{ color: 'var(--text-heading)', flex: 1, minWidth: 0, margin: 0 }}>Yeni üst yapıcı (kasacı) ekle</h3>
              <button className="btn-icon" style={{ flexShrink: 0 }} onClick={() => setShowBbModal(false)}><FiX size={18} /></button>
            </div>
            <form onSubmit={handleCreateBodybuilder} className="flex flex-col gap-3">
              <div>
                <label className="text-xs font-semibold text-muted">Firma adı *</label>
                <input required className="form-input" placeholder="Örn: Karadeniz Frigo Kasa Sanayi" value={newBb.company_name} onChange={e => setNewBb({ ...newBb, company_name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted">Usta / yetkili adı</label>
                  <input className="form-input" placeholder="Örn: Ahmet Usta" value={newBb.contact_person} onChange={e => setNewBb({ ...newBb, contact_person: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted">Telefon</label>
                  <input className="form-input" placeholder="0362 ..." value={newBb.phone} onChange={e => setNewBb({ ...newBb, phone: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted">Şehir (hedef 9 il) *</label>
                  <select className="form-select" value={newBb.city} onChange={e => setNewBb({ ...newBb, city: e.target.value })}>
                    {ALLOWED_PROVINCES.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted">Uzmanlık alanı *</label>
                  <input required className="form-input" placeholder="Örn: Frigorifik, damper, vinç" value={newBb.specialty} onChange={e => setNewBb({ ...newBb, specialty: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted">Adres / sanayi sitesi</label>
                <input className="form-input" placeholder="Örn: Tekkeköy sanayi 4. blok" value={newBb.address} onChange={e => setNewBb({ ...newBb, address: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 mt-4">
                <button type="button" className="btn btn-secondary" onClick={() => setShowBbModal(false)}>İptal</button>
                <button type="submit" className="btn btn-primary">Kaydet</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
