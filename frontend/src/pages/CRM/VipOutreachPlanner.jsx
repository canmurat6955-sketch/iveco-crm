import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { crmApi } from '../../api/client';
import { sendCustomerVipPortalWhatsApp, buildCustomerVipPortalLink } from '../../utils/whatsapp';
import toast from 'react-hot-toast';
import {
  FiSend, FiCheckCircle, FiSearch, FiRefreshCw, FiPhone,
  FiExternalLink, FiMapPin, FiUser, FiCopy, FiRotateCcw, FiFilter
} from 'react-icons/fi';

const DAILY_GOAL_OPTIONS = [20, 30, 50, 100];

const TONE_OPTIONS = [
  { id: 'new_lead', label: '🏢 Kurumsal İlk Temas' },
  { id: 'friendly', label: '🤝 Samimi Esnaf' },
  { id: 'corporate_fleet', label: '🚛 Kurumsal Filo & KDV' },
];

export default function VipOutreachPlanner() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [city, setCity] = useState('all');
  const [statusFilter, setStatusFilter] = useState('ready'); // ready | sent | landline_only | all
  const [sourceFilter, setSourceFilter] = useState('all');   // all | erc_oto_excel | crm
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [tone, setTone] = useState('new_lead');
  const [dailyGoal, setDailyGoal] = useState(() => {
    try {
      return Number(localStorage.getItem('iveco_vip_daily_goal')) || 30;
    } catch {
      return 30;
    }
  });
  const [busyId, setBusyId] = useState(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);

  const loadPlan = useCallback(async () => {
    setLoading(true);
    try {
      const res = await crmApi.getVipOutreachPlan({
        city: city === 'all' ? undefined : city,
        status_filter: statusFilter,
        source_filter: sourceFilter,
        search: search || undefined,
        page,
        page_size: 30,
      });
      setData(res.data);
    } catch (err) {
      toast.error('VIP planlama listesi yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [city, statusFilter, sourceFilter, search, page]);

  useEffect(() => {
    loadPlan();
  }, [loadPlan]);

  // Tarayıcı localStorage'da kayıtlı eski Vergi Radarı / Dashboard gönderimlerini otomatik canlı CRM'e aktar
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('iveco_year_end_tax_sent_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const phones = Object.keys(parsed || {}).filter(Boolean);
      if (phones.length === 0) return;
      const syncFlag = 'iveco_tax_sent_synced_count_v1';
      if (Number(window.localStorage.getItem(syncFlag) || 0) === phones.length) return;
      crmApi.bulkMarkVipSent({ phones, note: '[Tarayıcı Geçmişi] Daha önce gönderilen VIP/Vergi Radarı linki eşitlendi.' })
        .then((res) => {
          window.localStorage.setItem(syncFlag, String(phones.length));
          const newly = res.data?.newly_marked || 0;
          if (newly > 0) {
            toast.success(`🔄 Tarayıcınızdan ${newly} eski VIP gönderimi canlı CRM ile eşitlendi!`);
            loadPlan();
          }
        })
        .catch(() => {});
    } catch {}
  }, [loadPlan]);

  const handleBulkMarkSubmit = async () => {
    const lines = bulkText.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
    if (lines.length === 0) {
      toast.error('Lütfen en az bir telefon numarası veya firma adı yapıştırın');
      return;
    }
    const phones = [];
    const names = [];
    for (const line of lines) {
      const digits = line.replace(/\D/g, '');
      if (digits.length >= 10) {
        phones.push(digits);
      } else if (line.length >= 4) {
        names.push(line);
      }
    }
    setBulkSubmitting(true);
    try {
      const res = await crmApi.bulkMarkVipSent({ phones, names, note: '[Toplu İşaretleme] Daha önce WhatsApp ile VIP link gönderildi.' });
      const d = res.data || {};
      toast.success(`✅ ${d.newly_marked || 0} yeni müşteri "VIP Atıldı" işaretlendi (${d.already_marked || 0} zaten işaretliydi).`);
      setBulkText('');
      setShowBulkModal(false);
      loadPlan();
    } catch {
      toast.error('Toplu işaretleme sırasında hata oluştu');
    } finally {
      setBulkSubmitting(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const handleGoalChange = (g) => {
    setDailyGoal(g);
    try {
      localStorage.setItem('iveco_vip_daily_goal', String(g));
    } catch {}
  };

  const handleSyncExisting = async () => {
    setSyncing(true);
    try {
      const res = await crmApi.syncExistingVipLinks();
      const d = res.data || {};
      toast.success(`Tarama tamamlandı: ${d.opened_marked || 0} inceleyen, ${d.sent_marked || 0} gönderilmiş kayıt eşitlendi`);
      loadPlan();
    } catch {
      toast.error('Eşitleme sırasında hata oluştu');
    } finally {
      setSyncing(false);
    }
  };

  const handleSendVip = async (cust) => {
    if (!cust.phone) {
      toast.error('Bu müşterinin GSM numarası bulunmuyor');
      return;
    }
    setBusyId(cust.id);
    try {
      // 1. WhatsApp'ta kişiye özel VIP mesajı direkt aç
      sendCustomerVipPortalWhatsApp(cust, { tone, skipModal: true });
      // 2. Canlı CRM'de "VIP Link Atıldı" olarak işaretle (bir daha çift gönderim olmasın)
      await crmApi.markVipLinkSent(cust.id, {
        status: 'sent',
        note: `[VIP Planlama - ${tone}] Kişiye özel VIP Dijital Showroom linki WhatsApp ile gönderildi.`,
      });
      toast.success(`✅ ${cust.company_name} — VIP link açıldı ve "Atıldı" olarak işaretlendi`);
      // Optimistik güncelleme
      setData((prev) => {
        if (!prev) return prev;
        const wasPending = !cust.vip_link_status;
        return {
          ...prev,
          summary: {
            ...prev.summary,
            ready_gsm_pending: Math.max(0, (prev.summary?.ready_gsm_pending || 0) - (wasPending ? 1 : 0)),
            already_sent_or_opened: (prev.summary?.already_sent_or_opened || 0) + (wasPending ? 1 : 0),
            sent_today: (prev.summary?.sent_today || 0) + (wasPending ? 1 : 0),
          },
          items: statusFilter === 'ready'
            ? prev.items.filter((x) => x.id !== cust.id)
            : prev.items.map((x) =>
                x.id === cust.id
                  ? { ...x, vip_link_status: x.vip_link_status === 'opened' ? 'opened' : 'sent', vip_link_sent_at: new Date().toISOString() }
                  : x
              ),
        };
      });
    } catch {
      toast.error('Gönderim durumu kaydedilemedi');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAlreadySent = async (cust) => {
    setBusyId(cust.id);
    try {
      await crmApi.markVipLinkSent(cust.id, {
        status: 'sent',
        note: '[VIP Planlama] Daha önce gönderildi olarak manuel işaretlendi.',
      });
      toast.success(`✓ ${cust.company_name} "VIP Atıldı" olarak işaretlendi`);
      loadPlan();
    } catch {
      toast.error('İşaretlenemedi');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetSent = async (cust) => {
    setBusyId(cust.id);
    try {
      await crmApi.resetVipLinkSent(cust.id);
      toast.success(`↺ ${cust.company_name} tekrar gönderim kuyruğuna alındı`);
      loadPlan();
    } catch {
      toast.error('Sıfırlanamadı');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyLink = (cust) => {
    const link = buildCustomerVipPortalLink(cust);
    navigator.clipboard.writeText(link);
    toast.success(`📋 ${cust.company_name} VIP linki kopyalandı`);
  };

  const summary = data?.summary || {};
  const cityBreakdown = data?.city_breakdown || [];
  const items = data?.items || [];
  const sentToday = summary.sent_today || 0;
  const goalPct = Math.min(100, Math.round((sentToday / Math.max(1, dailyGoal)) * 100));

  const topCities = cityBreakdown.slice(0, 10);

  return (
    <div style={{ padding: '16px', maxWidth: '1400px', margin: '0 auto', color: '#f8fafc' }}>
      {/* Üst Başlık */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        marginBottom: '18px',
        padding: '16px 20px',
        borderRadius: '14px',
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.95) 0%, rgba(30, 58, 138, 0.45) 100%)',
        border: '1px solid rgba(56, 189, 248, 0.3)',
      }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px', color: '#f8fafc' }}>
            👑 VIP Link Gönderim & Planlama Merkezi
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#94a3b8' }}>
            Daha önce VIP link attıklarınız otomatik elenir; kalan tüm ERC + CRM müşterilerinizi şehir şehir planlayıp tek tıkla WhatsApp&apos;tan gönderin.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setShowBulkModal(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 14px', borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.16)', border: '1px solid rgba(16, 185, 129, 0.45)',
              color: '#6ee7b7', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer',
            }}
          >
            <FiCheckCircle size={14} /> Toplu Atıldı İşaretle
          </button>
          <button
            type="button"
            onClick={handleSyncExisting}
            disabled={syncing}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 14px', borderRadius: '10px',
              background: 'rgba(245, 158, 11, 0.16)', border: '1px solid rgba(245, 158, 11, 0.45)',
              color: '#fbbf24', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer',
            }}
          >
            <FiRefreshCw className={syncing ? 'spin' : ''} size={14} />
            {syncing ? 'Taranıyor...' : 'Atılan VIP Linkleri Eşitle'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/customers')}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '9px 14px', borderRadius: '10px',
              background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.14)',
              color: '#e2e8f0', fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer',
            }}
          >
            Müşteri Listesine Dön
          </button>
        </div>
      </div>

      {/* KPI Özet Kartları + Günlük Hedef */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '12px',
        marginBottom: '16px',
      }}>
        <div
          onClick={() => { setStatusFilter('ready'); setPage(1); }}
          style={{
            padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
            background: statusFilter === 'ready' ? 'rgba(16, 185, 129, 0.18)' : 'rgba(15, 23, 42, 0.85)',
            border: `1px solid ${statusFilter === 'ready' ? '#10b981' : 'rgba(148,163,184,0.2)'}`,
          }}
        >
          <div style={{ fontSize: '0.75rem', color: '#6ee7b7', fontWeight: 700 }}>🟢 GÖNDERİME HAZIR (GSM VAR)</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px', color: '#ecfdf5' }}>
            {(summary.ready_gsm_pending || 0).toLocaleString('tr-TR')}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Henüz VIP link atılmamış cep telefonlu firma</div>
        </div>

        <div
          onClick={() => { setStatusFilter('sent'); setPage(1); }}
          style={{
            padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
            background: statusFilter === 'sent' ? 'rgba(56, 189, 248, 0.18)' : 'rgba(15, 23, 42, 0.85)',
            border: `1px solid ${statusFilter === 'sent' ? '#38bdf8' : 'rgba(148,163,184,0.2)'}`,
          }}
        >
          <div style={{ fontSize: '0.75rem', color: '#7dd3fc', fontWeight: 700 }}>✅ VIP LİNK ATILDI / İNCELEDİ</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px', color: '#f0f9ff' }}>
            {(summary.already_sent_or_opened || 0).toLocaleString('tr-TR')}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
            👀 {summary.already_opened || 0} tıklayıp inceledi • 📤 {summary.already_sent || 0} gönderildi
          </div>
        </div>

        <div
          onClick={() => { setStatusFilter('landline_only'); setPage(1); }}
          style={{
            padding: '14px 16px', borderRadius: '12px', cursor: 'pointer',
            background: statusFilter === 'landline_only' ? 'rgba(245, 158, 11, 0.18)' : 'rgba(15, 23, 42, 0.85)',
            border: `1px solid ${statusFilter === 'landline_only' ? '#f59e0b' : 'rgba(148,163,184,0.2)'}`,
          }}
        >
          <div style={{ fontSize: '0.75rem', color: '#fcd34d', fontWeight: 700 }}>☎️ SADECE SABİT HAT</div>
          <div style={{ fontSize: '1.7rem', fontWeight: 900, marginTop: '4px', color: '#fffbeb' }}>
            {(summary.landline_only || 0).toLocaleString('tr-TR')}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Aranıp GSM istenecek firmalar</div>
        </div>

        <div style={{
          padding: '14px 16px', borderRadius: '12px',
          background: 'rgba(15, 23, 42, 0.85)',
          border: '1px solid rgba(168, 85, 247, 0.35)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', color: '#d8b4fe', fontWeight: 700 }}>🎯 BUGÜNKÜ HEDEF</span>
            <div style={{ display: 'flex', gap: '4px' }}>
              {DAILY_GOAL_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => handleGoalChange(g)}
                  style={{
                    padding: '2px 6px', borderRadius: '6px', fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer',
                    background: dailyGoal === g ? '#a855f7' : 'rgba(255,255,255,0.08)',
                    color: dailyGoal === g ? '#fff' : '#cbd5e1', border: 'none',
                  }}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 900, marginTop: '4px', color: '#faf5ff' }}>
            {sentToday} / {dailyGoal} <span style={{ fontSize: '0.85rem', color: '#c084fc' }}>({goalPct}%)</span>
          </div>
          <div style={{ height: '7px', borderRadius: '99px', background: 'rgba(255,255,255,0.1)', marginTop: '6px', overflow: 'hidden' }}>
            <div style={{ width: `${goalPct}%`, height: '100%', background: 'linear-gradient(90deg, #a855f7, #22c55e)', transition: 'width 0.3s' }} />
          </div>
        </div>
      </div>

      {/* İl Bazlı Planlama Şeridi */}
      <div style={{
        marginBottom: '14px',
        padding: '12px 14px',
        borderRadius: '12px',
        background: 'rgba(15, 23, 42, 0.85)',
        border: '1px solid rgba(148, 163, 184, 0.18)',
      }}>
        <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#94a3b8', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <FiMapPin size={13} color="#38bdf8" /> İL BAZLI GÖNDERİM PLANLAMA (Tıklayıp o ili süzün):
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          <button
            type="button"
            onClick={() => { setCity('all'); setPage(1); }}
            style={{
              padding: '6px 11px', borderRadius: '9px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer',
              background: city === 'all' ? '#0284c7' : 'rgba(255,255,255,0.05)',
              color: city === 'all' ? '#fff' : '#cbd5e1',
              border: `1px solid ${city === 'all' ? '#38bdf8' : 'rgba(255,255,255,0.1)'}`,
            }}
          >
            🇹🇷 Tüm İller ({(summary.ready_gsm_pending || 0).toLocaleString('tr-TR')})
          </button>
          {topCities.map((c) => (
            <button
              key={c.city}
              type="button"
              onClick={() => { setCity(c.city); setPage(1); }}
              style={{
                padding: '6px 11px', borderRadius: '9px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer',
                background: city === c.city ? '#0284c7' : 'rgba(255,255,255,0.05)',
                color: city === c.city ? '#fff' : '#e2e8f0',
                border: `1px solid ${city === c.city ? '#38bdf8' : 'rgba(255,255,255,0.1)'}`,
              }}
            >
              {c.city}{' '}
              <span style={{ color: city === c.city ? '#bae6fd' : '#34d399', fontWeight: 800 }}>
                {c.ready_gsm}
              </span>
              {c.sent_or_opened > 0 && (
                <span style={{ color: '#94a3b8', fontSize: '0.7rem', marginLeft: '4px' }}>
                  (✓{c.sent_or_opened})
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setCity('other'); setPage(1); }}
            style={{
              padding: '6px 11px', borderRadius: '9px', fontSize: '0.77rem', fontWeight: 700, cursor: 'pointer',
              background: city === 'other' ? '#0284c7' : 'rgba(255,255,255,0.05)',
              color: city === 'other' ? '#fff' : '#cbd5e1',
              border: `1px solid ${city === 'other' ? '#38bdf8' : 'rgba(255,255,255,0.1)'}`,
            }}
          >
            Diğer İller
          </button>
        </div>
      </div>

      {/* Filtre & Mesaj Tonu Barı */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: '14px', padding: '12px 14px', borderRadius: '12px',
        background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(148,163,184,0.18)',
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', flex: '1 1 360px' }}>
          <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: '340px' }}>
            <FiSearch size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Firma adı, ilçe veya telefon ara..."
              style={{
                width: '100%', padding: '8px 10px 8px 32px', borderRadius: '9px',
                background: 'rgba(2, 6, 23, 0.7)', border: '1px solid rgba(148,163,184,0.25)',
                color: '#f8fafc', fontSize: '0.82rem',
              }}
            />
          </div>

          <select
            value={sourceFilter}
            onChange={(e) => { setSourceFilter(e.target.value); setPage(1); }}
            style={{
              padding: '8px 10px', borderRadius: '9px',
              background: 'rgba(2, 6, 23, 0.85)', border: '1px solid rgba(148,163,184,0.25)',
              color: '#f8fafc', fontSize: '0.8rem', fontWeight: 600,
            }}
          >
            <option value="all">Tüm Kaynaklar</option>
            <option value="erc_oto_excel">Sadece ERC OTO Excel</option>
            <option value="crm">Sadece Mevcut CRM</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            style={{
              padding: '8px 10px', borderRadius: '9px',
              background: 'rgba(2, 6, 23, 0.85)', border: '1px solid rgba(148,163,184,0.25)',
              color: '#f8fafc', fontSize: '0.8rem', fontWeight: 600,
            }}
          >
            <option value="ready">🟢 Gönderime Hazır (GSM Var)</option>
            <option value="sent">✅ VIP Link Atıldı / İnceledi</option>
            <option value="landline_only">☎️ Sadece Sabit Hat</option>
            <option value="all">📋 Tümü</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
            <FiFilter size={12} /> Mesaj Tonu:
          </span>
          {TONE_OPTIONS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTone(t.id)}
              style={{
                padding: '6px 10px', borderRadius: '8px', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer',
                background: tone === t.id ? '#22c55e' : 'rgba(255,255,255,0.06)',
                color: tone === t.id ? '#052e16' : '#cbd5e1',
                border: 'none',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Liste */}
      <div style={{
        borderRadius: '14px',
        background: 'rgba(15, 23, 42, 0.85)',
        border: '1px solid rgba(148, 163, 184, 0.18)',
        overflow: 'hidden',
      }}>
        <div style={{
          padding: '10px 16px',
          borderBottom: '1px solid rgba(148,163,184,0.15)',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px',
          fontSize: '0.8rem', color: '#94a3b8',
        }}>
          <span>
            Gösterilen: <strong style={{ color: '#f8fafc' }}>{(data?.total || 0).toLocaleString('tr-TR')}</strong> müşteri
            {' '}• Sayfa <strong style={{ color: '#f8fafc' }}>{data?.page || 1}</strong> / {data?.total_pages || 1}
          </span>
          {data?.total_pages > 1 && (
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{
                  padding: '5px 10px', borderRadius: '7px', background: 'rgba(255,255,255,0.08)',
                  color: '#f8fafc', border: 'none', cursor: page <= 1 ? 'not-allowed' : 'pointer', opacity: page <= 1 ? 0.4 : 1,
                }}
              >
                ← Önceki
              </button>
              <button
                type="button"
                disabled={page >= (data?.total_pages || 1)}
                onClick={() => setPage((p) => p + 1)}
                style={{
                  padding: '5px 10px', borderRadius: '7px', background: 'rgba(255,255,255,0.08)',
                  color: '#f8fafc', border: 'none', cursor: page >= (data?.total_pages || 1) ? 'not-allowed' : 'pointer',
                  opacity: page >= (data?.total_pages || 1) ? 0.4 : 1,
                }}
              >
                Sonraki →
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>Yükleniyor...</div>
        ) : items.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
            Bu filtreye uygun müşteri bulunamadı.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {items.map((c) => {
              const isSent = c.vip_link_status === 'sent' || c.vip_link_status === 'opened';
              return (
                <div
                  key={c.id}
                  style={{
                    display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
                    gap: '10px', padding: '12px 16px',
                    borderBottom: '1px solid rgba(148,163,184,0.1)',
                    background: isSent ? 'rgba(56, 189, 248, 0.04)' : 'transparent',
                  }}
                >
                  <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span
                        onClick={() => navigate(`/customers/${c.id}`)}
                        style={{ fontWeight: 800, fontSize: '0.92rem', color: '#f8fafc', cursor: 'pointer' }}
                      >
                        {c.company_name}
                      </span>
                      {c.vip_link_status === 'opened' && (
                        <span style={{ padding: '2px 7px', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 800, background: 'rgba(16,185,129,0.2)', color: '#34d399' }}>
                          👀 VIP Linki İnceledi
                        </span>
                      )}
                      {c.vip_link_status === 'sent' && (
                        <span style={{ padding: '2px 7px', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 800, background: 'rgba(56,189,248,0.2)', color: '#7dd3fc' }}>
                          ✅ VIP Link Atıldı
                        </span>
                      )}
                      {c.source === 'erc_oto_excel' && (
                        <span style={{ padding: '2px 6px', borderRadius: '6px', fontSize: '0.66rem', fontWeight: 700, background: 'rgba(245,158,11,0.16)', color: '#fbbf24' }}>
                          ERC
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '4px', fontSize: '0.78rem', color: '#94a3b8' }}>
                      <span>📍 {c.city}{c.district ? ` / ${c.district}` : ''}</span>
                      {c.primary_contact_name && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#cbd5e1' }}>
                          <FiUser size={11} /> {c.primary_contact_name}
                          {c.contacts_count > 1 ? ` (+${c.contacts_count - 1})` : ''}
                        </span>
                      )}
                      {c.phone && (
                        <span style={{ color: c.has_gsm ? '#4ade80' : '#fcd34d', fontWeight: 700 }}>
                          {c.has_gsm ? '📱' : '☎️'} {c.phone}
                        </span>
                      )}
                      {c.landline_phone && (
                        <span style={{ color: '#94a3b8' }}>☎️ {c.landline_phone}</span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    {c.has_gsm && (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleSendVip(c)}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '6px',
                          padding: '8px 13px', borderRadius: '9px', border: 'none', cursor: 'pointer',
                          background: isSent ? 'rgba(34,197,94,0.2)' : '#22c55e',
                          color: isSent ? '#86efac' : '#052e16',
                          fontWeight: 900, fontSize: '0.78rem',
                        }}
                      >
                        <FiSend size={13} /> {isSent ? 'Tekrar VIP At' : '💬 VIP Link At'}
                      </button>
                    )}

                    {!c.has_gsm && c.phone && (
                      <a
                        href={`tel:${c.phone.replace(/\s+/g, '')}`}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '5px',
                          padding: '8px 12px', borderRadius: '9px', textDecoration: 'none',
                          background: 'rgba(245, 158, 11, 0.2)', color: '#fcd34d',
                          fontWeight: 800, fontSize: '0.78rem',
                        }}
                      >
                        <FiPhone size={13} /> Sabit Hattan Ara
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => handleCopyLink(c)}
                      title="VIP Linki Kopyala"
                      style={{
                        padding: '8px 9px', borderRadius: '9px',
                        background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                        color: '#cbd5e1', cursor: 'pointer',
                      }}
                    >
                      <FiCopy size={13} />
                    </button>

                    {!isSent ? (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleMarkAlreadySent(c)}
                        title="Daha önce attıysanız 'Atıldı' olarak işaretle"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: '4px',
                          padding: '8px 10px', borderRadius: '9px',
                          background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.3)',
                          color: '#7dd3fc', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                        }}
                      >
                        <FiCheckCircle size={13} /> Atıldı
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleResetSent(c)}
                        title="Tekrar gönderim kuyruğuna al"
                        style={{
                          padding: '8px 9px', borderRadius: '9px',
                          background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)',
                          color: '#94a3b8', cursor: 'pointer',
                        }}
                      >
                        <FiRotateCcw size={13} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => navigate(`/customers/${c.id}`)}
                      title="Müşteri Kartını Aç"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '4px',
                        padding: '8px 10px', borderRadius: '9px',
                        background: 'rgba(139,92,246,0.16)', border: '1px solid rgba(139,92,246,0.35)',
                        color: '#c4b5fd', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer',
                      }}
                    >
                      Kart <FiExternalLink size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Toplu Atıldı İşaretleme Modalı */}
      {showBulkModal && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(2, 6, 23, 0.78)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px',
        }}>
          <div style={{
            width: '100%', maxWidth: '540px', borderRadius: '14px', padding: '20px',
            background: '#0f172a', border: '1px solid rgba(56, 189, 248, 0.35)', color: '#f8fafc',
          }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 800 }}>
              ✅ Daha Önce VIP Link Attıklarınızı Toplu İşaretleyin
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: '0.8rem', color: '#94a3b8' }}>
              WhatsApp&apos;tan veya dışarıdan daha önce VIP link attığınız kişilerin <strong>telefon numaralarını veya firma adlarını</strong> alt alta yapıştırın; sistem CRM&apos;de eşleştirip hepsini tek seferde &quot;VIP Atıldı&quot; olarak işaretler.
            </p>
            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'Örnek:\n0532 123 45 67\n0544 987 65 43\nHSM Hafriyat\n...'}
              style={{
                width: '100%', padding: '10px', borderRadius: '10px',
                background: 'rgba(2, 6, 23, 0.85)', border: '1px solid rgba(148,163,184,0.3)',
                color: '#f8fafc', fontSize: '0.83rem', resize: 'vertical', boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                style={{
                  padding: '8px 14px', borderRadius: '9px', background: 'rgba(255,255,255,0.08)',
                  border: 'none', color: '#cbd5e1', fontWeight: 700, cursor: 'pointer',
                }}
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={bulkSubmitting}
                onClick={handleBulkMarkSubmit}
                style={{
                  padding: '8px 16px', borderRadius: '9px', background: '#22c55e',
                  border: 'none', color: '#052e16', fontWeight: 900, cursor: 'pointer',
                }}
              >
                {bulkSubmitting ? 'İşaretleniyor...' : 'Hepsini VIP Atıldı İşaretle'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
