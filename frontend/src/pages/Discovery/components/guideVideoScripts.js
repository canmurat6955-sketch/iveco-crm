import VOICE from './guideVideoVoice.json';

// Sahne süresi spikerin cümlesine göre ayarlanır: ses kesilmez, arada ölü boşluk kalmaz.
// 4 sahnenin toplamı WhatsApp Durum'un 30 saniye sınırının altında kalmalı.
const MIN_SCENE_SEC = 4.6;
const VOICE_LEAD_SEC = 0.12;
const SCENE_TAIL_SEC = 1.0;

const SCENE_NAMES = ["Kanca", "Rakam", "Kanıt", "Kapanış"];
const AD_SCENE_NAMES = ["Kanca", "Sistem ekranı", "Sistem ekranı", "Logo ve çağrı"];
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
  "reklam_yilsonu_kdv": [
    "Yıl sonuna son 2 gün kaldı!",
    "Çekiciden kamyona canlı seçin",
    "%20 peşin KDV ve tam amortisman",
    "Son 2 gün • 31 Aralık son fatura"
  ],
  "reklam_bayi": [
    "Bayi bayi gezmeyin",
    "Aracınızı seçin, bankaları kıyaslayın",
    "Taksit ve KDV avantajı",
    "ERC Samsun Otomotiv: bir link yeter"
  ],
  "reklam_banka": ["Bankaları tek tek aramayın", "Bütün bankalar tek ekranda", "Planınızı seçin, ödemenizi görün", "Finansman artık kolay"],
  "reklam_taksit": ["Taksitinizi kendiniz hesaplayın", "Peşinat ve vade sizin seçiminiz", "Aylık ödemeniz anında hazır", "Hesap sizin elinizde"],
  "reklam_kdv": ["Sadece fiyata bakmayın", "KDV ve net maliyet tek bakışta", "Vergi ve amortisman avantajı", "Bütün hesap tek linkte"],
  "reklam_telefon": ["Her şey telefonunuzda", "Modeller ve güncel fiyatlar", "Kampanyalar ve finansman", "ERC Samsun cebinizde"],
  "reklam_link": ["Ortağınızla birlikte seçin", "Hesabı WhatsApp'tan gönderin", "O da kendi telefonunda görsün", "Bir link, bütün hesap"],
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
    badge: `Sahne ${i + 1} / 4 • ${(id.startsWith('reklam_') ? AD_SCENE_NAMES : SCENE_NAMES)[i]}`,
    title,
    voiceover: voice.text,
    wordTimes: voice.times.map((t) => t + VOICE_LEAD_SEC),
    audioUrl: `/audio/wa-scenarios/${id}_${i + 1}.${voice.ext || 'mp3'}?v=${Math.round((voice.dur || 1) * 100)}_2`,
    accent: ACCENTS[i],
    accentBg: ACCENT_BGS[i]
  };
});

// Reklam videoları (reklam_*): toplam tam 15 sn. Sahne = ses + kısa pay, kalan süre sahnelere oranla dağıtılır.
export const AD_TOTAL_SEC = 15;
const AD_TAIL_SEC = 0.3;
const AD_MIN_LAST_SEC = 2.4; // son sahne (logo + çağrı) en az ~2 sn ekranda kalsın

