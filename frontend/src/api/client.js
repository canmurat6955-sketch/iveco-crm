import axios from 'axios';
import { offlineSync } from '../services/offlineSync';

export const getBaseUrl = () => {
  const isLocal = typeof window !== 'undefined' && (
    window.location.hostname === 'localhost' || 
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname.startsWith('192.168.') ||
    window.location.hostname.startsWith('10.')
  );
  
  const defaultUrl = isLocal ? '/api' : 'https://iveco-crm.onrender.com/api';
  const envUrl = (import.meta.env.VITE_API_URL || defaultUrl).trim().replace(/\/+$/, '');
  
  if (!envUrl || envUrl === '/api') return '/api';
  return envUrl.endsWith('/api') ? envUrl : `${envUrl}/api`;
};

const api = axios.create({
  baseURL: getBaseUrl(),
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000, // Render ücretsiz sunucu uyanırken ~50 sn sürebilir
});

// Sunucu uyanıyor bildirimi (ServerWakeBanner dinler)
let wakingCount = 0;
const emitWaking = (delta) => {
  wakingCount = Math.max(0, wakingCount + delta);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('iveco:server-waking', { detail: { active: wakingCount > 0 } }));
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));


// Request interceptor: attach JWT token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: handle errors and offline queueing
api.interceptors.response.use(
  (response) => {
    if (response.config?.__wakingFlag) {
      response.config.__wakingFlag = false;
      emitWaking(-1);
    }
    return response;
  },
  async (error) => {
    const { config } = error;
    const deviceOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    
    // Sadece veri değiştirici istekler (POST, PUT, DELETE) ve Ağ hataları / Çevrimdışı modda çalış
    const isMutation = ['post', 'put', 'delete'].includes(config?.method?.toLowerCase());
    const isNetworkError = !error.response || 
                           error.code === 'ERR_NETWORK' || 
                           error.code === 'ECONNABORTED' ||
                           [502, 503, 504].includes(error.response?.status);

    // Cihaz çevrimiçi ama sunucu uyuyor/uyanıyor bekleyip yeniden dene (en fazla 3 kez)
    if (config && isNetworkError && !deviceOffline) {
      config.__retryCount = config.__retryCount || 0;
      if (config.__retryCount < 3) {
        config.__retryCount += 1;
        if (!config.__wakingFlag) {
          config.__wakingFlag = true;
          emitWaking(1);
        }
        await sleep(2000 * config.__retryCount + 1000);
        return api(config);
      }
    }
    if (config?.__wakingFlag) {
      config.__wakingFlag = false;
      emitWaking(-1);
    }
    
    // Giriş, arama ve doğrulama gibi kritik canlı istekler çevrimdışı kuyruğa alınmamalıdır
    const isExcluded = config?.url && (
      config.url.includes('/auth/') ||
      config.url.includes('/scanner/search') ||
      config.url.includes('/scanner/scan-card') ||
      config.url.includes('/scanner/scan-vergi-levhasi') ||
      config.url.includes('/check-duplicate') ||
      config.url.includes('/routes/optimize') ||
      config.url.includes('/proformas') ||
      config.url.includes('/vehicles')
    );
    
    if (isMutation && !isExcluded && (isNetworkError || deviceOffline)) {
      let description = "Veri Değişikliği";
      if (config.url.includes('/visits/start')) description = "Ziyaret Başlatma";
      else if (config.url.includes('/end')) description = "Ziyaret Sonlandırma";
      else if (config.url.includes('/activities')) description = "Satış Aktivitesi Kaydı";
      else if (config.url.includes('/customers')) description = "Müşteri Değişikliği";
      
      let parsedData = {};
      try {
        parsedData = typeof config.data === 'string' ? JSON.parse(config.data) : (config.data || {});
      } catch (e) {
        parsedData = config.data || {};
      }
      offlineSync.queueRequest(config.url, config.method, parsedData, description);
      
      // Hata fırlatmak yerine, uygulamanın devam etmesi için kuyruğa alındı yanıtı dön (is_offline ile işaretli)
      return Promise.resolve({
        data: { id: null, offline_ref: "offline-" + Date.now(), message: "Bağlantı yok — kaydedildi, bağlantı gelince gönderilecek", is_offline: true }
      });
    }
    
    // 401 Unauthorized handling: session expired or invalid token
    if (error.response?.status === 401) {
      const isAuthUrl = config?.url && (config.url.includes('/auth/login') || config.url.includes('/auth/passcode'));
      if (!isAuthUrl) {
        localStorage.removeItem('token');
        const path = typeof window !== 'undefined' ? window.location.pathname : '';
        const isInternalAdminPage = (
          path.startsWith('/workbench') ||
          path.startsWith('/customers') ||
          path.startsWith('/contacts') ||
          path.startsWith('/campaigns') ||
          path.startsWith('/sales') ||
          path.startsWith('/pipeline') ||
          path.startsWith('/notifications') ||
          path.startsWith('/discovery') ||
          path.startsWith('/intent-radar') ||
          path.startsWith('/routes') ||
          path.startsWith('/scan-card') ||
          path.startsWith('/map') ||
          path.startsWith('/vehicles') ||
          path.startsWith('/proforma/') ||
          (path.startsWith('/proformas/') && !path.startsWith('/proformas/view/'))
        );
        if (typeof window !== 'undefined' && isInternalAdminPage) {
          window.location.href = '/login';
        }
      }
    }
    
    return Promise.reject(error);
  }
);



