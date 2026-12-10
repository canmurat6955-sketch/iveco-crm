import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiSend, FiMail, FiLink, FiCopy, FiExternalLink, FiTrash2, FiUser, FiChevronDown, FiChevronUp, FiRefreshCw } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { salesApi } from '../../api/client';

const KIND_LABELS = {
  vip_link: 'VIP link',
  ozel_link: 'Özel link',
  mail: 'E-posta',
  duyuru: 'Duyuru',
};

const CHANNEL_LABELS = {
  whatsapp: 'WhatsApp',
  mail_app: 'Mail uygulaması',
  gmail: 'Gmail',
  copy: 'Kopyalandı',
  facebook: 'Facebook',
};

const STATUS_LABELS = {
  sent: 'Gönderildi',
  prepared: 'Hazırlandı',
};

const KIND_FILTERS = [
  { id: '', label: 'Tümü' },
  { id: 'vip_link', label: 'VIP link' },
  { id: 'ozel_link', label: 'Özel link' },
  { id: 'mail', label: 'E-posta' },
];

const STATUS_FILTERS = [
  { id: '', label: 'Tüm durumlar' },
  { id: 'sent', label: 'Gönderildi' },
  { id: 'prepared', label: 'Hazırlandı' },
];

function formatDate(value) {
  if (!value) return '—';
  const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}Z`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function KindIcon({ kind }) {
  const common = { width: 34, height: 34, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 };
  if (kind === 'mail') {
    return <div style={{ ...common, background: 'rgba(139, 92, 246, 0.15)', color: '#a78bfa' }}><FiMail size={16} /></div>;
  }
  if (kind === 'ozel_link') {
    return <div style={{ ...common, background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b' }}><FiLink size={16} /></div>;
  }
  return <div style={{ ...common, background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}><FiSend size={16} /></div>;
}

export default function SentItems() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const load = () => {
    setLoading(true);
    salesApi.getSentItems({ kind: kind || undefined, status: status || undefined, q: query || undefined, limit: 300 })
      .then(r => setItems(r.data || []))
      .catch(() => toast.error('Gönderilenler yüklenemedi'))
      .finally(() => setLoading(false));
  };

  useEffect(load, [kind, status, query]);

  const counts = useMemo(() => ({
    sent: items.filter(i => i.status === 'sent').length,
    prepared: items.filter(i => i.status === 'prepared').length,
  }), [items]);

  const copyText = (text, label) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    toast.success(`${label} kopyalandı`);
  };

  const remove = async (id) => {
    try {
      await salesApi.deleteSentItem(id);
      setItems(prev => prev.filter(i => i.id !== id));
      toast.success('Kayıt silindi');
    } catch {
      toast.error('Kayıt silinemedi');
    }
  };

  return (
    <div className="animate-in" style={{ maxWidth: 960 }}>
      <div className="card mb-4">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {KIND_FILTERS.map(f => (
              <button
                key={f.id || 'all'}
                type="button"
                className={`btn btn-sm ${kind === f.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setKind(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
            <FiRefreshCw size={13} /> Yenile
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          <input
            className="form-input"
            style={{ flex: '1 1 240px' }}
            placeholder="Firma, telefon, e-posta veya konu ile ara..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select className="form-select" style={{ flex: '0 1 180px' }} value={status} onChange={e => setStatus(e.target.value)}>
            {STATUS_FILTERS.map(f => <option key={f.id || 'all'} value={f.id}>{f.label}</option>)}
          </select>
        </div>
        <div className="text-xs text-muted" style={{ marginTop: 10 }}>
          {items.length} kayıt · {counts.sent} gönderildi · {counts.prepared} hazırlandı
        </div>
      </div>

      {loading ? (
        <div className="card text-muted" style={{ textAlign: 'center', padding: '2rem' }}>Yükleniyor...</div>
      ) : items.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>Kayıt bulunamadı</div>
          <div className="text-sm text-muted">
            Dashboard'dan gönderdiğiniz VIP link, özel link ve e-postalar burada listelenir.
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {items.map(item => {
            const isOpen = openId === item.id;
            const title = item.company_name || item.recipient_name || item.recipient_phone || item.recipient_email
              || (item.source ? `${item.source.replace(/^Dashboard · /, '')} paylaşımı` : 'Genel paylaşım');
            const contact = [item.recipient_phone, item.recipient_email].filter(Boolean).join(' · ');
            return (
              <div key={item.id} className="card" style={{ padding: '12px 14px' }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <KindIcon kind={item.kind} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      <span style={{ fontWeight: 700, color: 'var(--text-heading)', overflowWrap: 'anywhere' }}>{title}</span>
                      <span className="badge badge-blue" style={{ whiteSpace: 'nowrap' }}>{KIND_LABELS[item.kind] || item.kind}</span>
                      <span className={`badge ${item.status === 'sent' ? 'badge-green' : 'badge-amber'}`} style={{ whiteSpace: 'nowrap' }}>
                        {STATUS_LABELS[item.status] || item.status}
                      </span>
                    </div>
                    <div className="text-xs text-muted" style={{ marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: '2px 10px' }}>
                      <span>{formatDate(item.created_at)}</span>
                      <span>{CHANNEL_LABELS[item.channel] || item.channel}</span>
                      {contact && <span style={{ overflowWrap: 'anywhere' }}>{contact}</span>}
                      {item.source && <span>{item.source}</span>}
                    </div>
                    {item.subject && (
                      <div className="text-sm" style={{ marginTop: 6, overflowWrap: 'anywhere' }}>
                        <strong>Konu:</strong> {item.subject}
                      </div>
                    )}
                    {isOpen && item.body && (
                      <pre style={{ marginTop: 8, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontFamily: 'inherit', fontSize: 13, background: 'var(--bg-secondary, rgba(148, 163, 184, 0.08))', borderRadius: 8, padding: 10, maxHeight: 360, overflow: 'auto' }}>
                        {item.body}
                      </pre>
                    )}
                    {isOpen && !item.body && item.link && (
                      <div className="text-sm" style={{ marginTop: 8, overflowWrap: 'anywhere' }}>{item.link}</div>
                    )}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {(item.body || item.link) && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpenId(isOpen ? null : item.id)}>
                          {isOpen ? <FiChevronUp size={13} /> : <FiChevronDown size={13} />} {isOpen ? 'Gizle' : 'İçeriği gör'}
                        </button>
                      )}
                      {item.body && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => copyText(item.body, 'Metin')}>
                          <FiCopy size={13} /> Metni kopyala
                        </button>
                      )}
                      {item.link && (
                        <a className="btn btn-secondary btn-sm" href={item.link} target="_blank" rel="noopener noreferrer">
                          <FiExternalLink size={13} /> Linki aç
                        </a>
                      )}
                      {item.customer_id && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/customers/${item.customer_id}`)}>
                          <FiUser size={13} /> Müşteri kartı
                        </button>
                      )}
                      <button type="button" className="btn btn-secondary btn-sm" style={{ color: '#ef4444' }} onClick={() => remove(item.id)}>
                        <FiTrash2 size={13} /> Sil
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
