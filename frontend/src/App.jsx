import { isCustomerHost } from './utils/publicUrl';
import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { VisitProvider } from './contexts/VisitContext';
import MainLayout from './components/Layout/MainLayout';
import Login from './pages/Login';
import { WhatsAppProvider } from './contexts/WhatsAppContext';
import { CallProvider } from './contexts/CallContext';

// Yeni sürüm yayınlandığında müşterinin telefonunda eski JS paketi (chunk) önbellekte kaldıysa
// hata ekranı göstermek yerine önbelleği temizleyip sayfayı otomatik yeniler:
function lazyWithRetry(factory) {
  return lazy(() =>
    factory().catch((err) => {
      if (typeof window !== 'undefined') {
        const key = 'iveco_chunk_reload_ts';
        const lastReload = Number(window.sessionStorage.getItem(key) || 0);
        if (Date.now() - lastReload > 10000) {
          window.sessionStorage.setItem(key, String(Date.now()));
          if ('caches' in window) {
            caches.keys().then((names) => names.forEach((n) => caches.delete(n))).catch(() => {});
          }
          window.location.reload();
          return new Promise(() => {});
        }
      }
      throw err;
    })
  );
}

// Sayfalar ihtiyaç anında yüklenir (code splitting): ilk açılışta tüm uygulama inmez.
const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const CustomerList = lazyWithRetry(() => import('./pages/CRM/CustomerList'));
const VipOutreachPlanner = lazyWithRetry(() => import('./pages/CRM/VipOutreachPlanner'));
const AgentHub = lazyWithRetry(() => import('./pages/Agents/AgentHub'));
const CustomerDetail = lazyWithRetry(() => import('./pages/CRM/CustomerDetail'));
const ImportCustomers = lazyWithRetry(() => import('./pages/CRM/ImportCustomers'));
const CampaignList = lazyWithRetry(() => import('./pages/Campaigns/CampaignList'));
const SalesActivity = lazyWithRetry(() => import('./pages/Sales/SalesActivity'));
const SentItems = lazyWithRetry(() => import('./pages/Sales/SentItems'));
const Pipeline = lazyWithRetry(() => import('./pages/Sales/Pipeline'));
const NotificationCenter = lazyWithRetry(() => import('./pages/Notifications/NotificationCenter'));
const DiscoveryList = lazyWithRetry(() => import('./pages/Discovery/DiscoveryList'));
const IntentRadar = lazyWithRetry(() => import('./pages/Discovery/IntentRadar'));
const RoutePlanner = lazyWithRetry(() => import('./pages/Sales/RoutePlanner'));
const CardScanner = lazyWithRetry(() => import('./pages/CRM/CardScanner'));
const MapPage = lazyWithRetry(() => import('./pages/CRM/Map'));
const ProformaNew = lazyWithRetry(() => import('./pages/CRM/ProformaNew'));
const ProformaDetail = lazyWithRetry(() => import('./pages/CRM/ProformaDetail'));
const ProformaQuick = lazyWithRetry(() => import('./pages/CRM/ProformaQuick'));
const VehicleManagement = lazyWithRetry(() => import('./pages/Vehicles/VehicleManagement'));
const PersonalContacts = lazyWithRetry(() => import('./pages/Contacts/PersonalContacts'));
const Workbench = lazyWithRetry(() => import('./pages/Workbench/Workbench'));
const PublicProposalView = lazyWithRetry(() => import('./pages/Public/PublicProposalView'));
const CustomerShortLink = lazyWithRetry(() => import('./pages/Public/ShortLinkGate').then((m) => ({ default: m.CustomerShortLink })));
const AdrShortLink = lazyWithRetry(() => import('./pages/Public/ShortLinkGate').then((m) => ({ default: m.AdrShortLink })));
const BankShortLink = lazyWithRetry(() => import('./pages/Public/ShortLinkGate').then((m) => ({ default: m.BankShortLink })));
const PublicVehicleFinder = lazyWithRetry(() => import('./pages/Public/PublicVehicleFinder'));

const PageLoader = () => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '40vh', color: 'var(--text-muted)' }}>
    <div className="loading-pulse"></div>
  </div>
);

const page = (Comp) => <Suspense fallback={<PageLoader />}><Comp /></Suspense>;

function isPublicCatalogHost() {
  if (typeof window === 'undefined') return false;
  return isCustomerHost(window.location.hostname);
}

