import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { agentsApi } from '../../api/client';
import { launchNativeWhatsApp } from '../../utils/whatsapp';
import toast from 'react-hot-toast';
import {
  FiPlay, FiPause, FiRefreshCw, FiCheckCircle, FiXCircle,
  FiSend, FiExternalLink, FiMessageSquare, FiInbox, FiShield, FiFileText
} from 'react-icons/fi';

const PRIORITY_STYLE = {
  critical: { label: '🔥 KRİTİK', bg: 'rgba(239, 68, 68, 0.2)', color: '#fca5a5', border: 'rgba(239, 68, 68, 0.45)' },
  high: { label: '⚡ YÜKSEK', bg: 'rgba(245, 158, 11, 0.2)', color: '#fcd34d', border: 'rgba(245, 158, 11, 0.45)' },
  medium: { label: '🟢 NORMAL', bg: 'rgba(56, 189, 248, 0.16)', color: '#7dd3fc', border: 'rgba(56, 189, 248, 0.35)' },
  low: { label: '⚪ DÜŞÜK', bg: 'rgba(148, 163, 184, 0.16)', color: '#cbd5e1', border: 'rgba(148, 163, 184, 0.3)' },
};

const MSG_TYPE_BADGE = {
  handoff: { label: 'Görev Paslaşması', bg: 'rgba(56, 189, 248, 0.16)', color: '#7dd3fc' },
  alert: { label: '🔥 Sıcak Alarm', bg: 'rgba(245, 158, 11, 0.2)', color: '#fcd34d' },
  audit_pass: { label: '✅ Müdür Onayı', bg: 'rgba(34, 197, 94, 0.18)', color: '#4ade80' },
  audit_block: { label: '⛔ Çift Gönderim Engeli', bg: 'rgba(239, 68, 68, 0.2)', color: '#fca5a5' },
  report: { label: '👔 Yönetici Özeti', bg: 'rgba(234, 179, 8, 0.2)', color: '#fde047' },
};

function fmtTime(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso.endsWith('Z') ? iso : iso + 'Z');
    return d.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