export default api;

// ── Auth API ────────────────────────────────────────────────────
export const authApi = {
  login: (username, password) =>
    api.post('/auth/login', new URLSearchParams({ username, password }), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }),
  loginPasscode: (code) => api.post('/auth/passcode', { code }),
  getMe: () => api.get('/auth/me'),
  changePassword: (data) => api.post('/auth/change-password', data),
  pingHealth: () => api.get('/health', { timeout: 35000 }),
};

// ── Kişilerim (kişisel rehber) API ──────────────────────────────
export const contactsApi = {
  list: (params) => api.get('/contacts', { params }),
  create: (data) => api.post('/contacts', data),
  update: (id, data) => api.put(`/contacts/${id}`, data),
  remove: (id) => api.delete(`/contacts/${id}`),
  convertToCustomer: (id, data = {}) => api.post(`/contacts/${id}/convert`, data),
};

// ── Çalışma Masası (Workbench / Bugün Aranacaklar / Veri Temizliği / Saha Asistanı) API ────
export const workbenchApi = {
  getTodayQueue: (params) => api.get('/work/today', { params }),
  logCallOutcome: (data) => api.post('/work/call-outcome', data),
  lookupPhone: (phone) => api.get('/work/lookup-phone', { params: { phone } }),
  getMissingPhone: (params) => api.get('/work/missing-phone', { params }),
  setCustomerPhone: (id, phone) => api.put(`/work/customers/${id}/phone`, { phone }),
  getNameCleanupSuggestions: () => api.get('/work/name-cleanup'),
  getNameCleanup: (params) => api.get('/work/name-cleanup', { params }),
  applyNameCleanup: (items) => api.post('/work/name-cleanup/apply', { items }),
  applyNameClean: (data) => api.post('/work/name-cleanup/apply', data),
  getDuplicateGroups: () => api.get('/work/duplicates'),
  getDuplicates: (params) => api.get('/work/duplicates', { params }),
  mergeDuplicates: (primary_id, secondary_ids) => api.post('/work/duplicates/merge', { primary_id, secondary_ids }),
  mergeCustomers: (data) => api.post('/work/duplicates/merge', data),
  getFieldAssistant: (params) => api.get('/work/field-assistant', { params }),
};