function isSharedPortalVisit(location) {
  if (isPublicCatalogHost()) return true;
  const search = location?.search || '';
  if (search) {
    const params = new URLSearchParams(search);
    const portalKeys = ['ref', 'src', 'source', 'partner', 'protokol', 'dernek', 'oda', 'cid', 'customer_id', 'company', 'firma', 'phone', 'tel', 'sector', 'model', 'arac', 'tab', 'discount', 'indirim', 'bank', 'banka', 'groups', 'araclar'];
    if (portalKeys.some(k => params.has(k))) return true;
  }
  if (typeof document !== 'undefined' && document.referrer) {
    const r = document.referrer.toLowerCase();
    if (r.includes('linkedin') || r.includes('lnkd.in') || r.includes('instagram') || r.includes('facebook') || r.includes('fb.') || r.includes('t.co')) {
      return true;
    }
  }
  return false;
}

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  const isRoot = location.pathname === '/' || location.pathname === '';

  // Eğer müşteri domainindeyse (erc-samsun.onrender.com) veya paylaşım parametresi (?ref=...) varsa
  // doğrudan Müşteri Fiyat Listesi Portalını aç!
  if (isRoot && isSharedPortalVisit(location)) {
    return page(PublicVehicleFinder);
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: 'var(--bg-primary)', color: 'var(--text-muted)' }}>
        <div className="loading-pulse"></div>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  const isCatalogDomain = isPublicCatalogHost();

  // Müşteri domaini (erc-samsun.onrender.com) üzerinde YÖNETİCİ GİRİŞİ HİÇBİR ZAMAN AÇILMAZ;
  // tüm linkler (ana sayfa dahil) doğrudan Müşteri Fiyat Listesi Portalını açar.
  if (isCatalogDomain) {
    return (
      <Routes>
        <Route path="/m/:token" element={page(CustomerShortLink)} />
        <Route path="/b/:bank" element={page(BankShortLink)} />
        <Route path="/adr" element={page(AdrShortLink)} />
        <Route path="/p/:token" element={page(PublicProposalView)} />
        <Route path="/proformas/view/:token" element={page(PublicProposalView)} />
        <Route path="*" element={page(PublicVehicleFinder)} />
      </Routes>
    );
  }

  return (
    <AuthProvider>
      <VisitProvider>
        <WhatsAppProvider>
          <CallProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/yonetici" element={<Login />} />
              <Route path="/panel" element={<Login />} />
              <Route path="/admin" element={<Login />} />
              <Route path="/crm" element={<Login />} />
              <Route path="/m/:token" element={page(CustomerShortLink)} />
              <Route path="/b/:bank" element={page(BankShortLink)} />
              <Route path="/adr" element={page(AdrShortLink)} />
              <Route path="/p/:token" element={page(PublicProposalView)} />
              <Route path="/proformas/view/:token" element={page(PublicProposalView)} />
              <Route path="/arac-secici" element={page(PublicVehicleFinder)} />
              <Route path="/ozel-teklif" element={page(PublicVehicleFinder)} />
              <Route path="/musteri" element={page(PublicVehicleFinder)} />
              <Route path="/fiyat-listesi" element={page(PublicVehicleFinder)} />
              <Route path="/arac-fiyatlari" element={page(PublicVehicleFinder)} />
              <Route path="/ust-yapi" element={page(PublicVehicleFinder)} />
              <Route path="/krediler" element={page(PublicVehicleFinder)} />
              <Route path="/sorular" element={page(PublicVehicleFinder)} />
              <Route path="/sss" element={page(PublicVehicleFinder)} />
              <Route path="/tco" element={page(PublicVehicleFinder)} />
              <Route path="/karsilastirma" element={page(PublicVehicleFinder)} />
              <Route path="/rakip-analizi" element={page(PublicVehicleFinder)} />
              <Route path="/filo-hesaplayici" element={page(PublicVehicleFinder)} />
              <Route path="/akilli-kasa" element={page(PublicVehicleFinder)} />
              <Route path="/iveco-finansman" element={page(PublicVehicleFinder)} />
              <Route path="/test/finansman" element={page(PublicVehicleFinder)} />
              <Route path="/" element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>

                <Route index element={page(Dashboard)} />
                <Route path="dashboard" element={page(Dashboard)} />
                <Route path="workbench" element={page(Workbench)} />
                <Route path="customers" element={page(CustomerList)} />
                <Route path="vip-planlama" element={page(VipOutreachPlanner)} />
                <Route path="ai-ekip" element={page(AgentHub)} />
                <Route path="customers/:id" element={page(CustomerDetail)} />
                <Route path="customers/import" element={page(ImportCustomers)} />
                <Route path="contacts" element={page(PersonalContacts)} />
                <Route path="campaigns" element={page(CampaignList)} />
                <Route path="sales" element={page(SalesActivity)} />
                <Route path="gonderilenler" element={page(SentItems)} />
                <Route path="pipeline" element={page(Pipeline)} />
                <Route path="notifications" element={page(NotificationCenter)} />
                <Route path="discovery" element={page(DiscoveryList)} />
                <Route path="intent-radar" element={page(IntentRadar)} />
                <Route path="routes" element={page(RoutePlanner)} />
                <Route path="scan-card" element={page(CardScanner)} />
                <Route path="map" element={page(MapPage)} />
                <Route path="customers/:customerId/proforma/new" element={page(ProformaNew)} />
                <Route path="proformas/:id" element={page(ProformaDetail)} />
                <Route path="proforma/quick" element={page(ProformaQuick)} />
                <Route path="vehicles/management" element={page(VehicleManagement)} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </CallProvider>
        </WhatsAppProvider>
      </VisitProvider>
    </AuthProvider>
  );
}
