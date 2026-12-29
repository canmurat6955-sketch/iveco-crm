import { PUBLIC_ORIGIN } from '../../../utils/publicUrl';
import React, { useState, useEffect, useRef } from 'react';
import {
  FiVideo,
  FiDownload,
  FiPlay,
  FiPause,
  FiCopy,
  FiCheck,
  FiX,
  FiImage,
  FiSmartphone,
  FiLayers,
  FiVolume2,
  FiVolumeX,
  FiMusic
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import { CINE_SCENES, buildSteps, buildTimeline, locateScene } from './guideVideoScripts';

const FPS = 30;
const CANVAS_W = 1080;
const CANVAS_H = 1920;

const SYSTEM_IMAGE_URLS = {
  daily35_sasi: '/vehicles/daily-35s-sasi.jpg',
  daily_van: '/vehicles/daily-panelvan.jpg',
  daily70: '/vehicles/daily-35c-72c.jpg',
  eurocargo: '/vehicles/eurocargo-100-120.jpg',
  eurocargo_big: '/vehicles/eurocargo-150-160.jpg',
  sway: '/vehicles/sway-cekici.jpg',
  tway: '/vehicles/tway-damper.jpg',
  ustyapi_35: '/ustyapi/daily35-1.jpg',
  ustyapi_72: '/ustyapi/daily72-1.jpg',
  ustyapi_ec: '/ustyapi/eurocargo-1.jpg',
  logo_iveco: '/logo-iveco-white.png',
  // Sinematik şablon: bayi önünde çekilmiş gerçek, yüksek çözünürlüklü fotoğraflar
  hero_daily35_front: '/ustyapi/daily35-4.jpg',
  hero_daily72_box: '/ustyapi/daily72-2.jpg',
  hero_daily35_box: '/ustyapi/daily35-3.jpg',
  hero_daily72_tall: '/ustyapi/daily72-1.jpg',
  hero_eurocargo: '/ustyapi/eurocargo-5.jpg',
  // Kapanış kartındaki satış danışmanı fotoğrafı (yoksa baş harfli rozet çizilir)
  sales_rep_photo: '/satis-danismani.jpg',
  // Reklam videoları: canlı portalın gerçek mobil ekran görüntüleri (390 px genişlik × 2,5)
  scr_fiyat: '/promo-screens/fiyat.jpg',
  scr_taksit: '/promo-screens/taksit.jpg',
  scr_banka: '/promo-screens/banka.jpg',
  scr_bar: '/promo-screens/bar.jpg',
  scr_banka2: '/promo-screens/banka2.jpg',
  scr_vergi: '/promo-screens/vergi.jpg',
  scr_yilsonu_vitrin: '/promo-screens/yilsonu_vitrin.jpg',
  scr_yilsonu_teknik: '/promo-screens/yilsonu_teknik.jpg',
  scr_yilsonu_hesap: '/promo-screens/yilsonu_hesap.jpg',
  scr_son2gun_daily: '/promo-screens/son2gun_daily.jpg',
  scr_son2gun_panelvan: '/promo-screens/son2gun_panelvan.jpg',
  scr_son2gun_sway_pleyt: '/promo-screens/son2gun_sway_pleyt.jpg',
  scr_son2gun_eurocargo_traxon: '/promo-screens/son2gun_eurocargo_traxon.jpg',
  scr_son2gun_tway_kdv: '/promo-screens/son2gun_tway_kdv.jpg',
  scr_son2gun_kdv_tablo: '/promo-screens/son2gun_kdv_tablo.jpg',
  logo_erc: '/logo-erc-samsun-white.png',
  erc_plaza: '/erc-samsun-plaza.jpg'
};
const SCREEN_DPR = 2.5; // promo-screens görsellerinin CSS piksel başına görüntü pikseli
const SCREEN_CSS_W = 390;

// ── 12 WHATSAPP DURUM VİDEOSU (sahne ve metinler: guideVideoScripts.js) ───────────
// ANDROID WHATSAPP DURUM KURALI:
// Android'de açıklama + link toplamı ~180 karakteri aşarsa veya yıldız (*), madde imi ve çoklu paragraf
// kullanılırsa üstteki resimli önizleme kartı kaybolur ve video altında "...devamını oku" çıkıp link gizlenir.
// Bu yüzden tüm senaryo metinleri tek cümle (~80 krk) + alt satırda tek başına link (~155 krk toplam) olarak sınırlandırılmıştır.
const VIDEO_SCENARIOS = [
  // ── YIL SONU ÖZEL KDV & TEKNİK İNCELEME REKLAM FİLMİ + 15 SANİYELİK REKLAMLAR ──
  {
    id: 'reklam_yilsonu_kdv',
    category: 'reklam',
    shortTitle: '★ Yıl sonuna son 2 gün — %20 KDV & görsel seçici reklamı',
    refCode: 'wa_reklam_yilsonu_kdv',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_yilsonu_kdv`,
    caption:
      `Yıl sonuna son 2 gün! IVECO araçları ve alacağınız %20 net KDV’yi hemen görün\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_yilsonu_kdv`
  },
  {
    id: 'reklam_bayi',
    category: 'reklam',
    shortTitle: '1. Bayi bayi gezmeyin (15 sn)',
    refCode: 'wa_reklam_bayi',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_bayi`,
    caption:
      `IVECO’nuzu seçin, bankaları kıyaslayın, taksit ve KDV avantajınızı görün\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_bayi`
  },
  {
    id: 'reklam_banka',
    category: 'reklam',
    shortTitle: '2. Bankalar tek ekranda (15 sn)',
    refCode: 'wa_reklam_banka',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_banka`,
    caption:
      `Anlaşmalı bankaların kampanyalarını tek ekranda kıyaslayın, planınızı seçin\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_banka`
  },
  {
    id: 'reklam_taksit',
    category: 'reklam',
    shortTitle: '3. Taksitinizi kendiniz hesaplayın (15 sn)',
    refCode: 'wa_reklam_taksit',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_taksit`,
    caption:
      `Peşinatı ve vadeyi seçin, aylık taksitinizi anında görün\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_taksit`
  },
  {
    id: 'reklam_kdv',
    category: 'reklam',
    shortTitle: '4. KDV avantajını keşfedin (15 sn)',
    refCode: 'wa_reklam_kdv',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_kdv`,
    caption:
      `Fiyatın yanında KDV, net maliyet ve amortisman avantajını da görün\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_kdv`
  },
  {
    id: 'reklam_telefon',
    category: 'reklam',
    shortTitle: '5. Her şey telefonunuzda (15 sn)',
    refCode: 'wa_reklam_telefon',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_telefon`,
    caption:
      `IVECO modelleri, güncel fiyatlar, kampanyalar ve krediler telefonunuzda\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_telefon`
  },
  {
    id: 'reklam_link',
    category: 'reklam',
    shortTitle: '6. Ortağınıza link gönderin (15 sn)',
    refCode: 'wa_reklam_link',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_link`,
    caption:
      `Aracı ortağınızla seçin; hesabı WhatsApp’tan tek dokunuşla gönderin\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_reklam_link`
  },
  {
    id: 'kilavuz',
    shortTitle: '3 adımda aracını seç & taksit hesapla',
    refCode: 'wa_durum_kilavuz',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_kilavuz`,
    caption:
      `Aracınızı 3 dokunuşla seçin, taksiti kendiniz görün. Kimse aramaz, kayıt istemez\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_kilavuz`
  },
  {
    id: 'coktan_secmeli',
    shortTitle: 'Tek/çift teker • Kısa/orta/uzun şasi seçici',
    refCode: 'wa_durum_coktan',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_coktan`,
    caption:
      `Kısa mı, orta mı, uzun şasi mi? 3 dokunuşta size uyan Daily'yi ve fiyatını görün\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_coktan`
  },
  {
    id: 'takas',
    shortTitle: 'Eski aracı takasa ver, üstünü kredile',
    refCode: 'wa_durum_takas',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_takas`,
    caption:
      `1,5 milyon TL takasla sıfır Daily, ayda 83.333 TL. Kendi aracınızla hesaplayın\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_takas`
  },
  {
    id: 'odemesiz',
    shortTitle: 'Şimdi al, 7. ayda ödemeye başla',
    refCode: 'wa_durum_odemesiz',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_odemesiz`,
    caption:
      `Araç bugün çalışsın, ilk taksit 7. ayda başlasın. Ödeme tablonuza göz atın\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_odemesiz`
  },
  {
    id: 'kdv',
    shortTitle: '500 bin KDV borcu 101 bine iner',
    refCode: 'wa_durum_kdv',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_kdv`,
    caption:
      `500 bin TL KDV borcu 101 bin TL’ye nasıl iner? Daily 7 ton örneğini görün\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_kdv`
  },
  {
    id: 'ihracat_euro',
    shortTitle: 'S-Way €123.000 net • %0 Euro kredisi',
    refCode: 'ihracat_euro',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?loan=eur&ref=ihracat_euro`,
    caption:
      `Döviz geliriniz varsa S-Way €123.000 net ve Euro kredisi daha avantajlı olabilir\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?loan=eur&ref=ihracat_euro`
  },
  {
    id: 'santiye_tway',
    shortTitle: '12 Teker T-Way 5.75M • S-Way €123.000',
    refCode: 'beton_agrega',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?groups=tway,sway,daily35_chassis&ref=beton_agrega`,
    caption:
      `12 teker T-Way mikser 5.75M, damper 5.85M TL. Şantiyenize uyanı karşılaştırın\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?groups=tway,sway,daily35_chassis&ref=beton_agrega`
  },
  {
    id: 'kantar',
    shortTitle: '3.5T, 7T, Eurocargo, T-Way & S-Way',
    refCode: 'wa_durum_kantar',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_kantar`,
    caption:
      `3.5 tondan çekiciye kadar tüm IVECO net fiyatları tek ekranda. Merak edene\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_durum_kantar`
  },
  // ── YENİ: 4 HAREKETLİ CANLI SİSTEM TANITIM VİDEOSU (SİSTEM İÇİNE ÇEKEN) ──
  {
    id: 'promo_canli_sistem',
    category: 'promo',
    shortTitle: 'Bayiye gitmeden canlı sistemde teklif al',
    refCode: 'wa_promo_sistem',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_promo_sistem`,
    caption:
      `Bayi gezmeden aracınızı seçin; taksit ve KDV avantajını telefonda görün. 30 saniye\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_promo_sistem`
  },
  {
    id: 'promo_sifir_faiz_radar',
    category: 'promo',
    shortTitle: '5 bankayı canlı kıyasla • İlk 6 ay 0 TL',
    refCode: 'wa_promo_banka',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_promo_banka`,
    caption:
      `Hangi banka kaç taksit yapıyor? 5 bankayı şube aramadan tek ekranda kıyaslayın\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_promo_banka`
  },
  {
    id: 'promo_takas_motoru',
    category: 'promo',
    shortTitle: '800 bin fark, 8 ay %0: ayda 100 bin TL',
    refCode: 'wa_promo_takas',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_promo_takas`,
    caption:
      `Eski aracı satmadan sıfıra geçmek mümkün mü? Üste kalanı 10 saniyede görün\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_promo_takas`
  },
  {
    id: 'promo_vergi_kalkani',
    category: 'promo',
    shortTitle: '1 milyon KDV borcu 25 bine iner',
    refCode: 'wa_promo_vergi',
    onlyLink: `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_promo_vergi`,
    caption:
      `1 milyon TL KDV borcu 25 bin TL’ye nasıl iner? Kendi hesabınızı yapın\n\n` +
      `${PUBLIC_ORIGIN}/fiyat-listesi?ref=wa_promo_vergi`
  }
].map((sc) => ({ ...sc, steps: buildSteps(sc.id), timeline: buildTimeline(sc.id) }));

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
}

function easeInOutQuad(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

// ── SİNEMATİK ŞABLON (WhatsApp Durum için: büyük yazı, tek mesaj, tam ekran foto, altyazı, yanıtla-CTA) ──
const CINE_FONT = '"Segoe UI", Inter, Arial, sans-serif';
const SALES_REP = {
  name: 'Can Murat Onay',
  title: 'IVECO ERC Samsun • Satış Sorumlusu',
  phone: '0544 622 59 31',
  initials: 'CM'
};

function clamp01(t) {
  return Math.max(0, Math.min(1, t));
}

function easeOutBack(t) {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function setCineFont(ctx, weight, size) {
  ctx.font = `${weight} ${size}px ${CINE_FONT}`;
}

// Metni verilen genişliğe sığana kadar küçültür (taşma/kesilme olmasın)
function fitCineFont(ctx, text, weight, size, maxW, minSize = 28) {
  let s = size;
  setCineFont(ctx, weight, s);
  while (s > minSize && ctx.measureText(text).width > maxW) {
    s -= 2;
    setCineFont(ctx, weight, s);
  }
  return s;
}

// Fotoğrafı kutuyu tamamen dolduracak şekilde (cover) çizer; scale ile Ken-Burns yakınlaşması
function drawCoverImage(ctx, img, x, y, w, h, scale = 1, focusX = 0.5, focusY = 0.5) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const s = Math.max(w / iw, h / ih) * scale;
  const dw = iw * s;
  const dh = ih * s;
  ctx.drawImage(img, x + (w - dw) * focusX, y + (h - dh) * focusY, dw, dh);
}

// Ortalanmış, "pop" animasyonlu büyük başlık
function drawPopText(ctx, text, cx, cy, { weight = 900, size = 120, maxW = 960, color = '#ffffff', progress = 1, shadow = true } = {}) {
  if (progress <= 0) return;
  const s = fitCineFont(ctx, text, weight, size, maxW);
  const k = 0.6 + 0.4 * easeOutBack(progress);
  ctx.save();
  ctx.globalAlpha = clamp01(progress * 2.2);
  ctx.translate(cx, cy);
  ctx.scale(k, k);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 6;
  }
  setCineFont(ctx, weight, s);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// Spiker metnini kelime kelime vurgulayan alt altyazı (ses kapalı izleyen de mesajı alsın)
function drawKaraokeCaption(ctx, text, sec, wordTimes, accent) {
  if (!text) return;
  const words = text.split(/\s+/).filter(Boolean);
  const maxW = CANVAS_W - 160;
  let size = 50;
  let lines = [];
  for (; size >= 36; size -= 2) {
    setCineFont(ctx, 800, size);
    lines = [];
    let cur = [];
    words.forEach((w, i) => {
      const test = [...cur.map(x => x.w), w].join(' ');
      if (cur.length && ctx.measureText(test).width > maxW) {
        lines.push(cur);
        cur = [{ w, i }];
      } else {
        cur.push({ w, i });
      }
    });
    if (cur.length) lines.push(cur);
    if (lines.length <= 3) break;
  }
  const lineH = Math.round(size * 1.28);
  const boxH = lines.length * lineH + 44;
  const boxY = CANVAS_H - 150 - boxH;
  const appear = easeOutCubic(sec * 1.5);

  ctx.save();
  ctx.globalAlpha = appear;
  drawRoundedRect(ctx, 50, boxY, CANVAS_W - 100, boxH, 28);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fill();

  // Vurgu, spikerin o kelimeyi söylediği ana bağlı
  const activeIdx = wordTimes.filter((t) => t <= sec).length - 1;
  setCineFont(ctx, 800, size);
  ctx.textAlign = 'left';
  lines.forEach((line, li) => {
    const lineText = line.map(x => x.w).join(' ');
    let x = (CANVAS_W - ctx.measureText(lineText).width) / 2;
    const y = boxY + 22 + lineH * (li + 1) - Math.round(size * 0.3);
    line.forEach(({ w, i }) => {
      ctx.fillStyle = i === activeIdx ? accent : i < activeIdx ? '#ffffff' : 'rgba(255,255,255,0.45)';
      ctx.fillText(w, x, y);
      x += ctx.measureText(w + ' ').width;
    });
  });
  ctx.restore();
}

// mode: 'durum' = WhatsApp durum videoları, 'reklam' = 15 sn reklam videoları (ayrı butondan açılır)
export default function WhatsAppGuideVideoModal({ isOpen, onClose, mode = 'durum', initialScenarioId = null }) {
  const isAdMode = mode === 'reklam';
  const scenarios = VIDEO_SCENARIOS.filter((sc) => (sc.category === 'reklam') === isAdMode);
  const canvasRef = useRef(null);
  const animFrameRef = useRef(null);
  const startTimeRef = useRef(null);
  const audioCtxRef = useRef(null);
  const audioBufferCacheRef = useRef({});
  const activePreviewSourceRef = useRef(null);
  const lastSpokenStepRef = useRef(-1);
  const loadedImagesRef = useRef({});

  const [scenarioIdx, setScenarioIdx] = useState(() => {
    if (initialScenarioId) {
      const found = scenarios.findIndex((s) => s.id === initialScenarioId);
      if (found >= 0) return found;
    }
    return isAdMode ? 0 : 8;
  });

  useEffect(() => {
    if (!isOpen || !initialScenarioId) return;
    const found = scenarios.findIndex((s) => s.id === initialScenarioId);
    if (found >= 0) {
      setScenarioIdx(found);
      setCurrentTime(0);
      lastSpokenStepRef.current = -1;
      setIsPlaying(true);
    }
  }, [isOpen, initialScenarioId]);
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [voiceMode, setVoiceMode] = useState('male_ahmet'); // 'male_ahmet' | 'male_baritone' | 'muted'
  const [bgMusicEnabled, setBgMusicEnabled] = useState(true);
  const [liveAudioPreview, setLiveAudioPreview] = useState(false);

  const currentScenario = scenarios[scenarioIdx] || scenarios[0];

  // Sistemdeki gerçek araç ve üstyapı görsellerini Canvas için belleğe yükle
  useEffect(() => {
    Object.entries(SYSTEM_IMAGE_URLS).forEach(([key, url]) => {
      if (loadedImagesRef.current[key]) return;
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedImagesRef.current[key] = img;
      };
      img.src = url;
    });
  }, []);

  // Ana Canvas Çizim Motoru
  // ── SİNEMATİK ŞABLON ÇİZİCİ (CINE_SCENES tablosu olan tüm senaryolar) ──────
  const renderCinematicFrame = (ctx, tSec, activeScenario) => {
    const imgs = loadedImagesRef.current;
    const scenes = CINE_SCENES[activeScenario.id];
    const { idx: stepIdx, sec, dur: sceneDur } = locateScene(activeScenario.timeline, tSec);
    const lt = sec / sceneDur;
    const step = activeScenario.steps[stepIdx] || activeScenario.steps[0];
    const scene = scenes[stepIdx];
    const accent = step.accent;
    const W = CANVAS_W;
    const H = CANVAS_H;
    const pop = (delaySec, durSec = 0.55) => clamp01((sec - delaySec) / durSec);

    const darkFade = (y0, y1, a0, a1) => {
      const g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, `rgba(5,10,21,${a0})`);
      g.addColorStop(1, `rgba(5,10,21,${a1})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, y0, W, y1 - y0);
    };

    // Fotoğraf alanı: yüksek çözünürlüklü saha fotoğrafı "cover", küçük katalog görseli
    // bulanık arka plan + ortada beyaz vitrin kartında "contain" çizilir.
    const drawPhotoArea = (key, areaH, focusX = 0.3, mode = 'cover') => {
      const img = imgs[key];
      if (!img) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, areaH);
      ctx.clip();
      if (mode === 'contain') {
        ctx.filter = 'blur(18px)';
        drawCoverImage(ctx, img, -40, -40, W + 80, areaH + 80, 1.1, 0.5, 0.5);
        ctx.filter = 'none';
        ctx.fillStyle = 'rgba(5,10,21,0.55)';
        ctx.fillRect(0, 0, W, areaH);
        const cardW = W - 140;
        const cardH = Math.min(areaH - 260, cardW * 0.62);
        const cardY = 170 + (areaH - 260 - cardH) / 2;
        const k = 1 + 0.05 * lt;
        ctx.save();
        ctx.translate(W / 2, cardY + cardH / 2);
        ctx.scale(k, k);
        drawRoundedRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 36);
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = 40;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.clip();
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const s = Math.min((cardW - 60) / iw, (cardH - 60) / ih);
        ctx.drawImage(img, -iw * s / 2, -ih * s / 2, iw * s, ih * s);
        ctx.restore();
      } else {
        drawCoverImage(ctx, img, 0, 0, W, areaH, 1.0 + 0.08 * lt, clamp01(focusX + 0.05 * lt), 0.55);
      }
      ctx.restore();
    };

    // Kart içinde "etiket ........ değer" satırı
    const drawRow = (label, value, x, y, w, color = '#ffffff', valueSize = 60) => {
      ctx.textAlign = 'left';
      fitCineFont(ctx, label, 700, 44, w * 0.48);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(label, x, y);
      ctx.textAlign = 'right';
      fitCineFont(ctx, value, 900, valueSize, w * 0.5);
      ctx.fillStyle = color;
      ctx.fillText(value, x + w, y + 4);
    };

    const drawCardBox = (x, y, w, h, stroke) => {
      drawRoundedRect(ctx, x, y, w, h, 34);
      ctx.fillStyle = 'rgba(15,23,42,0.94)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    };

    // Tap indicator intentionally not drawn (cleaner corporate look).
    const drawTapFinger = () => {};

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, '#050a15');
    base.addColorStop(0.55, '#0a1426');
    base.addColorStop(1, '#040810');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    if (scene.type === 'hook') {
      // KANCA: fotoğraf + dev iki satır başlık (ilk saniyede dikkat çeker)
      drawPhotoArea(scene.photo, 1220, scene.focusX ?? 0.3, scene.photoMode || 'cover');
      darkFade(0, 380, 0.7, 0);
      darkFade(800, 1222, 0, 0.96);
      ctx.fillStyle = 'rgba(5,10,21,0.96)';
      ctx.fillRect(0, 1220, W, H - 1220);

      const chipP = pop(0.1, 0.4);
      if (chipP > 0 && scene.chip) {
        ctx.save();
        ctx.globalAlpha = chipP;
        fitCineFont(ctx, scene.chip, 800, 34, W - 200);
        const cw = ctx.measureText(scene.chip).width + 64;
        drawRoundedRect(ctx, (W - cw) / 2, 950, cw, 70, 35);
        ctx.fillStyle = accent;
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.textAlign = 'center';
        ctx.fillText(scene.chip, W / 2, 997);
        ctx.restore();
      }
      drawPopText(ctx, scene.line1, W / 2, 1180, { size: 160, progress: pop(0.25) });
      drawPopText(ctx, scene.line2, W / 2, 1345, { size: 160, color: accent, progress: pop(0.55) });
      const subP = pop(1.0, 0.5);
      if (subP > 0 && scene.sub) {
        ctx.save();
        ctx.globalAlpha = subP;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e2e8f0';
        fitCineFont(ctx, scene.sub, 700, 46, W - 140);
        ctx.fillText(scene.sub, W / 2, 1440);
        ctx.restore();
      }
    } else if (scene.type === 'slider') {
      // KAYDIRMA: değer kayar, ardından sonuç rakamı belirir
      drawPhotoArea(scene.photo, 780, scene.focusX ?? 0.35, scene.photoMode || 'cover');
      darkFade(0, 300, 0.65, 0);
      darkFade(480, 790, 0, 1);
      drawPopText(ctx, scene.h1, W / 2, 880, { size: 104, progress: pop(0.05) });
      drawPopText(ctx, scene.h2, W / 2, 990, { size: 96, color: accent, progress: pop(0.3) });

      const cardP = easeOutCubic(pop(0.45, 0.5));
      ctx.save();
      ctx.globalAlpha = cardP;
      ctx.translate(0, (1 - cardP) * 60);
      const cx = 70, cy = 1050, cwid = W - 140, ch = 470;
      drawCardBox(cx, cy, cwid, ch, accent);

      const slideP = easeInOutQuad((sec - 0.9) / 2.0);
      const rnd = scene.round || 1;
      const val = Math.round((scene.from + (scene.to - scene.from) * slideP) / rnd) * rnd;
      drawRow(scene.label, `${scene.prefix || ''}${val.toLocaleString('tr-TR')}${scene.suffix || ''}`, cx + 50, cy + 82, cwid - 100, '#ffffff', 60);

      const trackX = cx + 50, trackY = cy + 120, trackW = cwid - 100;
      const knobX = trackX + trackW * (0.25 + 0.4 * slideP);
      drawRoundedRect(ctx, trackX, trackY, trackW, 18, 9);
      ctx.fillStyle = '#334155';
      ctx.fill();
      drawRoundedRect(ctx, trackX, trackY, knobX - trackX, 18, 9);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(knobX, trackY + 9, 30, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = accent;
      ctx.stroke();
      if (sec > 0.7 && sec < 3.4) drawTapFinger(knobX + 10, trackY + 110);

      ctx.fillStyle = 'rgba(148,163,184,0.25)';
      ctx.fillRect(cx + 50, cy + 205, cwid - 100, 2);

      const resP = pop(3.0, 0.5);
      const [bigRow, smallRow] = scene.rows;
      ctx.textAlign = 'left';
      fitCineFont(ctx, bigRow.label, 700, 46, (cwid - 100) * 0.45);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(bigRow.label, cx + 50, cy + 300);
      ctx.save();
      ctx.textAlign = 'right';
      if (resP > 0) {
        ctx.globalAlpha = clamp01(resP * 2);
        const k = 0.6 + 0.4 * easeOutBack(resP);
        ctx.translate(cx + cwid - 50, cy + 312);
        ctx.scale(k, k);
        fitCineFont(ctx, bigRow.value, 900, 110, (cwid - 100) * 0.55);
        ctx.fillStyle = '#4ade80';
        ctx.fillText(bigRow.value, 0, 0);
      } else {
        setCineFont(ctx, 900, 110);
        ctx.fillStyle = 'rgba(74,222,128,0.25)';
        ctx.fillText('…', cx + cwid - 50, cy + 312);
      }
      ctx.restore();
      if (smallRow) {
        drawRow(smallRow.label, smallRow.value, cx + 50, cy + 410, cwid - 100, resP > 0 ? '#ffffff' : 'rgba(255,255,255,0.25)', 56);
      }
      ctx.restore();
    } else if (scene.type === 'stat') {
      // RAKAM: dev tek rakam + kanıt kartı + isteğe bağlı paylaş butonu
      const glow = ctx.createRadialGradient(W / 2, 520, 40, W / 2, 520, 620);
      glow.addColorStop(0, 'rgba(16,185,129,0.32)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, 1100);

      // Buton yoksa içerik bloğu altyazıya kadar boş kalmasın: aşağı kaydır
      const rowsCount = (scene.rows || []).length;
      const oy = scene.button ? 0 : Math.max(0, 140 - Math.max(0, rowsCount - 2) * 60);
      ctx.save(); // kaydırma sadece bu sahnenin içeriğine uygulanır (çubuk/logo/altyazı etkilenmez)
      ctx.translate(0, oy);
      ctx.save();
      ctx.shadowColor = 'rgba(74,222,128,0.65)';
      ctx.shadowBlur = 60;
      drawPopText(ctx, scene.big, W / 2, 620, { size: 320, maxW: W - 120, color: scene.bigColor || '#4ade80', progress: pop(0.05, 0.6), shadow: false });
      ctx.restore();
      drawPopText(ctx, scene.h, W / 2, 780, { size: 92, progress: pop(0.35) });

      const rows = scene.rows || [];
      const rowP = easeOutCubic(pop(0.8, 0.5));
      const cx = 70, cy = 850, cwid = W - 140;
      const cardH = 60 + rows.length * 115;
      if (rows.length) {
        ctx.save();
        ctx.globalAlpha = rowP;
        drawCardBox(cx, cy, cwid, cardH, 'rgba(74,222,128,0.6)');
        rows.forEach((r, i) => drawRow(r.label, r.value, cx + 50, cy + 95 + i * 115, cwid - 100, r.color || '#ffffff', 60));
        ctx.restore();
      }

      if (scene.button) {
        const btnP = easeOutCubic(pop(1.4, 0.5));
        const pressed = sec > 2.7 && sec < 3.0;
        const by = cy + cardH + 60;
        const bw = W - 220, bh = 150;
        ctx.save();
        ctx.globalAlpha = btnP;
        ctx.translate(W / 2, by + bh / 2);
        const bk = pressed ? 0.95 : 1;
        ctx.scale(bk, bk);
        drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, 75);
        ctx.fillStyle = '#25d366';
        ctx.shadowColor = 'rgba(37,211,102,0.55)';
        ctx.shadowBlur = 40;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        fitCineFont(ctx, scene.button.text, 900, 56, bw - 80);
        ctx.fillText(scene.button.text, 0, 20);
        ctx.restore();

        if (sec > 1.8 && sec < 3.3) {
          const fp = easeInOutQuad((sec - 1.8) / 0.9);
          drawTapFinger(760 - 120 * fp, by + bh + 210 - 250 * fp);
        }
        const okP = pop(3.0, 0.45);
        if (okP > 0) {
          ctx.save();
          ctx.globalAlpha = clamp01(okP * 2);
          fitCineFont(ctx, scene.button.ok, 800, 42, W - 220);
          const ow = ctx.measureText(scene.button.ok).width + 70;
          const oy = by + bh + 30;
          drawRoundedRect(ctx, (W - ow) / 2, oy, ow, 78, 39);
          ctx.fillStyle = 'rgba(20,83,45,0.92)';
          ctx.fill();
          ctx.textAlign = 'center';
          ctx.fillStyle = '#bbf7d0';
          ctx.fillText(scene.button.ok, W / 2, oy + 53);
          ctx.restore();
        }
      }
      ctx.restore();
    } else if (scene.type === 'calc') {
      // HESAP: satırlar sırayla gelir, altta sonuç sayarak iner
      const fmt = (v) => `${Math.round(v).toLocaleString('tr-TR')} TL`;
      const glow = ctx.createRadialGradient(W / 2, 1180, 40, W / 2, 1180, 700);
      glow.addColorStop(0, 'rgba(16,185,129,0.30)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 400, W, 1200);
      drawPopText(ctx, scene.h1, W / 2, 330, { size: 116, progress: pop(0.05) });
      drawPopText(ctx, scene.h2, W / 2, 455, { size: 104, color: accent, progress: pop(0.25) });

      const cx = 70, cwid = W - 140;
      scene.rows.forEach((r, i) => {
        const p = easeOutCubic(pop(0.5 + i * 0.75, 0.45));
        if (p <= 0) return;
        const ry = 540 + i * 190;
        const minus = r.value < 0;
        ctx.save();
        ctx.globalAlpha = p;
        ctx.translate((1 - p) * 120, 0);
        drawCardBox(cx, ry, cwid, 165, minus ? '#4ade80' : 'rgba(148,163,184,0.4)');
        drawRow(r.label, `${minus ? '− ' : ''}${fmt(Math.abs(r.value))}`, cx + 45, ry + 102, cwid - 90, minus ? '#4ade80' : '#ffffff', 72);
        ctx.restore();
      });

      const start = scene.rows[0].value;
      const resP = pop(2.0, 0.4);
      if (resP > 0) {
        const down = easeInOutQuad((sec - 2.1) / 1.0);
        const by = 540 + scene.rows.length * 190 + 25;
        ctx.save();
        ctx.globalAlpha = resP;
        drawRoundedRect(ctx, cx, by, cwid, 370, 40);
        ctx.fillStyle = 'rgba(6,78,59,0.92)';
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#4ade80';
        ctx.stroke();
        ctx.textAlign = 'center';
        fitCineFont(ctx, scene.result.label, 800, 56, cwid - 80);
        ctx.fillStyle = '#d1fae5';
        ctx.fillText(scene.result.label, W / 2, by + 95);
        // Yazı boyu başlangıç rakamına göre sabit: sayarken zıplamasın
        fitCineFont(ctx, fmt(start), 900, 170, cwid - 80);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(fmt(start + (scene.result.value - start) * down), W / 2, by + 265);
        if (scene.note) {
          fitCineFont(ctx, scene.note, 700, 36, cwid - 80);
          ctx.fillStyle = '#a7f3d0';
          ctx.fillText(scene.note, W / 2, by + 335);
        }
        ctx.restore();
      }
    } else if (scene.type === 'screen') {
      // GERÇEK EKRAN: telefon çerçevesinde canlı sistem görüntüsü, yavaş kaydırma + yakınlaşma + vurgu
      const glow = ctx.createRadialGradient(W / 2, 900, 60, W / 2, 900, 900);
      glow.addColorStop(0, step.accentBg || 'rgba(56,189,248,0.25)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      if (scene.ribbon) {
        const rbP = easeOutCubic(pop(0.0, 0.45));
        ctx.save();
        ctx.globalAlpha = rbP;
        fitCineFont(ctx, scene.ribbon, 900, 27, W - 180, 20);
        const rw = ctx.measureText(scene.ribbon).width + 58;
        drawRoundedRect(ctx, (W - rw) / 2, 138, rw, 48, 24);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#fbbf24';
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde68a';
        ctx.fillText(scene.ribbon, W / 2, 171);
        ctx.restore();
      }

      const h1Y = scene.ribbon ? 274 : 260;
      const h2Y = scene.ribbon ? 374 : 366;
      drawPopText(ctx, scene.h1, W / 2, h1Y, { size: scene.ribbon ? 90 : 96, progress: pop(0.05) });
      drawPopText(ctx, scene.h2, W / 2, h2Y, { size: scene.ribbon ? 84 : 88, color: accent, progress: pop(0.25) });

      const pw = 800, ph = 1320, px = (W - pw) / 2;
      const enter = stepIdx === 0 ? easeOutCubic(pop(0.1, 0.7)) : 1;
      const py = 430 + (1 - enter) * 500;
      const bezel = 22;
      const sx = px + bezel, sy = py + bezel, sw = pw - bezel * 2, sh = ph - bezel * 2;
      ctx.save();
      ctx.globalAlpha = clamp01(enter * 1.5);
      // Telefon gövdesi
      drawRoundedRect(ctx, px, py, pw, ph, 84);
      ctx.fillStyle = '#0b0f19';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 60;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(148,163,184,0.45)';
      ctx.stroke();
      // Ekran
      ctx.save();
      drawRoundedRect(ctx, sx, sy, sw, sh, 64);
      ctx.fillStyle = '#f1f5f9';
      ctx.fill();
      ctx.clip();
      const shots = scene.shots || [];
      const n = shots.length;
      const slot = sceneDur / n;
      const si = Math.min(n - 1, Math.floor(sec / slot));
      const drawShot = (shot, local, alpha) => {
        const img = imgs[shot.img];
        if (!img || alpha <= 0) return;
        const e = easeInOutQuad(clamp01(local));
        const z = (shot.z0 ?? 1) + ((shot.z1 ?? 1) - (shot.z0 ?? 1)) * e;
        const k = (sw / SCREEN_CSS_W) * z;
        const viewW = SCREEN_CSS_W / z;
        const viewH = sh / k;
        const imgCssH = (img.naturalHeight || img.height) / SCREEN_DPR;
        const cx = shot.cx ?? (shot.hl ? shot.hl[0] + shot.hl[2] / 2 : SCREEN_CSS_W / 2);
        const left = Math.max(0, Math.min(SCREEN_CSS_W - viewW, cx - viewW / 2));
        // overscroll: sayfanın en altındaki öğe altyazının altında kalmasın diye ekranın ortasına kadar kaydırılabilir
        const maxTop = imgCssH - viewH * (shot.overscroll ? 0.5 : 1);
        const top = Math.max(0, Math.min(maxTop, shot.top0 + (shot.top1 - shot.top0) * e));
        ctx.save();
        ctx.globalAlpha *= alpha;
        ctx.drawImage(img, left * SCREEN_DPR, top * SCREEN_DPR, viewW * SCREEN_DPR, viewH * SCREEN_DPR, sx, sy, sw, sh);
        if (shot.bar && imgs.scr_bar) {
          const bar = imgs.scr_bar;
          const bh = (bar.naturalHeight / bar.naturalWidth) * sw;
          ctx.drawImage(bar, sx, sy + sh - bh, sw, bh);
        }
        if (shot.hl && local > 0.12) {
          const hp = easeOutCubic(clamp01((local - 0.12) / 0.2));
          const pulse = 0.5 + 0.5 * Math.sin(sec * 6);
          const [hx, hy, hw, hh] = shot.hl;
          ctx.globalAlpha *= hp;
          drawRoundedRect(ctx, sx + (hx - left) * k - 6, sy + (hy - top) * k - 6, hw * k + 12, hh * k + 12, 22);
          ctx.lineWidth = 7;
          ctx.strokeStyle = accent;
          ctx.shadowColor = accent;
          ctx.shadowBlur = 18 + 18 * pulse;
          ctx.stroke();
        }
        ctx.restore();
      };
      const local = (sec - si * slot) / slot;
      drawShot(shots[si], local, 1);
      // Bir sonraki ekrana yumuşak geçiş (son 0,3 sn)
      const fadeLen = Math.min(0.3, slot * 0.25);
      if (si < n - 1 && sec > (si + 1) * slot - fadeLen) {
        drawShot(shots[si + 1], 0, (sec - ((si + 1) * slot - fadeLen)) / fadeLen);
      }
      ctx.restore();
      // Kamera / hoparlör çentiği
      drawRoundedRect(ctx, W / 2 - 70, sy + 18, 140, 34, 17);
      ctx.fillStyle = '#0b0f19';
      ctx.fill();
      ctx.restore();

      // Aktif shot için altyazı üstü sinematik özellik rozeti (shot.tag)
      const activeTag = shots[si]?.tag;
      if (activeTag) {
        const tagP = easeOutCubic(clamp01(local / 0.25));
        ctx.save();
        ctx.globalAlpha = tagP;
        fitCineFont(ctx, activeTag, 800, 33, W - 160, 22);
        const tw = Math.min(W - 110, ctx.measureText(activeTag).width + 64);
        const ty = 1458 + (1 - tagP) * 24;
        drawRoundedRect(ctx, (W - tw) / 2, ty, tw, 66, 33);
        ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
        ctx.shadowColor = 'rgba(0,0,0,0.55)';
        ctx.shadowBlur = 24;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 3;
        ctx.strokeStyle = accent;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(activeTag, W / 2, ty + 44);
        ctx.restore();
      }
    } else if (scene.type === 'endcard') {
      // KAPANIŞ (son ~2 sn): ERC Samsun logosu + çağrı
      const plaza = imgs.erc_plaza;
      if (plaza) {
        ctx.save();
        ctx.filter = 'blur(10px)';
        drawCoverImage(ctx, plaza, -40, -40, W + 80, H + 80, 1.06 + 0.04 * lt, 0.5, 0.5);
        ctx.filter = 'none';
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(5,10,21,0.78)';
      ctx.fillRect(0, 0, W, H);
      if (scene.ribbon) {
        const rbP = easeOutCubic(pop(0.05, 0.45));
        ctx.save();
        ctx.globalAlpha = rbP;
        fitCineFont(ctx, scene.ribbon, 900, 28, W - 160, 20);
        const rw = ctx.measureText(scene.ribbon).width + 62;
        drawRoundedRect(ctx, (W - rw) / 2, 240, rw, 54, 27);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#fbbf24';
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde68a';
        ctx.fillText(scene.ribbon, W / 2, 276);
        ctx.restore();
      }
      const lp = easeOutBack(pop(0.05, 0.6));
      const erc = imgs.logo_erc;
      if (erc) {
        const lw = 640;
        const lh = (erc.naturalHeight / erc.naturalWidth) * lw;
        ctx.save();
        ctx.globalAlpha = clamp01(lp * 1.5);
        ctx.translate(W / 2, 470);
        ctx.scale(0.7 + 0.3 * lp, 0.7 + 0.3 * lp);
        ctx.drawImage(erc, -lw / 2, -lh / 2, lw, lh);
        ctx.restore();
      }
      const iv = imgs.logo_iveco;
      if (iv) {
        const ih = 62;
        const iw = (iv.naturalWidth / iv.naturalHeight) * ih;
        ctx.save();
        ctx.globalAlpha = pop(0.3, 0.5);
        ctx.drawImage(iv, (W - iw) / 2, 690, iw, ih);
        ctx.restore();
      }
      drawPopText(ctx, scene.h, W / 2, 940, { size: 130, maxW: W - 120, color: accent, progress: pop(0.45, 0.55) });
      const subP = pop(0.75, 0.45);
      if (subP > 0) {
        ctx.save();
        ctx.globalAlpha = subP;
        ctx.textAlign = 'center';
        fitCineFont(ctx, scene.sub, 700, 50, W - 160);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(scene.sub, W / 2, 1030);
        ctx.restore();
      }
      const ctaP = easeOutCubic(pop(0.9, 0.45));
      if (ctaP > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(sec * 5);
        const bw = W - 220, bh = 150, by = 1110 + (1 - ctaP) * 60;
        ctx.save();
        ctx.globalAlpha = ctaP;
        drawRoundedRect(ctx, (W - bw) / 2, by, bw, bh, 75);
        ctx.fillStyle = '#25d366';
        ctx.shadowColor = `rgba(37,211,102,${0.4 + 0.3 * pulse})`;
        ctx.shadowBlur = 30 + 30 * pulse;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.textAlign = 'center';
        const btnLabel = scene.ctaText || 'Linke dokunun';
        fitCineFont(ctx, btnLabel, 900, 62, bw - 80);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(btnLabel, W / 2, by + 96);
        setCineFont(ctx, 700, 42);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(`${SALES_REP.name} • ${SALES_REP.phone}`, W / 2, by + bh + 80);
        ctx.restore();
      }
    } else if (scene.type === 'list') {
      // LİSTE: modeller / bankalar / adımlar; sırayla belirir, aktif satır vurgulanır
      const glow = ctx.createRadialGradient(W / 2, 300, 40, W / 2, 300, 700);
      glow.addColorStop(0, step.accentBg || 'rgba(56,189,248,0.25)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, 1100);
      const rows = scene.rows || [];
      const n = rows.length;
      const gap = 22;
      const rowH = Math.min(190, Math.floor((1540 - 480 - gap * (n - 1)) / n));
      // Az satırlı listelerde blok altyazıya kadar boş kalmasın: başlık + satırları aşağı kaydır
      const listShift = Math.min(220, Math.max(0, (1540 - 480 - (n * rowH + (n - 1) * gap)) / 2));
      ctx.save(); // kaydırma sadece liste içeriğine uygulanır
      ctx.translate(0, listShift);
      drawPopText(ctx, scene.h1, W / 2, 300, { size: 104, progress: pop(0.05) });
      drawPopText(ctx, scene.h2, W / 2, 410, { size: 92, color: accent, progress: pop(0.3) });
      const activeRow = Math.min(n - 1, Math.floor(clamp01((sec - 0.9) / (sceneDur - 1.4)) * n));
      rows.forEach((r, i) => {
        const p = easeOutCubic(pop(0.55 + i * 0.22, 0.45));
        if (p <= 0) return;
        const ry = 480 + i * (rowH + gap);
        const isActive = i === activeRow && sec > 0.9;
        ctx.save();
        ctx.globalAlpha = p;
        ctx.translate((1 - p) * 120, 0);
        drawRoundedRect(ctx, 70, ry, W - 140, rowH, 30);
        ctx.fillStyle = isActive ? 'rgba(30,41,59,0.98)' : 'rgba(15,23,42,0.92)';
        ctx.fill();
        ctx.lineWidth = isActive ? 5 : 2;
        ctx.strokeStyle = isActive ? accent : 'rgba(148,163,184,0.3)';
        ctx.stroke();

        let textX = 110;
        const thumbH = rowH - 40;
        if (r.photo && imgs[r.photo]) {
          const thumbW = Math.round(thumbH * 1.45);
          drawRoundedRect(ctx, 95, ry + 20, thumbW, thumbH, 18);
          ctx.fillStyle = '#ffffff';
          ctx.fill();
          ctx.save();
          ctx.clip();
          const img = imgs[r.photo];
          const iw = img.naturalWidth || img.width;
          const ih = img.naturalHeight || img.height;
          const s = Math.min((thumbW - 12) / iw, (thumbH - 12) / ih);
          ctx.drawImage(img, 95 + (thumbW - iw * s) / 2, ry + 20 + (thumbH - ih * s) / 2, iw * s, ih * s);
          ctx.restore();
          textX = 95 + thumbW + 30;
        } else if (r.icon) {
          ctx.textAlign = 'center';
          ctx.font = `${Math.round(rowH * 0.42)}px "Segoe UI Emoji", ${CINE_FONT}`;
          ctx.fillStyle = '#ffffff';
          ctx.fillText(r.icon, 150, ry + rowH / 2 + rowH * 0.15);
          textX = 210;
        }
        const avail = W - 110 - textX;
        ctx.textAlign = 'left';
        fitCineFont(ctx, r.title, 800, Math.min(48, Math.round(rowH * 0.3)), avail);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(r.title, textX, ry + rowH * 0.44);
        fitCineFont(ctx, r.value, 900, Math.min(56, Math.round(rowH * 0.32)), avail);
        ctx.fillStyle = isActive ? accent : '#4ade80';
        ctx.fillText(r.value, textX, ry + rowH * 0.82);
        ctx.restore();
      });
      ctx.restore();
    } else {
      // KAPANIŞ KARTI: yüz + isim + "<KELİME> yazıp yanıtla"
      const img = imgs[scene.photo];
      if (img) {
        ctx.save();
        ctx.filter = 'blur(14px)';
        drawCoverImage(ctx, img, -40, -40, W + 80, H + 80, 1.08, 0.5, 0.5);
        ctx.filter = 'none';
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(5,10,21,0.8)';
      ctx.fillRect(0, 0, W, H);

      const avP = easeOutBack(pop(0.05, 0.6));
      ctx.save();
      ctx.translate(W / 2, 350);
      ctx.scale(0.5 + 0.5 * avP, 0.5 + 0.5 * avP);
      ctx.globalAlpha = clamp01(avP * 1.5);
      ctx.beginPath();
      ctx.arc(0, 0, 140, 0, Math.PI * 2);
      ctx.closePath();
      const rep = imgs.sales_rep_photo;
      if (rep) {
        ctx.save();
        ctx.clip();
        drawCoverImage(ctx, rep, -140, -140, 280, 280, 1, 0.5, 0.35);
        ctx.restore();
      } else {
        const g = ctx.createLinearGradient(-140, -140, 140, 140);
        g.addColorStop(0, '#0ea5e9');
        g.addColorStop(1, '#1d4ed8');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.textAlign = 'center';
        setCineFont(ctx, 900, 120);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(SALES_REP.initials, 0, 42);
      }
      ctx.beginPath();
      ctx.arc(0, 0, 146, 0, Math.PI * 2);
      ctx.lineWidth = 10;
      ctx.strokeStyle = accent;
      ctx.stroke();
      ctx.restore();

      const infoP = pop(0.35, 0.5);
      ctx.save();
      ctx.globalAlpha = infoP;
      ctx.textAlign = 'center';
      fitCineFont(ctx, SALES_REP.name, 900, 72, W - 140);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(SALES_REP.name, W / 2, 590);
      fitCineFont(ctx, SALES_REP.title, 700, 40, W - 140);
      ctx.fillStyle = '#93c5fd';
      ctx.fillText(SALES_REP.title, W / 2, 650);
      setCineFont(ctx, 800, 54);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${SALES_REP.phone}`, W / 2, 735);
      ctx.restore();

      const ctaP = easeOutCubic(pop(0.7, 0.5));
      const pulse = 0.5 + 0.5 * Math.sin(sec * 5);
      const cx = 70, cy = 800, cwid = W - 140, ch = 560;
      ctx.save();
      ctx.globalAlpha = ctaP;
      ctx.translate(0, (1 - ctaP) * 80);
      drawRoundedRect(ctx, cx, cy, cwid, ch, 44);
      ctx.fillStyle = 'rgba(17,24,39,0.95)';
      ctx.shadowColor = `rgba(250,204,21,${0.35 + 0.35 * pulse})`;
      ctx.shadowBlur = 30 + 30 * pulse;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#facc15';
      ctx.stroke();
      ctx.textAlign = 'center';
      setCineFont(ctx, 800, 60);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(scene.byLink ? 'Hemen aşağıdaki' : 'Bu duruma', W / 2, cy + 175);
      ctx.restore();
      drawPopText(ctx, scene.byLink ? 'linke dokunun' : `“${scene.keyword}” yazın`, W / 2, cy + 320 + (1 - ctaP) * 80, { size: 124, maxW: cwid - 100, color: '#facc15', progress: pop(1.0, 0.6) });
      const subP = pop(1.4, 0.5);
      if (subP > 0) {
        ctx.save();
        ctx.globalAlpha = subP;
        ctx.textAlign = 'center';
        fitCineFont(ctx, scene.sub, 700, 50, cwid - 80);
        ctx.fillStyle = '#e5e7eb';
        ctx.fillText(scene.sub, W / 2, cy + 420);
        ctx.restore();
      }
      const linkP = pop(2.0, 0.5);
      if (linkP > 0) {
        ctx.save();
        ctx.globalAlpha = linkP;
        ctx.textAlign = 'center';
        setCineFont(ctx, 700, 44);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(scene.byLink ? `veya bu duruma “${scene.keyword}” yazın` : 'veya alttaki linke dokunun', W / 2, 1440);
        ctx.restore();
      }
    }

    // Sahne geçişi: kısa karartma ile yumuşak giriş
    if (sec < 0.22 && stepIdx > 0) {
      ctx.fillStyle = `rgba(0,0,0,${1 - sec / 0.22})`;
      ctx.fillRect(0, 0, W, H);
    }

    // Üst marka bandı + WhatsApp durum ilerleme çubukları
    const logo = imgs.logo_iveco;
    const fullBleed = scene.type === 'close' || scene.type === 'endcard';
    if (logo && !fullBleed) {
      const lh = 40;
      const lw = (logo.naturalWidth / logo.naturalHeight) * lh;
      ctx.drawImage(logo, 50, 84, lw, lh);
    }
    if (!fullBleed) {
      ctx.textAlign = 'right';
      setCineFont(ctx, 800, 30);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillText('ERC Samsun', W - 50, 116);
    }
    const barGap = 14;
    const barW = (W - 100 - barGap * 3) / 4;
    for (let i = 0; i < 4; i++) {
      const bx = 50 + i * (barW + barGap);
      drawRoundedRect(ctx, bx, 42, barW, 10, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fill();
      const fill = i < stepIdx ? 1 : i === stepIdx ? lt : 0;
      if (fill > 0) {
        drawRoundedRect(ctx, bx, 42, barW * fill, 10, 5);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
    }

    drawKaraokeCaption(ctx, step.voiceover, sec, step.wordTimes, accent);
    ctx.restore();
    ctx.textAlign = 'left';
  };

  const renderFrame = (ctx, tSec, activeScenario = currentScenario) => renderCinematicFrame(ctx, tSec, activeScenario);

  // ── WEB AUDIO API: GERÇEK TÜRKÇE ERKEK SPİKER (AHMET NEURAL) & FON MÜZİĞİ ──
  const getAudioContext = () => {
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  };

  // MP3 başındaki ve sonundaki boş sessizlikleri temizle (böylece hız artırmaya gerek kalmaz, 1.0x doğal erkek sesi korunur)
  const trimAudioBufferSilence = (ctx, buffer) => {
    try {
      const raw = buffer.getChannelData(0);
      const len = raw.length;
      const threshold = 0.008;
      let startSample = 0;
      let endSample = len - 1;

      while (startSample < len && Math.abs(raw[startSample]) < threshold) {
        startSample++;
      }
      while (endSample > startSample && Math.abs(raw[endSample]) < threshold) {
        endSample--;
      }

      const padSamples = Math.floor(buffer.sampleRate * 0.04);
      startSample = Math.max(0, startSample - padSamples);
      endSample = Math.min(len - 1, endSample + padSamples);

      const trimmedLen = endSample - startSample + 1;
      if (trimmedLen <= 0 || trimmedLen >= len * 0.96) return buffer;

      const trimmed = ctx.createBuffer(buffer.numberOfChannels, trimmedLen, buffer.sampleRate);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const srcData = buffer.getChannelData(ch);
        const dstData = trimmed.getChannelData(ch);
        dstData.set(srcData.subarray(startSample, endSample + 1));
      }
      return trimmed;
    } catch (_) {
      return buffer;
    }
  };

  const loadStepAudioBuffer = async (audioUrl) => {
    if (!audioUrl) return null;
    const cacheKey = `${audioUrl}?v=ahmet_v10`;
    if (audioBufferCacheRef.current[cacheKey]) {
      return audioBufferCacheRef.current[cacheKey];
    }
    try {
      const ctx = getAudioContext();
      const res = await fetch(cacheKey, { cache: 'reload' });
      if (!res.ok) return null;
      const arrBuf = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrBuf);
      const trimmed = trimAudioBufferSilence(ctx, decoded);
      audioBufferCacheRef.current[cacheKey] = trimmed;
      return trimmed;
    } catch (err) {
      console.warn('Voiceover yüklenemedi:', audioUrl, err);
      return null;
    }
  };

  // Seçili senaryonun 4 sahne sesini önceden belleğe yükle
  useEffect(() => {
    if (!isOpen) return;
    currentScenario.steps.forEach((st) => {
      if (st.audioUrl) loadStepAudioBuffer(st.audioUrl);
    });
  }, [isOpen, scenarioIdx]);

  // Modal kapanınca aktif sesleri durdur
  useEffect(() => {
    if (!isOpen && activePreviewSourceRef.current) {
      try {
        activePreviewSourceRef.current.stop();
      } catch (_) {}
      activePreviewSourceRef.current = null;
      setLiveAudioPreview(false);
    }
  }, [isOpen]);

  // Tek bir sahnenin gerçek erkek spiker sesini (tr-TR-AhmetNeural) 1.0x doğal hız ve tok bariton tonla çal
  const scheduleVoiceClip = (ctx, destination, buffer, startAtTime, mode = voiceMode) => {
    if (!buffer || mode === 'muted') return null;
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    // ASLA playbackRate > 1.0 yapmıyoruz. 1.00x doğal hızda çalar ki ses kesinlikle incelmesin.
    source.playbackRate.setValueAtTime(1.0, startAtTime);

    if (mode === 'male_baritone') {
      // Ekstra tok radyo spikeri isteyenler için hafif derin bariton (-95 cent)
      source.detune.setValueAtTime(-95, startAtTime);
    } else {
      // Doğal Ahmet Neural Erkek Sesi (0 detune)
      source.detune.setValueAtTime(0, startAtTime);
    }

    // Stüdyo EQ filtresi (tok göğüs sesi + net diksiyon)
    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = 'lowshelf';
    bassFilter.frequency.setValueAtTime(145, startAtTime);
    bassFilter.gain.setValueAtTime(mode === 'male_baritone' ? 5.0 : 3.0, startAtTime);

    const presenceFilter = ctx.createBiquadFilter();
    presenceFilter.type = 'peaking';
    presenceFilter.frequency.setValueAtTime(2800, startAtTime);
    presenceFilter.Q.setValueAtTime(1.0, startAtTime);
    presenceFilter.gain.setValueAtTime(2.2, startAtTime);

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(1.1, startAtTime);

    source.connect(bassFilter);
    bassFilter.connect(presenceFilter);
    presenceFilter.connect(voiceGain);
    voiceGain.connect(destination);

    source.start(startAtTime);
    return source;
  };

  // Sahne geçişlerinde hafif modern kurumsal chime + arka plan ritmi
  const scheduleTransitionChime = (ctx, destination, startAtTime, stepIdx = 0) => {
    if (!bgMusicEnabled) return;
    const freqs = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    const f1 = freqs[stepIdx % freqs.length];
    const f2 = f1 * 1.25;

    [f1, f2].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAtTime + i * 0.055);

      gain.gain.setValueAtTime(0.0001, startAtTime + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.04, startAtTime + i * 0.055 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAtTime + i * 0.055 + 0.42);

      osc.connect(gain);
      gain.connect(destination);
      osc.start(startAtTime + i * 0.055);
      osc.stop(startAtTime + i * 0.055 + 0.45);
    });
  };

  const scheduleCorporateBackgroundBed = (ctx, destination, startAtTime, timeline) => {
    if (!bgMusicEnabled) return [];
    const nodes = [];
    // 4 sahne için sıcak kurumsal akor yürüyüşü (Am9 -> Fmaj7 -> Cmaj7 -> G6)
    const chords = [
      [110.0, 164.81, 220.0, 261.63],
      [87.31, 130.81, 174.61, 220.0],
      [130.81, 196.0, 246.94, 329.63],
      [98.0, 146.83, 196.0, 246.94]
    ];

    for (let s = 0; s < 4; s++) {
      const sceneStart = startAtTime + timeline.starts[s];
      const sceneDur = timeline.durs[s];
      scheduleTransitionChime(ctx, destination, sceneStart + 0.02, s);

      const chord = chords[s];
      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, sceneStart);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(520, sceneStart);

        gain.gain.setValueAtTime(0.0001, sceneStart);
        gain.gain.linearRampToValueAtTime(0.015, sceneStart + 0.35);
        gain.gain.setValueAtTime(0.013, sceneStart + sceneDur - 0.5);
        gain.gain.linearRampToValueAtTime(0.0001, sceneStart + sceneDur - 0.02);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(destination);

        osc.start(sceneStart);
        osc.stop(sceneStart + sceneDur);
        nodes.push(osc);
      });

      // Hafif kurumsal tempo nabzı
      for (let beat = 0; beat < Math.floor(sceneDur); beat++) {
        const bTime = sceneStart + beat * 1.0;
        if (bTime >= startAtTime + timeline.total) break;
        const pulseOsc = ctx.createOscillator();
        const pulseGain = ctx.createGain();
        pulseOsc.type = 'sine';
        pulseOsc.frequency.setValueAtTime(110, bTime);
        pulseOsc.frequency.exponentialRampToValueAtTime(52, bTime + 0.14);

        pulseGain.gain.setValueAtTime(0.0001, bTime);
        pulseGain.gain.linearRampToValueAtTime(0.03, bTime + 0.015);
        pulseGain.gain.exponentialRampToValueAtTime(0.0001, bTime + 0.18);

        pulseOsc.connect(pulseGain);
        pulseGain.connect(destination);
        pulseOsc.start(bTime);
        pulseOsc.stop(bTime + 0.2);
        nodes.push(pulseOsc);
      }
    }
    return nodes;
  };

  // Tek bir sahneyi canlı önizlemede seslendir
  const previewTokenRef = useRef(0);
  const playSingleStepPreview = async (stepIdx, overrideMode = voiceMode) => {
    const myToken = ++previewTokenRef.current;
    try {
      const ctx = getAudioContext();
      if (activePreviewSourceRef.current) {
        try {
          activePreviewSourceRef.current.stop();
        } catch (_) {}
        activePreviewSourceRef.current = null;
      }
      const st = currentScenario.steps[stepIdx];
      if (!st) return;
      scheduleTransitionChime(ctx, ctx.destination, ctx.currentTime + 0.01, stepIdx);
      if (overrideMode !== 'muted' && st.audioUrl) {
        const buf = await loadStepAudioBuffer(st.audioUrl);
        // Yükleme sırasında başka sahneye geçildiyse bu sesi ÇALMA (üst üste binme kalkanı)
        if (myToken !== previewTokenRef.current) return;
        if (activePreviewSourceRef.current) {
          try { activePreviewSourceRef.current.stop(); } catch (_) {}
        }
        if (buf) {
          const startAt = ctx.currentTime + 0.06;
          const src = scheduleVoiceClip(ctx, ctx.destination, buf, startAt, overrideMode);
          if (src) {
            try { src.stop(startAt + currentScenario.timeline.durs[stepIdx] - 0.12); } catch (_) {}
          }
          activePreviewSourceRef.current = src;
        }
      }
    } catch (e) {
      console.warn('Önizleme sesi çalınamadı:', e);
    }
  };

  // Canlı Önizleme Döngüsü
  useEffect(() => {
    if (!isOpen || isRecording) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    if (!isPlaying) {
      renderFrame(ctx, currentTime, currentScenario);
      return;
    }

    startTimeRef.current = performance.now() - currentTime * 1000;

    const tick = (now) => {
      const elapsedSec = ((now - startTimeRef.current) / 1000) % currentScenario.timeline.total;
      const stepNow = locateScene(currentScenario.timeline, elapsedSec).idx;
      if (liveAudioPreview && stepNow !== lastSpokenStepRef.current) {
        lastSpokenStepRef.current = stepNow;
        playSingleStepPreview(stepNow);
      }
      setCurrentTime(elapsedSec);
      renderFrame(ctx, elapsedSec, currentScenario);
      animFrameRef.current = requestAnimationFrame(tick);
    };

    animFrameRef.current = requestAnimationFrame(tick);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isOpen, isPlaying, isRecording, scenarioIdx, liveAudioPreview, voiceMode, bgMusicEnabled]);

  // Tek Tuşla Yapay Zeka Erkek Spiker Seslendirmeli Video Kaydet & İndir
  const handleDownloadVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;

    if (typeof canvas.captureStream !== 'function' || typeof window.MediaRecorder === 'undefined') {
      toast.error('Tarayıcınız doğrudan video kaydını desteklemiyor, 4 sahneyi resim olarak indir butonunu kullanabilirsiniz.');
      return;
    }

    if (activePreviewSourceRef.current) {
      try {
        activePreviewSourceRef.current.stop();
      } catch (_) {}
      activePreviewSourceRef.current = null;
    }

    setIsPlaying(false);
    setIsRecording(true);
    setRecordProgress(0);

    const ctx = canvas.getContext('2d');
    const { timeline } = currentScenario;
    const videoStream = canvas.captureStream(FPS);

    // Web Audio API üzerinden Ahmet Neural Erkek Spiker + Kurumsal Fon Müziği kanalını hazırla
    let combinedStream = videoStream;
    let scheduledNodes = [];
    const includeAudio = voiceMode !== 'muted' || bgMusicEnabled;

    if (includeAudio) {
      try {
        const audioCtx = getAudioContext();
        const audioDest = audioCtx.createMediaStreamDestination();

        // Kayıt sırasında kullanıcının da duyması için monitör çıkışı
        const monitorGain = audioCtx.createGain();
        monitorGain.gain.value = 0.55;
        monitorGain.connect(audioCtx.destination);

        const masterMix = audioCtx.createGain();
        masterMix.gain.value = 1.0;
        masterMix.connect(audioDest);
        masterMix.connect(monitorGain);

        // 4 sahnenin ses dosyalarını belleğe hazırla
        const stepBuffers = await Promise.all(
          currentScenario.steps.map(st => (voiceMode !== 'muted' ? loadStepAudioBuffer(st.audioUrl) : Promise.resolve(null)))
        );

        const baseAudioTime = audioCtx.currentTime + 0.08;
        if (bgMusicEnabled) {
          const bgNodes = scheduleCorporateBackgroundBed(audioCtx, masterMix, baseAudioTime, timeline);
          scheduledNodes.push(...bgNodes);
        }

        stepBuffers.forEach((buf, idx) => {
          if (buf && voiceMode !== 'muted') {
            const clipStart = baseAudioTime + timeline.starts[idx] + 0.08;
            const srcNode = scheduleVoiceClip(audioCtx, masterMix, buf, clipStart, voiceMode);
            if (srcNode) {
              // Sahne bitince sesi kes: bir sonraki sahnenin sesiyle ASLA üst üste binmesin
              try { srcNode.stop(baseAudioTime + timeline.starts[idx] + timeline.durs[idx] - 0.05); } catch (_) {}
              scheduledNodes.push(srcNode);
            }
          }
        });

        const audioTracks = audioDest.stream.getAudioTracks();
        if (audioTracks.length > 0) {
          combinedStream = new MediaStream([...videoStream.getVideoTracks(), ...audioTracks]);
        }
      } catch (audioErr) {
        console.warn('Ses kanalı birleştirilemedi, sadece görüntü kaydediliyor:', audioErr);
      }
    }

    const mimeTypes = [
      'video/mp4;codecs=avc1,mp4a.40.2',
      'video/mp4;codecs=avc1',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    const selectedMime = mimeTypes.find(m => window.MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const ext = selectedMime.includes('mp4') ? 'mp4' : 'webm';

    const chunks = [];
    const recorder = new window.MediaRecorder(combinedStream, {
      mimeType: selectedMime,
      videoBitsPerSecond: 6000000
    });

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      scheduledNodes.forEach(n => {
        try {
          n.stop();
        } catch (_) {}
      });
      const blob = new Blob(chunks, { type: selectedMime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const audioTag = voiceMode === 'muted' ? 'Sessiz' : 'Erkek_Spiker_Sesli';
      a.download = `IVECO_WA_Durum_${currentScenario.id}_${audioTag}_${new Date().toISOString().slice(0, 10)}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setIsRecording(false);
      setIsPlaying(true);
      toast.success(`"${currentScenario.shortTitle}" (${voiceMode === 'muted' ? 'sessiz' : 'spiker sesli'}) videosu indirildi`);
    };

    recorder.start();

    // Gerçek zamanlı saat ile görüntü ve sesi milisaniyesi milisaniyesine senkronize kaydet
    const startWallMs = performance.now();
    while (true) {
      const elapsedSec = (performance.now() - startWallMs) / 1000;
      if (elapsedSec >= timeline.total) break;
      renderFrame(ctx, elapsedSec, currentScenario);
      setCurrentTime(elapsedSec);
      setRecordProgress(Math.min(99, Math.round((elapsedSec / timeline.total) * 100)));
      await new Promise(r => setTimeout(r, 1000 / FPS));
    }

    renderFrame(ctx, timeline.total - 0.01, currentScenario);
    setRecordProgress(100);
    recorder.stop();
  };

  // Seçili Senaryonun 4 Adımını Görsel Olarak İndir
  const handleDownload4Slides = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const { starts, durs } = currentScenario.timeline;
    const sampleTimes = starts.map((t, i) => t + Math.min(4.4, durs[i] * 0.8));

    sampleTimes.forEach((t, idx) => {
      renderFrame(ctx, t, currentScenario);
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `IVECO_WA_${currentScenario.id}_Adim_${idx + 1}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });

    renderFrame(ctx, currentTime, currentScenario);
    toast.success(`"${currentScenario.shortTitle}" için 4 HD görsel indirildi`);
  };

  const handleCopyCaption = () => {
    navigator.clipboard.writeText(currentScenario.caption);
    setCopiedCaption(true);
    toast.success('Seçili senaryonun WhatsApp durum metni ve takip linki kopyalandı');
    setTimeout(() => setCopiedCaption(false), 3000);
  };

  if (!isOpen) return null;

  const activeStepIdx = locateScene(currentScenario.timeline, currentTime).idx;

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(5, 10, 22, 0.86)',
      backdropFilter: 'blur(8px)',
      zIndex: 9999,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '16px'
    }}>
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        maxWidth: '1120px',
        width: '100%',
        maxHeight: '95vh',
        overflowY: 'auto',
        padding: '20px 24px',
        boxShadow: '0 24px 60px rgba(0,0,0,0.65)'
      }}>
        {/* Üst Başlık */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              background: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
              color: '#fff',
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <FiVideo size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 800 }}>
                {isAdMode ? `Reklam videoları • ${scenarios.length} hazır video (15 sn)` : `WhatsApp durum videoları • ${scenarios.length} hazır video (sesli ve hareketli)`}
              </h2>
              <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--text-secondary)' }}>
                {isAdMode ? 'Canlı sistemin gerçek ekranları, Ahmet AI erkek spiker sesi, Reels ve WhatsApp Durum için takip linki' : 'Güncel fiyat ve KDV örnekleri, gerçek IVECO araç fotoğrafları, Ahmet AI erkek spiker sesi ve takip linki'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-secondary)',
              borderRadius: '8px',
              padding: '7px',
              cursor: 'pointer'
            }}
          >
            <FiX size={18} />
          </button>
        </div>

        {/* ── VİDEO KATEGORİ SEKMELERİ + KOMPAKT SENARYO SEÇİCİ ─────────────── */}
        {(() => {
          const CATS = [
            { id: 'reklam', label: 'Reklam 15 sn', hint: 'Gerçek sistem ekranlarıyla 15 saniyelik Reels / Durum reklamı', color: '#60a5fa' },
            { id: 'promo', label: 'Sistem tanıtımı', hint: 'Müşteriyi sisteme çeken hareketli tanıtımlar', color: '#34d399' },
            { id: 'guide', label: 'Kullanım kılavuzu', hint: 'Ekranı nasıl kullanacağını gösteren kısa rehber', color: '#38bdf8' },
            { id: 'campaign', label: 'Kampanya ve fiyat', hint: 'Takas, KDV, Euro, şantiye ve fiyat odaklı', color: '#fbbf24' },
          ];
          const catOf = (sc) => (sc.category === 'reklam' ? 'reklam' : sc.category === 'promo' ? 'promo' : (sc.id === 'kilavuz' || sc.id === 'coktan_secmeli') ? 'guide' : 'campaign');
          const activeCat = catOf(currentScenario);
          const pickScenario = (idx) => {
            setScenarioIdx(idx);
            setCurrentTime(0);
            lastSpokenStepRef.current = -1;
            setIsPlaying(true);
            setCopiedCaption(false);
          };
          const activeCatObj = CATS.find((c) => c.id === activeCat) || CATS[0];
          return (
            <div style={{
              marginBottom: '16px',
              background: 'var(--bg-secondary)',
              padding: '10px',
              borderRadius: '12px',
              border: '1px solid var(--border-color)'
            }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
                {CATS.filter((c) => scenarios.some((sc) => catOf(sc) === c.id)).map((c) => {
                  const firstIdx = scenarios.findIndex((sc) => catOf(sc) === c.id);
                  const count = scenarios.filter((sc) => catOf(sc) === c.id).length;
                  const isActive = activeCat === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      disabled={isRecording}
                      onClick={() => { if (!isActive && firstIdx >= 0) pickScenario(firstIdx); }}
                      style={{
                        padding: '7px 12px',
                        borderRadius: '8px',
                        border: isActive ? `1.5px solid ${c.color}` : '1px solid var(--border-color)',
                        background: isActive ? 'rgba(255,255,255,0.08)' : 'transparent',
                        color: isActive ? c.color : 'var(--text-secondary)',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        cursor: isRecording ? 'wait' : 'pointer'
                      }}
                    >
                      {c.label} <span style={{ opacity: 0.7, fontWeight: 700 }}>({count})</span>
                    </button>
                  );
                })}
                <span style={{ alignSelf: 'center', fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: '4px' }}>
                  {activeCatObj.hint}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: '6px' }}>
                {scenarios.map((sc, idx) => {
                  if (catOf(sc) !== activeCat) return null;
                  const isSelected = scenarioIdx === idx;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      disabled={isRecording}
                      onClick={() => pickScenario(idx)}
                      style={{
                        background: isSelected ? 'rgba(16, 185, 129, 0.16)' : 'var(--bg-card)',
                        border: isSelected ? `1.5px solid ${activeCatObj.color}` : '1px solid var(--border-color)',
                        borderRadius: '8px',
                        padding: '8px 10px',
                        textAlign: 'left',
                        cursor: isRecording ? 'wait' : 'pointer',
                        fontSize: '0.8rem',
                        fontWeight: 800,
                        color: isSelected ? '#ffffff' : 'var(--text-primary)',
                        lineHeight: 1.3
                      }}
                    >
                      {sc.shortTitle}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* İçerik Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: (typeof window !== 'undefined' && window.innerWidth < 860) ? 'minmax(0, 1fr)' : 'minmax(290px, 330px) minmax(0, 1fr)',
          gap: '22px',
          alignItems: 'start'
        }}>
          {/* SOL: Canlı 9:16 Video Önizleme */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{
              position: 'relative',
              width: '305px',
              height: '542px',
              borderRadius: '20px',
              overflow: 'hidden',
              border: '2px solid rgba(16, 185, 129, 0.45)',
              boxShadow: '0 14px 35px rgba(0,0,0,0.45)',
              background: '#060b16'
            }}>
              <canvas
                ref={canvasRef}
                width={CANVAS_W}
                height={CANVAS_H}
                style={{ width: '100%', height: '100%', display: 'block' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '6px', marginTop: '10px', width: '100%', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setIsPlaying(p => !p)}
                disabled={isRecording}
                style={{
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                {isPlaying ? <FiPause size={13} /> : <FiPlay size={13} />}
                {isPlaying ? 'Duraklat' : 'Oynat'}
              </button>

              <button
                type="button"
                disabled={isRecording}
                onClick={() => {
                  const nextState = !liveAudioPreview;
                  setLiveAudioPreview(nextState);
                  if (nextState) {
                    if (voiceMode === 'muted') setVoiceMode('male_ahmet');
                    lastSpokenStepRef.current = -1;
                    setCurrentTime(0);
                    startTimeRef.current = performance.now();
                    setIsPlaying(true);
                    toast.success('Sesli önizleme açıldı. Tok erkek spiker (Ahmet AI) konuşuyor.');
                  } else if (activePreviewSourceRef.current) {
                    try {
                      activePreviewSourceRef.current.stop();
                    } catch (_) {}
                    activePreviewSourceRef.current = null;
                  }
                }}
                style={{
                  background: liveAudioPreview ? 'rgba(16, 185, 129, 0.22)' : 'var(--bg-secondary)',
                  color: liveAudioPreview ? '#34d399' : 'var(--text-primary)',
                  border: liveAudioPreview ? '1.5px solid #10b981' : '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '6px 10px',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                {liveAudioPreview ? <FiVolume2 size={14} /> : <FiVolumeX size={14} />}
                {liveAudioPreview ? 'Ses açık' : 'Sesli dinle'}
              </button>

              {[0, 1, 2, 3].map(idx => (
                <button
                  key={idx}
                  type="button"
                  disabled={isRecording}
                  onClick={() => {
                    const targetT = currentScenario.timeline.starts[idx] + 0.05;
                    setCurrentTime(targetT);
                    startTimeRef.current = performance.now() - targetT * 1000;
                    lastSpokenStepRef.current = idx;
                    setIsPlaying(true);
                    playSingleStepPreview(idx);
                  }}
                  style={{
                    background: activeStepIdx === idx ? 'var(--accent-blue)' : 'var(--bg-secondary)',
                    color: activeStepIdx === idx ? '#fff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    padding: '6px 8px',
                    fontSize: '0.73rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  S{idx + 1}
                </button>
              ))}
            </div>
          </div>

          {/* SAĞ: Yapay Zeka Ses Ayarları, Senaryo Akışı, Video İndirme & WhatsApp Alt Metni */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {/* YAPAY ZEKA SESLENDİRME & FON MÜZİĞİ SEÇİCİ */}
            <div style={{
              background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.1) 0%, rgba(59, 130, 246, 0.1) 100%)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: '12px',
              padding: '11px 14px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#34d399', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <FiVolume2 size={15} />
                  Spiker sesi:
                </span>

                {[
                  { id: 'male_ahmet', label: 'Doğal erkek spiker (Ahmet AI)' },
                  { id: 'male_baritone', label: 'Tok radyo spikeri (bariton)' },
                  { id: 'muted', label: 'Spiker kapalı' }
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isRecording}
                    onClick={() => {
                      setVoiceMode(opt.id);
                      if (opt.id !== 'muted') {
                        setTimeout(() => playSingleStepPreview(activeStepIdx, opt.id), 40);
                      }
                    }}
                    style={{
                      background: voiceMode === opt.id ? '#10b981' : 'var(--bg-card)',
                      color: voiceMode === opt.id ? '#052e16' : 'var(--text-secondary)',
                      border: voiceMode === opt.id ? '1px solid #34d399' : '1px solid var(--border-color)',
                      borderRadius: '7px',
                      padding: '5px 10px',
                      fontSize: '0.74rem',
                      fontWeight: 800,
                      cursor: 'pointer'
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={isRecording}
                onClick={() => setBgMusicEnabled(b => !b)}
                style={{
                  background: bgMusicEnabled ? 'rgba(59, 130, 246, 0.2)' : 'var(--bg-card)',
                  color: bgMusicEnabled ? '#60a5fa' : 'var(--text-muted)',
                  border: bgMusicEnabled ? '1px solid rgba(59, 130, 246, 0.5)' : '1px solid var(--border-color)',
                  borderRadius: '7px',
                  padding: '5px 10px',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <FiMusic size={13} />
                {bgMusicEnabled ? 'Fon müziği: açık' : 'Fon müziği: kapalı'}
              </button>
            </div>

            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '12px 15px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ fontSize: '0.83rem', fontWeight: 800, color: 'var(--text-heading)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <FiLayers style={{ color: '#10b981' }} />
                  {currentScenario.shortTitle}: 4 sahne ve spiker metni (dinlemek için sahneye tıklayın)
                </div>
                <span style={{ fontSize: '0.71rem', color: '#34d399', fontWeight: 700 }}>
                  Takip: {currentScenario.refCode}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {currentScenario.steps.map((st, idx) => (
                  <div
                    key={idx}
                    onClick={() => {
                      const targetT = currentScenario.timeline.starts[idx] + 0.05;
                      setCurrentTime(targetT);
                      startTimeRef.current = performance.now() - targetT * 1000;
                      lastSpokenStepRef.current = idx;
                      setIsPlaying(true);
                      playSingleStepPreview(idx);
                    }}
                    style={{
                      background: activeStepIdx === idx ? 'rgba(16, 185, 129, 0.12)' : 'var(--bg-card)',
                      border: activeStepIdx === idx ? `1px solid ${st.accent}` : '1px solid var(--border-color)',
                      borderRadius: '8px',
                      padding: '7px 11px',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.7rem', fontWeight: 800, color: st.accent }}>{st.badge}</span>
                      <span style={{ fontSize: '0.68rem', color: '#34d399', fontWeight: 700 }}>Dinle</span>
                    </div>
                    <div style={{ fontSize: '0.81rem', fontWeight: 700, color: 'var(--text-heading)' }}>{st.title}</div>
                    <div style={{ fontSize: '0.74rem', color: '#a7f3d0', fontStyle: 'italic', marginTop: '2px' }}>
                      "{st.voiceover}"
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* İndirme Butonları */}
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={handleDownloadVideo}
                disabled={isRecording}
                style={{
                  flex: 1,
                  minWidth: '250px',
                  background: isRecording
                    ? 'linear-gradient(135deg, #d97706 0%, #b45309 100%)'
                    : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '10px',
                  padding: '13px 18px',
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  cursor: isRecording ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 6px 20px rgba(16, 185, 129, 0.35)'
                }}
              >
                <FiDownload size={18} />
                {isRecording
                  ? `Sesli video kaydediliyor (%${recordProgress})...`
                  : `"${currentScenario.shortTitle}" (${voiceMode === 'muted' ? 'sessiz' : 'sesli'}) indir`}
              </button>

              <button
                type="button"
                onClick={handleDownload4Slides}
                disabled={isRecording}
                style={{
                  background: 'var(--bg-secondary)',
                  color: '#60a5fa',
                  border: '1px solid rgba(59, 130, 246, 0.4)',
                  borderRadius: '10px',
                  padding: '13px 15px',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '7px'
                }}
              >
                <FiImage size={16} />
                4 sahneyi resim olarak indir (PNG)
              </button>
            </div>

            {/* Seçili Senaryonun WhatsApp Durum Alt Açıklaması (Android Uyumlu Kısa Format) */}
            <div style={{
              background: 'var(--bg-secondary)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: '12px',
              padding: '13px 16px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ fontSize: '0.79rem', fontWeight: 800, color: '#34d399', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <FiSmartphone size={14} />
                    Android ve iPhone uyumlu kısa durum metni ve link:
                  </span>
                  <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                    ✓ {currentScenario.caption.length} / 180 karakter. Android'de "...devamını oku" çıkmaz ve önizleme kartı kaybolmaz
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={handleCopyCaption}
                    style={{
                      background: copiedCaption ? '#10b981' : 'var(--accent-blue)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '6px 12px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    {copiedCaption ? <FiCheck size={13} /> : <FiCopy size={13} />}
                    {copiedCaption ? 'Kopyalandı' : 'Kısa metin ve linki kopyala'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(currentScenario.onlyLink);
                      toast.success('Takip linki kopyalandı');
                    }}
                    style={{
                      background: 'var(--bg-card)',
                      color: '#34d399',
                      border: '1px solid rgba(16, 185, 129, 0.45)',
                      borderRadius: '6px',
                      padding: '6px 11px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <FiCopy size={12} />
                    Sadece linki kopyala
                  </button>
                </div>
              </div>
              <pre style={{
                margin: 0,
                fontSize: '0.79rem',
                color: 'var(--text-primary)',
                whiteSpace: 'pre-wrap',
                fontFamily: 'inherit',
                background: 'var(--bg-card)',
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                lineHeight: 1.45
              }}>
                {currentScenario.caption}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