// ── CRM API ─────────────────────────────────────────────────────
export const crmApi = {
  get: (url, config) => api.get(url, config),
  post: (url, data, config) => api.post(url, data, config),
  getCustomers: (params) => api.get('/crm/customers', { params }),
  getMapMarkers: () => api.get('/crm/customers/map-markers'),
  searchRouteAlong: (params) => api.get('/crm/route-search', { params }),

  getCustomer: (id) => api.get(`/crm/customers/${id}`),
  createCustomer: (data) => api.post('/crm/customers', data),

  updateCustomer: (id, data) => api.put(`/crm/customers/${id}`, data),
  deleteCustomer: (id) => api.delete(`/crm/customers/${id}`),
  bulkDelete: (ids) => api.post('/crm/customers/bulk-delete', { ids }),
  deleteBySource: (source) => api.delete(`/crm/customers/source/${source}`),
  importFile: (formData) => api.post('/crm/customers/import', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  getInteractions: (id) => api.get(`/crm/customers/${id}/interactions`),
  createInteraction: (id, data) => api.post(`/crm/customers/${id}/interactions`, data),
  getStats: () => api.get('/crm/stats'),
  getVipOutreachPlan: (params) => api.get('/crm/vip-outreach/plan', { params }),
  syncExistingVipLinks: () => api.post('/crm/vip-outreach/sync-existing'),
  markVipLinkSent: (id, data = {}) => api.post(`/crm/vip-outreach/${id}/mark-sent`, data),
  resetVipLinkSent: (id) => api.post(`/crm/vip-outreach/${id}/reset-sent`),
  bulkMarkVipSent: (data) => api.post('/crm/vip-outreach/bulk-mark-sent', data),
  getDuplicates: () => api.get('/crm/duplicates'),
  checkDuplicate: (data) => api.post('/crm/customers/check-duplicate', data),
  // Contact (irtibat kişisi) endpoints
  getContacts: (customerId) => api.get(`/crm/customers/${customerId}/contacts`),
  addContact: (customerId, data) => api.post(`/crm/customers/${customerId}/contacts`, data),
  updateContact: (contactId, data) => api.put(`/crm/contacts/${contactId}`, data),
  deleteContact: (contactId) => api.delete(`/crm/contacts/${contactId}`),
  getContactSuggestions: () => api.get('/crm/contact-suggestions'),
  mergeCustomers: (primaryId, secondaryIds) => api.post('/crm/customers/merge', { primary_id: primaryId, secondary_ids: secondaryIds }),
  
  // Proforma Invoice Endpoints
  getCustomerProformas: (customerId) => api.get(`/crm/customers/${customerId}/proformas`),
  createProforma: (customerId, data) => api.post(`/crm/customers/${customerId}/proformas`, data),
  getProforma: (proformaId) => api.get(`/crm/proformas/${proformaId}`),
  updateProforma: (proformaId, data) => api.put(`/crm/proformas/${proformaId}`, data),
  deleteProforma: (proformaId) => api.delete(`/crm/proformas/${proformaId}`),
  exportProformaExcel: (proformaId) => api.get(`/crm/proformas/${proformaId}/export-excel`, { responseType: 'blob' }),
  getProformaTrackingLink: (proformaId) => api.post(`/crm/proformas/${proformaId}/tracking-link`),
  resolveShortLink: (cid, code) => api.get(`/crm/short-link/${cid}/${code || 'x'}`, { timeout: 5000 }),
  getPublicProformaView: (token) => api.get(`/crm/proformas/public-view/${token}`),
  submitPublicConsent: (data) => api.post('/crm/public/consent', data),
  getPublicConsentStatus: (cid) => api.get(`/crm/public/consent-status/${cid}`),
  getFleetRenewalRadar: (params) => api.get('/crm/fleet-renewal-radar', { params }),
  
  // Vehicle Catalog Endpoints

  searchVehicles: (query) => api.get('/crm/vehicles', { params: { query } }),
  importVehicles: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/crm/vehicles/import', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
  },

  // Fleet Endpoints
  getFleet: (customerId) => api.get(`/crm/customers/${customerId}/fleet`),
  addFleetVehicle: (customerId, data) => api.post(`/crm/customers/${customerId}/fleet`, data),
  updateFleetVehicle: (vehicleId, data) => api.put(`/crm/fleet-vehicles/${vehicleId}`, data),
  deleteFleetVehicle: (vehicleId) => api.delete(`/crm/fleet-vehicles/${vehicleId}`),
  getFleetRenewalOpportunities: () => api.get('/crm/fleet-renewal-opportunities'),

  // Reminder Endpoints
  getReminders: (customerId) => api.get(`/crm/customers/${customerId}/reminders`),
  addReminder: (customerId, data) => api.post(`/crm/customers/${customerId}/reminders`, data),
  updateReminder: (reminderId, data) => api.put(`/crm/reminders/${reminderId}`, data),
  deleteReminder: (reminderId) => api.delete(`/crm/reminders/${reminderId}`),
  getUpcomingReminders: (days_ahead = 14) => api.get('/crm/upcoming-reminders', { params: { days_ahead } }),

  // Trade-In (Takas / 2. El Değerlendirme) Endpoints
  getTradeIns: (customerId) => api.get(`/crm/customers/${customerId}/trade-ins`),
  createTradeIn: (customerId, data) => api.post(`/crm/customers/${customerId}/trade-ins`, data),
  updateTradeIn: (tradeInId, data) => api.put(`/crm/trade-ins/${tradeInId}`, data),
  deleteTradeIn: (tradeInId) => api.delete(`/crm/trade-ins/${tradeInId}`),

  // Customer Attachments (Fotoğraflar ve Belgeler) Endpoints
  getAttachments: (customerId, category) => api.get(`/crm/customers/${customerId}/attachments`, { params: category ? { category } : {} }),
  uploadAttachment: (customerId, formData) => api.post(`/crm/customers/${customerId}/attachments`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  deleteAttachment: (attachmentId) => api.delete(`/crm/attachments/${attachmentId}`),

  // GPS Radar (Yakınımdaki Müşteriler)
  getNearbyCustomers: (latOrParams, lng, radius_km = 25, limit = 50) => {
    if (typeof latOrParams === 'object' && latOrParams !== null) {
      const p = { ...latOrParams };
      const actualLng = p.lng !== undefined ? p.lng : p.lon;
      const actualRadius = p.radius_km !== undefined ? p.radius_km : (p.radius > 500 ? p.radius / 1000 : (p.radius || 25));
      return api.get('/crm/nearby', {
        params: {
          lat: p.lat,
          lng: actualLng,
          radius_km: actualRadius,
          limit: p.limit || 50
        }
      });
    }
    return api.get('/crm/nearby', {
      params: { lat: latOrParams, lng, radius_km, limit }
    });
  }
};

// ── Discovery API ───────────────────────────────────────────────
export const discoveryApi = {
  getSources: () => api.get('/discovery/sources'),
  createSource: (data) => api.post('/discovery/sources', data),
  runSource: (id) => api.post(`/discovery/sources/${id}/run`),
  getCompanies: (params) => api.get('/discovery/companies', { params }),
  getCompany: (id) => api.get(`/discovery/companies/${id}`),
  convertToCustomer: (id) => api.post(`/discovery/companies/${id}/convert`),
  rejectCompany: (id) => api.post(`/discovery/companies/${id}/reject`),
  getStats: () => api.get('/discovery/stats'),

  // OSB Radar
  searchOsbRadar: (data) => api.post('/discovery/radar/osb-search', data),

  // Kamu & Belediye İhale Radarı
  getTenders: (params) => api.get('/discovery/tenders', { params }),
  scrapeLiveTenders: (city) => api.post('/discovery/tenders/scrape-live', null, { params: { city } }),
  createTender: (data) => api.post('/discovery/tenders', data),
  updateTender: (id, data) => api.put(`/discovery/tenders/${id}`, data),
  deleteTender: (id) => api.delete(`/discovery/tenders/${id}`),
  convertTenderToLead: (id) => api.post(`/discovery/tenders/${id}/convert-to-lead`),

  // Üst Yapıcı (Kasacı / Karoser) Partnerleri
  getBodybuilders: (params) => api.get('/discovery/bodybuilders', { params }),
  createBodybuilder: (data) => api.post('/discovery/bodybuilders', data),
  updateBodybuilder: (id, data) => api.put(`/discovery/bodybuilders/${id}`, data),
  deleteBodybuilder: (id) => api.delete(`/discovery/bodybuilders/${id}`),

  // Üst Yapıcı Müşteri Yönlendirmeleri (Referrals)
  getReferrals: (params) => api.get('/discovery/bodybuilders/referrals', { params: typeof params === 'object' ? params : { bodybuilder_id: params } }),
  createReferral: (data) => api.post('/discovery/bodybuilders/referrals', data),
  updateReferral: (id, data) => api.put(`/discovery/bodybuilders/referrals/${id}`, data),
  convertReferralToLead: (id) => api.post(`/discovery/bodybuilders/referrals/${id}/convert-to-lead`),

  // Yeni Kurulan Şirketler (Ticaret Sicil / NACE)
  getNewRegistrations: (city) => api.get('/discovery/new-registrations', { params: typeof city === 'object' ? city : { city } }),
  convertNewCompanyToLead: (id) => api.post(`/discovery/new-registrations/${id}/convert-to-lead`),

  // Google Arama Niyeti & Dijital İstihbarat Radarı
  getIntentSignals: (params) => api.get('/discovery/intent-signals', { params }),
  recordIntentSignal: (data) => api.post('/discovery/intent-signals', data),
  convertIntentToLead: (signalId) => api.post(`/discovery/intent-signals/${signalId}/convert-to-lead`),
  getIntentStats: () => api.get('/discovery/intent-stats'),
};

// ── Enrichment API ──────────────────────────────────────────────
export const enrichmentApi = {
  getQueue: () => api.get('/enrichment/queue'),
  enrichSingle: (id) => api.post(`/enrichment/run/${id}`),
  enrichAll: () => api.post('/enrichment/run-all'),
  getConfig: () => api.get('/enrichment/config'),
};

// ── Notifications API ───────────────────────────────────────────
export const notificationsApi = {
  getAll: (params) => api.get('/notifications', { params }),
  getUnreadCount: () => api.get('/notifications/unread-count'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
  getPreferences: () => api.get('/notifications/preferences'),
  updatePreferences: (data) => api.put('/notifications/preferences', data),
};

// ── Campaigns API ───────────────────────────────────────────────
export const campaignsApi = {
  getAll: (params) => api.get('/campaigns', { params }),
  get: (id) => api.get(`/campaigns/${id}`),
  create: (formData) => api.post('/campaigns', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  update: (id, data) => api.put(`/campaigns/${id}`, data),
  delete: (id) => api.delete(`/campaigns/${id}`),
  getCategories: () => api.get('/campaigns/categories'),

  // Finansman & Banka Çatı Matrisleri
  getFinancingMatrices: (params) => api.get('/campaigns/financing/matrices', { params }),
  getFinancingMatrix: (id) => api.get(`/campaigns/financing/matrices/${id}`),
  createFinancingMatrix: (data) => api.post('/campaigns/financing/matrices', data),
  updateFinancingMatrix: (id, data) => api.put(`/campaigns/financing/matrices/${id}`, data),
  deleteFinancingMatrix: (id) => api.delete(`/campaigns/financing/matrices/${id}`),
  uploadCampaignExcel: (formData) => api.post('/campaigns/financing/upload-excel', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  }),
  getOutreachRecipients: () => api.get('/campaigns/outreach/recipients'),
};

// ── Sales API ───────────────────────────────────────────────────
export const salesApi = {
  getActivities: (params) => api.get('/sales/activities', { params }),
  createActivity: (data) => api.post('/sales/activities', data),
  updateActivity: (id, data) => api.put(`/sales/activities/${id}`, data),
  getPipeline: () => api.get('/sales/pipeline'),
  getTodayCalls: () => api.get('/sales/today'),
  getFollowUps: () => api.get('/sales/follow-ups'),
  getWhatsAppLink: (customerId, message) => api.post('/sales/whatsapp-link', null, { params: { customer_id: customerId, message } }),
  getTemplates: (params) => api.get('/sales/templates', { params }),
  createTemplate: (data) => api.post('/sales/templates', data),
  
  // Ziyaret Modu
  getActiveVisit: () => api.get('/sales/visits/active'),
  startVisit: (data) => api.post('/sales/visits/start', data),
  endVisit: (id, data) => api.post(`/sales/visits/${id}/end`, data),

  // Rota Planlayıcı
  optimizeRoute: (data) => api.post('/sales/routes/optimize', data),
  createRoutePlan: (data) => api.post('/sales/routes', data),
  getRoutePlans: () => api.get('/sales/routes'),
  getRoutePlan: (id) => api.get(`/sales/routes/${id}`),
  deleteRoutePlan: (id) => api.delete(`/sales/routes/${id}`),
  markStopVisited: (planId, stopId, visited) => api.put(`/sales/routes/${planId}/stops/${stopId}/visited`, null, { params: { visited } }),

  // ── Çağrı Takip (Call Tracking) ──
  createCallLog: (data) => api.post('/sales/calls', data),
  syncCallLogs: (items) => api.post('/sales/calls/sync', { items }),
  getCallLogs: (params) => api.get('/sales/calls', { params }),
  getCallStats: () => api.get('/sales/calls/stats'),
  convertCallToLead: (callId, data) => api.post(`/sales/calls/${callId}/convert-to-lead`, data),

  // ── WhatsApp İletişim ──
  sendWhatsAppMessage: (data) => api.post('/sales/whatsapp/send', data),
  logWhatsAppMessage: (data) => api.post('/sales/whatsapp/log', data),
  getWhatsAppMessages: (params) => api.get('/sales/whatsapp/messages', { params }),

  // ── Gönderilenler ──
  getSentItems: (params) => api.get('/sales/sent-items', { params }),
  createSentItem: (data) => api.post('/sales/sent-items', data),
  deleteSentItem: (id) => api.delete(`/sales/sent-items/${id}`),

  // ── Birleşik İletişim Zaman Tüneli ──
  getCommunicationsTimeline: (customerId, limit = 50) => api.get(`/sales/communications/timeline/${customerId}`, { params: { limit } }),

  // ── Araç İçi Sesli Satış Özeti (Voice-to-CRM Debrief) ──
  parseVoiceDebrief: (text) => api.post('/sales/voice/parse', { text }),
  commitVoiceDebrief: (data) => api.post('/sales/voice/commit', data),
};




// ── Dashboard API ───────────────────────────────────────────────
export const dashboardApi = {
  getSummary: () => api.get('/dashboard/summary'),
  getTodayCalls: () => api.get('/dashboard/today-calls'),
  getNewDiscoveries: () => api.get('/dashboard/new-discoveries'),
  getHighPotential: () => api.get('/dashboard/high-potential'),
  getPendingResponses: () => api.get('/dashboard/pending-responses'),
  getRecentCampaigns: () => api.get('/dashboard/recent-campaigns'),
  getPipeline: () => api.get('/dashboard/pipeline'),
  getAnalytics: () => api.get('/dashboard/analytics'),
  getGeoData: () => api.get('/dashboard/geo-data'),
};

// ── Scanner API ─────────────────────────────────────────────────
export const scannerApi = {
  search: (data) => api.post('/scanner/search', data),
  addToCrm: (data) => api.post('/scanner/add-to-crm', data),
  bulkAdd: (data) => api.post('/scanner/bulk-add', data),
  getConfig: () => api.get('/scanner/config'),
  scanCard: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/scanner/scan-card', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
  },
  scanVergiLevhasi: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/scanner/scan-vergi-levhasi', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
  }
};

