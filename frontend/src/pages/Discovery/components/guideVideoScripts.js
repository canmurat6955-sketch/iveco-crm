import VOICE from './guideVideoVoice.json';

// Sahne süresi spikerin cümlesine göre ayarlanır: ses kesilmez, arada ölü boşluk kalmaz.
// 4 sahnenin toplamı WhatsApp Durum'un 30 saniye sınırının altında kalmalı.
const MIN_SCENE_SEC = 4.6;
const VOICE_LEAD_SEC = 0.12;
const SCENE_TAIL_SEC = 1.0;

const SCENE_NAMES = ["Kanca", "Rakam", "Kanıt", "Kapanış"];
const ACCENTS = ["#f59e0b", "#38bdf8", "#4ade80", "#22c55e"];
const ACCENT_BGS = ["rgba(245, 158, 11, 0.25)", "rgba(56, 189, 248, 0.25)", "rgba(74, 222, 128, 0.25)", "rgba(34, 197, 94, 0.25)"];

const SCENE_TITLES = {
  "kilavuz": [
    "3 dokunuşta taksitiniz hazır",
    "Teker, şasi boyu, vites",
    "1.000.000 TL, 12 ay %0: ayda 83.333 TL",
    "Kendi aracınızı seçin"
  ],
  "coktan_secmeli": [
    "3.5 ton mu, 7 ton mu?",
    "Tek teker 1.925.000 TL’den, çift teker 2.055.000 TL’den",
    "Net fiyat 2.190.000 TL, KDV 365.000 TL",
    "Size uyan aracı seçin"
  ],
  "takas": [
    "Eski aracınız peşinatınız olsun",
    "2.500.000 TL araç − 1.500.000 TL takas",
    "Kalan 1.000.000 TL: 12 ay × 83.333 TL",
    "Aracınızın değerini öğrenin"
  ],
  "odemesiz": [
    "Bugün alın, 7. ayda ödemeye başlayın",
    "1.500.000 TL: ilk 6 ay 0 TL, sonra 93.903 TL",
    "5 banka yan yana",
    "Size uygun ödeme planı"
  ],
  "kdv": [
    "Daily 7 ton: 398.333 TL KDV avantajı",
    "500.000 TL KDV borcu 101.667 TL’ye iner",
    "İlk yıl 398.333 TL amortisman gideri",
    "Şirketinize özel hesap"
  ],
  "ihracat_euro": [
    "Kazanç Euro, taksit Euro",
    "€123.000 araç, €23.000 peşinat, €8.333 taksit",
    "İlk 6 ay €0, sonra 36 ay €3.046",
    "Euro ödeme planınız"
  ],
  "santiye_tway": [
    "12 teker T-Way şantiyede",
    "Mikser ve damperde 325.000 TL indirim",
    "Damperde 975.000 TL KDV",
    "Şantiye teklifiniz"
  ],
  "kantar": [
    "Doğru tonajı seçin",
    "Eurocargo 3.330.000 TL’den",
    "Kamyonetten çekiciye bütün fiyatlar",
    "Yükünüze uygun araç"
  ],
  "promo_canli_sistem": [
    "Bayi bayi gezmeyin",
    "Peşinatı kaydırın, taksit çıksın",
    "2.390.000 TL araçta 398.333 TL KDV",
    "30 saniyede kendi hesabınız"
  ],
  "promo_sifir_faiz_radar": [
    "Bankaları telefonda yarıştırın",
    "1.000.000 TL, 12 ay %0: ayda 83.333 TL",
    "Euro: €100.000, 12 ay, ayda €8.333",
    "Ödeme planınızı alın"
  ],
  "promo_takas_motoru": [
    "Eski aracın değeri fiyattan düşsün",
    "800.000 TL fark: 8 ay × 100.000 TL",
    "4 fotoğraf, 15 dakikada takas fiyatı",
    "Aracınızın değeri"
  ],
  "promo_vergi_kalkani": [
    "T-Way 12 teker: 975.000 TL KDV avantajı",
    "Hangi araçta ne kadar KDV?",
    "1.000.000 TL KDV borcu 25.000 TL’ye iner",
    "Kendi rakamlarınızla hesap"
  ]
};

