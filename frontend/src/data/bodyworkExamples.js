// Şasi Üzerine Yapılabilecek Örnek Üstyapı (Kasa) Uygulamaları Veri Seti
// Not: Araçlar ŞASİ olarak satılmaktadır; görseller müşterilere fikir vermesi amacıyla örnek uygulama olarak sunulmaktadır.

export const BODYWORK_SERIES_TABS = [
  { id: 'all', label: 'Tüm şasi örnekleri (24)', shortLabel: 'Tümü (24)' },
  { id: 'daily35', label: 'Daily 35S / 35C şasi (9 örnek)', shortLabel: 'Daily 35 şasi (9)' },
  { id: 'daily72', label: 'Daily 70C / 72C şasi (7 örnek)', shortLabel: 'Daily 70C şasi (7)' },
  { id: 'eurocargo', label: 'Eurocargo şasi (8 örnek)', shortLabel: 'Eurocargo şasi (8)' },
];

export const BODYWORK_TYPE_FILTERS = [
  { id: 'all', label: 'Tüm kasa tipleri' },
  { id: 'kapali_kutu', label: 'Kapalı kutu & mobilya' },
  { id: 'tenteli', label: 'Tenteli & kayar perde' },
  { id: 'frigo', label: 'Frigorifik (soğutuculu)' },
  { id: 'acik_kasa', label: 'Açık sac & alüminyum kasa' },
];

