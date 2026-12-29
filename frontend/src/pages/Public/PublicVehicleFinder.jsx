import React, { useState, useEffect, useMemo, useLayoutEffect } from 'react';
import { startLightTheme, stopLightTheme } from '../../theme/lightTheme';
import { useSearchParams, useLocation } from 'react-router-dom';
import { discoveryApi, crmApi, fetchTcmbEurRate } from '../../api/client';
import toast, { Toaster } from 'react-hot-toast';
import { BANK_LIST, AMOUNT_TIERS, getAmountTiersForCategory, getCampaignsForVehicleAndBank, EUR_LOAN_PRESETS, EUR_PARTNER_BANKS, resolveBankFromSearchParams } from '../../data/bankCampaigns';
import { resolvePartnerFromSearchParams } from '../../data/partnerProtocols';
import {
  FiTruck,
  FiCheckCircle,
  FiDollarSign,
  FiShield,
  FiPhoneCall,
  FiMessageSquare,
  FiArrowRight,
  FiArrowLeft,
  FiCheck,
  FiLayers,
  FiCalendar,
  FiZap,
  FiChevronRight,
  FiDownload,
  FiFileText,
  FiAlertCircle,
  FiMaximize2,
  FiShare2,
  FiCopy,
  FiExternalLink,
  FiSend,
  FiSmartphone,
  FiEye,
  FiX,
  FiPhone,
  FiMail
} from 'react-icons/fi';
import { getPublicOrigin, PUBLIC_ORIGIN, PUBLIC_HOST } from '../../utils/publicUrl';
import { openWhatsAppChat, openWhatsAppPartnerShare, openExternal } from '../../utils/openExternal';
import { getVehicleSticker } from '../../data/ivecoPricingCatalog';
import PricingCatalogTab from './components/PricingCatalogTab';
import BodyStructureTab from './components/BodyStructureTab';
import AdrTaxPanel from './components/AdrTaxPanel';
import { ADR_MODEL_IDS, isAdrRef } from '../../data/adrVehicles';
import { graceBankName } from '../../data/kuveytGraceTable';
import LoanFinanceTab from './components/LoanFinanceTab';
import FaqLinkedInTab from './components/FaqLinkedInTab';
import TcoCompetitorTab from './components/TcoCompetitorTab';
import CustomerSmartActionHub from './components/CustomerSmartActionHub';
import BodyworkExamplesGallery from '../../components/Portal/BodyworkExamplesGallery';

// ── RESMİ SATIŞ SORUMLUSU BİLGİLERİ ─────────────────────────────
const SALES_REP = {
  name: 'Satış sorumlusu Can Murat',
  title: 'IVECO ERC Samsun Otomotiv',
  dealership: 'IVECO ERC Samsun Otomotiv',
  dealershipShort: 'IVECO ERC Samsun',
  phoneDisplay: '0544 622 59 31',
  phoneClean: '05446225931',
  phoneWhatsapp: '905446225931',
  email: 'murat.onay@ercsamsunotomotiv.com',
  city: 'Samsun',
  initials: 'CM'
};

// Sektör Seçenekleri
const SECTORS = [
  { id: 'hafriyat_santiye', icon: '', label: 'Hafriyat, damper & şantiye', desc: 'T-Way 10 & 12 teker, kaya, maden, agrega ve hazır beton' },
  { id: 'gida_frigo', icon: '', label: 'Soğuk zincir & gıda', desc: 'Et, süt, tavuk, dondurma, peynir ve medikal' },
  { id: 'kargo_dagitim', icon: '', label: 'Kargo & dağıtım', desc: 'Şehir içi koli, e-ticaret, mobilya, beyaz eşya' },
  { id: 'insaat_malzeme', icon: '', label: 'İnşaat & nalbur', desc: 'Demir, çimento, kereste, hırdavat, agrega' },
  { id: 'tarim_yem', icon: '', label: 'Tarım, un & yem', desc: 'Çeltik, un çuvalı, fındık, tohum ve gübre' },
  { id: 'oto_kurtarma', icon: '', label: 'Oto kurtarma', desc: '7/24 kayar kasa araç taşıma ve yol yardım' },
  { id: 'agir_nakliye', icon: '', label: 'Ağır vasıta & çekici', desc: 'Şehirlerarası ve uluslararası tır taşımacılığı' }
];

// Hızlı Tonaj Seçenekleri
const QUICK_TONNAGES = [
  { id: '1_5_ton', label: '1.5 Ton', payloadKg: 1500, badge: 'B ehliyet kamyonet', desc: 'Otomobil ehliyeti, takografsız, şehir içine 7/24 serbest' },
  { id: '3_5_ton', label: '3.5 Ton', payloadKg: 3500, badge: 'B ehliyet / çift teker', desc: '3.5 Ton kamyonet dayanımı, B sınıfı ehliyet, şehir içi serbest dağıtım' },
  { id: '4_8_ton', label: '4.8 Ton', payloadKg: 4800, badge: 'Daily 72C kamyon', desc: '7.970 kg kantar geçeri, sınıfının en yüksek net yükü' },
  { id: '6_5_ton', label: '6.5 Ton', payloadKg: 6500, badge: 'Eurocargo 100E', desc: '10.875 kg kantar geçeri, şehirlerarası ve bölge dağıtım' },
  { id: '8_0_ton', label: '8.0 Ton', payloadKg: 8000, badge: 'Eurocargo 120E', desc: '12.950 kg kantar geçeri, 6.50 metreye kadar kasa' },
  { id: '10_5_ton', label: '10.5 Ton', payloadKg: 10500, badge: 'Eurocargo 150E', desc: '16.060 kg kantar geçeri, 7.50 metreye kadar dev kasa' },
  { id: '11_0_ton', label: '11.0 Ton', payloadKg: 11000, badge: 'Eurocargo 160', desc: '17.080 kg kantar geçeri, havalı süspansiyon, 320 BG' },
  { id: '16_0_ton', label: '16.0 ton (10 teker yol)', payloadKg: 16000, badge: 'Eurocargo 10 teker', desc: '26.000 kg kantar geçeri, 3 dingil 10 teker, 16 ton net yük, 8.40m dev kasa' },
  { id: '18_0_ton', label: '18.0 Ton (10T T-Way)', payloadKg: 18000, badge: 'T-Way 10 Teker 6x4', desc: '26.000 kg kantar / 41 ton GVW, 460/540 BG Cursor 13, Hardox damper' },
  { id: '24_0_ton', label: '24.0 Ton (12T T-Way)', payloadKg: 24000, badge: 'T-Way 12 Teker 8x4', desc: '32.000 kg kantar / 50 Ton GVW, 4 aks çift çeker, 460 BG Cursor 11/13' },
  { id: '25_0_ton', label: '25 ton+ çekici', payloadKg: 25000, badge: 'IVECO S-Way', desc: '40.000+ kg çekici katar ağırlığı, 13.60 dorse, 530 HP' },
];

// Kasa Seçenekleri ve Dara Ağırlıkları
const BODY_TYPES = [
  { id: 'panelvan', icon: '', name: 'Fabrika orijinal sac panelvan', tare: 0, desc: '12 m³, 16 m³ ve 18 m³ orijinal sac kargo gövde (Ek kasa maliyetsiz)' },
  { id: 'damper', icon: '', name: 'Damper kasa (Hardox hafriyat)', tare: 2500, desc: 'Kum, çakıl, hafriyat, kaya, agrega ve dökme malzeme' },
  { id: 'frigo', icon: '', name: 'Frigorifik soğutuculu kasa', tare: 1100, desc: '-18°C dondurucu veya +4°C taze gıda taşımacılığı' },
  { id: 'kapali_kutu', icon: '', name: 'Kapalı kutu / kargo kasası', tare: 650, desc: 'Mobilya, tekstil, koli ve kuru gıda taşımacılığı' },
  { id: 'acik_sac', icon: '', name: 'Açık sac / ahşap ilave kasa', tare: 500, desc: 'Demir, profil, inşaat malzemesi ve paletli yük' },
  { id: 'kayar_perde', icon: '', name: 'Kayar perde / tente kasa', tare: 750, desc: 'Hızlı yan yükleme, paletli kargo ve içecek sevkiyatı' },
  { id: 'oto_kurtarma', icon: '', name: 'Kayar kasa platform', tare: 1200, desc: 'Araç taşıma, vinç ve oto çekici üstyapısı' }
];

// IVECO Resmi Araç Kataloğu (Doğrudan Seçim ve Çoklu Öneriler İçin)
const VEHICLE_CATALOG = [
  // ── PANELVAN MODELLERİ (FABRİKA SAC KASA) ──
  {
    key: 'panelvan_12',
    category: 'panelvan',
    categoryLabel: 'Panelvan',
    title: 'Daily 35S16 panelvan 12 m³',
    fullTitle: 'IVECO Daily 35S16 panelvan (3520 şasi - 12 m³)',
    modelTitle: 'IVECO Daily 35S16 panelvan (3520 şasi - 12 m³)',
    series: 'Daily 35S panelvan',
    wheelbase: '3520 mm (3520L H2)',
    payloadKg: 1350,
    volumeM3: 12,
    badge: 'B sınıfı • 3.5 ton kamyonet • 12 m³ sac gövde',
    license: 'B sınıfı (otomobil ehliyeti)',
    kantarLimit: 4130,
    unladenWeight: 2150,
    kantarStatus: 'exempt',
    kantarTitle: '3.5 ton kamyonet statüsünde (B sınıfı ehliyet)',
    kantarDesc: '2.150 kg boş ağırlık (fabrika sac gövde dahil), 3.500 kg azami yüklü ağırlık kapasitesi. Şehir merkezine 7/24 takografsız serbest giriş.',
    dims: {
      length: '354 cm (iç yükleme)',
      width: '174 cm (Davlumbaz: 132 cm)',
      height: '190 cm (iç tavan H2)',
      volume: '12.0 m³',
      pallets: '4 - 5 Euro palet'
    },
    pdfUrl: '/specs/daily-kamyonet-35s-35c.pdf',
    pdfName: 'DAILY PANELVAN 12M3 TEKNİK FÖY.pdf',
    priceRange: '2.150.000 TL (peşin) / 2.340.000 TL (kampanyalı)',
    campaignPriceText: '2.340.000 TL',
    cashPriceText: '2.150.000 TL',
    cashDiscountText: '190.000 TL',
    defaultLoan: 1000000,
    bodyType: 'panelvan'
  },
  {
    key: 'panelvan_16',
    category: 'panelvan',
    categoryLabel: 'Panelvan',
    title: 'Daily 35S16 panelvan 16 m³',
    fullTitle: 'IVECO Daily 35S16 panelvan (4100 şasi - 16 m³)',
    modelTitle: 'IVECO Daily 35S16 panelvan (4100 şasi - 16 m³)',
    series: 'Daily 35S panelvan',
    wheelbase: '4100 mm (4100L H2)',
    payloadKg: 1250,
    volumeM3: 16,
    badge: 'B sınıfı • 3.5 ton kamyonet • 16 m³ sac gövde',
    license: 'B sınıfı (otomobil ehliyeti)',
    kantarLimit: 4130,
    unladenWeight: 2280,
    kantarStatus: 'exempt',
    kantarTitle: '3.5 ton kamyonet statüsünde (B sınıfı ehliyet)',
    kantarDesc: '2.280 kg boş ağırlık, 3.500 kg azami yüklü ağırlık kapasitesi. 4.68 metre iç yükleme boyu ile kargo ve şehir içi e-ticaret dağıtımında standart belirleyici.',
    dims: {
      length: '468 cm (iç yükleme)',
      width: '174 cm (Davlumbaz: 132 cm)',
      height: '190 cm (iç tavan H2)',
      volume: '16.0 m³',
      pallets: '5 - 6 Euro palet'
    },
    pdfUrl: '/specs/daily-kamyonet-35s-35c.pdf',
    pdfName: 'DAILY PANELVAN 16M3 TEKNİK FÖY.pdf',
    priceRange: '2.180.000 TL (peşin) / 2.370.000 TL (kampanyalı)',
    campaignPriceText: '2.370.000 TL',
    cashPriceText: '2.180.000 TL',
    cashDiscountText: '190.000 TL',
    defaultLoan: 1000000,
    bodyType: 'panelvan'
  },
  {
    key: 'panelvan_18',
    category: 'panelvan',
    categoryLabel: 'Panelvan',
    title: 'Daily 35C16 panelvan 18 m³ (çift teker)',
    fullTitle: 'IVECO Daily 35C16 panelvan (4100 şasi - 18 m³ çift teker)',
    modelTitle: 'IVECO Daily 35C16 panelvan (4100 şasi - 18 m³ çift teker)',
    series: 'Daily 35C panelvan',
    wheelbase: '4100 mm (4100L H3 süper yüksek tavan)',
    payloadKg: 1350,
    volumeM3: 18,
    badge: 'B sınıfı • Çift teker • 18 m³ dev hacim',
    license: 'B sınıfı (kamyonet ruhsatlı)',
    kantarLimit: 4130,
    unladenWeight: 2380,
    kantarStatus: 'exempt',
    kantarTitle: '3.5 ton kamyonet statüsünde (B sınıfı ehliyet)',
    kantarDesc: '2.380 kg boş ağırlık, 3.500 kg azami yüklü ağırlık kapasitesi. Çift arka tekerlek dayanımı ve 2.10 m iç tavan yüksekliğiyle 18 m³ dev yükleme hacmi.',
    dims: {
      length: '468 cm (iç yükleme)',
      width: '174 cm (Davlumbaz: 103 cm)',
      height: '210 cm (iç tavan H3 süper yüksek)',
      volume: '18.0 m³ dev hacim',
      pallets: '6 Euro palet'
    },
    pdfUrl: '/specs/daily-kamyonet-35s-35c.pdf',
    pdfName: 'DAILY PANELVAN 18M3 ÇİFT TEKER TEKNİK FÖY.pdf',
    priceRange: '2.340.000 TL (peşin) / 2.530.000 TL (kampanyalı)',
    campaignPriceText: '2.530.000 TL',
    cashPriceText: '2.340.000 TL',
    cashDiscountText: '190.000 TL',
    defaultLoan: 1000000,
    bodyType: 'panelvan'
  },

  // ── ŞASİ KAMYONET (B EHLİYET - 3.5 TON KAMYONET) ──
  {
    key: 'chassis_35s',
    category: 'kamyonet',
    categoryLabel: 'Kamyonet (B)',
    title: 'Daily 35S16 tek teker şasi',
    fullTitle: 'IVECO Daily 35S16 tek teker şasi (3450 / 3750 mm)',
    modelTitle: 'IVECO Daily 35S16 tek teker şasi (3450 / 3750 mm)',
    series: 'Daily 35S',
    wheelbase: '3450 - 3750 mm',
    payloadKg: 1500,
    volumeM3: 16,
    badge: 'B sınıfı • 3.5 ton kamyonet • Şehir içi serbest',
    license: 'B sınıfı (otomobil ehliyeti)',
    kantarLimit: 4130,
    unladenWeight: 2000,
    kantarStatus: 'exempt',
    kantarTitle: '3.5 ton kamyonet statüsünde (B sınıfı ehliyet)',
    kantarDesc: '2.000 kg şasi boş ağırlığı (üstyapı/kasa ağırlığı hariç), 3.500 kg azami yüklü ağırlık, şehir merkezine 7/24 takografsız serbest giriş. 3.50m - 4.30m kasa seçeneği.',
    dims: {
      length: '350 - 430 cm (Önerilen: 410 cm)',
      width: '215 - 235 cm (Önerilen: 215 cm)',
      height: '160 - 300 cm (Önerilen: 200 cm)',
      volume: '16.0 m³',
      pallets: '8 Euro palet'
    },
    pdfUrl: '/specs/daily-kamyonet-35s-35c.pdf',
    pdfName: 'DAILY KAMYONET TEKNİK FÖY .pdf',
    priceRange: '1.925.000 TL (peşin) / 2.115.000 TL (kampanyalı)',
    campaignPriceText: '2.115.000 TL',
    cashPriceText: '1.925.000 TL',
    cashDiscountText: '190.000 TL',
    defaultLoan: 1000000,
    bodyType: 'kapali_kutu'
  },
  {
    key: 'chassis_35c',
    category: 'kamyonet',
    categoryLabel: 'Kamyonet (B)',
    title: 'Daily 35C16 çift teker şasi',
    fullTitle: 'IVECO Daily 35C16 çift teker şasi (3450 / 3750 / 4100 mm)',
    modelTitle: 'IVECO Daily 35C16 çift teker şasi (3450 / 3750 / 4100 mm)',
    series: 'Daily 35C',
    wheelbase: '3450 - 4100 mm',
    payloadKg: 1500,
    volumeM3: 20,
    badge: 'B sınıfı • 3.5 ton kamyonet • Çift teker dayanımı',
    license: 'B sınıfı (otomobil ehliyeti)',
    kantarLimit: 4130,
    unladenWeight: 2200,
    kantarStatus: 'exempt',
    kantarTitle: '3.5 ton kamyonet statüsünde (B sınıfı ehliyet)',
    kantarDesc: '2.200 kg şasi boş ağırlığı (üstyapı/kasa ağırlığı hariç), 3.500 kg azami yüklü ağırlık. Çift tekerlekli C-profil ağır hizmet şasisi sayesinde yüksek taşıma mukavemetine sahiptir.',
    dims: {
      length: '350 - 480 cm (Önerilen: 430 cm)',
      width: '215 - 235 cm (Önerilen: 220 cm)',
      height: '160 - 300 cm (Önerilen: 210 cm)',
      volume: '20.0 m³',
      pallets: '8 - 10 Euro palet'
    },
    pdfUrl: '/specs/daily-kamyonet-35s-35c.pdf',
    pdfName: 'DAILY KAMYONET TEKNİK FÖY .pdf',
    priceRange: '2.055.000 TL (3450) / 2.085.000 TL (3750) / 2.215.000 TL (4100 Peşin)',
    campaignPriceText: '2.055.000 TL (3450) - 2.510.000 TL (4100 A8)',
    cashPriceText: '2.055.000 TL (3450) - 2.320.000 TL (4100 A8 Peşin)',
    cashDiscountText: '190.000 TL (4100 Şasi)',
    defaultLoan: 1000000,
    bodyType: 'kapali_kutu'
  },


  // ── KAMYON GRUBU (C EHLİYET - RESMİ KANTARLI) ──
  {
    key: 'truck_72c',
    category: 'kamyon',
    categoryLabel: 'Kamyon (C)',
    title: 'Daily 70C16 / 72C16 şasi kamyon',
    fullTitle: 'IVECO Daily 70C16 / 72C16 şasi kamyon (3750 / 4350 / 4750 mm)',
    modelTitle: 'IVECO Daily 70C16 / 72C16 şasi kamyon (3750 / 4350 / 4750 mm)',
    series: 'Daily 70C / 72C',
    wheelbase: '3750 - 4750 mm',
    payloadKg: 4800,
    volumeM3: 28,
    badge: '7.970 kg kantar • ~4.8 ton şasi kapasitesi',
    license: 'C sınıfı kamyon',
    kantarLimit: 7970,
    unladenWeight: 2400,
    kantarStatus: 'safe',
    kantarTitle: '7.970 kg ile Kantardan Geçer',
    kantarDesc: '2.400 kg çıplak şasi boş ağırlığı (şoför+yakıt dahil; üstyapı/kasa ağırlığı seçilen kasaya göre düşülür), 410 cm ila 590 cm kasa seçeneği, 3.0L 160 BG C-profil şasi.',
    dims: {
      length: '410 - 620 cm (Önerilen: 600 cm)',
      width: '215 - 235 cm (Önerilen: 225 cm)',
      height: '160 - 300 cm (Önerilen: 220 cm)',
      volume: '28.0 m³',
      pallets: '12 - 14 Euro palet'
    },
    pdfUrl: '/specs/daily-kamyon-70c-72c.pdf',
    pdfName: 'DAILY KAMYON TEKNİK FÖY.pdf',
    priceRange: '2.390.000 TL (3750 peşin) - 2.680.000 TL (4750 peşin)',
    campaignPriceText: '2.500.000 TL - 3.060.000 TL',
    cashPriceText: '2.390.000 TL - 2.800.000 TL',
    cashDiscountText: '110.000 TL - 260.000 TL',
    defaultLoan: 1500000,
    bodyType: 'frigo'
  },
  {
    key: 'truck_100e',
    category: 'kamyon',
    categoryLabel: 'Kamyon (C)',
    title: 'Eurocargo ML 100 E 19',
    fullTitle: 'IVECO Eurocargo ML 100 E 19 (3690 mm şasi)',
    modelTitle: 'IVECO Eurocargo ML 100 E 19 (3690 mm şasi)',
    series: 'Eurocargo 100E',
    wheelbase: '3690 mm',
    payloadKg: 6500,
    volumeM3: 35,
    badge: '10.875 kg kantar • 6.5 ton net yük',
    license: 'C sınıfı kamyon',
    kantarLimit: 10875,
    unladenWeight: 3680,
    kantarStatus: 'safe',
    kantarTitle: '10.875 kg ile Kantardan Geçer',
    kantarDesc: '3.680 kg boş ağırlık (şoför+yakıt dahil), 540 cm ila 575 cm kasa boyu, Tector motor.',
    dims: {
      length: '540 - 575 cm (Önerilen: 560 cm)',
      width: '225 - 245 cm',
      height: '220 - 240 cm',
      volume: '35.0 m³',
      pallets: '14 Euro palet'
    },
    pdfUrl: '/specs/eurocargo-ml100e19.pdf',
    pdfName: 'ML 100 E 19 TEKNİK FÖY .pdf',
    priceRange: '3.330.000 TL (peşin) / 3.590.000 TL (kampanyalı)',
    campaignPriceText: '3.590.000 TL',
    cashPriceText: '3.330.000 TL',
    cashDiscountText: '260.000 TL',
    defaultLoan: 1500000,
    bodyType: 'kayar_perde'
  },
  {
    key: 'truck_120e',
    category: 'kamyon',
    categoryLabel: 'Kamyon (C)',
    title: 'Eurocargo ML 120 EL 19',
    fullTitle: 'IVECO Eurocargo ML 120 EL 19 (3690 / 4185 mm şasi)',
    modelTitle: 'IVECO Eurocargo ML 120 EL 19 (3690 / 4185 mm şasi)',
    series: 'Eurocargo 120E',
    wheelbase: '3690 - 4185 mm',
    payloadKg: 8000,
    volumeM3: 42,
    badge: '12.950 kg kantar • 8.0 ton net yük',
    license: 'C sınıfı kamyon',
    kantarLimit: 12950,
    unladenWeight: 4000,
    kantarStatus: 'safe',
    kantarTitle: '12.950 kg ile Kantardan Geçer',
    kantarDesc: '4.000 kg boş ağırlık, 540 cm ila 650 cm kasa boyu seçeneği.',
    dims: {
      length: '540 - 650 cm (Önerilen: 630 cm)',
      width: '225 - 245 cm',
      height: '225 - 250 cm',
      volume: '42.0 m³',
      pallets: '14 - 16 Euro palet'
    },
    pdfUrl: '/specs/eurocargo-ml120el19.pdf',
    pdfName: 'ML 120 EL 19 TEKNİK FÖY .pdf',
    priceRange: '3.820.000 TL (peşin) / 4.080.000 TL (kampanyalı)',
    campaignPriceText: '4.080.000 TL',
    cashPriceText: '3.820.000 TL',
    cashDiscountText: '260.000 TL',
    defaultLoan: 2000000,
    bodyType: 'kayar_perde'
  },
  {
    key: 'truck_150e',
    category: 'kamyon',
    categoryLabel: 'Kamyon (C)',
    title: 'Eurocargo ML 150 E 21 / 22',
    fullTitle: 'IVECO Eurocargo ML 150 E 21 / 22 (4185 / 4455 / 5175 mm şasi)',
    modelTitle: 'IVECO Eurocargo ML 150 E 21 / 22 (4185 / 4455 / 5175 mm şasi)',
    series: 'Eurocargo 150E',
    wheelbase: '4185 - 5175 mm',
    payloadKg: 10500,
    volumeM3: 48,
    badge: '16.060 kg kantar • ~10.5 ton şasi kapasitesi',
    license: 'C sınıfı kamyon',
    kantarLimit: 16060,
    unladenWeight: 4750,
    kantarStatus: 'safe',
    kantarTitle: '16.060 kg ile Kantardan Geçer',
    kantarDesc: 'Tector 5 (4.5L 210 BG) / Tector 7 (6.7L 220 BG Yataklı Kabin) motor, 4.750 kg şasi boş ağırlığı, 6.20m - 7.50m kasa boyu seçeneği.',
    dims: {
      length: '650 - 750 cm (Önerilen: 710 cm)',
      width: '230 - 250 cm',
      height: '230 - 260 cm',
      volume: '48.0 m³',
      pallets: '16 - 18 Euro palet'
    },
    pdfUrl: '/specs/eurocargo-ml150e21.pdf',
    pdfName: 'ML 150 E 21 TEKNİK FÖY .pdf',
    priceRange: '4.080.000 TL (peşin) / 4.340.000 TL (kampanyalı)',
    campaignPriceText: '4.340.000 TL',
    cashPriceText: '4.080.000 TL',
    cashDiscountText: '260.000 TL',
    defaultLoan: 2000000,
    bodyType: 'kayar_perde'
  },
  {
    key: 'truck_160e',
    category: 'kamyon',
    categoryLabel: 'Kamyon (C)',
    title: 'Eurocargo ML 160 E 32P',
    fullTitle: 'IVECO Eurocargo ML 160 E 32P (5670 mm şasi)',
    modelTitle: 'IVECO Eurocargo ML 160 E 32P (5670 mm şasi)',
    series: 'Eurocargo 160',
    wheelbase: '5670 mm',
    payloadKg: 11000,
    volumeM3: 54,
    badge: '17.080 kg kantar • 11.0 ton net yük',
    license: 'C sınıfı kamyon',
    kantarLimit: 17080,
    unladenWeight: 5475,
    kantarStatus: 'safe',
    kantarTitle: '17.080 kg ile Kantardan Geçer',
    kantarDesc: 'Havalı süspansiyonlu, dingilsiz 5.475 kg boş ağırlık, 7.50m - 8.20m dev kasa hacmi.',
    dims: {
      length: '750 - 820 cm (Önerilen: 780 cm)',
      width: '230 - 255 cm',
      height: '240 - 270 cm',
      volume: '54.0 m³',
      pallets: '18 - 20 Euro palet'
    },
    pdfUrl: '/specs/eurocargo-ml160e32p.pdf',
    pdfName: 'ML 160 E 32P TEKNİK FÖY .pdf',
    priceRange: '4.570.000 TL (peşin) / 4.830.000 TL (kampanyalı)',
    campaignPriceText: '4.830.000 TL',
    cashPriceText: '4.570.000 TL',
    cashDiscountText: '260.000 TL',
    defaultLoan: 2500000,
    bodyType: 'kayar_perde'
  },
  {
    key: 'truck_10teker',
    category: 'kamyon',
    categoryLabel: '10 teker kamyon (C)',
    title: 'Eurocargo 10 teker (16 ton net yük)',
    fullTitle: 'IVECO Eurocargo ML 160/180/260 (6x2 - 10 Teker / 3 Dingil)',
    modelTitle: 'IVECO Eurocargo 10 teker ML 160/180 (6x2 ilave dingilli)',
    series: 'Eurocargo 10 teker',
    wheelbase: '4815 - 5670 mm (ilave dingilli)',
    payloadKg: 16000,
    volumeM3: 60,
    badge: '26.000 kg kantar • 16.0 ton net yük • 10 teker',
    license: 'C sınıfı kamyon',
    kantarLimit: 26000,
    unladenWeight: 6800,
    kantarStatus: 'safe',
    kantarTitle: '26.000 kg ile kantardan geçer (10 teker 3 dingil)',
    kantarDesc: 'Tector 7 motor (320 BG), 6x2 çift dingilli / kaldırılabilir 3. dingil, 16 Ton net taşıma kapasitesi, 8.40m dev kasa boyu.',
    dims: {
      length: '820 - 860 cm (Önerilen: 840 cm)',
      width: '245 - 255 cm',
      height: '240 - 270 cm',
      volume: '60.0 m³',
      pallets: '20 - 22 Euro palet'
    },
    pdfUrl: '/specs/eurocargo-ml160e32p.pdf',
    pdfName: 'ML 160 E 32P 10 TEKER TEKNİK FÖY .pdf',
    priceRange: '4.570.000 TL (4x2 baz şasi peşin) / 4.830.000 TL (kampanyalı — 3. dingil üstyapı hariç)',
    campaignPriceText: '4.830.000 TL (4x2 baz şasi)',
    cashPriceText: '4.570.000 TL (4x2 baz şasi)',
    cashDiscountText: '260.000 TL',
    defaultLoan: 2500000,
    bodyType: 'kayar_perde'
  },

  // ── AĞIR ŞANTİYE & HAFRİYAT (T-WAY SERİSİ) ──
  {
    key: 'tway_10teker_540',
    category: 'hafriyat',
    categoryLabel: '10 teker hafriyat (T-Way)',
    title: 'T-Way 10 Teker Hafriyat 540 BG (6x4)',
    fullTitle: 'IVECO T-Way AD 380T 54 (6x4 - 10 teker 540 BG damper/hafriyat)',
    modelTitle: 'IVECO T-Way AD 380T 54 6x4 (10 teker 540 BG hafriyat damperi)',
    series: 'T-Way 10 Teker 540',
    wheelbase: '3500 - 3800 mm (Ağır Hizmet 6x4)',
    payloadKg: 15000,
    volumeM3: 18,
    badge: '6x4 çift çeker • 540 BG Cursor 13 • 10 teker hafriyat',
    license: 'C sınıfı kamyon',
    kantarLimit: 26000,
    unladenWeight: 11500,
    kantarStatus: 'safe',
    kantarTitle: '26.000 kg karayolları kantarı / 41.000 kg şantiye GVW',
    kantarDesc: 'Cursor 13 (540 BG / 2.500 Nm Tork), 16 ileri Hi-Tronix otomatik şanzıman (Rocking Mode), ağır hizmet poyra redüksiyonlu 6x4 çift çeker akslar, 16-18 m³ Hardox 450 hafriyat damperi.',
    dims: {
      length: '540 cm (damper kasa)',
      width: '240 cm',
      height: '150 cm',
      volume: '18.0 m³',
      pallets: 'Hardox 450 damper'
    },
    pdfUrl: '/specs/t-way-ad380t54-tipper.pdf',
    pdfName: 'Teknik Foy_T-Way_AD380T54_Rigid_6x4_Tipper.pdf',
    priceRange: "Fiyatlandırma için satış sorumlusu ile görüşün",
    isTway: true,
    consultPrompt: "Fiyatlandırma için satış sorumlusu ile görüşün",
    defaultLoan: 3000000,
    bodyType: 'damper'
  },
  {
    key: 'tway_10teker_460',
    category: 'hafriyat',
    categoryLabel: '10 teker hafriyat (T-Way)',
    title: 'T-Way 10 Teker Hafriyat 460 BG (6x4)',
    fullTitle: 'IVECO T-Way AD 380T 46 (6x4 - 10 teker 460 BG damper/hafriyat)',
    modelTitle: 'IVECO T-Way AD 380T 46 6x4 (10 teker 460 BG hafriyat damperi)',
    series: 'T-Way 10 Teker 460',
    wheelbase: '3500 - 3800 mm (Ağır Hizmet 6x4)',
    payloadKg: 15000,
    volumeM3: 18,
    badge: '6x4 çift çeker • 460 BG Cursor 11/13 • 10 teker hafriyat',
    license: 'C sınıfı kamyon',
    kantarLimit: 26000,
    unladenWeight: 11200,
    kantarStatus: 'safe',
    kantarTitle: '26.000 kg karayolları kantarı / 41.000 kg şantiye GVW',
    kantarDesc: 'Cursor 11/13 (460 BG / 2.150 Nm Tork), 16 ileri Hi-Tronix, 6x4 çift çeker ağır hizmet poyra redüksiyonlu akslar, 16-18 m³ Hardox hafriyat damperi.',
    dims: {
      length: '540 cm (damper kasa)',
      width: '240 cm',
      height: '150 cm',
      volume: '18.0 m³',
      pallets: 'Hardox 450 damper'
    },
    pdfUrl: '/specs/t-way-ad380t54-tipper.pdf',
    pdfName: 'T-WAY AD 380T 46 6x4 HAFRİYAT TEKNİK FÖY.pdf',
    priceRange: "Fiyatlandırma için satış sorumlusu ile görüşün",
    isTway: true,
    consultPrompt: "Fiyatlandırma için satış sorumlusu ile görüşün",
    defaultLoan: 3000000,
    bodyType: 'damper'
  },
  {
    key: 'tway_12teker_540',
    category: 'hafriyat',
    categoryLabel: '12 teker hafriyat (T-Way)',
    title: 'T-Way 12 teker ağır hafriyat 460 BG (8x4)',
    fullTitle: 'IVECO T-Way AD 410T 46 (8x4 - 12 teker 460 BG ağır hafriyat damperi)',
    modelTitle: 'IVECO T-Way AD 410T 46 8x4 (12 teker 460 BG ağır hafriyat)',
    series: 'T-Way 12 Teker 460',
    wheelbase: '4350 - 4750 mm (10 mm Çelik Şasi)',
    payloadKg: 18000,
    volumeM3: 24,
    badge: '8x4 çift çeker • 460 BG Cursor 11/13 • 12 teker ağır hafriyat',
    license: 'C sınıfı kamyon',
    kantarLimit: 32000,
    unladenWeight: 14000,
    kantarStatus: 'safe',
    kantarTitle: '32.000 kg karayolları kantarı / 50.000 kg şantiye GVW',
    kantarDesc: 'Cursor 11/13 (460 BG / 2.150 Nm Tork), 16 ileri Hi-Tronix otomatik, 10 mm şasi et kalınlığı, ön çift yönlendirilebilir dümen aksı + arka çift çeker tandem akslar, 22-24 m³ Hardox 450/500 kaya ve hafriyat damperi.',
    dims: {
      length: '640 cm (damper kasa)',
      width: '240 cm',
      height: '160 cm',
      volume: '22.0 - 24.0 m³',
      pallets: 'Hardox kaya damperi'
    },
    pdfUrl: '/specs/t-way-ad410t54-tipper.pdf',
    pdfName: 'Teknik Foy_TW_Rigid_8x4_AD410T46.pdf',
    priceRange: '5.850.000 TL (nakit) / 6.175.000 TL (liste)',
    campaignPriceText: '6.175.000 TL',
    cashPriceText: '5.850.000 TL',
    cashDiscountText: '325.000 TL',
    currency: 'TRY',
    isTway: false,
    defaultLoan: 3000000,
    bodyType: 'damper'
  },
  {
    key: 'tway_12teker_460',
    category: 'hafriyat',
    categoryLabel: '12 teker beton mikseri (T-Way)',
    title: 'T-Way 12 teker beton mikseri 460 BG (8x4)',
    fullTitle: 'IVECO T-Way AD 410T 46 (8x4 - 12 teker 460 BG beton mikseri şasisi)',
    modelTitle: 'IVECO T-Way AD 410T 46 8x4 (12 teker 460 BG beton mikseri şasisi)',
    series: 'T-Way 12 Teker 460',
    wheelbase: '4350 - 4750 mm (10 mm Şasi)',
    payloadKg: 18000,
    volumeM3: 24,
    badge: '8x4 çift çeker • 460 BG Cursor 11/13 • 12 teker beton mikseri',
    license: 'C sınıfı kamyon',
    kantarLimit: 32000,
    unladenWeight: 13800,
    kantarStatus: 'safe',
    kantarTitle: '32.000 kg karayolları kantarı / 50.000 kg şantiye GVW',
    kantarDesc: 'Cursor 11/13 (460 BG / 2.150 Nm Tork), 16 ileri Hi-Tronix, 8x4 çift çeker 4 aks, 10-12 m³ hazır beton mikseri üstyapısına tam uyumlu ağır şantiye şasisi.',
    dims: {
      length: '10–12 m³ beton mikseri',
      width: '240 cm',
      height: '160 cm',
      volume: '10 - 12 m³ Mikser',
      pallets: 'Beton mikseri şasisi'
    },
    pdfUrl: '/specs/t-way-ad410t46b-mixer.pdf',
    pdfName: 'Teknik Foy_TW_Rigid_8x4_AD410T46.pdf',
    priceRange: '5.750.000 TL (nakit) / 6.075.000 TL (liste)',
    campaignPriceText: '6.075.000 TL',
    cashPriceText: '5.750.000 TL',
    cashDiscountText: '325.000 TL',
    currency: 'TRY',
    isTway: false,
    defaultLoan: 3000000,
    bodyType: 'damper'
  },

  // ── AĞIR VASITA & ÇEKİCİ ──
  {
    key: 'tractor_sway',
    category: 'cekici',
    categoryLabel: 'Çekici (CE)',
    title: 'IVECO S-Way 500 / 580 Çekici',
    fullTitle: 'IVECO S-Way 500 / 580 çekici (Cursor 13)',
    modelTitle: 'IVECO S-Way 500 / 580 çekici (Cursor 13)',
    series: 'S-Way 500',
    wheelbase: '3800 mm',
    payloadKg: 25000,
    volumeM3: 92,
    badge: '40.000+ kg uluslararası tır katarı',
    license: 'CE sınıfı ehliyet',
    kantarLimit: 40000,
    unladenWeight: 7800,
    kantarStatus: 'safe',
    kantarTitle: '40.000+ kg uluslararası tır katar limiti',
    kantarDesc: 'Cursor 13 motor, Hi-Tronix şanzıman ve yüksek tavan çift yataklı kabin.',
    dims: {
      length: '1360 cm (Dorse)',
      width: '248 cm',
      height: '270 - 300 cm',
      volume: '90 - 100 m³',
      pallets: '33 Euro palet'
    },
    pdfUrl: '/specs/s-way-500-full-plus.pdf',
    pdfName: 'S-WAY 500 FULL PLUS TEKNİK FÖY .pdf',
    priceRange: '123.000 € (500 Full Plus) / 126.000 € (580) / 131.000 € (Diamond)',
    currency: 'EUR',
    displayPrice: '123.000 € – 131.000 €',
    modelsDetail: '500 Full Plus: 123.000 € • 580 Full Plus: 126.000 € • 580 Diamond: 131.000 €',
    defaultLoan: 3000000,
    bodyType: 'kayar_perde'
  }
];


