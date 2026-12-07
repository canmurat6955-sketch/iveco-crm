/*
 * Açık tema (deneme).
 *
 * Uygulamada ~4.600 renk JSX içinde inline yazılmış (koyu tema için). Hepsini tek tek
 * değiştirmek yerine açık tema açıkken sayfadaki inline stilleri yerinde dönüştürüyoruz:
 *   - koyu yüzeyler  -> beyaz / açık gri
 *   - açık yazılar   -> koyu lacivert / gri (koyu zemin üstündeyse dokunulmaz)
 *   - parlak vurgu yazıları -> aynı tonun koyusu (beyaz zeminde okunur olsun)
 *   - gradient, glow, blur, text-shadow -> düz renk / sade gölge
 * Tema yalnızca CRM arayüzünde (MainLayout) açılır; müşteri portalı etkilenmez.
 */

const STORAGE_KEY = 'ui-theme';

export const getThemePref = () => {
  try { return localStorage.getItem(STORAGE_KEY) === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
};

export const setThemePref = (theme) => {
  try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* ignore */ }
};

/* ── Renk yardımcıları ─────────────────────────────────────────── */
let normCtx = null;
const parseCache = new Map();

function parseColor(value) {
  if (!value) return null;
  const v = String(value).trim();
  if (!v || v === 'none' || v === 'initial' || v === 'inherit' || v === 'currentcolor' || v === 'currentColor' || v.includes('var(')) return null;
  if (parseCache.has(v)) return parseCache.get(v);
  let out = null;
  let m = v.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
  if (!m) {
    if (!normCtx) normCtx = document.createElement('canvas').getContext('2d');
    normCtx.fillStyle = '#010203';
    normCtx.fillStyle = v;
    const n = normCtx.fillStyle;
    if (n === '#010203' && v.toLowerCase() !== '#010203') { parseCache.set(v, null); return null; }
    if (n.startsWith('#')) {
      out = { r: parseInt(n.slice(1, 3), 16), g: parseInt(n.slice(3, 5), 16), b: parseInt(n.slice(5, 7), 16), a: 1 };
    } else {
      m = n.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
    }
  }
  if (!out && m) {
    let a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    out = { r: +m[1], g: +m[2], b: +m[3], a };
  }
  parseCache.set(v, out);
  return out;
}

