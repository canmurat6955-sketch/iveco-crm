import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiBell, FiPhone, FiMessageCircle, FiUser, FiX, FiZap } from 'react-icons/fi';
import { agentsApi } from '../../api/client';
import { openWhatsAppChat, toWhatsAppPhone } from '../../utils/openExternal';
import { enablePush, getPushState } from '../../utils/pushNotifications';

const PUSH_HINT_DISMISS_KEY = 'iveco_push_hint_dismissed_v1';

// Ajan özetlerindeki emoji ve köşeli etiketleri sade metne çevir
const clean = (s) => String(s || '')
  .replace(/\p{Extended_Pictographic}️?/gu, '')
  .replace(/\s{2,}/g, ' ')
  .trim();

function ageLabel(days) {
  if (days <= 0) return 'Bugün';
  if (days === 1) return 'Dün';
  return `${days} gün önce`;
}

/**
 * Dashboard'un en üstünde: Emre'nin yakaladığı, dönüş bekleyen sıcak müşteriler.
 * Tek dokunuşla WhatsApp'tan dönüş (görev onaylanır ve müşteri kartına işlenir).
 */
export default function HotLeadsStrip({ isMobile = false }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [pushState, setPushState] = useState('unknown');
  const [hintDismissed, setHintDismissed] = useState(() => {
    try { return window.localStorage.getItem(PUSH_HINT_DISMISS_KEY) === '1'; } catch { return false; }
  });
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await agentsApi.getHotLeads({ limit: isMobile ? 3 : 5 });
      setItems(res.data?.items || []);
      setTotal(res.data?.total || 0);
    } catch {
      // Dashboard'u bozmasın
    }
  }, [isMobile]);

  useEffect(() => {
    load();
    const t = setInterval(load, 120000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    getPushState().then(setPushState).catch(() => setPushState('unsupported'));
  }, []);

  const handleEnablePush = async () => {
    try {
      await enablePush();
      setPushState('enabled');
      toast.success('Bildirimler bu cihazda açıldı. Deneme bildirimi gönderildi.');
    } catch (err) {
      toast.error(err?.message || 'Bildirimler açılamadı.');
      getPushState().then(setPushState).catch(() => {});
    }
  };

  const dismissHint = () => {
    setHintDismissed(true);
    try { window.localStorage.setItem(PUSH_HINT_DISMISS_KEY, '1'); } catch {}
  };

  const handleWhatsApp = async (lead) => {
    const text = lead.whatsapp_message || `Merhaba, IVECO ERC Samsun'dan Can Murat. Fiyat ekranımızı incelediğinizi gördüm, yardımcı olabileceğim bir konu var mı?`;
    openWhatsAppChat(lead.phone, text);
    setBusyId(lead.id);
    try {
      await agentsApi.approveTask(lead.id, { sent_via_whatsapp: true });
      setItems((prev) => prev.filter((x) => x.id !== lead.id));
      setTotal((n) => Math.max(0, n - 1));
    } catch {
      toast.error('Görev kapatılamadı; AI satış ekibi ekranından kontrol edin.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDismiss = async (lead) => {
    setBusyId(lead.id);
    try {
      await agentsApi.rejectTask(lead.id);
      setItems((prev) => prev.filter((x) => x.id !== lead.id));
      setTotal((n) => Math.max(0, n - 1));
    } catch {
      toast.error('İşlem yapılamadı.');
    } finally {
      setBusyId(null);
    }
  };

  const showPushHint = !hintDismissed && (pushState === 'off' || pushState === 'ios_needs_install');

  if (items.length === 0 && !showPushHint) return null;

  const btn = {
    display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', borderRadius: 8,
    fontSize: 12, fontWeight: 700, cursor: 'pointer', textDecoration: 'none', whiteSpace: 'nowrap',
  };

  return (
    <div
      className="card"
      style={{
        marginBottom: 16,
        padding: isMobile ? 14 : 16,
        borderLeft: '4px solid #f59e0b',
      }}
    >
      {items.length > 0 && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FiZap size={16} style={{ color: '#f59e0b' }} />
              <strong style={{ fontSize: 15, color: 'var(--text-heading)' }}>Dönüş bekleyen sıcak müşteriler</strong>
              <span className="badge badge-amber">{total}</span>
            </div>
            <Link to="/ai-ekip" style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-blue-light)' }}>
              Tümünü gör
            </Link>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {items.map((lead) => {
              const urgent = lead.days_left <= 2;
              const hasPhone = Boolean(toWhatsAppPhone(lead.phone));
              return (
                <div
                  key={lead.id}
                  style={{
                    display: 'flex',
                    flexDirection: isMobile ? 'column' : 'row',
                    alignItems: isMobile ? 'stretch' : 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary)',
                    opacity: busyId === lead.id ? 0.6 : 1,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>
                      {clean(lead.company_name) || 'Sıcak ziyaretçi'}
                      {lead.city ? <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}> · {lead.city}</span> : null}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, overflowWrap: 'anywhere' }}>
                      {clean(lead.summary).split(' • Kaynak:')[0]}
                    </div>
                    <div style={{ fontSize: 11, marginTop: 3, color: urgent ? '#f59e0b' : 'var(--text-muted)', fontWeight: urgent ? 700 : 500 }}>
                      {ageLabel(lead.age_days)} · {lead.days_left > 0 ? `${lead.days_left} gün sonra arşivlenir` : 'Bugün arşivlenir'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flexShrink: 0 }}>
                    {hasPhone && (
                      <button
                        type="button"
                        disabled={busyId === lead.id}
                        onClick={() => handleWhatsApp(lead)}
                        style={{ ...btn, border: 'none', background: '#16a34a', color: '#fff' }}
                      >
                        <FiMessageCircle size={13} /> WhatsApp'tan dön
                      </button>
                    )}
                    {hasPhone && (
                      <a href={`tel:+${toWhatsAppPhone(lead.phone)}`} style={{ ...btn, border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                        <FiPhone size={13} /> Ara
                      </a>
                    )}
                    {lead.customer_id && (
                      <Link to={`/customers/${lead.customer_id}`} style={{ ...btn, border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                        <FiUser size={13} /> Kart
                      </Link>
                    )}
                    <button
                      type="button"
                      disabled={busyId === lead.id}
                      onClick={() => handleDismiss(lead)}
                      title="Bu müşteri için dönüş gerekmiyor"
                      style={{ ...btn, border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-muted)' }}
                    >
                      <FiX size={13} /> Gerek yok
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {showPushHint && (
        <div
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap',
            marginTop: items.length > 0 ? 12 : 0,
            paddingTop: items.length > 0 ? 12 : 0,
            borderTop: items.length > 0 ? '1px solid var(--border-color)' : 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text-secondary)' }}>
            <FiBell size={15} style={{ color: '#f59e0b', flexShrink: 0 }} />
            {pushState === 'ios_needs_install'
              ? 'iPhone\'da bildirim almak için Paylaş > Ana Ekrana Ekle ile uygulamayı yükleyip oradan açın.'
              : 'Sıcak müşteri geldiğinde ve her sabah 08:00 özetinde telefona bildirim alın.'}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {pushState === 'off' && (
              <button type="button" onClick={handleEnablePush} className="btn btn-primary btn-sm">
                Bildirimleri aç
              </button>
            )}
            <button type="button" onClick={dismissHint} className="btn btn-secondary btn-sm">
              Kapat
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
