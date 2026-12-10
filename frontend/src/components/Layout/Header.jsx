import { useLocation } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { FiSearch, FiMic, FiBarChart2, FiTruck, FiLogOut } from 'react-icons/fi';
import { useAuth } from '../../contexts/AuthContext';
import VehicleAISearchModal from '../Search/VehicleAISearchModal';
import VoiceDebriefModal from '../VoiceDebrief/VoiceDebriefModal';
import TCOCalculatorModal from '../TCO/TCOCalculatorModal';
import BodybuilderMatcherModal from '../Bodybuilder/BodybuilderMatcherModal';
import ThemeToggle from './ThemeToggle';

const PAGE_TITLES = {
  '/': 'Dashboard',
  '/customers': 'Müşteri yönetimi',
  '/customers/import': 'Müşteri içe aktar',
  '/discovery': 'Firma keşfi',
  '/sales': 'Satış takip',
  '/gonderilenler': 'Gönderilenler',
  '/campaigns': 'Kampanya & katalog',
  '/notifications': 'Bildirimler',
  '/vehicles/management': 'Araç yönetimi & talep raporları',
  '/contacts': 'Kişilerim',
  '/pipeline': 'Satış pipeline',
  '/workbench': 'Çalışma masası & operasyon',
  '/dashboard': 'Dashboard',
  '/vip-planlama': 'VIP link planlama',
  '/ai-ekip': 'AI satış ekibi',
  '/intent-radar': 'Canlı niyet radarı',
  '/routes': 'Rota planlama',
  '/scan-card': 'Kartvizit tara',
  '/map': 'Harita',
  '/proforma/quick': 'Hızlı proforma',
};

export default function Header() {
  const location = useLocation();
  const { logout } = useAuth();
  const [time, setTime] = useState(new Date());
  const [showAiSearch, setShowAiSearch] = useState(false);
  const [showVoiceDebrief, setShowVoiceDebrief] = useState(false);
  const [showTco, setShowTco] = useState(false);
  const [showBodybuilder, setShowBodybuilder] = useState(false);

  useEffect(() => {
    // Saat sadece SS:DD gösteriyor; her saniye yeniden çizmeye gerek yok
    const timer = setInterval(() => setTime(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowAiSearch(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const getTitle = () => {
    if (location.pathname.match(/^\/customers\/\d+$/)) return 'Müşteri detayı';
    if (location.pathname.match(/^\/customers\/\d+\/proforma\/new$/)) return 'Yeni proforma';
    if (location.pathname.match(/^\/proformas\/\d+$/)) return 'Proforma detayı';
    return PAGE_TITLES[location.pathname] || 'ERC müşteri portalı';
  };

  return (
    <>
      <header className="header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <h2 className="header-title">{getTitle()}</h2>
          <div className="header-status" style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'rgba(56, 189, 248, 0.08)',
            border: '1px solid rgba(56, 189, 248, 0.2)',
            borderRadius: '20px',
            padding: '2px 10px',
            fontSize: '11px',
            fontWeight: 700,
            color: '#38bdf8',
            letterSpacing: '0.4px'
          }}>
            <span style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: '#10b981',
              boxShadow: '0 0 8px #10b981'
            }} />
            Sistem açık
          </div>
        </div>

        <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          
          {/* Quick Field Tools Buttons */}
          <button
            type="button"
            onClick={() => setShowVoiceDebrief(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              background: 'rgba(0, 102, 255, 0.12)',
              color: '#60a5fa',
              border: '1px solid rgba(0, 102, 255, 0.35)',
              padding: '6px 12px', borderRadius: '8px',
              fontSize: '12px', fontWeight: '600', cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0, 102, 255, 0.22)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(0, 102, 255, 0.12)'; }}
            title="Sözlü konuşarak müşteri notu, takas ve takip tarihi ekle"
          >
            <FiMic size={14} color="#38bdf8" />
            <span className="header-btn-label">Sesli not</span>
          </button>

          <button
            type="button"
            onClick={() => setShowTco(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              background: 'rgba(16, 185, 129, 0.1)',
              color: '#34d399',
              border: '1px solid rgba(16, 185, 129, 0.3)',
              padding: '6px 12px', borderRadius: '8px',
              fontSize: '12px', fontWeight: '600', cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(16, 185, 129, 0.2)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(16, 185, 129, 0.1)'; }}
            title="Resmi bakım (25.000 / 40.000 / 60.000 km), yakıt ve TCO kıyaslama hesaplayıcı"
          >
            <FiBarChart2 size={14} color="#10b981" />
            <span className="header-btn-label">TCO kıyaslama</span>
          </button>

          <button
            type="button"
            onClick={() => setShowBodybuilder(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              background: 'rgba(245, 158, 11, 0.1)',
              color: '#fbbf24',
              border: '1px solid rgba(245, 158, 11, 0.3)',
              padding: '6px 12px', borderRadius: '8px',
              fontSize: '12px', fontWeight: '600', cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(245, 158, 11, 0.2)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(245, 158, 11, 0.1)'; }}
            title="Palet / İstiap tonajına göre şasi ve üst yapıcı eşleştir"
          >
            <FiTruck size={14} color="#f59e0b" />
            <span className="header-btn-label">Şasi & üst yapı</span>
          </button>

          <div
            onClick={() => setShowAiSearch(true)}
            className="flex items-center gap-2"
            style={{
              background: 'var(--bg-input)',
              padding: '6px 14px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              cursor: 'pointer',
              boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.4)',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.4)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-color)'; }}
          >
            <FiSearch color="#38bdf8" size={14} />
            <span className="header-search-text" style={{ color: '#e2e8f0', fontSize: '13px', fontWeight: 600 }}>
              Model, şasi veya müşteri ara...
            </span>
            <kbd style={{
              background: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.2)',
              borderRadius: '4px',
              padding: '1px 5px',
              fontSize: '11px',
              fontWeight: 700,
              color: '#f1f5f9',
              whiteSpace: 'nowrap',
              fontFamily: 'inherit'
            }}>Ctrl K</kbd>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', marginLeft: '8px' }}>
            <span style={{ fontSize: '14px', fontWeight: 800, color: '#ffffff', fontVariantNumeric: 'tabular-nums' }}>
              {time.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span style={{ fontSize: '11px', color: '#cbd5e1', fontWeight: 600 }}>
              {time.toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
          </div>

          <ThemeToggle compact />

          <button
            type="button"
            onClick={() => {
              if (window.confirm('Oturumu kapatmak istediğinize emin misiniz?')) {
                logout();
              }
            }}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              background: 'rgba(239, 68, 68, 0.08)',
              color: '#f87171',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              padding: '6px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              marginLeft: '6px',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)'; }}
            title="Sistemden güvenli çıkış yap"
          >
            <FiLogOut size={13} />
            <span>Çıkış yap</span>
          </button>
        </div>
      </header>

      <VehicleAISearchModal isOpen={showAiSearch} onClose={() => setShowAiSearch(false)} />
      <VoiceDebriefModal isOpen={showVoiceDebrief} onClose={() => setShowVoiceDebrief(false)} />
      <TCOCalculatorModal isOpen={showTco} onClose={() => setShowTco(false)} />
      <BodybuilderMatcherModal isOpen={showBodybuilder} onClose={() => setShowBodybuilder(false)} />
    </>
  );
}

