import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { crmApi, scannerApi, vehiclesApi } from '../../api/client';
import toast from 'react-hot-toast';
import { FiUploadCloud, FiFileText, FiMic, FiMicOff, FiCheckCircle, FiEdit } from 'react-icons/fi';

import { tsbVehicles } from '../../data/ivecoVehicles';
import { IVECO_PRICING_CATALOG, calculatePricing } from '../../data/ivecoPricingCatalog';
import { getPublicOrigin } from '../../utils/publicUrl';
import { FiTag, FiDollarSign, FiPercent, FiSettings, FiCheck } from 'react-icons/fi';


// Speech Dictation Number Converter
function parseTurkishNumber(text) {
  text = text.toLowerCase()
    .replace(/[^a-z0-9çğıöşü\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  const plainDigits = text.replace(/\s/g, "");
  if (/^\d+$/.test(plainDigits)) {
    return parseInt(plainDigits);
  }

  const units = {
    "sıfır": 0, "bir": 1, "iki": 2, "üç": 3, "uc": 3, "dört": 4, "dort": 4,
    "beş": 5, "bes": 5, "altı": 6, "alti": 6, "yedi": 7, "sekiz": 8, "dokuz": 9
  };

  const tens = {
    "on": 10, "yirmi": 20, "otuz": 30, "kırk": 40, "kirk": 40,
    "elli": 50, "altmış": 60, "altmis": 60, "yetmiş": 70, "yetmis": 70,
    "seksen": 80, "doksan": 90
  };

  const scales = {
    "yüz": 100, "yuz": 100,
    "bin": 1000,
    "milyon": 1000000,
    "milyar": 1000000000
  };

  if (text.includes("buçuk") || text.includes("bucuk")) {
    const parts = text.split(/(?:buçuk|bucuk)/);
    const leftText = parts[0].trim();
    const rightText = parts[1].trim();
    
    let leftVal = parseTurkishNumber(leftText) || 0;
    let multiplier = 1;
    if (rightText.includes("milyon")) multiplier = 1000000;
    else if (rightText.includes("milyar")) multiplier = 1000000000;
    else if (rightText.includes("bin")) multiplier = 1000;
    
    return leftVal * multiplier + (0.5 * multiplier);
  }

  const words = text.split(" ");
  let total = 0;
  let current = 0;

  for (let word of words) {
    if (units[word] !== undefined) {
      current += units[word];
    } else if (tens[word] !== undefined) {
      current += tens[word];
    } else if (scales[word] !== undefined) {
      let scale = scales[word];
      if (scale === 100) {
        if (current === 0) current = 1;
        current *= 100;
      } else {
        if (current === 0 && scale === 1000) current = 1;
        total += current * scale;
        current = 0;
      }
    }
  }

  total += current;
  return total;
}

export default function ProformaQuick() {
  const navigate = useNavigate();
  const location = useLocation();
  const fileInputRef = useRef(null);

  // States
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showSpecs, setShowSpecs] = useState(false);
  const [vehicleSearchTerm, setVehicleSearchTerm] = useState('');
  
  // OCR Customer Details
  const [customer, setCustomer] = useState({
    company_name: '',
    tax_number: '',
    vergi_dairesi: '',
    address: '',
    city: 'SAMSUN',
    district: ''
  });

  // Proforma Details (Prefilled with ERC template example defaults)
  const [vehicle, setVehicle] = useState({
    vehicle_model: '',
    model_year: '2025',
    chassis_no: '',
    motor_no: '',
    motor_power: '2998 CM3 118 KW',
    color: 'BEYAZ',
    max_weight: '7200 KG.',
    
    unit_price: '',
    otv_rate: '4.0',
    kdv_rate: '20.0',
    
    delivery_place: "ERC SAMSUN OTOMOTİV SAN.TİC. A.Ş. 'nin SAMSUN Araç Parkı",
    payment_terms: "Şirketimizin Garanti Merkez Şubesinde bulunan TR23 0006 2000 1900 0006 2888 37 Iban Nolu Hesabına EFT veya HAVALE talimatınız ile",
    notes: "Fiyatlarımız peşin satış koşulları esas alınarak oluşturulmuş olup ödeme nakten ve defaten gerçekleştirilecektir. Vergi kanunlarında yapılacak değişiklikler lehde ve alehde fiyatlarımıza yansıtılacaktır. SUBVANSİYONLU kredi kullandırılamaz. Araç kasko kodu :520-1661",
    date: new Date().toISOString().split('T')[0],
    validity_date: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  });

  // Live calculation results (reverse calculated from net price)
  const [calculations, setCalculations] = useState({
    otv_amount: 0,
    subtotal: 0,
    kdv_amount: 0,
    grand_total: 0,
    matrah: 0
  });

  // Dictation States
  const [listeningField, setListeningField] = useState(null); // 'model' or 'price'
  const recognitionRef = useRef(null);

  // 2026 IVECO Pricing Catalog State
  const [pricingCatalog, setPricingCatalog] = useState(IVECO_PRICING_CATALOG);
  const [selectedCatalogVehicle, setSelectedCatalogVehicle] = useState(null);
  const [selectedSegment, setSelectedSegment] = useState('ALL'); // 'ALL', 'Daily 35', 'Daily 70 C', 'Eurocargo', 'S-Way'
  const [paymentType, setPaymentType] = useState('cash'); // 'cash' (peşin) or 'campaign' (vadeli/kampanyalı)
  const [hasAutoTransmission, setHasAutoTransmission] = useState(false);
  const [eurRate, setEurRate] = useState(38.0);
  const [stockItems, setStockItems] = useState([]);

  const handleApplyStockItem = (st) => {
    if (!st) return;
    const v = st.vehicle;
    const modelLabel = (v?.display_title || `IVECO ${v?.vehicle_group || ''} ${v?.model_code || ''}`.trim()) + (st.package_code ? ` (${st.package_code})` : '');
    setVehicle(prev => ({
      ...prev,
      vehicle_model: modelLabel,
      model_year: String(st.year || prev.model_year || '2026'),
      chassis_no: st.chassis_no || prev.chassis_no,
      motor_no: st.motor_no || prev.motor_no,
      color: (st.color || prev.color || 'BEYAZ').toUpperCase(),
      motor_power: v?.engine_power ? `${v.engine_volume ? Math.round(v.engine_volume * 1000) + ' CM3 ' : ''}${v.engine_power} BG` : prev.motor_power,
      max_weight: v?.tonnage_kg ? `${v.tonnage_kg} KG.` : prev.max_weight,
      unit_price: st.list_price && st.currency === 'TL' ? String(st.list_price) : prev.unit_price,
    }));
    toast.success(`Stok şasisi (${st.chassis_no || modelLabel}) proformaya aktarıldı.`);
  };

  // Authenticated CRM users fetch live pricing with internal dealer cost + daily TCMB EUR rate
  useEffect(() => {
    const queryStockId = new URLSearchParams(location.search).get('stock_id');
    vehiclesApi.getStockList?.().then(res => {
      const available = (res?.data || []).filter(s => s.status !== 'sold');
      setStockItems(available);
      if (queryStockId) {
        const matchedStock = available.find(s => String(s.id) === String(queryStockId));
        if (matchedStock) handleApplyStockItem(matchedStock);
      }
    }).catch(() => {});

    vehiclesApi.getExchangeRates?.().then(res => {
      const r = Number(res?.data?.eur_try || res?.data?.forex_selling || 0);
      if (r > 0) setEurRate(Number(r.toFixed(2)));
    }).catch(() => {});

    vehiclesApi.getPricingCatalog().then(res => {
      if (res?.data && Array.isArray(res.data) && res.data.length > 0) {
        const mapped = res.data.map(v => ({
          ...v,
          dealerCost: v.dealer_cost || v.dealerCost,
          campaignPrice: v.campaign_price || v.campaignPrice,
          cashDiscount: v.cash_discount ?? v.cashDiscount ?? 0,
          cashPrice: v.cash_price || v.cashPrice,
          eurPrice: v.eur_price || v.eurPrice,
          autoTransmissionCost: v.auto_transmission_cost || v.autoTransmissionCost,
          bodyLength: v.body_length || v.bodyLength || IVECO_PRICING_CATALOG.find(x => x.id === v.id)?.bodyLength
        }));
        setPricingCatalog(mapped);
      }
    }).catch(() => {});
  }, []);

  // Apply catalog vehicle to form and calculate prices
  const applyCatalogVehicle = (cv, pType = paymentType, autoTrans = hasAutoTransmission, rate = eurRate) => {
    if (!cv) return;
    setSelectedCatalogVehicle(cv);

    const pricing = calculatePricing(cv, pType, {
      hasAutoTransmission: autoTrans,
      eurExchangeRate: rate
    });

    const isCustom = !pricing || pricing.isCustomPrice;
    const priceVal = isCustom
      ? null
      : (pricing.currency === 'EUR' ? pricing.tryEquivalent : pricing.finalPrice);

    // Commercial Terms and Notes
    let defaultNotes = '';
    let defaultPayment = '';

    if (isCustom) {
      defaultNotes = `Bu araç için projeye özel fiyatlandırma uygulanmaktadır. Teklif bedeli satış sorumlusu tarafından belirlenmiştir. Fatura tarihindeki TCMB Döviz Satış Kuru esas alınacaktır. Vergi kanunlarındaki değişiklikler yansıtılacaktır.`;
      defaultPayment = "Şirketimizin Garanti Merkez Şubesinde bulunan TR23 0006 2000 1900 0006 2888 37 Iban Nolu Hesabına EFT veya HAVALE talimatınız ile";
      toast('T-Way özel fiyatlı: lütfen anahtar teslim fiyatı elle girin.', { icon: '' });
    } else if (pricing.currency === 'EUR') {
      defaultNotes = `Teklifimiz ${Number(pricing.eurPrice || 0).toLocaleString('tr-TR')} EUR bedel üzerinden, ${rate} TL/EUR kuru baz alınarak hazırlanmıştır. Fatura tarihindeki TCMB Döviz Satış Kuru esas alınacaktır. Vergi kanunlarındaki değişiklikler yansıtılacaktır.`;
      defaultPayment = "Şirketimizin Garanti merkez şubesinde bulunan TR23 0006 2000 1900 0006 2888 37 ıban nolu hesabına EFT veya HAVALE talimatınız ile (döviz karşılığı TL)";
    } else if (pType === 'cash' && Number(pricing.discount || 0) > 0) {
      defaultNotes = `Fiyatlarımız peşin satış koşulları esas alınarak ${Number(pricing.discount || 0).toLocaleString('tr-TR')} TL özel peşin alım indirimi uygulanarak oluşturulmuş olup ödeme nakten ve defaten gerçekleştirilecektir. SUBVANSİYONLU kredi kullandırılamaz. Vergi kanunlarında yapılacak değişiklikler lehde ve aleyhte fiyatlarımıza yansıtılacaktır.`;
      defaultPayment = "Şirketimizin Garanti merkez şubesinde bulunan TR23 0006 2000 1900 0006 2888 37 ıban nolu hesabına EFT veya HAVALE talimatınız ile (peşin alım)";
    } else if (pType === 'cash') {
      defaultNotes = `Fiyatlarımız resmi kampanyalı liste koşulları esas alınarak oluşturulmuştur (bu modelde ilave nakit indirimi uygulanmamaktadır). Vergi kanunlarında yapılacak değişiklikler lehde ve aleyhte fiyatlarımıza yansıtılacaktır.`;
      defaultPayment = "Şirketimizin Garanti Merkez Şubesinde bulunan TR23 0006 2000 1900 0006 2888 37 Iban Nolu Hesabına EFT veya HAVALE talimatınız ile";
    } else {
      defaultNotes = `Fiyatlarımız IVECO resmi sübvansiyonlu banka kampanyası koşulları esas alınarak oluşturulmuştur. Banka kredi tahsis ve onay şartları geçerlidir. Vergi kanunlarında yapılacak değişiklikler yansıtılacaktır.`;
      defaultPayment = "IVECO finans / anlaşmalı banka kampanyası kredisi ve peşinat talimatı ile";
    }

    setVehicle(prev => ({
      ...prev,
      vehicle_model: cv.model,
      model_year: cv.year || '2026',
      motor_power: cv.power || prev.motor_power,
      max_weight: cv.tonnage || prev.max_weight,
      unit_price: priceVal != null && !isNaN(priceVal) ? String(priceVal) : '',
      otv_rate: (cv.otv_rate ?? cv.otvRate)?.toString() || '4.0',
      kdv_rate: (cv.kdv_rate ?? cv.kdvRate)?.toString() || '20.0',
      notes: defaultNotes,
      payment_terms: defaultPayment
    }));
  };

  const handlePaymentTypeChange = (newType) => {
    setPaymentType(newType);
    if (selectedCatalogVehicle) {
      applyCatalogVehicle(selectedCatalogVehicle, newType, hasAutoTransmission, eurRate);
    }
  };

  const handleAutoTransmissionToggle = (newVal) => {
    setHasAutoTransmission(newVal);
    if (selectedCatalogVehicle) {
      applyCatalogVehicle(selectedCatalogVehicle, paymentType, newVal, eurRate);
    }
  };

  const handleEurRateChange = (newRate) => {
    const r = parseFloat(newRate) || 38.0;
    setEurRate(r);
    if (selectedCatalogVehicle && selectedCatalogVehicle.currency === 'EUR') {
      applyCatalogVehicle(selectedCatalogVehicle, paymentType, hasAutoTransmission, r);
    }
  };

  useEffect(() => {
    if (location.state?.customer) {

      const c = location.state.customer;
      setCustomer(prev => ({
        ...prev,
        company_name: c.company_name || prev.company_name,
        tax_number: c.tax_number || prev.tax_number,
        vergi_dairesi: c.vergi_dairesi || prev.vergi_dairesi,
        address: c.address || prev.address,
        city: c.city || prev.city,
        district: c.district || prev.district
      }));
    }
    if (location.state?.vehicle_model) {
      setVehicle(prev => ({
        ...prev,
        vehicle_model: location.state.vehicle_model
      }));
    }
  }, [location.state]);

  // Recalculate taxes reverse-calculated from net price (grand total)
  useEffect(() => {
    const netPrice = parseFloat(vehicle.unit_price) || 0;
    const otvRate = parseFloat(vehicle.otv_rate) || 0;
    const kdvRate = parseFloat(vehicle.kdv_rate) || 0;

    const grand_total = netPrice;
    const subtotal = grand_total / (1 + kdvRate / 100.0);
    const kdv_amount = grand_total - subtotal;
    const matrah = subtotal / (1 + otvRate / 100.0);
    const otv_amount = subtotal - matrah;

    setCalculations({
      otv_amount: Math.round(otv_amount * 100) / 100,
      subtotal: Math.round(subtotal * 100) / 100,
      kdv_amount: Math.round(kdv_amount * 100) / 100,
      grand_total: Math.round(grand_total * 100) / 100,
      matrah: Math.round(matrah * 100) / 100
    });
  }, [vehicle.unit_price, vehicle.otv_rate, vehicle.kdv_rate]);

  // Handle OCR upload
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      setLoading(true);
      toast.loading('Vergi levhası okunuyor...', { id: 'ocr' });
      const res = await scannerApi.scanVergiLevhasi(file);
      
      setCustomer({
        company_name: res.data.company_name,
        tax_number: res.data.tax_number || '',
        vergi_dairesi: res.data.vergi_dairesi || '',
        address: res.data.address || '',
        city: res.data.city || 'SAMSUN',
        district: res.data.district || ''
      });
      
      toast.success('Vergi levhası başarıyla ayrıştırıldı', { id: 'ocr' });
    } catch (err) {
      toast.error('Belge taranamadı. Bilgileri elle doldurabilirsiniz.', { id: 'ocr' });
    } finally {
      setLoading(false);
    }
  };

  // Browser Native Speech Recognition
  const startSpeechRecognition = (fieldName) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      toast.error('Tarayıcınız ses tanımayı desteklemiyor. Chrome veya Edge kullanın.');
      return;
    }

    if (listeningField) {
      stopSpeechRecognition();
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'tr-TR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListeningField(fieldName);
      toast.success('Dinleniyor... Konuşun', { duration: 1500 });
    };

    recognition.onresult = (event) => {
      const resultText = event.results[0][0].transcript;
      if (fieldName === 'price') {
        const numericVal = parseTurkishNumber(resultText);
        if (numericVal > 0) {
          setVehicle(prev => ({ ...prev, unit_price: numericVal.toString() }));
          toast.success(`Dikte edilen fiyat: ${numericVal.toLocaleString('tr-TR')} TL`);
        } else {
          toast.error(`Sayı anlaşılamadı: "${resultText}"`);
        }
      } else if (fieldName === 'model') {
        setVehicle(prev => ({ ...prev, vehicle_model: resultText }));
        toast.success(`Model dikte edildi: "${resultText}"`);
      }
    };

    recognition.onerror = () => {
      toast.error('Ses tanıma başarısız oldu.');
      setListeningField(null);
    };

    recognition.onend = () => {
      setListeningField(null);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const stopSpeechRecognition = () => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      setListeningField(null);
    }
  };

  // Submit flow
  const handleSaveAndShare = async (e) => {
    e.preventDefault();
    if (!customer.company_name) {
      toast.error('Müşteri unvanı (firma adı) gereklidir.');
      return;
    }
    if (!vehicle.vehicle_model) {
      toast.error('Araç modeli yazılmalıdır.');
      return;
    }
    if (!vehicle.unit_price || parseFloat(vehicle.unit_price) <= 0) {
      toast.error('Fiyat girmelisiniz.');
      return;
    }

    try {
      setSaving(true);
      toast.loading('İşlemler gerçekleştiriliyor...', { id: 'save' });

      // 1. Check or Create Customer
      let customerId = null;
      if (customer.tax_number) {
        const dupesRes = await crmApi.checkDuplicate({ 
          company_name: customer.company_name || 'Geçici unvan',
          tax_number: customer.tax_number 
        });
        if (dupesRes.data && dupesRes.data.length > 0) {
          customerId = dupesRes.data[0].id;
        }
      }

      if (!customerId) {
        const newCustomerRes = await crmApi.createCustomer({
          company_name: customer.company_name,
          tax_number: customer.tax_number,
          vergi_dairesi: customer.vergi_dairesi,
          address: customer.address,
          city: customer.city || 'SAMSUN',
          district: customer.district || ''
        });
        customerId = newCustomerRes.data.id;
      }

      // 2. Create Proforma Invoice
      const proformaPayload = {
        ...vehicle,
        unit_price: calculations.matrah,
        otv_rate: parseFloat(vehicle.otv_rate),
        kdv_rate: parseFloat(vehicle.kdv_rate)
      };

      const proformaRes = await crmApi.createProforma(customerId, proformaPayload);
      const proformaId = proformaRes.data.id;

      toast.success('Proforma başarıyla oluşturuldu', { id: 'save' });

      // 3. Share on WhatsApp
      const origin = getPublicOrigin();
      let wpMessage = `Sayın *${customer.company_name}*,\nERC Samsun Otomotiv adına hazırladığımız ${proformaRes.data.invoice_number} numaralı resmi teklifiniz hazırdır.\n\n`;

      if (selectedCatalogVehicle) {
        const pricing = calculatePricing(selectedCatalogVehicle, paymentType, {
          hasAutoTransmission,
          eurExchangeRate: eurRate
        });
        if (pricing && !pricing.isCustomPrice && pricing.currency === 'EUR') {
          wpMessage += `*Araç:* ${selectedCatalogVehicle.model}\n` +
            `*Teklif Bedeli:* ${Number(pricing.eurPrice || 0).toLocaleString('tr-TR')} EUR\n` +
            `*TL Karşılığı (Kur: ${eurRate}):* ${Number(pricing.tryEquivalent || 0).toLocaleString('tr-TR')} TL\n\n`;
        } else if (pricing && pricing.isCash && pricing.discount > 0) {
          wpMessage += `*Araç:* ${selectedCatalogVehicle.model}\n` +
            `*Kampanyalı Satış Fiyatı:* ${pricing.basePrice.toLocaleString('tr-TR')} TL\n` +
            `*Özel Peşin Alım İndirimi:* -${pricing.discount.toLocaleString('tr-TR')} TL\n` +
            `*Net Anahtar Teslim:* ${pricing.finalPrice.toLocaleString('tr-TR')} TL\n\n`;
        } else {
          wpMessage += `*Araç:* ${selectedCatalogVehicle.model}\n` +
            `*Anahtar Teslim Toplam:* ${Number(calculations.grand_total).toLocaleString('tr-TR')} TL\n\n`;
        }
      } else {
        wpMessage += `*Araç:* ${vehicle.vehicle_model}\n` +
          `*Anahtar Teslim Toplam:* ${Number(calculations.grand_total).toLocaleString('tr-TR')} TL\n\n`;
      }

      toast.success('Proforma faturanız hazırlandı. PDF ekranına yönlendiriliyorsunuz...', { id: 'save' });
      navigate(`/proformas/${proformaId}`);

    } catch (err) {
      toast.error('İşlem kaydedilirken hata oluştu.', { id: 'save' });
    } finally {
      setSaving(false);
    }
  };

  const selIsCustom = !!selectedCatalogVehicle && (selectedCatalogVehicle.isCustomPrice || selectedCatalogVehicle.segment === 'T-Way');

  const segCount = (key) => pricingCatalog.filter(v => key === 'ALL' || v.segment === key).length;
  const segments = [
    { key: 'ALL', label: `Tümü (${segCount('ALL')})` },
    { key: 'Daily 35', label: `Daily 35 (${segCount('Daily 35')})` },
    { key: 'Daily 70 C', label: `Daily 70 C (${segCount('Daily 70 C')})` },
    { key: 'Eurocargo', label: `Eurocargo (${segCount('Eurocargo')})` },
    { key: 'S-Way', label: `S-Way Çekici (${segCount('S-Way')})` },
    ...(segCount('T-Way') > 0 ? [{ key: 'T-Way', label: `T-Way (${segCount('T-Way')})` }] : []),
  ];

  const [showLegacyTsb, setShowLegacyTsb] = useState(false);

  const filteredCatalogVehicles = pricingCatalog.filter(v => {
    const matchesSegment = selectedSegment === 'ALL' || v.segment === selectedSegment;
    const matchesSearch = !vehicleSearchTerm ||
      v.model.toLowerCase().includes(vehicleSearchTerm.toLowerCase()) ||
      v.category.toLowerCase().includes(vehicleSearchTerm.toLowerCase());
    return matchesSegment && matchesSearch;
  });

  const filteredVehicles = tsbVehicles.filter(v => 
    v.model.toLowerCase().includes(vehicleSearchTerm.toLowerCase())
  );

  return (
    <div className="animate-in pb-12">
      <h2 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <FiCheckCircle color="#10b981" /> 1-Tıkla proforma sihirbazı
      </h2>
      <p className="text-muted" style={{ marginTop: '-12px', marginBottom: '24px' }}>
        2026 Model Fiyat Matrisi ile aracınızı seçin, peşin indirimini tek tıkla uygulayın ve WhatsApp'tan anında paylaşın.
      </p>

      <div className="grid grid-2" style={{ gap: '1.5rem', alignItems: 'start' }}>
        
        {/* Adım 1: Dosya/Levha Upload ve Müşteri Bilgileri */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Upload Card */}
          <div className="card glass-card text-center" style={{ padding: '2rem 1.5rem', border: '2px dashed var(--accent-blue)', cursor: 'pointer' }}
               onClick={() => fileInputRef.current?.click()}>
            <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept="image/*,application/pdf" style={{ display: 'none' }} />
            <FiUploadCloud size={48} color="var(--accent-blue-light)" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--text-heading)', margin: '0 0 4px' }}>
              Vergi levhası yükle
            </h3>
            <p className="text-xs text-muted leading-relaxed" style={{ margin: 0 }}>
              Sürükleyip bırakın veya dokunun.<br />
              Fotoğraf (JPEG/PNG) veya dijital **PDF** belgeleri desteklenir.
            </p>
          </div>

          {/* Customer info form */}
          <div className="card glass-card">
            <div className="section-title">Müşteri bilgileri (tarama sonuçları)</div>
            
            <div className="form-group">
              <label className="form-label">Sayın (firma ünvanı) *</label>
              <input className="form-input" value={customer.company_name} onChange={e => setCustomer({...customer, company_name: e.target.value})} placeholder="Levha tarandığında otomatik dolar..." required />
            </div>

            <div className="grid grid-2" style={{ gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">Vergi no (VKN) *</label>
                <input className="form-input" value={customer.tax_number} onChange={e => setCustomer({...customer, tax_number: e.target.value})} placeholder="Örn: 241450137" required />
              </div>
              <div className="form-group">
                <label className="form-label">Vergi dairesi</label>
                <input className="form-input" value={customer.vergi_dairesi} onChange={e => setCustomer({...customer, vergi_dairesi: e.target.value})} placeholder="Örn: Gaziler V.D." />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Adres</label>
              <textarea className="form-input" rows={2} style={{ height: 'auto', resize: 'vertical' }} value={customer.address} onChange={e => setCustomer({...customer, address: e.target.value})} placeholder="İş yeri adresi..." />
            </div>

            <div className="grid grid-2" style={{ gap: '1rem' }}>
              <div className="form-group">
                <label className="form-label">İlçe</label>
                <input className="form-input" value={customer.district} onChange={e => setCustomer({...customer, district: e.target.value})} placeholder="Örn: Çarşamba" />
              </div>
              <div className="form-group">
                <label className="form-label">Şehir</label>
                <input className="form-input" value={customer.city} onChange={e => setCustomer({...customer, city: e.target.value})} placeholder="Örn: SAMSUN" />
              </div>
            </div>
          </div>
        </div>

        {/* Adım 2: Fiyat ve Model Bilgileri */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          <div className="card glass-card">
            <div className="section-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Teklif edilecek araç ve 2026 fiyat matrisi</span>
              <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 700, background: 'rgba(16,185,129,0.1)', padding: '2px 8px', borderRadius: '12px' }}>
                Eylül 2026 güncel
              </span>
            </div>

            {/* Segment Seçim Sekmeleri */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
              {segments.map(seg => (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => setSelectedSegment(seg.key)}
                  style={{
                    padding: '5px 12px',
                    fontSize: '11px',
                    fontWeight: 700,
                    borderRadius: '12px',
                    border: selectedSegment === seg.key ? '1px solid #0284c7' : '1px solid rgba(255,255,255,0.12)',
                    background: selectedSegment === seg.key ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' : 'rgba(255,255,255,0.04)',
                    color: '#ffffff',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            {/* 2026 Model Arama & Seçim */}
            <div className="form-group" style={{ marginBottom: '12px' }}>
              <input 
                type="text" 
                className="form-input" 
                placeholder="2026 modellerde filtreleyin... (örn: 70 C, 35 S, Eurocargo, Hi-Matic)" 
                value={vehicleSearchTerm} 
                onChange={e => setVehicleSearchTerm(e.target.value)} 
                style={{ fontSize: '14px', padding: '6px 12px', marginBottom: '8px' }}
              />
              <select 
                className="form-input" 
                value={selectedCatalogVehicle ? selectedCatalogVehicle.id : ""} 
                onChange={e => {
                  const selectedId = e.target.value;
                  if (selectedId) {
                    const found = pricingCatalog.find(x => x.id === selectedId);
                    if (found) {
                      applyCatalogVehicle(found);
                    }
                  }
                }}
                style={{ fontWeight: 600, borderColor: selectedCatalogVehicle ? '#10b981' : undefined }}
              >
                <option value="">
                  {filteredCatalogVehicles.length === 0 ? "Eşleşen 2026 model bulunamadı" : `-- 2026 fiyat listesinden araç seçin (${filteredCatalogVehicles.length} model) --`}
                </option>
                {filteredCatalogVehicles.map(v => (
                  <option key={v.id} value={v.id}>
                    [{v.segment}] {v.model}{v.bodyLength ? ` (${v.bodyLength})` : ''} — {(v.isCustomPrice || v.segment === 'T-Way') ? 'Özel Fiyat (elle girilir)' : v.currency === 'EUR' ? `${Number(v.eurPrice || 0).toLocaleString('tr-TR')} €` : (v.dealerCost ? `Maliyet: ${(v.dealerCost / 1000).toLocaleString('tr-TR')}k TL` : `Peşin: ${(Number(v.cashPrice || 0) / 1000).toLocaleString('tr-TR')}k TL`)}
                  </option>
                ))}
              </select>
            </div>

            {/* 2026 Dinamik Fiyatlandırma & Kampanya Kartı */}
            {selectedCatalogVehicle && (
              <div style={{
                background: 'linear-gradient(135deg, rgba(2,132,199,0.08) 0%, rgba(16,185,129,0.08) 100%)',
                border: '1px solid rgba(2,132,199,0.3)',
                borderRadius: '12px',
                padding: '14px',
                marginBottom: '16px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--accent-blue-light)', letterSpacing: '0.5px' }}>
                    2026 fiyatlandırma seçeneği
                  </span>
                  <span style={{ fontSize: '11px', background: 'rgba(255,255,255,0.08)', padding: '2px 8px', borderRadius: '8px', color: '#cbd5e1' }}>
                    {selIsCustom ? 'Projeye özel fiyat' : selectedCatalogVehicle.currency === 'EUR' ? `EUR: ${Number(selectedCatalogVehicle.eurPrice || 0).toLocaleString('tr-TR')} €` : (selectedCatalogVehicle.dealerCost ? `Bayi maliyeti: ${selectedCatalogVehicle.dealerCost.toLocaleString('tr-TR')} TL` : `Peşin fiyat: ${Number(selectedCatalogVehicle.cashPrice || 0).toLocaleString('tr-TR')} TL`)}
                  </span>
                </div>

                {/* TL Araçlar İçin: Kampanyalı vs Peşin 2 Büyük Kart */}
                {selectedCatalogVehicle.currency !== 'EUR' ? (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '10px' }}>
                    {/* Kart 1: Kampanyalı / Vadeli */}
                    <div
                      onClick={() => handlePaymentTypeChange('campaign')}
                      style={{
                        border: paymentType === 'campaign' ? '2px solid #0284c7' : '1px solid rgba(255,255,255,0.1)',
                        background: paymentType === 'campaign' ? 'rgba(2,132,199,0.18)' : 'rgba(255,255,255,0.03)',
                        borderRadius: '8px',
                        padding: '10px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: paymentType === 'campaign' ? '#38bdf8' : 'var(--text-secondary)' }}>
                          Kampanyalı / kredili
                        </span>
                        {paymentType === 'campaign' && <FiCheck color="#38bdf8" />}
                      </div>
                      <div style={{ fontSize: '18px', fontWeight: 800, marginTop: '4px', color: '#ffffff' }}>
                        {(Number(selectedCatalogVehicle.campaignPrice || 0) + (hasAutoTransmission && selectedCatalogVehicle.autoTransmissionCost ? selectedCatalogVehicle.autoTransmissionCost : 0)).toLocaleString('tr-TR')} TL
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Sübvansiyonlu kredi satış
                      </div>
                    </div>

                    {/* Kart 2: Peşin / Nakit İndirimli */}
                    <div
                      onClick={() => handlePaymentTypeChange('cash')}
                      style={{
                        border: paymentType === 'cash' ? '2px solid #10b981' : '1px solid rgba(255,255,255,0.1)',
                        background: paymentType === 'cash' ? 'rgba(16,185,129,0.18)' : 'rgba(255,255,255,0.03)',
                        borderRadius: '8px',
                        padding: '10px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: paymentType === 'cash' ? '#34d399' : 'var(--text-secondary)' }}>
                          Peşin / nakit alım
                        </span>
                        {paymentType === 'cash' && <FiCheck color="#34d399" />}
                      </div>
                      <div style={{ fontSize: '18px', fontWeight: 800, marginTop: '4px', color: '#34d399' }}>
                        {(Number(selectedCatalogVehicle.cashPrice || 0) + (hasAutoTransmission && selectedCatalogVehicle.autoTransmissionCost ? selectedCatalogVehicle.autoTransmissionCost : 0)).toLocaleString('tr-TR')} TL
                      </div>
                      <div style={{ display: 'inline-block', fontSize: '11px', color: Number(selectedCatalogVehicle.cashDiscount || 0) > 0 ? '#10b981' : '#94a3b8', fontWeight: 700, background: Number(selectedCatalogVehicle.cashDiscount || 0) > 0 ? 'rgba(16,185,129,0.15)' : 'rgba(148,163,184,0.15)', padding: '1px 6px', borderRadius: '4px', marginTop: '2px' }}>
                        {Number(selectedCatalogVehicle.cashDiscount || 0) > 0
                          ? `-${Number(selectedCatalogVehicle.cashDiscount || 0).toLocaleString('tr-TR')} TL peşin indirimi`
                          : 'Nakit indirimi yok (kredili fiyat geçerli)'}
                      </div>
                    </div>
                  </div>
                ) : selIsCustom ? (
                  <div style={{ background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', padding: '12px', borderRadius: '8px', fontSize: '12px', color: '#fde68a', lineHeight: 1.45 }}>
                    <strong>Projeye özel fiyatlı araç.</strong> Liste fiyatı yok — aşağıdaki <strong>Anahtar teslim fiyat</strong> alanına müşteriye vereceğiniz fiyatı elle girin (sesle dikte de edebilirsiniz).
                  </div>
                ) : (
                  /* S-Way Euro Bazlı Araçlar */
                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '12px', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Euro satış fiyatı</div>
                        <div style={{ fontSize: '20px', fontWeight: 800, color: '#38bdf8' }}>{Number(selectedCatalogVehicle.eurPrice || 0).toLocaleString('tr-TR')} EUR</div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <label style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>TCMB/sabit kur:</label>
                        <input
                          type="number"
                          step="0.1"
                          value={eurRate}
                          onChange={e => handleEurRateChange(e.target.value)}
                          style={{ width: '80px', padding: '4px 8px', borderRadius: '6px', background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', fontWeight: 700 }}
                        />
                      </div>
                    </div>
                    <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Hesaplanan TL teklif tutar:</span>
                      <span style={{ fontSize: '16px', fontWeight: 800, color: '#10b981' }}>
                        {Math.round(Number(selectedCatalogVehicle.eurPrice || 0) * eurRate).toLocaleString('tr-TR')} TL
                      </span>
                    </div>
                  </div>
                )}

                {/* Eurocargo İçin Otomatik Şanzıman Opsiyonu */}
                {selectedCatalogVehicle.autoTransmissionCost && (
                  <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed rgba(255,255,255,0.1)' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', color: '#ffffff' }}>
                      <input
                        type="checkbox"
                        checked={hasAutoTransmission}
                        onChange={e => handleAutoTransmissionToggle(e.target.checked)}
                        style={{ width: '16px', height: '16px', accentColor: '#0284c7' }}
                      />
                      <span style={{ fontWeight: 600 }}>Eurocargo Otomatik Şanzıman Farkı Ekle (+220.000 TL Vergiler Dahil)</span>
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* Alternatif Eski TSB Kasko Listesi (Gizlenebilir) */}
            <div style={{ marginBottom: '14px' }}>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => setShowLegacyTsb(!showLegacyTsb)}
                style={{ fontSize: '11px', padding: '3px 8px', opacity: 0.8 }}
              >
                {showLegacyTsb ? 'Eski TSB listesini gizle' : 'Diğer / eski model TSB kataloğu (4.000+ araç)'}
              </button>
              {showLegacyTsb && (
                <div style={{ marginTop: '8px' }}>
                  <select 
                    className="form-input" 
                    value="" 
                    onChange={e => {
                      const val = e.target.value;
                      if (val !== "") {
                        const preset = filteredVehicles[parseInt(val)];
                        setSelectedCatalogVehicle(null);
                        setVehicle(prev => ({
                          ...prev,
                          vehicle_model: preset.model,
                          motor_power: preset.power,
                          max_weight: preset.weight
                        }));
                      }
                    }}
                  >
                    <option value="">-- Eski TSB araçları arasından seçin --</option>
                    {filteredVehicles.slice(0, 100).map((p, idx) => (
                      <option key={idx} value={idx}>{p.model}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Hazır Stoktaki Şasiden Otomatik Doldur */}
            {stockItems.length > 0 && (
              <div className="form-group" style={{ background: 'rgba(5, 150, 105, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', borderRadius: 8, padding: '10px 12px', marginBottom: 12 }}>
                <label className="form-label" style={{ color: '#6ee7b7', fontWeight: 700, marginBottom: 6 }}>
                  📦 Hazır stoktaki şasiden otomatik doldur (Şasi & Motor No)
                </label>
                <select
                  className="form-input"
                  defaultValue=""
                  onChange={e => {
                    const st = stockItems.find(s => String(s.id) === String(e.target.value));
                    if (st) handleApplyStockItem(st);
                  }}
                >
                  <option value="">-- Envanterdeki şasilerden seçin --</option>
                  {stockItems.map(st => (
                    <option key={st.id} value={st.id}>
                      {st.vehicle?.display_title || `${st.vehicle?.vehicle_group} ${st.vehicle?.model_code}`} — Şasi: {st.chassis_no || 'Yok'} ({st.color}, {st.year})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Vehicle Model & Speech */}
            <div className="form-group">
              <label className="form-label">Araç modeli / PIC tanımı *</label>
              <div className="flex gap-2">
                <input 
                  className="form-input" 
                  value={vehicle.vehicle_model} 
                  onChange={e => setVehicle({ ...vehicle, vehicle_model: e.target.value })} 
                  placeholder="Örn: IVECO DAILY 70 C 16 CC 3750 H 3.0 klimalı" 
                  required 
                />
                <button 
                  type="button" 
                  className={`btn btn-sm ${listeningField === 'model' ? 'btn-danger animate-pulse' : 'btn-secondary'}`}
                  onClick={() => startSpeechRecognition('model')}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '42px', height: '42px', padding: 0 }}
                >
                  {listeningField === 'model' ? <FiMicOff size={18} /> : <FiMic size={18} />}
                </button>
              </div>
            </div>

            {/* Price Box & Speech */}
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label className="form-label" style={{ margin: 0 }}>
                  Net satış fiyatı (anahtar teslim - her şey dahil) *
                </label>
                {selectedCatalogVehicle && (
                  <span style={{ fontSize: '11px', color: '#10b981', fontWeight: 600 }}>
                   2026 matrisinden otomatik aktarıldı
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input 
                  className="form-input" 
                  type="number" 
                  step="0.01"
                  value={vehicle.unit_price} 
                  onChange={e => setVehicle({ ...vehicle, unit_price: e.target.value })} 
                  placeholder="Net satış fiyatı..." 
                  required 
                />
                <button 
                  type="button" 
                  className={`btn btn-sm ${listeningField === 'price' ? 'btn-danger animate-pulse' : 'btn-secondary'}`}
                  onClick={() => startSpeechRecognition('price')}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '42px', height: '42px', padding: 0 }}
                >
                  {listeningField === 'price' ? <FiMicOff size={18} /> : <FiMic size={18} />}
                </button>
              </div>
            </div>


            {/* Calculations preview block */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1.25rem', padding: '1rem', background: 'rgba(255,255,255,0.02)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
              <div className="flex justify-between text-xs text-muted">
                <span>Hesaplanan araç matrahı (net fiyat):</span>
                <span>{calculations.matrah.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL</span>
              </div>
              <div className="flex justify-between text-xs text-muted">
                <span>ÖTV Tutarı (%{vehicle.otv_rate}):</span>
                <span>{calculations.otv_amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL</span>
              </div>
              <div className="flex justify-between text-xs text-muted" style={{ borderTop: '1px dashed rgba(255,255,255,0.08)', paddingTop: '0.5rem' }}>
                <span>Ara toplam (KDV hariç):</span>
                <span>{calculations.subtotal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL</span>
              </div>
              <div className="flex justify-between text-xs text-muted">
                <span>KDV Tutarı (%{vehicle.kdv_rate}):</span>
                <span>{calculations.kdv_amount.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL</span>
              </div>
              <div className="flex justify-between font-bold" style={{ color: '#10b981', borderTop: '1px dashed var(--border-color)', paddingTop: '0.75rem', fontSize: '18px' }}>
                <span>Genel toplam (anahtar teslim):</span>
                <span>{calculations.grand_total.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} TL</span>
              </div>
            </div>

            {/* Unified Submit Button */}
            <button 
              className="btn btn-success w-full mt-6" 
              onClick={handleSaveAndShare}
              disabled={saving} 
              style={{
                display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center',
                height: '52px', fontSize: '18px', fontWeight: 700, borderRadius: 'var(--radius-md)'
              }}
            >
              <FiCheckCircle size={22} /> {saving ? 'İşleniyor...' : 'Proforma oluştur & PDF hazırla'}
            </button>
          </div>
          
          {/* Quick Technical Specs (Edit mode toggled by button) */}
          <div className="card glass-card">
            <div className="card-header" style={{ padding: 0, border: 'none', marginBottom: showSpecs ? '1rem' : 0 }}>
              <h3 className="card-title" style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>Teknik detaylar (varsayılan örnek değerler)</h3>
              <button className="btn btn-sm btn-secondary" onClick={() => setShowSpecs(!showSpecs)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 8px' }}>
                <FiEdit size={12} /> {showSpecs ? 'Gizle' : 'Düzenle'}
              </button>
            </div>
            
            {showSpecs ? (
              <div className="grid grid-2" style={{ gap: '1rem', marginTop: '1rem' }}>
                <div className="form-group">
                  <label className="form-label text-xs">Model yılı</label>
                  <input className="form-input input-sm" value={vehicle.model_year} onChange={e => setVehicle({...vehicle, model_year: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label text-xs">Renk</label>
                  <input className="form-input input-sm" value={vehicle.color} onChange={e => setVehicle({...vehicle, color: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label text-xs">Motor gücü</label>
                  <input className="form-input input-sm" value={vehicle.motor_power} onChange={e => setVehicle({...vehicle, motor_power: e.target.value})} />
                </div>
                <div className="form-group">
                  <label className="form-label text-xs">Azami ağırlık</label>
                  <input className="form-input input-sm" value={vehicle.max_weight} onChange={e => setVehicle({...vehicle, max_weight: e.target.value})} />
                </div>
              </div>
            ) : (
              <div className="grid grid-2" style={{ gap: '0.75rem', fontSize: '14px', marginTop: '0.5rem' }}>
                <div><span className="text-muted">Model yılı:</span> <span className="font-semibold">{vehicle.model_year}</span></div>
                <div><span className="text-muted">Renk:</span> <span className="font-semibold">{vehicle.color}</span></div>
                <div><span className="text-muted">Motor gücü:</span> <span className="font-semibold">{vehicle.motor_power}</span></div>
                <div><span className="text-muted">Azami ağırlık:</span> <span className="font-semibold">{vehicle.max_weight}</span></div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