export const buildSteps = (id) => SCENE_TITLES[id].map((title, i) => {
  const voice = VOICE[`${id}_${i + 1}`];
  return {
    badge: `Sahne ${i + 1} / 4 • ${SCENE_NAMES[i]}`,
    title,
    voiceover: voice.text,
    wordTimes: voice.times.map((t) => t + VOICE_LEAD_SEC),
    audioUrl: `/audio/wa-scenarios/${id}_${i + 1}.mp3`,
    accent: ACCENTS[i],
    accentBg: ACCENT_BGS[i]
  };
});

export const buildTimeline = (id) => {
  const durs = [1, 2, 3, 4].map((n) => Math.max(MIN_SCENE_SEC, VOICE[`${id}_${n}`].dur + VOICE_LEAD_SEC + SCENE_TAIL_SEC));
  const starts = durs.map((_, i) => durs.slice(0, i).reduce((a, b) => a + b, 0));
  return { durs, starts, total: starts[3] + durs[3] };
};

/** Videonun t anındaki sahnesi: kaçıncı sahne, sahne içinde kaçıncı saniye, sahne süresi */
export const locateScene = (timeline, t) => {
  const clamped = Math.max(0, Math.min(timeline.total - 0.001, t));
  let idx = 3;
  while (idx > 0 && clamped < timeline.starts[idx]) idx -= 1;
  return { idx, sec: clamped - timeline.starts[idx], dur: timeline.durs[idx] };
};