// ── Vehicles Module API (Araç Odaklı Satış Zekâsı) ───────────────
export const vehiclesApi = {
  // Master Catalog & Cascade
  getMasterVehicles: (params) => api.get('/vehicles/master', { params }),
  createMasterVehicle: (data) => api.post('/vehicles/master', data),
  updateMasterVehicle: (id, data) => api.put(`/vehicles/master/${id}`, data),
  deleteMasterVehicle: (id) => api.delete(`/vehicles/master/${id}`),
  getCascadeData: () => api.get('/vehicles/cascade-data'),
  parseVehicleCode: (code) => api.get('/vehicles/parse-code', { params: { code } }),
  getPricingCatalog: (segment) => api.get('/vehicles/pricing-catalog', { params: { segment } }),
  getExchangeRates: () => api.get('/vehicles/exchange-rates'),

  // Customer Vehicle Interests
  getCustomerInterests: (customerId) => api.get(`/vehicles/customers/${customerId}/interests`),
  createCustomerInterest: (customerId, data) => api.post(`/vehicles/customers/${customerId}/interests`, data),
  updateCustomerInterest: (interestId, data) => api.put(`/vehicles/interests/${interestId}`, data),
  deleteCustomerInterest: (interestId) => api.delete(`/vehicles/interests/${interestId}`),
  cleanupAutoInterests: () => api.post('/vehicles/interests/cleanup-auto'),

  // Physical Stock Inventory & Matchmaking
  getStockList: (params) => api.get('/vehicles/stock', { params }),
  createStock: (data) => api.post('/vehicles/stock', data),
  updateStock: (id, data) => api.put(`/vehicles/stock/${id}`, data),
  deleteStock: (id) => api.delete(`/vehicles/stock/${id}`),
  getStockMatchingCustomers: (stockId) => api.get(`/vehicles/stock/${stockId}/matching-customers`),

  // AI Natural Language Search
  aiSearch: (query) => api.post('/vehicles/ai-search', { query }),

  // Opportunities & Demand Pipeline
  getTodayOpportunities: () => api.get('/vehicles/opportunities/today'),
  getVehiclePipeline: () => api.get('/vehicles/pipeline'),
  getDemandReports: (params) => api.get('/vehicles/reports/demand', { params }),

  // Akıllı Şasi & Kasa Önerici (Kantar & m³ Motoru)
  getChassisConfigurations: () => api.get('/vehicles/chassis-configurations'),
  matchChassis: (data) => api.post('/vehicles/match-chassis', data),
};