export default function PublicVehicleFinder() {
  const [searchParams] = useSearchParams();
  const activePartner = useMemo(() => resolvePartnerFromSearchParams(searchParams), [searchParams]);
  const lockedBank = useMemo(() => resolveBankFromSearchParams(searchParams), [searchParams]);
  // Portal varsayılan açık tema; eski koyu görünüm ?tema=koyu ile açılabilir
  const portalLight = searchParams.get('tema') !== 'koyu';
  useLayoutEffect(() => {
    if (!portalLight) return undefined;
    startLightTheme();
    return () => stopLightTheme();
  }, [portalLight]);
  const detectedReferrerChannel = useMemo(() => {
    if (typeof document === 'undefined' || !document.referrer) return '';
    const r = document.referrer.toLowerCase();
    if (r.includes('linkedin') || r.includes('lnkd.in')) return 'linkedin';
    if (r.includes('instagram')) return 'instagram';
    if (r.includes('facebook') || r.includes('fb.')) return 'facebook';
    return '';
  }, []);
  const refCode = searchParams.get('ref') || searchParams.get('src') || searchParams.get('source') || detectedReferrerChannel || (lockedBank ? `banka_${lockedBank.id}` : (activePartner ? `partner_${activePartner.id}` : 'wa_durum'));
  const customerIdParam = searchParams.get('cid') || searchParams.get('customer_id');
  const companyParam = searchParams.get('company') || searchParams.get('firma') || searchParams.get('comp') || '';
  const nameParam = searchParams.get('name') || searchParams.get('yetkili') || '';
  const phoneParam = searchParams.get('phone') || searchParams.get('tel') || '';
  const sectorParam = searchParams.get('sector') || '';
  const groupsParam = searchParams.get('groups') || searchParams.get('araclar') || '';
  const allowedGroups = useMemo(() => {
    if (!groupsParam) return [];
    const tokens = groupsParam.toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    const out = new Set();
    tokens.forEach(t => {
      if (t === 'daily' || t === 'daily35' || t === 'daily35_chassis' || t === 'kamyonet') out.add('daily35_chassis');
      if (t === 'panelvan' || t === 'daily35_van' || t === 'van') out.add('daily35_van');
      if (t === 'daily70' || t === '70c' || t === '72c') out.add('daily70');
      if (t === 'eurocargo' || t === 'kamyon') out.add('eurocargo');
      if (t === 'sway' || t === 's-way' || t === 'cekici' || t === 'tir') out.add('sway');
      if (t === 'tway' || t === 't-way' || t === 'mikser' || t === 'hafriyat' || t === 'santiye') out.add('tway');
    });
    return Array.from(out);
  }, [groupsParam]);
  const payloadParam = searchParams.get('payload') || searchParams.get('tonaj') || '';
  const volumeParam = searchParams.get('volume') || searchParams.get('hacim') || '';
  const bodyParam = searchParams.get('body') || searchParams.get('kasa') || '';
  const modelParam = searchParams.get('model') || searchParams.get('arac') || '';

  const location = useLocation();
  const isAdminMode = searchParams.get('admin') === 'true';
  const isTestRoute = isAdminMode;
  const isPreviewMode = isAdminMode || searchParams.get('preview') === 'true';
  const isVipCustomer = Boolean(customerIdParam || companyParam || nameParam || phoneParam);

  const tabFromUrl = searchParams.get('tab');
  const path = location.pathname;
  let initialTab = 'fiyatlar';
  if (tabFromUrl === 'krediler' || path === '/krediler' || path === '/iveco-finansman') {
    initialTab = 'krediler';
  }

  const [activeMainTab, setActiveMainTab] = useState(initialTab);
  const isFromLinkedIn = refCode === 'linkedin' || searchParams.get('source') === 'linkedin';
  const isMobile = typeof window !== 'undefined' ? window.innerWidth <= 768 : false;
  const [isMobileView, setIsMobileView] = useState(isMobile);
  const [tcmbEurRate, setTcmbEurRate] = useState(38.50);
  const [kvkkApprovedOnline, setKvkkApprovedOnline] = useState(false);

  useEffect(() => {
    const cidNum = parseInt(customerIdParam, 10);
    if (cidNum > 0) {
      crmApi.getPublicConsentStatus?.(cidNum).then(res => {
        if (res?.data?.kvkk_consent === 'approved') setKvkkApprovedOnline(true);
      }).catch(() => {});
    }
  }, [customerIdParam]);

  const handlePortalKvkkApprove = async () => {
    const cidNum = parseInt(customerIdParam, 10);
    try {
      await crmApi.submitPublicConsent?.({
        cid: cidNum > 0 ? cidNum : undefined,
        phone: phoneParam || undefined,
        kvkk_approved: true,
        iys_approved: true,
        source: 'vip_portal',
      });
      setKvkkApprovedOnline(true);
      toast.success('KVKK ve kampanya bilgilendirme onayınız kaydedildi.');
    } catch (_) {
      setKvkkApprovedOnline(true);
    }
  };

  useEffect(() => {
    let active = true;
    fetchTcmbEurRate().then(info => {
      if (active && info?.rate > 0) {
        setTcmbEurRate(info.rate);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const onResize = () => setIsMobileView(window.innerWidth <= 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const [showMoreTabsMobile, setShowMoreTabsMobile] = useState(false);
  const [showTechDetailsMobile, setShowTechDetailsMobile] = useState(false);
  const [showAllLoansMobile, setShowAllLoansMobile] = useState(false);
  const [showSmartHub, setShowSmartHub] = useState(false);
  const [showBodyworkGallery, setShowBodyworkGallery] = useState(false);
  // Fiyat listesinde ekranda tek araç açıksa mobil alt bardaki 'Fiyat sor' o aracı sorar
  const catalogFocusRef = React.useRef(null);

  useEffect(() => {
    const handleOpenSmartHub = () => setShowSmartHub(true);
    window.addEventListener('iveco:select-smart-action', handleOpenSmartHub);
    return () => window.removeEventListener('iveco:select-smart-action', handleOpenSmartHub);
  }, []);

  const [step, setStep] = useState(1);
  const [selectorMode, setSelectorMode] = useState(modelParam ? 'catalog' : 'slider');
  const [selectedCategoryTab, setSelectedCategoryTab] = useState('all');
  const [selectedModelKey, setSelectedModelKey] = useState(modelParam || null);
  const [selectedSector, setSelectedSector] = useState(
    SECTORS.some(s => s.id === sectorParam) ? sectorParam : 'gida_frigo'
  );
  
  // Tonaj & Hacim State'leri
  const [payloadKg, setPayloadKg] = useState(
    payloadParam && !isNaN(Number(payloadParam)) ? Number(payloadParam) : 4800
  );
  const [volumeM3, setVolumeM3] = useState(
    volumeParam && !isNaN(Number(volumeParam)) ? Number(volumeParam) : 28
  );
  const [customDims, setCustomDims] = useState(false);
  const [bodyLengthCm, setBodyLengthCm] = useState(580);
  const [bodyWidthCm, setBodyWidthCm] = useState(225);
  const [bodyHeightCm, setBodyHeightCm] = useState(220);
  const [selectedBody, setSelectedBody] = useState(
    BODY_TYPES.some(b => b.id === bodyParam) ? bodyParam : 'frigo'
  );
  const [selectedCatalogOverride, setSelectedCatalogOverride] = useState(null);

  // Doğrudan Araç Seçimi & Sürgü Etkileşim Fonksiyonları
  const handleSelectVehicle = (modelKeyOrObj) => {
    const isObj = modelKeyOrObj && typeof modelKeyOrObj === 'object';
    const modelKey = isObj ? (modelKeyOrObj.finderKey || modelKeyOrObj.id || modelKeyOrObj.key) : modelKeyOrObj;
    setSelectedCatalogOverride(isObj ? modelKeyOrObj : null);

    let item = VEHICLE_CATALOG.find(v => v.key === modelKey);
    if (!item && typeof modelKey === 'string') {
      const lower = modelKey.toLowerCase();
      if (lower.includes('tway') || lower.includes('t-way')) {
        if (lower.includes('12') && lower.includes('460')) item = VEHICLE_CATALOG.find(v => v.key === 'tway_12teker_460');
        else if (lower.includes('12')) item = VEHICLE_CATALOG.find(v => v.key === 'tway_12teker_540');
        else if (lower.includes('460')) item = VEHICLE_CATALOG.find(v => v.key === 'tway_10teker_460');
        else item = VEHICLE_CATALOG.find(v => v.key === 'tway_10teker_540');
      } else if (lower.includes('sway') || lower.includes('s-way')) {
        item = VEHICLE_CATALOG.find(v => v.key === 'tractor_sway');
      } else if (lower.includes('70c') || lower.includes('72c')) {
        item = VEHICLE_CATALOG.find(v => v.key === 'truck_72c');
      } else if (lower.includes('150e')) {
        item = VEHICLE_CATALOG.find(v => v.key === 'truck_150e');
      } else if (lower.includes('160e')) {
        item = VEHICLE_CATALOG.find(v => v.key === 'truck_160e');
      } else if (lower.includes('120e')) {
        item = VEHICLE_CATALOG.find(v => v.key === 'truck_120e');
      } else if (lower.includes('100e')) {
        item = VEHICLE_CATALOG.find(v => v.key === 'truck_100e');
      } else if (lower.includes('van') || lower.includes('panelvan')) {
        if (lower.includes('h3') || lower.includes('18')) item = VEHICLE_CATALOG.find(v => v.key === 'panelvan_18');
        else if (lower.includes('4100') || lower.includes('16')) item = VEHICLE_CATALOG.find(v => v.key === 'panelvan_16');
        else item = VEHICLE_CATALOG.find(v => v.key === 'panelvan_12');
      } else if (lower.includes('35c')) {
        item = VEHICLE_CATALOG.find(v => v.key === 'chassis_35c');
      } else if (lower.includes('35s')) {
        item = VEHICLE_CATALOG.find(v => v.key === 'chassis_35s');
      }
    }
    if (!item) return;
    setSelectedModelKey(item.key);
    setPayloadKg(item.payloadKg);
    setVolumeM3(item.volumeM3);
    setSelectedBody(item.bodyType || 'kapali_kutu');
    setCustomDims(false);
    toast.success(`${isObj && modelKeyOrObj.model ? modelKeyOrObj.model : item.title} seçildi`);
  };

  const handlePayloadChange = (val) => {
    setSelectedModelKey(null);
    setSelectedCatalogOverride(null);
    setPayloadKg(val);
  };

  const handleVolumeChange = (val) => {
    setSelectedModelKey(null);
    setSelectedCatalogOverride(null);
    setVolumeM3(val);
  };

  // URL'den gelen modelParam parametresini otomatik seç (T-Way kısayolları dahil)
  useEffect(() => {
    if (modelParam) {
      const lower = modelParam.toLowerCase();
      let matchedKey = null;
      if (lower === 'tway_10teker_540' || lower === 'tway_10_540' || lower === 'tway10_540') matchedKey = 'tway_10teker_540';
      else if (lower === 'tway_10teker_460' || lower === 'tway_10_460' || lower === 'tway10_460') matchedKey = 'tway_10teker_460';
      else if (lower === 'tway_12teker_540' || lower === 'tway_12_540' || lower === 'tway12_540') matchedKey = 'tway_12teker_540';
      else if (lower === 'tway_12teker_460' || lower === 'tway_12_460' || lower === 'tway12_460') matchedKey = 'tway_12teker_460';
      else if (lower.includes('12') && lower.includes('tway')) matchedKey = 'tway_12teker_540';
      else if (lower.includes('10') && lower.includes('tway')) matchedKey = 'tway_10teker_540';
      else if (lower === 'tway' || lower === 't-way') matchedKey = 'tway_10teker_540';
      else {
        const found = VEHICLE_CATALOG.find(v => v.key.toLowerCase() === lower);
        if (found) matchedKey = found.key;
      }
      if (matchedKey) {
        handleSelectVehicle(matchedKey);
      }
    }
  }, [modelParam]);

  // Kredi Parametreleri (Çoklu Banka & Tutar Kırılımları - Ekim 2026 Kampanyaları)
  const [selectedBankId, setSelectedBankId] = useState(lockedBank?.id || 'teb_cetelem');
  const [selectedTierId, setSelectedTierId] = useState('all');
  const [selectedCampaignId, setSelectedCampaignId] = useState(null);

  // İhracatçı Euro Kredisi State'leri (S-Way, T-Way ve Uluslararası Nakliye İçin)
  const [loanCurrencyMode, setLoanCurrencyMode] = useState(() => {
    const loanParam = (searchParams.get('loan') || searchParams.get('kredi') || searchParams.get('currency') || '').toLowerCase();
    const rCode = (searchParams.get('ref') || '').toLowerCase();
    return (loanParam === 'eur' || loanParam === 'euro' || rCode.includes('ihracat') || rCode.includes('euro')) ? 'EUR' : 'TRY';
  });
  const [selectedEurBankId, setSelectedEurBankId] = useState(
    lockedBank?.hasEurCampaigns ? lockedBank.id : 'kuveyt_turk'
  );
  const [selectedEurCampaignId, setSelectedEurCampaignId] = useState(null);

  useEffect(() => {
    if (lockedBank?.id) {
      setSelectedBankId(lockedBank.id);
      if (lockedBank.hasEurCampaigns) {
        setSelectedEurBankId(lockedBank.id);
      } else {
        setLoanCurrencyMode('TRY');
      }
    }
  }, [lockedBank?.id, lockedBank?.hasEurCampaigns]);

  // VIP Test & Simülasyon Paneli State'leri (Satış Sorumlusu: Can Murat Onay)
  const [showTestPanel, setShowTestPanel] = useState(false);
  const [testGenCompany, setTestGenCompany] = useState(companyParam || 'Öz Karadeniz Lojistik Ltd.');
  const [testGenPhone, setTestGenPhone] = useState(phoneParam || SALES_REP.phoneDisplay);
  const [testSimulationResult, setTestSimulationResult] = useState(null);

  // Müşteriye Prestijli Link & Teklif Gönderme Masası (WhatsApp / E-Posta / QR / vCard)
  const [showSendModal, setShowSendModal] = useState(false);
  const [sendCompany, setSendCompany] = useState(companyParam || 'Öz Karadeniz Lojistik Ltd.');
  const [sendPhone, setSendPhone] = useState(phoneParam || SALES_REP.phoneDisplay);
  const [sendEmail, setSendEmail] = useState('');
  const [sendContactName, setSendContactName] = useState(nameParam || '');
  const [sendTemplate, setSendTemplate] = useState('vip'); // 'vip' | 'quick' | 'heavy'
  const [showQrCode, setShowQrCode] = useState(false);

  // Ortağa / Muhasebeciye Tüm Hesabı WhatsApp'tan Gönderme Penceresi
  const [partnerShareModal, setPartnerShareModal] = useState(null);
  const [showKvkkModal, setShowKvkkModal] = useState(false);
  const [partnerTargetPhone, setPartnerTargetPhone] = useState(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem('iveco_partner_share_phone_v1') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    const onOpenPartnerShare = (e) => {
      const detail = e?.detail;
      if (detail?.text) {
        setPartnerShareModal({
          text: detail.text,
          title: detail.title || 'IVECO 2026 hesap özeti'
        });
        toast.success('Tüm hesap özeti hazırlandı ve panoya kopyalandı');
      }
    };
    window.addEventListener('iveco:open-partner-share', onOpenPartnerShare);
    return () => window.removeEventListener('iveco:open-partner-share', onOpenPartnerShare);
  }, []);

  useEffect(() => {
    if (companyParam) {
      setSendCompany(companyParam);
      setTestGenCompany(companyParam);
    }
    if (phoneParam) {
      setSendPhone(phoneParam);
      setTestGenPhone(phoneParam);
    }
    if (nameParam) setSendContactName(nameParam);
  }, [companyParam, phoneParam, nameParam]);

  // Müşteri İletişim Formu (URL Linkinden veya Tarayıcı Hafızasından Otomatik Doldurma)
  const storedVisitorProfile = useMemo(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem('iveco_visitor_profile_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }, []);

  // Eğer linkte özel bir firma adı (?company=...) varsa ve tarayıcı hafızasındaki firma ile uyuşmuyorsa,
  // başka müşterinin eski telefon numarasının bu yeni firma linkine yapışmasını KESİN OLARAK engelle!
  const isMailChannelLink = (refCode || '').toLowerCase().includes('mail');
  const isStoredProfileMatchingCompany =
    !companyParam ||
    (storedVisitorProfile.company &&
      storedVisitorProfile.company.trim().toLowerCase() === companyParam.trim().toLowerCase());
  const safeInitialPhone = isMailChannelLink
    ? ''
    : (phoneParam || (isStoredProfileMatchingCompany ? (storedVisitorProfile.phone || '') : ''));

  const [customerName, setCustomerName] = useState(nameParam || (isStoredProfileMatchingCompany ? (storedVisitorProfile.name || '') : ''));
  const [customerCompany, setCustomerCompany] = useState(companyParam || storedVisitorProfile.company || '');
  const [customerPhone, setCustomerPhone] = useState(safeInitialPhone);
  const [customerCity, setCustomerCity] = useState('Samsun');
  const [customerNotes, setCustomerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [quickPhoneInput, setQuickPhoneInput] = useState(safeInitialPhone);
  const [quickNameInput, setQuickNameInput] = useState(companyParam || nameParam || storedVisitorProfile.company || storedVisitorProfile.name || '');
  const [quickPhoneUnlocked, setQuickPhoneUnlocked] = useState(Boolean(safeInitialPhone));

  // Aktif İnceleme Süresi Sayacı: Sekme arka planda (uykuda) kaldığında sayacı durdurur,
  // böylece akşamdan açık kalan sekmelerde "1106 dk" gibi gerçek dışı süreler oluşmaz.
  const activeSecondsRef = React.useRef(1);
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        activeSecondsRef.current = Math.min(activeSecondsRef.current + 1, 540);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // ── KESİN ŞASİ, KASA BOYUTLARI VE KANTAR EŞLEŞTİRME MOTORU ──────
  const matched = useMemo(() => {
    // 1. Müşteri doğrudan katalogdan araç seçtiyse:
    if (selectedModelKey) {
      const item = VEHICLE_CATALOG.find(v => v.key === selectedModelKey);
      if (item) {
        const multiRecs = [];
        if (item.payloadKg <= 5000 || item.category === 'panelvan' || item.key === 'chassis_35s' || item.key === 'chassis_35c' || item.key === 'truck_72c') {
          if (item.key !== 'chassis_35c') {
            multiRecs.push({
              key: 'chassis_35c',
              title: 'Daily 35C16 çift teker kamyonet',
              badge: 'B ehliyet • Kamyonet ruhsatlı • Çift teker',
              reason: 'Kamyonet statüsünde olup B sınıfı ehliyetle kullanılır, takograf muafiyeti vardır. Çift tekerlekli C-şasisiyle yüksek yük dayanımına sahiptir.',
              icon: ''
            });
          }
          if (item.category !== 'panelvan') {
            multiRecs.push({
              key: 'panelvan_16',
              title: 'Daily Panelvan (12 m³ / 16 m³ / 18 m³ Çift Teker)',
              badge: 'Fabrika sac kasa • 3.5 ton kamyonet • Hemen teslim',
              reason: 'Harici kasa yaptırma masrafı ve süresi olmadan anahtar teslim. Şehir içi dağıtım, kargo ve lojistikte 18 m³e varan dev iç hacim.',
              icon: ''
            });
          } else {
            if (item.key !== 'panelvan_18') {
              multiRecs.push({
                key: 'panelvan_18',
                title: 'Daily 35C16 panelvan 18 m³ (çift teker)',
                badge: '18 m³ dev hacim • H3 yüksek tavan • B ehliyet',
                reason: 'Süper yüksek tavan (2.10m), çift tekerlekli ağır hizmet yürüyen aksamı ve 18 m³ maksimum yükleme alanı.',
                icon: ''
              });
            }
            if (item.key !== 'panelvan_12') {
              multiRecs.push({
                key: 'panelvan_12',
                title: 'Daily 35S16 panelvan 12 m³ (3520 şasi)',
                badge: '12 m³ şehir içi • B ehliyet • Kıvrak gövde',
                reason: 'Kompakt 3520 mm şasi, dar sokaklarda üstün manevra kabiliyeti ve 12 m³ pratik sac kargo alanı.',
                icon: ''
              });
            }
          }
          if (item.key !== 'truck_72c' && item.payloadKg >= 3000) {
            multiRecs.push({
              key: 'truck_72c',
              title: 'Daily 72C16 şasi kamyon (7.970 kg kantar)',
              badge: '7.970 kg kantar • 4.8 ton net yük',
              reason: 'Resmi kantar tescili ile 4.8 ton net yük taşımak ve 6.20 metreye kadar kasa koymak isteyenler için sınıfının lideri.',
              icon: ''
            });
          }
        }

        // T-Way Ağır Şantiye Modelleri Arası Geçiş Önerileri
        if (item.category === 'hafriyat' || item.key.startsWith('tway_')) {
          if (item.key === 'tway_10teker_540') {
            multiRecs.push({
              key: 'tway_10teker_460',
              title: 'T-Way 10 Teker Hafriyat 460 BG (6x4)',
              badge: 'Ekonomik 460 BG • 6x4 çift çeker',
              reason: 'Aynı 26.000 kg karayolları kantar geçeri ve çift çeker gücü, daha optimize yakıt tüketimli Cursor 11/13 460 BG motor seçeneği.',
              icon: ''
            });
            multiRecs.push({
              key: 'tway_12teker_540',
              title: 'T-Way 12 Teker Hafriyat 460 BG (8x4)',
              badge: '32.000 kg kantar • 50 ton GVW • 8x4 damper',
              reason: '4 aks (ön çift dümen, arka çift tandem çeker) ile 32 ton yasal kantar ve 50 ton şantiye taşıma kapasitesi.',
              icon: ''
            });
          } else if (item.key === 'tway_10teker_460') {
            multiRecs.push({
              key: 'tway_10teker_540',
              title: 'T-Way 10 Teker Hafriyat 540 BG (6x4)',
              badge: '540 BG Cursor 13 • 2.500 Nm zirve tork',
              reason: 'Zorlu rampa, derin çamur ve ağır ocak şartları için sınıfının en yüksek motor gücü ve tork kapasitesi.',
              icon: ''
            });
            multiRecs.push({
              key: 'tway_12teker_540',
              title: 'T-Way 12 Teker Hafriyat 460 BG (8x4)',
              badge: '32.000 kg Kantar • 8x4 12 Teker',
              reason: 'Daha yüksek kasa hacmi (22-24 m³) ve 32 ton yasal kantar için 4 akslı 8x4 şantiye şasisi.',
              icon: ''
            });
          } else if (item.key === 'tway_12teker_540') {
            multiRecs.push({
              key: 'tway_12teker_460',
              title: 'T-Way 12 Teker Beton Mikseri 460 BG (8x4)',
              badge: '10–12 m³ mikser • 460 BG • 8x4 12 teker',
              reason: '32 ton yasal kantar geçeri ve 12 teker dengesiyle hazır beton mikseri üstyapısına tam uyumlu şasi.',
              icon: ''
            });
            multiRecs.push({
              key: 'tway_10teker_540',
              title: 'T-Way 10 Teker Hafriyat 540 BG (6x4)',
              badge: 'Kıvrak 6x4 şasi • 540 BG Cursor 13',
              reason: 'Daha kısa dingil mesafesi, dar şantiye yollarında üstün manevra ve 540 BG güç.',
              icon: ''
            });
          } else if (item.key === 'tway_12teker_460') {
            multiRecs.push({
              key: 'tway_12teker_540',
              title: 'T-Way 12 Teker Hafriyat 460 BG (8x4)',
              badge: '460 BG • 8x4 ağır hafriyat damperi',
              reason: '22-24 m³ Hardox kaya ve hafriyat damperi üstyapısına uygun 8x4 ağır hizmet şasisi.',
              icon: ''
            });
            multiRecs.push({
              key: 'tway_10teker_460',
              title: 'T-Way 10 Teker Hafriyat 460 BG (6x4)',
              badge: '6x4 çift çeker • 26.000 kg kantar',
              reason: '3 akslı kompakt şasi ile hafriyat döküm sahalarında daha pratik dönüş açısı.',
              icon: ''
            });
          }
        }
        const ov = selectedCatalogOverride;
        return {
          ...item,
          ...(ov ? {
            title: ov.model || item.title,
            fullTitle: ov.model || item.fullTitle,
            modelTitle: ov.model || item.modelTitle,
            wheelbase: ov.wheelbase ? `${ov.wheelbase} mm` : item.wheelbase,
            dims: ov.bodyLength ? { ...item.dims, length: ov.bodyLength } : item.dims,
            campaignPriceText: ov.campaignPrice && ov.currency !== 'EUR' ? `${ov.campaignPrice.toLocaleString('tr-TR')} TL` : item.campaignPriceText,
            cashPriceText: ov.cashPrice && ov.currency !== 'EUR' ? `${ov.cashPrice.toLocaleString('tr-TR')} TL` : item.cashPriceText,
            cashDiscountText: ov.currency !== 'EUR' ? (ov.cashDiscount > 0 ? `${ov.cashDiscount.toLocaleString('tr-TR')} TL` : null) : item.cashDiscountText,
            displayPrice: ov.currency === 'EUR' && ov.eurPrice ? `${ov.eurPrice.toLocaleString('tr-TR')} €` : item.displayPrice
          } : {}),
          modelKey: item.key,
          totalGross: item.unladenWeight + item.payloadKg,
          multiRecommendations: multiRecs
        };
      }
    }

    // 2. Otomatik Eşleştirme (Tonaj & Hacim Parametrelerine Göre)
    const bodyTare = BODY_TYPES.find(b => b.id === selectedBody)?.tare || 650;
    const targetVolume = customDims 
      ? (bodyLengthCm * bodyWidthCm * bodyHeightCm) / 1000000 
      : volumeM3;

    // A. Panelvan seçildiyse (Fabrika Sac Kasa):
    if (selectedBody === 'panelvan') {
      let chosenKey = 'panelvan_12';
      if (targetVolume > 16 || payloadKg > 1300) {
        chosenKey = 'panelvan_18';
      } else if (targetVolume > 13) {
        chosenKey = 'panelvan_16';
      }
      const item = VEHICLE_CATALOG.find(v => v.key === chosenKey) || VEHICLE_CATALOG[0];
      const multiRecs = [
        {
          key: 'chassis_35c',
          title: 'Daily 35C16 çift teker kamyonet',
          badge: 'B ehliyet • Kamyonet ruhsatlı • Çift teker',
          reason: 'Kamyonet statüsünde olup B sınıfı ehliyetle kullanılır, takograf muafiyeti vardır. Çift tekerlekli C-şasisiyle yüksek yük dayanımına sahiptir.',
          icon: ''
        },
        chosenKey !== 'panelvan_18' ? {
          key: 'panelvan_18',
          title: 'Daily 35C16 panelvan 18 m³ çift teker',
          badge: '18 m³ dev hacim • H3 yüksek tavan • B ehliyet',
          reason: 'Çift teker dayanımı ve 2.10m iç tavan yüksekliğiyle 18 m³ dev yükleme hacmi.',
          icon: ''
        } : {
          key: 'panelvan_16',
          title: 'Daily 35S16 panelvan 16 m³',
          badge: '16 m³ kargo • B ehliyet • Şehir içi dağıtım',
          reason: '4.68 m iç yükleme boyu ile uzun koli ve paletli yük dağıtımı.',
          icon: ''
        }
      ];
      return {
        ...item,
        modelKey: item.key,
        totalGross: item.unladenWeight + payloadKg,
        multiRecommendations: multiRecs
      };
    }

    // B. Hafriyat, Damper & Şantiye (T-Way Serisi)
    if (selectedBody === 'damper' || selectedSector === 'hafriyat_santiye') {
      if (payloadKg > 16000 || targetVolume > 20) {
        const item = VEHICLE_CATALOG.find(v => v.key === 'tway_12teker_540');
        return {
          ...item,
          modelKey: 'tway_12teker_540',
          totalGross: 14000 + bodyTare + payloadKg,
          kantarStatus: (14000 + bodyTare + payloadKg) <= 32000 ? 'safe' : 'overload',
          multiRecommendations: [
            {
              key: 'tway_12teker_460',
              title: 'T-Way 12 Teker Beton Mikseri 460 BG (8x4)',
              badge: '10–12 m³ mikser • 460 BG • 8x4 12 teker',
              reason: '32 ton yasal kantar geçeri ve 12 teker dengesiyle hazır beton mikseri üstyapısına tam uyumlu şasi.',
              icon: ''
            },
            {
              key: 'tway_10teker_540',
              title: 'T-Way 10 Teker Hafriyat 540 BG (6x4)',
              badge: 'Kıvrak 6x4 şasi • 540 BG Cursor 13',
              reason: 'Daha kısa dingil mesafesi, dar şantiye yollarında üstün manevra ve 540 BG güç.',
              icon: ''
            }
          ]
        };
      } else {
        const item = VEHICLE_CATALOG.find(v => v.key === 'tway_10teker_540');
        return {
          ...item,
          modelKey: 'tway_10teker_540',
          totalGross: 11500 + bodyTare + payloadKg,
          kantarStatus: (11500 + bodyTare + payloadKg) <= 26000 ? 'safe' : 'overload',
          multiRecommendations: [
            {
              key: 'tway_10teker_460',
              title: 'T-Way 10 Teker Hafriyat 460 BG (6x4)',
              badge: 'Ekonomik 460 BG • 6x4 çift çeker',
              reason: 'Aynı 26.000 kg karayolları kantar geçeri ve çift çeker gücü, daha optimize yakıt tüketimli Cursor 11/13 460 BG motor seçeneği.',
              icon: ''
            },
            {
              key: 'tway_12teker_540',
              title: 'T-Way 12 Teker Hafriyat 460 BG (8x4)',
              badge: '32.000 kg kantar • 50 ton GVW • 8x4 damper',
              reason: '4 aks (ön çift dümen, arka çift tandem çeker) ile 32 ton yasal kantar ve 50 ton şantiye taşıma kapasitesi.',
              icon: ''
            }
          ]
        };
      }
    }

    // C. Ağır Vasıta & Çekici (≥ 18 Ton veya Ağır Nakliye)
    if (payloadKg >= 18000 || selectedSector === 'agir_nakliye') {
      const item = VEHICLE_CATALOG.find(v => v.key === 'tractor_sway');
      return {
        ...item,
        modelKey: 'tractor_sway',
        totalGross: 7800 + bodyTare + payloadKg,
        multiRecommendations: [
          {
            key: 'truck_10teker',
            title: 'Eurocargo 10 teker (16 ton net yük)',
            badge: '26.000 kg kantar • 3 dingil 10 teker',
            reason: 'Dorse takmadan rijit şasi ile 16 ton net yük taşımak için ekonomik filo alternatifi.',
            icon: ''
          },
          {
            key: 'tway_12teker_540',
            title: 'T-Way 12 Teker Hafriyat 460 BG (8x4)',
            badge: '32.000 kg kantar • 50 ton GVW • 8x4 damper',
            reason: 'Şantiye ve dökme malzeme taşımacılığı için 8x4 çift çeker ağır hizmet şasisi.',
            icon: ''
          }
        ]
      };
    }

    // C. Eurocargo 10 Teker (16 Ton Net Yük / 26.000 kg Kantar)
    if (payloadKg >= 13500 || targetVolume > 56) {
      const item = VEHICLE_CATALOG.find(v => v.key === 'truck_10teker');
      return {
        ...item,
        modelKey: 'truck_10teker',
        totalGross: 6800 + bodyTare + payloadKg,
        kantarStatus: (6800 + bodyTare + payloadKg) <= 26000 ? 'safe' : 'overload',
        multiRecommendations: [
          {
            key: 'truck_160e',
            title: 'Eurocargo ML 160 E 32P (dingilsiz 4x2)',
            badge: '17.080 kg kantar • 11.0 ton net yük',
            reason: 'Daha kısa dingil mesafesi ve dar alanlarda manevra kabiliyeti arayanlar için dingilsiz 4x2 seçeneği.',
            icon: ''
          },
          {
            key: 'tractor_sway',
            title: 'IVECO S-Way 500 çekici (40 ton katar)',
            badge: '40.000+ kg uluslararası tır',
            reason: '13.60 dorse ile 25 ton ve 90 m³ üzeri ağır yükler için uluslararası çekici.',
            icon: ''
          }
        ]
      };
    }

    // D. Eurocargo 160 (11 Ton Net Yük / 17.080 kg Kantar)
    if (payloadKg > 10500 || targetVolume > 50) {
      const item = VEHICLE_CATALOG.find(v => v.key === 'truck_160e');
      return {
        ...item,
        modelKey: 'truck_160e',
        totalGross: 5475 + bodyTare + payloadKg,
        kantarStatus: (5475 + bodyTare + payloadKg) <= 17080 ? 'safe' : 'overload',
        multiRecommendations: [
          {
            key: 'truck_10teker',
            title: 'Eurocargo 10 teker (16 ton net yük)',
            badge: '26.000 kg kantar • İlave dingilli 10 teker',
            reason: '11 ton yerine 16 tona kadar resmi kantar kapasitesi ve 8.40m dev kasa hacmi.',
            icon: ''
          }
        ]
      };
    }

    // E. Eurocargo 150E (10 Ton Net Yük / 16.060 kg Kantar)
    if (payloadKg > 8000 || targetVolume > 40) {
      const item = VEHICLE_CATALOG.find(v => v.key === 'truck_150e');
      return {
        ...item,
        modelKey: 'truck_150e',
        totalGross: 4750 + bodyTare + payloadKg,
        kantarStatus: (4750 + bodyTare + payloadKg) <= 16060 ? 'safe' : 'overload',
        multiRecommendations: [
          {
            key: 'truck_160e',
            title: 'Eurocargo ML 160 E 32P (17.080 kg kantar)',
            badge: '17.080 kg Kantar • 320 BG',
            reason: 'Daha yüksek motor gücü ve 17 ton kantar kapasitesi.',
            icon: ''
          }
        ]
      };
    }

    // F. Eurocargo 120E (8 Ton Net Yük / 12.950 kg Kantar)
    if (payloadKg > 6500 || targetVolume > 32) {
      const item = VEHICLE_CATALOG.find(v => v.key === 'truck_120e');
      return {
        ...item,
        modelKey: 'truck_120e',
        totalGross: 4000 + bodyTare + payloadKg,
        kantarStatus: (4000 + bodyTare + payloadKg) <= 12950 ? 'safe' : 'overload',
        multiRecommendations: [
          {
            key: 'truck_100e',
            title: 'Eurocargo ML 100 E 19 (10.875 kg kantar)',
            badge: '10.875 kg kantar • 6.5 ton net yük',
            reason: 'Bölge ve şehirlerarası orta tonaj dağıtımda daha ekonomik işletme maliyeti.',
            icon: ''
          }
        ]
      };
    }

    // G. Eurocargo 100E (6.5 Ton Net Yük / 10.875 kg Kantar)
    if (payloadKg > 4800 || targetVolume > 28) {
      const item = VEHICLE_CATALOG.find(v => v.key === 'truck_100e');
      return {
        ...item,
        modelKey: 'truck_100e',
        totalGross: 3680 + bodyTare + payloadKg,
        kantarStatus: (3680 + bodyTare + payloadKg) <= 10875 ? 'safe' : 'overload',
        multiRecommendations: [
          {
            key: 'truck_72c',
            title: 'Daily 72C16 şasi kamyon (7.970 kg kantar)',
            badge: '7.970 kg kantar • 4.8 ton net yük',
            reason: 'Daily şasi hafifliği ve esnekliği ile 4.8 ton net yük taşıma avantajı.',
            icon: ''
          },
          {
            key: 'chassis_35c',
            title: 'Daily 35C16 çift teker kamyonet (B sınıfı kamyonet)',
            badge: 'B ehliyet • Kamyonet ruhsatlı • Çift teker',
            reason: '3.5 Ton kamyonet ruhsatlı, takograf muafiyetli, B sınıfı ehliyet ve şehir içine 7/24 serbest dağıtım.',
            icon: ''
          }
        ]
      };
    }

    // H. Daily 72C (4.8 Ton Net Yük / 7.970 kg Kantar)
    if (payloadKg > 2000 || targetVolume > 22) {
      const item = VEHICLE_CATALOG.find(v => v.key === 'truck_72c');
      const totalGross = 2400 + bodyTare + payloadKg;
      return {
        ...item,
        modelKey: 'truck_72c',
        totalGross: totalGross,
        kantarStatus: totalGross <= 7970 ? 'safe' : 'overload',
        multiRecommendations: [
          {
            key: 'chassis_35c',
            title: 'Daily 35C16 çift teker kamyonet (3.5 ton kamyonet)',
            badge: 'B ehliyet • Kamyonet ruhsatlı • Çift teker dayanımı',
            reason: 'Kamyonet statüsünde olup takograf zorunluluğu yoktur, B sınıfı otomobil ehliyetiyle kullanılır ve şehir içine 7/24 serbest girer. Çift tekerlekli C-kesit ağır şasisi sayesinde yüksek taşıma mukavemetine sahiptir.',
            icon: ''
          },
          {
            key: 'panelvan_18',
            title: 'Daily 35C16 panelvan (18 m³ çift teker)',
            badge: '18 m³ dev hacim • Fabrika sac kasa • B ehliyet',
            reason: 'Kasa yaptırma masrafı ve bekleme süresi olmadan hazır sac kargo gövde. 18 m³ dev yükleme alanı.',
            icon: ''
          }
        ]
      };
    }

    // I. Daily 35C (3.5 Ton Çift Teker Kamyonet)
    if (payloadKg > 1500 || selectedSector === 'insaat_malzeme' || selectedSector === 'tarim_yem') {
      const item = VEHICLE_CATALOG.find(v => v.key === 'chassis_35c');
      return {
        ...item,
        modelKey: 'chassis_35c',
        totalGross: 2200 + bodyTare + payloadKg,
        multiRecommendations: [
          {
            key: 'panelvan_18',
            title: 'Daily 35C16 panelvan 18 m³ (çift teker)',
            badge: '18 m³ dev panelvan • 3.5 ton kamyonet • Hazır teslim',
            reason: 'Kasa yaptırma masrafı olmadan 18 m³ orijinal sac kargo gövde, 3.5 ton hafif ticari statüsü, B sınıfı ehliyet.',
            icon: ''
          },
          {
            key: 'panelvan_16',
            title: 'Daily 35S16 panelvan 16 m³',
            badge: '16 m³ kargo • B ehliyet • Tek teker',
            reason: 'Daha düşük yakıt tüketimi ve tek tekerlekli hafif yürüyen aksam ile 16 m³ hacim.',
            icon: ''
          },
          {
            key: 'truck_72c',
            title: 'Daily 72C16 şasi kamyon (7.970 kg kantar)',
            badge: '7.970 kg kantar • 4.8 ton net yük',
            reason: 'Resmi kantar tescilli daha yüksek tonaj ve 6.20 metreye varan kasa boyu arayanlara.',
            icon: ''
          }
        ]
      };
    }

    // J. Daily 35S (1.5 Ton Tek Teker Kamyonet)
    const item = VEHICLE_CATALOG.find(v => v.key === 'chassis_35s');
    return {
      ...item,
      modelKey: 'chassis_35s',
      totalGross: 2000 + bodyTare + payloadKg,
      multiRecommendations: [
        {
          key: 'panelvan_12',
          title: 'Daily 35S16 panelvan 12 m³ (3520 şasi)',
          badge: '12 m³ sac gövde • 3.5 ton kamyonet • B ehliyet',
          reason: 'Kasa beklemeden fabrika orijinal sac gövde, şehir içi dar sokaklarda maksimum kıvraklık.',
          icon: ''
        },
        {
          key: 'panelvan_16',
          title: 'Daily 35S16 panelvan 16 m³ (4100 şasi)',
          badge: '16 m³ geniş hacim • B ehliyet • Şehir içi dağıtım',
          reason: '4.68 m iç yükleme boyu ile mobilya, koli ve e-ticaret dağıtımında ideal çözüm.',
          icon: ''
        },
        {
          key: 'chassis_35c',
          title: 'Daily 35C16 çift teker kamyonet',
          badge: 'B ehliyet • Kamyonet ruhsatlı • Çift teker dayanımı',
          reason: 'Ağır yük ihtimaline karşı çift tekerlekli C-profil dayanımı, 3.5 ton kamyonet ruhsatı.',
          icon: ''
        }
      ]
    };
  }, [selectedModelKey, selectedCatalogOverride, payloadKg, volumeM3, customDims, bodyLengthCm, bodyWidthCm, bodyHeightCm, selectedBody, selectedSector]);

  const visibleFinderBanks = useMemo(() => {
    if (lockedBank) return BANK_LIST.filter(b => b.id === lockedBank.id);
    return BANK_LIST.filter(b => {
      if (b.id === 'diger_yok') return true;
      return getCampaignsForVehicleAndBank(matched.series, b.id, 'all').campaigns.length > 0;
    });
  }, [lockedBank, matched.series]);

  const visibleFinderEurBanks = useMemo(
    () => (lockedBank ? EUR_PARTNER_BANKS.filter(b => b.id === lockedBank.id) : EUR_PARTNER_BANKS),
    [lockedBank]
  );

  const activeFinderBankId = lockedBank?.id
    || (visibleFinderBanks.some(b => b.id === selectedBankId) ? selectedBankId : (visibleFinderBanks[0]?.id || 'teb_cetelem'));
  const activeFinderEurBankId = lockedBank?.hasEurCampaigns ? lockedBank.id : selectedEurBankId;

  // Banka ve Kampanya Bilgisi (Kasım 2026 IVECO Resmi Banka Kampanyaları)
  const { category: vehicleCategory, effectiveBankId, campaigns: availableCampaigns } = useMemo(() => {
    return getCampaignsForVehicleAndBank(matched.series, activeFinderBankId, selectedTierId);
  }, [matched.series, activeFinderBankId, selectedTierId]);

  const categoryTiers = useMemo(() => {
    return getAmountTiersForCategory(vehicleCategory);
  }, [vehicleCategory]);

  useEffect(() => {
    if (selectedTierId && selectedTierId !== 'all') {
      const exists = categoryTiers.some(t => t.id === selectedTierId);
      if (!exists) {
        setSelectedTierId('all');
      }
    }
  }, [categoryTiers, selectedTierId]);

  const currentBankMeta = useMemo(() => {
    return BANK_LIST.find(b => b.id === activeFinderBankId) || visibleFinderBanks[0] || BANK_LIST[0];
  }, [activeFinderBankId, visibleFinderBanks]);

  const activeCampaign = useMemo(() => {
    if (!availableCampaigns || availableCampaigns.length === 0) return null;
    if (selectedCampaignId) {
      const found = availableCampaigns.find(c => c.id === selectedCampaignId);
      if (found) return found;
    }
    return availableCampaigns.find(c => c.highlight) || availableCampaigns[0];
  }, [availableCampaigns, selectedCampaignId]);

  // İhracatçı Euro Finansmanı Banka ve Paket Bilgileri
  const activeEurBankMeta = useMemo(() => {
    return EUR_PARTNER_BANKS.find(b => b.id === activeFinderEurBankId) || visibleFinderEurBanks[0] || EUR_PARTNER_BANKS[0];
  }, [activeFinderEurBankId, visibleFinderEurBanks]);

  const eurBankPresets = useMemo(() => {
    return EUR_LOAN_PRESETS.filter(p => p.bankId === activeEurBankMeta.id);
  }, [activeEurBankMeta]);

  const activeEurCampaign = useMemo(() => {
    return eurBankPresets.find(p => p.id === selectedEurCampaignId) || eurBankPresets[0] || null;
  }, [eurBankPresets, selectedEurCampaignId]);

  // Eğer linkte sadece belirli araç grupları (?groups=...) seçilmişse, Araç Seçici'de ilk seçili grubun aracını varsayılan yap
  useEffect(() => {
    if (allowedGroups.length > 0 && !modelParam && !selectedModelKey) {
      const firstGroup = allowedGroups[0];
      const mapDefault = {
        tway: 'tway_12teker_460',
        sway: 'tractor_sway',
        daily35_chassis: 'chassis_35c',
        daily35_van: 'panelvan_16',
        daily70: 'truck_72c',
        eurocargo: 'truck_150e'
      };
      if (mapDefault[firstGroup]) {
        setSelectedModelKey(mapDefault[firstGroup]);
      }
    }
  }, [allowedGroups, modelParam, selectedModelKey]);

  // Model değişiminde EUR aracı (S-Way vb.) Euro Kredisi moduna, TL aracı (Daily, Eurocargo, 12 Teker T-Way) TL Kredisi moduna geçer
  useEffect(() => {
    if (lockedBank && !lockedBank.hasEurCampaigns) {
      setLoanCurrencyMode('TRY');
      return;
    }
    if (matched && (matched.currency === 'EUR' || matched.key === 'tractor_sway')) {
      setLoanCurrencyMode('EUR');
    } else if (matched && matched.currency === 'TRY') {
      setLoanCurrencyMode('TRY');
    }
  }, [matched?.key, matched?.currency, lockedBank]);

  const socialSourceLabel = React.useMemo(() => {
    const code = (refCode || '').toLowerCase();
    if (lockedBank) {
      return `${lockedBank.icon || ''} ${lockedBank.name} Özel Link Ziyaretçisi`;
    }
    if (activePartner && activePartner.id !== 'vip_ozel') {
      return `${activePartner.icon || ''} ${activePartner.shortName} Üyesi Ziyaretçisi`;
    }
    if (code.includes('mail') || code.includes('eposta')) return 'Kurumsal E-Posta Ziyaretçisi';
    if (isAdrRef(code)) return 'ADR Akaryakıt Linki Ziyaretçisi';
    if (code.includes('smmm')) return 'Mali Müşavir / SMMM Linki Ziyaretçisi';
    if (code.includes('fb_grup')) return 'Facebook Grubu Ziyaretçisi';
    if (code.includes('face') || code.includes('fb')) return 'Facebook Ziyaretçisi';
    if (code.includes('wa_grup') || code.includes('grup') || code.includes('nakliye')) return 'Nakliye WhatsApp Grubu Ziyaretçisi';
    if (code.includes('wa_ozel') || code.includes('ozel')) return 'WhatsApp Özel Müşteri Ziyaretçisi';
    if (code.includes('wa_musteri') || code.includes('musteri')) return 'WhatsApp Müşteri Linki Ziyaretçisi';
    if (code.includes('insta') || code.includes('reels')) return 'Instagram Ziyaretçisi';
    if (code.includes('linkedin')) return 'LinkedIn Ziyaretçisi';
    if (code.includes('wa_durum') || code.includes('durum')) return 'WhatsApp Durum Ziyaretçisi';
    if (code.includes('wa_tanitim')) return 'WhatsApp Tanıtım Ziyaretçisi';
    if (code.includes('sosyal')) return 'Sosyal Medya Ziyaretçisi';
    if (activePartner) {
      return `${activePartner.icon || ''} ${activePartner.shortName} Ziyaretçisi`;
    }
    return '';
  }, [refCode, activePartner, lockedBank]);

  // CANLI MÜŞTERİ AYAK İZİ (Sessiz Sinyal Kaydedici — Müşteri Form Doldurmasa Bile Ne İncelediğini CRM'e ve WhatsApp Botuna İletir)
  const sentFootprintsRef = React.useRef(new Set());
  const isBotVisitor = React.useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    if (navigator.webdriver) return true;
    const ua = (navigator.userAgent || '').toLowerCase();
    return /facebookexternalhit|facebot|meta-externalagent|whatsapp|twitterbot|telegrambot|linkedinbot|slackbot|discordbot|googlebot|bingbot|yandexbot|headlesschrome|lighthouse/i.test(ua);
  }, []);

  const recordCustomerFootprint = (actionLabel, modelOverride, campaignOverride, phoneOverride, nameOverride, extraNotes = '') => {
    if (isAdminMode || isPreviewMode || isBotVisitor) return;
    const effectivePhone = (phoneOverride ?? customerPhone ?? '').trim();
    const isGroupRef = (refCode || '').includes('fb_grup') || (refCode || '').includes('wa_grup');
    const rawNameCandidate = (nameOverride ?? (customerCompany || customerName) ?? '').trim();
    // Grup linklerinde URL'deki ?company=... grup adıdır, kişinin şahsi adı değildir (telefon girmediyse grup adını kişi adı sanma)
    const effectiveName = (isGroupRef && !effectivePhone && rawNameCandidate === (companyParam || '').trim())
      ? ''
      : rawNameCandidate;

    const key = `${actionLabel}|${modelOverride || ''}|${campaignOverride || ''}|${effectivePhone}|${extraNotes ? extraNotes.length : 0}`;
    if (sentFootprintsRef.current.has(key)) return;
    sentFootprintsRef.current.add(key);

    const parsedCid = customerIdParam ? parseInt(customerIdParam, 10) : undefined;
    const cleanBaseName = effectiveName.replace(/\s*\([^)]*Ziyaretçisi\)\s*/gi, '').trim();
    const visitorLabel = cleanBaseName
      ? (socialSourceLabel ? `${cleanBaseName} (${socialSourceLabel})` : cleanBaseName)
      : (socialSourceLabel || 'Portal Ziyaretçisi');
    const durationSeconds = Math.max(1, Math.min(activeSecondsRef.current || 1, 540));

    discoveryApi.recordIntentSignal({
      source: String(customerIdParam ? 'crm_existing_customer' : (refCode || 'vip_portal_footprint')).slice(0, 48),
      search_query: `[Canlı Ayak İzi - ${actionLabel}]`.slice(0, 480),
      target_model: String(modelOverride || matched?.modelTitle || 'IVECO 2026 Katalog').slice(0, 98),
      target_campaign: String(campaignOverride || (isGroupRef && companyParam ? `Grup: ${companyParam}` : (sectorParam ? `Sektör: ${sectorParam}` : (socialSourceLabel || '2026 fiyat & kredi portalı')))).slice(0, 195),
      company_name: String(visitorLabel).slice(0, 480),
      city: String(customerCity || 'Samsun').slice(0, 95),
      phone: String(effectivePhone).slice(0, 48),
      page_url: String(window.location.href).slice(0, 490),
      referrer: String(document.referrer || (refCode || 'whatsapp_vip_link')).slice(0, 490),
      duration_seconds: durationSeconds,
      scroll_depth: 80,
      intent_score: (effectiveName || customerIdParam || effectivePhone || extraNotes) ? 95 : 90,
      intent_level: 'very_high',
      matched_customer_id: !isNaN(parsedCid) ? parsedCid : undefined,
      notes: `Canlı Portal Hareketi: ${actionLabel}\nKaynak: ${socialSourceLabel || 'Doğrudan / VIP Link'}\nNumara: ${effectivePhone || 'Henüz Tanımlanmadı'}\nİncelenen Araç: ${modelOverride || matched?.modelTitle || '-'}\nDetay: ${campaignOverride || '-'}${extraNotes ? `\n${extraNotes}` : ''}`
    }).catch(() => {
      // KVKK gereği tarayıcıdan herkese açık ntfy kanalına müşteri telefonu gönderilmez
    });
  };

  // WhatsApp Durum / Grup ziyaretçisi 1 dokunuşla numarasını seçtiğinde anında bot bildirimi gönder ve cihaz hafızasına kaydet
  const handleQuickPhoneIdentify = (rawPhone, rawName, triggerReason = 'Ziyaretçi Numarasını Tanımladı (Özel İndirim & Tablo Kilidi)', modelOverride = '', successText = '') => {
    const digits = String(rawPhone || '').replace(/\D/g, '');
    if (digits.length < 10) {
      toast.error('Lütfen geçerli bir cep telefonu numarası girin (Örn: 05XX XXX XX XX)');
      return false;
    }
    const cleanPhone = String(rawPhone).trim();
    const cleanName = String(rawName || customerCompany || customerName || '').trim();
    setCustomerPhone(cleanPhone);
    if (cleanName) {
      setCustomerName(cleanName);
      if (!customerCompany) setCustomerCompany(cleanName);
    }
    setQuickPhoneUnlocked(true);
    try {
      window.localStorage.setItem('iveco_visitor_profile_v1', JSON.stringify({
        phone: cleanPhone,
        name: cleanName,
        company: customerCompany || cleanName,
        updatedAt: Date.now()
      }));
    } catch {
      // ignore storage errors
    }
    recordCustomerFootprint(
      triggerReason,
      modelOverride || (selectedModelKey ? (matched?.modelTitle || selectedModelKey) : '2026 Fiyat & Kredi Listesi'),
      socialSourceLabel || 'WhatsApp Durum / Özel İskonto Aktivasyonu',
      cleanPhone,
      cleanName
    );
    toast.success(successText || 'Numaranız tanımlandı. Size özel nakit ve kredi avantajları aktif edildi.');
    return true;
  };

  // Müşteri kendisine gönderilen VIP Linki, Sosyal Medya Linkini veya doğrudan Fiyat Listesini açtığında anında CRM'e "Portal Açıldı" sinyali gönder
  useEffect(() => {
    if (!isAdminMode && !isPreviewMode && !isBotVisitor) {
      const timer = setTimeout(() => {
        recordCustomerFootprint(
          socialSourceLabel ? `${socialSourceLabel} Linkine Tıkladı` : 'Fiyat & Kampanya Linki Açıldı',
          selectedModelKey ? (matched?.modelTitle || selectedModelKey) : '2026 Fiyat & Kredi Listesi',
          activePartner ? `Kurum Protokolü: ${activePartner.shortTitle || activePartner.name}` : (sectorParam ? `Sektör Filtresi: ${sectorParam}` : (socialSourceLabel || 'Doğrudan Fiyat Listesi Girişi'))
        );
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [customerIdParam, socialSourceLabel, refCode, isBotVisitor]);

  // GERÇEK KALMA SÜRESİ GÜNCELLEYİCİ (Herkesin "5 sn" kalmasını önler; müşteri sayfada kaldıkça gerçek süresini günceller)
  useEffect(() => {
    if (isAdminMode || isPreviewMode || isBotVisitor) return;
    const sendDurationHeartbeat = () => {
      const sec = Math.min(activeSecondsRef.current || 1, 540);
      if (sec < 8) return;
      discoveryApi.recordIntentSignal({
        source: String(customerIdParam ? 'crm_existing_customer' : (refCode || 'vip_portal_footprint')).slice(0, 48),
        search_query: '[Süre Güncellemesi]',
        target_model: String(selectedModelKey ? (matched?.modelTitle || selectedModelKey) : '2026 Fiyat & Kredi Listesi').slice(0, 98),
        page_url: String(window.location.href).slice(0, 490),
        duration_seconds: sec,
        scroll_depth: 85,
        intent_score: 85,
        intent_level: 'high'
      }).catch(() => {});
    };

    const t1 = setTimeout(sendDurationHeartbeat, 15000);
    const t2 = setTimeout(sendDurationHeartbeat, 35000);
    const t3 = setTimeout(sendDurationHeartbeat, 75000);
    const t4 = setTimeout(sendDurationHeartbeat, 150000);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        sendDurationHeartbeat();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [isAdminMode, isPreviewMode, isBotVisitor, customerIdParam, refCode, selectedModelKey, matched?.modelTitle]);

  // Form Gönderimi (Teklif İste & CRM'e Lead / Müşteri Etkileşimi Olarak Yaz)
  const handleSubmitLead = async (e) => {
    e.preventDefault();
    if (!customerPhone.trim() || customerPhone.replace(/\D/g, '').length < 10) {
      toast.error('Lütfen geçerli bir telefon numarası girin (örn: 0544 622 59 31)');
      return;
    }

    setSubmitting(true);
    const durationSeconds = Math.max(5, Math.min(activeSecondsRef.current || 20, 540));
    const parsedCid = customerIdParam ? parseInt(customerIdParam, 10) : undefined;

    try {
      window.localStorage.setItem('iveco_visitor_profile_v1', JSON.stringify({
        phone: customerPhone.trim(),
        name: customerName.trim(),
        company: customerCompany.trim() || customerName.trim(),
        updatedAt: Date.now()
      }));
    } catch {}

    const isEurFinancing = loanCurrencyMode === 'EUR' || (matched.currency === 'EUR' && loanCurrencyMode !== 'TRY');
    const campaignSummary = (isEurFinancing && activeEurCampaign)
      ? `${activeEurBankMeta.name} — ${activeEurCampaign.title} (Aylık: €${activeEurCampaign.monthly.toLocaleString('tr-TR')})`
      : activeCampaign
        ? `${currentBankMeta.name} — ${activeCampaign.title} (Aylık: ${activeCampaign.monthly.toLocaleString('tr-TR')} TL)`
        : `${currentBankMeta.name} (resmi IVECO kredi kampanyası)`;

    const leadPayload = {
      source: String(customerIdParam ? 'crm_existing_customer' : (refCode || 'whatsapp_link')).slice(0, 48),
      search_query: `[Şasi & Kasa Seçici]: ${selectedSector} | ${payloadKg} kg | ${volumeM3} m3 | ${selectedBody}`.slice(0, 480),
      target_model: String(matched.modelTitle || '2026 IVECO Şasi').slice(0, 98),
      target_campaign: String(campaignSummary || '').slice(0, 195),
      company_name: String(customerCompany.trim() || customerName.trim() || 'WhatsApp Ziyaretçisi').slice(0, 480),
      city: String(customerCity || 'Samsun').slice(0, 95),
      phone: String(customerPhone.trim()).slice(0, 48),
      page_url: String(window.location.href).slice(0, 490),
      referrer: String(document.referrer || 'whatsapp_chat').slice(0, 490),
      duration_seconds: durationSeconds,
      scroll_depth: 100,
      intent_score: 99,
      intent_level: 'very_high',
      matched_customer_id: !isNaN(parsedCid) ? parsedCid : undefined,
      notes: `Müşteri Akıllı Şasi & Kredi Seçiciyi kullandı.\nModel: ${matched.modelTitle}\nŞasi: ${matched.wheelbase}\nYük: ${payloadKg} kg, Hacim: ${matched.dims.volume}\nKasa: ${matched.dims.length} x ${matched.dims.width} x ${matched.dims.height}\nKantar Sınırı: ${matched.kantarLimit} kg, Boş Ağırlık: ${matched.unladenWeight} kg\nFinansman: ${campaignSummary}\nMüşteri Notu: ${customerNotes}`
    };

    if (isPreviewMode) {
      setSubmitted(true);
      setSubmitting(false);
      setTestSimulationResult({
        ...leadPayload,
        timestamp: new Date().toLocaleTimeString('tr-TR')
      });
      toast.success('VIP test: Simülasyon çalıştırıldı. CRM Pipeline kaydı aşağıda gösterilmektedir.', { duration: 5000 });
      return;
    }

    try {
      await discoveryApi.recordIntentSignal(leadPayload);
      setSubmitted(true);
      toast.success('Talebiniz alındı. Satış Sorumlusu en kısa sürede sizinle iletişime geçecektir.');
    } catch (err) {
      console.error(err);
      toast.error('Kayıt alınırken bir sorun oluştu, lütfen doğrudan WhatsApp üzerinden iletişime geçin.');
    } finally {
      setSubmitting(false);
    }
  };

  // Doğrudan WhatsApp Aç (Can M. - Satış Sorumlusu)
  const handleDirectWhatsApp = (customMsg) => {
    const cleanPhone = SALES_REP.phoneWhatsapp;
    if (typeof customMsg === 'string' && customMsg.trim()) {
      openWhatsAppChat(cleanPhone, customMsg);
      return;
    }
    recordCustomerFootprint('Üst Bar WhatsApp Tıklandı', matched?.modelTitle || 'Genel Katalog', 'WhatsApp Direkt Mesaj');
    toast.success('WhatsApp açılıyor... Mesajınız hazırlandı', { duration: 3000 });
    const clientGreeting = (customerCompany || customerName)
      ? `Merhaba Can Murat Bey, ben ${customerCompany || customerName}. Paylaştığınız IVECO 2026 fiyat ve şasi kataloğu üzerinden inceleme yaptım.\n\n`
      : `Merhaba Can Murat Bey, paylaştığınız IVECO 2026 fiyat ve şasi kataloğu üzerinden inceleme yaptım.\n\n`;

    const priceText = matched.isTway
      ? `Fiyatlandırma: T-Way Şantiye & Ağır Hizmet Özel Fiyatı\n`
      : matched.currency === 'EUR'
        ? `Fiyat Aralığı: 500 Full Plus: 123.000 € (${Math.round(123000 * tcmbEurRate).toLocaleString('tr-TR')} TL) • 580 Full Plus: 126.000 € (${Math.round(126000 * tcmbEurRate).toLocaleString('tr-TR')} TL) • 580 Diamond: 131.000 € (${Math.round(131000 * tcmbEurRate).toLocaleString('tr-TR')} TL) [TCMB Kur: ${tcmbEurRate.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL]\n`
        : matched.cashPriceText
          ? (matched.cashDiscountText
              ? `Kampanyalı Fiyat: ${matched.campaignPriceText}\nNet Peşin Fiyat: ${matched.cashPriceText} (-${matched.cashDiscountText} Peşin İndirimi)\n`
              : `Kredili / Net Fiyat: ${matched.campaignPriceText} (Peşin indirimi uygulanmamaktadır)\n`)
          : '';

    const isEurFinancing = loanCurrencyMode === 'EUR' || (matched.currency === 'EUR' && loanCurrencyMode !== 'TRY');

    const campaignText = (isEurFinancing && activeEurCampaign)
      ? `Finansman Tercihi: ${activeEurBankMeta.name} — ${activeEurCampaign.title}\n` +
        `Aylık Taksit: €${activeEurCampaign.monthly.toLocaleString('tr-TR')} / ay (Toplam Geri Ödeme: €${activeEurCampaign.total.toLocaleString('tr-TR')})\n` +
        `Kredi Kapsamı: S-Way / T-Way Euro Finansman Kampanyası\n\n`
      : activeCampaign
        ? `Seçilen Finansman: ${currentBankMeta.name} — ${activeCampaign.title}\n` +
          `Aylık Taksit: ${activeCampaign.monthly.toLocaleString('tr-TR')} TL / ay (Toplam Geri Ödeme: ${activeCampaign.total.toLocaleString('tr-TR')} TL)\n\n`
        : `Finansman Tercihi: ${currentBankMeta.name} (Resmi Bayi Finansman Desteği)\n\n`;

    const partnerProtocolLine = activePartner
      ? `Kurumsal Protokol: ${activePartner.fullName} (${activePartner.discountLabel})\n`
      : '';

    const msg = (
      clientGreeting +
      partnerProtocolLine +
      `İncelenen Şasi Modeli: ${matched.modelTitle}\n` +
      `Taşıma Kapasitesi: ${payloadKg} kg Net Yük | ${matched.kantarTitle}\n` +
      priceText +
      campaignText +
      `Bu aracın hazır stok teslim durumu ve resmi proforma teklifi hakkında detaylı bilgi almak istiyorum.`
    );
    openWhatsAppChat(cleanPhone, msg);
  };

  // Satış Sorumlusu Dijital Kartvizit (vCard) İndirme & Rehbere Ekleme
  const handleDownloadVCard = () => {
    const vcard = 
`BEGIN:VCARD
VERSION:3.0
N:Murat;Can;;;
FN:Satış Sorumlusu Can Murat (IVECO ERC)
ORG:IVECO ERC Samsun Otomotiv
TITLE:Satış Sorumlusu Can Murat
TEL;TYPE=CELL,VOICE;VALUE=uri:tel:+905446225931
EMAIL;TYPE=WORK,INTERNET:murat.onay@ercsamsunotomotiv.com
URL:${PUBLIC_ORIGIN}/fiyat-listesi
NOTE:IVECO ERC Samsun Otomotiv Satış Sorumlusu Can Murat
END:VCARD`;
    const blob = new Blob([vcard], { type: 'text/vcard;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'IVECO_ERC_Satis_Sorumlusu_Can_Murat.vcf');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Satış Sorumlusu Can Murat dijital kartviziti indirildi. Telefon rehberinize kaydedebilirsiniz.', { duration: 4000 });
  };

  // Doğrudan E-Posta Gönderme
  const handleDirectEmail = () => {
    const subject = `IVECO araç & finansman teklifi talebi — ${customerCompany || customerName || 'Ticari Müşteri'}`;
    const body = `Merhaba Can Murat Bey,\n\nIVECO ERC Samsun Otomotiv üzerinden hazırlanan Akıllı Şasi ve Kredi Portalı'nı inceledim.\n\n` +
      `Seçilen Model: ${matched.modelTitle}\n` +
      `Yük İhtiyacı: ${payloadKg} kg (${matched.kantarTitle})\n` +
      `Finansman: ${currentBankMeta.name} — ${activeCampaign ? `${activeCampaign.principal.toLocaleString('tr-TR')} TL (${activeCampaign.term} Ay)` : 'Resmi Kredi'}\n\n` +
      `Hazır şasi stok teslim tarihi ve resmi proforma teklifi talep ediyorum.\n\n` +
      `Firma: ${customerCompany || '-'}\nYetkili: ${customerName || '-'}\nTelefon: ${customerPhone || '-'}`;
    window.location.href = `mailto:${SALES_REP.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  // Sayfayı Paylaş / Linki Kopyala
  const handleShareLink = async () => {
    const shareUrl = window.location.href;
    const shareTitle = 'IVECO akıllı şasi, kasa & finansman seçici';
    const shareText = `İşinize en uygun IVECO şasisini, kasa ölçülerini ve anlaşmalı banka kredi kampanyalarını (%0 Faiz vb.) buradan hesaplayabilirsiniz:\n${shareUrl}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl
        });
        return;
      } catch (err) {}
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success('Konfigürasyon bağlantısı kopyalandı');
    } catch {
      toast.error('Bağlantı kopyalanamadı.');
    }
  };

  // VIP Test Paneli Fonksiyonları (Satış Sorumlusu Can Murat)
  const handleApplyPreset = (type) => {
    if (type === 'panelvan_12') {
      handleSelectVehicle('panelvan_12');
    } else if (type === 'panelvan_16') {
      handleSelectVehicle('panelvan_16');
    } else if (type === 'panelvan_18') {
      handleSelectVehicle('panelvan_18');
    } else if (type === '35s') {
      handleSelectVehicle('chassis_35s');
    } else if (type === '35c') {
      handleSelectVehicle('chassis_35c');
    } else if (type === '72c') {
      handleSelectVehicle('truck_72c');
    } else if (type === '100e') {
      handleSelectVehicle('truck_100e');
    } else if (type === '120e') {
      handleSelectVehicle('truck_120e');
    } else if (type === '150e') {
      handleSelectVehicle('truck_150e');
    } else if (type === '160e') {
      handleSelectVehicle('truck_160e');
    } else if (type === '10teker') {
      handleSelectVehicle('truck_10teker');
    } else if (type === 'tway_10_540') {
      handleSelectVehicle('tway_10teker_540');
    } else if (type === 'tway_10_460') {
      handleSelectVehicle('tway_10teker_460');
    } else if (type === 'tway_12_540') {
      handleSelectVehicle('tway_12teker_540');
    } else if (type === 'tway_12_460') {
      handleSelectVehicle('tway_12teker_460');
    } else if (type === 'sway') {
      handleSelectVehicle('tractor_sway');
    }
  };

  const getGeneratedVipLink = (isTest = false) => {
    const origin = getPublicOrigin();
    const cleanCompany = (testGenCompany || 'VIP Müşteri').trim();
    const cleanPhone = (testGenPhone || SALES_REP.phoneDisplay).trim();
    const testQuery = isTest ? '&test=true' : '';
    const modelQuery = selectedModelKey ? `&model=${selectedModelKey}` : '';
    return `${origin}/ozel-teklif?company=${encodeURIComponent(cleanCompany)}&tel=${encodeURIComponent(cleanPhone)}&ref=muratonay${modelQuery}${testQuery}`;
  };

  const handleCopyGeneratedVipLink = () => {
    const link = getGeneratedVipLink(false);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(link);
      toast.success('Müşteri VIP linki kopyalandı');
    } else {
      prompt('Müşteri VIP linki:', link);
    }
  };

  const handleCopyVipWhatsAppTemplate = () => {
    const link = getGeneratedVipLink(false);
    const cleanCompany = (testGenCompany || 'Değerli İş Ortağımız').trim();
    const text = `Sayın ${cleanCompany} yetkilisi, merhaba.\n\nIVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. Firmanız için önerdiğim şasileri, kasa ölçülerini ve 2026 banka kredi hesabını (%0 faiz ve yüksek limitli ticari kredi seçenekleri) bir sayfada topladım:\n\n${link}\n\nİnceledikten sonra uygun gördüğünüz aracı bana yazmanız yeterli.\n\nSaygılarımla,\nCan Murat\nIVECO ERC Samsun – Satış Sorumlusu\n0544 622 59 31\nmurat.onay@ercsamsunotomotiv.com`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      toast.success('VIP WhatsApp Metni & Linki Kopyalandı');
    } else {
      prompt('WhatsApp Metni:', text);
    }
  };

  const handleCopyLinkedInPostTemplate = () => {
    const origin = getPublicOrigin();
    const link = `${origin}/musteri?ref=linkedin`;
    const postText = 
`Ticari araç ve filo kararı verecek olanlar için IVECO ERC Samsun'un müşteri bilgi sayfasını paylaşıyorum.

Sayfada:
- B ehliyetle kullanılabilen Daily 35 kamyonetler
- Frigo, damper, kapalı kasa ve perdeli kasa ölçüleri, palet kapasiteleri
- 1.000.000 TL'ye kadar %0 faiz ve banka ticari kredi hesabı
- Şirketler için %20 KDV mahsubu ve amortisman özeti
- Kantar toleransları, motor ömrü ve en çok sorulan 10 soru

${link}

Sorularınız için: Can Murat, IVECO ERC Samsun – 0544 622 59 31

#IVECO #Daily35 #Eurocargo #Kamyonet #TicariAraç #Lojistik #FiloYönetimi #Taşıma #Samsun #ERCSamsun #Kredi #Finansman`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(postText);
      toast.success('LinkedIn Gönderi Metni & Linki Kopyalandı');
    } else {
      prompt('LinkedIn Gönderi Metni:', postText);
    }
  };

  const handleTestOpenGeneratedLink = () => {
    const link = getGeneratedVipLink(true);
    window.open(link, '_blank');
  };

  // Müşteriye Özel Canlı Link (Seçili model ve firma parametreleriyle)
  // Link HER ZAMAN herkese açık canlı adresle üretilir: localhost / 10.x / 192.168.x adresleri
  // müşterinin telefonunda açılmaz.
  const currentClientLink = useMemo(() => {
    const origin = getPublicOrigin();
    const cleanCompany = (sendCompany || 'VIP Müşteri').trim();
    const cleanPhone = (sendPhone || '').replace(/\D/g, '');
    const modelKey = selectedModelKey || matched.modelKey;
    const params = new URLSearchParams();
    if (cleanCompany) params.set('company', cleanCompany);
    if (cleanPhone) params.set('tel', cleanPhone);
    if (modelKey) params.set('model', modelKey);
    params.set('ref', 'muratonay');
    // WhatsApp önizleme önbelleğini kırmak için günlük sürüm kodu (aynı gün aynı link sabit kalır)
    params.set('v', new Date().toISOString().slice(0, 10).replace(/-/g, ''));
    return `${origin}/ozel-teklif?${params.toString()}`;
  }, [sendCompany, sendPhone, selectedModelKey, matched.modelKey]);

  // Telefon Numarası Otomatik Biçimlendirici (Kullanım Kolaylığı)
  const formatPhoneInput = (val) => {
    if (!val) return '';
    const digits = val.replace(/\D/g, '');
    if (digits.length <= 4) return digits;
    if (digits.length <= 7) return `${digits.slice(0, 4)} ${digits.slice(4)}`;
    if (digits.length <= 9) return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 9)} ${digits.slice(9, 11)}`;
  };

  // Prestijli WhatsApp & E-Posta Mesaj Formatlayıcı (3 Farklı Profesyonel Şablon)
  const getFormattedMessage = (templateKey = sendTemplate) => {
    const companyName = (sendCompany || '').trim();
    const contactName = (sendContactName || '').trim();
    const greeting = contactName
      ? `Merhaba ${contactName},`
      : (companyName ? `Sayın ${companyName} yetkilisi, merhaba.` : 'Merhaba,');
    const targetModel = matched.fullTitle || matched.title;
    const targetKantar = matched.kantarTitle || '26.000 kg kantar uygun';
    const targetPayload = (matched.payloadKg / 1000).toFixed(1);
    const link = currentClientLink;
    const sig = `Can Murat
IVECO ERC Samsun – satış sorumlusu
0544 622 59 31
murat.onay@ercsamsunotomotiv.com`;

    if (templateKey === 'quick') {
      return (
`${greeting}

İşiniz için önerdiğim ${targetModel} aracının teknik bilgileri ve 2026 kredi hesabı aşağıdaki sayfada:

${link}

- Net taşıma: yaklaşık ${targetPayload} ton
- Kantar: ${targetKantar}
- Kredi: 12–48 ay banka taksit seçenekleri

${sig}`
      );
    }

    if (templateKey === 'heavy') {
      return (
`${greeting}

Hafriyat, maden ve şantiye işleriniz için ${targetModel} aracının kantar sınırları, brüt ağırlık kapasitesi ve 2026 kredi seçeneklerini hazırladım:

- Araç: ${targetModel}
- Kantar / GVW: ${targetKantar}
- Damper / kasa: ağır hizmet Hardox uyumlu
- Finansman: 3.000.000 – 5.000.000 TL filo kredisi

Teknik föy ve banka ödeme planı bu sayfada:
${link}

Saygılarımla,
${sig}`
      );
    }

    // Default: 'vip'
    return (
`${greeting}

IVECO ERC Samsun Otomotiv'den Satış Sorumlusu Can Murat. Firmanız için önerdiğim aracın şasi bilgilerini ve 2026 banka kredi hesabını (%0 faiz ve 5.000.000 TL'ye kadar vadeli kredi seçenekleri) bir sayfada topladım:

- Önerilen model: ${targetModel}
- Kantar sınırı: ${targetKantar}

Kasa ölçüleri, kantar analizi ve taksit tabloları:
${link}

Stok ve fabrika teslim tarihleri için bu mesaja yanıt vermeniz yeterli.

Saygılarımla,
${sig}`
    );
  };

  const handleSendViaWhatsApp = () => {
    const cleanPhone = (sendPhone || '').replace(/\D/g, '');
    const text = getFormattedMessage();
    let url = '';
    if (cleanPhone.length >= 10) {
      const formattedPhone = cleanPhone.startsWith('90') ? cleanPhone : (cleanPhone.startsWith('0') ? `9${cleanPhone}` : `90${cleanPhone}`);
      url = `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encodeURIComponent(text)}`;
    } else {
      url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    }
    window.open(url, '_blank');
    toast.success('WhatsApp sohbeti açıldı');
  };

  // Müşteriye Hazır E-Posta Taslağı Aç (Outlook / Webmail)
  const handleSendViaEmail = () => {
    const cleanMail = (sendEmail || '').trim();
    const subject = `${sendCompany ? `${sendCompany} – ` : ''}IVECO şasi ve finansman teklifi`;
    const body = getFormattedMessage();
    const mailtoUrl = cleanMail
      ? `mailto:${cleanMail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
      : `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoUrl;
    toast.success('E-posta taslağı hazırlandı');
  };

  const handleCopyMessage = () => {
    const text = getFormattedMessage();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      toast.success('Mesaj metni kopyalandı');
    } else {
      prompt('Mesaj Metni:', text);
    }
  };

  const handleCopyOnlyLink = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(currentClientLink);
      toast.success('Müşteri bağlantısı kopyalandı');
    } else {
      prompt('Müşteri Linki:', currentClientLink);
    }
  };

  const isIOSDevice = typeof navigator !== 'undefined' && (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
  // Büyük üst boşluk ve sabit koyu şerit sadece ana ekrana eklenmiş tam ekran iOS'ta gerekli;
  // Safari / WhatsApp içi tarayıcıda içeriği gereksiz yere aşağı itip üstünü kapatıyordu.
  const isIOSStandaloneView = isIOSDevice && typeof window !== 'undefined' && (
    window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
  );

  return (
    <div style={{
      minHeight: '100vh',
      maxWidth: '100vw',
      overflowX: 'hidden',
      boxSizing: 'border-box',
      background: 'radial-gradient(ellipse at 50% 0%, #233d63 0%, #192d4b 48%, #13233b 100%)',
      color: '#f1f5f9',
      fontFamily: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
      padding: isMobileView
        ? `${isIOSStandaloneView ? 'max(52px, calc(env(safe-area-inset-top, 44px) + 10px))' : 'max(18px, calc(env(safe-area-inset-top, 14px) + 10px))'} 10px 88px`
        : '16px 12px 60px'
    }}>
      {isMobileView && isIOSStandaloneView && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: 'max(46px, env(safe-area-inset-top, 46px))',
          background: '#0f172a',
          zIndex: 9990,
          pointerEvents: 'none'
        }} />
      )}
      <Toaster position="top-center" />

      {/* ── HEADER ──────────────────────────────────────────────── */}
      <div style={{ maxWidth: '680px', margin: isMobileView ? '0 auto 8px' : '0 auto 20px', textAlign: 'center' }}>
        
        {/* Can Murat Onay VIP Test & Canlı Simülasyon Dock'u (Sadece ?admin=true olduğunda) */}
        {isAdminMode && showTestPanel && (
          <div style={{
            background: 'linear-gradient(135deg, rgba(24, 24, 27, 0.95) 0%, rgba(15, 23, 42, 0.98) 100%)',
            border: '2px solid rgba(245, 158, 11, 0.8)',
            borderRadius: '12px',
            padding: '16px 18px',
            marginBottom: '20px',
            boxShadow: '0 8px 30px rgba(245, 158, 11, 0.25)',
            textAlign: 'left'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', borderBottom: '1px solid rgba(245, 158, 11, 0.25)', paddingBottom: '8px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '20px' }}></span>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 900, color: '#fbbf24', letterSpacing: '0.5px' }}>
                    Can Murat – test paneli
                  </div>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                    Şasi kantar geçişlerini, yüksek kredi tutarlarını ve prestijli müşteri linklerini buradan test edin.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTestPanel(false)}
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  color: '#cbd5e1',
                  borderRadius: '6px',
                  padding: '3px 8px',
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                Kapat 
              </button>
            </div>

            {/* 1. Hızlı Şasi Simülasyonu */}
            <div style={{ marginBottom: '12px' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#f59e0b', marginBottom: '6px' }}>
                1. Hızlı şasi ve kasa ölçüsü testi (tek tıkla yükle):
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '6px' }}>
                {[
                  { id: 'panelvan_12', label: '35S16 12 m³', desc: '3520 şasi (3.5 ton B ehliyet)' },
                  { id: 'panelvan_16', label: '35S16 16 m³', desc: '4100 şasi (3.5 ton B ehliyet)' },
                  { id: 'panelvan_18', label: '35C16 18 m³', desc: 'Çift teker H3 (3.5 ton B ehliyet)' },
                  { id: '35s', label: 'Daily 35S tek teker', desc: '1.5t / 16 m³ (B Ehliyet)' },
                  { id: '35c', label: 'Daily 35C çift teker', desc: '3.5t / B ehliyet çift teker' },
                  { id: '72c', label: 'Daily 72C kamyon', desc: '4.8t / 7.970 kg Kantar' },
                  { id: '100e', label: 'Eurocargo 100E', desc: '6.5t / 10.875 kg Kantar' },
                  { id: '120e', label: 'Eurocargo 120E', desc: '8t / 12.950 kg Kantar' },
                  { id: '10teker', label: 'Eurocargo 10 teker', desc: '16 ton / 26.000 kg kantar' },
                  { id: 'tway_10_540', label: 'T-Way 10T 540 BG', desc: '6x4 / 10 teker / Cursor 13' },
                  { id: 'tway_10_460', label: 'T-Way 10T 460 BG', desc: '6x4 / 10 teker hafriyat' },
                  { id: 'tway_12_540', label: 'T-Way 12T 460 BG Damper', desc: '8x4 / 12 Teker / 32-50t GVW' },
                  { id: 'tway_12_460', label: 'T-Way 12T 460 BG Mikser', desc: '8x4 / 12 teker mikser' },
                  { id: 'sway', label: 'IVECO S-Way', desc: '25t+ / 40 ton katar' }
                ].map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleApplyPreset(item.id)}
                    style={{
                      background: 'rgba(0, 0, 0, 0.4)',
                      border: '1px solid rgba(245, 158, 11, 0.35)',
                      color: '#f8fafc',
                      padding: '6px 8px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <div>{item.label}</div>
                    <div style={{ fontSize: '11px', color: '#fbbf24', fontWeight: 500 }}>{item.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Müşteri İçin Prestijli Link Üretici */}
            <div style={{ background: 'rgba(0, 0, 0, 0.45)', borderRadius: '8px', padding: '10px 12px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#38bdf8', marginBottom: '8px' }}>
                2. Müşteriye özel link üretici (/ozel-teklif):
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                <div>
                  <label style={{ fontSize: '11px', color: '#94a3b8', display: 'block', marginBottom: '2px' }}>Firma / müşteri adı</label>
                  <input
                    type="text"
                    value={testGenCompany}
                    onChange={(e) => setTestGenCompany(e.target.value)}
                    placeholder="Örn: Karadeniz Dağıtım Ltd."
                    style={{
                      width: '100%',
                      background: 'rgba(15, 23, 42, 0.8)',
                      border: '1px solid rgba(255, 255, 255, 0.15)',
                      color: '#f8fafc',
                      borderRadius: '6px',
                      padding: '6px 8px',
                      fontSize: '12px'
                    }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '11px', color: '#94a3b8', display: 'block', marginBottom: '2px' }}>Telefon no</label>
                  <input
                    type="text"
                    value={testGenPhone}
                    onChange={(e) => setTestGenPhone(e.target.value)}
                    placeholder="0544 622 59 31"
                    style={{
                      width: '100%',
                      background: 'rgba(15, 23, 42, 0.8)',
                      border: '1px solid rgba(255, 255, 255, 0.15)',
                      color: '#f8fafc',
                      borderRadius: '6px',
                      padding: '6px 8px',
                      fontSize: '12px'
                    }}
                  />
                </div>
              </div>

              {/* URL Önizleme Kutusu */}
              <div style={{
                background: 'rgba(15, 23, 42, 0.9)',
                border: '1px dashed rgba(56, 189, 248, 0.4)',
                borderRadius: '6px',
                padding: '6px 10px',
                fontSize: '11px',
                color: '#38bdf8',
                wordBreak: 'break-all',
                marginBottom: '8px',
                fontFamily: 'monospace'
              }}>
                {getGeneratedVipLink(false)}
              </div>

              {/* Hızlı Aksiyon Butonları */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <button
                  type="button"
                  onClick={handleCopyGeneratedVipLink}
                  style={{
                    background: '#0284c7',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <FiCopy size={12} /> Linki kopyala
                </button>
                <button
                  type="button"
                  onClick={handleCopyVipWhatsAppTemplate}
                  style={{
                    background: '#22c55e',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <FiMessageSquare size={12} /> WhatsApp VIP mesajını kopyala
                </button>
                <button
                  type="button"
                  onClick={handleCopyLinkedInPostTemplate}
                  style={{
                    background: 'linear-gradient(135deg, #0077b5 0%, #004182 100%)',
                    color: '#fff',
                    border: '1px solid #0077b5',
                    borderRadius: '6px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  title="LinkedIn'de paylaşılacak hazır profesyonel gönderi metnini kopyala"
                >
                  <FiShare2 size={12} />  LinkedIn gönderisini kopyala
                </button>
                <button
                  type="button"
                  onClick={handleTestOpenGeneratedLink}
                  style={{
                    background: 'rgba(255, 255, 255, 0.1)',
                    color: '#e2e8f0',
                    border: '1px solid rgba(255, 255, 255, 0.2)',
                    borderRadius: '6px',
                    padding: '6px 10px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Yeni sekmede test et
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Eğer test panel kapalıysa ama isTestRoute ise ufak bir açma çubuğu göster */}
        {!showTestPanel && isTestRoute && (
          <div style={{
            background: 'rgba(245, 158, 11, 0.12)',
            border: '1px dashed rgba(245, 158, 11, 0.5)',
            borderRadius: '8px',
            padding: '8px 14px',
            marginBottom: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            textAlign: 'left'
          }}>
            <div style={{ fontSize: '12px', color: '#fbbf24', fontWeight: 700 }}>
              Can Murat Onay test modu aktif (satış sorumlusu)
            </div>
            <button
              type="button"
              onClick={() => setShowTestPanel(true)}
              style={{
                background: '#f59e0b',
                color: '#0f172a',
                border: 'none',
                borderRadius: '6px',
                padding: '4px 10px',
                fontSize: '11px',
                fontWeight: 800,
                cursor: 'pointer'
              }}
            >
              Test dock'unu aç
            </button>
          </div>
        )}

        {/* Gerçek bina fotoğrafı + adres: müşteri linkin kimden geldiğini ilk bakışta görsün */}
        <div style={{
          borderRadius: '12px',
          overflow: 'hidden',
          marginBottom: isMobileView ? '8px' : '16px',
          background: '#0f172a',
          border: '1px solid rgba(56, 189, 248, 0.42)'
        }}>
          <img
            src="/erc-samsun-plaza.jpg"
            alt="IVECO ERC Samsun Otomotiv binası"
            width="1152"
            height="360"
            style={{ width: '100%', height: isMobileView ? '108px' : '205px', objectFit: 'cover', objectPosition: 'center 60%', display: 'block' }}
          />
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '0 4px 0 12px',
            textAlign: 'left'
          }}>
            <span style={{ fontSize: '12px', fontWeight: 600, color: '#e2e8f0', lineHeight: 1.3 }}>
              Atatürk Bulvarı No:122/3, Çarşamba / Samsun
            </span>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent('IVECO ERC Otomotiv, Atatürk Bulvarı No:122/3, Çarşamba, Samsun')}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ minHeight: '44px', padding: '0 8px', display: 'inline-flex', alignItems: 'center', fontSize: '12px', fontWeight: 800, color: '#7dd3fc', textDecoration: 'none', whiteSpace: 'nowrap' }}
            >
              Yol tarifi
            </a>
          </div>
        </div>

        {/* VIP Karşılama Kartı (Linkten Müşteri / Firma Bilgisi Gelmişse) */}
        {isVipCustomer && !isMobileView && (
          <div style={{
            background: 'linear-gradient(135deg, rgba(0, 75, 147, 0.45) 0%, rgba(15, 23, 42, 0.85) 100%)',
            border: '1px solid rgba(59, 130, 246, 0.45)',
            borderRadius: '12px',
            padding: '14px 18px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: '0 8px 24px rgba(0, 75, 147, 0.25)',
            textAlign: 'left'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '42px',
                height: '42px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #0284c7 0%, #004B93 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '15px', fontWeight: 800, color: '#ffffff',
                flexShrink: 0
              }}>
                CM
              </div>
              <div>
                <div style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 800, letterSpacing: '0.8px' }}>
                  Firmanıza özel hazırlandı
                </div>
                <div style={{ fontSize: '16px', fontWeight: 800, color: '#f8fafc', lineHeight: 1.25 }}>
                  Hoş geldiniz, {customerCompany || customerName || 'değerli müşterimiz'}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '3px' }}>
                  Size uygun şasileri, fiyatları ve kredi seçeneklerini <strong style={{ color: '#e2e8f0' }}>Can Murat</strong> hazırladı.
                </div>
              </div>
            </div>
            <button
              onClick={handleShareLink}
              style={{
                background: 'rgba(255, 255, 255, 0.1)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                color: '#f8fafc',
                borderRadius: '8px',
                padding: '7px 12px',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                flexShrink: 0
              }}
              title="Bu bağlantıyı kopyala veya paylaş"
            >
              <FiShare2 size={13} /> Paylaş
            </button>
          </div>
        )}

        {isMobileView ? (
          /* ── MOBİL KOMPAKT ÜST KİMLİK KARTI (ALTTAKİ BUTONLARI TEKRARLAMAZ, EKRAN YERİ KAZANDIRIR) ── */
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            marginBottom: '2px'
          }}>
            {isVipCustomer && (
              <div style={{
                background: 'rgba(2, 132, 199, 0.22)',
                border: '1px solid rgba(56, 189, 248, 0.45)',
                borderRadius: '8px',
                padding: '6px 10px',
                fontSize: '0.75rem',
                fontWeight: 800,
                color: '#f8fafc',
                textAlign: 'left'
              }}>
                Hoş geldiniz, <strong style={{ color: '#38bdf8' }}>{customerCompany || customerName || 'değerli müşterimiz'}</strong>
              </div>
            )}
            <div style={{
              background: '#0f172a',
              border: '1.5px solid rgba(56, 189, 248, 0.48)',
              borderRadius: '12px',
              padding: '8px 11px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', textAlign: 'left', minWidth: 0 }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #0284c7 0%, #004B93 100%)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 900,
                  fontSize: '12px',
                  flexShrink: 0,
                  border: '1px solid rgba(56, 189, 248, 0.5)'
                }}>
                  {SALES_REP.initials}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: 900, color: '#ffffff', lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {SALES_REP.name}
                  </div>
                  <div style={{ fontSize: '0.69rem', color: '#4ade80', fontWeight: 800, marginTop: '1px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    IVECO ERC Samsun · {SALES_REP.phoneDisplay}
                  </div>
                </div>
              </div>
              <img
                src="/logo-iveco-white.png"
                alt="IVECO"
                style={{ height: '15px', width: 'auto', maxWidth: '68px', objectFit: 'contain', flexShrink: 0 }}
              />
            </div>
          </div>
        ) : (
          <>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '12px',
              background: 'rgba(30, 52, 86, 0.88)',
              border: '1px solid rgba(56, 189, 248, 0.42)',
              padding: '8px 18px',
              borderRadius: '35px',
              marginBottom: '14px',
              boxShadow: '0 4px 20px rgba(0, 75, 147, 0.35)',
              flexWrap: 'wrap',
              justifyContent: 'center'
            }}>
              <img src="/logo-iveco-white.png" alt="IVECO" style={{ height: '24px', objectFit: 'contain' }} />
              <span style={{ height: '20px', width: '1px', background: 'rgba(56, 189, 248, 0.4)', display: 'inline-block' }} />
              <img src="/logo-erc-samsun-white.png" alt="ERC Samsun Otomotiv" style={{ height: '28px', objectFit: 'contain' }} />
              <span style={{
                fontSize: '11px',
                color: '#fbbf24',
                fontWeight: 800,
                background: 'rgba(245, 158, 11, 0.15)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                padding: '3px 9px',
                borderRadius: '12px',
                letterSpacing: '0.5px'
              }}>
                Yetkili satıcı & servis
              </span>
            </div>

            <h1 style={{ fontSize: '24px', fontWeight: 800, color: '#ffffff', lineHeight: 1.3, margin: '0 0 6px' }}>
              IVECO 2026 fiyat listesi ve kredi seçenekleri
            </h1>
            <p style={{ fontSize: '13px', color: '#cbd5e1', margin: 0 }}>
              Daily 35, Daily 70C, Eurocargo ve S-Way şasilerin güncel fiyatlarını, taşıma kapasitelerini ve <strong>banka kredi kampanyalarını</strong> burada bulabilirsiniz.
            </p>

            {/* Satış Sorumlusu Can Murat Temsilci Rozeti & Hızlı İletişim Butonları */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              background: 'rgba(30, 52, 86, 0.88)',
              border: '1px solid rgba(56, 189, 248, 0.42)',
              borderRadius: '25px',
              padding: '6px 16px',
              marginTop: '12px',
              flexWrap: 'wrap',
              justifyContent: 'center',
              boxShadow: '0 4px 18px rgba(0, 75, 147, 0.25)'
            }}>
              <div style={{ width: '30px', height: '30px', borderRadius: '50%', background: 'linear-gradient(135deg, #0284c7 0%, #004B93 100%)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: '12px' }}>
                {SALES_REP.initials}
              </div>
              <div style={{ textAlign: 'left', fontSize: '12px', marginRight: '4px' }}>
                <span style={{ color: '#f8fafc', fontWeight: 800, display: 'block' }}>{SALES_REP.name}</span>
                <span style={{ color: '#38bdf8', fontWeight: 600 }}>{SALES_REP.title} • {SALES_REP.phoneDisplay}</span>
              </div>

              {/* Hemen Ara */}
              <a
                href={`tel:${SALES_REP.phoneClean}`}
                style={{
                  minHeight: '44px',
                  background: '#0284c7',
                  color: '#fff',
                  borderRadius: '20px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  textDecoration: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
                title={`${SALES_REP.name}'ı Telefonla Ara`}
              >
                <FiPhone size={12} /> Ara
              </a>

              {/* WhatsApp */}
              <button
                type="button"
                onClick={handleDirectWhatsApp}
                style={{
                  minHeight: '44px',
                  background: '#22c55e',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '20px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
                title="WhatsApp üzerinden görüş"
              >
                <FiMessageSquare size={12} /> WhatsApp
              </button>

              {/* E-Posta */}
              <button
                type="button"
                onClick={handleDirectEmail}
                style={{
                  minHeight: '44px',
                  background: 'rgba(56, 189, 248, 0.15)',
                  color: '#38bdf8',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  borderRadius: '20px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
                title="Resmi proforma talebi için e-posta gönder"
              >
                <FiMail size={12} /> E-Posta
              </button>

              {/* Rehbere Kaydet (vCard) */}
              <button
                type="button"
                onClick={handleDownloadVCard}
                style={{
                  minHeight: '44px',
                  background: 'rgba(245, 158, 11, 0.15)',
                  color: '#fbbf24',
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  borderRadius: '20px',
                  padding: '4px 10px',
                  fontSize: '12px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer'
                }}
                title="Satış sorumlusu Can Murat iletişim kartını telefona indir & rehbere kaydet"
              >
                <FiDownload size={12} /> Rehbere ekle
              </button>

              {/* Yalnızca ?admin=true parametresiyle açtığında görünen dahili araçlar */}
              {isAdminMode && (
                <>
                  {/* Müşteriye Gönder */}
                  <button
                    type="button"
                    onClick={() => setShowSendModal(true)}
                    style={{
                      background: 'linear-gradient(135deg, #0284c7 0%, #004B93 100%)',
                      color: '#fff',
                      border: '1px solid #38bdf8',
                      borderRadius: '20px',
                      padding: '4px 12px',
                      fontSize: '12px',
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      cursor: 'pointer',
                      boxShadow: '0 0 14px rgba(56, 189, 248, 0.4)'
                    }}
                    title="Müşteriye özel yakışıklı WhatsApp teklif linki ve QR kod hazırla"
                  >
                    <FiShare2 size={13} />  Müşteriye gönder
                  </button>

                  <button
                    onClick={handleShareLink}
                    style={{
                      background: 'rgba(255, 255, 255, 0.08)',
                      color: '#94a3b8',
                      border: '1px solid rgba(255, 255, 255, 0.15)',
                      borderRadius: '20px',
                      padding: '4px 10px',
                      fontSize: '12px',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: 'pointer'
                    }}
                    title="Sistemin linkini kopyala"
                  >
                    <FiCopy size={12} /> Linki kopyala
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowTestPanel(prev => !prev)}
                    style={{
                      background: showTestPanel ? '#f59e0b' : 'rgba(245, 158, 11, 0.15)',
                      color: showTestPanel ? '#0f172a' : '#fbbf24',
                      border: '1px solid rgba(245, 158, 11, 0.45)',
                      borderRadius: '20px',
                      padding: '4px 10px',
                      fontSize: '12px',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: 'pointer'
                    }}
                    title="Satış sorumlusu Can Murat VIP test paneli ve müşteri link üreticisini aç/kapat"
                  >
                    {showTestPanel ? 'Test paneli açık' : 'Test paneli'}
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {/* ── LINKEDIN ZİYARETÇİSİ ÖZEL KARŞILAMA BANNER'I ── */}
      {isFromLinkedIn && !isMobileView && (
        <div style={{
          maxWidth: '880px',
          margin: '0 auto 16px',
          background: 'linear-gradient(135deg, rgba(0, 119, 181, 0.35) 0%, rgba(15, 23, 42, 0.85) 100%)',
          border: '1.5px solid rgba(0, 119, 181, 0.6)',
          borderRadius: '12px',
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          boxShadow: '0 8px 24px rgba(0, 119, 181, 0.25)',
          textAlign: 'left'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '50%',
              background: '#0077b5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '20px',
              flexShrink: 0
            }}>
              
            </div>
            <div>
              <div style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 800, letterSpacing: '0.8px' }}>
                LinkedIn bağlantısından hoş geldiniz
              </div>
              <div style={{ fontSize: '16px', fontWeight: 800, color: '#f8fafc', lineHeight: 1.25 }}>
                IVECO ERC Samsun müşteri bilgi sayfasına hoş geldiniz
              </div>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '3px' }}>
                Güncel fiyatlar, kasa seçenekleri, kredi hesabı ve sık sorulan soruların cevapları aşağıdaki sekmelerde.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── DERNEK / ODA / BİRLİK ÖZEL PROTOKOL BANNER'I (SİMDER, Arıcılar Birliği vb.) ── */}
      {activePartner && (
        <div style={{
          maxWidth: '1080px',
          margin: '0 auto 16px',
          background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.22) 0%, rgba(15, 23, 42, 0.96) 55%, rgba(245, 158, 11, 0.22) 100%)',
          border: '2px solid rgba(16, 185, 129, 0.65)',
          borderRadius: '18px',
          padding: isMobileView ? '14px' : '18px 22px',
          display: 'flex',
          flexDirection: isMobileView ? 'column' : 'row',
          alignItems: isMobileView ? 'flex-start' : 'center',
          justifyContent: 'space-between',
          gap: '14px',
          boxShadow: '0 10px 32px rgba(16, 185, 129, 0.22)',
          textAlign: 'left'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            {activePartner.logoUrl ? (
              <div style={{
                background: '#ffffff',
                padding: '6px 14px',
                borderRadius: '12px',
                border: '2px solid rgba(239, 68, 68, 0.45)',
                boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                <img
                  src={activePartner.logoUrl}
                  alt={activePartner.shortName}
                  style={{ height: isMobileView ? '34px' : '42px', width: 'auto', objectFit: 'contain' }}
                />
              </div>
            ) : (
              <div style={{
                width: isMobileView ? '46px' : '54px',
                height: isMobileView ? '46px' : '54px',
                borderRadius: '12px',
                background: 'rgba(16, 185, 129, 0.22)',
                border: '1.5px solid #10b981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: isMobileView ? '1.5rem' : '1.75rem',
                flexShrink: 0
              }}>
                {activePartner.icon || ''}
              </div>
            )}

            <div>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(16, 185, 129, 0.22)',
                border: '1px solid rgba(16, 185, 129, 0.5)',
                color: '#6ee7b7',
                fontSize: '11px',
                fontWeight: 900,
                padding: '3px 10px',
                borderRadius: '999px',
                marginBottom: '5px',
                letterSpacing: '0.5px'
              }}>
                Resmi kurumsal protokol & üye indirim ekranı
              </div>
              <div style={{ fontSize: isMobileView ? '1.02rem' : '1.16rem', fontWeight: 900, color: '#ffffff', lineHeight: 1.25 }}>
                {activePartner.fullName} üyelerine hoş geldiniz
              </div>
              <div style={{ fontSize: isMobileView ? '0.78rem' : '0.82rem', color: '#cbd5e1', marginTop: '4px', lineHeight: 1.4 }}>
                {activePartner.extraPerk} — <strong>Aşağıdaki tüm 2026 model şasi fiyatlarında {activePartner.shortName} üye indiriminiz otomatik olarak düşülmüştür.</strong>
              </div>
              <div style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 800, marginTop: '5px' }}>
                Yetkili: Satış Sorumlusu Can Murat • 0544 622 59 31 (IVECO ERC Samsun Otomotiv)
              </div>
            </div>
          </div>

          <div style={{
            background: 'rgba(2, 6, 23, 0.85)',
            border: '1.5px solid #fbbf24',
            borderRadius: '12px',
            padding: '10px 16px',
            textAlign: 'center',
            flexShrink: 0,
            width: isMobileView ? '100%' : 'auto'
          }}>
            <div style={{ fontSize: '11px', color: '#fde047', fontWeight: 800 }}>
              Aktif {activePartner.shortName} avantajı
            </div>
            <div style={{ fontSize: isMobileView ? '1.08rem' : '1.15rem', fontWeight: 900, color: '#4ade80', marginTop: '2px' }}>
              {activePartner.discountType === 'percent'
                ? `%${activePartner.discountValue} özel iskonto`
                : `-${activePartner.discountValue.toLocaleString('tr-TR')} ₺ / Araç`}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
              Satış sorumlusu Can Murat notu 
            </div>
          </div>
        </div>
      )}

      {/* ── BANKAYA ÖZEL KURUMSAL FİNANSMAN & PORTFÖY BANNER'I (Sadece Seçilen Bankanın Oranları Görünür) ── */}
      {lockedBank && (
        <div style={{
          maxWidth: '1080px',
          margin: '0 auto 12px',
          background: `linear-gradient(135deg, ${lockedBank.bg || 'rgba(16, 185, 129, 0.22)'} 0%, rgba(15, 23, 42, 0.96) 65%, rgba(2, 132, 199, 0.2) 100%)`,
          border: `1.5px solid ${lockedBank.color || '#10b981'}`,
          borderRadius: isMobileView ? '12px' : '16px',
          padding: isMobileView ? '9px 12px' : '14px 18px',
          display: 'flex',
          flexDirection: isMobileView ? 'row' : 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
          boxShadow: '0 8px 24px rgba(2, 6, 23, 0.35)',
          textAlign: 'left'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobileView ? '8px' : '12px', flex: '1 1 240px', minWidth: 0 }}>
            <div style={{
              width: isMobileView ? '34px' : '44px',
              height: isMobileView ? '34px' : '44px',
              borderRadius: '8px',
              background: lockedBank.bg || 'rgba(16, 185, 129, 0.22)',
              border: `1.5px solid ${lockedBank.color || '#10b981'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: isMobileView ? '1.15rem' : '1.45rem',
              flexShrink: 0
            }}>
              {lockedBank.icon || ''}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{
                fontSize: isMobileView ? '0.64rem' : '0.7rem',
                fontWeight: 900,
                color: lockedBank.color || '#4ade80',
                letterSpacing: '0.4px'
              }}>
                {lockedBank.name} {lockedBank.branchName ? `(${lockedBank.branchName}) ` : ''}ticari finansman sayfası
              </div>
              <div style={{
                fontSize: isMobileView ? '0.82rem' : '0.98rem',
                fontWeight: 900,
                color: '#ffffff',
                lineHeight: 1.25
              }}>
                {lockedBank.bankerName
                  ? `Sayın ${lockedBank.bankerName} portföyü — Yalnızca ${lockedBank.shortName} resmi oranları aktif`
                  : `Bu bağlantıda yalnızca ${lockedBank.name} resmi ticari kredi oranları listelenmektedir`}
              </div>
              {!isMobileView && (
                <div style={{ fontSize: '0.75rem', color: '#cbd5e1', marginTop: '2px' }}>
                  {lockedBank.description} • <strong>Aynı gün şasi proforma faturası: Satış Sorumlusu Can Murat (0544 622 59 31)</strong>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setActiveMainTab('krediler');
              recordCustomerFootprint('Banka Özel Linki', `${lockedBank.name} Kredi Tablosu Açıldı`, 'Banka Özel Banner');
            }}
            style={{
              minHeight: '44px',
              background: lockedBank.color || '#10b981',
              color: '#020617',
              border: 'none',
              borderRadius: '8px',
              padding: isMobileView ? '7px 10px' : '9px 14px',
              fontSize: isMobileView ? '0.72rem' : '0.78rem',
              fontWeight: 900,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            {lockedBank.icon} {lockedBank.shortName} Oran Tablosu 
          </button>
        </div>
      )}

      {/* ULTRA SADE 2'Lİ SEÇİM BARI: ARAÇ FİYATLARI VEYA BANKA KREDİ TABLOSU */}
      <div style={{
        maxWidth: '1080px',
        margin: '0 auto 12px',
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '8px',
        background: 'rgba(15, 23, 42, 0.85)',
        padding: '6px',
        borderRadius: '12px',
        border: '1px solid rgba(56, 189, 248, 0.3)'
      }}>
        <button
          type="button"
          onClick={() => {
            setActiveMainTab('fiyatlar');
            recordCustomerFootprint('Başlangıç Kutusu', '2026 Fiyat Listesi', 'Hızlı Başlangıç');
          }}
          style={{
            minHeight: '44px',
            padding: isMobileView ? '10px 8px' : '11px 14px',
            borderRadius: '8px',
            background: activeMainTab === 'fiyatlar'
              ? 'linear-gradient(135deg, #0284c7 0%, #004B93 100%)'
              : 'transparent',
            border: activeMainTab === 'fiyatlar' ? '1.5px solid #38bdf8' : '1px solid transparent',
            color: activeMainTab === 'fiyatlar' ? '#ffffff' : '#94a3b8',
            fontWeight: 900,
            fontSize: isMobileView ? '0.78rem' : '0.86rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          
          <span>Fiyatlar ve taksit</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveMainTab('krediler');
            recordCustomerFootprint('Başlangıç Kutusu', lockedBank ? `${lockedBank.name} Kredi Tablosu` : 'Banka Kredi & Taksit Tablosu', 'Hızlı Başlangıç');
          }}
          style={{
            minHeight: '44px',
            padding: isMobileView ? '10px 8px' : '11px 14px',
            borderRadius: '8px',
            background: activeMainTab === 'krediler'
              ? 'linear-gradient(135deg, #059669 0%, #065f46 100%)'
              : 'transparent',
            border: activeMainTab === 'krediler' ? '1.5px solid #4ade80' : '1px solid transparent',
            color: activeMainTab === 'krediler' ? '#ffffff' : '#94a3b8',
            fontWeight: 900,
            fontSize: isMobileView ? '0.78rem' : '0.86rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}
        >
          <span>{lockedBank ? lockedBank.icon : ''}</span>
          <span>{lockedBank ? `${lockedBank.shortName} kredi oranları` : 'Banka kredileri'}</span>
        </button>
      </div>

      {activeMainTab === 'fiyatlar' && isAdrRef(refCode) && (
        <AdrTaxPanel
          eurRate={tcmbEurRate}
          onDirectWhatsApp={handleDirectWhatsApp}
          onTrackFootprint={recordCustomerFootprint}
        />
      )}

      {/* Öne çıkan 6 ay ödemesiz kampanya (Kuveyt Türk / Albaraka): fiyat listesindeyken tabloya götürür */}
      {activeMainTab === 'fiyatlar' && graceBankName(lockedBank) && (
        <button
          type="button"
          data-testid="kuveyt-strip"
          onClick={() => {
            setActiveMainTab('krediler');
            const bankName = graceBankName(lockedBank);
            recordCustomerFootprint(`${bankName} 6 Ay Ödemesiz Açıldı`, bankName, 'Öne Çıkan Kampanya');
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            width: '100%',
            maxWidth: '1080px',
            margin: '0 auto 12px',
            minHeight: '52px',
            padding: '10px 14px',
            borderRadius: '12px',
            border: '1.5px solid #10b981',
            background: 'linear-gradient(120deg, #065f46 0%, #0f1c32 100%)',
            color: '#fff',
            textAlign: 'left',
            cursor: 'pointer'
          }}
        >
          <span>
            <span style={{ display: 'block', fontSize: '14px', fontWeight: 900 }}>{graceBankName(lockedBank)}: ilk 6 ay ödeme yok</span>
            <span style={{ display: 'block', fontSize: '12px', color: '#d1fae5', marginTop: '2px' }}>1–6 milyon TL, sonra 18 aya kadar eşit taksit</span>
          </span>
          <span style={{ flexShrink: 0, fontSize: '13px', fontWeight: 900, color: '#6ee7b7' }}>Taksitleri gör</span>
        </button>
      )}

      {/* ── SEKME 2: 2026 MODEL FİYAT LİSTESİ ── */}
      {activeMainTab === 'fiyatlar' && (
        <div style={{ maxWidth: '1080px', margin: '0 auto 30px' }}>
          <PricingCatalogTab
            initialSector={sectorParam || activePartner?.defaultSector || ''}
            allowedGroups={allowedGroups}
            allowedModelIds={isAdrRef(refCode) ? ADR_MODEL_IDS : null}
            partnerProtocol={activePartner}
            lockedBank={lockedBank}
            onOpenLoanTab={() => {
              setActiveMainTab('krediler');
              recordCustomerFootprint('Fiyat Listesinden Banka Tablosuna Geçti', lockedBank ? lockedBank.name : 'Tüm Bankalar', 'Banka Kredi Sekmesi');
            }}
            onSelectVehicle={(vehicle) => {
              recordCustomerFootprint('Kredi Planı İnceleme', vehicle?.model || String(vehicle), lockedBank ? `${lockedBank.name} Özel Linkten Seçildi` : '2026 Fiyat Listesinden Seçildi');
              handleSelectVehicle(vehicle);
              setActiveMainTab('secici');
              setStep(2);
              setTimeout(() => {
                const resEl = document.getElementById('simple-selected-vehicle-result');
                if (resEl) resEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 80);
            }}
            onDirectWhatsApp={(customMsg) => handleDirectWhatsApp(customMsg)}
            onTrackFootprint={recordCustomerFootprint}
            salesRep={SALES_REP}
            onFocusVehicleChange={(f) => { catalogFocusRef.current = f; }}
            knownPhone={quickPhoneUnlocked ? customerPhone : ''}
            onOpenKvkk={() => setShowKvkkModal(true)}
            onLeavePhone={(phone, vehicleLabel) => handleQuickPhoneIdentify(
              phone,
              '',
              `Özel İskonto Talebi — Numarasını Tanımladı (${vehicleLabel})`.slice(0, 200),
              vehicleLabel,
              'Numaranız Can Murat\'a iletildi. Size özel rakamı WhatsApp\'tan yazacak.'
            )}
            onOpenBodyworkGallery={() => {
              setShowBodyworkGallery(true);
              setTimeout(() => {
                const g = document.getElementById('bodywork-examples-gallery');
                if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }, 120);
            }}
          />
        </div>
      )}

      {/* ── SEKME 3: ÜST YAPI & KASA REHBERİ ── */}
      {activeMainTab === 'ust-yapi' && (
        <div style={{ maxWidth: '1080px', margin: '0 auto 30px' }}>
          <BodyworkExamplesGallery
            selectedModelHint={selectedModelKey || matched?.modelTitle || ''}
            selectedBodyHint={selectedBody}
            onInspectExample={(item) =>
              recordCustomerFootprint(
                `Örnek Üstyapı İnceledi: ${item.title}`,
                item.seriesLabel,
                item.bodyTypeLabel
              )
            }
          />
          <BodyStructureTab
            onSelectBody={(bodyId) => {
              setSelectedBody(bodyId);
              setActiveMainTab('secici');
              setStep(1);
            }}
            onDirectWhatsApp={(customMsg) => handleDirectWhatsApp(customMsg)}
            salesRep={SALES_REP}
          />
        </div>
      )}

      {/* ── SEKME 4: KREDİLER & FİNANSMAN ── */}
      {activeMainTab === 'krediler' && (
        <div style={{ maxWidth: '1080px', margin: '0 auto 30px' }}>
          <LoanFinanceTab
            lockedBank={lockedBank}
            onDirectWhatsApp={(customMsg) => handleDirectWhatsApp(customMsg)}
            salesRep={SALES_REP}
          />
        </div>
      )}

      {/* ── SEKME 5: SIKÇA SORULAN SORULAR (LINKEDIN & MÜŞTERİ SSS) ── */}
      {activeMainTab === 'sss' && (
        <div style={{ maxWidth: '980px', margin: '0 auto 30px' }}>
          <FaqLinkedInTab
            onDirectWhatsApp={(customMsg) => handleDirectWhatsApp(customMsg)}
            salesRep={SALES_REP}
          />
        </div>
      )}

      {/* ── SEKME 6: TCO & RAKİP KARŞILAŞTIRMA (M. & F. VERİLERİ) ── */}
      {activeMainTab === 'tco' && (
        <div style={{ maxWidth: '1080px', margin: '0 auto 30px' }}>
          <TcoCompetitorTab
            onDirectWhatsApp={(customMsg) => handleDirectWhatsApp(customMsg)}
            salesRep={SALES_REP}
          />
        </div>
      )}

      {/* ── SEKME 1: ÇOK BASİT TEK EKRANLI KOLAY ARAÇ & KREDİ SEÇİCİ (KARMAŞIK SÜRGÜ YOK, ADIM DUVARI YOK) ── */}
      {activeMainTab === 'secici' && (() => {
        const ALL_SIMPLE_GROUPS = [
          {
            id: 'kamyonet',
            groupCode: 'daily35_chassis',
            title: '3.5 ton kamyonet',
            subtitle: 'B ehliyet • Kasa konulur',
            desc: 'Şehir içi serbest girer, otomobil ehliyetiyle kullanılır (1.5 - 3.5 Ton yük)',
            image: '/vehicles/daily-35s-sasi.jpg',
            defaultKey: 'chassis_35c',
            options: [
              { key: 'chassis_35c', label: 'Çift teker (ağır yük • 35C16)', sub: '2.065.000 TL’den' },
              { key: 'chassis_35s', label: 'Tek teker (hafif yük • 35S16)', sub: '1.905.000 TL’den' }
            ]
          },
          {
            id: 'panelvan',
            groupCode: 'daily35_van',
            title: 'Kapalı panelvan',
            subtitle: 'B ehliyet • Hazır sac kasa',
            desc: 'Kargo, market, gıda ve koli dağıtımı için hazır kapalı sac gövde',
            image: '/vehicles/daily-panelvan.jpg',
            defaultKey: 'panelvan_16',
            options: [
              { key: 'panelvan_12', label: 'Orta boy (12 m³ • Tek teker)', sub: '1.925.000 TL Peşin' },
              { key: 'panelvan_16', label: 'Uzun boy (16 m³ • Tek teker)', sub: '2.050.000 TL Peşin' },
              { key: 'panelvan_18', label: 'En büyük boy (18 m³ • Çift teker)', sub: '2.320.000 TL Peşin' }
            ]
          },
          {
            id: 'daily70',
            groupCode: 'daily70',
            title: '7 ton kamyon (70C)',
            subtitle: 'C ehliyet • 4.8 ton net yük',
            desc: 'Resmi kantardan 7.970 kg ile geçer, 6.20 metreye kadar uzun kasa olur',
            image: '/vehicles/daily-35c-72c.jpg',
            defaultKey: 'truck_72c',
            options: [
              { key: 'truck_72c', label: 'Daily 70C / 72C şasi kamyon (4.8 ton yük)', sub: '2.390.000 TL Peşin' }
            ]
          },
          {
            id: 'eurocargo',
            groupCode: 'eurocargo',
            title: 'Eurocargo',
            subtitle: 'C ehliyet • 10–18 ton • 14–20 palet',
            desc: '6.5 Tondan 16 Tona kadar ağır yük taşıyan 6 teker ve 10 teker Eurocargo kamyonlar',
            image: '/vehicles/eurocargo-100-120.jpg',
            defaultKey: 'truck_150e',
            options: [
              { key: 'truck_100e', label: '6.5 ton yük (Eurocargo 100E)', sub: '3.330.000 TL Peşin' },
              { key: 'truck_120e', label: '8 ton yük (Eurocargo 120E)', sub: '3.820.000 TL Peşin' },
              { key: 'truck_150e', label: '10.5 ton yük (Eurocargo 150E)', sub: '4.450.000 TL Peşin' },
              { key: 'truck_160e', label: '11 ton yük (Eurocargo 160E)', sub: '5.100.000 TL Peşin' },
              { key: 'truck_10teker', label: '16 ton yük (10 teker Eurocargo)', sub: '5.350.000 TL Peşin' }
            ]
          },
          {
            id: 'cekici',
            groupCode: 'sway',
            title: 'Tır çekici (S-Way)',
            subtitle: 'CE ehliyet • Uzun yol tır',
            desc: '40 Ton dorse çekici • Yurtiçi ve uluslararası nakliye filoları (500 / 530 / 580 BG)',
            image: '/vehicles/sway-cekici.jpg?v=2',
            defaultKey: 'tractor_sway',
            options: [
              { key: 'tractor_sway', label: 'S-Way 500 / 530 / 580 Çekici', sub: '123.000 €’dan' }
            ]
          },
          {
            id: 'hafriyat',
            groupCode: 'tway',
            title: 'Mikser & hafriyat (T-Way)',
            subtitle: '12 teker & 10 teker şantiye',
            desc: '12 teker beton mikseri (5.750.000 TL nakit) ve 12 teker hafriyat damperi (5.850.000 TL nakit)',
            image: '/vehicles/tway-damper.jpg',
            defaultKey: 'tway_12teker_460',
            options: [
              { key: 'tway_12teker_460', label: '12 teker beton mikseri 460 BG (8x4)', sub: '5.750.000 TL nakit / 6.075.000 TL liste' },
              { key: 'tway_12teker_540', label: '12 teker ağır hafriyat 460 BG (8x4)', sub: '5.850.000 TL nakit / 6.175.000 TL liste' },
              { key: 'tway_10teker_540', label: '10 teker hafriyat 540 BG (6x4)', sub: '26 ton kantar (özel proje)' },
              { key: 'tway_10teker_460', label: '10 teker hafriyat 460 BG (6x4)', sub: '26 ton kantar (özel proje)' }
            ]
          }
        ];

        const SIMPLE_GROUPS = allowedGroups.length > 0
          ? ALL_SIMPLE_GROUPS.filter(g => allowedGroups.includes(g.groupCode))
          : ALL_SIMPLE_GROUPS;

        const activeGroup = SIMPLE_GROUPS.find(g => g.options.some(o => o.key === matched.modelKey)) || SIMPLE_GROUPS[0] || ALL_SIMPLE_GROUPS[0];

        return (
          <div style={{
            maxWidth: '760px',
            margin: '0 auto 30px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px'
          }}>
            {/* ── ADIM 1: 6 BÜYÜK RESİMLİ HALK DİLİNDE ARAÇ GRUBU KUTUSU ── */}
            <div style={{
              background: 'rgba(26, 44, 74, 0.92)',
              border: '1.5px solid rgba(56, 189, 248, 0.38)',
              borderRadius: '12px',
              padding: isMobileView ? '12px' : '18px',
              boxShadow: '0 8px 28px rgba(8, 15, 30, 0.35)'
            }}>
              <div style={{ marginBottom: '10px', textAlign: 'left' }}>
                <div style={{ fontSize: isMobileView ? '1rem' : '1.12rem', fontWeight: 900, color: '#ffffff' }}>
                  1. Hangi tip araç bakıyorsunuz? (üzerine dokunun)
                </div>
                <div style={{ fontSize: '12px', color: '#bae6fd', marginTop: '2px' }}>
                  Karmaşık ayarlarla uğraşmayın; sadece baktığınız araç tipine dokunun, fiyatı ve kredi taksiti hemen aşağıda açılsın:
                </div>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: isMobileView ? 'repeat(2, minmax(0, 1fr))' : 'repeat(3, minmax(0, 1fr))',
                gap: isMobileView ? '8px' : '10px'
              }}>
                {SIMPLE_GROUPS.map(group => {
                  const isGroupSelected = activeGroup.id === group.id;
                  return (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => {
                        handleSelectVehicle(group.defaultKey);
                        recordCustomerFootprint('Kolay Araç Seçici Grubu Seçildi', group.title, group.subtitle);
                      }}
                      style={{
                        minWidth: 0,
                        background: isGroupSelected
                          ? 'linear-gradient(135deg, #0284c7 0%, #004B93 100%)'
                          : 'rgba(15, 23, 42, 0.85)',
                        border: isGroupSelected ? '2.5px solid #4ade80' : '1px solid rgba(148, 163, 184, 0.3)',
                        borderRadius: '12px',
                        padding: isMobileView ? '8px' : '10px',
                        cursor: 'pointer',
                        textAlign: 'center',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '5px',
                        boxShadow: isGroupSelected ? '0 6px 18px rgba(16, 185, 129, 0.32)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{
                        width: '100%',
                        height: isMobileView ? '52px' : '58px',
                        background: '#ffffff',
                        borderRadius: '8px',
                        padding: '3px 6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        boxSizing: 'border-box'
                      }}>
                        <img
                          src={group.image}
                          alt={group.title}
                          loading="lazy"
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', display: 'block' }}
                        />
                      </div>

                      <div style={{ width: '100%' }}>
                        <div style={{
                          fontSize: isMobileView ? '0.82rem' : '0.88rem',
                          fontWeight: 900,
                          color: '#ffffff',
                          lineHeight: 1.2
                        }}>
                          {group.title}
                        </div>
                        <div style={{
                          fontSize: isMobileView ? '0.67rem' : '0.7rem',
                          fontWeight: 800,
                          color: isGroupSelected ? '#bbf7d0' : '#38bdf8',
                          marginTop: '2px'
                        }}>
                          {group.subtitle}
                        </div>
                      </div>

                      {isGroupSelected && (
                        <span style={{
                          background: '#22c55e',
                          color: '#020617',
                          fontSize: '11px',
                          fontWeight: 900,
                          padding: '2px 8px',
                          borderRadius: '999px'
                        }}>
                         Seçili
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Seçilen Grubun Alt Modelleri (Varsa 2-5 Büyük Kolay Buton) */}
              {activeGroup.options.length > 1 && (
                <div style={{
                  marginTop: '12px',
                  paddingTop: '12px',
                  borderTop: '1px dashed rgba(56, 189, 248, 0.35)',
                  textAlign: 'left'
                }}>
                  <div style={{ fontSize: '12px', fontWeight: 900, color: '#fde047', marginBottom: '7px' }}>
                    {activeGroup.title} İçinden Hangisi Size Uygun?
                  </div>
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: isMobileView ? '1fr' : 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '7px'
                  }}>
                    {activeGroup.options.map(opt => {
                      const isOptSel = matched.modelKey === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            handleSelectVehicle(opt.key);
                            recordCustomerFootprint('Kolay Araç Seçici Alt Model Seçildi', opt.label, opt.sub);
                          }}
                          style={{
                            padding: '10px 12px',
                            borderRadius: '8px',
                            background: isOptSel
                              ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.32) 0%, rgba(15, 23, 42, 0.95) 100%)'
                              : 'rgba(15, 23, 42, 0.8)',
                            border: isOptSel ? '2px solid #22c55e' : '1px solid rgba(148, 163, 184, 0.28)',
                            color: '#ffffff',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '8px',
                            textAlign: 'left'
                          }}
                        >
                          <span style={{ fontSize: '13px', fontWeight: 800 }}>
                            {isOptSel ? '' : ''}{opt.label}
                          </span>
                          <span style={{
                            fontSize: '12px',
                            fontWeight: 900,
                            color: isOptSel ? '#4ade80' : '#7dd3fc',
                            whiteSpace: 'nowrap'
                          }}>
                            {opt.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* ── ADIM 2 (AYNI EKRANDA): SEÇİLEN ARACIN NET FİYATI, KREDİSİ VE TEK TUŞLA WHATSAPP / ARAMA ── */}
            <div
              id="simple-selected-vehicle-result"
              style={{
                background: 'rgba(26, 44, 74, 0.92)',
                border: '2px solid rgba(56, 189, 248, 0.45)',
                borderRadius: '12px',
                padding: isMobileView ? '14px 12px' : '20px',
                boxShadow: '0 8px 32px rgba(8, 15, 30, 0.35)'
              }}
            >
              {/* Seçilen Araç Özet Kartı */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(0, 75, 147, 0.4) 0%, rgba(16, 185, 129, 0.15) 100%)',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                borderRadius: '12px',
                padding: isMobileView ? '14px' : '18px',
                marginBottom: '16px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: 6 }}>
                  <span style={{ background: '#10b981', color: '#0f172a', fontWeight: 900, fontSize: '12px', padding: '3px 9px', borderRadius: '12px' }}>
                   Seçtiğiniz araç özeti & fiyatı
                  </span>
                  <span style={{ fontSize: '0.75rem', color: '#38bdf8', fontWeight: 800 }}>
                    {matched.badge}
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <h3 style={{ fontSize: isMobileView ? '1.12rem' : '1.28rem', fontWeight: 900, color: '#f8fafc', margin: '0 0 6px' }}>
                      {matched.modelTitle}
                    </h3>
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                      gap: '6px',
                      background: 'rgba(15, 23, 42, 0.72)',
                      padding: '8px',
                      borderRadius: '8px',
                      border: '1px solid rgba(255,255,255,0.1)',
                      textAlign: 'center'
                    }}>
                      <div>
                        <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block', fontWeight: 700 }}>Taşıma kapasitesi</span>
                        <strong style={{ fontSize: isMobileView ? '0.82rem' : '0.9rem', color: '#4ade80' }}>~{(matched.payloadKg / 1000).toFixed(1)} Ton Yük</strong>
                      </div>
                      <div>
                        <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block', fontWeight: 700 }}>Ehliyet sınıfı</span>
                        <strong style={{ fontSize: isMobileView ? '0.82rem' : '0.9rem', color: '#ffffff' }}>{matched.license.split(' ')[0]} Ehliyet</strong>
                      </div>
                      <div>
                        <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block', fontWeight: 700 }}>Kasa boyu</span>
                        <strong style={{ fontSize: isMobileView ? '0.78rem' : '0.86rem', color: '#38bdf8' }}>
                          {matched.dims?.length ? matched.dims.length.split(' (')[0] : matched.wheelbase}
                        </strong>
                      </div>
                    </div>
                  </div>
                  {(() => {
                    const matchedSticker = getVehicleSticker(matched);
                    if (!matchedSticker) return null;
                    return (
                      <div
                        title={matchedSticker.label}
                        style={{
                          flexShrink: 0,
                          width: isMobileView ? '80px' : '94px',
                          height: isMobileView ? '56px' : '64px',
                          background: '#ffffff',
                          borderRadius: '12px',
                          border: '2px solid rgba(56, 189, 248, 0.85)',
                          boxShadow: '0 5px 14px rgba(0, 0, 0, 0.4)',
                          padding: '3px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden'
                        }}
                      >
                        <img
                          src={matchedSticker.src}
                          alt={matchedSticker.label}
                          style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                        />
                      </div>
                    );
                  })()}
                </div>

                {/* 2026 RESMİ SATIŞ FİYATI & PEŞİN İNDİRİMİ */}
                {matched.isTway ? (
                  <div style={{
                    background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.16) 0%, rgba(180, 83, 9, 0.28) 100%)',
                    border: '1.5px solid rgba(245, 158, 11, 0.5)',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    marginBottom: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#fcd34d' }}>
                        T-Way şantiye & hafriyat özel fiyatlandırma
                      </div>
                      <div style={{ fontSize: '16px', fontWeight: 900, color: '#fef08a', marginTop: '3px' }}>
                        Proje & filo fiyatı için satış sorumlusu Can Murat ile görüşün
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDirectWhatsApp(`Merhaba Can Murat Bey, ${matched.modelTitle || matched.title} T-Way aracı için özel fiyatlandırma ve şasi teslim süresi hakkında bilgi alabilir miyim?`)}
                      style={{
                        background: '#22c55e',
                        color: '#0f172a',
                        fontWeight: 900,
                        fontSize: '13px',
                        padding: '9px 14px',
                        borderRadius: '8px',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <FiPhoneCall size={15} /> WhatsApp'tan fiyat sor
                    </button>
                  </div>
                ) : matched.currency === 'EUR' ? (
                  <div style={{
                    background: 'linear-gradient(135deg, rgba(30, 58, 138, 0.4) 0%, rgba(15, 23, 42, 0.8) 100%)',
                    border: '1.5px solid rgba(59, 130, 246, 0.45)',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    marginBottom: '12px'
                  }}>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#93c5fd' }}>
                      2026 S-Way çekici liste fiyatları (1 € = {tcmbEurRate.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL)
                    </div>
                    <div style={{ fontSize: '18px', fontWeight: 900, color: '#60a5fa', marginTop: '3px' }}>
                      {matched.displayPrice || '123.000 € – 131.000 €'}{' '}
                      <span style={{ fontSize: '14px', color: '#4ade80', fontWeight: 800 }}>
                        ({Math.round(123000 * tcmbEurRate).toLocaleString('tr-TR')} TL – {Math.round(131000 * tcmbEurRate).toLocaleString('tr-TR')} TL)
                      </span>
                    </div>
                  </div>
                ) : matched.campaignPriceText ? (
                  <div style={{
                    background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(15, 23, 42, 0.85) 100%)',
                    border: '1.5px solid rgba(16, 185, 129, 0.45)',
                    borderRadius: '12px',
                    padding: '12px 14px',
                    marginBottom: '12px'
                  }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px' }}>
                      <div style={{ background: 'rgba(16, 185, 129, 0.18)', borderRadius: '8px', padding: '10px 12px', border: '1px solid rgba(16, 185, 129, 0.45)' }}>
                        <span style={{ fontSize: '11px', color: '#6ee7b7', display: 'block', fontWeight: 800 }}>Peşin alım fiyatı (KDV dahil)</span>
                        <strong style={{ fontSize: '20px', color: '#4ade80', fontWeight: 900 }}>{matched.cashPriceText}</strong>
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '8px', padding: '10px 12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                        <span style={{ fontSize: '11px', color: '#cbd5e1', display: 'block', fontWeight: 700 }}>Kampanyalı / kredili fiyat</span>
                        <strong style={{ fontSize: '16px', color: '#f8fafc' }}>{matched.campaignPriceText}</strong>
                      </div>
                    </div>
                  </div>
                ) : null}

                {/* İsteğe Bağlı Teknik Detaylar & PDF */}
                <button
                  type="button"
                  onClick={() => setShowTechDetailsMobile(prev => !prev)}
                  style={{
                    width: '100%',
                    background: 'rgba(15, 23, 42, 0.8)',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    color: '#7dd3fc',
                    fontSize: '12px',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer'
                  }}
                >
                  <span>Detaylı Kasa Ölçüleri, Kantar & Teknik Broşür (PDF)</span>
                  <span>{showTechDetailsMobile ? 'Gizle ▴' : 'Göster ▾'}</span>
                </button>

                {showTechDetailsMobile && (
                  <div style={{ marginTop: '10px', background: 'rgba(10, 18, 36, 0.85)', borderRadius: '8px', padding: '12px', border: '1px solid rgba(255,255,255,0.08)' }}>
                    <div style={{ fontSize: '0.75rem', color: '#e2e8f0', marginBottom: '8px', lineHeight: 1.45 }}>
                      <strong>{matched.kantarTitle}:</strong> {matched.kantarDesc}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '12px', color: '#cbd5e1', marginBottom: '10px' }}>
                      <span>Kasa boyu: <strong style={{ color: '#38bdf8' }}>{matched.dims?.length}</strong></span>
                      <span>Kasa eni: <strong style={{ color: '#38bdf8' }}>{matched.dims?.width}</strong></span>
                      <span>Palet: <strong style={{ color: '#4ade80' }}>{matched.dims?.pallets}</strong></span>
                    </div>
                    <a
                      href={matched.pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        background: 'rgba(56, 189, 248, 0.15)',
                        border: '1px solid rgba(56, 189, 248, 0.4)',
                        borderRadius: '8px',
                        padding: '8px 12px',
                        color: '#fff',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        textDecoration: 'none'
                      }}
                    >
                      <FiDownload size={14} /> Resmi Teknik Broşürü İndir (PDF)
                    </a>
                  </div>
                )}
              </div>

              {/* ── KREDİ & TAKSİT SEÇENEKLERİ (SADELEŞTİRİLMİŞ) ── */}
              <div style={{
                background: 'rgba(15, 23, 42, 0.78)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                borderRadius: '12px',
                padding: isMobileView ? '12px' : '16px',
                marginBottom: '16px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
                  <div style={{ fontSize: '14px', fontWeight: 900, color: '#f8fafc' }}>
                    2. Bu aracın kredi & taksit seçenekleri
                  </div>
                  {(!lockedBank || lockedBank.hasEurCampaigns) && (
                    <div style={{ display: 'flex', gap: '4px', background: 'rgba(2, 6, 23, 0.7)', padding: '3px', borderRadius: '8px' }}>
                      <button
                        type="button"
                        onClick={() => { setLoanCurrencyMode('TRY'); setShowAllLoansMobile(false); }}
                        style={{
                          background: loanCurrencyMode === 'TRY' ? '#0284c7' : 'transparent',
                          color: loanCurrencyMode === 'TRY' ? '#fff' : '#94a3b8',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '5px 10px',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        TL Kredi
                      </button>
                      <button
                        type="button"
                        onClick={() => { setLoanCurrencyMode('EUR'); setShowAllLoansMobile(false); }}
                        style={{
                          background: loanCurrencyMode === 'EUR' ? '#10b981' : 'transparent',
                          color: loanCurrencyMode === 'EUR' ? '#fff' : '#94a3b8',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '5px 10px',
                          fontSize: '12px',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        Euro kredisi
                      </button>
                    </div>
                  )}
                </div>

                {loanCurrencyMode === 'EUR' ? (
                  <div>
                    {!lockedBank && (
                      <div style={{ display: 'grid', gridTemplateColumns: isMobileView ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: '6px', marginBottom: '10px' }}>
                        {visibleFinderEurBanks.map(bank => {
                          const isSelected = activeFinderEurBankId === bank.id;
                          return (
                            <button
                              key={bank.id}
                              type="button"
                              onClick={() => { setSelectedEurBankId(bank.id); setSelectedEurCampaignId(null); }}
                              style={{
                                background: isSelected ? bank.bg : 'rgba(255,255,255,0.04)',
                                border: `1.5px solid ${isSelected ? bank.color : 'rgba(255,255,255,0.1)'}`,
                                borderRadius: '8px',
                                padding: '8px',
                                color: '#fff',
                                fontSize: '12px',
                                fontWeight: 800,
                                cursor: 'pointer'
                              }}
                            >
                              {bank.icon} {bank.shortName}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: isMobileView ? '1fr' : 'repeat(2, 1fr)', gap: '8px' }}>
                      {(showAllLoansMobile ? eurBankPresets : eurBankPresets.slice(0, 4)).map(preset => {
                        const isChosen = activeEurCampaign?.id === preset.id;
                        return (
                          <div
                            key={preset.id}
                            onClick={() => setSelectedEurCampaignId(preset.id)}
                            style={{
                              background: isChosen ? 'rgba(16, 185, 129, 0.18)' : 'rgba(0,0,0,0.35)',
                              border: `1.5px solid ${isChosen ? '#10b981' : 'rgba(255,255,255,0.1)'}`,
                              borderRadius: '8px',
                              padding: '10px 12px',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center'
                            }}
                          >
                            <div>
                              <div style={{ fontSize: '13px', fontWeight: 800, color: '#fff' }}>{preset.title}</div>
                              <div style={{ fontSize: '11px', color: '#38bdf8', fontWeight: 700 }}>{preset.rateLabel}</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: '18px', fontWeight: 900, color: '#34d399' }}>€{preset.monthly.toLocaleString('tr-TR')}/Ay</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div>
                    {/* Banka Seçimi (Sadece tek banka kilidi yoksa gösterilir) */}
                    {!lockedBank && (
                      <div style={{ marginBottom: '10px' }}>
                        <div style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 700, marginBottom: '6px' }}>
                          Çalıştığınız bankayı seçin:
                        </div>
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: isMobileView ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
                          gap: '6px'
                        }}>
                          {visibleFinderBanks.map(bank => {
                            const isSelected = activeFinderBankId === bank.id;
                            return (
                              <button
                                key={bank.id}
                                type="button"
                                onClick={() => {
                                  setSelectedBankId(bank.id);
                                  setSelectedCampaignId(null);
                                  setShowAllLoansMobile(false);
                                }}
                                style={{
                                  background: isSelected ? bank.bg : 'rgba(255, 255, 255, 0.04)',
                                  border: `1.5px solid ${isSelected ? bank.color : 'rgba(255, 255, 255, 0.1)'}`,
                                  borderRadius: '8px',
                                  padding: '7px 8px',
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                  color: '#fff',
                                  fontSize: '12px',
                                  fontWeight: 800,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between'
                                }}
                              >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {bank.icon} {bank.shortName}
                                </span>
                                {isSelected && <span style={{ color: '#4ade80', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}><FiCheck size={13} /></span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Taksit Kartları */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: isMobileView ? '1fr' : 'repeat(2, 1fr)',
                      gap: '8px'
                    }}>
                      {(showAllLoansMobile ? availableCampaigns : availableCampaigns.slice(0, 4)).map(camp => {
                        const isChosen = activeCampaign?.id === camp.id;
                        return (
                          <div
                            key={camp.id}
                            onClick={() => setSelectedCampaignId(camp.id)}
                            style={{
                              background: isChosen ? 'rgba(56, 189, 248, 0.16)' : 'rgba(0, 0, 0, 0.35)',
                              border: `1.5px solid ${isChosen ? '#38bdf8' : 'rgba(255, 255, 255, 0.1)'}`,
                              borderRadius: '8px',
                              padding: '10px 12px',
                              cursor: 'pointer',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '8px'
                            }}
                          >
                            <div>
                              <div style={{ fontSize: '13px', fontWeight: 800, color: '#f8fafc' }}>{camp.title}</div>
                              <div style={{ fontSize: '11px', color: camp.rate === 0 ? '#4ade80' : '#94a3b8', fontWeight: 700, marginTop: '2px' }}>
                                {camp.rateLabel} {camp.gracePeriodMonths ? `• İlk ${camp.gracePeriodMonths} ay ödemesiz` : ''}
                              </div>
                            </div>
                            <div style={{ textAlign: 'right', flexShrink: 0 }}>
                              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Aylık taksit</div>
                              <div style={{ fontSize: '18px', fontWeight: 900, color: '#fbbf24' }}>
                                {camp.monthly.toLocaleString('tr-TR')} TL
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {availableCampaigns.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setShowAllLoansMobile(prev => !prev)}
                        style={{
                          width: '100%',
                          background: 'rgba(56, 189, 248, 0.12)',
                          border: '1px solid rgba(56, 189, 248, 0.3)',
                          color: '#38bdf8',
                          borderRadius: '8px',
                          padding: '8px',
                          fontSize: '12px',
                          fontWeight: 800,
                          marginTop: '8px',
                          cursor: 'pointer'
                        }}
                      >
                        {showAllLoansMobile ? 'Daha az vade göster ▴' : `Diğer vade & tutarları gör (${availableCampaigns.length} seçenek) ▾`}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* ── TEK TUŞLA WHATSAPP VEYA TELEFON BIRAKMA ── */}
              <button
                type="button"
                onClick={handleDirectWhatsApp}
                style={{
                  width: '100%',
                  background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '12px',
                  padding: '15px',
                  fontWeight: 900,
                  fontSize: isMobileView ? '0.95rem' : '1.02rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  cursor: 'pointer',
                  boxShadow: '0 6px 18px rgba(34, 197, 94, 0.4)',
                  marginBottom: '12px'
                }}
              >
                <FiMessageSquare size={19} /> Bu araç için WhatsApp'tan hemen fiyat & bilgi al
              </button>

              <button
                type="button"
                onClick={() => {
                  const activeBankObj = visibleFinderBanks.find(b => b.id === activeFinderBankId);
                  const bankTitle = lockedBank?.name || activeBankObj?.name || 'IVECO anlaşmalı banka';
                  const campLine = loanCurrencyMode === 'EUR' && activeEurCampaign
                    ? `• Seçilen Euro kredisi: ${activeEurCampaign.title} — aylık €${(activeEurCampaign.monthly || 0).toLocaleString('tr-TR')} / ay (toplam: €${(activeEurCampaign.total || 0).toLocaleString('tr-TR')})`
                    : activeCampaign
                      ? `• Seçilen kredi planı (${bankTitle}): ${activeCampaign.title} — aylık ${(activeCampaign.monthly || 0).toLocaleString('tr-TR')} TL / ay (toplam: ${(activeCampaign.total || (activeCampaign.monthly * activeCampaign.term) || 0).toLocaleString('tr-TR')} TL)`
                      : `• Kredi kampanyası: 1.000.000 TL 12 ay %0 faiz (83.333 TL/ay) veya 6 ay ödemesiz ticari kredi`;
                  recordCustomerFootprint('Hesap Özeti Ortağa / Muhasebeciye Gönderildi', matched?.modelTitle, campLine);
                  const shareUrl = `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_ortak_muhasebe_secici${lockedBank ? `&bank=${lockedBank.id}` : ''}`;
                  const msg =
                    `2026 IVECO araç fiyatı, kredi ve muhasebe özeti\n\n` +
                    `Seçilen Araç: ${matched?.fullTitle || matched?.title}\n` +
                    `Fiyat Bilgisi: ${matched?.priceRange || '-'}\n` +
                    `${campLine}\n` +
                    `Kantar & İstiap: ${matched?.kantarTitle || '-'} (${matched?.kantarDesc || ''})\n` +
                    `Muhasebe & Vergi Avantajı: %20 İndirilecek KDV tek seferde mahsup edilir; ticari şaside kıst amortisman yoktur, 1. yıl %20 tam amortisman gider yazılabilir.\n\n` +
                    `Yetkili: Can Murat, IVECO ERC Samsun – ${SALES_REP.phoneDisplay}\n` +
                    `Detaylı fiyat, takas ve kredi hesaplama ekranı:\n${shareUrl}`;
                  openWhatsAppPartnerShare(msg, matched?.fullTitle || matched?.title);
                }}
                style={{
                  width: '100%',
                  background: 'rgba(16, 185, 129, 0.16)',
                  color: '#6ee7b7',
                  border: '1.5px solid rgba(16, 185, 129, 0.5)',
                  borderRadius: '12px',
                  padding: '11px 14px',
                  fontWeight: 900,
                  fontSize: isMobileView ? '0.82rem' : '0.86rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  cursor: 'pointer',
                  marginBottom: '12px'
                }}
              >
                Tüm hesabı ortağıma / muhasebecime gönder (WhatsApp)
              </button>

              {!submitted ? (
                <form onSubmit={handleSubmitLead} style={{ background: 'rgba(15, 23, 42, 0.78)', border: '1px solid rgba(56, 189, 248, 0.28)', borderRadius: '12px', padding: '12px' }}>
                  <div style={{ fontSize: '13px', fontWeight: 800, color: '#f8fafc', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FiPhone size={14} color="#38bdf8" /> Veya numaranızı yazın, sizi arayıp anlatalım:
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobileView ? '1fr' : '1.2fr 0.9fr auto', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="tel"
                      placeholder="Cep telefonunuz (05XX XXX XX XX) *"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(formatPhoneInput(e.target.value))}
                      style={{
                        width: '100%',
                        background: 'rgba(0,0,0,0.45)',
                        border: '1.5px solid rgba(56, 189, 248, 0.5)',
                        borderRadius: '8px',
                        padding: '10px 12px',
                        color: '#38bdf8',
                        fontWeight: 800,
                        fontSize: '14px'
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Adınız / firma (isteğe bağlı)"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        setCustomerCompany(e.target.value);
                      }}
                      style={{
                        width: '100%',
                        background: 'rgba(0,0,0,0.35)',
                        border: '1px solid rgba(255,255,255,0.14)',
                        borderRadius: '8px',
                        padding: '10px 12px',
                        color: '#fff',
                        fontSize: '13px'
                      }}
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      style={{
                        background: 'linear-gradient(135deg, #004B93 0%, #2b7de9 100%)',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '8px',
                        padding: '10px 16px',
                        fontWeight: 800,
                        fontSize: '13px',
                        cursor: submitting ? 'not-allowed' : 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {submitting ? 'İletiliyor...' : 'Beni arayın'}
                    </button>
                  </div>
                </form>
              ) : (
                <div style={{
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  borderRadius: '12px',
                  padding: '14px',
                  textAlign: 'center'
                }}>
                  <FiCheckCircle size={28} style={{ color: '#10b981', marginBottom: '4px' }} />
                  <div style={{ fontSize: '14px', fontWeight: 800, color: '#f8fafc' }}>
                    Numaranız satış sorumlusu Can Murat'a ulaştı
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ── SATIŞ SORUMLUSU CAN MURAT VIP TEST SİMÜLASYON RAPOR MODALI ── */}
      {testSimulationResult && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0, 0, 0, 0.85)',
          backdropFilter: 'blur(8px)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px'
        }}>
          <div style={{
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
            border: '2px solid #f59e0b',
            borderRadius: '12px',
            maxWidth: '560px',
            width: '100%',
            padding: '20px',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6)',
            color: '#f8fafc',
            textAlign: 'left'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', borderBottom: '1px solid rgba(245, 158, 11, 0.3)', paddingBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '24px' }}></span>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 900, color: '#fbbf24' }}>
                    CRM pipeline simülasyonu başarılı
                  </h3>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                    Satış sorumlusu Can Murat test önizleme raporu ({testSimulationResult.timestamp})
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTestSimulationResult(null)}
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: 'none',
                  color: '#cbd5e1',
                  borderRadius: '6px',
                  padding: '4px 10px',
                  cursor: 'pointer',
                  fontWeight: 700
                }}
              >
                Kapat
              </button>
            </div>

            <div style={{ background: 'rgba(0, 0, 0, 0.4)', borderRadius: '8px', padding: '12px', marginBottom: '12px', fontSize: '12px', lineHeight: 1.6 }}>
              <div style={{ color: '#38bdf8', fontWeight: 800, marginBottom: '6px' }}>CRM lead verisi:</div>
              <div><strong>Firma / İsim:</strong> {testSimulationResult.company_name}</div>
              <div><strong>Telefon:</strong> {testSimulationResult.phone} ({testSimulationResult.city})</div>
              <div><strong>Model & Şasi:</strong> {testSimulationResult.target_model}</div>
              <div><strong>Kredi kampanyası:</strong> {testSimulationResult.target_campaign}</div>
              <div><strong>Lead kaynağı:</strong> {testSimulationResult.source}</div>
              <div><strong>Niyet skoru:</strong> %{testSimulationResult.intent_score} ({testSimulationResult.intent_level.toUpperCase()})</div>
            </div>

            <div style={{ background: 'rgba(0, 0, 0, 0.3)', borderRadius: '8px', padding: '10px', marginBottom: '14px', fontSize: '12px', color: '#cbd5e1', whiteSpace: 'pre-wrap', fontFamily: 'monospace', maxHeight: '140px', overflowY: 'auto' }}>
              {testSimulationResult.notes}
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  setTestSimulationResult(null);
                  handleDirectWhatsApp();
                }}
                style={{
                  flex: 1,
                  background: '#22c55e',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '10px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <FiMessageSquare size={14} /> WhatsApp'ta test mesajını gör
              </button>
              <button
                type="button"
                onClick={() => setTestSimulationResult(null)}
                style={{
                  background: '#334155',
                  color: '#e2e8f0',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '10px 16px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Tamam
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MÜŞTERİYE PRESTİJLİ LİNK & TEKLİF GÖNDERİM MASASI (MODAL) ── */}
      {showSendModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(2, 6, 23, 0.85)',
          backdropFilter: 'blur(8px)',
          zIndex: 99999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px'
        }}>
          <div style={{
            background: 'linear-gradient(145deg, #0f172a 0%, #1e293b 100%)',
            border: '2px solid rgba(56, 189, 248, 0.4)',
            borderRadius: '20px',
            width: '100%',
            maxWidth: '940px',
            maxHeight: '92vh',
            overflowY: 'auto',
            padding: '22px',
            boxShadow: '0 25px 60px rgba(0, 0, 0, 0.7), 0 0 30px rgba(56, 189, 248, 0.25)',
            position: 'relative'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '18px', borderBottom: '1px solid rgba(255, 255, 255, 0.1)', paddingBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'rgba(2, 132, 199, 0.15)',
                  border: '1px solid rgba(56, 189, 248, 0.3)',
                  padding: '6px 12px',
                  borderRadius: '12px'
                }}>
                  <img src="/logo-iveco-white.png" alt="IVECO" style={{ height: '20px', objectFit: 'contain' }} />
                  <div style={{ height: '16px', width: '1px', background: 'rgba(255, 255, 255, 0.25)' }} />
                  <img src="/logo-erc-samsun-white.png" alt="ERC Samsun" style={{ height: '24px', objectFit: 'contain' }} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    Müşteriye prestijli teklif & link gönder
                    <span style={{ fontSize: '11px', background: '#f59e0b', color: '#0f172a', padding: '2px 8px', borderRadius: '12px', fontWeight: 800 }}>
                      Canlı WhatsApp simülasyonu
                    </span>
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '3px' }}>
                    <strong style={{ color: '#e2e8f0' }}>{SALES_REP.name}</strong> • {SALES_REP.dealership} ({SALES_REP.phoneDisplay} • {SALES_REP.email})
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setShowSendModal(false); setShowQrCode(false); }}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(255, 255, 255, 0.15)',
                  color: '#94a3b8',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  fontSize: '18px'
                }}
              >
                
              </button>
            </div>

            {/* Modal Body: 2 Columns */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '16px' }}>
              
              {/* SOL KOLON: Müşteri Bilgileri & Gönderim Butonları */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#38bdf8', letterSpacing: '0.8px', marginBottom: '10px' }}>
                  1. Müşteri & firma bilgileri
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                  <div>
                    <label style={{ fontSize: '12px', color: '#cbd5e1', display: 'block', marginBottom: '4px', fontWeight: 600 }}>
                      Firma / müşteri ünvanı
                    </label>
                    <input
                      type="text"
                      value={sendCompany}
                      onChange={(e) => setSendCompany(e.target.value)}
                      placeholder="Örn: Öz Karadeniz Nakliyat Ltd."
                      style={{
                        width: '100%',
                        background: 'rgba(15, 23, 42, 0.9)',
                        border: '1px solid rgba(56, 189, 248, 0.3)',
                        borderRadius: '8px',
                        padding: '9px 12px',
                        color: '#f8fafc',
                        fontSize: '13px'
                      }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div>
                      <label style={{ fontSize: '12px', color: '#cbd5e1', display: 'block', marginBottom: '4px', fontWeight: 600 }}>
                        Müşteri telefonu (WhatsApp)
                      </label>
                      <input
                        type="text"
                        value={sendPhone}
                        onChange={(e) => setSendPhone(formatPhoneInput(e.target.value))}
                        placeholder="0544 622 59 31"
                        style={{
                          width: '100%',
                          background: 'rgba(15, 23, 42, 0.9)',
                          border: '1px solid rgba(56, 189, 248, 0.3)',
                          borderRadius: '8px',
                          padding: '9px 12px',
                          color: '#f8fafc',
                          fontSize: '13px'
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '12px', color: '#cbd5e1', display: 'block', marginBottom: '4px', fontWeight: 600 }}>
                        Yetkili adı (opsiyonel)
                      </label>
                      <input
                        type="text"
                        value={sendContactName}
                        onChange={(e) => setSendContactName(e.target.value)}
                        placeholder="Örn: Ahmet Bey"
                        style={{
                          width: '100%',
                          background: 'rgba(15, 23, 42, 0.9)',
                          border: '1px solid rgba(255, 255, 255, 0.15)',
                          borderRadius: '8px',
                          padding: '9px 12px',
                          color: '#f8fafc',
                          fontSize: '13px'
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', color: '#cbd5e1', display: 'block', marginBottom: '4px', fontWeight: 600 }}>
                      Müşteri e-posta adresi (opsiyonel — Outlook / webmail için)
                    </label>
                    <input
                      type="email"
                      value={sendEmail}
                      onChange={(e) => setSendEmail(e.target.value)}
                      placeholder="Örn: info@karadeniznakliyat.com"
                      style={{
                        width: '100%',
                        background: 'rgba(15, 23, 42, 0.9)',
                        border: '1px solid rgba(255, 255, 255, 0.15)',
                        borderRadius: '8px',
                        padding: '9px 12px',
                        color: '#f8fafc',
                        fontSize: '13px'
                      }}
                    />
                  </div>
                </div>

                {/* Mesaj Şablonu Seçimi */}
                <div style={{ marginBottom: '14px' }}>
                  <label style={{ fontSize: '12px', color: '#cbd5e1', display: 'block', marginBottom: '6px', fontWeight: 600 }}>
                    Mesaj şablonu seçin:
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                    {[
                      { id: 'vip', icon: '', label: 'VIP Prestij', desc: 'Kapsamlı sunum' },
                      { id: 'quick', icon: '', label: 'Hızlı özet', desc: 'Net 3 madde' },
                      { id: 'heavy', icon: '', label: 'Ağır şantiye', desc: 'T-Way & Damper' }
                    ].map(tpl => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setSendTemplate(tpl.id)}
                        style={{
                          background: sendTemplate === tpl.id ? 'rgba(2, 132, 199, 0.35)' : 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid',
                          borderColor: sendTemplate === tpl.id ? '#38bdf8' : 'rgba(255, 255, 255, 0.1)',
                          color: sendTemplate === tpl.id ? '#fff' : '#94a3b8',
                          borderRadius: '8px',
                          padding: '8px 6px',
                          cursor: 'pointer',
                          textAlign: 'center'
                        }}
                      >
                        <div style={{ fontSize: '13px', fontWeight: 700 }}>{tpl.icon} {tpl.label}</div>
                        <div style={{ fontSize: '11px', opacity: 0.8, marginTop: '2px' }}>{tpl.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Üretilen Prestijli Link Kutusu */}
                <div style={{
                  background: 'rgba(15, 23, 42, 0.95)',
                  border: '1px dashed rgba(56, 189, 248, 0.5)',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  marginBottom: '14px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}>Müşteriye gidecek özel link:</span>
                    <span style={{ fontSize: '11px', color: '#34d399', fontWeight: 700 }}>Aktif araç: {matched.title}</span>
                  </div>
                  <div style={{
                    fontSize: '12px',
                    color: '#38bdf8',
                    fontFamily: 'monospace',
                    wordBreak: 'break-all',
                    background: 'rgba(0,0,0,0.4)',
                    padding: '6px 8px',
                    borderRadius: '6px'
                  }}>
                    {currentClientLink}
                  </div>
                </div>

                {/* Aksiyon Butonları */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={handleSendViaWhatsApp}
                    style={{
                      background: 'linear-gradient(135deg, #22c55e 0%, #15803d 100%)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '12px 18px',
                      fontSize: '14px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 16px rgba(34, 197, 94, 0.4)'
                    }}
                  >
                    <FiMessageSquare size={16} />  WhatsApp'tan hemen gönder
                  </button>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={handleSendViaEmail}
                      style={{
                        background: 'rgba(56, 189, 248, 0.15)',
                        color: '#38bdf8',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        borderRadius: '8px',
                        padding: '9px 12px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                      title="Müşteriye gitmek üzere Outlook veya varsayılan e-posta istemcisini açar"
                    >
                      <FiMail size={13} />  E-Posta Aç
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadVCard}
                      style={{
                        background: 'rgba(245, 158, 11, 0.15)',
                        color: '#fbbf24',
                        border: '1px solid rgba(245, 158, 11, 0.35)',
                        borderRadius: '8px',
                        padding: '9px 12px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                      title="Can Murat Onay iletişim kartvizitini (.vcf) indirir"
                    >
                      <FiDownload size={13} />  vCard İndir
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={handleCopyMessage}
                      style={{
                        background: 'rgba(255, 255, 255, 0.08)',
                        color: '#f8fafc',
                        border: '1px solid rgba(255, 255, 255, 0.15)',
                        borderRadius: '8px',
                        padding: '9px 12px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                    >
                      <FiCopy size={13} /> Mesajı kopyala
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyOnlyLink}
                      style={{
                        background: 'rgba(255, 255, 255, 0.08)',
                        color: '#38bdf8',
                        border: '1px solid rgba(56, 189, 248, 0.3)',
                        borderRadius: '8px',
                        padding: '9px 12px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                    >
                      <FiCopy size={13} /> Linki kopyala
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowQrCode(prev => !prev)}
                    style={{
                      background: showQrCode ? '#f59e0b' : 'rgba(245, 158, 11, 0.15)',
                      color: showQrCode ? '#0f172a' : '#fbbf24',
                      border: '1px solid rgba(245, 158, 11, 0.4)',
                      borderRadius: '8px',
                      padding: '8px 12px',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px'
                    }}
                  >
                    <FiSmartphone size={13} /> {showQrCode ? 'Karekodu gizle' : 'Showroom / yüzyüze karekod (QR kod) aç'}
                  </button>

                  {/* QR Kod Kutusu (Showroom için) */}
                  {showQrCode && (
                    <div style={{
                      background: '#fff',
                      borderRadius: '12px',
                      padding: '14px',
                      textAlign: 'center',
                      color: '#0f172a',
                      marginTop: '4px',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.5)'
                    }}>
                      <div style={{ fontSize: '12px', fontWeight: 800, marginBottom: '8px', color: '#0f172a' }}>
                        Müşteriniz telefon kamerasından okutsun:
                      </div>
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(currentClientLink)}`}
                        alt="Müşteri QR kodu"
                        style={{ width: '160px', height: '160px', display: 'block', margin: '0 auto', borderRadius: '8px' }}
                      />
                      <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '6px', fontWeight: 600 }}>
                        {sendCompany || 'VIP Müşteri'} için doğrudan açılır
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* SAĞ KOLON: Canlı WhatsApp Görsel Simülasyonu */}
              <div style={{
                background: '#0b141a',
                borderRadius: '12px',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column'
              }}>
                {/* WhatsApp Chat Üst Barı */}
                <div style={{
                  background: '#202c33',
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)'
                }}>
                  <div style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    background: '#004B93',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '12px'
                  }}>
                    
                  </div>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#e9edef' }}>
                      {sendCompany || 'Müşteri sohbeti'}
                    </div>
                    <div style={{ fontSize: '11px', color: '#00a884' }}>
                      çevrimiçi • WhatsApp Business
                    </div>
                  </div>
                </div>

                {/* WhatsApp Chat İç Alanı */}
                <div style={{
                  padding: '14px',
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  background: 'radial-gradient(circle at center, #111b21 0%, #0b141a 100%)'
                }}>
                  
                  {/* WhatsApp Gelen / Gönderilen Balonu */}
                  <div style={{
                    background: '#005c4b',
                    borderRadius: '12px',
                    padding: '8px 10px',
                    maxWidth: '100%',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                    alignSelf: 'flex-end',
                    color: '#e9edef',
                    fontSize: '12px'
                  }}>
                    
                    {/* ZENGİN GÖRSEL LİNK KARTI (OPEN GRAPH PREVIEW) */}
                    <div style={{
                      background: '#025144',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      marginBottom: '8px',
                      border: '1px solid rgba(255, 255, 255, 0.1)'
                    }}>
                      <img
                        src="/og-erc-samsun.jpg"
                        alt="IVECO Önizleme"
                        style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block' }}
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                      <div style={{ padding: '8px 10px' }}>
                        <div style={{ fontSize: '11px', color: '#8696a0', letterSpacing: '0.5px' }}>
                          {PUBLIC_HOST}
                        </div>
                        <div style={{ fontSize: '12px', fontWeight: 800, color: '#f8fafc', marginTop: '2px' }}>
                          IVECO ERC Samsun – 2026 Fiyat Listesi
                        </div>
                        <div style={{ fontSize: '11px', color: '#aebac1', marginTop: '2px', lineHeight: 1.3 }}>
                          Daily, Eurocargo, T-Way ve S-Way güncel fiyatları. Satış Sorumlusu Can Murat, 0544 622 59 31
                        </div>
                      </div>
                    </div>

                    {/* Mesaj Metni Önizlemesi */}
                    <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.45, color: '#e9edef', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
                      {getFormattedMessage()}
                    </div>

                    {/* WhatsApp Saati & Mavi Tık */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '3px', marginTop: '4px', fontSize: '11px', color: '#8696a0' }}>
                      <span>20:25</span>
                      <span style={{ color: '#53bdeb', fontWeight: 800 }}>✓✓</span>
                    </div>
                  </div>

                  <div style={{ textAlign: 'center', fontSize: '11px', color: '#8696a0', marginTop: '4px' }}>
                    Müşteriniz linke tıkladığında adıyla karşılanır ve seçtiğiniz araç hazır açılır.
                  </div>
                </div>

              </div>

            </div>
          </div>
        </div>
      )}

      {/* İSTEĞE BAĞLI: ÖRNEK KASA FOTOĞRAFLARI & EKSTRA HİZMETLER (Varsayılan Kapalı, Sayfayı Uzatmaz) */}
      <div style={{ maxWidth: '1080px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: isMobileView ? '1fr' : '1fr 1fr', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setShowBodyworkGallery(prev => !prev)}
            style={{
              minHeight: '44px',
              width: '100%',
              background: showBodyworkGallery ? 'rgba(2, 132, 199, 0.3)' : 'rgba(15, 28, 50, 0.85)',
              border: showBodyworkGallery ? '1.5px solid #38bdf8' : '1px solid rgba(125, 211, 252, 0.28)',
              borderRadius: '12px',
              padding: '11px 14px',
              color: '#f8fafc',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: isMobileView ? '0.78rem' : '0.84rem',
              fontWeight: 800
            }}
          >
            <span>Şasi üzeri yapılmış 24 örnek kasa fotoğrafı</span>
            <span style={{ color: '#38bdf8' }}>{showBodyworkGallery ? 'Gizle ▴' : 'Fotoğrafları aç ▾'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSmartHub(prev => !prev)}
            style={{
              minHeight: '44px',
              width: '100%',
              background: showSmartHub ? 'rgba(245, 158, 11, 0.25)' : 'rgba(15, 28, 50, 0.85)',
              border: showSmartHub ? '1.5px solid #f59e0b' : '1px solid rgba(251, 191, 36, 0.3)',
              borderRadius: '12px',
              padding: '11px 14px',
              color: '#f8fafc',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: isMobileView ? '0.78rem' : '0.84rem',
              fontWeight: 800
            }}
          >
            <span>4 resimle takas & 24 saat fiyat kilitleme</span>
            <span style={{ color: '#fbbf24' }}>{showSmartHub ? 'Gizle ▴' : 'Aç ▾'}</span>
          </button>
        </div>

        {showBodyworkGallery && (
          <div id="bodywork-examples-gallery">
            <BodyworkExamplesGallery
              selectedModelHint={selectedModelKey || matched?.modelTitle || ''}
              selectedBodyHint={selectedBody}
              onInspectExample={(item) =>
                recordCustomerFootprint(
                  `Örnek Üstyapı İnceledi: ${item.title}`,
                  item.seriesLabel,
                  item.bodyTypeLabel
                )
              }
            />
          </div>
        )}

        {showSmartHub && (
          <div id="smart-customer-action-hub">
            <CustomerSmartActionHub
              activeModelTitle={matched?.modelTitle || 'IVECO 2026 ticari araç'}
              activePrice={matched?.cashPrice || matched?.campaignPrice || 2150000}
              customerCompany={customerCompany || customerName}
              customerPhone={customerPhone}
              customerCity={customerCity}
              customerId={customerIdParam}
              salesRep={SALES_REP}
              onTrackFootprint={recordCustomerFootprint}
            />
          </div>
        )}
      </div>

      {/* ── FOOTER & YASAL BİLGİLENDİRME ─────────────────────────── */}
      <div style={{
        maxWidth: '740px',
        margin: isMobileView ? '24px auto 76px' : '24px auto 0',
        padding: '14px 18px',
        background: 'rgba(15, 23, 42, 0.45)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '12px',
        textAlign: 'center',
        color: '#cbd5e1',
        fontSize: '11px',
        lineHeight: 1.5
      }}>
        <div style={{ color: '#f1f5f9', fontWeight: 800, marginBottom: '4px', fontSize: '0.75rem' }}>
          IVECO ERC Samsun Otomotiv San. ve Tic. A.Ş. • Yetkili satıcı & servis
        </div>
        <p style={{ margin: 0, color: '#94a3b8', fontSize: '11px' }}>
          Bu ekrandaki fiyatlar ve kredi hesaplamaları bilgilendirme amaçlıdır. Kesin proforma fatura ve teslimat tarihi için Satış Sorumlusu Can Murat (0544 622 59 31) ile iletişime geçebilirsiniz.
        </p>
        <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid rgba(148, 163, 184, 0.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            onClick={() => setShowKvkkModal(true)}
            style={{
              background: 'transparent',
              border: 'none',
              padding: '2px 4px',
              color: '#38bdf8',
              fontSize: '11px',
              fontWeight: 700,
              textDecoration: 'underline',
              textUnderlineOffset: '2px',
              cursor: 'pointer'
            }}
          >
            6698 sayılı KVKK aydınlatma metni ve gizlilik bilgilendirmesi
          </button>
          {(customerIdParam || phoneParam) && (
            kvkkApprovedOnline ? (
              <span style={{ fontSize: '11px', fontWeight: 800, color: '#34d399' }}>
                ✓ KVKK & iletişim onayınız kayıtlı
              </span>
            ) : (
              <button
                type="button"
                onClick={handlePortalKvkkApprove}
                style={{
                  background: 'rgba(16, 185, 129, 0.18)',
                  border: '1px solid rgba(16, 185, 129, 0.45)',
                  borderRadius: '6px',
                  padding: '3px 9px',
                  color: '#6ee7b7',
                  fontSize: '11px',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                ✓ Tek tıkla KVKK & kampanya onayı ver
              </button>
            )
          )}
        </div>
      </div>

      {/* ── MOBİL SABİT HIZLI İLETİŞİM BARI (TEK BAR: ÜST ÜSTE BİNMEZ, NET 2 BUTON) ── */}
      {isMobileView && !showSendModal && (
        <div style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 9980,
          background: 'rgba(11, 21, 38, 0.97)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderTop: '1.5px solid rgba(34, 197, 94, 0.5)',
          boxShadow: '0 -6px 24px rgba(0, 0, 0, 0.65)',
          padding: '6px 10px calc(8px + env(safe-area-inset-bottom, 0px))',
          display: 'flex',
          flexDirection: 'column',
          gap: '5px'
        }}>
          <div style={{
            fontSize: '11px',
            fontWeight: 800,
            color: '#86efac',
            textAlign: 'center',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis'
          }}>
            Peşin, takaslı ya da referanslı alımda ek indirim var, sormanız yeterli
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1.45fr',
            gap: '8px',
            alignItems: 'center'
          }}>
            <a
              href={`tel:${SALES_REP.phoneClean}`}
              onClick={() => recordCustomerFootprint('Mobil Alt Bar: Telefonla Ara', matched?.modelTitle, SALES_REP.phoneDisplay)}
              style={{
                background: '#0284c7',
                color: '#fff',
                borderRadius: '8px',
                padding: '10px 8px',
                minHeight: '44px',
                fontSize: '12px',
                fontWeight: 900,
                textDecoration: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                whiteSpace: 'nowrap'
              }}
            >
              <FiPhone size={14} /> Ara
            </a>

            <button
              type="button"
              onClick={() => {
                const focus = activeMainTab === 'fiyatlar' ? catalogFocusRef.current : null;
                if (focus && typeof focus.quote === 'function') {
                  focus.quote(); // ekrandaki aracın adı ve fiyatıyla WhatsApp mesajı + ayak izi
                  return;
                }
                recordCustomerFootprint('Mobil Alt Bar: Son Dip Fiyat Soruldu', matched?.modelTitle, 'Doğrudan WhatsApp');
                handleDirectWhatsApp(
                  `Merhaba Can Murat Bey, 2026 fiyat listesindeki araçlarınızı inceledim. Peşin, kredili veya takaslı alımda bana özel yapabileceğiniz en iyi fiyat ve ek iskonto ne olur?`
                );
              }}
              style={{
                background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                padding: '10px 8px',
                minHeight: '44px',
                fontSize: '12px',
                fontWeight: 900,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '5px',
                whiteSpace: 'nowrap',
                boxShadow: '0 3px 10px rgba(34, 197, 94, 0.35)'
              }}
            >
              <FiMessageSquare size={14} /> WhatsApp'tan fiyat sor
            </button>
          </div>
        </div>
      )}

      {/* ── ORTAĞA / MUHASEBECİYE TÜM HESABI WHATSAPP'TAN GÖNDERME PENCERESİ ── */}
      {partnerShareModal && (
        <div
          onClick={() => setPartnerShareModal(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10050,
            background: 'rgba(2, 6, 23, 0.86)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '540px',
              maxHeight: '88dvh',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              background: 'linear-gradient(165deg, #0f172a 0%, #172554 100%)',
              border: '2px solid #10b981',
              borderRadius: '12px',
              padding: isMobileView ? '14px' : '18px',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.75)',
              color: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 900, color: '#4ade80' }}>
                  Ortağa / mali müşavire WhatsApp hesap aktarımı
                </div>
                <h3 style={{ margin: '2px 0 0', fontSize: isMobileView ? '1rem' : '1.08rem', fontWeight: 900, color: '#ffffff' }}>
                  {partnerShareModal.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPartnerShareModal(null)}
                aria-label="Kapat"
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: 'none',
                  color: '#cbd5e1',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  flexShrink: 0
                }}
              >
                <FiX size={15} /> Kapat
              </button>
            </div>

            {/* 1. YOL: Numara Yazarak Doğrudan WhatsApp Masaüstü / Mobil Uygulamasından Gönder */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const digits = (partnerTargetPhone || '').replace(/\D/g, '');
                if (digits.length < 10) {
                  toast.error('Lütfen ortağınızın veya muhasebecinizin 10 haneli cep numarasını yazın (Örn: 05XX XXX XX XX)');
                  return;
                }
                try {
                  window.localStorage.setItem('iveco_partner_share_phone_v1', partnerTargetPhone.trim());
                } catch {}
                toast.success('WhatsApp açılıyor, tüm hesap mesaj kutusuna aktarıldı');
                openWhatsAppChat(partnerTargetPhone.trim(), partnerShareModal.text);
              }}
              style={{
                background: 'rgba(16, 185, 129, 0.14)',
                border: '1.5px solid rgba(16, 185, 129, 0.5)',
                borderRadius: '12px',
                padding: '12px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <label style={{ fontSize: '12px', fontWeight: 900, color: '#6ee7b7' }}>
                Ortağınızın veya muhasebecinizin WhatsApp numarasını yazıp direkt gönderin:
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                <input
                  type="tel"
                  value={partnerTargetPhone}
                  onChange={(e) => setPartnerTargetPhone(formatPhoneInput(e.target.value))}
                  placeholder="05XX XXX XX XX (ortak / muhasebeci tel)"
                  autoFocus={!isMobileView}
                  style={{
                    flex: '1 1 200px',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #10b981',
                    background: 'rgba(2, 6, 23, 0.9)',
                    color: '#ffffff',
                    fontSize: '16px',
                    fontWeight: 800
                  }}
                />
                <button
                  type="submit"
                  style={{
                    flex: isMobileView ? '1 1 100%' : 'initial',
                    background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '10px 16px',
                    fontSize: '13px',
                    fontWeight: 900,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 14px rgba(34, 197, 94, 0.4)'
                  }}
                >
                  Numaraya WhatsApp'tan gönder
                </button>
              </div>
              <div style={{ fontSize: '11px', color: '#a7f3d0' }}>
                Bilgisayarda (WhatsApp Masaüstü) ve telefonda numaraya doğrudan tüm hesap dökümüyle sohbet açar.
              </div>
            </form>

            {/* 2. YOL: Numara Yazmadan Rehberden Seç veya Kopyala */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobileView ? '1fr' : '1fr 1fr', gap: '8px' }}>
              <button
                type="button"
                onClick={() => {
                  const encoded = encodeURIComponent(partnerShareModal.text);
                  if (isMobileView && navigator.share) {
                    navigator.share({ title: partnerShareModal.title, text: partnerShareModal.text }).catch(() => {
                      window.location.href = `whatsapp://send?text=${encoded}`;
                    });
                  } else if (isMobileView) {
                    window.location.href = `whatsapp://send?text=${encoded}`;
                  } else {
                    openExternal(`https://web.whatsapp.com/send?text=${encoded}`);
                  }
                }}
                style={{
                  background: 'rgba(2, 132, 199, 0.25)',
                  border: '1.5px solid #38bdf8',
                  color: '#e0f2fe',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  fontSize: '12px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                {isMobileView ? 'Rehberden kişi seçerek gönder' : 'WhatsApp Web’den kişi seç'}
              </button>

              <button
                type="button"
                onClick={() => {
                  try {
                    navigator.clipboard.writeText(partnerShareModal.text);
                    toast.success('Tüm hesap kopyalandı. WhatsApp sohbetine yapıştırabilirsiniz (Ctrl+V).');
                  } catch {
                    toast.error('Kopyalanamadı, aşağıdaki kutudan seçip kopyalayabilirsiniz.');
                  }
                }}
                style={{
                  background: 'rgba(245, 158, 11, 0.2)',
                  border: '1.5px solid #f59e0b',
                  color: '#fde68a',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  fontSize: '12px',
                  fontWeight: 900,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                Tüm hesabı kopyala (yapıştır)
              </button>
            </div>

            {/* 3. Tam Hesap Dökümü Önizlemesi */}
            <div>
              <div style={{ fontSize: '11px', fontWeight: 800, color: '#94a3b8', marginBottom: '4px', display: 'flex', justifyContent: 'space-between' }}>
                <span>Gönderilecek tam hesap dökümü:</span>
                <span style={{ color: '#4ade80' }}>Otomatik kopyalandı</span>
              </div>
              <textarea
                readOnly
                value={partnerShareModal.text}
                rows={10}
                onClick={(e) => e.target.select()}
                style={{
                  width: '100%',
                  background: 'rgba(2, 6, 23, 0.85)',
                  border: '1px solid rgba(148, 163, 184, 0.3)',
                  borderRadius: '8px',
                  padding: '10px',
                  color: '#e2e8f0',
                  fontSize: '12px',
                  fontFamily: 'inherit',
                  lineHeight: 1.45,
                  resize: 'vertical'
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── 6698 SAYILI KVKK AYDINLATMA METNİ PENCERESİ ── */}
      {showKvkkModal && (
        <div
          onClick={() => setShowKvkkModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10060,
            background: 'rgba(2, 6, 23, 0.82)',
            backdropFilter: 'blur(5px)',
            WebkitBackdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '12px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '640px',
              maxHeight: '88dvh',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              background: 'linear-gradient(165deg, #0f172a 0%, #172554 100%)',
              border: '1.5px solid rgba(56, 189, 248, 0.45)',
              borderRadius: '12px',
              padding: isMobileView ? '16px' : '22px',
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.7)',
              color: '#f8fafc',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', borderBottom: '1px solid rgba(148, 163, 184, 0.2)', paddingBottom: '10px' }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#38bdf8' }}>
                  6698 sayılı Kişisel Verilerin Korunması Kanunu
                </div>
                <h3 style={{ margin: '2px 0 0', fontSize: isMobileView ? '1rem' : '1.12rem', fontWeight: 900, color: '#ffffff' }}>
                  Kişisel verilerin işlenmesine ilişkin aydınlatma metni
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowKvkkModal(false)}
                aria-label="Kapat"
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: 'none',
                  color: '#cbd5e1',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  flexShrink: 0
                }}
              >
                <FiX size={15} /> Kapat
              </button>
            </div>

            <div style={{ fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.55, display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div>
                <strong style={{ color: '#f8fafc' }}>1. Veri sorumlusu:</strong> 6698 sayılı Kişisel Verilerin Korunması Kanunu (“KVKK”) uyarınca kişisel verileriniz, veri sorumlusu sıfatıyla <strong>ERC Samsun Otomotiv San. ve Tic. A.Ş.</strong> (Atatürk Bulvarı No:122/3, Çarşamba / Samsun • Tel: {SALES_REP.phoneDisplay} • E-posta: {SALES_REP.email}) tarafından aşağıda açıklanan kapsamda işlenmektedir.
              </div>

              <div>
                <strong style={{ color: '#f8fafc' }}>2. İşlenen kişisel veriler ve işleme amaçları:</strong>
                <ul style={{ margin: '4px 0 0', paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <li><strong>İletişim ve talep bilgileri</strong> (tarafınızca paylaşılması halinde cep telefonu numarası, ad-soyad, firma unvanı): talep ettiğiniz ticari araç fiyat teklifinin, özel iskonto çalışmasının, kredi/kâr payı ödeme planının ve proforma faturanın hazırlanarak tarafınıza iletilmesi.</li>
                  <li><strong>Takas araç bilgileri</strong> (tarafınızca yüklenmesi halinde araç fotoğrafları, km ve ruhsat bilgileri): takas ön değerleme hesabının yapılması.</li>
                  <li><strong>İşlem güvenliği ve portal kullanım kayıtları</strong> (IP adresi, cihaz/tarayıcı bilgisi, incelenen araç ve finansman seçenekleri): bilgi güvenliğinin sağlanması, sistemin kötüye kullanımının önlenmesi ve talebinize uygun araç/finansman seçeneğinin hazırlanması.</li>
                </ul>
              </div>

              <div>
                <strong style={{ color: '#f8fafc' }}>3. Hukuki sebep ve toplama yöntemi:</strong> Kişisel verileriniz bu dijital fiyat ve finansman portalı üzerinden elektronik ortamda; KVKK Madde 5/2-(c) kapsamında <em>“bir sözleşmenin kurulması veya ifasıyla doğrudan doğruya ilgili olması”</em> (teklif ve satış öncesi hazırlık talebiniz), Madde 5/2-(ç) hukuki yükümlülük ve Madde 5/2-(f) temel hak ve özgürlüklerinize zarar vermemek kaydıyla veri sorumlusunun meşru menfaati hukuki sebeplerine dayanılarak işlenmektedir.
              </div>

              <div>
                <strong style={{ color: '#f8fafc' }}>4. Kişisel verilerin aktarılması:</strong> Kişisel verileriniz üçüncü kişilere pazarlama amacıyla satılmaz veya devredilmez. Yalnızca finansman/kredi talebiniz olması halinde anlaşmalı banka ve katılım bankası iş ortaklarıyla, üstyapı talebiniz halinde yetkili üstyapı çözüm ortaklarıyla ve güvenli bulut barındırma/yazılım altyapısı sağlayıcılarıyla KVKK Madde 8 ve Madde 9 hükümlerine uygun teknik ve idari tedbirler alınarak sınırlı biçimde paylaşılabilir.
              </div>

              <div>
                <strong style={{ color: '#f8fafc' }}>5. KVKK Madde 11 kapsamındaki haklarınız:</strong> Kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, eksik/yanlış işlenmişse düzeltilmesini isteme, KVKK Madde 7 çerçevesinde silinmesini veya yok edilmesini talep etme ve bilgilendirme iletişimini dilediğiniz an ücretsiz durdurma haklarına sahipsiniz. Taleplerinizi <strong>{SALES_REP.email}</strong> e-posta adresine veya yazılı olarak şirket adresimize iletebilirsiniz.
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '8px', paddingTop: '6px', borderTop: '1px solid rgba(148, 163, 184, 0.2)' }}>
              {(customerIdParam || phoneParam) && !kvkkApprovedOnline && (
                <button
                  type="button"
                  onClick={() => {
                    handlePortalKvkkApprove();
                    setShowKvkkModal(false);
                  }}
                  style={{
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '9px 16px',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    cursor: 'pointer'
                  }}
                >
                  ✓ Aydınlatma metnini okudum, onaylıyorum
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowKvkkModal(false)}
                style={{
                  background: 'linear-gradient(135deg, #0284c7 0%, #004B93 100%)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '9px 18px',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                Anladım, kapat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
