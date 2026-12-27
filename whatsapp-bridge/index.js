/**
 * IVECO CRM — Tuna (💬 WhatsApp & Pipeline Ajanı) Yerel Salt-Okunur QR Dinleyici Köprüsü
 *
 * GÜVENLİK & KVKK KURALLARI:
 * 1) %100 SALT-OKUNUR (READ-ONLY): Asla otomatik WhatsApp mesajı göndermez (ban riski sıfıra indirgenir).
 * 2) markOnlineOnConnect: false -> Telefonunuzun bildirimlerini kesmez, mesajları sizden önce "okundu" yapmaz.
 * 3) Grup sohbetlerini (@g.us) ve kanalları (@newsletter) tamamen yoksayar; yalnızca birebir konuşmaları ve
 *    WhatsApp Durum (status@broadcast) yanıtlarını yakalar.
 * 4) Arka arkaya yazılan kısa mesajları 12 saniyelik pencerede birleştirip tek özet halinde CRM'e iletir.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pino from 'pino';
import QRCode from 'qrcode';
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
} from '@whiskeysockets/baileys';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DIR = path.join(__dirname, 'auth_info');
const CONFIG_PATH = path.join(__dirname, 'bridge-config.local.json');
const LOCAL_PORT = Number(process.env.BRIDGE_PORT || 3855);
const BURST_WINDOW_MS = 12000; // 12 sn konuşma birleştirme penceresi

const createSocket = makeWASocket.default || makeWASocket;
const logger = pino({ level: 'silent' });

// Baileys gecici paket/oturum hatalarinin (orn. grup retry bad-request) servisi dusurmesini engelle
process.on('unhandledRejection', (err) => {
  console.warn('[Tuna Gecici Uyari - Yoksayildi]:', err?.message || err);
});
process.on('uncaughtException', (err) => {
  if (err?.code === 'EADDRINUSE') {
    console.error('[Tuna] Port ' + LOCAL_PORT + ' zaten kullanimda, mevcut servis calisiyor.');
    process.exit(0);
  }
  console.warn('[Tuna Istisna - Servis Ayakta Tutuldu]:', err?.message || err);
});

function loadConfig() {
  const defaults = {
    crmBaseUrl: 'https://iveco-crm.onrender.com',
    bridgeToken: '',
  };
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
      return {
        crmBaseUrl: String(raw.crmBaseUrl || defaults.crmBaseUrl).replace(/\/+$/, ''),
        bridgeToken: String(raw.bridgeToken || '').trim(),
      };
    }
  } catch (_) {}
  return defaults;
}

function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf-8');
}

let config = loadConfig();
let bridgeState = {
  status: 'starting', // starting | qr_ready | connected | disconnected
  qrDataUrl: null,
  connectedPhone: null,
  lastCrmSyncOk: null,
  lastError: null,
  recentForwarded: [],
};

// Telefon bazlı 12 saniyelik mesaj birleştirme tamponu
const chatBuffers = new Map();
const processedMsgIds = new Set();

function rememberForwarded(item) {
  bridgeState.recentForwarded.unshift({
    time: new Date().toLocaleTimeString('tr-TR'),
    ...item,
  });
  if (bridgeState.recentForwarded.length > 15) {
    bridgeState.recentForwarded.length = 15;
  }
}

async function postToCrm(endpoint, payload) {
  if (!config.bridgeToken) {
    bridgeState.lastError = 'Köprü Anahtarı henüz girilmedi (CRM -> WhatsApp penceresinden kopyalayıp yapıştırın).';
    bridgeState.lastCrmSyncOk = false;
    return null;
  }
  try {
    const resp = await fetch(`${config.crmBaseUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Token': config.bridgeToken,
      },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) {
      const txt = await resp.text();
      bridgeState.lastCrmSyncOk = false;
      bridgeState.lastError = `CRM HTTP ${resp.status}: ${txt.slice(0, 140)}`;
      return null;
    }
    bridgeState.lastCrmSyncOk = true;
    bridgeState.lastError = null;
    return await resp.json();
  } catch (err) {
    bridgeState.lastCrmSyncOk = false;
    bridgeState.lastError = `CRM bağlantı hatası: ${err.message}`;
    return null;
  }
}

async function sendHeartbeat() {
  const mapStatus =
    bridgeState.status === 'connected'
      ? 'connected'
      : bridgeState.status === 'qr_ready'
      ? 'qr_ready'
      : 'disconnected';
  await postToCrm('/api/whatsapp/bridge/heartbeat', {
    status: mapStatus,
    qr_data_url: bridgeState.status === 'qr_ready' ? bridgeState.qrDataUrl : null,
    bridge_phone: bridgeState.connectedPhone,
  });
}

function extractTextAndContext(msg) {
  const m = msg.message;
  if (!m) return null;

  // Ephemeral / ViewOnce sarmalayıcılarını çöz
  const inner =
    m.ephemeralMessage?.message ||
    m.viewOnceMessage?.message ||
    m.viewOnceMessageV2?.message ||
    m;

  const ctx =
    inner.extendedTextMessage?.contextInfo ||
    inner.imageMessage?.contextInfo ||
    inner.videoMessage?.contextInfo ||
    inner.audioMessage?.contextInfo ||
    null;

  const isStatusReply = Boolean(
    ctx?.remoteJid === 'status@broadcast' ||
      msg.key?.remoteJid === 'status@broadcast'
  );

  const text =
    inner.conversation ||
    inner.extendedTextMessage?.text ||
    inner.imageMessage?.caption ||
    inner.videoMessage?.caption ||
    inner.documentMessage?.caption ||
    '';

  const hasAudio = Boolean(inner.audioMessage);
  const audioMime = inner.audioMessage?.mimetype || 'audio/ogg';
  const audioBytes = Number(inner.audioMessage?.fileLength || 0);

  return {
    text: String(text || '').trim(),
    isStatusReply,
    hasAudio,
    audioMime,
    audioBytes,
  };
}

function jidToPhone(jid, altJid) {
  const candidate = [jid, altJid].find((j) => typeof j === 'string' && j.endsWith('@s.whatsapp.net'));
  if (!candidate) return null;
  return candidate.split('@')[0].split(':')[0].replace(/\D/g, '');
}

async function flushChatBuffer(phone) {
  const buf = chatBuffers.get(phone);
  if (!buf) return;
  chatBuffers.delete(phone);

  const res = await postToCrm('/api/whatsapp/bridge/ingest', {
    external_msg_id: buf.firstMsgId,
    phone,
    sender_name: buf.senderName,
    direction: buf.direction,
    is_status_reply: buf.isStatusReply,
    media_type: buf.isStatusReply ? 'status' : 'text',
    messages: buf.lines,
  });

  rememberForwarded({
    phone,
    name: buf.senderName || phone,
    summary: res?.topic_summary || buf.lines.join(' / ').slice(0, 110),
    stage: res?.ignored ? 'Filtrelendi' : res?.suggested_stage_label || 'Gönderildi',
  });
}

let activeSock = null;

async function startWhatsAppListener() {
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  let version = [2, 3000, 1015901307];
  try {
    const vInfo = await fetchLatestBaileysVersion();
    if (vInfo?.version) version = vInfo.version;
  } catch (_) {}

  const sock = createSocket({
    version,
    auth: state,
    logger,
    printQRInTerminal: false,
    markOnlineOnConnect: false, // Telefon bildirimlerini engellemez
    syncFullHistory: false,
    generateHighQualityLinkPreview: false,
    shouldIgnoreJid: (jid) =>
      Boolean(
        jid &&
          (jid.endsWith('@g.us') ||
            jid.endsWith('@newsletter') ||
            jid === 'status@broadcast')
      ),
    browser: ['IVECO CRM Tuna Ajani', 'Chrome', '1.0.0'],
  });
  activeSock = sock;

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      bridgeState.status = 'qr_ready';
      bridgeState.qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
      console.log('[Tuna QR] Yeni eslestirme QR kodu hazir -> http://localhost:' + LOCAL_PORT);
      await sendHeartbeat();
    }

    if (connection === 'open') {
      bridgeState.status = 'connected';
      bridgeState.qrDataUrl = null;
      const rawUser = sock.user?.id || '';
      bridgeState.connectedPhone = rawUser.split('@')[0].split(':')[0] || 'Bagli';
      console.log('[Tuna Baglandi] WhatsApp salt-okunur dinleyici aktif:', bridgeState.connectedPhone);
      await sendHeartbeat();
    }

    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      const loggedOut = code === DisconnectReason.loggedOut;
      bridgeState.status = 'disconnected';
      bridgeState.qrDataUrl = null;
      await sendHeartbeat();

      if (loggedOut) {
        console.log('[Tuna] Cihaz baglantisi telefondan kaldirildi. Yeni QR icin auth_info temizleniyor...');
        try {
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        } catch (_) {}
        setTimeout(startWhatsAppListener, 2500);
      } else {
        console.log('[Tuna] Baglanti koptu, 5 sn icinde yeniden baglaniliyor...');
        setTimeout(startWhatsAppListener, 5000);
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (!Array.isArray(messages)) return;
    // Yalnızca yeni mesajları ve bilgisayar açıldığında gelen yakın geçmişi işle (çok eski arşivleri atla)
    const nowSec = Math.floor(Date.now() / 1000);

    for (const msg of messages) {
      try {
        const key = msg.key || {};
        const remoteJid = key.remoteJid || '';
        if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid.endsWith('@newsletter')) {
          continue; // Gruplar ve kanallar hariç
        }
        if (remoteJid === 'status@broadcast') {
          continue; // Başkalarının paylaştığı durum hikayeleri hariç (bize gelen durum YANITLARI @s.whatsapp.net üzerinden gelir!)
        }

        const msgId = key.id;
        if (!msgId || processedMsgIds.has(msgId)) continue;
        processedMsgIds.add(msgId);
        if (processedMsgIds.size > 2000) {
          const first = processedMsgIds.values().next().value;
          processedMsgIds.delete(first);
        }

        const msgTs = Number(msg.messageTimestamp || nowSec);
        if (type !== 'notify' && nowSec - msgTs > 48 * 3600) {
          continue; // Bilgisayar kapalıyken yalnızca son 48 saatin konuşmalarını senkronla
        }

        const phone = jidToPhone(remoteJid, key.remoteJidAlt);
        if (!phone || phone.length < 10) continue;

        const parsed = extractTextAndContext(msg);
        if (!parsed) continue;

        const fromMe = Boolean(key.fromMe);
        const direction = fromMe ? 'outbound' : 'inbound';
        const pushName = !fromMe ? msg.pushName || null : null;

        // 1) Sesli Mesaj (Voice Note) — doğrudan indirip Gemini'ye gönder
        if (parsed.hasAudio && parsed.audioBytes > 0 && parsed.audioBytes < 2_500_000) {
          const buf = await downloadMediaMessage(msg, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage });
          const audioB64 = Buffer.from(buf).toString('base64');
          const res = await postToCrm('/api/whatsapp/bridge/ingest', {
            external_msg_id: msgId,
            phone,
            sender_name: pushName,
            direction,
            is_status_reply: parsed.isStatusReply,
            media_type: 'audio',
            message_text: parsed.text || '',
            audio_base64: audioB64,
            audio_mime: parsed.audioMime,
          });
          rememberForwarded({
            phone,
            name: pushName || phone,
            summary: res?.topic_summary || '🎙️ Sesli mesaj analiz edildi',
            stage: res?.ignored ? 'Filtrelendi' : res?.suggested_stage_label || 'Gönderildi',
          });
          continue;
        }

        if (!parsed.text) continue;

        // 2) Metin veya Durum Yanıtı — 12 sn pencerede birleştir
        const existing = chatBuffers.get(phone);
        const prefix = fromMe ? '[Can Murat]: ' : '[Müşteri]: ';
        if (existing) {
          clearTimeout(existing.timer);
          existing.lines.push(`${prefix}${parsed.text}`);
          if (parsed.isStatusReply) existing.isStatusReply = true;
          if (!fromMe) existing.direction = 'inbound';
          if (pushName && !existing.senderName) existing.senderName = pushName;
          existing.timer = setTimeout(() => flushChatBuffer(phone), BURST_WINDOW_MS);
        } else {
          const entry = {
            firstMsgId: msgId,
            senderName: pushName,
            direction,
            isStatusReply: parsed.isStatusReply,
            lines: [`${prefix}${parsed.text}`],
            timer: setTimeout(() => flushChatBuffer(phone), BURST_WINDOW_MS),
          };
          chatBuffers.set(phone, entry);
        }
      } catch (err) {
        console.error('[Tuna Mesaj Hatasi]:', err.message);
      }
    }
  });
}

// 45 saniyede bir CRM'e canlılık sinyali gönder
setInterval(() => {
  sendHeartbeat().catch(() => {});
}, 45000);

// Yerel Kontrol & QR Arayüzü (http://localhost:3855)
const server = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/auto-pair') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', async () => {
      const params = new URLSearchParams(body);
      const passcode = (params.get('passcode') || '').trim();
      const url = (params.get('crmBaseUrl') || config.crmBaseUrl || 'https://iveco-crm.onrender.com').trim().replace(/\/+$/, '');
      config.crmBaseUrl = url;
      try {
        const authResp = await fetch(`${url}/api/auth/passcode`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: passcode }),
        });
        if (!authResp.ok) {
          const errTxt = await authResp.text();
          bridgeState.lastCrmSyncOk = false;
          bridgeState.lastError = `CRM Giriş Kodu doğrulanamadı (${authResp.status}): ${errTxt.slice(0, 120)}`;
          res.writeHead(302, { Location: '/' });
          res.end();
          return;
        }
        const authData = await authResp.json();
        const jwt = authData.access_token;
        const stResp = await fetch(`${url}/api/whatsapp/status`, {
          headers: { Authorization: `Bearer ${jwt}` },
        });
        const stData = await stResp.json();
        if (stData?.bridge_token) {
          config.bridgeToken = stData.bridge_token;
          saveConfig(config);
          await sendHeartbeat();
        } else {
          bridgeState.lastCrmSyncOk = false;
          bridgeState.lastError = 'Canlı CRM henüz yeni sürüme geçmemiş olabilir, 30 sn sonra tekrar deneyin.';
        }
      } catch (err) {
        bridgeState.lastCrmSyncOk = false;
        bridgeState.lastError = `Otomatik eşleştirme hatası: ${err.message}`;
      }
      res.writeHead(302, { Location: '/' });
      res.end();
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/save-config') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', async () => {
      const params = new URLSearchParams(body);
      const token = (params.get('bridgeToken') || '').trim();
      const url = (params.get('crmBaseUrl') || 'https://iveco-crm.onrender.com').trim().replace(/\/+$/, '');
      if (token) config.bridgeToken = token;
      if (url) config.crmBaseUrl = url;
      saveConfig(config);
      await sendHeartbeat();
      res.writeHead(302, { Location: '/' });
      res.end();
    });
    return;
  }

  if (req.url === '/api/state') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ...bridgeState,
        hasToken: Boolean(config.bridgeToken),
        crmBaseUrl: config.crmBaseUrl,
      })
    );
    return;
  }

  const badgeColor =
    bridgeState.status === 'connected' ? '#22c55e' : bridgeState.status === 'qr_ready' ? '#f59e0b' : '#94a3b8';
  const badgeText =
    bridgeState.status === 'connected'
      ? `🟢 WhatsApp Bağlı (${bridgeState.connectedPhone || ''})`
      : bridgeState.status === 'qr_ready'
      ? '🟡 Telefonunuzdan QR Okutun'
      : '⚪ Bağlantı Kuruluyor...';

  // Sadece QR beklenirken sayfayı otomatik yenile; bağlıyken input kutusu silinmesin!
  const autoRefreshMeta = bridgeState.status !== 'connected' ? '<meta http-equiv="refresh" content="6" />' : '';

  const html = `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  ${autoRefreshMeta}
  <title>IVECO CRM — Tuna WhatsApp & Pipeline Köprüsü</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background:#020617; color:#f8fafc; margin:0; padding:24px; }
    .wrap { max-width:640px; margin:0 auto; background:#0f172a; border:1px solid rgba(255,255,255,0.12); border-radius:16px; padding:22px; }
    h1 { font-size:18px; margin:0 0 6px; color:#4ade80; }
    .sub { font-size:13px; color:#94a3b8; margin-bottom:16px; }
    .badge { display:inline-block; padding:5px 12px; border-radius:99px; font-weight:800; font-size:12px; background:rgba(255,255,255,0.08); color:${badgeColor}; margin-bottom:14px; }
    .qr-box { background:#fff; padding:16px; border-radius:12px; text-align:center; width:280px; margin:12px auto; color:#0f172a; font-weight:700; font-size:12px; }
    .fast-box { background:rgba(34,197,94,0.1); border:1px solid rgba(34,197,94,0.4); border-radius:12px; padding:14px; margin-bottom:14px; }
    input { width:100%; box-sizing:border-box; padding:9px 11px; border-radius:8px; border:1px solid #334155; background:#020617; color:#fff; margin:6px 0 10px; font-size:13px; }
    button { background:#16a34a; color:#fff; border:none; padding:9px 16px; border-radius:8px; font-weight:800; cursor:pointer; }
    .err { background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.4); color:#fca5a5; padding:9px 12px; border-radius:8px; font-size:12px; margin-top:10px; }
    .ok { background:rgba(34,197,94,0.14); border:1px solid rgba(34,197,94,0.4); color:#86efac; padding:9px 12px; border-radius:8px; font-size:12px; margin-top:10px; }
    .log { font-size:12px; background:#020617; padding:8px 10px; border-radius:8px; margin-top:6px; border:1px solid rgba(255,255,255,0.06); }
  </style>
</head>
<body>
  <div class="wrap">
    <h1>💬 IVECO CRM — Tuna WhatsApp & Pipeline Köprüsü</h1>
    <div class="sub">%100 Ücretsiz • Salt-Okunur (Otomatik Mesaj Atmaz) • Konuşma, Durum Yanıtı ve Ses Kaydı Analizi</div>
    <div class="badge">${badgeText}</div>

    ${
      bridgeState.status === 'qr_ready' && bridgeState.qrDataUrl
        ? `<div class="qr-box">
             <img src="${bridgeState.qrDataUrl}" width="260" height="260" alt="QR" />
             <div style="margin-top:8px">Telefondan WhatsApp → Bağlı Cihazlar → Cihaz Bağla ile okutun</div>
           </div>`
        : ''
    }

    ${
      !config.bridgeToken
        ? `<form class="fast-box" method="POST" action="/auto-pair">
             <div style="font-size:13px;font-weight:800;color:#4ade80;margin-bottom:4px">⚡ Tek Adımda Otomatik Bağla (Kopyala-Yapıştır Gerekmez)</div>
             <div style="font-size:12px;color:#cbd5e1;margin-bottom:6px">CRM'e girerken kullandığınız <strong>Giriş Kodunu (PIN / Şifre)</strong> yazıp tuşa basın, anahtarı kendisi otomatik alır:</div>
             <input type="hidden" name="crmBaseUrl" value="${config.crmBaseUrl}" />
             <input type="password" name="passcode" placeholder="CRM Giriş Kodunuzu yazın..." required />
             <button type="submit">⚡ CRM ile Otomatik Eşleştir</button>
           </form>`
        : ''
    }

    <details ${config.bridgeToken ? 'open' : ''}>
      <summary style="cursor:pointer;font-size:12px;color:#94a3b8;margin-bottom:8px">Manuel Köprü Anahtarı Ayarları</summary>
      <form method="POST" action="/save-config">
        <label style="font-size:12px;font-weight:700;color:#cbd5e1">1. Canlı CRM Adresi:</label>
        <input name="crmBaseUrl" value="${config.crmBaseUrl}" />
        <label style="font-size:12px;font-weight:700;color:#cbd5e1">2. CRM Köprü Anahtarı:</label>
        <input name="bridgeToken" value="${config.bridgeToken}" placeholder="iveco_br_..." />
        <button type="submit">Kaydet & CRM ile Eşleştir</button>
      </form>
    </details>

    ${
      bridgeState.lastError
        ? `<div class="err">⚠️ ${bridgeState.lastError}</div>`
        : bridgeState.lastCrmSyncOk
        ? `<div class="ok">✅ Canlı CRM bağlantısı aktif (${config.crmBaseUrl})</div>`
        : ''
    }

    <div style="margin-top:18px;font-size:13px;font-weight:800;color:#cbd5e1">Son Yakalanan Konuşmalar:</div>
    ${
      bridgeState.recentForwarded.length === 0
        ? `<div class="log" style="color:#64748b">Henüz yeni mesaj yakalanmadı. Bağlantı açıkken gelen/giden iş mesajları otomatik işlenir.</div>`
        : bridgeState.recentForwarded
            .map(
              (r) =>
                `<div class="log"><strong style="color:#4ade80">[${r.time}] ${r.name}:</strong> ${r.summary} <span style="float:right;color:#a78bfa;font-weight:700">${r.stage}</span></div>`
            )
            .join('')
    }
  </div>
</body>
</html>`;

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
});

server.listen(LOCAL_PORT, () => {
  console.log('==========================================================');
  console.log(' IVECO CRM - Tuna WhatsApp & Pipeline Koprusu Baslatildi');
  console.log(' Yerel Kontrol ve QR Ekrani: http://localhost:' + LOCAL_PORT);
  console.log('==========================================================');
  startWhatsAppListener().catch((err) => {
    console.error('[Tuna Baslatma Hatasi]:', err);
  });
});