export default function AgentHub() {
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [runningScope, setRunningScope] = useState(null);

  const [activeTab, setActiveTab] = useState('inbox'); // inbox | chat
  const [selectedAgent, setSelectedAgent] = useState('all');
  const [taskStatus, setTaskStatus] = useState('pending_approval');
  const [busyTaskId, setBusyTaskId] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, tRes, mRes] = await Promise.all([
        agentsApi.getOverview(),
        agentsApi.getTasks({
          status: taskStatus,
          agent_key: selectedAgent === 'all' ? undefined : selectedAgent,
          limit: 80,
        }),
        agentsApi.getMessages({
          agent_key: selectedAgent === 'all' ? undefined : selectedAgent,
          limit: 80,
        }),
      ]);
      setOverview(ovRes.data);
      setTasks(tRes.data?.items || []);
      setMessages(mRes.data?.items || []);
    } catch {
      toast.error('AI Satış Ekibi verileri yüklenemedi');
    } finally {
      setLoading(false);
    }
  }, [taskStatus, selectedAgent]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // 45 saniyede bir canlı yenile
  useEffect(() => {
    const id = setInterval(() => {
      loadAll();
    }, 45000);
    return () => clearInterval(id);
  }, [loadAll]);

  const handleRunCycle = async (agentKey = 'all') => {
    setRunningScope(agentKey);
    try {
      const res = await agentsApi.runCycle(agentKey);
      toast.success(`🤖 ${res.data?.summary || 'Agent turu tamamlandı!'}`);
      await loadAll();
    } catch {
      toast.error('Agent çalıştırılırken hata oluştu');
    } finally {
      setRunningScope(null);
    }
  };

  const handleToggleAutonomous = async () => {
    const cur = overview?.autonomous?.enabled;
    try {
      const res = await agentsApi.toggleAutonomous(!cur);
      const next = res.data?.autonomous?.enabled;
      toast.success(next ? '🟢 7/24 Otonom Mod Aktif Edildi' : '⏸️ Otonom Mod Duraklatıldı');
      loadAll();
    } catch {
      toast.error('Mod değiştirilemedi');
    }
  };

  const handleApproveAndSend = async (task) => {
    setBusyTaskId(task.id);
    try {
      const waMsg = task.payload?.wa_message;
      if (task.phone && waMsg) {
        launchNativeWhatsApp(task.phone, waMsg);
      }
      const res = await agentsApi.approveTask(task.id);
      if (task.task_type === 'lead_discovery') {
        toast.success(`✅ "${task.company_name}" yeni müşteri olarak CRM'e eklendi!`);
      } else {
        toast.success(`✅ ${task.company_name || task.title} onaylandı${waMsg ? ' ve WhatsApp açıldı' : ''}!`);
      }
      setTasks((prev) => prev.filter((x) => x.id !== task.id));
      loadAll();
    } catch {
      toast.error('Onay işlemi başarısız');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleReject = async (task) => {
    setBusyTaskId(task.id);
    try {
      await agentsApi.rejectTask(task.id);
      toast.success('Görev reddedildi');
      setTasks((prev) => prev.filter((x) => x.id !== task.id));
      loadAll();
    } catch {
      toast.error('Reddetme başarısız');
    } finally {
      setBusyTaskId(null);
    }
  };

  const autonomous = overview?.autonomous || {};
  const stats = overview?.stats || {};
  const agents = overview?.agents || [];

  return (
    <div style={{ padding: '16px', maxWidth: '1420px', margin: '0 auto', color: '#f8fafc' }}>
      {/* Üst Kontrol Paneli */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
        gap: '12px', marginBottom: '16px', padding: '16px 20px', borderRadius: '14px',
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.96) 0%, rgba(16, 185, 129, 0.16) 100%)',
        border: '1px solid rgba(52, 211, 153, 0.35)',
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 900, color: '#f8fafc' }}>
              🤖 AI Satış Ekibi — 8 Otonom Agent
            </h1>
            <span style={{
              padding: '3px 10px', borderRadius: '99px', fontSize: '0.72rem', fontWeight: 800,
              background: autonomous.enabled ? 'rgba(34, 197, 94, 0.2)' : 'rgba(245, 158, 11, 0.2)',
              color: autonomous.enabled ? '#4ade80' : '#fcd34d',
              border: `1px solid ${autonomous.enabled ? 'rgba(34,197,94,0.45)' : 'rgba(245,158,11,0.45)'}`,
            }}>
              {autonomous.enabled ? `🟢 Otonom Çalışıyor (Her ${autonomous.interval_minutes || 15} Dk)` : '⏸️ Duraklatıldı'}
            </span>
          </div>
          <p style={{ margin: '5px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
            Data keşfinden VIP linke, Niyet Radarı&apos;ndan proforma &amp; takas hesabına kadar 8 agent arka planda birbirine iş paslar; son onay sende!
            {autonomous.last_run_at && (
              <span style={{ color: '#cbd5e1', marginLeft: '8px' }}>
                • Son Tur: <strong>{fmtTime(autonomous.last_run_at)}</strong>
              </span>
            )}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={Boolean(runningScope)}
            onClick={() => handleRunCycle('all')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '7px',
              padding: '10px 16px', borderRadius: '10px', border: 'none', cursor: 'pointer',
              background: '#22c55e', color: '#052e16', fontWeight: 900, fontSize: '0.82rem',
            }}
          >
            <FiPlay size={14} /> {runningScope === 'all' ? '8 Agent Çalışıyor...' : '🚀 8 Agentı Şimdi Çalıştır'}
          </button>

          <button
            type="button"
            onClick={handleToggleAutonomous}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '10px 13px', borderRadius: '10px', cursor: 'pointer',
              background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.16)',
              color: '#e2e8f0', fontWeight: 700, fontSize: '0.8rem',
            }}
          >
            {autonomous.enabled ? <><FiPause size={13} /> Duraklat</> : <><FiPlay size={13} /> Otonomu Aç</>}
          </button>

          <button
            type="button"
            onClick={loadAll}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '5px',
              padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
              background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)',
              color: '#cbd5e1', fontSize: '0.8rem',
            }}
          >
            <FiRefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* 8 Agent Kartı */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: '10px',
        marginBottom: '16px',
      }}>
        {agents.map((a) => {
          const isSelected = selectedAgent === a.key;
          return (
            <div
              key={a.key}
              onClick={() => setSelectedAgent(isSelected ? 'all' : a.key)}
              style={{
                padding: '12px 14px', borderRadius: '12px', cursor: 'pointer',
                background: isSelected ? 'rgba(56, 189, 248, 0.16)' : 'rgba(15, 23, 42, 0.88)',
                border: `1px solid ${isSelected ? a.color : 'rgba(148,163,184,0.18)'}`,
                transition: 'all 0.15s',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                <div>
                  <div style={{ fontWeight: 900, fontSize: '0.95rem', color: '#f8fafc', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>{a.emoji}</span> {a.name}
                    {a.pending_count > 0 && (
                      <span style={{
                        padding: '1px 7px', borderRadius: '99px', fontSize: '0.7rem', fontWeight: 800,
                        background: a.color, color: '#020617',
                      }}>
                        {a.pending_count}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.73rem', color: a.color, fontWeight: 700, marginTop: '2px' }}>
                    {a.role}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(runningScope)}
                  onClick={(e) => { e.stopPropagation(); handleRunCycle(a.key); }}
                  title={`${a.name} agentını tek başına çalıştır`}
                  style={{
                    padding: '4px 8px', borderRadius: '7px', border: '1px solid rgba(255,255,255,0.14)',
                    background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  {runningScope === a.key ? '...' : '▶ Çalıştır'}
                </button>
              </div>
              <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginTop: '6px', lineHeight: 1.35 }}>
                {a.last_message ? `💬 ${a.last_message.slice(0, 95)}${a.last_message.length > 95 ? '...' : ''}` : a.desc}
              </div>
            </div>
          );
        })}
      </div>

      {/* Sekme & Filtre Çubuğu */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center',
        gap: '10px', marginBottom: '12px', padding: '10px 14px', borderRadius: '12px',
        background: 'rgba(15, 23, 42, 0.85)', border: '1px solid rgba(148,163,184,0.18)',
      }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveTab('inbox')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '8px 14px', borderRadius: '9px', border: 'none', cursor: 'pointer',
              background: activeTab === 'inbox' ? '#0284c7' : 'rgba(255,255,255,0.06)',
              color: activeTab === 'inbox' ? '#fff' : '#cbd5e1', fontWeight: 800, fontSize: '0.82rem',
            }}
          >
            <FiInbox size={14} /> Onay Kutusu ({stats.pending_approval || 0})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: '6px',
              padding: '8px 14px', borderRadius: '9px', border: 'none', cursor: 'pointer',
              background: activeTab === 'chat' ? '#0284c7' : 'rgba(255,255,255,0.06)',
              color: activeTab === 'chat' ? '#fff' : '#cbd5e1', fontWeight: 800, fontSize: '0.82rem',
            }}
          >
            <FiMessageSquare size={14} /> Agentlar Arası Canlı İletişim ({stats.total_messages || 0})
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {selectedAgent !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedAgent('all')}
              style={{
                padding: '6px 10px', borderRadius: '8px', background: 'rgba(245,158,11,0.18)',
                border: '1px solid rgba(245,158,11,0.4)', color: '#fcd34d', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer',
              }}
            >
              Filtre: {selectedAgent.toUpperCase()} ✕
            </button>
          )}
          {activeTab === 'inbox' && (
            <select
              value={taskStatus}
              onChange={(e) => setTaskStatus(e.target.value)}
              style={{
                padding: '7px 10px', borderRadius: '8px',
                background: 'rgba(2,6,23,0.85)', border: '1px solid rgba(148,163,184,0.28)',
                color: '#f8fafc', fontSize: '0.8rem', fontWeight: 600,
              }}
            >
              <option value="pending_approval">⏳ Onay Bekleyenler</option>
              <option value="approved">✅ Onaylananlar</option>
              <option value="rejected">✕ Reddedilenler / Engellenenler</option>
              <option value="all">📋 Tümü</option>
            </select>
          )}
        </div>
      </div>

      {/* İÇERİK: ONAY KUTUSU */}
      {activeTab === 'inbox' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>Yükleniyor...</div>
          ) : tasks.length === 0 ? (
            <div style={{
              padding: '40px', textAlign: 'center', color: '#94a3b8',
              background: 'rgba(15, 23, 42, 0.85)', borderRadius: '14px', border: '1px solid rgba(148,163,184,0.16)',
            }}>
              Bu filtrede bekleyen görev yok. Yeni fırsatları taramak için üstten <strong>&quot;🚀 8 Agentı Şimdi Çalıştır&quot;</strong> butonuna basabilirsin.
            </div>
          ) : (
            tasks.map((t) => {
              const ps = PRIORITY_STYLE[t.priority] || PRIORITY_STYLE.medium;
              const waMsg = t.payload?.wa_message;
              const proformaUrl = t.payload?.proforma_url;
              return (
                <div
                  key={t.id}
                  style={{
                    padding: '14px 16px', borderRadius: '13px',
                    background: 'rgba(15, 23, 42, 0.9)',
                    border: `1px solid ${t.priority === 'critical' ? 'rgba(239,68,68,0.45)' : 'rgba(148,163,184,0.2)'}`,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                    <div style={{ flex: '1 1 360px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                        <span style={{
                          padding: '2px 8px', borderRadius: '7px', fontSize: '0.72rem', fontWeight: 800,
                          background: 'rgba(255,255,255,0.08)', color: t.agent_color,
                        }}>
                          {t.agent_emoji} {t.agent_name}
                        </span>
                        <span style={{
                          padding: '2px 7px', borderRadius: '7px', fontSize: '0.68rem', fontWeight: 800,
                          background: ps.bg, color: ps.color, border: `1px solid ${ps.border}`,
                        }}>
                          {ps.label}
                        </span>
                        {t.audited_by_manager && (
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '3px',
                            padding: '2px 7px', borderRadius: '7px', fontSize: '0.68rem', fontWeight: 700,
                            background: 'rgba(234,179,8,0.16)', color: '#fde047',
                          }}>
                            <FiShield size={11} /> Hakan Denetledi
                          </span>
                        )}
                        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{fmtTime(t.created_at)}</span>
                      </div>

                      <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#f8fafc', marginTop: '6px' }}>
                        {t.title}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: '#cbd5e1', marginTop: '3px' }}>
                        {t.summary}
                      </div>
                      {t.phone && (
                        <div style={{ fontSize: '0.76rem', color: '#4ade80', fontWeight: 700, marginTop: '4px' }}>
                          📍 {t.city || 'Bölge'} • 📱 {t.phone}
                        </div>
                      )}
                      {waMsg && (
                        <div style={{
                          marginTop: '8px', padding: '8px 10px', borderRadius: '8px',
                          background: 'rgba(2, 6, 23, 0.7)', border: '1px solid rgba(34,197,94,0.22)',
                          fontSize: '0.76rem', color: '#cbd5e1', whiteSpace: 'pre-line', maxHeight: '110px', overflowY: 'auto',
                        }}>
                          {waMsg}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '185px' }}>
                      {t.status === 'pending_approval' && (
                        <>
                          {t.task_type === 'lead_discovery' ? (
                            <button
                              type="button"
                              disabled={busyTaskId === t.id}
                              onClick={() => handleApproveAndSend(t)}
                              style={{
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                padding: '9px 12px', borderRadius: '9px', border: 'none', cursor: 'pointer',
                                background: '#38bdf8', color: '#020617', fontWeight: 900, fontSize: '0.78rem',
                              }}
                            >
                              <FiCheckCircle size={13} /> ➕ CRM&apos;e Ekle (Onayla)
                            </button>
                          ) : waMsg && t.phone ? (
                            <button
                              type="button"
                              disabled={busyTaskId === t.id}
                              onClick={() => handleApproveAndSend(t)}
                              style={{
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                padding: '9px 12px', borderRadius: '9px', border: 'none', cursor: 'pointer',
                                background: '#22c55e', color: '#052e16', fontWeight: 900, fontSize: '0.78rem',
                              }}
                            >
                              <FiSend size={13} /> {t.task_type === 'hot_intent_followup' ? 'Onayla & WA Konuş' : 'Onayla & VIP At'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyTaskId === t.id}
                              onClick={() => handleApproveAndSend(t)}
                              style={{
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
                                padding: '9px 12px', borderRadius: '9px', border: 'none', cursor: 'pointer',
                                background: '#22c55e', color: '#052e16', fontWeight: 900, fontSize: '0.78rem',
                              }}
                            >
                              <FiCheckCircle size={13} /> Tamamlandı İşaretle
                            </button>
                          )}

                          {t.phone && (
                            <a
                              href={`tel:${t.phone.replace(/\s+/g, '')}`}
                              style={{
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
                                padding: '7px 10px', borderRadius: '8px', textDecoration: 'none',
                                background: 'rgba(16, 185, 129, 0.16)', border: '1px solid rgba(16, 185, 129, 0.4)',
                                color: '#6ee7b7', fontWeight: 800, fontSize: '0.75rem',
                              }}
                            >
                              📞 Hemen Ara
                            </a>
                          )}

                          {t.payload?.google_maps_url && (
                            <a
                              href={t.payload.google_maps_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
                                padding: '7px 10px', borderRadius: '8px', textDecoration: 'none',
                                background: 'rgba(56, 189, 248, 0.14)', border: '1px solid rgba(56, 189, 248, 0.35)',
                                color: '#7dd3fc', fontWeight: 700, fontSize: '0.75rem',
                              }}
                            >
                              📍 Haritada Gör
                            </a>
                          )}

                          {proformaUrl && (
                            <button
                              type="button"
                              onClick={() => navigate(proformaUrl)}
                              style={{
                                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
                                padding: '7px 10px', borderRadius: '8px', cursor: 'pointer',
                                background: 'rgba(236,72,153,0.18)', border: '1px solid rgba(236,72,153,0.4)',
                                color: '#f9a8d4', fontWeight: 800, fontSize: '0.75rem',
                              }}
                            >
                              <FiFileText size={13} /> Proformayı Aç
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={busyTaskId === t.id}
                            onClick={() => handleReject(t)}
                            style={{
                              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
                              padding: '7px 10px', borderRadius: '8px', cursor: 'pointer',
                              background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)',
                              color: '#fca5a5', fontWeight: 700, fontSize: '0.75rem',
                            }}
                          >
                            <FiXCircle size={13} /> Reddet / Kaldır
                          </button>
                        </>
                      )}

                      {t.customer_id && (
                        <button
                          type="button"
                          onClick={() => navigate(`/customers/${t.customer_id}`)}
                          style={{
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
                            padding: '7px 10px', borderRadius: '8px', cursor: 'pointer',
                            background: 'rgba(139,92,246,0.16)', border: '1px solid rgba(139,92,246,0.35)',
                            color: '#c4b5fd', fontWeight: 700, fontSize: '0.75rem',
                          }}
                        >
                          Müşteri Kartı <FiExternalLink size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* İÇERİK: AGENTLAR ARASI CANLI İLETİŞİM PANOSU */
        <div style={{
          borderRadius: '14px', background: 'rgba(15, 23, 42, 0.9)',
          border: '1px solid rgba(148,163,184,0.18)', overflow: 'hidden',
        }}>
          {messages.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
              Henüz ekip mesajı yok. Üstten <strong>&quot;🚀 8 Agentı Şimdi Çalıştır&quot;</strong> tuşuna bas!
            </div>
          ) : (
            messages.map((m) => {
              const badge = MSG_TYPE_BADGE[m.message_type] || MSG_TYPE_BADGE.handoff;
              return (
                <div
                  key={m.id}
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid rgba(148,163,184,0.1)',
                    display: 'flex', flexDirection: 'column', gap: '5px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap', fontSize: '0.82rem', fontWeight: 800 }}>
                      <span style={{ color: m.from_color }}>{m.from_emoji} {m.from_name}</span>
                      <span style={{ color: '#64748b' }}>→</span>
                      <span style={{ color: m.to_color }}>{m.to_emoji} {m.to_name}</span>
                      <span style={{
                        padding: '2px 7px', borderRadius: '99px', fontSize: '0.68rem', fontWeight: 700,
                        background: badge.bg, color: badge.color,
                      }}>
                        {badge.label}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{fmtTime(m.created_at)}</span>
                  </div>
                  <div style={{ fontSize: '0.84rem', color: '#e2e8f0', lineHeight: 1.45 }}>
                    {m.message}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