export const BODYWORK_EXAMPLES = [
  // ── DAILY 35 (35S / 35C 3.5 TON ŞASİ ÖRNEKLERİ) ─────────────────────────
  {
    id: 'd35-1',
    series: 'daily35',
    seriesLabel: 'IVECO Daily 35S / 35C şasi (3.5 ton - B ehliyet)',
    bodyType: 'tenteli',
    bodyTypeLabel: 'Örnek uygulama: İlaveli tenteli sac kasa',
    title: 'Daily 35S16 tek teker şasi — Tenteli sac kasa örneği',
    subtitle: 'Şehir içi dağıtım, gıda, tekstil ve paket taşımacılığı için hafif şasi üzeri tenteli uygulama örneği.',
    image: '/ustyapi/daily35-1.jpg',
    sampleDims: 'Örnek kasa boyu: 3.80 m - 4.30 m | B sınıfı ehliyet & takograf muafiyetli şasi',
  },
  {
    id: 'd35-2',
    series: 'daily35',
    seriesLabel: 'IVECO Daily 35S / 35C şasi (3.5 ton - B ehliyet)',
    bodyType: 'tenteli',
    bodyTypeLabel: 'Örnek uygulama: Yüksek tenteli kasa',
    title: 'Daily 35S16 şasi — Yüksek hacimli tenteli kasa örneği',
    subtitle: 'Kompakt şasi üzerinde yüksek tavanlı branda/tenteli üstyapı uygulaması.',
    image: '/ustyapi/daily35-2.jpg',
    sampleDims: 'Örnek kasa boyu: 3.80 m - 4.20 m | Şehir içi kıvrak şasi',
  },
  {
    id: 'd35-3',
    series: 'daily35',
    seriesLabel: 'IVECO Daily 35C şasi (çift teker - B ehliyet)',
    bodyType: 'kapali_kutu',
    bodyTypeLabel: 'Örnek uygulama: Kapalı kutu (kargo / paket) kasa',
    title: 'Daily 35C16 çift teker şasi — Kapalı kutu kasa örneği',
    subtitle: 'E-ticaret, kargo, kuru gıda ve beyaz eşya dağıtımı için çift tekerlekli C-şasi üzeri kapalı kutu örneği.',
    image: '/ustyapi/daily35-3.jpg',
    sampleDims: 'Örnek kasa boyu: 4.30 m - 4.90 m | Çift teker C-Şasi',
  },
  {
    id: 'd35-4',
    series: 'daily35',
    seriesLabel: 'IVECO Daily 35C şasi (çift teker - B ehliyet)',
    bodyType: 'tenteli',
    bodyTypeLabel: 'Örnek uygulama: Şapkalı tenteli sac kasa',
    title: 'Daily 35C16 çift teker şasi — Şapkalı tenteli kasa örneği',
    subtitle: 'Kabin üstü şapka bölmeli, yan kapakları açılabilir çok amaçlı ticari üstyapı örneği.',
    image: '/ustyapi/daily35-4.jpg',
    sampleDims: 'Örnek kasa boyu: 4.50 m - 4.90 m | B ehliyet kamyonet şasi',
  },
  {
    id: 'd35-5',
    series: 'daily35',
    seriesLabel: 'IVECO Daily 35C şasi (çift teker - B ehliyet)',
    bodyType: 'kapali_kutu',
    bodyTypeLabel: 'Örnek uygulama: Şapkalı mobilya & inşaat kutu kasa',
    title: 'Daily 35C16 şasi — Şapkalı mobilya & lojistik kasa örneği',
    subtitle: 'Mobilya, yapı malzemesi ve çeyiz taşımacılığında sık tercih edilen şapkalı kapalı kasa örneği.',
    image: '/ustyapi/daily35-5.jpg',
    sampleDims: 'Örnek kasa boyu: 4.70 m - 5.10 m | Yüksek hacimli şapkalı kasa',
  },
  {
    id: 'd35-6',
    series: 'daily35',
    seriesLabel: 'IVECO Daily 35C şasi (çift teker - B ehliyet)',
    bodyType: 'frigo',
    bodyTypeLabel: 'Örnek uygulama: Frigorifik (soğutuculu) kasa',
    title: 'Daily 35C16 şasi — Soğutuculu frigorifik kasa örneği',
    subtitle: 'Süt ürünleri, et, balık, dondurulmuş gıda ve soğuk zincir dağıtımı için izoleli frigo üstyapı örneği.',
    image: '/ustyapi/daily35-6.jpg',
    sampleDims: 'Örnek kasa boyu: 4.20 m - 4.70 m | Yan kapılı soğuk zincir uygulaması',
  },
  {
    id: 'd35-7',
    series: 'daily35',
    seriesLabel: 'IVECO Daily 35C şasi (çift teker - B ehliyet)',
    bodyType: 'tenteli',
    bodyTypeLabel: 'Örnek uygulama: Şapkalı tenteli + minicargo römork',
    title: 'Daily 35C16 şasi — Yüksek hacimli tenteli & römork örneği',
    subtitle: 'Yalıtım (EPS), sünger ve mobilya gibi hacimli yükler için şapkalı kasa ve arka römork kombinasyonu örneği.',
    image: '/ustyapi/daily35-7.jpg',
    sampleDims: 'Örnek uygulama: Maksimum kübaj / hafif hacimli yük taşımacılığı',
  },
  {
    id: 'd35-8',
    series: 'daily35',
    seriesLabel: 'IVECO Daily 35C şasi (çift teker - B ehliyet)',
    bodyType: 'tenteli',
    bodyTypeLabel: 'Örnek uygulama: Römorklu kafes / hacim kombinasyonu',
    title: 'Daily 35C16 şasi — Römorklu uzun hacim uygulama örneği',
    subtitle: '3.5 tonluk Daily C-şasi arkasına hafif römork bağlanarak elde edilen yüksek hacimli taşıma örneği.',
    image: '/ustyapi/daily35-8.jpg',
    sampleDims: 'Örnek uygulama: Yalıtım / mobilya / ambalaj lojistiği',
  },
  {
    id: 'd35-9',
    series: 'daily35',
    seriesLabel: 'IVECO Daily 35C şasi (çift teker - B ehliyet)',
    bodyType: 'acik_kasa',
    bodyTypeLabel: 'Örnek uygulama: Alüminyum kapaklı açık kasa',
    title: 'Daily 35C16 şasi — Alüminyum açık kasa örneği',
    subtitle: 'Hırdavat, cıvata, inşaat malzemesi, tüp/su ve açık yük taşımacılığı için hafif alüminyum kapaklı kasa örneği.',
    image: '/ustyapi/daily35-9.jpg',
    sampleDims: 'Örnek kasa boyu: 4.30 m - 4.90 m | Forklift yüklemeye uygun açık kasa',
  },

  // ── DAILY 70C / 72C (7.2 TON ŞASİ KAMYON ÖRNEKLERİ) ───────────────────────────
  {
    id: 'd72-1',
    series: 'daily72',
    seriesLabel: 'IVECO Daily 70C16 / 72C16 şasi (7.970 kg kantar geçeri)',
    bodyType: 'kapali_kutu',
    bodyTypeLabel: 'Örnek uygulama: Şapkalı uzun kapalı kutu kasa',
    title: 'Daily 70C16 şasi — Şapkalı kapalı kutu (mobilya / lojistik) örneği',
    subtitle: '7.2 tonluk uzun şasi üzerinde yüksek hacimli şapkalı kapalı kutu üstyapı uygulaması.',
    image: '/ustyapi/daily72-1.jpg',
    sampleDims: 'Örnek Kasa Boyu: 5.50 m - 5.90 m | 160 BG C-Profil Şasi',
  },
  {
    id: 'd72-2',
    series: 'daily72',
    seriesLabel: 'IVECO Daily 70C16 Hi-Matic şasi (7.970 kg kantar)',
    bodyType: 'frigo',
    bodyTypeLabel: 'Örnek uygulama: Frigorifik (soğutuculu) kasa',
    title: 'Daily 70C16 Hi-Matic şasi — Frigorifik soğuk zincir örneği',
    subtitle: 'Bölgesel gıda, et/süt ve soğuk zincir lojistiğinde izoleli frigorifik üstyapı örneği.',
    image: '/ustyapi/daily72-2.jpg',
    sampleDims: 'Örnek kasa boyu: 5.20 m - 5.80 m | 10-12 palet frigo kapasitesi',
  },
  {
    id: 'd72-3',
    series: 'daily72',
    seriesLabel: 'IVECO Daily 70C16 Hi-Matic şasi (7.970 kg kantar)',
    bodyType: 'acik_kasa',
    bodyTypeLabel: 'Örnek uygulama: Şapkalı açık sac kasa',
    title: 'Daily 70C16 Hi-Matic şasi — Şapkalı açık sac kasa örneği',
    subtitle: 'Kereste, demir/profil, yapı malzemesi ve paletli yükler için ağır hizmet tipi açık sac kasa örneği.',
    image: '/ustyapi/daily72-3.jpg',
    sampleDims: 'Örnek kasa boyu: 5.40 m - 5.90 m | Ağır hizmet C-Profil şasi',
  },
  {
    id: 'd72-4',
    series: 'daily72',
    seriesLabel: 'IVECO Daily 70C16 Hi-Matic şasi (7.970 kg kantar)',
    bodyType: 'tenteli',
    bodyTypeLabel: 'Örnek uygulama: Şapkalı tenteli zahire & gıda kasası',
    title: 'Daily 70C16 Hi-Matic şasi — Tenteli zahire / fındık kasası örneği',
    subtitle: 'Karadeniz bölgesinde fındık, zahire, tarım ürünleri ve çuvallı yük taşımacılığına uygun şapkalı tenteli kasa örneği.',
    image: '/ustyapi/daily72-4.jpg',
    sampleDims: 'Örnek kasa boyu: 5.40 m - 5.90 m | Bölgesel tarım & nakliye',
  },
  {
    id: 'd72-5',
    series: 'daily72',
    seriesLabel: 'IVECO Daily 70C16 şasi (7.970 kg kantar)',
    bodyType: 'kapali_kutu',
    bodyTypeLabel: 'Örnek uygulama: 5.90 m uzun kapalı kutu kasa',
    title: 'Daily 70C16 4750 şasi — Uzun kapalı kutu örneği',
    subtitle: '4750 mm dingil mesafeli şasi üzerine tepe rüzgarlıklı 5.60 - 5.90 metre uzunluğunda kapalı kutu kasa örneği.',
    image: '/ustyapi/daily72-5.jpg',
    sampleDims: 'Örnek Kasa Boyu: 5.60 m - 5.90 m | ~32 m³ Hacim',
  },
  {
    id: 'd72-6',
    series: 'daily72',
    seriesLabel: 'IVECO Daily 70C16 Hi-Matic şasi (7.970 kg kantar)',
    bodyType: 'acik_kasa',
    bodyTypeLabel: 'Örnek uygulama: İlaveli sebze / meyve / hal kasası',
    title: 'Daily 70C16 Hi-Matic şasi — İlaveli hal & sebze kasası örneği',
    subtitle: 'Hal taşımacılığı, sebze-meyve kasaları ve tarım lojistiği için havalandırmalı yan ilaveli açık kasa örneği.',
    image: '/ustyapi/daily72-6.jpg',
    sampleDims: 'Örnek kasa boyu: 5.40 m - 5.90 m | Hal & gıda lojistiği',
  },
  {
    id: 'd72-7',
    series: 'daily72',
    seriesLabel: 'IVECO Daily 70C16 şasi (7.970 kg kantar)',
    bodyType: 'acik_kasa',
    bodyTypeLabel: 'Örnek uygulama: Uzun şasi açık sac/alüminyum kasa',
    title: 'Daily 70C16 4750 şasi — 3 kapaklı uzun açık kasa örneği',
    subtitle: 'Yanlardan tam açılır 3 parçalı kapak sistemiyle vinç ve forklift yüklemesine uygun uzun açık kasa örneği.',
    image: '/ustyapi/daily72-7.jpg',
    sampleDims: 'Örnek kasa boyu: 5.60 m - 5.90 m | Paletli yapı & sanayi yükü',
  },

  // ── EUROCARGO (100E / 120E / 150E / 160E KAMYON ŞASİ ÖRNEKLERİ) ─────────
  {
    id: 'ec-1',
    series: 'eurocargo',
    seriesLabel: 'IVECO Eurocargo 150-210 şasi (15 ton sınıfı)',
    bodyType: 'acik_kasa',
    bodyTypeLabel: 'Örnek uygulama: Ağır hizmet açık sac kasa',
    title: 'Eurocargo 150-210 şasi — 3 kapaklı açık sac kasa örneği',
    subtitle: '15 ton sınıfı Eurocargo şasisi üzerinde inşaat, demir, paletli tuğla ve sanayi yükleri için açık sac kasa örneği.',
    image: '/ustyapi/eurocargo-1.jpg',
    sampleDims: 'Örnek kasa boyu: 6.20 m - 7.20 m | Tector 210 BG motor',
  },
  {
    id: 'ec-2',
    series: 'eurocargo',
    seriesLabel: 'IVECO Eurocargo 160-250 / 160-320 şasi (6x2 / ilaveli)',
    bodyType: 'acik_kasa',
    bodyTypeLabel: 'Örnek uygulama: Uzun şasi açık kasa (10 teker)',
    title: 'Eurocargo uzun şasi — Yüksek tonajlı açık sac kasa örneği',
    subtitle: 'Uzun şasi ve ilave dingil kombinasyonuyla yüksek tonajlı açık yük taşımacılığı üstyapı örneği.',
    image: '/ustyapi/eurocargo-2.jpg',
    sampleDims: 'Örnek kasa boyu: 7.50 m - 8.50 m | Ağır tonaj nakliye',
  },
  {
    id: 'ec-3',
    series: 'eurocargo',
    seriesLabel: 'IVECO Eurocargo 100-190 / 120E şasi',
    bodyType: 'frigo',
    bodyTypeLabel: 'Örnek uygulama: Carrier frigorifik kasa',
    title: 'Eurocargo 100-190 şasi — Soğutuculu frigorifik kasa örneği',
    subtitle: 'Şehirlerarası ve bölgesel et, süt, donuk gıda dağıtımı için Carrier soğutuculu izoleli kasa örneği.',
    image: '/ustyapi/eurocargo-3.jpg',
    sampleDims: 'Örnek kasa boyu: 5.80 m - 6.80 m | 14-16 palet soğuk zincir',
  },
  {
    id: 'ec-4',
    series: 'eurocargo',
    seriesLabel: 'IVECO Eurocargo 160-320 şasi (10 teker uzun şasi)',
    bodyType: 'tenteli',
    bodyTypeLabel: 'Örnek uygulama: Kayar perdeli & kapaklı tenteli kasa',
    title: 'Eurocargo 160-320 şasi — Uzun kayar perdeli tenteli kasa örneği',
    subtitle: 'Şehirlerarası komple ve parsiyel lojistik için yan kapaklı ve kayar perdeli yüksek hacimli üstyapı örneği.',
    image: '/ustyapi/eurocargo-4.jpg',
    sampleDims: 'Örnek kasa boyu: 7.80 m - 8.60 m | 20-22 Euro palet kapasitesi',
  },
  {
    id: 'ec-5',
    series: 'eurocargo',
    seriesLabel: 'IVECO Eurocargo 160-320 şasi (10 teker)',
    bodyType: 'kapali_kutu',
    bodyTypeLabel: 'Örnek uygulama: Yan kapılı uzun kapalı kutu kasa',
    title: 'Eurocargo 160-320 şasi — Tepe rüzgarlıklı kapalı kutu örneği',
    subtitle: 'Ulusal zincir market, mobilya, beyaz eşya ve tekstil lojistiği için yüksek hacimli kapalı kutu kasa örneği.',
    image: '/ustyapi/eurocargo-5.jpg',
    sampleDims: 'Örnek kasa boyu: 7.80 m - 8.50 m | 320 BG uzun yol şasisi',
  },
  {
    id: 'ec-6',
    series: 'eurocargo',
    seriesLabel: 'IVECO Eurocargo 150-210 şasi',
    bodyType: 'tenteli',
    bodyTypeLabel: 'Örnek uygulama: Römorklu kayar perde (kamyon + römork)',
    title: 'Eurocargo 150-210 şasi — Römorklu yüksek hacim tenteli örneği',
    subtitle: 'Hacimli sanayi, plastik, kablo ve mobilya taşımacılığında TIR hacmi sunan kamyon + römork üstyapı örneği.',
    image: '/ustyapi/eurocargo-6.jpg',
    sampleDims: 'Örnek uygulama: Kamyon + tandem römork (100+ m³ kübaj)',
  },
  {
    id: 'ec-7',
    series: 'eurocargo',
    seriesLabel: 'IVECO Eurocargo 150-250 şasi',
    bodyType: 'frigo',
    bodyTypeLabel: 'Örnek uygulama: Uzun şasi frigorifik soğuk zincir kasa',
    title: 'Eurocargo 150-250 şasi — 16-18 palet frigorifik kasa örneği',
    subtitle: 'Yüksek tonajlı dondurulmuş gıda, yaş meyve-sebze ve hal lojistiği için uzun şasi frigorifik üstyapı örneği.',
    image: '/ustyapi/eurocargo-7.jpg',
    sampleDims: 'Örnek kasa boyu: 6.80 m - 7.60 m | 250 BG Tector 7 motor',
  },
  {
    id: 'ec-8',
    series: 'eurocargo',
    seriesLabel: 'IVECO Eurocargo 150 / 120 şasi',
    bodyType: 'tenteli',
    bodyTypeLabel: 'Örnek uygulama: Kayar perdeli mobilya & yapı kasası',
    title: 'Eurocargo şasi — Kayar perdeli mobilya & kapı/mutfak kasası örneği',
    subtitle: 'Banyo, kapı, mutfak ve mobilya üreticilerinin şehirlerarası sevkiyatlarında kullandığı kayar perdeli kasa örneği.',
    image: '/ustyapi/eurocargo-8.jpg',
    sampleDims: 'Örnek kasa boyu: 6.50 m - 7.40 m | Yan kapaklı & kayar perdeli',
  },
];

export function resolveBodyworkSeriesFromModel(modelKeyOrText = '') {
  const s = String(modelKeyOrText || '').toLowerCase();
  if (s.includes('72c') || s.includes('70c') || s.includes('truck_72c')) return 'daily72';
  if (
    s.includes('eurocargo') ||
    s.includes('100e') ||
    s.includes('120e') ||
    s.includes('150e') ||
    s.includes('160e') ||
    s.includes('180e') ||
    s.includes('150-210') ||
    s.includes('150-250') ||
    s.includes('160-320') ||
    s.includes('100-190')
  ) {
    return 'eurocargo';
  }
  if (s.includes('35c') || s.includes('35s') || s.includes('daily 35') || s.includes('chassis_35')) {
    return 'daily35';
  }
  return 'all';
}