// ── SAHNE TABLOLARI ──────────────────────────────────────────────────────────
// Her video 4 sahne: kanca → rakam → kanıt → kapanış.
// Fiyatlar ivecoPricingCatalog.js, taksitler bankCampaigns.js ile aynı olmalı. Kredili örneklerde
// kampanya fiyatı, peşin örneklerde nakit fiyat kullanılır; KDV = KDV dahil fiyat / 6.
// Sahne tipleri: hook | slider | stat | list | calc | close
const KDV_NOTE = 'KDV mükellefi işletmeler için örnek hesap';
export const CINE_SCENES = {
  promo_canli_sistem: [
    { type: 'hook', photo: 'hero_daily35_front', focusX: 0.1, chip: '2026 IVECO • Canlı fiyat', line1: 'Bayi bayi', line2: 'gezmeyin', sub: 'Sıfır IVECO’nun fiyatı cebinizde' },
    { type: 'slider', photo: 'hero_daily72_box', focusX: 0.35, h1: 'Peşinatı kaydır,', h2: 'taksit anında çıksın', label: 'Peşinat', from: 500000, to: 1000000, round: 10000, suffix: ' TL',
      rows: [{ label: 'İlk 6 ay', value: '0 TL' }, { label: 'Sonra 24 ay', value: '93.903 TL/ay' }] },
    { type: 'calc', h1: 'Daily 7 ton', h2: 'KDV avantajı', rows: [{ label: 'Fiyat (KDV dahil)', value: 2390000 }, { label: 'İndirilecek KDV', value: -398333 }], result: { label: 'KDV hariç maliyet', value: 1991667 }, note: KDV_NOTE },
    { type: 'close', byLink: true, keyword: 'Fiyat', sub: 'kendi hesabınızı 30 saniyede yapın', photo: 'hero_daily35_box' }
  ],
  kilavuz: [
    { type: 'hook', photo: 'hero_daily35_box', focusX: 0.1, chip: 'Telefondan • Kayıt yok', line1: '3 dokunuş,', line2: 'taksit hazır', sub: 'Daily, Eurocargo, S-Way ve T-Way tek ekranda' },
    { type: 'list', h1: '3 seçim', h2: 'fiyat karşınızda',
      rows: [
        { icon: '1.', title: 'Teker tipi', value: 'Tek / Çift' },
        { icon: '2.', title: 'Şasi boyu', value: 'Kısa / Orta / Uzun' },
        { icon: '3.', title: 'Vites', value: 'Manuel / Hi-Matic' }
      ] },
    { type: 'stat', big: '%0', h: 'faizle 12 ay',
      rows: [{ label: 'Daily 7 ton kredisi', value: '1.000.000 TL' }, { label: 'Aylık taksit', value: '83.333 TL', color: '#4ade80' }],
      button: { text: 'Ortağıma gönder', ok: 'Hesap ortağınıza gitti' } },
    { type: 'close', byLink: true, keyword: 'Fiyat', sub: 'kendi aracınızın hesabını yapın', photo: 'hero_daily35_front' }
  ],
  coktan_secmeli: [
    { type: 'hook', photo: 'hero_daily72_tall', focusX: 0.15, chip: 'Daily 3.5 ton ve 7 ton', line1: '3.5 ton mu,', line2: '7 ton mu?', sub: 'Doğru IVECO’yu 3 adımda bulun' },
    { type: 'list', h1: 'Tek teker mi,', h2: 'çift teker mi?',
      rows: [
        { photo: 'daily35_sasi', title: '35S tek teker', value: '1.925.000 TL’den' },
        { photo: 'daily70', title: '35C çift teker', value: '2.055.000 TL’den' }
      ] },
    { type: 'calc', h1: '35C otomatik', h2: 'orta şasi', rows: [{ label: 'Fiyat (KDV dahil)', value: 2190000 }, { label: 'İndirilecek KDV', value: -365000 }], result: { label: 'KDV hariç maliyet', value: 1825000 }, note: KDV_NOTE },
    { type: 'close', byLink: true, keyword: 'Fiyat', sub: 'işinize uyan aracı hemen seçin', photo: 'hero_daily35_box' }
  ],
  takas: [
    { type: 'hook', photo: 'hero_daily72_box', focusX: 0.35, chip: 'Takas + %0 kredi', line1: 'Eski aracın', line2: 'peşinatın olsun', sub: 'Satmakla uğraşmadan sıfır IVECO’ya geçin' },
    { type: 'calc', h1: 'Daily 7 ton', h2: 'takasla', rows: [{ label: 'Kampanya fiyatı', value: 2500000 }, { label: 'Takas aracınız', value: -1500000 }], result: { label: 'Kalan fark', value: 1000000 } },
    { type: 'stat', big: '%0', h: 'faizle 12 ay',
      rows: [{ label: 'Kalan fark', value: '1.000.000 TL' }, { label: 'Aylık taksit', value: '83.333 TL', color: '#4ade80' }] },
    { type: 'close', keyword: 'Takas', sub: 'aracınızın değerini hemen söyleyelim', photo: 'hero_daily72_box' }
  ],
  odemesiz: [
    { type: 'hook', photo: 'hero_daily72_tall', focusX: 0.15, chip: '6 ay ödemesiz kredi', line1: 'Bugün al,', line2: '7. ayda öde', sub: 'Araç önce kazansın, taksit sonra başlasın' },
    { type: 'stat', big: '0 TL', h: 'ilk 6 ay taksit',
      rows: [{ label: 'Kredi', value: '1.500.000 TL' }, { label: 'Sonra 24 ay', value: '93.903 TL/ay', color: '#4ade80' }] },
    { type: 'list', h1: '1 milyon TL', h2: '12 ay %0',
      rows: [
        { icon: '', title: 'Kuveyt Türk', value: '83.333 TL/ay' },
        { icon: '', title: 'Albaraka Türk', value: '83.333 TL/ay' },
        { icon: '', title: 'Garanti BBVA', value: '83.333 TL/ay' },
        { icon: '', title: 'TEB', value: '83.333 TL/ay' },
        { icon: '', title: 'Akbank', value: '83.333 TL/ay' }
      ] },
    { type: 'close', keyword: 'Kredi', sub: 'size en uygun planı çıkaralım', photo: 'hero_daily35_box' }
  ],
  kdv: [
    { type: 'hook', photo: 'hero_daily72_tall', focusX: 0.15, chip: 'Daily 7 ton • 2.390.000 TL', line1: '398.333 TL', line2: 'KDV avantajı', sub: 'Vergiye giden para şirketinize araç olsun' },
    { type: 'calc', h1: 'KDV borcunuz', h2: 'böyle iner', rows: [{ label: 'Ödenecek KDV', value: 500000 }, { label: 'Daily 7 ton KDV’si', value: -398333 }], result: { label: 'Kalan ödeme', value: 101667 }, note: KDV_NOTE },
    { type: 'stat', big: '%20', h: 'ilk yıl amortisman',
      rows: [{ label: 'KDV hariç bedel', value: '1.991.667 TL' }, { label: 'Gider yazılan', value: '398.333 TL', color: '#4ade80' }],
      button: { text: 'Muhasebecime gönder', ok: 'Tablo muhasebecinize gitti' } },
    { type: 'close', keyword: 'KDV', sub: 'şirketinize özel hesabı gönderelim', photo: 'hero_daily35_box' }
  ],
  ihracat_euro: [
    { type: 'hook', photo: 'sway', photoMode: 'contain', chip: 'İhracatçıya özel', line1: 'Kazanç Euro,', line2: 'taksit Euro', sub: 'S-Way çekicide Euro kredisi' },
    { type: 'slider', photo: 'sway', photoMode: 'contain', h1: 'S-Way €123.000', h2: 'peşinatı siz seçin', label: 'Peşinat', from: 13000, to: 23000, round: 1000, prefix: '€',
      rows: [{ label: '12 ay %0 kâr payı', value: '€8.333/ay' }, { label: 'Kredi', value: '€100.000' }] },
    { type: 'stat', big: '€0', h: 'ilk 6 ay taksit',
      rows: [{ label: 'Kredi', value: '€100.000' }, { label: 'Sonra 36 ay', value: '€3.046/ay', color: '#4ade80' }] },
    { type: 'close', keyword: 'Euro', sub: 'ödeme planınızı hemen gönderelim', photo: 'hero_eurocargo' }
  ],
  santiye_tway: [
    { type: 'hook', photo: 'tway', photoMode: 'contain', chip: 'Beton • Hafriyat • Maden', line1: 'Şantiyenin yükü', line2: 'T-Way’de', sub: '12 teker, 8x4 ağır hizmet şasisi' },
    { type: 'list', h1: '325.000 TL', h2: 'nakit indirim',
      rows: [
        { photo: 'tway', title: 'T-Way mikser (nakit)', value: '5.750.000 TL' },
        { photo: 'tway', title: 'T-Way damper (nakit)', value: '5.850.000 TL' }
      ] },
    { type: 'calc', h1: 'T-Way damper', h2: 'KDV avantajı', rows: [{ label: 'Nakit fiyat (KDV dahil)', value: 5850000 }, { label: 'İndirilecek KDV', value: -975000 }], result: { label: 'KDV hariç maliyet', value: 4875000 }, note: KDV_NOTE },
    { type: 'close', keyword: 'Fiyat', sub: 'teklifinizi bugün hazırlayalım', photo: 'hero_eurocargo' }
  ],
  kantar: [
    { type: 'hook', photo: 'hero_daily72_tall', focusX: 0.15, chip: 'Doğru tonajı seçin', line1: '3.5 ton mu,', line2: '7 ton mu?', sub: 'Yanlış tonaj her seferde para kaybettirir' },
    { type: 'list', h1: 'Yük büyükse', h2: 'bir üst seri',
      rows: [
        { photo: 'eurocargo', title: 'Eurocargo 10–18 ton', value: '3.330.000 TL’den' },
        { photo: 'tway', title: 'T-Way 12 teker', value: '5.750.000 TL’den' }
      ] },
    { type: 'list', h1: 'Bütün fiyatlar', h2: 'tek ekranda',
      rows: [
        { photo: 'daily35_sasi', title: 'Daily 3.5 ton', value: '1.925.000 TL’den' },
        { photo: 'daily70', title: 'Daily 7 ton', value: '2.390.000 TL’den' },
        { photo: 'eurocargo', title: 'Eurocargo', value: '3.330.000 TL’den' },
        { photo: 'tway', title: 'T-Way 12 teker', value: '5.750.000 TL’den' },
        { photo: 'sway', title: 'S-Way çekici', value: '€123.000’dan' }
      ] },
    { type: 'close', keyword: 'Fiyat', sub: 'yükünüze uygun aracı birlikte seçelim', photo: 'hero_eurocargo' }
  ],
  promo_sifir_faiz_radar: [
    { type: 'hook', photo: 'hero_daily35_front', focusX: 0.1, chip: 'Bankalar tek ekranda', line1: 'Şube şube', line2: 'gezmeyin', sub: 'Bankaları telefonunuzda yarıştırın' },
    { type: 'stat', big: '%0', h: 'faizle 12 ay',
      rows: [{ label: 'Daily 7 ton kredisi', value: '1.000.000 TL' }, { label: 'Aylık taksit', value: '83.333 TL', color: '#4ade80' }] },
    { type: 'stat', big: '€8.333', h: 'aylık Euro taksit',
      rows: [{ label: 'Euro kredi', value: '€100.000' }, { label: '12 ay', value: '%0 kâr payı', color: '#4ade80' }] },
    { type: 'close', keyword: 'Kredi', sub: 'ödeme planınızı hemen çıkaralım', photo: 'hero_daily72_box' }
  ],
  promo_takas_motoru: [
    { type: 'hook', photo: 'hero_daily72_box', focusX: 0.35, chip: 'Takas hesabı', line1: 'Satmakla', line2: 'uğraşmayın', sub: 'Eski aracın değeri sıfırın fiyatından düşsün' },
    { type: 'calc', h1: 'Daily kamyonet', h2: 'ayda 100.000 TL', rows: [{ label: 'Kampanya fiyatı', value: 2115000 }, { label: 'Takas aracınız', value: -1315000 }], result: { label: 'Kalan fark', value: 800000 }, note: '800.000 TL • 8 ay %0 • ayda 100.000 TL' },
    { type: 'stat', big: '15 dk', h: 'içinde takas fiyatı',
      rows: [{ label: 'Gerekenler', value: '4 fotoğraf' }, { label: 'Dış, iç, km, ruhsat', value: 'WhatsApp’tan' }],
      button: { text: 'Fotoğrafları gönder', ok: 'Ekspertiz talebiniz alındı' } },
    { type: 'close', keyword: 'Takas', sub: 'aracınızın değerini hemen öğrenin', photo: 'hero_daily35_front' }
  ],
  promo_vergi_kalkani: [
    { type: 'hook', photo: 'tway', photoMode: 'contain', chip: 'T-Way hafriyat • 5.850.000 TL', line1: '975.000 TL', line2: 'KDV avantajı', sub: 'Yıl sonu vergisi yerine sıfır IVECO' },
    { type: 'list', h1: 'Hangi araçta', h2: 'ne kadar KDV?',
      rows: [
        { photo: 'daily35_sasi', title: 'Daily 35S • 1.925.000 TL', value: '320.833 TL KDV' },
        { photo: 'eurocargo', title: 'Eurocargo • 3.330.000 TL', value: '555.000 TL KDV' },
        { photo: 'tway', title: 'T-Way • 5.850.000 TL', value: '975.000 TL KDV' }
      ] },
    { type: 'calc', h1: 'KDV borcunuz', h2: 'böyle iner', rows: [{ label: 'Ödenecek KDV', value: 1000000 }, { label: 'T-Way hafriyat KDV’si', value: -975000 }], result: { label: 'Kalan ödeme', value: 25000 }, note: KDV_NOTE },
    { type: 'close', keyword: 'KDV', sub: 'kendi rakamlarınızla hesaplayalım', photo: 'hero_daily35_box' }
  ]
};
