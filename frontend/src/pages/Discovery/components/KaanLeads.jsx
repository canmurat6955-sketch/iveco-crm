import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FiPhone, FiMapPin, FiGlobe, FiUserPlus, FiX, FiRefreshCw, FiTruck, FiUser, FiMessageCircle } from 'react-icons/fi';
import { agentsApi, discoveryApi } from '../../../api/client';
import { buildVipPortalMessageByTone, openWhatsApp } from '../../../utils/whatsapp';

const dayLabel = (day, today) => {
  if (day === today) return 'Bugün';
  const [y, m, d] = day.split('-');
  return new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
};

const scoreColor = (s) => (s >= 75 ? '#22c55e' : s >= 65 ? '#f59e0b' : '#94a3b8');

export default function KaanLeads({ city = 'Tümü' }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [day, setDay] = useState(null);
  const [sector, setSector] = useState('');
  const [busy, setBusy] = useState(null);
  const wasRunning = useRef(false);

  const load = useCallback(async () => {
    try {
      const { data: d } = await agentsApi.getKaanLeads();
      setData(d);
      setError(false);
      if (wasRunning.current && !d.running) {
        const n = d.items.filter((x) => x.day === d.today).length;
        if (d.error && !n) toast.error(d.error);
        else toast.success(`${n} aday hazır`);
        setDay(d.today);
      }
      wasRunning.current = d.running;
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const running = !!data?.running;
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [running, load]);

  const days = useMemo(() => [...new Set((data?.items || []).map((x) => x.day))].sort().reverse(), [data]);
  const activeDay = day && days.includes(day) ? day : days[0];
  const ofDay = useMemo(
    () => (data?.items || []).filter((x) => x.day === activeDay && (city === 'Tümü' || x.city === city)),
    [data, activeDay, city],
  );
  const sectors = useMemo(() => [...new Set(ofDay.map((x) => x.sector))].sort((a, b) => a.localeCompare(b, 'tr')), [ofDay]);
  const activeSector = sectors.includes(sector) ? sector : '';
  const list = ofDay.filter((x) => x.status !== 'rejected' && (!activeSector || x.sector === activeSector));
  const todayCount = (data?.items || []).filter((x) => x.day === data?.today).length;

  const patch = (id, p) => setData((d) => ({ ...d, items: d.items.map((x) => (x.id === id ? { ...x, ...p } : x)) }));

  const run = async () => {
    try {
      await agentsApi.runKaan();
      wasRunning.current = true;
      setData((d) => ({ ...d, running: true }));
    } catch {
      toast.error('Tarama başlatılamadı.');
    }
  };

  const convert = async (x) => {
    setBusy(x.id);
    try {
      const { data: r } = await agentsApi.convertKaanLead(x.id);
      patch(x.id, { status: 'converted', customer_id: r.customer_id });
      toast.success(r.existing ? 'Bu telefon zaten kayıtlı, mevcut müşteriye bağlandı' : 'Müşterilere eklendi');
    } catch (e) {
      toast.error(e.response?.data?.detail || 'Müşteri yapılamadı.');
    } finally {
      setBusy(null);
    }
  };

  const reject = async (x) => {
    setBusy(x.id);
    try {
      await discoveryApi.rejectCompany(x.id);
      patch(x.id, { status: 'rejected' });
      toast.success('Listeden çıkarıldı, bir daha önerilmez');
    } catch {
      toast.error('Listeden çıkarılamadı.');
    } finally {
      setBusy(null);
    }
  };

  if (error && !data) {
    return (
      <div className="card glass-card" style={{ textAlign: 'center', padding: '2rem 1rem' }}>
        <p className="text-sm mb-4">Aday listesi açılamadı.</p>
        <button type="button" className="btn btn-sm btn-primary" onClick={load}>Tekrar dene</button>
      </div>
    );
  }
  if (!data) return <div className="card glass-card text-sm text-muted" style={{ padding: '2rem 1rem', textAlign: 'center' }}>Yükleniyor…</div>;

  return (
    <div className="flex flex-col gap-4" data-testid="kaan-leads">
      <div className="card glass-card">
        <div className="flex justify-between items-center" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
            <h3 className="card-title" style={{ margin: 0 }}>Kaan'ın müşteri adayları</h3>
            <p className="text-xs text-muted" style={{ margin: '4px 0 0' }}>
              {running
                ? 'Kaan şu an firmaları araştırıyor. Bir iki dakika sürer, sayfada kalman gerekmez.'
                : data.summary || "Her sabah 09:00'da Orta Karadeniz'den CRM'de olmayan 30 firma bulur."}
            </p>
            {!running && data.error && <p className="text-xs" style={{ margin: '4px 0 0', color: '#f87171' }}>{data.error}</p>}
          </div>
          {(running || todayCount < data.target) && (
            <button type="button" className="btn btn-sm btn-primary" onClick={run} disabled={running} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 40 }}>
              <FiRefreshCw size={14} className={running ? 'spin' : ''} /> {running ? 'Araştırıyor…' : 'Şimdi ara'}
            </button>
          )}
        </div>

        {days.length > 0 && (
          <div className="flex gap-2" style={{ marginTop: 12, flexWrap: 'wrap' }}>
            {days.map((d) => (
              <button key={d} type="button" className={`btn btn-sm ${d === activeDay ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setDay(d)} style={{ minHeight: 36 }}>
                {dayLabel(d, data.today)}
              </button>
            ))}
            {sectors.length > 1 && (
              <select className="form-select" aria-label="Sektör" value={activeSector} onChange={(e) => setSector(e.target.value)} style={{ width: 'auto', maxWidth: '100%', minHeight: 36 }}>
                <option value="">Tüm sektörler ({ofDay.filter((x) => x.status !== 'rejected').length})</option>
                {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            )}
          </div>
        )}
      </div>

      {list.length === 0 && !running && (
        <div className="card glass-card text-sm text-muted" style={{ padding: '2rem 1rem', textAlign: 'center' }}>
          {days.length ? 'Bu seçimde aday yok.' : 'Henüz aday yok. "Şimdi ara" ile ilk listeyi hazırlatabilirsin.'}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(340px, 100%), 1fr))', gap: 12 }}>
        {list.map((x) => {
          const btn = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40 };
          return (
            <div key={x.id} className="card glass-card" data-testid="kaan-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, minWidth: 0 }}>
              <div className="flex justify-between" style={{ gap: 10, alignItems: 'flex-start' }}>
                <div style={{ minWidth: 0 }}>
                  <div className="font-semibold" style={{ color: 'var(--text-heading)', overflowWrap: 'anywhere' }}>{x.company_name}</div>
                  <div className="text-xs text-muted" style={{ marginTop: 2 }}>{[x.district, x.city].filter(Boolean).join(', ')} · {x.sector}</div>
                </div>
                <span title="Alım ihtimali puanı (100 üzerinden)" style={{ flexShrink: 0, fontWeight: 800, fontSize: 15, color: scoreColor(x.score) }}>{x.score}</span>
              </div>

              <div className="text-sm" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <FiTruck size={15} style={{ flexShrink: 0, color: 'var(--accent-amber)' }} /> <span>{x.vehicle}</span>
              </div>
              <div className="text-sm" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <FiUser size={15} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
                {x.contact_name ? <span>{x.contact_name}</span> : <span className="text-muted">Yetkili bilinmiyor</span>}
              </div>
              <ul className="text-xs text-muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.55, flex: 1 }}>
                {x.reasons.map((r) => <li key={r}>{r}</li>)}
              </ul>

              <div style={{ display: 'grid', gridTemplateColumns: x.is_gsm ? '1fr 1fr' : '1fr', gap: 8 }}>
                <a className="btn btn-sm btn-secondary" href={`tel:${x.phone.replace(/\s/g, '')}`} style={btn}><FiPhone size={14} /> {x.phone}</a>
                {x.is_gsm && (
                  <button type="button" className="btn btn-sm" style={{ ...btn, background: '#15803d', color: '#fff' }}
                    onClick={() => openWhatsApp(x.phone, buildVipPortalMessageByTone({ company_name: x.company_name, phone: x.phone, sector: x.sector }), { skipModal: true })}>
                    <FiMessageCircle size={14} /> WhatsApp
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {x.status === 'converted' ? (
                  <button type="button" className="btn btn-sm btn-secondary" style={{ ...btn, flex: 1 }} onClick={() => navigate(`/customers/${x.customer_id}`)}>Müşteri kartını aç</button>
                ) : (
                  <button type="button" className="btn btn-sm btn-primary" style={{ ...btn, flex: 1 }} disabled={busy === x.id} onClick={() => convert(x)}><FiUserPlus size={14} /> Müşteri yap</button>
                )}
                {x.maps_url && <a className="btn btn-sm btn-secondary" style={{ ...btn, minWidth: 40 }} href={x.maps_url} target="_blank" rel="noreferrer" aria-label="Haritada aç" title="Haritada aç"><FiMapPin size={15} /></a>}
                {x.website && <a className="btn btn-sm btn-secondary" style={{ ...btn, minWidth: 40 }} href={x.website} target="_blank" rel="noreferrer" aria-label="Web sitesi" title="Web sitesi"><FiGlobe size={15} /></a>}
                {x.status !== 'converted' && (
                  <button type="button" className="btn btn-sm btn-secondary" style={{ ...btn, minWidth: 40 }} disabled={busy === x.id} onClick={() => reject(x)} aria-label="Uygun değil" title="Uygun değil, bir daha önerme"><FiX size={16} /></button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