export const buildTimeline = (id) => {
  if (id === 'reklam_yilsonu_kdv') {
    // Yıl sonu özel reklam filmi (~27 sn): spiker sesi hiç kesilmez, WhatsApp Durum (30 sn) ve Reels uyumlu
    const durs = [1, 2, 3, 4].map((n) => Math.round((VOICE[`${id}_${n}`].dur + VOICE_LEAD_SEC + 0.52) * 100) / 100);
    const starts = durs.map((_, i) => durs.slice(0, i).reduce((a, b) => a + b, 0));
    return { durs, starts, total: Math.round((starts[3] + durs[3]) * 100) / 100 };
  }
  if (id.startsWith('reklam_')) {
    const need = [1, 2, 3, 4].map((n) => VOICE[`${id}_${n}`].dur + VOICE_LEAD_SEC + AD_TAIL_SEC);
    need[3] = Math.max(need[3], AD_MIN_LAST_SEC);
    const sum = need.reduce((a, b) => a + b, 0);
    const k = AD_TOTAL_SEC / sum;
    const durs = need.map((d) => d * k);
    const starts = durs.map((_, i) => durs.slice(0, i).reduce((a, b) => a + b, 0));
    return { durs, starts, total: AD_TOTAL_SEC };
  }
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
// Reklam sahneleri: "screen" = gerçek sistem ekran görüntüsü telefon çerçevesinde kayar/yakınlaşır.
// shots: aynı sahnede sırayla gösterilen ekranlar. top0/top1: ekranın üst kenarı (390 px genişlikteki
// mobil sayfanın CSS pikseli, kırpılmış görselin başına göre), z0/z1: yakınlaşma (1'e yakın tutun: yazılar kenardan kesilmesin), hl: vurgulanan alan [x, y, w, h].
// Görseller canlı portaldan alınmış ekranlardır (public/promo-screens); fiyat değişirse yeniden alınmalı.
export const CINE_SCENES = {
  reklam_yilsonu_kdv: [
    {
      type: 'screen',
      ribbon: 'YIL SONUNA SON 2 GÜN • 31 ARALIK %20 KDV FIRSATI',
      h1: 'Yıl sonuna',
      h2: 'son 2 gün kaldı!',
      shots: [
        {
          img: 'scr_son2gun_daily',
          top0: 0,
          top1: 55,
          z0: 1.0,
          z1: 1.03,
          cx: 195,
          hl: [18, 70, 354, 318],
          tag: 'Yıl Sonuna Son 2 Gün • Daily 3,5T Şaside ~386 Bin ₺ KDV'
        },
        {
          img: 'scr_son2gun_panelvan',
          top0: 880,
          top1: 940,
          z0: 1.0,
          z1: 1.04,
          cx: 195,
          overscroll: true,
          hl: [34, 1132, 322, 128],
          tag: '18 m³ Çift Teker Panelvanda ~390 Bin ₺ Peşin KDV Mahsubu'
        }
      ]
    },
    {
      type: 'screen',
      ribbon: '5. TEKER ÇEKİCİDEN KAMYONA • ZF TRAXON ŞANZIMAN',
      h1: 'S-Way, Eurocargo',
      h2: 've net KDV ekranda',
      shots: [
        {
          img: 'scr_son2gun_sway_pleyt',
          top0: 20,
          top1: 75,
          z0: 1.0,
          z1: 1.03,
          cx: 195,
          hl: [18, 114, 354, 292],
          tag: 'S-Way 5. Teker Çekici • ZF TraXon • ~1.130.000 ₺ KDV'
        },
        {
          img: 'scr_son2gun_eurocargo_traxon',
          top0: 795,
          top1: 865,
          z0: 1.0,
          z1: 1.04,
          cx: 195,
          overscroll: true,
          hl: [34, 1090, 322, 128],
          tag: 'Eurocargo Yataklı Kabin ZF TraXon • ~750.000 ₺ Peşin KDV'
        }
      ]
    },
    {
      type: 'screen',
      ribbon: 'ÜSTYAPIYI BEKLEMEDEN ŞASİ FATURASI • KIST AMORTİSMAN YOK',
      h1: '%20 KDV mahsubu',
      h2: 've tam amortisman',
      shots: [
        {
          img: 'scr_son2gun_tway_kdv',
          top0: 1320,
          top1: 1390,
          z0: 1.0,
          z1: 1.04,
          cx: 195,
          overscroll: true,
          hl: [34, 1634, 322, 112],
          tag: '12 Teker T-Way’de 975.000 ₺ KDV + 975.000 ₺ 1. Yıl Gider'
        },
        {
          img: 'scr_son2gun_kdv_tablo',
          top0: 290,
          top1: 620,
          z0: 1.0,
          z1: 1.03,
          cx: 195,
          overscroll: true,
          hl: [22, 384, 346, 422],
          tag: 'Tüm Modeller İçin Canlı %20 KDV & Vergi Kalkanı Tablosu'
        }
      ]
    },
    {
      type: 'endcard',
      ribbon: 'YIL SONUNA SON 2 GÜN • 31 ARALIK SON ŞASİ FATURASI',
      h: 'Son 2 Gün • KDV Fırsatı',
      sub: 'Şasi faturası hemen kesilir • %20 KDV vergiden düşer',
      ctaText: 'Linke dokunun • KDV’nizi görün'
    }
  ],
  reklam_bayi: [
    { type: 'screen', h1: 'Bayi bayi', h2: 'gezmeyin', shots: [
      { img: 'scr_fiyat', top0: 0, top1: 60, z0: 1, z1: 1.03, cx: 195, bar: true }
    ] },
    { type: 'screen', h1: 'Aracınızı seçin,', h2: 'bankaları kıyaslayın', shots: [
      { img: 'scr_fiyat', top0: 440, top1: 470, z0: 1, z1: 1.03, cx: 195, bar: true, hl: [12, 540, 176, 92] },
      { img: 'scr_banka', top0: 1320, top1: 1480, z0: 1, z1: 1.03, cx: 195 }
    ] },
    { type: 'screen', h1: 'Taksit ve KDV', h2: 'anında karşınızda', shots: [
      { img: 'scr_taksit', top0: 250, top1: 300, z0: 1, z1: 1.03, cx: 195, hl: [14, 482, 362, 42] },
      { img: 'scr_fiyat', top0: 1400, top1: 1440, z0: 1, z1: 1.03, cx: 195, bar: true, hl: [14, 1476, 362, 110] }
    ] },
    { type: 'endcard', h: 'Bir link yeter!', sub: 'Fiyat, banka ve taksit tek ekranda' }
  ],
  promo_canli_sistem: [
    { type: 'hook', photo: 'hero_daily35_front', focusX: 0.1, chip: '2026 IVECO • Canlı fiyat', line1: 'Bayi bayi', line2: 'gezmeyin', sub: 'Sıfır IVECO’nun fiyatı cebinizde' },
    { type: 'slider', photo: 'hero_daily72_box', focusX: 0.35, h1: 'Peşinatı kaydır,', h2: 'taksit anında çıksın', label: 'Peşinat', from: 500000, to: 1000000, round: 10000, suffix: ' TL',
      rows: [{ label: 'İlk 6 ay', value: '0 TL' }, { label: 'Sonra 24 ay', value: '93.903 TL/ay' }] },
    { type: 'calc', h1: 'Daily 7 ton', h2: 'KDV avantajı', rows: [{ label: 'Fiyat (KDV dahil)', value: 2390000 }, { label: 'İndirilecek KDV', value: -398333 }], result: { label: 'KDV hariç maliyet', value: 1991667 }, note: KDV_NOTE },
    { type: 'close', byLink: true, keyword: 'Fiyat', sub: 'kendi hesabınızı 30 saniyede yapın', photo: 'hero_daily35_box' }
  ],
  reklam_banka: [
    { type: 'screen', h1: 'Bankaları', h2: 'tek tek aramayın', shots: [
      { img: 'scr_banka', top0: 0, top1: 40, z0: 1, z1: 1.03 }
    ] },
    { type: 'screen', h1: 'Bütün bankalar', h2: 'tek ekranda', shots: [
      { img: 'scr_banka', top0: 1290, top1: 1560, z0: 1, z1: 1 },
      { img: 'scr_banka2', top0: 40, top1: 70, z0: 1, z1: 1.03, hl: [14, 84, 362, 92] }
    ] },
    { type: 'screen', h1: 'Planınızı seçin,', h2: 'ödemenizi görün', shots: [
      { img: 'scr_banka', top0: 420, top1: 470, z0: 1, z1: 1.03, hl: [14, 846, 352, 72] },
      { img: 'scr_banka2', top0: 760, top1: 790, z0: 1, z1: 1.03, hl: [20, 862, 340, 100] }
    ] },
    { type: 'endcard', h: 'Finansman artık kolay', sub: 'Banka kampanyaları tek ekranda' }
  ],
  reklam_taksit: [
    { type: 'screen', h1: 'Taksitinizi', h2: 'kendiniz hesaplayın', shots: [
      { img: 'scr_fiyat', top0: 1380, top1: 1420, z0: 1, z1: 1.03, bar: true, hl: [14, 1468, 362, 50] }
    ] },
    { type: 'screen', h1: 'Peşinat ve vade', h2: 'sizin seçiminiz', shots: [
      { img: 'scr_taksit', top0: 0, top1: 0, z0: 1, z1: 1.03, hl: [14, 92, 362, 150] },
      { img: 'scr_taksit', top0: 0, top1: 0, z0: 1.03, z1: 1.05, hl: [14, 298, 362, 62] }
    ] },
    { type: 'screen', h1: 'Aylık ödemeniz', h2: 'anında hazır', shots: [
      { img: 'scr_taksit', top0: 0, top1: 0, z0: 1, z1: 1.04, hl: [14, 482, 362, 42] }
    ] },
    { type: 'endcard', h: 'Hesap sizin elinizde', sub: 'Peşinat, vade ve aylık taksit' }
  ],
  reklam_kdv: [
    { type: 'screen', h1: 'Sadece fiyata', h2: 'bakmayın', shots: [
      { img: 'scr_fiyat', top0: 1380, top1: 1410, z0: 1, z1: 1.03, bar: true, hl: [14, 1468, 362, 50] }
    ] },
    { type: 'screen', h1: 'KDV ve net maliyet', h2: 'tek bakışta', shots: [
      { img: 'scr_fiyat', top0: 1410, top1: 1430, z0: 1, z1: 1.04, bar: true, hl: [14, 1520, 362, 78] }
    ] },
    { type: 'screen', h1: 'Vergi ve amortisman', h2: 'avantajınızı görün', shots: [
      { img: 'scr_vergi', top0: 30, top1: 60, z0: 1, z1: 1.03, hl: [30, 140, 340, 165] },
      { img: 'scr_vergi', top0: 250, top1: 280, z0: 1, z1: 1.03, hl: [30, 318, 340, 148] }
    ] },
    { type: 'endcard', h: 'Bütün hesap tek linkte', sub: 'Fiyat, KDV ve net maliyet' }
  ],
  reklam_telefon: [
    { type: 'screen', h1: 'Her şey', h2: 'telefonunuzda', shots: [
      { img: 'scr_fiyat', top0: 0, top1: 60, z0: 1, z1: 1.03, bar: true }
    ] },
    { type: 'screen', h1: 'Modeller ve', h2: 'güncel fiyatlar', shots: [
      { img: 'scr_fiyat', top0: 440, top1: 500, z0: 1, z1: 1.02, bar: true },
      { img: 'scr_fiyat', top0: 1390, top1: 1420, z0: 1, z1: 1.03, bar: true, hl: [14, 1468, 362, 50] }
    ] },
    { type: 'screen', h1: 'Kampanyalar ve', h2: 'finansman', shots: [
      { img: 'scr_fiyat', top0: 200, top1: 230, z0: 1, z1: 1.03, bar: true, hl: [10, 302, 370, 90] },
      { img: 'scr_banka', top0: 420, top1: 470, z0: 1, z1: 1.03 }
    ] },
    { type: 'endcard', h: 'Her şey telefonunuzda', sub: 'Modeller, fiyatlar, kampanyalar' }
  ],
  reklam_link: [
    { type: 'screen', h1: 'Ortağınızla', h2: 'birlikte seçin', shots: [
      { img: 'scr_fiyat', top0: 440, top1: 470, z0: 1, z1: 1.03, bar: true, hl: [12, 540, 176, 92] }
    ] },
    { type: 'screen', h1: 'Hesabı WhatsApp’tan', h2: 'tek dokunuşla gönderin', shots: [
      { img: 'scr_taksit', top0: 200, top1: 290, z0: 1, z1: 1.04, overscroll: true, hl: [18, 590, 354, 58] }
    ] },
    { type: 'screen', h1: 'O da kendi', h2: 'telefonunda görsün', shots: [
      { img: 'scr_fiyat', top0: 1390, top1: 1420, z0: 1, z1: 1.03, bar: true, hl: [14, 1468, 362, 130] },
      { img: 'scr_banka', top0: 1290, top1: 1500, z0: 1, z1: 1 }
    ] },
    { type: 'endcard', h: 'Bir link, bütün hesap', sub: 'Ortağınıza ve muhasebecinize gönderin' }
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