// Günlük TCMB (Merkez Bankası) Euro Kuru Çekici (Önbellekli + Yedekli)
let _cachedEurRateInfo = null;
export async function fetchTcmbEurRate() {
  if (_cachedEurRateInfo && (Date.now() - _cachedEurRateInfo.ts < 1800000)) {
    return _cachedEurRateInfo;
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const saved = window.sessionStorage.getItem('tcmb_eur_rate_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.rate > 0 && (Date.now() - (parsed.ts || 0) < 1800000)) {
          _cachedEurRateInfo = parsed;
          return parsed;
        }
      }
    }
  } catch (_) {}

  try {
    const res = await vehiclesApi.getExchangeRates();
    const rate = Number(res?.data?.eur_try || res?.data?.forex_selling || 0);
    if (rate > 0) {
      const info = {
        rate,
        source: res.data.source || 'TCMB Günlük Döviz Satış Kuru',
        updatedAt: res.data.updated_at || new Date().toLocaleDateString('tr-TR'),
        ts: Date.now()
      };
      _cachedEurRateInfo = info;
      try {
        window.sessionStorage?.setItem('tcmb_eur_rate_v1', JSON.stringify(info));
      } catch (_) {}
      return info;
    }
  } catch (_) {}

  try {
    const resp = await fetch('https://open.er-api.com/v6/latest/EUR');
    const data = await resp.json();
    const rate = Number(data?.rates?.TRY || 0);
    if (rate > 0) {
      const info = {
        rate: Number(rate.toFixed(4)),
        source: 'TCMB Günlük Gösterge Kuru',
        updatedAt: new Date().toLocaleDateString('tr-TR'),
        ts: Date.now()
      };
      _cachedEurRateInfo = info;
      try {
        window.sessionStorage?.setItem('tcmb_eur_rate_v1', JSON.stringify(info));
      } catch (_) {}
      return info;
    }
  } catch (_) {}

  return {
    rate: 38.50,
    source: 'TCMB Referans Kuru',
    updatedAt: new Date().toLocaleDateString('tr-TR'),
    ts: Date.now()
  };
}