const toCss = ({ r, g, b, a }) => (a >= 1 ? `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})` : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${+a.toFixed(3)})`);

function lum({ r, g, b }) {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const chroma = ({ r, g, b }) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255;

function toHsl({ r, g, b }) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}
function fromHsl({ h, s, l }) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return { r: (r + m) * 255, g: (g + m) * 255, b: (b + m) * 255 };
}

/* ── Eşleme kuralları ──────────────────────────────────────────── */
/* Renk ailesini toparla: mor/eflatun/pembe ve camgöbeği/gök mavisi tonları IVECO mavisine
   çekilir. Yeşil (onay/WhatsApp), turuncu (uyarı), kırmızı (hata) anlamlı olduğu için kalır. */
const BRAND_HUE = 213;
function unifyHue(c) {
  if (!c || chroma(c) < 0.2) return c;
  const hsl = toHsl(c);
  if ((hsl.h >= 185 && hsl.h <= 206) || (hsl.h >= 245 && hsl.h <= 344)) {
    return { ...fromHsl({ h: BRAND_HUE, s: Math.min(hsl.s, 0.75), l: hsl.l }), a: c.a };
  }
  return c;
}
const sameColor = (a, b) => a && b && Math.round(a.r) === Math.round(b.r) && Math.round(a.g) === Math.round(b.g) && Math.round(a.b) === Math.round(b.b) && a.a === b.a;
const withHue = (fn) => (c, ...rest) => {
  const u = unifyHue(c);
  const m = fn(u, ...rest);
  if (m) return m;
  return u && !sameColor(u, c) ? u : null;
};

const PAGE_BG = { r: 244, g: 246, b: 249, a: 1 };

const mapTextColor = withHue(mapTextColorBase);
function mapTextColorBase(c, bg) {
  if (!c || c.a === 0) return null;
  if (bg && lum(bg) < 0.33) return null; // koyu/dolgun zemin üstündeki açık yazı kalsın
  const L = lum(c);
  if (chroma(c) < 0.14) {
    if (L <= 0.3) return null;
    if (L > 0.85) return { r: 15, g: 23, b: 42, a: c.a };
    if (L > 0.55) return { r: 51, g: 65, b: 85, a: c.a };
    return { r: 100, g: 116, b: 139, a: c.a };
  }
  const hsl = toHsl(c);
  const isYellow = hsl.h >= 35 && hsl.h <= 70;
  const maxL = isYellow ? 0.3 : 0.38;
  if (L < 0.2 && hsl.l <= maxL) return null;
  return { ...fromHsl({ h: hsl.h, s: Math.min(1, hsl.s * 0.95), l: Math.min(hsl.l, maxL) }), a: c.a };
}

const mapBgColor = withHue(mapBgColorBase);
function mapBgColorBase(c) {
  if (!c || c.a === 0) return null;
  const L = lum(c);
  const ch = chroma(c);
  if (c.r < 10 && c.g < 10 && c.b < 10 && c.a < 1) return null; // karartma perdeleri
  const navySurface = ch < 0.36 && L < 0.06 && toHsl(c).h >= 190 && toHsl(c).h <= 235;
  if (ch < 0.2 || navySurface) {
    if (L > 0.6) {
      if (c.a < 0.5) return { r: 15, g: 23, b: 42, a: Math.min(0.1, Math.max(0.035, c.a)) };
      return null;
    }
    if (L < 0.035 || navySurface) {
      if (c.a >= 0.85) return { r: 255, g: 255, b: 255, a: 1 };
      return { r: 241, g: 245, b: 249, a: Math.min(1, c.a + 0.35) };
    }
    if (L < 0.13) return c.a >= 0.85 ? { r: 226, g: 232, b: 240, a: 1 } : { r: 15, g: 23, b: 42, a: 0.06 };
    return null;
  }
  if (L < 0.09 && c.a < 0.7) return { ...c, a: Math.min(c.a, 0.1) };
  return null;
}

const mapBorderColor = withHue(mapBorderColorBase);
function mapBorderColorBase(c) {
  if (!c || c.a === 0) return null;
  const L = lum(c);
  if (chroma(c) < 0.2) {
    if (L > 0.6 && c.a < 0.6) return { r: 15, g: 23, b: 42, a: Math.min(0.16, Math.max(0.09, c.a)) };
    if (L < 0.13) return { r: 226, g: 232, b: 240, a: 1 };
    return null;
  }
  return null;
}

/* gölge: sadece blur'suz halka/çizgi gölgeleri kalsın, diğerleri sade tek gölge */
function splitTopLevel(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
function mapBoxShadow(v) {
  if (!v || v === 'none') return null;
  const parts = splitTopLevel(v);
  const allSharp = parts.every((p) => {
    const nums = p.replace(/rgba?\([^)]*\)|#[0-9a-f]+/gi, '').match(/-?[\d.]+px|\b0\b/g) || [];
    return nums.length >= 3 && parseFloat(nums[2]) === 0;
  });
  if (allSharp) return null;
  const subtle = '0 1px 2px rgba(15, 23, 42, 0.06)';
  return v === subtle ? null : subtle;
}

const COLOR_TOKEN = /rgba?\([^)]*\)|#[0-9a-fA-F]{3,8}\b|\b(?:white|black)\b/g;

/* ── Uygulama ──────────────────────────────────────────────────── */
const written = new WeakMap(); // el -> { prop: yazdığımız değer }
let bgCache = new WeakMap();

function setProp(el, prop, value) {
  const rec = written.get(el) || {};
  el.style.setProperty(prop, value);
  rec[prop] = el.style.getPropertyValue(prop);
  written.set(el, rec);
}
const isOurs = (el, prop) => { const rec = written.get(el); return !!rec && rec[prop] === el.style.getPropertyValue(prop); };

function effectiveBg(el) {
  let node = el;
  while (node && node.nodeType === 1) {
    if (bgCache.has(node)) return bgCache.get(node);
    // Inline değer önce: computed değer CSS transition sırasında hâlâ eski (koyu) rengi döndürebiliyor
    const cs = getComputedStyle(node);
    const inl = node.style || null;
    let found = null;
    const inlBg = inl && parseColor(inl.getPropertyValue('background-color'));
    if (inlBg && inlBg.a >= 0.5) { bgCache.set(node, inlBg); return inlBg; }
    const img = (inl && inl.getPropertyValue('background-image')) || cs.backgroundImage;
    if (img && img !== 'none' && !img.includes('url(')) {
      const tok = img.match(COLOR_TOKEN);
      if (tok) { const c = parseColor(tok[0]); if (c && c.a >= 0.5) found = c; }
    }
    if (!found) {
      const c = parseColor(cs.backgroundColor);
      if (c && c.a >= 0.5) found = c;
    }
    if (found) { bgCache.set(node, found); return found; }
    node = node.parentElement;
  }
  return PAGE_BG;
}

function processStyled(el) {
  const st = el.style;
  if (!st || !st.length) return;
  let bgChanged = false;

  // gradient -> düz renk
  const img = st.getPropertyValue('background-image');
  if (img && img !== 'none' && !img.includes('url(') && img.includes('gradient') && !isOurs(el, 'background-image')) {
    const stops = (img.match(COLOR_TOKEN) || []).map(parseColor).filter((c) => c && c.a > 0);
    // en şeffaf durak: yarı saydam tint gradient'leri ağır dolguya dönüşmesin
    const first = stops.reduce((best, c) => (!best || c.a < best.a ? c : best), null);
    const isRadial = img.includes('radial-gradient');
    const clip = st.getPropertyValue('-webkit-background-clip') || st.getPropertyValue('background-clip') || getComputedStyle(el).webkitBackgroundClip;
    if (clip === 'text') {
      setProp(el, 'background-image', 'none');
      if (first) setProp(el, '-webkit-text-fill-color', toCss(mapTextColor(first, PAGE_BG) || first));
    } else {
      setProp(el, 'background-image', 'none');
      bgChanged = true;
      const curBg = parseColor(st.getPropertyValue('background-color'));
      if (first && !isRadial && (!curBg || curBg.a === 0)) {
        setProp(el, 'background-color', toCss(mapBgColor(first) || first));
      }
    }
  }

  const bgv = st.getPropertyValue('background-color');
  if (bgv && !isOurs(el, 'background-color')) {
    const m = mapBgColor(parseColor(bgv));
    if (m) { setProp(el, 'background-color', toCss(m)); bgChanged = true; }
  }

  for (const side of ['top', 'right', 'bottom', 'left']) {
    const p = `border-${side}-color`;
    const v = st.getPropertyValue(p);
    if (v && !isOurs(el, p)) {
      const m = mapBorderColor(parseColor(v));
      if (m) setProp(el, p, toCss(m));
    }
  }

  const sh = st.getPropertyValue('box-shadow');
  if (sh && !isOurs(el, 'box-shadow')) {
    const m = mapBoxShadow(sh);
    if (m) setProp(el, 'box-shadow', m);
  }
  if (st.getPropertyValue('text-shadow') && st.getPropertyValue('text-shadow') !== 'none') setProp(el, 'text-shadow', 'none');
  if (st.getPropertyValue('backdrop-filter') && st.getPropertyValue('backdrop-filter') !== 'none') setProp(el, 'backdrop-filter', 'none');

  processText(el);
  if (bgChanged && el.firstElementChild) queueRecheck(el);
}

function processText(el) {
  const st = el.style;
  for (const prop of ['color', '-webkit-text-fill-color']) {
    const v = st.getPropertyValue(prop);
    if (v && !isOurs(el, prop)) {
      const c = parseColor(v);
      if (!c) continue;
      const m = mapTextColor(c, effectiveBg(el));
      if (m) setProp(el, prop, toCss(m));
    }
  }
}

/* Zemin rengi değişen kutunun içindeki yazıları bir kez daha kontrol et:
   yazı, zemin dönüştürülmeden önce işlendiyse açık renkte kalmış olabilir. */
const recheckRoots = new Set();
let recheckScheduled = false;
function queueRecheck(el) {
  recheckRoots.add(el);
  if (recheckScheduled) return;
  recheckScheduled = true;
  requestAnimationFrame(() => {
    recheckScheduled = false;
    bgCache = new WeakMap();
    const roots = [...recheckRoots];
    recheckRoots.clear();
    for (const r of roots) {
      if (!r.isConnected) continue;
      r.querySelectorAll('[style]').forEach(processText);
      r.querySelectorAll(SVG_TEXT_SEL).forEach(processSvgText);
    }
  });
}

function processSvgText(el) {
  const f = el.getAttribute('fill');
  if (!f || el.dataset.ltFill === f) return;
  const c = parseColor(f);
  const m = c && mapTextColor(c, effectiveBg(el.ownerSVGElement || el));
  if (m) { const v = toCss(m); el.setAttribute('fill', v); el.dataset.ltFill = v; }
}

const SVG_TEXT_SEL = 'text[fill], tspan[fill]';

function processTree(root) {
  if (!root || root.nodeType !== 1) return;
  if (root.closest && root.closest('[data-no-theme]')) return;
  if (root.hasAttribute('style')) processStyled(root);
  if (root.matches(SVG_TEXT_SEL)) processSvgText(root);
  root.querySelectorAll(`[style], ${SVG_TEXT_SEL}`).forEach((el) => {
    if (el.closest('[data-no-theme]')) return;
    if (el.hasAttribute('style')) processStyled(el);
    if (el.matches(SVG_TEXT_SEL)) processSvgText(el);
  });
}

let observer = null;

export function startLightTheme() {
  document.documentElement.dataset.theme = 'light';
  document.documentElement.classList.add('lt-init');
  setTimeout(() => document.documentElement.classList.remove('lt-init'), 1500);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) { meta.dataset.darkColor = meta.dataset.darkColor || meta.content; meta.content = '#ffffff'; }
  if (observer) return;
  bgCache = new WeakMap();
  processTree(document.body);
  observer = new MutationObserver((records) => {
    bgCache = new WeakMap();
    for (const r of records) {
      if (r.type === 'attributes') {
        const el = r.target;
        if (r.attributeName === 'style') processStyled(el);
        else if (r.attributeName === 'fill' && el.matches(SVG_TEXT_SEL)) processSvgText(el);
      } else {
        r.addedNodes.forEach(processTree);
      }
    }
  });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'fill'] });
}

export function stopLightTheme() {
  if (observer) { observer.disconnect(); observer = null; }
  delete document.documentElement.dataset.theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && meta.dataset.darkColor) meta.content = meta.dataset.darkColor;
}
