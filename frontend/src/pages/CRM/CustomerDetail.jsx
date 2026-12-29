import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { crmApi, salesApi, vehiclesApi } from '../../api/client';
import { useVisit } from '../../contexts/VisitContext';
import { useAuth } from '../../contexts/AuthContext';
import VehicleInterestModal from './VehicleInterestModal';
import StockMatchModal from '../Vehicles/StockMatchModal';
import SmartChassisMatcherModal from '../../components/Vehicles/SmartChassisMatcherModal';
import CustomerAttachmentModal from '../../components/CRM/CustomerAttachmentModal';
import TradeInModal from '../../components/CRM/TradeInModal';
import WhatsAppActionModal from '../../components/CRM/WhatsAppActionModal';
import VoiceInputButton from '../../components/common/VoiceInputButton';
import toast from 'react-hot-toast';
import { openWhatsApp } from '../../utils/whatsapp';
import { 
  FiArrowLeft, FiPhone, FiMail, FiGlobe, FiMapPin, FiBriefcase, FiHash, 
  FiTruck, FiLayers, FiMessageSquare, FiCalendar, FiPlus, FiClock, 
  FiCheckCircle, FiStar, FiUser, FiEdit2, FiSave, FiX, FiTrash2, 
  FiUsers, FiFileText, FiBell, FiAlertCircle, FiCheck, FiRefreshCw,
  FiCamera, FiNavigation, FiRepeat, FiShare2, FiCopy, FiExternalLink, FiEye,
  FiTrendingUp, FiArchive, FiTarget, FiPhoneCall, FiShield
} from 'react-icons/fi';
import { getPublicOrigin } from '../../utils/publicUrl';
import { shortenPortalLink } from '../../utils/shortLink';
import { sourceLabel } from '../../utils/sourceLabel';


