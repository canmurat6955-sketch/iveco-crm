import { pushApi } from '../api/client';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export function isPushSupported() {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window;
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
}

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

async function getRegistration() {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  return navigator.serviceWorker.register('/sw.js');
}

/** 'unsupported' | 'ios_needs_install' | 'denied' | 'enabled' | 'off' */
export async function getPushState() {
  if (!isPushSupported()) return isIos() && !isStandalone() ? 'ios_needs_install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const reg = await getRegistration();
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return 'off';
    const res = await pushApi.getStatus(sub.endpoint);
    return res.data?.this_device ? 'enabled' : 'off';
  } catch {
    return 'off';
  }
}

/** Kullanıcı dokunuşuyla çağrılmalı (izin penceresi için). */
export async function enablePush() {
  if (!isPushSupported()) {
    throw new Error(isIos() && !isStandalone()
      ? 'iPhone\'da bildirim için önce Paylaş > Ana Ekrana Ekle ile uygulamayı yükleyin, sonra oradan açın.'
      : 'Bu tarayıcı telefon bildirimlerini desteklemiyor.');
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Bildirim izni verilmedi. Tarayıcı ayarlarından bu site için bildirimlere izin verin.');
  }
  const reg = await getRegistration();
  await navigator.serviceWorker.ready;
  const { data } = await pushApi.getPublicKey();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(data.public_key),
    });
  }
  await pushApi.subscribe(sub.toJSON());
  await pushApi.test().catch(() => {});
  return 'enabled';
}

export async function disablePush() {
  if (!isPushSupported()) return 'unsupported';
  const reg = await getRegistration();
  const sub = await reg.pushManager.getSubscription();
  if (sub) {
    await pushApi.unsubscribe(sub.endpoint).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  return 'off';
}
