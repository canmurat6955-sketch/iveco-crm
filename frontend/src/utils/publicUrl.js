// Müşteriye gönderilen tüm bağımsız linkler için Render'daki yalnızca müşteri portalını açan adres (CRM: iveco-crm.onrender.com)
// (Türk Telekom / Superonline / Kurumsal Wi-Fi'larda Vercel IP bloklamasını ve ERR_SSL_PROTOCOL_ERROR hatasını %100 önler)
// Yeni adrese geçiş: .env.production içindeki VITE_PUBLIC_ORIGIN + backend config PUBLIC_ORIGIN değişir.
export const PUBLIC_ORIGIN = (import.meta.env.VITE_PUBLIC_ORIGIN || 'https://erc-samsun.onrender.com').trim().replace(/\/+$/, '');
export const PUBLIC_HOST = PUBLIC_ORIGIN.replace(/^https?:\/\//, '');

// Yalnızca müşteri portalının açıldığı adresler (CRM girişi bu adreslerde gösterilmez)
export const CUSTOMER_HOSTS = ['erc-samsun.onrender.com', 'fiyat.ercsamsunotomotiv.com'];
export const isCustomerHost = (hostname) => {
  const host = (hostname || '').toLowerCase();
  return CUSTOMER_HOSTS.includes(host) || host.includes('fiyat-listesi');
};

export const getPublicOrigin = () => {
  return PUBLIC_ORIGIN;
};