const INTERACTION_ICONS = {
  call: { icon: FiPhone, color: '#3b82f6', label: 'Telefon' },
  visit: { icon: FiMapPin, color: '#10b981', label: 'Ziyaret' },
  email: { icon: FiMail, color: '#f59e0b', label: 'E-posta' },
  whatsapp: { icon: FiMessageSquare, color: '#25d366', label: 'WhatsApp' },
  meeting: { icon: FiBriefcase, color: '#8b5cf6', label: 'Toplantı' },
};

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { startVisit } = useVisit();
  const { user } = useAuth();
  const salesRepName = 'Can Murat';
  const [customer, setCustomer] = useState(null);

  const [interactions, setInteractions] = useState([]);
  const [showInteraction, setShowInteraction] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [interactionForm, setInteractionForm] = useState({ interaction_type: 'call', notes: '', next_action: '', next_action_date: '' });
  const [contacts, setContacts] = useState([]);
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactForm, setContactForm] = useState({ contact_name: '', role: '', phone: '', email: '', notes: '', is_primary: false });
  const [editingContact, setEditingContact] = useState(null);
  const [proformas, setProformas] = useState([]);

  // Filo Yönetimi State'leri
  const [fleet, setFleet] = useState([]);
  const [showAddFleet, setShowAddFleet] = useState(false);
  const [editingFleet, setEditingFleet] = useState(null);
  const [fleetForm, setFleetForm] = useState({
    brand: 'IVECO',
    model: '',
    model_year: 2022,
    plate_number: '',
    chassis_no: '',
    body_type: 'Açık Sac Kasa',
    fuel_type: 'Dizel',
    estimated_replacement_year: 2026,
    mileage: '',
    notes: ''
  });

  // Takip & Bilgilendirme Hatırlatıcıları State'leri
  const [reminders, setReminders] = useState([]);
  const [showAddReminder, setShowAddReminder] = useState(false);
  const [editingReminder, setEditingReminder] = useState(null);
  const [reminderForm, setReminderForm] = useState({
    reminder_date: new Date().toISOString().split('T')[0],
    reminder_type: 'filo_yenileme',
    title: '',
    notes: ''
  });

  // ── Çağrı & WhatsApp İletişim State'leri ──
  const [communications, setCommunications] = useState([]);
  const [commFilter, setCommFilter] = useState('all'); // 'all', 'call', 'whatsapp', 'visit'
  const [showCallModal, setShowCallModal] = useState(false);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [callForm, setCallForm] = useState({
    phone_number: '',
    direction: 'outbound',
    duration_minutes: 2,
    duration_seconds: 30,
    outcome: 'Olumlu',
    notes: '',
  });
  const [whatsAppForm, setWhatsAppForm] = useState({
    message: '',
    template_name: ''
  });

  // ── Araç İhtiyaçları & İlgileri (Satış Zekâsı) State'leri ──
  const [vehicleInterests, setVehicleInterests] = useState([]);
  const [showVehicleModal, setShowVehicleModal] = useState(false);
  const [editingInterest, setEditingInterest] = useState(null);
  const [selectedStockMatchId, setSelectedStockMatchId] = useState(null);
  const [allMasterVehicles, setAllMasterVehicles] = useState([]);

  const loadVehicleInterests = () => {
    vehiclesApi.getCustomerInterests(id)
      .then(r => setVehicleInterests(r.data || []))
      .catch(() => {});
  };

  const loadCommunications = () => {
    salesApi.getCommunicationsTimeline(id)
      .then(r => setCommunications(r.data || []))
      .catch(() => {});
  };

  // ── Fotoğraf & Evrak Galerisi State'leri ──
  const [attachments, setAttachments] = useState([]);
  const [showAttachments, setShowAttachments] = useState(false);
  const [attachmentCategory, setAttachmentCategory] = useState('fleet_photo');
  const [attachmentTradeInId, setAttachmentTradeInId] = useState(null);

  // ── Takas / 2. El Değerlendirme State'leri ──
  const [tradeIns, setTradeIns] = useState([]);
  const [showTradeIn, setShowTradeIn] = useState(false);

  // ── Akıllı Şasi & Kasa Seçici Modal State'i ──
  const [showChassisMatcher, setShowChassisMatcher] = useState(false);
  const [selectedVipSector, setSelectedVipSector] = useState('auto');

  const detectCustomerSectorKey = (cust) => {
    if (!cust) return 'all';
    const text = `${cust.sector || ''} ${cust.company_name || ''} ${cust.sales_notes || ''}`.toLowerCase();
    if (text.includes('gıda') || text.includes('gida') || text.includes('frigo') || text.includes('süt') || text.includes('et') || text.includes('market') || text.includes('meşrubat')) return 'gida_frigo';
    if (text.includes('kargo') || text.includes('dağıtım') || text.includes('dagitim') || text.includes('mobilya') || text.includes('nakliyat')) return 'kargo_dagitim';
    if (text.includes('inşaat') || text.includes('insaat') || text.includes('nalbur') || text.includes('kereste') || text.includes('demir') || text.includes('hırdavat') || text.includes('sanayi')) return 'insaat_malzeme';
    if (text.includes('tarım') || text.includes('tarim') || text.includes('yem') || text.includes('un') || text.includes('fındık') || text.includes('çeltik') || text.includes('gübre')) return 'tarim_yem';
    if (text.includes('kurtarma') || text.includes('yol yardım') || text.includes('oto çekici')) return 'oto_kurtarma';
    if (text.includes('hafriyat') || text.includes('şantiye') || text.includes('santiye') || text.includes('maden') || text.includes('beton') || text.includes('agrega') || text.includes('damper')) return 'hafriyat_santiye';
    if (text.includes('uluslararası') || text.includes('tır') || text.includes('lojistik')) return 'agir_nakliye';
    return 'all';
  };

  const getEffectiveVipSector = () => {
    if (selectedVipSector !== 'auto') return selectedVipSector;
    return detectCustomerSectorKey(customer);
  };

  const buildCustomerVipLink = (sectorOverride) => {
    if (!customer) return '';
    const origin = getPublicOrigin();
    const cleanPhone = customer.phone ? customer.phone.replace(/\D/g, '') : '';
    const secKey = sectorOverride || getEffectiveVipSector();
    const secParam = secKey && secKey !== 'all' ? `&sector=${encodeURIComponent(secKey)}` : '';
    return shortenPortalLink(`${origin}/fiyat-listesi?cid=${customer.id}&company=${encodeURIComponent(customer.company_name)}&phone=${cleanPhone}${secParam}&ref=muratonay`);
  };

  const handleCopyPersonalizedLink = () => {
    if (!customer) return;
    const link = buildCustomerVipLink();
    navigator.clipboard.writeText(link).then(() => {
      toast.success(`${customer.company_name} için Sektöre Özel VIP Fiyat & Kredi bağlantısı kopyalandı`);
    }).catch(() => toast.error('Link kopyalanamadı'));
  };

  const handleSharePersonalizedWhatsApp = () => {
    if (!customer?.phone) {
      toast.error('Müşterinin telefon numarası kayıtlı değil.');
      return;
    }
    const contactName = contacts.find(c => c.is_primary)?.contact_name || customer.company_name;
    const secKey = getEffectiveVipSector();
    const sectorTitles = {
      gida_frigo: 'Gıda & Soğuk Zincir Dağıtım',
      kargo_dagitim: 'Kargo, dağıtım & nakliye',
      insaat_malzeme: 'İnşaat, nalbur & sanayi',
      tarim_yem: 'Tarım, yem & tonajlı taşımacılık',
      oto_kurtarma: 'Oto Kurtarma & Yol Yardım',
      hafriyat_santiye: 'Hafriyat & Şantiye',
      agir_nakliye: 'Uzun Yol & Uluslararası Lojistik'
    };
    const secLabel = sectorTitles[secKey] ? `${sectorTitles[secKey].toLocaleLowerCase('tr-TR')} işinize uygun ` : '';
    const vipLink = buildCustomerVipLink(secKey);

    const msg = (
      `Sayın ${contactName}, merhaba.\n\n` +
      `IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat.\n\n` +
      `Firmanız için ${secLabel}2026 model IVECO fiyatlarını, %20 KDV hesabını, takas desteğini ve %0 faizli kredi seçeneklerini içeren bir sayfa hazırladım:\n\n` +
      `${vipLink}\n\n` +
      `Beğendiğiniz model ya da takas ve kredi hesabı için bu mesajdan bana yazabilirsiniz.\n\n` +
      `Can Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`
    );

    openWhatsApp(customer.phone, msg, { customer });
  };

  const loadAttachments = () => {
    crmApi.getAttachments(id).then(r => setAttachments(r.data || [])).catch(() => {});
  };

  const loadTradeIns = () => {
    crmApi.getTradeIns(id).then(r => setTradeIns(r.data || [])).catch(() => {});
  };

  useEffect(() => {
    crmApi.getCustomer(id).then(r => {
      setCustomer(r.data);
      setCallForm(prev => ({ ...prev, phone_number: r.data?.phone || '' }));
    }).catch(() => toast.error('Müşteri bulunamadı'));
    crmApi.getInteractions(id).then(r => setInteractions(r.data)).catch(() => {});
    crmApi.getContacts(id).then(r => setContacts(r.data)).catch(() => {});
    crmApi.getCustomerProformas(id).then(r => setProformas(r.data)).catch(() => {});
    crmApi.getFleet(id).then(r => setFleet(r.data)).catch(() => {});
    crmApi.getReminders(id).then(r => setReminders(r.data)).catch(() => {});
    loadVehicleInterests();
    loadCommunications();
    loadAttachments();
    loadTradeIns();
    vehiclesApi.getMasterVehicles({ limit: 200 })
      .then(r => setAllMasterVehicles(r.data || []))
      .catch(() => {});
  }, [id]);

  const handleSaveCall = async (e) => {
    e.preventDefault();
    try {
      const totalSecs = (parseInt(callForm.duration_minutes) || 0) * 60 + (parseInt(callForm.duration_seconds) || 0);
      await salesApi.createCallLog({
        customer_id: parseInt(id),
        phone_number: callForm.phone_number || customer?.phone || '',
        direction: callForm.direction,
        duration_seconds: totalSecs,
        outcome: callForm.outcome,
        notes: callForm.notes,
        source: 'manual'
      });
      toast.success('Telefon görüşmesi kaydedildi');
      setShowCallModal(false);
      setCallForm({ phone_number: customer?.phone || '', direction: 'outbound', duration_minutes: 2, duration_seconds: 30, outcome: 'Olumlu', notes: '' });
      loadCommunications();
      crmApi.getInteractions(id).then(r => setInteractions(r.data));
    } catch {
      toast.error('Görüşme kaydedilirken hata oluştu');
    }
  };

  const handleSendWhatsApp = async (e) => {
    e.preventDefault();
    if (!whatsAppForm.message.trim()) {
      toast.error('Mesaj içeriği boş olamaz');
      return;
    }
    try {
      const res = await salesApi.sendWhatsAppMessage({
        customer_id: parseInt(id),
        message: whatsAppForm.message,
        template_name: whatsAppForm.template_name || undefined
      });
      toast.success('WhatsApp mesajı kaydedildi');
      setShowWhatsAppModal(false);
      setWhatsAppForm({ message: '', template_name: '' });
      loadCommunications();
      crmApi.getInteractions(id).then(r => setInteractions(r.data));
      if (res.data?.whatsapp_link) {
        window.open(res.data.whatsapp_link, '_blank');
      }
    } catch {
      toast.error('WhatsApp mesajı gönderilirken hata oluştu');
    }
  };

  const selectWhatsAppTemplate = (tmplKey) => {
    const templates = {
      kampanya: `Merhaba,\n\nIVECO ERC Samsun'dan Satış Sorumlusu ${salesRepName}. Bu ay geçerli IVECO ticari araç kampanyamızı paylaşmak istedim. İlgilenirseniz detayları konuşalım.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`,
      teklif: `Merhaba,\n\nIVECO ERC Samsun'dan Satış Sorumlusu ${salesRepName}. Sizin için hazırladığımız fiyat teklifini paylaşmak istedim. Uygun olduğunuzda detayları konuşabiliriz; takas ve kredi seçeneklerine de birlikte bakabiliriz.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`,
      tanisma: `Merhaba,\n\nIVECO ERC Samsun'dan Satış Sorumlusu ${salesRepName}. Ticari araç ya da filo ihtiyacınız olursa yardımcı olmak isterim. Daily'den çekiciye kadar güncel fiyat ve finansman seçeneklerini paylaşabilirim.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`,
      katalog: `Merhaba,\n\nIVECO ERC Samsun'dan Satış Sorumlusu ${salesRepName}. IVECO Daily ve ağır vasıta modellerinin güncel kataloğunu ve finansman koşullarımızı paylaşıyorum. Sorunuz olursa buradan yazabilirsiniz.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`,
      proforma: `Merhaba,\n\nIVECO ERC Samsun'dan Satış Sorumlusu ${salesRepName}. Sizin için hazırladığımız proforma teklifin detaylarını paylaşıyorum. Aklınıza takılan bir şey olursa yazmanız yeterli.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`
    };
    if (templates[tmplKey]) {
      setWhatsAppForm({ message: templates[tmplKey], template_name: tmplKey });
    }
  };

  const addContact = async (e) => {
    e.preventDefault();
    try {
      const data = { ...contactForm };
      Object.keys(data).forEach(k => { if (data[k] === '') data[k] = null; });
      if (!data.contact_name) { toast.error('İsim gerekli'); return; }
      if (editingContact) {
        await crmApi.updateContact(editingContact.id, data);
        toast.success('Kişi güncellendi');
      } else {
        await crmApi.addContact(id, data);
        toast.success('Kişi eklendi');
      }
      setShowAddContact(false);
      setEditingContact(null);
      setContactForm({ contact_name: '', role: '', phone: '', email: '', notes: '', is_primary: false });
      crmApi.getContacts(id).then(r => setContacts(r.data));
    } catch { toast.error('Hata oluştu'); }
  };

  const deleteContact = async (contactId) => {
    if (!confirm('Bu kişiyi silmek istediğinize emin misiniz?')) return;
    try {
      await crmApi.deleteContact(contactId);
      toast.success('Kişi silindi');
      setContacts(prev => prev.filter(c => c.id !== contactId));
    } catch { toast.error('Silme hatası'); }
  };

  const openEditContact = (contact) => {
    setContactForm({
      contact_name: contact.contact_name || '',
      role: contact.role || '',
      phone: contact.phone || '',
      email: contact.email || '',
      notes: contact.notes || '',
      is_primary: contact.is_primary || false,
    });
    setEditingContact(contact);
    setShowAddContact(true);
  };

  // ── Fleet Handlers ──
  const handleSaveFleet = async (e) => {
    e.preventDefault();
    try {
      const data = { ...fleetForm };
      if (data.model_year) data.model_year = parseInt(data.model_year) || null;
      if (data.estimated_replacement_year) data.estimated_replacement_year = parseInt(data.estimated_replacement_year) || null;
      if (data.mileage) data.mileage = parseInt(data.mileage) || null;
      Object.keys(data).forEach(k => { if (data[k] === '') data[k] = null; });

      if (editingFleet) {
        await crmApi.updateFleetVehicle(editingFleet.id, data);
        toast.success('Filo aracı güncellendi');
      } else {
        await crmApi.addFleetVehicle(id, data);
        toast.success('Araç filoya eklendi');
      }
      setShowAddFleet(false);
      setEditingFleet(null);
      setFleetForm({ brand: 'IVECO', model: '', model_year: 2022, plate_number: '', chassis_no: '', body_type: 'Açık Sac Kasa', fuel_type: 'Dizel', estimated_replacement_year: 2026, mileage: '', notes: '' });
      crmApi.getFleet(id).then(r => setFleet(r.data));
      crmApi.getCustomer(id).then(r => setCustomer(r.data));
    } catch { toast.error('Filo kaydı sırasında hata oluştu'); }
  };

  const handleDeleteFleet = async (vehicleId) => {
    if (!confirm('Bu aracı filodan kaldırmak istediğinize emin misiniz?')) return;
    try {
      await crmApi.deleteFleetVehicle(vehicleId);
      toast.success('Araç filodan silindi');
      setFleet(prev => prev.filter(v => v.id !== vehicleId));
      crmApi.getCustomer(id).then(r => setCustomer(r.data));
    } catch { toast.error('Silme hatası'); }
  };

  const openEditFleet = (veh) => {
    setEditingFleet(veh);
    setFleetForm({
      brand: veh.brand || 'IVECO',
      model: veh.model || '',
      model_year: veh.model_year || 2022,
      plate_number: veh.plate_number || '',
      chassis_no: veh.chassis_no || '',
      body_type: veh.body_type || 'Açık Sac Kasa',
      fuel_type: veh.fuel_type || 'Dizel',
      estimated_replacement_year: veh.estimated_replacement_year || 2026,
      mileage: veh.mileage || '',
      notes: veh.notes || ''
    });
    setShowAddFleet(true);
  };

  // ── Reminder Handlers ──
  const handleSaveReminder = async (e) => {
    e.preventDefault();
    try {
      const data = { ...reminderForm };
      if (!data.title) { toast.error('Başlık gerekli'); return; }
      if (!data.reminder_date) { toast.error('Tarih gerekli'); return; }

      if (editingReminder) {
        await crmApi.updateReminder(editingReminder.id, data);
        toast.success('Hatırlatıcı güncellendi');
      } else {
        await crmApi.addReminder(id, data);
        toast.success('Hatırlatıcı oluşturuldu');
      }
      setShowAddReminder(false);
      setEditingReminder(null);
      setReminderForm({ reminder_date: new Date().toISOString().split('T')[0], reminder_type: 'filo_yenileme', title: '', notes: '' });
      crmApi.getReminders(id).then(r => setReminders(r.data));
    } catch { toast.error('Hatırlatıcı eklenirken hata oluştu'); }
  };

  const handleToggleReminder = async (reminder) => {
    try {
      const updated = await crmApi.updateReminder(reminder.id, { is_completed: !reminder.is_completed });
      toast.success(!reminder.is_completed ? 'Hatırlatıcı tamamlandı olarak işaretlendi ' : 'Hatırlatıcı aktif hale getirildi');
      setReminders(prev => prev.map(r => r.id === reminder.id ? updated.data : r));
    } catch { toast.error('Güncelleme hatası'); }
  };

  const handleDeleteReminder = async (reminderId) => {
    if (!confirm('Bu hatırlatıcıyı silmek istediğinize emin misiniz?')) return;
    try {
      await crmApi.deleteReminder(reminderId);
      toast.success('Hatırlatıcı silindi');
      setReminders(prev => prev.filter(r => r.id !== reminderId));
    } catch { toast.error('Silme hatası'); }
  };

  const sendReminderWhatsApp = (rem) => {
    if (!customer.phone) {
      toast.error('Müşterinin telefon numarası kayıtlı değil');
      return;
    }
    const msg = `Merhaba, IVECO ERC Samsun'dan ${salesRepName}. ${rem.title}${rem.notes ? ' - ' + rem.notes : ''}.\n\nİyi çalışmalar.`;
    openWhatsApp(customer.phone, msg, { customer });
  };

  // ── Vehicle Interest Handlers (Satış Zekâsı) ──
  const handleDeleteInterest = async (interestId) => {
    if (!confirm('Bu araç ilgisini silmek istediğinize emin misiniz?')) return;
    try {
      await vehiclesApi.deleteCustomerInterest(interestId);
      toast.success('Araç ilgisi silindi');
      loadVehicleInterests();
    } catch {
      toast.error('Silme işlemi başarısız');
    }
  };

  const handleCreateActivityFromInterest = (inter) => {
    const vTitle = inter.vehicle?.display_title || `${inter.vehicle?.vehicle_group} ${inter.vehicle?.model_code}`;
    const tfLabel = {
      immediate: 'Hemen alıcı',
      '0_30_days': '0-30 gün içi',
      '1_3_months': '1-3 ay içi',
      '3_6_months': '3-6 Ay',
      '6_12_months': '6-12 Ay',
      unknown: 'Tarih belirsiz'
    }[inter.purchase_timeframe] || inter.purchase_timeframe;

    setCallForm({
      phone_number: customer?.phone || '',
      direction: 'outbound',
      duration_minutes: 2,
      duration_seconds: 30,
      outcome: 'Olumlu',
      notes: `İlgilenilen Araç: ${vTitle}\nİlgi Seviyesi: ${inter.interest_level.toUpperCase()}\nAlım Zamanı: ${tfLabel}\nAdet: ${inter.estimated_quantity}\nÖzel Not: ${inter.customer_note || '-'}`
    });
    setShowCallModal(true);
  };

  const handleCreateProformaFromInterest = (inter) => {
    navigate(`/customers/${id}/proforma/new?model=${inter.vehicle?.model_code || ''}`);
  };

  const openEditModal = () => {
    const primaryInterest = vehicleInterests.length > 0 ? vehicleInterests[0] : null;
    setEditForm({
      company_name: customer.company_name || '',
      phone: customer.phone || '',
      landline_phone: customer.landline_phone || '',
      email: customer.email || '',
      website: customer.website || '',
      address: customer.address || '',
      city: customer.city || '',
      district: customer.district || '',
      sector: customer.sector || '',
      tax_number: customer.tax_number || '',
      vergi_dairesi: customer.vergi_dairesi || '',
      current_fleet: customer.current_fleet || '',
      estimated_fleet_size: customer.estimated_fleet_size || '',
      previous_vehicles: customer.previous_vehicles || '',
      segment: customer.segment || '',
      potential_level: customer.potential_level || '',
      potential_score: customer.potential_score || 0,
      pipeline_stage: customer.pipeline_stage || '',
      sales_notes: customer.sales_notes || '',
      // Vehicle interest fields
      interest_id: primaryInterest ? primaryInterest.id : null,
      vehicle_group: primaryInterest?.vehicle?.vehicle_group || '',
      vehicle_id: primaryInterest ? String(primaryInterest.vehicle_id) : '',
      interest_level: primaryInterest?.interest_level || 'high',
      purchase_timeframe: primaryInterest?.purchase_timeframe || '0_30_days',
      estimated_quantity: primaryInterest?.estimated_quantity || 1,
    });
    setShowEdit(true);
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const data = { ...editForm };
      const vehicleId = data.vehicle_id ? parseInt(data.vehicle_id) : null;
      const interestLevel = data.interest_level || 'high';
      const purchaseTimeframe = data.purchase_timeframe || '0_30_days';
      const estQty = parseInt(data.estimated_quantity) || 1;
      const existingInterestId = data.interest_id;

      // Clean vehicle interest fields from customer update data
      delete data.vehicle_group;
      delete data.vehicle_id;
      delete data.interest_level;
      delete data.purchase_timeframe;
      delete data.estimated_quantity;
      delete data.interest_id;

      // Convert empty strings to null for optional fields
      Object.keys(data).forEach(k => { if (data[k] === '') data[k] = null; });
      // estimated_fleet_size should be int or null
      if (data.estimated_fleet_size) data.estimated_fleet_size = parseInt(data.estimated_fleet_size) || null;
      if (data.potential_score) data.potential_score = parseInt(data.potential_score) || 0;
      await crmApi.updateCustomer(id, data);

      // Save or update vehicle interest if a vehicle was selected
      if (vehicleId) {
        const payload = {
          vehicle_id: vehicleId,
          interest_level: interestLevel,
          purchase_timeframe: purchaseTimeframe,
          estimated_quantity: estQty,
        };
        if (existingInterestId) {
          await vehiclesApi.updateCustomerInterest(existingInterestId, payload);
        } else {
          await vehiclesApi.createCustomerInterest(id, payload);
        }
        loadVehicleInterests();
      }

      toast.success('Müşteri ve araç bilgileri güncellendi');
      setShowEdit(false);
      crmApi.getCustomer(id).then(r => setCustomer(r.data));
    } catch (err) {
      toast.error('Güncelleme sırasında hata oluştu');
    } finally {
      setSaving(false);
    }
  };

  const handleEditChange = (field, value) => {
    setEditForm(prev => ({ ...prev, [field]: value }));
  };

  const addInteraction = async (e) => {
    e.preventDefault();
    try {
      const data = { ...interactionForm };
      if (!data.next_action_date) delete data.next_action_date;
      await crmApi.createInteraction(id, data);
      toast.success('Etkileşim eklendi');
      setShowInteraction(false);
      setInteractionForm({ interaction_type: 'call', notes: '', next_action: '', next_action_date: '' });
      crmApi.getInteractions(id).then(r => setInteractions(r.data));
      crmApi.getCustomer(id).then(r => setCustomer(r.data));
    } catch { toast.error('Hata oluştu'); }
  };

  const handleDelete = async () => {
    if (!confirm(`"${customer.company_name}" kalıcı olarak silinecek. Emin misiniz?`)) return;
    try {
      await crmApi.deleteCustomer(id);
      toast.success('Müşteri silindi');
      navigate('/customers');
    } catch {
      toast.error('Silme hatası');
    }
  };

  if (!customer) return <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--text-muted)' }}>Yükleniyor...</div>;

  const scoreColor = customer.potential_score >= 75 ? '#10b981' : customer.potential_score >= 55 ? '#2b7de9' : customer.potential_score >= 35 ? '#f59e0b' : '#ef4444';
  const scorePercent = Math.min(100, customer.potential_score);
  const circumference = 2 * Math.PI * 40;
  const strokeDashoffset = circumference - (scorePercent / 100) * circumference;

  return (
    <div className="animate-in">
      <button className="btn btn-secondary mb-6" onClick={() => navigate('/customers')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <FiArrowLeft size={16} /> Müşteri listesi
      </button>

      <div className="cd-main-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)', gap: '1.5rem' }}>
        {/* Main Info */}
        <div className="card">
          <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: '1.5rem', fontWeight: 800 }}>{customer.company_name}</h2>
              <p className="text-muted" style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                <FiMapPin size={14} /> {customer.city}{customer.district ? ` / ${customer.district}` : ''}
                {/* Dijital KVKK & İYS Hızlı Durum Rozetleri */}
                <button
                  type="button"
                  onClick={async () => {
                    const next = customer.kvkk_consent === 'approved' ? 'pending' : 'approved';
                    try {
                      const res = await crmApi.updateCustomer(id, { kvkk_consent: next, kvkk_consent_source: 'field_visit' });
                      setCustomer(res.data);
                      toast.success(next === 'approved' ? 'KVKK onayı kaydedildi' : 'KVKK durumu bekliyor olarak güncellendi');
                    } catch { toast.error('Güncellenemedi'); }
                  }}
                  title={customer.kvkk_consent_at ? `Son kayıt: ${new Date(customer.kvkk_consent_at).toLocaleString('tr-TR')} (${customer.kvkk_consent_source || 'manuel'}) — Tıklayarak değiştir` : 'Tıklayarak KVKK onay durumunu değiştir'}
                  style={{
                    marginLeft: 6, padding: '2px 8px', borderRadius: 99, fontSize: '11px', fontWeight: 800, cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    background: customer.kvkk_consent === 'approved' ? 'rgba(16, 185, 129, 0.18)' : 'rgba(148, 163, 184, 0.15)',
                    color: customer.kvkk_consent === 'approved' ? '#34d399' : '#cbd5e1',
                    border: `1px solid ${customer.kvkk_consent === 'approved' ? 'rgba(16, 185, 129, 0.45)' : 'rgba(148, 163, 184, 0.3)'}`
                  }}
                >
                  <FiShield size={11} /> KVKK: {customer.kvkk_consent === 'approved' ? 'Onaylı ✓' : 'Bekliyor'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const cur = customer.iys_consent || 'pending';
                    const next = cur === 'pending' ? 'approved' : cur === 'approved' ? 'rejected' : 'pending';
                    try {
                      const res = await crmApi.updateCustomer(id, { iys_consent: next });
                      setCustomer(res.data);
                      toast.success(`Ticari ileti (İYS): ${next === 'approved' ? 'İzin Var' : next === 'rejected' ? 'İzin Yok' : 'Belli Değil'}`);
                    } catch { toast.error('Güncellenemedi'); }
                  }}
                  title="Tıklayarak Ticari Elektronik İleti (İYS) izin durumunu değiştir (Bekliyor → İzin Var → İzin Yok)"
                  style={{
                    padding: '2px 8px', borderRadius: 99, fontSize: '11px', fontWeight: 800, cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    background: customer.iys_consent === 'approved'
                      ? 'rgba(16, 185, 129, 0.18)'
                      : customer.iys_consent === 'rejected'
                        ? 'rgba(239, 68, 68, 0.2)'
                        : 'rgba(148, 163, 184, 0.15)',
                    color: customer.iys_consent === 'approved'
                      ? '#34d399'
                      : customer.iys_consent === 'rejected'
                        ? '#f87171'
                        : '#cbd5e1',
                    border: `1px solid ${customer.iys_consent === 'approved' ? 'rgba(16, 185, 129, 0.45)' : customer.iys_consent === 'rejected' ? 'rgba(239, 68, 68, 0.45)' : 'rgba(148, 163, 184, 0.3)'}`
                  }}
                >
                  İYS: {customer.iys_consent === 'approved' ? 'İzin Var ✓' : customer.iys_consent === 'rejected' ? 'İzin Yok ⚠️' : 'Belli Değil'}
                </button>
              </p>
            </div>
            <div className="flex gap-2 flex-wrap" style={{ minWidth: 0, maxWidth: '100%' }}>
              <button className="btn btn-primary btn-sm" onClick={openEditModal} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <FiEdit2 size={15} /> Düzenle
              </button>

              <button
                className="btn btn-sm"
                onClick={async () => {
                  const nextStage = !customer.pipeline_stage ? 'lead' :
                                    customer.pipeline_stage === 'lead' ? 'contact' :
                                    customer.pipeline_stage === 'contact' ? 'proposal' :
                                    customer.pipeline_stage === 'proposal' ? 'negotiation' : 'won';
                  try {
                    await crmApi.updateCustomer(id, { pipeline_stage: nextStage });
                    toast.success(`Pipeline aşaması güncellendi: ${({ lead: 'Lead', contact: 'İlk temas', proposal: 'Teklif', negotiation: 'Pazarlık', won: 'Kazanıldı', lost: 'Kaybedildi' })[nextStage] || nextStage}`);
                    crmApi.getCustomer(id).then(r => setCustomer(r.data));
                  } catch { toast.error('Güncellenemedi'); }
                }}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  background: customer.pipeline_stage ? 'rgba(217, 119, 6, 0.15)' : 'rgba(0, 75, 147, 0.2)',
                  color: customer.pipeline_stage ? '#fbbf24' : '#38bdf8',
                  border: `1px solid ${customer.pipeline_stage ? 'rgba(217, 119, 6, 0.4)' : 'rgba(0, 75, 147, 0.4)'}`,
                  fontWeight: 700
                }}
                title="Tıklayarak Pipeline aşamasını ilerletebilirsiniz"
              >
                <FiLayers size={14} /> {customer.pipeline_stage ? `Aşama: ${({ lead: 'Lead', contact: 'İlk temas', proposal: 'Teklif', negotiation: 'Pazarlık', won: 'Kazanıldı', lost: 'Kaybedildi' })[customer.pipeline_stage] || customer.pipeline_stage}` : '+ Pipeline\'a ekle'}
              </button>

              {customer.phone && (
                <a
                  href={`tel:${customer.phone}`}
                  data-customer-id={customer.id}
                  data-customer-name={customer.company_name}
                  className="btn btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#10b981', color: '#fff', textDecoration: 'none' }}
                >
                  <FiPhone size={14} /> Ara
                </a>
              )}

              <button className="btn btn-success btn-sm" onClick={() => setShowWhatsAppModal(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#25d366', borderColor: '#25d366' }}>
                <FiMessageSquare size={14} /> WhatsApp
              </button>

              <button
                className="btn btn-sm"
                onClick={() => navigate(`/proforma/quick?customer_id=${customer.id}`)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#004B93',
                  color: '#fff',
                  border: '1px solid #0284c7',
                  fontWeight: 700,
                  boxShadow: '0 2px 8px rgba(0, 75, 147, 0.4)'
                }}
                title="Bu müşteri için resmi proforma teklifi hazırla"
              >
                <FiFileText size={14} /> Proforma düzenle
              </button>

              <button
                className="btn btn-sm"
                onClick={() => setShowChassisMatcher(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#1e293b',
                  color: '#e2e8f0',
                  border: '1px solid #334155',
                  fontWeight: 600
                }}
                title="Şasi, kasa boyutları ve istiap hesaplayıcısını bu müşteri için aç"
              >
                <FiTruck size={14} /> Şasi & kasa seçici
              </button>

              <div className="vip-sector-box" style={{
                display: 'inline-flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                maxWidth: '100%',
                gap: 4,
                background: 'rgba(16, 185, 129, 0.08)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                borderRadius: 8,
                padding: '2px 4px'
              }}>
                <select className="vip-sector-select"
                  value={selectedVipSector}
                  onChange={(e) => setSelectedVipSector(e.target.value)}
                  style={{
                    background: '#0f172a',
                    color: '#a7f3d0',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    borderRadius: 6,
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '4px 6px',
                    outline: 'none',
                    cursor: 'pointer',
                    maxWidth: '100%',
                    minWidth: 0
                  }}
                  title="Müşteriye gidecek VIP portal linkinde hangi sektör araçlarının süzüleceğini seçin"
                >
                  <option value="auto">Otomatik ({({ all: 'Tümü', gida_frigo: 'Gıda & soğuk zincir', kargo_dagitim: 'Kargo, dağıtım & nakliye', insaat_malzeme: 'İnşaat, nalbur & sanayi', tarim_yem: 'Tarım, yem & tonajlı yük', oto_kurtarma: 'Oto kurtarma & yol yardım', hafriyat_santiye: 'Hafriyat & şantiye', agir_nakliye: 'Uzun yol & çekici' })[detectCustomerSectorKey(customer)] || detectCustomerSectorKey(customer)})</option>
                  <option value="all">Tüm iş kolları</option>
                  <option value="gida_frigo">Gıda & soğuk zincir</option>
                  <option value="kargo_dagitim">Kargo, dağıtım & nakliye</option>
                  <option value="insaat_malzeme">İnşaat, nalbur & sanayi</option>
                  <option value="tarim_yem">Tarım, yem & tonajlı yük</option>
                  <option value="oto_kurtarma">Oto kurtarma & yol yardım</option>
                  <option value="hafriyat_santiye">Hafriyat & şantiye</option>
                  <option value="agir_nakliye">Uzun yol & çekici</option>
                </select>

                <button
                  className="btn btn-sm"
                  onClick={handleSharePersonalizedWhatsApp}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    background: 'rgba(16, 185, 129, 0.22)',
                    color: '#10b981',
                    border: '1px solid rgba(16, 185, 129, 0.45)',
                    fontWeight: 700
                  }}
                  title="Müşterinin sektörüne göre filtrelenmiş VIP Portal linkini WhatsApp'tan gönder"
                >
                  <FiMessageSquare size={14} />  Sektöre özel VIP link
                </button>

                <button
                  className="btn btn-sm"
                  onClick={handleCopyPersonalizedLink}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    background: 'rgba(255, 255, 255, 0.05)',
                    color: '#cbd5e1',
                    border: '1px solid #334155'
                  }}
                  title="Müşteriye özel sektör filtreli VIP bağlantıyı panoya kopyala"
                >
                  <FiCopy size={13} /> Kopyala
                </button>
              </div>

              <button
                className="btn btn-sm"
                onClick={() => { setAttachmentCategory('fleet_photo'); setShowAttachments(true); }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.3)' }}
                title="Müşteri ve filo araçlarının fotoğrafını çek veya yükle"
              >
                <FiCamera size={14} /> Fotoğraf ({attachments.length})
              </button>

              <button
                className="btn btn-sm"
                onClick={() => setShowTradeIn(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(217, 119, 6, 0.12)', color: '#fbbf24', border: '1px solid rgba(217, 119, 6, 0.3)' }}
                title="Takas ve 2. el ekspertiz değerlendirmeleri"
              >
                <FiRepeat size={14} /> Takas ({tradeIns.length})
              </button>

              <a
                href={
                  customer.latitude && customer.longitude 
                    ? `https://maps.apple.com/?daddr=${customer.latitude},${customer.longitude}&dirflg=d` 
                    : `https://maps.apple.com/?daddr=${encodeURIComponent([customer.address, customer.district, customer.city].filter(Boolean).join(' ') || customer.company_name)}&dirflg=d`
                }
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(139, 92, 246, 0.12)', color: '#c084fc', border: '1px solid rgba(139, 92, 246, 0.3)', textDecoration: 'none' }}
                title="Haritalar ile yol tarifi başlat"
              >
                <FiNavigation size={14} /> Yol tarifi
              </a>

              <button className="btn btn-sm" onClick={handleDelete}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: '1px solid #ef4444', color: '#ef4444' }}
                onMouseEnter={e => { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = '#fff'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#ef4444'; }}>
                <FiTrash2 size={14} /> Sil
              </button>
            </div>
          </div>

          {/* Pipeline Stage */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
            {[
              { key: 'lead', label: 'Lead', color: '#38bdf8', icon: FiTarget },
              { key: 'contact', label: 'İlk temas', color: '#60a5fa', icon: FiPhoneCall },
              { key: 'proposal', label: 'Teklif', color: '#fbbf24', icon: FiFileText },
              { key: 'negotiation', label: 'Pazarlık', color: '#fb923c', icon: FiTrendingUp },
              { key: 'won', label: 'Kazanıldı', color: '#34d399', icon: FiCheckCircle },
              { key: 'lost', label: 'Kaybedildi', color: '#cbd5e1', icon: FiArchive },
            ].map(s => {
              const active = (customer.pipeline_stage || 'lead') === s.key;
              const StageIcon = s.icon;
              return (
                <button key={s.key} onClick={async () => {
                  try {
                    const res = await crmApi.updateCustomer(id, { pipeline_stage: s.key });
                    setCustomer(res.data);
                    toast.success(`Aşama: ${s.label}`);
                  } catch { toast.error('Aşama güncellenemedi'); }
                }}
                  style={{
                    padding: '5px 12px', borderRadius: 6, fontSize: '12px', fontWeight: 700, cursor: 'pointer',
                    border: `1px solid ${s.color}`, transition: 'all 0.15s',
                    background: active ? s.color : 'rgba(255, 255, 255, 0.05)',
                    color: active ? '#0f172a' : s.color,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5
                  }}
                >
                  <StageIcon size={12} />
                  {s.label}
                </button>
              );
            })}
          </div>

          {/* Kazanıldı Sonrası Mini Teslimat & Üstyapıcı Takibi */}
          {customer.pipeline_stage === 'won' && (() => {
            const dSteps = [
              { key: 'contract', label: '1. Kapora & Sözleşme' },
              { key: 'chassis_allocated', label: '2. Şasi Ayrıldı' },
              { key: 'bodybuilder', label: '3. Üstyapıcıda' },
              { key: 'invoiced', label: '4. Fatura & ARTES' },
              { key: 'delivered', label: '5. Teslim Edildi' },
            ];
            const curKey = customer.delivery_stage || 'contract';
            const curIdx = Math.max(0, dSteps.findIndex(x => x.key === curKey));
            return (
              <div style={{
                marginBottom: 16, padding: '12px 14px', borderRadius: 10,
                background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(52, 211, 153, 0.35)',
                display: 'flex', flexDirection: 'column', gap: 10
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontSize: '13px', fontWeight: 800, color: '#6ee7b7' }}>
                    🚚 Satış Sonrası Teslimat & Üstyapı Takibi — Aktif Aşama: {dSteps[curIdx]?.label}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {dSteps.map((ds, idx) => {
                    const done = idx <= curIdx;
                    return (
                      <button
                        key={ds.key}
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await crmApi.updateCustomer(id, { delivery_stage: ds.key });
                            setCustomer(res.data);
                            toast.success(`Teslimat aşaması: ${ds.label}`);
                          } catch { toast.error('Güncellenemedi'); }
                        }}
                        style={{
                          padding: '5px 11px', borderRadius: 6, fontSize: '11.5px', fontWeight: 800, cursor: 'pointer',
                          border: done ? '1px solid #10b981' : '1px solid rgba(148, 163, 184, 0.3)',
                          background: done ? '#10b981' : 'rgba(15, 23, 42, 0.6)',
                          color: done ? '#052e16' : '#cbd5e1'
                        }}
                      >
                        {ds.label}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                  <input
                    className="form-input"
                    placeholder="Üstyapıcı & Kasa (örn: Özdemir Damper)"
                    defaultValue={customer.delivery_bodybuilder || ''}
                    onBlur={async e => {
                      const val = e.target.value.trim() || null;
                      if (val !== (customer.delivery_bodybuilder || null)) {
                        try {
                          const res = await crmApi.updateCustomer(id, { delivery_bodybuilder: val });
                          setCustomer(res.data);
                          toast.success('Üstyapıcı bilgisi kaydedildi');
                        } catch {}
                      }
                    }}
                    style={{ fontSize: '12px', padding: '6px 9px' }}
                  />
                  <input
                    className="form-input"
                    placeholder="Ayrılan Şasi No (ZCF...)"
                    defaultValue={customer.delivery_chassis_no || ''}
                    onBlur={async e => {
                      const val = e.target.value.trim() || null;
                      if (val !== (customer.delivery_chassis_no || null)) {
                        try {
                          const res = await crmApi.updateCustomer(id, { delivery_chassis_no: val });
                          setCustomer(res.data);
                          toast.success('Teslimat şasi numarası kaydedildi');
                        } catch {}
                      }
                    }}
                    style={{ fontSize: '12px', padding: '6px 9px', fontFamily: 'monospace' }}
                  />
                  <input
                    type="date"
                    className="form-input"
                    defaultValue={customer.delivery_eta || ''}
                    onBlur={async e => {
                      const val = e.target.value || null;
                      if (val !== (customer.delivery_eta || null)) {
                        try {
                          const res = await crmApi.updateCustomer(id, { delivery_eta: val });
                          setCustomer(res.data);
                          toast.success('Planlanan teslim tarihi kaydedildi');
                        } catch {}
                      }
                    }}
                    style={{ fontSize: '12px', padding: '6px 9px' }}
                  />
                </div>
              </div>
            );
          })()}

          {/* Müşteri Segmenti (1-Tıkla Değiştir) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 20, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#e2e8f0', marginRight: 4, letterSpacing: 0.5 }}>
              Segment:
            </span>
            {[
              { key: 'A', label: 'A-Segment (öncelikli)', color: '#f87171' },
              { key: 'B', label: 'B-Segment (aktif)', color: '#60a5fa' },
              { key: 'C', label: 'C-Segment (standart)', color: '#fbbf24' },
              { key: 'D', label: 'D-Segment (düşük)', color: '#e2e8f0' },
              { key: null, label: 'Belirlenmedi', color: '#cbd5e1' }
            ].map(seg => {
              const active = customer.segment === seg.key || (!customer.segment && seg.key === null);
              return (
                <button
                  key={seg.key || 'none'}
                  onClick={async () => {
                    try {
                      await crmApi.updateCustomer(id, { segment: seg.key });
                      setCustomer(prev => ({ ...prev, segment: seg.key }));
                      toast.success(seg.key ? `Müşteri Segmenti: ${seg.key} olarak güncellendi` : 'Segment kaldırıldı (belirlenmedi)');
                    } catch {
                      toast.error('Segment güncellenemedi');
                    }
                  }}
                  style={{
                    padding: '4px 12px',
                    borderRadius: 12,
                    fontSize: '12px',
                    fontWeight: active ? 800 : 600,
                    cursor: 'pointer',
                    border: `1.5px solid ${active ? seg.color : 'rgba(255, 255, 255, 0.22)'}`,
                    background: active ? (seg.key === null ? 'rgba(148, 163, 184, 0.28)' : `${seg.color}28`) : 'rgba(255, 255, 255, 0.04)',
                    color: active ? '#ffffff' : '#e2e8f0',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {seg.label}
                </button>
              );
            })}
          </div>

          {/* WhatsApp Kampanya İletim & Okunma Rozeti */}
          {customer.pipeline_note && customer.pipeline_note.includes('Okundu') && (
            <div style={{
              margin: '0 0 20px 0',
              padding: '12px 16px',
              borderRadius: 8,
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12), rgba(6, 78, 59, 0.2))',
              border: '1.5px solid rgba(16, 185, 129, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{
                  background: '#10b981',
                  color: '#fff',
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: 6,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4
                }}>
                 Kampanya okundu
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '14px', color: '#10b981' }}>
                    {customer.pipeline_note}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    Satış Sorumlusu Can Murat tarafından WhatsApp üzerinden Kuveyt Türk 6 Ay Ödemesiz Bayi Katkılı resmi taksit tablosu iletildi ve müşteri tarafından çift tık ile okundu.
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <a
                  href="/campaigns/kuveyt_turk_daily_6ay.png"
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-xs btn-secondary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#10b981', borderColor: '#10b981' }}
                >
                  <FiEye size={12} /> İletilen tabloyu gör
                </a>
              </div>
            </div>
          )}

          <div className="form-row" style={{ gap: '2rem' }}>
            <div>
              <div className="text-xs text-muted mb-4" style={{ letterSpacing: 1 }}>İletişim</div>
              <p className="text-sm mb-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FiPhone size={14} style={{ color: '#25d366' }} title="Cep telefonu" /> 
                {customer.phone ? (
                  <a
                    href={`tel:${customer.phone}`}
                    data-customer-id={customer.id}
                    data-customer-name={customer.company_name}
                    style={{ color: '#38bdf8', fontWeight: 700, textDecoration: 'underline' }}
                  >
                    {customer.phone}
                  </a>
                ) : '—'}
                {customer.phone && <span className="badge badge-success" style={{ fontSize: '11px', padding: '1px 6px' }}>Cep / WhatsApp</span>}
              </p>
              {customer.landline_phone && (
                <p className="text-sm mb-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FiPhone size={14} style={{ color: '#38bdf8' }} title="Sabit Hat" />
                  <a
                    href={`tel:${customer.landline_phone}`}
                    style={{ color: '#94a3b8', fontWeight: 600, textDecoration: 'underline' }}
                  >
                    {customer.landline_phone}
                  </a>
                  <span className="badge badge-secondary" style={{ fontSize: '11px', padding: '1px 6px' }}>Sabit hat</span>
                </p>
              )}
              <p className="text-sm mb-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiMail size={14} style={{ color: 'var(--accent-amber)' }} /> {customer.email || '—'}</p>
              <p className="text-sm mb-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiGlobe size={14} style={{ color: 'var(--accent-green)' }} /> {customer.website || '—'}</p>
              <p className="text-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <FiMapPin size={14} style={{ color: 'var(--accent-purple)' }} /> 
                {customer.address || customer.city ? (
                  <a
                    href={
                      customer.latitude && customer.longitude 
                        ? `https://maps.apple.com/?daddr=${customer.latitude},${customer.longitude}&dirflg=d` 
                        : `https://maps.apple.com/?daddr=${encodeURIComponent([customer.address, customer.district, customer.city].filter(Boolean).join(' ') || customer.company_name)}&dirflg=d`
                    }
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: '#c084fc', textDecoration: 'underline' }}
                    title="Apple/Google haritalarda aç"
                  >
                    {[customer.address, customer.district, customer.city].filter(Boolean).join(' / ') || 'Haritada aç'} 
                  </a>
                ) : '—'}
              </p>
            </div>
            <div>
              <div className="text-xs text-muted mb-4" style={{ letterSpacing: 1 }}>İş bilgileri</div>
              <p className="text-sm mb-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiBriefcase size={14} style={{ color: 'var(--accent-blue-light)' }} /> Sektör: {customer.sector || '—'}</p>
              <p className="text-sm mb-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiHash size={14} style={{ color: 'var(--accent-amber)' }} /> Vergi dairesi: {customer.vergi_dairesi || '—'}</p>
              <p className="text-sm mb-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiHash size={14} style={{ color: 'var(--accent-amber)' }} /> Vergi no: {customer.tax_number || '—'}</p>
              <p className="text-sm mb-4" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiTruck size={14} style={{ color: 'var(--accent-green)' }} /> Mevcut filo: {customer.current_fleet || '—'}</p>
              <p className="text-sm" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiLayers size={14} style={{ color: 'var(--accent-purple)' }} /> Filo büyüklüğü: {customer.estimated_fleet_size || '—'}</p>
            </div>
          </div>

          {/* ── İLGİLENDİĞİ ARAÇLAR & TALEP BİLGİSİ (HIZLI ERİŞİM) ── */}
          <div style={{
            marginTop: '1.25rem',
            padding: '1rem 1.15rem',
            borderRadius: 'var(--radius-md)',
            background: 'linear-gradient(135deg, rgba(30, 58, 138, 0.18), rgba(15, 23, 42, 0.4))',
            border: '1px solid rgba(59, 130, 246, 0.35)',
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.15)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '13px', letterSpacing: 1, fontWeight: 700, color: '#60a5fa' }}>
                <FiTruck size={17} /> İlgilenebileceği / talep ettiği araç(lar)
              </div>
              <button
                type="button"
                className="btn btn-xs btn-primary"
                onClick={() => { setEditingInterest(null); setShowVehicleModal(true); }}
                style={{ fontSize: '0.75rem', padding: '4px 10px', display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
              >
                <FiPlus size={13} /> {vehicleInterests.length > 0 ? '+ Farklı araç ekle' : 'İlgilendiği aracı seç'}
              </button>
            </div>

            {vehicleInterests.length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {vehicleInterests.map(inter => {
                  const v = inter.vehicle;
                  const vTitle = v?.display_title || `${v?.vehicle_group || 'IVECO'} ${v?.model_code || ''}`;
                  const isHeavy = v?.vehicle_group === 'S-Way' || v?.vehicle_group === 'T-Way' || v?.vehicle_group === 'X-Way';
                  const isMed = v?.vehicle_group === 'Eurocargo';
                  const icon = isHeavy ? '' : isMed ? '' : '';
                  
                  const levelConfig = {
                    purchase_ready: { bg: 'rgba(239, 68, 68, 0.2)', border: '#ef4444', text: '#f87171', label: 'Satın alma' },
                    high: { bg: 'rgba(249, 115, 22, 0.2)', border: '#f97316', text: '#fb923c', label: 'Yüksek ilgi' },
                    medium: { bg: 'rgba(245, 158, 11, 0.2)', border: '#f59e0b', text: '#fbbf24', label: 'Orta ilgi' },
                    low: { bg: 'rgba(59, 130, 246, 0.2)', border: '#3b82f6', text: '#60a5fa', label: 'Düşük ilgi' },
                    very_low: { bg: 'rgba(100, 116, 139, 0.2)', border: '#64748b', text: '#94a3b8', label: 'Çok düşük' }
                  }[inter.interest_level] || { bg: 'rgba(59, 130, 246, 0.2)', border: '#3b82f6', text: '#60a5fa', label: inter.interest_level };

                  const tfLabels = {
                    immediate: 'Hemen (hazır)',
                    '0_30_days': '0–30 Gün',
                    '1_3_months': '1–3 Ay',
                    '3_6_months': '3–6 Ay',
                    '6_12_months': '6–12 Ay',
                    unknown: 'Belirsiz'
                  };
                  const tfText = tfLabels[inter.purchase_timeframe] || inter.purchase_timeframe;

                  return (
                    <div
                      key={inter.id}
                      onClick={() => { setEditingInterest(inter); setShowVehicleModal(true); }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 12,
                        background: 'var(--bg-input)',
                        border: '1px solid rgba(59, 130, 246, 0.35)',
                        borderRadius: 8,
                        padding: '8px 14px',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
                      }}
                      title="Değiştirmek veya detayları düzenlemek için tıklayın"
                      onMouseEnter={e => { e.currentTarget.style.borderColor = '#3b82f6'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
                      onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(59, 130, 246, 0.35)'; e.currentTarget.style.transform = 'none'; }}
                    >
                      <span style={{ fontSize: '24px' }}>{icon}</span>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '14px', color: 'var(--text-heading)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>{vTitle}</span>
                          {inter.estimated_quantity > 1 && (
                            <span style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', padding: '1px 6px', borderRadius: 4, fontSize: '12px', fontWeight: 700 }}>
                              {inter.estimated_quantity} Adet
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                          <span style={{
                            fontSize: '11px',
                            padding: '1px 7px',
                            borderRadius: 4,
                            fontWeight: 700,
                            background: levelConfig.bg,
                            color: levelConfig.text,
                            border: `1px solid ${levelConfig.border}`
                          }}>
                            {levelConfig.label}
                          </span>
                          {tfText && tfText !== 'Belirsiz' && (
                            <span style={{ fontSize: '12px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                              {tfText}
                            </span>
                          )}
                          {inter.has_active_campaign && (
                            <span style={{ fontSize: '11px', color: '#f87171', fontWeight: 700 }}>
                              Kampanyalı
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ marginLeft: 6, color: '#3b82f6', display: 'flex', alignItems: 'center', gap: 3, fontSize: '0.75rem', fontWeight: 600 }}>
                        <FiEdit2 size={13} /> Düzenle
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'rgba(255, 255, 255, 0.02)',
                padding: '10px 14px',
                borderRadius: 8,
                border: '1px dashed rgba(59, 130, 246, 0.4)',
                fontSize: '14px',
                color: 'var(--text-muted)',
                flexWrap: 'wrap',
                gap: 10
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  
                  <span>Bu müşterinin ilgilendiği araç henüz seçilmemiş. Hemen bir araç seçerek satış fırsatını başlatabilirsiniz.</span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => { setEditingInterest(null); setShowVehicleModal(true); }}
                  style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}
                >
                  <FiPlus size={14} />  İlgilenebileceği aracı seç
                </button>
              </div>
            )}
          </div>

          {customer.sales_notes && (
            <div className="mt-6" style={{ background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', padding: '1rem', borderLeft: `3px solid ${scoreColor}` }}>
              <div className="text-xs text-muted mb-4" style={{ letterSpacing: 1 }}>Satış notları</div>
              <p className="text-sm">{customer.sales_notes}</p>
            </div>
          )}
        </div>

        {/* Side Panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Animated Score Ring */}
          <div className="card" style={{ textAlign: 'center', padding: '1.5rem' }}>
            <div className="text-xs text-muted" style={{ letterSpacing: 1, marginBottom: '1rem' }}>Potansiyel skor</div>
            <div style={{ position: 'relative', width: 100, height: 100, margin: '0 auto' }}>
              <svg width="100" height="100" style={{ transform: 'rotate(-90deg)' }}>
                <circle cx="50" cy="50" r="40" stroke="var(--border-color)" strokeWidth="8" fill="none" />
                <circle cx="50" cy="50" r="40" stroke={scoreColor} strokeWidth="8" fill="none"
                  strokeDasharray={circumference} strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round" style={{ transition: 'stroke-dashoffset 1s ease-out' }} />
              </svg>
              <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', fontSize: '1.5rem', fontWeight: 800, color: scoreColor }}>
                {customer.potential_score}
              </div>
            </div>
            <div className="score-bar mt-4">
              <div className={`score-bar-fill ${customer.potential_score >= 75 ? 'very-high' : customer.potential_score >= 55 ? 'high' : customer.potential_score >= 35 ? 'medium' : 'low'}`}
                style={{ width: `${customer.potential_score}%` }} />
            </div>
          </div>

          {/* Meta Info */}
          <div className="card">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted">Segment</span>
                <span
                  className={`badge ${customer.segment === 'A' ? 'badge-green' : customer.segment === 'B' ? 'badge-blue' : customer.segment === 'C' ? 'badge-amber' : customer.segment === 'D' ? 'badge-red' : ''}`}
                  style={!customer.segment ? { background: 'rgba(148, 163, 184, 0.12)', color: '#94a3b8' } : undefined}
                >
                  {customer.segment ? `${customer.segment}-Segment` : 'Belirlenmedi'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted">Öncelik skoru</span>
                <span className="badge" style={{
                  background: customer.priority_score >= 70 ? 'rgba(239, 68, 68, 0.12)' : customer.priority_score >= 40 ? 'rgba(245, 158, 11, 0.12)' : 'rgba(156, 163, 175, 0.12)',
                  color: customer.priority_score >= 70 ? '#f87171' : customer.priority_score >= 40 ? '#fbbf24' : '#9ca3af',
                  border: `1px solid ${customer.priority_score >= 70 ? 'rgba(239, 68, 68, 0.25)' : customer.priority_score >= 40 ? 'rgba(245, 158, 11, 0.25)' : 'rgba(156, 163, 175, 0.25)'}`,
                  fontWeight: 700
                }}>{customer.priority_score || 0}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted">Kaynak</span>
                <span className="badge badge-blue" title={customer.source}>{sourceLabel(customer.source)}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm text-muted">Son görüşme</span>
                <span className="text-sm">{customer.last_contact_date || '—'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted">Kayıt tarihi</span>
                <span className="text-sm">{new Date(customer.created_at).toLocaleDateString('tr-TR')}</span>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="card">
            <div className="text-xs text-muted mb-4" style={{ letterSpacing: 1 }}>Hızlı işlemler</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              <button
                className="btn btn-primary btn-sm w-full"
                onClick={() => { setEditingInterest(null); setShowVehicleModal(true); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  justifyContent: 'center',
                  background: 'linear-gradient(135deg, #1d4ed8, #3b82f6)',
                  borderColor: '#3b82f6',
                  fontWeight: 700,
                  boxShadow: '0 2px 6px rgba(59, 130, 246, 0.3)'
                }}
              >
                <FiTruck size={15} />  İlgilendiği aracı seç / yönet
              </button>
              <button className="btn btn-primary btn-sm w-full" onClick={() => setShowCallModal(true)} style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                <FiPhone size={14} />  Arama kaydı ekle
              </button>
              <button className="btn btn-success btn-sm w-full" onClick={() => setShowWhatsAppModal(true)} style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center', background: '#25d366', borderColor: '#25d366' }}>
                <FiMessageSquare size={14} />  WhatsApp gönder
              </button>
              <button className="btn btn-secondary btn-sm w-full" onClick={() => startVisit(customer.id, customer.company_name)} style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                <FiMapPin size={14} /> Ziyaret başlat
              </button>
              <button className="btn btn-secondary btn-sm w-full" onClick={openEditModal} style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                <FiEdit2 size={14} /> Bilgileri düzenle
              </button>
              <button
                className="btn btn-sm w-full"
                onClick={() => { setAttachmentCategory('fleet_photo'); setShowAttachments(true); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  justifyContent: 'center',
                  background: 'rgba(59, 130, 246, 0.12)',
                  color: '#60a5fa',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                  fontWeight: 600
                }}
              >
                <FiCamera size={14} /> Fotoğraf & Evrak Galerisi ({attachments.length})
              </button>
              <button
                className="btn btn-sm w-full"
                onClick={() => setShowTradeIn(true)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  justifyContent: 'center',
                  background: 'rgba(245, 158, 11, 0.12)',
                  color: '#fbbf24',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  fontWeight: 600
                }}
              >
                <FiRepeat size={14} /> Takas / 2. El Ekspertiz ({tradeIns.length})
              </button>
              <button className="btn btn-secondary btn-sm w-full" onClick={() => navigate(`/customers/${customer.id}/proforma/new`)} style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
                <FiFileText size={14} /> Proforma fatura hazırla
              </button>
            </div>
          </div>

        </div>
      </div>

      {/* ── İLETİŞİM & KONUŞMA GEÇMİŞİ (ARAMALAR + WHATSAPP) ── */}
      <div className="card mt-6">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <FiPhone size={18} style={{ color: '#3b82f6' }} /> İletişim & konuşma geçmişi
            </h3>
            <span className="badge badge-blue" style={{ fontSize: '0.75rem' }}>
              {communications.length} Kayıt
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div className="flex gap-1" style={{ background: 'var(--bg-input)', padding: '2px 4px', borderRadius: 8 }}>
              <button
                type="button"
                className={`btn btn-xs ${commFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setCommFilter('all')}
                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
              >
                Tümü
              </button>
              <button
                type="button"
                className={`btn btn-xs ${commFilter === 'call' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setCommFilter('call')}
                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
              >
                Aramalar ({communications.filter(c => c.item_type === 'call').length})
              </button>
              <button
                type="button"
                className={`btn btn-xs ${commFilter === 'whatsapp' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setCommFilter('whatsapp')}
                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
              >
                WhatsApp ({communications.filter(c => c.item_type === 'whatsapp').length})
              </button>
              <button
                type="button"
                className={`btn btn-xs ${commFilter === 'visit' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setCommFilter('visit')}
                style={{ padding: '4px 10px', fontSize: '0.75rem' }}
              >
                Ziyaretler ({communications.filter(c => c.item_type === 'visit').length})
              </button>
            </div>

            <button
              className="btn btn-primary btn-sm"
              onClick={() => setShowCallModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <FiPhone size={13} /> Arama kaydet
            </button>
            <button
              className="btn btn-success btn-sm"
              onClick={() => setShowWhatsAppModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#25d366', borderColor: '#25d366' }}
            >
              <FiMessageSquare size={13} /> WhatsApp
            </button>
          </div>
        </div>

        {/* Timeline Items Stream */}
        {communications.filter(item => commFilter === 'all' || item.item_type === commFilter).length > 0 ? (
          <div className="interaction-timeline">
            {communications
              .filter(item => commFilter === 'all' || item.item_type === commFilter)
              .map((item, idx) => {
                const isCall = item.item_type === 'call';
                const isWA = item.item_type === 'whatsapp';
                const color = isCall ? '#3b82f6' : (isWA ? '#25d366' : '#10b981');
                const Icon = isCall ? FiPhone : (isWA ? FiMessageSquare : FiMapPin);

                return (
                  <div key={`${item.item_type}-${item.id}-${idx}`} className="timeline-item" style={{ animationDelay: `${idx * 50}ms` }}>
                    <div className="timeline-line" />
                    <div className="timeline-dot" style={{ background: color, boxShadow: `0 0 12px ${color}40` }}>
                      <Icon size={14} color="#fff" />
                    </div>

                    <div className="timeline-content" style={{
                      background: isWA ? (item.direction === 'outbound' ? 'rgba(37, 211, 102, 0.08)' : 'rgba(255, 255, 255, 0.04)') : 'var(--bg-input)',
                      borderLeft: `3px solid ${color}`,
                      borderRadius: 8,
                      padding: '0.85rem 1rem'
                    }}>
                      <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="badge" style={{ background: `${color}20`, color: color, border: `1px solid ${color}40`, fontWeight: 700 }}>
                            {item.title}
                          </span>
                          {isCall && item.outcome && (
                            <span className="badge badge-amber" style={{ fontSize: '12px' }}>
                              {item.outcome}
                            </span>
                          )}
                          {isWA && (
                            <>
                              <span className="badge" style={{ fontSize: '11px', background: item.direction === 'outbound' ? '#10b98125' : '#3b82f625', color: item.direction === 'outbound' ? '#10b981' : '#60a5fa' }}>
                                {item.direction === 'outbound' ? 'Giden ileti' : 'Gelen yanıt'}
                              </span>
                              {item.status === 'read' && (
                                <span className="badge" style={{ fontSize: '11px', background: '#dcfce7', color: '#166534', fontWeight: 800 }}>
                                 Okundu
                                </span>
                              )}
                            </>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {item.actor_name && (
                            <span className="text-xs text-muted" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <FiUser size={11} /> {item.actor_name}
                            </span>
                          )}
                          <span className="text-xs text-muted">
                            {new Date(item.timestamp).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>

                      {item.summary && (
                        <p className="text-sm" style={{ margin: 0, color: 'var(--text-primary)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                          {item.summary}
                        </p>
                      )}

                      {item.media_url && (
                        <div style={{ marginTop: 8 }}>
                          <a href={item.media_url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: '#10b981', textDecoration: 'none', background: 'rgba(16, 185, 129, 0.1)', padding: '4px 8px', borderRadius: 4, border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                            Eklenen kampanya görselini görüntüle 
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: '3rem 1rem' }}>
            <p>Seçili filtreye ait kayıtlı çağrı veya WhatsApp iletişimi bulunmuyor.</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowCallModal(true)}>+ Telefon görüşmesi ekle</button>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowWhatsAppModal(true)}>+ WhatsApp iletisi gönder</button>
            </div>
          </div>
        )}
      </div>

      {/* ── RESMİ PROFORMA & TEKLİF GEÇMİŞİ (HUBSPOT TAKİP ENTEGRASYONLU) ── */}
      <div className="card mt-6">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FiFileText size={18} style={{ color: '#38bdf8' }} />
            <h3 className="card-title" style={{ margin: 0 }}>Resmi teklif & proforma dosyaları</h3>
            <span className="badge" style={{ background: '#004B93', color: '#fff', fontSize: '12px', fontWeight: 800 }}>
              {proformas.length} Teklif
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                const cleanPhone = customer?.phone ? customer.phone.replace(/\D/g, '') : '';
                const recipientPhone = cleanPhone ? (cleanPhone.startsWith('90') ? cleanPhone : `90${cleanPhone.replace(/^0/, '')}`) : '';
                const catalogUrl = shortenPortalLink(`${getPublicOrigin()}/fiyat-listesi?cid=${customer.id}&company=${encodeURIComponent(customer.company_name || '')}&phone=${cleanPhone}&ref=muratonay`);
                const msg = `${customer?.company_name ? `Sayın ${customer.company_name} yetkilisi, merhaba.` : 'Merhaba,'}\n\nIVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. 2026 model Daily, Eurocargo ve S-Way fiyat listesi ile banka kredi seçenekleri aşağıdaki sayfada:\n\n${catalogUrl}\n\nStoktaki araçlar, teslim süreleri ve filo iskontosu için yazmanız yeterli.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`;
                const wp = recipientPhone
                  ? `https://api.whatsapp.com/send?phone=${recipientPhone}&text=${encodeURIComponent(msg)}`
                  : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
                window.open(wp, '_blank');
                toast.success('WhatsApp açıldı. Müşteriye 2026 Fiyat & Şasi Kataloğu iletiliyor.');
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600, borderColor: 'rgba(56, 189, 248, 0.4)', color: '#38bdf8' }}
              title="Müşteriye 2026 model fiyat ve şasi kataloğu linkini WhatsApp'tan gönder"
            >
              <FiShare2 size={13} /> 2026 fiyat kataloğu gönder
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigate(`/proforma/quick?customer_id=${customer.id}`)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, background: '#004B93', borderColor: '#0284c7' }}
            >
              <FiPlus size={14} /> Yeni proforma düzenle
            </button>
          </div>
        </div>

        {proformas.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {proformas.map(p => {
              const isViewed = p.tracking && p.tracking.view_count > 0;
              const trackingUrl = p.tracking ? `${getPublicOrigin()}/p/${p.tracking.token}` : null;

              return (
                <div 
                  key={p.id}
                  style={{
                    background: '#131b2e',
                    border: '1px solid #1e293b',
                    borderRadius: 8,
                    padding: '12px 16px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
                  }}
                >
                  {/* Sol Taraf: Model & Numara */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: 800, color: '#38bdf8', fontSize: '14px' }}>
                        {p.invoice_number}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>•</span>
                      <span style={{ fontSize: '12px', color: '#cbd5e1' }}>
                        {p.date}
                      </span>
                      {isViewed ? (
                        <span style={{
                          fontSize: '11px',
                          padding: '2px 8px',
                          borderRadius: 12,
                          fontWeight: 800,
                          background: 'rgba(5, 150, 105, 0.15)',
                          color: '#34d399',
                          border: '1px solid rgba(16, 185, 129, 0.35)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4
                        }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                          {p.tracking.view_count} Kez İncelendi
                        </span>
                      ) : (
                        <span style={{
                          fontSize: '11px',
                          padding: '2px 8px',
                          borderRadius: 12,
                          fontWeight: 600,
                          background: 'rgba(100, 116, 139, 0.15)',
                          color: '#94a3b8',
                          border: '1px solid #334155'
                        }}>
                          Henüz açılmadı
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#f8fafc', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <FiTruck size={14} style={{ color: '#0284c7' }} /> {p.vehicle_model}
                    </div>

                    <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 2 }}>
                      Anahtar Teslim: <strong style={{ color: '#34d399' }}>{Number(p.grand_total).toLocaleString('tr-TR')} TL</strong>
                      {p.color && ` • Renk: ${p.color}`}
                    </div>
                  </div>

                  {/* Sağ Taraf: Eylemler */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => navigate(`/proformas/${p.id}`)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '12px' }}
                    >
                      <FiExternalLink size={13} /> Detay & PDF
                    </button>

                    {trackingUrl && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          const cleanPhone = customer?.phone ? customer.phone.replace(/\D/g, '') : '';
                          const recipientPhone = cleanPhone ? (cleanPhone.startsWith('90') ? cleanPhone : `90${cleanPhone.replace(/^0/, '')}`) : '';
                          const msg = `${customer?.company_name ? `Sayın ${customer.company_name} yetkilisi, merhaba.` : 'Merhaba,'}\n\n${p.vehicle_model} için hazırladığım ${p.invoice_number} numaralı teklifi aşağıdaki bağlantıdan inceleyebilirsiniz:\n\n${trackingUrl}\n\nTeklifte anahtar teslim fiyat, peşin indirim, teknik bilgiler ve banka kredi ödeme planı yer alıyor. Sorunuz olursa yazabilirsiniz.\n\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31`;
                          const wp = recipientPhone
                            ? `https://api.whatsapp.com/send?phone=${recipientPhone}&text=${encodeURIComponent(msg)}`
                            : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
                          window.open(wp, '_blank');
                          toast.success('WhatsApp açıldı. Müşteri linki incelediğinde canlı bildirim alacaksınız.');
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          fontSize: '12px',
                          fontWeight: 700,
                          background: 'rgba(5, 150, 105, 0.15)',
                          color: '#10b981',
                          border: '1px solid rgba(16, 185, 129, 0.35)',
                          cursor: 'pointer'
                        }}
                        title="Akıllı takip linkini WhatsApp'tan gönder"
                      >
                        <FiShare2 size={13} /> Akıllı WhatsApp linki
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: '2rem 1rem' }}>
            <p>Bu müşteriye henüz kayıtlı resmi proforma veya teklif verilmedi.</p>
            <button
              className="btn btn-secondary btn-sm mt-3"
              onClick={() => navigate(`/proforma/quick?customer_id=${customer.id}`)}
            >
              + İlk proforma faturasını oluştur
            </button>
          </div>
        )}
      </div>

      {/* ── CONTACTS SECTION ── */}
      <div className="card mt-6">
        <div className="card-header">
          <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiUsers size={18} /> İrtibat kişileri</h3>
          <button className="btn btn-primary btn-sm" onClick={() => { setEditingContact(null); setContactForm({ contact_name: '', role: '', phone: '', email: '', notes: '', is_primary: false }); setShowAddContact(true); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FiPlus size={14} /> Kişi ekle
          </button>
        </div>
        {contacts.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: '0.75rem' }}>
            {contacts.map(c => {
              const roleColors = {
                'Patron': '#ef4444', 'Sahip': '#ef4444', 'Müdür': '#3b82f6', 'Yönetici': '#3b82f6',
                'Muhasebe': '#f59e0b', 'Şoför': '#10b981', 'Satış': '#8b5cf6', 'Pazarlama': '#8b5cf6',
                'Aile': '#f97316', 'Şef': '#06b6d4', 'Eleman': '#6b7280',
              };
              const roleColor = roleColors[c.role] || '#6b7280';
              return (
                <div key={c.id} style={{
                  background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', padding: '0.875rem',
                  borderLeft: `3px solid ${roleColor}`, display: 'flex', flexDirection: 'column', gap: 6,
                  transition: 'transform 0.15s, box-shadow 0.15s',
                }} onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)'; }}
                   onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}>
                  <div className="flex items-center justify-between">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <FiUser size={14} style={{ color: roleColor }} />
                      <span style={{ fontWeight: 700, fontSize: '14px' }}>{c.contact_name}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button onClick={() => openEditContact(c)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 2 }}>
                        <FiEdit2 size={13} />
                      </button>
                      <button onClick={() => deleteContact(c.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: 2 }}>
                        <FiTrash2 size={13} />
                      </button>
                    </div>
                  </div>
                  {c.role && <span className="badge" style={{ background: `${roleColor}20`, color: roleColor, border: `1px solid ${roleColor}40`, fontSize: '11px', padding: '2px 8px', width: 'fit-content' }}>{c.role}</span>}
                  {c.phone && <span className="text-sm" style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}><FiPhone size={12} /> {c.phone}</span>}
                  {c.email && <span className="text-sm" style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}><FiMail size={12} /> {c.email}</span>}
                  {c.notes && c.notes !== 'Rehberden otomatik aktarım' && <span className="text-xs text-muted">{c.notes}</span>}
                  {c.is_primary && <span className="badge badge-green" style={{ fontSize: '11px', width: 'fit-content' }}>Birincil</span>}
                </div>
              );
            })}
          </div>
        ) : <div className="empty-state"><p>Henüz irtibat kişisi yok</p></div>}
      </div>

      {/* ── PROFORMAS SECTION ── */}
      <div className="card mt-6">
        <div className="card-header">
          <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><FiFileText size={18} /> Proforma faturalar</h3>
          <button className="btn btn-primary btn-sm" onClick={() => navigate(`/customers/${customer.id}/proforma/new`)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FiPlus size={14} /> Yeni fatura
          </button>
        </div>
        {proformas.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: '0.75rem' }}>
            {proformas.map(p => (
              <div key={p.id} style={{
                background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', padding: '0.875rem',
                borderLeft: '3px solid var(--accent-blue)', display: 'flex', flexDirection: 'column', gap: 6,
                transition: 'transform 0.15s, box-shadow 0.15s', cursor: 'pointer'
              }} onClick={() => navigate(`/proformas/${p.id}`)}
                 onMouseEnter={e => { e.currentTarget.style.transform = 'translateY(-2px)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)'; }}
                 onMouseLeave={e => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}>
                <div className="flex items-center justify-between">
                  <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--accent-blue-light)' }}>{p.invoice_number}</span>
                  <span className="text-xs text-muted">{new Date(p.date).toLocaleDateString('tr-TR')}</span>
                </div>
                <div className="text-sm font-semibold" style={{ color: 'var(--text-heading)', marginTop: 4 }}>{p.vehicle_model}</div>
                <div className="flex justify-between items-center mt-2 pt-2" style={{ borderTop: '1px dashed var(--border-color)' }}>
                  <span className="text-xs text-muted">Genel toplam</span>
                  <span style={{ fontWeight: 700, fontSize: '16px', color: '#10b981' }}>{p.grand_total.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL</span>
                </div>
              </div>
            ))}
          </div>
        ) : <div className="empty-state"><p>Henüz proforma fatura oluşturulmamış</p></div>}
      </div>

      {/* ── ARAÇ İHTİYAÇLARI & SATIŞ FIRSATLARI MODÜLÜ ── */}
      <div className="card mt-6" style={{ border: '1px solid rgba(59, 130, 246, 0.25)', boxShadow: '0 4px 20px rgba(0, 0, 0, 0.25)' }}>
        <div className="card-header" style={{ background: 'linear-gradient(90deg, rgba(30, 58, 138, 0.25), rgba(15, 23, 42, 0.6))' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <FiTruck size={18} style={{ color: '#60a5fa' }} /> Araç ihtiyaçları (satış fırsatları)
            </h3>
            {vehicleInterests.length > 0 && (
              <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.2)', color: '#60a5fa', border: '1px solid #3b82f6' }}>
                {vehicleInterests.length} Araç İlgisi
              </span>
            )}
            {vehicleInterests.some(i => i.has_active_campaign) && (
              <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', border: '1px solid #ef4444', display: 'flex', alignItems: 'center', gap: 4 }}>
                Aktif kampanya fırsatı
              </span>
            )}
          </div>
          <button
            className="btn btn-primary btn-sm"
            onClick={() => { setEditingInterest(null); setShowVehicleModal(true); }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
          >
            <FiPlus size={14} /> + Araç ilgisi ekle
          </button>
        </div>

        {vehicleInterests.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))', gap: '1rem', padding: '1.25rem' }}>
            {vehicleInterests.map(inter => {
              const v = inter.vehicle;
              const vTitle = v?.display_title || `${v?.vehicle_group || 'IVECO'} ${v?.model_code || ''}`;
              
              const isHeavy = v?.vehicle_group === 'S-Way' || v?.vehicle_group === 'T-Way' || v?.vehicle_group === 'X-Way';
              const isMedium = v?.vehicle_group === 'Eurocargo';
              const vehIcon = isHeavy ? '' : isMedium ? '' : '';

              const levelStyles = {
                purchase_ready: { bg: 'rgba(239, 68, 68, 0.15)', border: '#ef4444', text: '#f87171', label: 'Satın alma aşamasında' },
                high: { bg: 'rgba(249, 115, 22, 0.15)', border: '#f97316', text: '#fb923c', label: 'Yüksek ilgi' },
                medium: { bg: 'rgba(245, 158, 11, 0.15)', border: '#f59e0b', text: '#fbbf24', label: 'Orta ilgi' },
                low: { bg: 'rgba(59, 130, 246, 0.15)', border: '#3b82f6', text: '#60a5fa', label: 'Düşük ilgi' },
                very_low: { bg: 'rgba(100, 116, 139, 0.15)', border: '#64748b', text: '#94a3b8', label: 'Çok düşük' }
              };
              const lStyle = levelStyles[inter.interest_level] || levelStyles.medium;

              const tfLabels = {
                immediate: 'Hemen (hazır)',
                '0_30_days': '0–30 Gün',
                '1_3_months': '1–3 Ay',
                '3_6_months': '3–6 Ay',
                '6_12_months': '6–12 Ay',
                unknown: 'Belirsiz'
              };
              const tfText = tfLabels[inter.purchase_timeframe] || inter.purchase_timeframe;

              return (
                <div key={inter.id} style={{
                  background: 'var(--bg-input)',
                  borderRadius: 12,
                  padding: '1.1rem',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderLeft: `4px solid ${lStyle.border}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  position: 'relative'
                }}>
                  <div className="flex items-center justify-between">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: '1.25rem' }}>{vehIcon}</span>
                      <span style={{ fontWeight: 800, fontSize: '1rem', color: '#f8fafc' }}>
                        {vTitle}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        onClick={() => { setEditingInterest(inter); setShowVehicleModal(true); }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}
                        title="Düzenle"
                      >
                        <FiEdit2 size={13} />
                      </button>
                      <button
                        onClick={() => handleDeleteInterest(inter.id)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: 4 }}
                        title="Sil"
                      >
                        <FiTrash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{
                      background: lStyle.bg, border: `1px solid ${lStyle.border}`,
                      color: lStyle.text, padding: '2px 8px', borderRadius: 4,
                      fontSize: '12px', fontWeight: 700
                    }}>
                      İlgi: {lStyle.label}
                    </span>
                    <span className="badge" style={{ background: 'rgba(255, 255, 255, 0.06)', color: 'var(--text-secondary)', fontSize: '12px' }}>
                      Alım: {tfText}
                    </span>
                    <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa', fontSize: '12px' }}>
                      Adet: {inter.estimated_quantity}
                    </span>
                    {inter.usage_type && (
                      <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#34d399', fontSize: '12px' }}>
                        {inter.usage_type}
                      </span>
                    )}
                  </div>

                  {inter.has_active_campaign && (
                    <div
                      onClick={() => navigate('/campaigns')}
                      style={{
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        borderRadius: 6,
                        padding: '6px 10px',
                        fontSize: '0.75rem',
                        color: '#f87171',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer'
                      }}
                      title="Kampanyaya git"
                    >
                      <span><strong>Aktif kampanya:</strong> {inter.active_campaign_title}</span>
                      <span style={{ textDecoration: 'underline', fontSize: '11px' }}>İncele </span>
                    </div>
                  )}

                  {inter.matching_stock_count > 0 && (
                    <div
                      style={{
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.3)',
                        borderRadius: 6,
                        padding: '6px 10px',
                        fontSize: '0.75rem',
                        color: '#34d399',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <span><strong>Stokta {inter.matching_stock_count} Araç Mevcut!</strong> (Hemen Teslim)</span>
                    </div>
                  )}

                  {inter.customer_note && (
                    <div style={{
                      fontSize: '0.75rem',
                      color: 'var(--text-muted)',
                      background: 'rgba(0, 0, 0, 0.2)',
                      padding: '6px 8px',
                      borderRadius: 6,
                      borderLeft: '2px solid #3b82f6'
                    }}>
                      {inter.customer_note}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, marginTop: 4, paddingTop: 8, borderTop: '1px dashed rgba(255, 255, 255, 0.08)' }}>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={() => handleCreateActivityFromInterest(inter)}
                      style={{ flex: 1, padding: '5px 8px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                    >
                      <FiPhone size={12} /> Aktivite oluştur
                    </button>
                    <button
                      className="btn btn-sm btn-secondary"
                      onClick={() => handleCreateProformaFromInterest(inter)}
                      style={{ flex: 1, padding: '5px 8px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}
                    >
                      <FiFileText size={12} /> Teklif hazırla
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: '2rem' }}>
            <p>Müşterinin henüz kayıtlı bir araç ihtiyacı veya ilgisi yok. <strong>+ Araç ilgisi ekle</strong> butonuna tıklayarak ilgilendiği aracı saniyeler içinde kaydedebilirsiniz.</p>
          </div>
        )}
      </div>

      {/* ── FLEET SECTION ── */}
      <div className="card mt-6">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <FiTruck size={18} style={{ color: '#10b981' }} /> Müşteri araç filosu
            </h3>
            {fleet.length > 0 && (
              <span className="badge badge-green" style={{ fontSize: '0.75rem' }}>{fleet.length} Araç Kayıtlı</span>
            )}
            {fleet.some(v => v.is_renewal_due) && (
              <span className="badge badge-amber" style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: 4 }}>
                <FiRefreshCw size={11} /> Yenileme fırsatı var
              </span>
            )}
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => { setEditingFleet(null); setShowAddFleet(true); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FiPlus size={14} /> Filoya araç ekle
          </button>
        </div>

        {fleet.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(300px, 100%), 1fr))', gap: '0.85rem' }}>
            {fleet.map(veh => {
              return (
                <div key={veh.id} style={{
                  background: 'var(--bg-input)',
                  borderRadius: 'var(--radius-md)',
                  padding: '1rem',
                  borderLeft: `4px solid ${veh.is_renewal_due ? '#f59e0b' : '#3b82f6'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  position: 'relative'
                }}>
                  <div className="flex items-center justify-between">
                    <div>
                      <span style={{ fontWeight: 800, fontSize: '16px', color: 'var(--text-heading)' }}>
                        {veh.brand} {veh.model}
                      </span>
                      {veh.plate_number && (
                        <span style={{ marginLeft: 8, background: '#1e293b', border: '1px solid #334155', color: '#f8fafc', padding: '2px 6px', borderRadius: 4, fontSize: '12px', fontWeight: 'bold' }}>
                          {veh.plate_number}
                        </span>
                      )}
                      {veh.chassis_no && (
                        <span style={{ marginLeft: 6, background: 'rgba(2, 132, 199, 0.15)', border: '1px solid rgba(56, 189, 248, 0.3)', color: '#7dd3fc', padding: '2px 6px', borderRadius: 4, fontSize: '11px', fontFamily: 'monospace' }}>
                          Şasi: {veh.chassis_no}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button onClick={() => openEditFleet(veh)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 3 }}>
                        <FiEdit2 size={13} />
                      </button>
                      <button onClick={() => handleDeleteFleet(veh.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: 3 }}>
                        <FiTrash2 size={13} />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap" style={{ fontSize: '12px' }}>
                    {veh.model_year && (
                      <span className="badge" style={{ background: 'rgba(255,255,255,0.06)', color: 'var(--text-secondary)' }}>
                        {veh.model_year} Model {veh.vehicle_age ? `(${veh.vehicle_age} Yaşında)` : ''}
                      </span>
                    )}
                    {veh.body_type && (
                      <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#60a5fa' }}>
                        {veh.body_type}
                      </span>
                    )}
                    {veh.fuel_type && (
                      <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#34d399' }}>
                        {veh.fuel_type}
                      </span>
                    )}
                  </div>

                  {veh.is_renewal_due && (
                    <div style={{
                      background: 'rgba(245, 158, 11, 0.12)',
                      border: '1px solid rgba(245, 158, 11, 0.3)',
                      borderRadius: 6,
                      padding: '6px 8px',
                      fontSize: '0.75rem',
                      color: '#fbbf24',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginTop: 2
                    }}>
                      <span><strong>Yenileme vakti:</strong> Araç {veh.vehicle_age} yaşında!</span>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => navigate(`/customers/${customer.id}/proforma/new`)}
                        style={{ padding: '2px 6px', fontSize: '11px', height: 'auto' }}
                      >
                        Teklif hazırla
                      </button>
                    </div>
                  )}

                  {veh.notes && (
                    <div className="text-xs text-muted" style={{ marginTop: 2, borderTop: '1px dashed var(--border-color)', paddingTop: 6 }}>
                      {veh.notes}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <p>Henüz müşterinin araç filosu işlenmemiş. Filodaki araçları ekleyerek akıllı yenileme takibini başlatabilirsiniz.</p>
          </div>
        )}
      </div>

      {/* ── REMINDERS SECTION ── */}
      <div className="card mt-6">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <FiBell size={18} style={{ color: '#f59e0b' }} /> Zaman zaman bilgilendirme ve takip hatırlatıcıları
            </h3>
            {reminders.filter(r => !r.is_completed).length > 0 && (
              <span className="badge badge-amber" style={{ fontSize: '0.75rem' }}>
                {reminders.filter(r => !r.is_completed).length} Aktif Hatırlatıcı
              </span>
            )}
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => { setEditingReminder(null); setShowAddReminder(true); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <FiPlus size={14} /> Hatırlatıcı ekle
          </button>
        </div>

        {reminders.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {reminders.map(rem => {
              const typeLabels = {
                filo_yenileme: { label: 'Filo Yenileme', color: '#f59e0b' },
                kampanya: { label: 'Kampanya bilgilendirme', color: '#3b82f6' },
                ziyaret: { label: 'Periyodik ziyaret / hatır sorma', color: '#10b981' },
                servis_kasko: { label: 'Servis / kasko', color: '#8b5cf6' },
                takip: { label: 'Genel takip', color: '#06b6d4' }
              };
              const typeCfg = typeLabels[rem.reminder_type] || typeLabels.takip;
              const isPast = new Date(rem.reminder_date) < new Date(new Date().toISOString().split('T')[0]);

              return (
                <div key={rem.id} style={{
                  background: rem.is_completed ? 'rgba(255,255,255,0.02)' : 'var(--bg-input)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.9rem',
                  borderLeft: `4px solid ${rem.is_completed ? '#10b981' : isPast ? '#ef4444' : typeCfg.color}`,
                  opacity: rem.is_completed ? 0.65 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap'
                }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 240 }}>
                    <button
                      onClick={() => handleToggleReminder(rem)}
                      style={{
                        background: rem.is_completed ? '#10b981' : 'transparent',
                        border: `2px solid ${rem.is_completed ? '#10b981' : 'var(--text-muted)'}`,
                        color: '#fff',
                        borderRadius: '50%',
                        width: 22,
                        height: 22,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        marginTop: 2,
                        flexShrink: 0
                      }}
                      title={rem.is_completed ? 'Tamamlandı (geri al)' : 'Tamamlandı olarak işaretle'}
                    >
                      {rem.is_completed && <FiCheck size={12} />}
                    </button>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '14px', textDecoration: rem.is_completed ? 'line-through' : 'none', color: rem.is_completed ? 'var(--text-muted)' : 'var(--text-heading)' }}>
                          {rem.title}
                        </span>
                        <span className="badge" style={{ background: `${typeCfg.color}20`, color: typeCfg.color, border: `1px solid ${typeCfg.color}40`, fontSize: '11px' }}>
                          {typeCfg.label}
                        </span>
                        <span style={{ fontSize: '0.75rem', fontWeight: 'bold', color: isPast && !rem.is_completed ? '#ef4444' : 'var(--text-secondary)' }}>
                          {new Date(rem.reminder_date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}
                          {isPast && !rem.is_completed && ' (Günü geçti)'}
                        </span>
                      </div>
                      {rem.notes && (
                        <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-muted)' }}>
                          {rem.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {!rem.is_completed && (
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => sendReminderWhatsApp(rem)}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, borderColor: '#25d366', color: '#25d366', fontSize: '0.75rem' }}
                        title="Müşteriye tek tıkla WhatsApp mesajı gönder"
                      >
                        <FiMessageSquare size={12} /> WhatsApp Bilgi
                      </button>
                    )}
                    <button onClick={() => handleDeleteReminder(rem.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: 4 }}>
                      <FiTrash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <p>Müşteri için kayıtlı hatırlatıcı bulunmuyor. Yeni kampanya, filo yenileme veya çay sohbeti gibi periyodik hatırlatıcılar oluşturabilirsiniz.</p>
          </div>
        )}
      </div>

      {/* ── FOTOĞRAF & BELGE ARŞİVİ KARTI ── */}
      <div className="card mt-6">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <FiCamera size={18} style={{ color: '#3b82f6' }} /> Müşteri fotoğraf & belge arşivi
            </h3>
            <span className="badge badge-blue" style={{ fontSize: '0.75rem' }}>
              {attachments.length} Dosya
            </span>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => { setAttachmentCategory('fleet_photo'); setShowAttachments(true); }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <FiPlus size={14} /> Fotoğraf / belge ekle
            </button>
            {attachments.length > 0 && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAttachments(true)}
              >
                Galeriyi aç
              </button>
            )}
          </div>
        </div>

        {attachments.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '0.75rem' }}>
            {attachments.slice(0, 8).map(att => {
              const isImg = att.file_type?.startsWith('image/') || att.file_url?.match(/\.(jpg|jpeg|png|webp|gif)$/i);
              return (
                <div
                  key={att.id}
                  onClick={() => setShowAttachments(true)}
                  style={{
                    borderRadius: 8,
                    overflow: 'hidden',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    cursor: 'pointer',
                    position: 'relative'
                  }}
                  title={att.title || att.file_name}
                >
                  <div style={{ aspectRatio: '1/1', background: 'rgba(0,0,0,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {isImg ? (
                      <img src={att.file_url} alt={att.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    ) : (
                      <span style={{ fontSize: '28px' }}></span>
                    )}
                  </div>
                  <div style={{ padding: '6px 8px', fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {att.title || att.file_name}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: '2rem 1rem' }}>
            <div style={{ fontSize: '2rem', marginBottom: 8 }}></div>
            <p>Müşteriye ait filo araçları, kartvizit veya evrak fotoğrafı yüklenmemiş.</p>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => { setAttachmentCategory('fleet_photo'); setShowAttachments(true); }}
              style={{ marginTop: 10 }}
            >
              + Kamera ile fotoğraf çek / yükle
            </button>
          </div>
        )}
      </div>

      {/* ── TAKAS / 2. EL ARAÇ EKSPERTİZ DEĞERLENDİRMELERİ ── */}
      <div className="card mt-6">
        <div className="card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h3 className="card-title" style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <FiRepeat size={18} style={{ color: '#f59e0b' }} /> Takas & 2. el ekspertiz değerlendirmeleri
            </h3>
            {tradeIns.length > 0 && (
              <span className="badge badge-amber" style={{ fontSize: '0.75rem' }}>
                {tradeIns.length} Takas Aracı
              </span>
            )}
          </div>

          <button
            className="btn btn-primary btn-sm"
            onClick={() => setShowTradeIn(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <FiPlus size={14} /> Yeni takas aracı ekle
          </button>
        </div>

        {tradeIns.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {tradeIns.map(ti => {
              const statusMap = {
                pending: { label: 'Ekspertiz bekliyor', color: '#f59e0b' },
                appraised: { label: 'Ekspertiz fiyatlandı', color: '#3b82f6' },
                accepted: { label: 'Takas anlaşıldı', color: '#10b981' },
                rejected: { label: 'Reddedildi / iptal', color: '#ef4444' },
                completed: { label: 'Satışla takaslandı', color: '#8b5cf6' }
              };
              const st = statusMap[ti.status] || statusMap.pending;

              return (
                <div
                  key={ti.id}
                  onClick={() => setShowTradeIn(true)}
                  style={{
                    background: 'var(--bg-input)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.9rem 1rem',
                    borderLeft: `4px solid ${st.color}`,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 800, fontSize: '16px' }}>
                        {ti.vehicle_brand} {ti.vehicle_model}
                      </span>
                      {ti.model_year && (
                        <span className="badge" style={{ background: 'rgba(255,255,255,0.06)' }}>
                          {ti.model_year}
                        </span>
                      )}
                      {ti.plate_number && (
                        <span className="badge badge-blue font-mono">
                          {ti.plate_number}
                        </span>
                      )}
                      <span className="badge" style={{ background: `${st.color}20`, color: st.color, border: `1px solid ${st.color}40`, fontWeight: 700 }}>
                        {st.label}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 16, marginTop: 6, fontSize: '13px', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                      {ti.mileage_km && <span>{ti.mileage_km.toLocaleString('tr-TR')} km</span>}
                      {ti.customer_expected_price && (
                        <span>Müşteri beklentisi: <strong style={{ color: 'var(--text-heading)' }}>{ti.customer_expected_price.toLocaleString('tr-TR')} TL</strong></span>
                      )}
                      {ti.appraised_value && (
                        <span style={{ color: '#10b981', fontWeight: 700 }}>
                          Bayi ekspertiz teklifi: {ti.appraised_value.toLocaleString('tr-TR')} TL
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    className="btn btn-xs btn-secondary"
                    onClick={(e) => { e.stopPropagation(); setShowTradeIn(true); }}
                  >
                    Detay & düzenle
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state" style={{ padding: '2rem 1rem' }}>
            <div style={{ fontSize: '2rem', marginBottom: 8 }}></div>
            <p>Müşterinin takasa sunmak istediği herhangi bir 2. el araç değerlendirmesi bulunmuyor.</p>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => setShowTradeIn(true)}
              style={{ marginTop: 10 }}
            >
              + Takas ekspertiz talebi oluştur
            </button>
          </div>
        )}
      </div>

      {/* ── ADD/EDIT CONTACT MODAL ── */}
      {showAddContact && (
        <div className="modal-overlay" onClick={() => { setShowAddContact(false); setEditingContact(null); }}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <h3 className="modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <FiUser size={20} /> {editingContact ? 'Kişi düzenle' : 'Yeni irtibat kişisi'}
              </h3>
              <button onClick={() => { setShowAddContact(false); setEditingContact(null); }} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}>
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={addContact}>
              <div className="form-group">
                <label className="form-label">İsim *</label>
                <input className="form-input" value={contactForm.contact_name} onChange={e => setContactForm({ ...contactForm, contact_name: e.target.value })} required placeholder="Ahmet Yılmaz" />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Rol</label>
                  <select className="form-select" value={contactForm.role || ''} onChange={e => setContactForm({ ...contactForm, role: e.target.value })}>
                    <option value="">Seçiniz...</option>
                    <option value="Patron">Patron / sahip</option>
                    <option value="Müdür">Müdür</option>
                    <option value="Muhasebe">Muhasebeci</option>
                    <option value="Satış">Satış sorumlusu</option>
                    <option value="Şoför">Şoför</option>
                    <option value="Şef">Şef</option>
                    <option value="Eleman">Eleman / personel</option>
                    <option value="Aile">Aile</option>
                    <option value="Diğer">Diğer</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Telefon</label>
                  <input className="form-input" value={contactForm.phone || ''} onChange={e => setContactForm({ ...contactForm, phone: e.target.value })} placeholder="0532 123 45 67" />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">E-posta</label>
                <input className="form-input" type="email" value={contactForm.email || ''} onChange={e => setContactForm({ ...contactForm, email: e.target.value })} placeholder="ahmet@firma.com" />
              </div>
              <div className="form-group">
                <label className="form-label">Not</label>
                <textarea className="form-textarea" rows={2} value={contactForm.notes || ''} onChange={e => setContactForm({ ...contactForm, notes: e.target.value })} />
              </div>
              <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" id="is_primary" checked={contactForm.is_primary} onChange={e => setContactForm({ ...contactForm, is_primary: e.target.checked })} />
                <label htmlFor="is_primary" className="form-label" style={{ margin: 0 }}>Birincil kişi</label>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => { setShowAddContact(false); setEditingContact(null); }}>İptal</button>
                <button type="submit" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FiSave size={14} /> {editingContact ? 'Güncelle' : 'Ekle'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── EDIT MODAL ── */}
      {showEdit && (
        <div className="modal-overlay" onClick={() => setShowEdit(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 720, width: '95vw' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
              <h3 className="modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <FiEdit2 size={20} /> Müşteri bilgilerini düzenle
              </h3>
              <button onClick={() => setShowEdit(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}>
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={saveEdit}>
              {/* Firma Adı */}
              <div className="form-group">
                <label className="form-label">Firma adı</label>
                <input className="form-input" value={editForm.company_name} onChange={e => handleEditChange('company_name', e.target.value)} required />
              </div>

              {/* İletişim Bilgileri */}
              <div style={{ background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1rem' }}>
                <div className="text-xs text-muted mb-4" style={{ letterSpacing: 1, fontWeight: 600 }}>İletişim bilgileri</div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><FiPhone size={13} style={{ color: '#25d366' }} /> Cep Telefonu (WhatsApp)</label>
                    <input className="form-input" value={editForm.phone || ''} onChange={e => handleEditChange('phone', e.target.value)} placeholder="05xx xxx xx xx" />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><FiPhone size={13} style={{ color: '#38bdf8' }} /> Sabit hat / ofis</label>
                    <input className="form-input" value={editForm.landline_phone || ''} onChange={e => handleEditChange('landline_phone', e.target.value)} placeholder="02xx / 03xx / 04xx / 0850..." />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><FiMail size={13} /> E-posta</label>
                    <input className="form-input" type="email" value={editForm.email || ''} onChange={e => handleEditChange('email', e.target.value)} placeholder="info@firma.com" />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><FiGlobe size={13} /> Website</label>
                    <input className="form-input" value={editForm.website || ''} onChange={e => handleEditChange('website', e.target.value)} placeholder="www.firma.com" />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><FiHash size={13} /> Vergi dairesi</label>
                    <input className="form-input" value={editForm.vergi_dairesi || ''} onChange={e => handleEditChange('vergi_dairesi', e.target.value)} placeholder="Gaziler V.D." />
                  </div>
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><FiHash size={13} /> Vergi no</label>
                    <input className="form-input" value={editForm.tax_number || ''} onChange={e => handleEditChange('tax_number', e.target.value)} placeholder="1234567890" />
                  </div>
                </div>
              </div>

              {/* Adres */}
              <div style={{ background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1rem' }}>
                <div className="text-xs text-muted mb-4" style={{ letterSpacing: 1, fontWeight: 600 }}>Adres bilgileri</div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Şehir</label>
                    <input className="form-input" value={editForm.city || ''} onChange={e => handleEditChange('city', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">İlçe</label>
                    <input className="form-input" value={editForm.district || ''} onChange={e => handleEditChange('district', e.target.value)} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Adres</label>
                  <textarea className="form-textarea" value={editForm.address || ''} onChange={e => handleEditChange('address', e.target.value)} rows={2} />
                </div>
              </div>

              {/* İş Bilgileri */}
              <div style={{ background: 'var(--bg-input)', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1rem' }}>
                <div className="text-xs text-muted mb-4" style={{ letterSpacing: 1, fontWeight: 600 }}>İş bilgileri</div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Sektör</label>
                    <input className="form-input" value={editForm.sector || ''} onChange={e => handleEditChange('sector', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Segment</label>
                    <select className="form-select" value={editForm.segment || ''} onChange={e => handleEditChange('segment', e.target.value)}>
                      <option value="">Belirlenmedi</option>
                      <option value="A">A — Çok Yüksek (Öncelikli Ziyaret)</option>
                      <option value="B">B — Yüksek (Aktif Müşteri)</option>
                      <option value="C">C — Standart</option>
                      <option value="D">D — Düşük</option>
                    </select>
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><FiTruck size={13} /> Mevcut filo</label>
                    <input className="form-input" value={editForm.current_fleet || ''} onChange={e => handleEditChange('current_fleet', e.target.value)} placeholder="ör: 3x Daily, 2x Eurocargo" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Filo büyüklüğü</label>
                    <input className="form-input" type="number" value={editForm.estimated_fleet_size || ''} onChange={e => handleEditChange('estimated_fleet_size', e.target.value)} placeholder="ör: 5" />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Önceki araçlar</label>
                  <input className="form-input" value={editForm.previous_vehicles || ''} onChange={e => handleEditChange('previous_vehicles', e.target.value)} placeholder="ör: Ford Cargo, Mercedes Atego" />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Potansiyel seviye</label>
                    <select className="form-select" value={editForm.potential_level} onChange={e => handleEditChange('potential_level', e.target.value)}>
                      <option value="very_high">Çok yüksek</option>
                      <option value="high">Yüksek</option>
                      <option value="medium">Orta</option>
                      <option value="low">Düşük</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Potansiyel Skor (0-100)</label>
                    <input className="form-input" type="number" min="0" max="100" value={editForm.potential_score} onChange={e => handleEditChange('potential_score', e.target.value)} />
                  </div>
                </div>
                <div className="form-group" style={{ marginTop: 8 }}>
                  <label className="form-label" style={{ fontWeight: 700, color: '#fbbf24' }}>Satış pipeline aşaması</label>
                  <select className="form-select" value={editForm.pipeline_stage || ''} onChange={e => handleEditChange('pipeline_stage', e.target.value)}>
                    <option value="">Havuzda (Pipeline Dışı / Ham Kayıt)</option>
                    <option value="lead">Lead (Sıcak Fırsat / Takip)</option>
                    <option value="contact">İlk görüşme yapıldı</option>
                    <option value="proposal">Teklif iletildi</option>
                    <option value="negotiation">Pazarlık aşamasında</option>
                    <option value="won">Satış kazanıldı</option>
                    <option value="lost">Kaybedildi</option>
                  </select>
                </div>
              </div>

              {/* İlgilenebileceği / Talep Ettiği Araç */}
              <div style={{ background: 'rgba(59, 130, 246, 0.05)', border: '1px solid rgba(59, 130, 246, 0.3)', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                  <div className="text-xs" style={{ letterSpacing: 1, fontWeight: 700, color: '#60a5fa', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FiTruck size={15} /> İlgilenebileceği / Talep Ettiği Araç (Satış İhtiyacı)
                  </div>
                  <button
                    type="button"
                    className="btn btn-xs btn-secondary"
                    onClick={() => { setShowEdit(false); setEditingInterest(null); setShowVehicleModal(true); }}
                    style={{ fontSize: '12px', padding: '3px 8px', color: '#60a5fa', borderColor: 'rgba(59, 130, 246, 0.4)' }}
                  >
                    Detaylı sihirbaz
                  </button>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Araç grubu / serisi</label>
                    <select
                      className="form-select"
                      value={editForm.vehicle_group || ''}
                      onChange={e => {
                        const grp = e.target.value;
                        const firstInGroup = allMasterVehicles.find(v => v.vehicle_group === grp);
                        setEditForm(prev => ({
                          ...prev,
                          vehicle_group: grp,
                          vehicle_id: firstInGroup ? String(firstInGroup.id) : ''
                        }));
                      }}
                    >
                      <option value="">-- Araç Grubu Seçin (Opsiyonel) --</option>
                      <option value="Daily">Daily (Hafif Ticari / Panelvan / Şasi)</option>
                      <option value="Eurocargo">Eurocargo (Orta Segment Kamyon)</option>
                      <option value="S-Way">S-Way (Ağır Vasıta / TIR Çekici)</option>
                      <option value="T-Way">T-Way (İnşaat / Hafriyat / Mikser)</option>
                      <option value="X-Way">X-Way (Şantiye / Karma Taşımacılık)</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Model / kasa / güç</label>
                    <select
                      className="form-select"
                      value={editForm.vehicle_id || ''}
                      onChange={e => {
                        const vid = e.target.value;
                        const matched = allMasterVehicles.find(v => String(v.id) === String(vid));
                        setEditForm(prev => ({
                          ...prev,
                          vehicle_id: vid,
                          vehicle_group: matched ? matched.vehicle_group : prev.vehicle_group
                        }));
                      }}
                      disabled={!editForm.vehicle_group && allMasterVehicles.length === 0}
                    >
                      <option value="">-- Model seçin --</option>
                      {allMasterVehicles
                        .filter(v => !editForm.vehicle_group || v.vehicle_group === editForm.vehicle_group)
                        .map(v => (
                          <option key={v.id} value={v.id}>
                            {v.display_title || `${v.vehicle_group} ${v.model_code} (${v.vehicle_sub_group || ''})`}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {editForm.vehicle_id && (
                  <div className="form-row" style={{ marginTop: 8 }}>
                    <div className="form-group">
                      <label className="form-label">İlgi seviyesi</label>
                      <select
                        className="form-select"
                        value={editForm.interest_level || 'high'}
                        onChange={e => handleEditChange('interest_level', e.target.value)}
                      >
                        <option value="purchase_ready">Satın alma aşamasında </option>
                        <option value="high">Yüksek ilgi</option>
                        <option value="medium">Orta ilgi</option>
                        <option value="low">Düşük ilgi</option>
                        <option value="very_low">Çok düşük</option>
                      </select>
                    </div>

                    <div className="form-group">
                      <label className="form-label">Tahmini alım zamanı</label>
                      <select
                        className="form-select"
                        value={editForm.purchase_timeframe || '0_30_days'}
                        onChange={e => handleEditChange('purchase_timeframe', e.target.value)}
                      >
                        <option value="immediate">Hemen (Hazır)</option>
                        <option value="0_30_days">0 - 30 gün içi</option>
                        <option value="1_3_months">1 - 3 ay içi</option>
                        <option value="3_6_months">3 - 6 ay içi</option>
                        <option value="6_12_months">6 - 12 ay içi</option>
                        <option value="unknown">Belirsiz</option>
                      </select>
                    </div>

                    <div className="form-group" style={{ maxWidth: 120 }}>
                      <label className="form-label">Adet</label>
                      <input
                        className="form-input"
                        type="number"
                        min="1"
                        value={editForm.estimated_quantity || 1}
                        onChange={e => handleEditChange('estimated_quantity', e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Notlar */}
              <div className="form-group">
                <label className="form-label">Satış notları</label>
                <textarea className="form-textarea" value={editForm.sales_notes || ''} onChange={e => handleEditChange('sales_notes', e.target.value)} rows={3} />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowEdit(false)}>İptal</button>
                <button type="submit" className="btn btn-primary" disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FiSave size={14} /> {saving ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Interaction Modal */}
      {showInteraction && (
        <div className="modal-overlay" onClick={() => setShowInteraction(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3 className="modal-title">Yeni etkileşim</h3>
            <form onSubmit={addInteraction}>
              <div className="form-group">
                <label className="form-label">Tip</label>
                <select className="form-select" value={interactionForm.interaction_type} onChange={e => setInteractionForm({ ...interactionForm, interaction_type: e.target.value })}>
                  <option value="call">Telefon</option>
                  <option value="visit">Ziyaret</option>
                  <option value="email">E-posta</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="meeting">Toplantı</option>
                </select>
              </div>
              <div className="form-group">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label className="form-label" style={{ margin: 0 }}>Not</label>
                  <VoiceInputButton
                    size="sm"
                    onTranscript={(text) => setInteractionForm(prev => ({
                      ...prev,
                      notes: prev.notes ? `${prev.notes} ${text}` : text
                    }))}
                  />
                </div>
                <textarea className="form-textarea" value={interactionForm.notes} onChange={e => setInteractionForm({ ...interactionForm, notes: e.target.value })} />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Sonraki adım</label>
                  <input className="form-input" value={interactionForm.next_action} onChange={e => setInteractionForm({ ...interactionForm, next_action: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Tarih</label>
                  <input className="form-input" type="date" value={interactionForm.next_action_date} onChange={e => setInteractionForm({ ...interactionForm, next_action_date: e.target.value })} />
                </div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowInteraction(false)}>İptal</button>
                <button type="submit" className="btn btn-primary">Kaydet</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── FLEET VEHICLE MODAL ── */}
      {showAddFleet && (
        <div className="modal-overlay" onClick={() => { setShowAddFleet(false); setEditingFleet(null); }}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 540 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 className="modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <FiTruck size={20} style={{ color: '#10b981' }} /> {editingFleet ? 'Filo aracını düzenle' : 'Filoya yeni araç ekle'}
              </h3>
              <button onClick={() => { setShowAddFleet(false); setEditingFleet(null); }} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}>
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveFleet}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Marka *</label>
                  <select className="form-select" value={fleetForm.brand} onChange={e => setFleetForm({ ...fleetForm, brand: e.target.value })} required>
                    <option value="IVECO">IVECO</option>
                    <option value="Ford">Ford</option>
                    <option value="Mercedes-Benz">Mercedes-Benz</option>
                    <option value="Isuzu">Isuzu</option>
                    <option value="Fiat">Fiat</option>
                    <option value="Renault">Renault</option>
                    <option value="Mitsubishi">Mitsubishi / Fuso</option>
                    <option value="MAN">MAN</option>
                    <option value="Scania">Scania</option>
                    <option value="Diğer">Diğer</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Model *</label>
                  <input className="form-input" value={fleetForm.model} onChange={e => setFleetForm({ ...fleetForm, model: e.target.value })} required placeholder="Daily 35S16, Transit 350L vb." />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Model yılı</label>
                  <input className="form-input" type="number" min="1990" max="2035" value={fleetForm.model_year || ''} onChange={e => setFleetForm({ ...fleetForm, model_year: e.target.value })} placeholder="2022" />
                </div>
                <div className="form-group">
                  <label className="form-label">Plaka</label>
                  <input className="form-input" value={fleetForm.plate_number || ''} onChange={e => setFleetForm({ ...fleetForm, plate_number: e.target.value.toUpperCase() })} placeholder="55 ABC 123" />
                </div>
                <div className="form-group">
                  <label className="form-label">Şasi No (opsiyonel)</label>
                  <input className="form-input" value={fleetForm.chassis_no || ''} onChange={e => setFleetForm({ ...fleetForm, chassis_no: e.target.value.toUpperCase() })} placeholder="ZCF..." />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Kasa / üst yapı tipi</label>
                  <select className="form-select" value={fleetForm.body_type || 'Açık Sac Kasa'} onChange={e => setFleetForm({ ...fleetForm, body_type: e.target.value })}>
                    <option value="Açık Sac Kasa">Açık sac kasa</option>
                    <option value="Kapalı Alüminyum Kasa">Kapalı alüminyum kasa</option>
                    <option value="Frigorifik Kasa">Frigorifik kasa</option>
                    <option value="Damper">Damper</option>
                    <option value="Panelvan">Panelvan</option>
                    <option value="Çekici">Çekici</option>
                    <option value="Kurtarıcı / Oto Taşıyıcı">Kurtarıcı / oto taşıyıcı</option>
                    <option value="Şasi">Şasi (Kasa Yok)</option>
                    <option value="Diğer">Diğer</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Tahmini yenileme yılı</label>
                  <input className="form-input" type="number" min="2024" max="2040" value={fleetForm.estimated_replacement_year || ''} onChange={e => setFleetForm({ ...fleetForm, estimated_replacement_year: e.target.value })} placeholder="2026" />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Yakıt tipi</label>
                  <select className="form-select" value={fleetForm.fuel_type || 'Dizel'} onChange={e => setFleetForm({ ...fleetForm, fuel_type: e.target.value })}>
                    <option value="Dizel">Dizel</option>
                    <option value="Elektrik">Elektrik</option>
                    <option value="Benzin">Benzin</option>
                    <option value="CNG">CNG / Doğalgaz</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Kilometre (Opsiyonel)</label>
                  <input className="form-input" type="number" value={fleetForm.mileage || ''} onChange={e => setFleetForm({ ...fleetForm, mileage: e.target.value })} placeholder="185000" />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Araç durum / kullanım notları</label>
                <textarea className="form-textarea" rows={2} value={fleetForm.notes || ''} onChange={e => setFleetForm({ ...fleetForm, notes: e.target.value })} placeholder="Örn: Ağır yük taşınıyor, kasa yıpranmış, seneye Daily ile yenilenecek." />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => { setShowAddFleet(false); setEditingFleet(null); }}>İptal</button>
                <button type="submit" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FiSave size={14} /> {editingFleet ? 'Güncelle' : 'Filoya kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CUSTOMER REMINDER MODAL ── */}
      {showAddReminder && (
        <div className="modal-overlay" onClick={() => { setShowAddReminder(false); setEditingReminder(null); }}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 className="modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <FiBell size={20} style={{ color: '#f59e0b' }} /> {editingReminder ? 'Hatırlatıcıyı düzenle' : 'Yeni müşteri hatırlatıcısı'}
              </h3>
              <button onClick={() => { setShowAddReminder(false); setEditingReminder(null); }} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}>
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveReminder}>
              <div className="form-group">
                <label className="form-label">Hatırlatıcı konusu / başlık *</label>
                <input className="form-input" value={reminderForm.title} onChange={e => setReminderForm({ ...reminderForm, title: e.target.value })} required placeholder="Örn: 2021 Model Transit filo yenileme teklifi sun" />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Hatırlatma tarihi *</label>
                  <input className="form-input" type="date" value={reminderForm.reminder_date} onChange={e => setReminderForm({ ...reminderForm, reminder_date: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label className="form-label">Hatırlatıcı türü</label>
                  <select className="form-select" value={reminderForm.reminder_type} onChange={e => setReminderForm({ ...reminderForm, reminder_type: e.target.value })}>
                    <option value="filo_yenileme">Filo yenileme</option>
                    <option value="kampanya">Kampanya bilgilendirme</option>
                    <option value="ziyaret">Periyodik ziyaret / hatır sorma</option>
                    <option value="servis_kasko">Servis & kasko</option>
                    <option value="takip">Genel takip</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Müşteriye verilecek bilgi / notlar</label>
                <textarea className="form-textarea" rows={3} value={reminderForm.notes || ''} onChange={e => setReminderForm({ ...reminderForm, notes: e.target.value })} placeholder="Örn: Bu ay geçerli olan %1.89 faizli Daily şasi kamyonet kampanyasını müşteriye ilet." />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => { setShowAddReminder(false); setEditingReminder(null); }}>İptal</button>
                <button type="submit" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FiSave size={14} /> {editingReminder ? 'Güncelle' : 'Hatırlatıcı oluştur'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── CALL LOG MODAL ── */}
      {showCallModal && (
        <div className="modal-overlay" onClick={() => setShowCallModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h3 className="modal-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <FiPhone size={20} style={{ color: '#3b82f6' }} /> Telefon görüşmesi kaydet
              </h3>
              <button onClick={() => setShowCallModal(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 4 }}>
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveCall}>
              <div className="form-group">
                <label className="form-label">Aranan / arayan numara *</label>
                <input
                  className="form-input"
                  value={callForm.phone_number}
                  onChange={e => setCallForm({ ...callForm, phone_number: e.target.value })}
                  placeholder="0532..."
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Arama yönü</label>
                  <select
                    className="form-select"
                    value={callForm.direction}
                    onChange={e => setCallForm({ ...callForm, direction: e.target.value })}
                  >
                    <option value="outbound">Giden arama</option>
                    <option value="inbound">Gelen arama</option>
                    <option value="missed">Cevapsız arama</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Görüşme sonucu</label>
                  <select
                    className="form-select"
                    value={callForm.outcome}
                    onChange={e => setCallForm({ ...callForm, outcome: e.target.value })}
                  >
                    <option value="Olumlu">Olumlu / ilgili</option>
                    <option value="Teklif İstendi">Teklif / fiyat istendi</option>
                    <option value="Randevu Alındı">Randevu alındı</option>
                    <option value="Daha Sonra Aranacak">Daha sonra aranacak</option>
                    <option value="Ulaşılamadı">Ulaşılamadı / meşgul</option>
                    <option value="İlgilenmiyor">İlgilenmiyor</option>
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Süre (Dakika)</label>
                  <input
                    className="form-input"
                    type="number"
                    min="0"
                    max="180"
                    value={callForm.duration_minutes}
                    onChange={e => setCallForm({ ...callForm, duration_minutes: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Süre (Saniye)</label>
                  <input
                    className="form-input"
                    type="number"
                    min="0"
                    max="59"
                    value={callForm.duration_seconds}
                    onChange={e => setCallForm({ ...callForm, duration_seconds: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label className="form-label" style={{ margin: 0 }}>Görüşme notu</label>
                  <VoiceInputButton
                    size="sm"
                    onTranscript={(text) => setCallForm(prev => ({
                      ...prev,
                      notes: prev.notes ? `${prev.notes} ${text}` : text
                    }))}
                  />
                </div>
                <textarea
                  className="form-textarea"
                  rows={3}
                  value={callForm.notes}
                  onChange={e => setCallForm({ ...callForm, notes: e.target.value })}
                  placeholder="Müşteri ne söyledi? Hangi araç modelini sordu? vb. (Mikrofona basarak konuşabilirsiniz)"
                />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCallModal(false)}>İptal</button>
                <button type="submit" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <FiPhone size={14} /> Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


      {/* ── VEHICLE INTEREST MODAL ── */}
      {showVehicleModal && (
        <VehicleInterestModal
          customerId={parseInt(id)}
          existingInterest={editingInterest}
          onClose={() => { setShowVehicleModal(false); setEditingInterest(null); }}
          onSuccess={() => loadVehicleInterests()}
        />
      )}

      {/* ── STOCK MATCH MODAL ── */}
      {selectedStockMatchId && (
        <StockMatchModal
          stockId={selectedStockMatchId}
          onClose={() => setSelectedStockMatchId(null)}
        />
      )}

      {/* ── CUSTOMER ATTACHMENTS (FOTOĞRAF & BELGE) MODAL ── */}
      {customer && (
        <CustomerAttachmentModal
          customerId={parseInt(id)}
          customerName={customer.company_name}
          isOpen={showAttachments}
          onClose={() => { setShowAttachments(false); loadAttachments(); }}
          initialCategory={attachmentCategory}
          tradeInId={attachmentTradeInId}
        />
      )}

      {/* ── CUSTOMER TRADE-IN (TAKAS / 2. EL) MODAL ── */}
      {customer && (
        <TradeInModal
          customerId={parseInt(id)}
          customerName={customer.company_name}
          isOpen={showTradeIn}
          onClose={() => { setShowTradeIn(false); loadTradeIns(); }}
          onPhotoRequest={(tradeInId) => {
            setAttachmentTradeInId(tradeInId);
            setAttachmentCategory('trade_in_photo');
            setShowAttachments(true);
          }}
        />
      )}

      {/* ── WHATSAPP TEKLİF & GÖRÜŞME MODALI ── */}
      {customer && (
        <WhatsAppActionModal
          isOpen={showWhatsAppModal}
          onClose={() => setShowWhatsAppModal(false)}
          customer={customer}
          vehicleTitle={vehicleInterests?.[0]?.vehicle ? `${vehicleInterests[0].vehicle.model_name || vehicleInterests[0].vehicle.model || vehicleInterests[0].vehicle.vehicle_group}` : ''}
          interestId={vehicleInterests?.[0]?.id}
          defaultStatus="offer_given"
          onSuccess={() => {
            crmApi.getCustomer(id).then(r => setCustomer(r.data));
            crmApi.getInteractions(id).then(r => setInteractions(r.data));
            loadVehicleInterests();
          }}
        />
      )}

      {/* ── AKILLI ŞASİ, KASA & KANTAR SEÇİCİ MODALI ── */}
      {showChassisMatcher && customer && (
        <SmartChassisMatcherModal
          isOpen={showChassisMatcher}
          onClose={() => setShowChassisMatcher(false)}
          customer={customer}
          initialPayload={4800}
          initialVolume={28}
        />
      )}
    </div>
  );
}
