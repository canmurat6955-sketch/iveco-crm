import { salesApi } from '../api/client';

/**
 * Gönderilen veya hazırlanan VIP link / özel link / e-postayı "Gönderilenler" listesine kaydeder.
 * Hata olursa gönderimi engellemez.
 * kind: 'vip_link' | 'ozel_link' | 'mail' | 'duyuru'
 * channel: 'whatsapp' | 'mail_app' | 'gmail' | 'copy' | 'facebook'
 * status: 'sent' | 'prepared'
 */
export function logSent(item) {
  const payload = {
    status: 'sent',
    ...item,
    customer_id: item.customer_id || null,
    recipient_name: item.recipient_name ? String(item.recipient_name).slice(0, 255) : null,
    recipient_phone: item.recipient_phone ? String(item.recipient_phone).slice(0, 50) : null,
    recipient_email: item.recipient_email ? String(item.recipient_email).slice(0, 255) : null,
    subject: item.subject ? String(item.subject).slice(0, 500) : null,
  };
  return salesApi.createSentItem(payload).catch(() => {});
}