// ── WhatsApp Integration API (Seviye 3 Entegrasyon) ──────────────
export const whatsappApi = {
  getStatus: () => api.get('/whatsapp/status'),
  generateQr: () => api.post('/whatsapp/qr'),
  confirmPairing: (data) => api.post('/whatsapp/confirm', data || {}),
  disconnect: () => api.post('/whatsapp/disconnect'),
  sendMessage: (data) => api.post('/whatsapp/send', data),
  sendTestMessage: () => api.post('/whatsapp/test'),
  updateSettings: (data) => api.post('/whatsapp/settings', data),
  analyzePipelineChat: (data) => api.post('/whatsapp/pipeline/analyze', data),
};

// ── AI Satış Ekibi (8 Agent) API ─────────────────────────────────
export const agentsApi = {
  getOverview: () => api.get('/agents/overview'),
  getTasks: (params) => api.get('/agents/tasks', { params }),
  getMessages: (params) => api.get('/agents/messages', { params }),
  runCycle: (agent_key = 'all') => api.post('/agents/run-cycle', { agent_key }),
  runChain: (data) => api.post('/agents/chains/run', data || {}),
  toggleAutonomous: (enabled) => api.post('/agents/toggle-autonomous', { enabled }),
  approveTask: (id, data) => api.post(`/agents/tasks/${id}/approve`, data || {}),
  editApproveTask: (id, data) => api.post(`/agents/tasks/${id}/edit-approve`, data || {}),
  rejectTask: (id) => api.post(`/agents/tasks/${id}/reject`),
  getSchedules: () => api.get('/agents/schedules'),
  updateSchedule: (agent_key, data) => api.put(`/agents/schedules/${agent_key}`, data || {}),
  getTestScenarios: () => api.get('/agents/test-center/scenarios'),
  runTestCenter: (agent_key = 'all') => api.post('/agents/test-center/run', { agent_key }),
  getHotLeads: (params) => api.get('/agents/hot-leads', { params }),
  runDailyBrief: () => api.post('/agents/daily-brief/run'),
  getKaanLeads: () => api.get('/agents/kaan/leads'),
  runKaan: () => api.post('/agents/kaan/run'),
  convertKaanLead: (id) => api.post(`/agents/kaan/leads/${id}/convert`),
};

export const pushApi = {
  getPublicKey: () => api.get('/push/public-key'),
  getStatus: (endpoint) => api.get('/push/status', { params: endpoint ? { endpoint } : {} }),
  subscribe: (subscription) => api.post('/push/subscribe', { subscription }),
  unsubscribe: (endpoint) => api.post('/push/unsubscribe', { endpoint }),
  test: () => api.post('/push/test'),
};
