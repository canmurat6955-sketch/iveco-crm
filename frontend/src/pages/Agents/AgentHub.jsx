import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { agentsApi } from '../../api/client';
import { openExternal } from '../../utils/openExternal';
import { enablePush, disablePush, getPushState } from '../../utils/pushNotifications';

const STATE_META = {
  IDLE: { label: 'Hazır', bg: 'rgba(148,163,184,0.14)', border: 'rgba(148,163,184,0.35)', color: '#cbd5e1' },
  QUEUED: { label: 'Sırada', bg: 'rgba(56,189,248,0.14)', border: 'rgba(56,189,248,0.4)', color: '#7dd3fc' },
  RUNNING: { label: 'Çalışıyor', bg: 'rgba(245,158,11,0.18)', border: 'rgba(245,158,11,0.5)', color: '#fde68a' },
  WAITING_APPROVAL: { label: 'Onay bekliyor', bg: 'rgba(168,85,247,0.18)', border: 'rgba(168,85,247,0.5)', color: '#e9d5ff' },
  COMPLETED: { label: 'Tamamlandı', bg: 'rgba(34,197,94,0.16)', border: 'rgba(34,197,94,0.45)', color: '#86efac' },
  FAILED: { label: 'Hata', bg: 'rgba(239,68,68,0.18)', border: 'rgba(239,68,68,0.55)', color: '#fca5a5' },
};

const RISK_META = {
  high: { label: 'Yüksek risk', color: '#f87171', bg: 'rgba(239,68,68,0.16)' },
  medium: { label: 'Orta risk', color: '#fbbf24', bg: 'rgba(245,158,11,0.16)' },
  low: { label: 'Düşük risk', color: '#4ade80', bg: 'rgba(34,197,94,0.14)' },
};

function fmtTime(iso) {
  if (!iso) return '—';
  try {
    // Backend saatleri saat dilimi olmadan UTC yazar; yerel saate çevirmek için UTC olarak oku
    const s = String(iso);
    const utc = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : `${s}Z`;
    return new Date(utc).toLocaleString('tr-TR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  } catch {
    return iso;
  }
}

function buildWaLink(phone, text) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const tr = digits.startsWith('90') ? digits : digits.startsWith('0') ? `9${digits}` : `90${digits}`;
  return `https://wa.me/${tr}?text=${encodeURIComponent(text || '')}`;
}

export default function AgentHub() {
  const [overview, setOverview] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [messages, setMessages] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [scenarios, setScenarios] = useState([]);

  const [activeTab, setActiveTab] = useState('inbox'); // inbox | chain | test_center | scheduler
  const [selectedAgent, setSelectedAgent] = useState('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState('WAITING_FOR_APPROVAL');
  const [loading, setLoading] = useState(true);
  const [runningScope, setRunningScope] = useState(null);
  const [toast, setToast] = useState(null);

  // Düzenle & Onayla state
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [editMessage, setEditMessage] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [stageOverrides, setStageOverrides] = useState({});

  // Görev Zinciri state
  const [chainGoal, setChainGoal] = useState(
    "Amasya'da yeni nakliye firmaları bul, mevcut CRM ile karşılaştır, temiz kayıtları çıkar, satış potansiyellerini değerlendir ve uygun olanlar için VIP bağlantı taslakları hazırla."
  );
  const [chainCity, setChainCity] = useState('Amasya');
  const [chainSector, setChainSector] = useState('nakliye');
  const [chainDryRun, setChainDryRun] = useState(false);
  const [chainRunning, setChainRunning] = useState(false);
  const [chainResult, setChainResult] = useState(null);

  // Agent Test Merkezi (DRY RUN) state
  const [testRunning, setTestRunning] = useState(false);
  const [testAgentScope, setTestAgentScope] = useState('all');
  const [testResult, setTestResult] = useState(null);

  // Telefon bildirimleri
  const [pushState, setPushState] = useState('unknown');
  const [briefRunning, setBriefRunning] = useState(false);

  useEffect(() => {
    getPushState().then(setPushState).catch(() => setPushState('unsupported'));
  }, []);

  const showToast = (msg, type = 'info') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4200);
  };

  const loadAll = useCallback(async () => {
    try {
      const [ovRes, tRes, mRes, scRes, tsRes] = await Promise.all([
        agentsApi.getOverview(),
        agentsApi.getTasks({
          status: taskStatusFilter,
          agent_key: selectedAgent !== 'all' ? selectedAgent : undefined,
          limit: 60,
        }),
        agentsApi.getMessages({
          agent_key: selectedAgent !== 'all' ? selectedAgent : undefined,
          limit: 60,
        }),
        agentsApi.getSchedules(),
        agentsApi.getTestScenarios(),
      ]);
      setOverview(ovRes.data);
      setTasks(tRes.data?.items || []);
      setMessages(mRes.data?.items || []);
      setSchedules(scRes.data?.items || []);
      setScenarios(tsRes.data?.items || []);
    } catch (err) {
      console.error('AgentHub load error:', err);
      showToast('Ajan verileri yüklenirken hata oluştu.', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedAgent, taskStatusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRunAgent = async (scope) => {
    setRunningScope(scope);
    try {
      const res = await agentsApi.runCycle(scope);
      const ran = res.data?.ran_agents || [];
      showToast(`${ran.length} ajan gerçek tool'larla çalıştı.`, 'success');
      await loadAll();
    } catch (err) {
      showToast('Ajan çalıştırma hatası: ' + (err?.response?.data?.detail || err.message), 'error');
    } finally {
      setRunningScope(null);
    }
  };

  const handleToggleAutonomous = async () => {
    try {
      const cur = !!overview?.autonomous?.enabled;
      await agentsApi.toggleAutonomous(!cur);
      showToast(!cur ? 'Akıllı otonom zamanlayıcı açıldı.' : 'Otonom zamanlayıcı durduruldu.', 'success');
      await loadAll();
    } catch {
      showToast('Otonom mod değiştirilemedi.', 'error');
    }
  };

  // waUrl verilirse WhatsApp tıklamayla AYNI anda açılır (await'ten önce: mobil popup engeline takılmaz);
  // müşteri ancak bu durumda "gönderildi" işaretlenir.
  const handleApprove = async (task, waUrl = null) => {
    if (waUrl) openExternal(waUrl);
    try {
      const overrideStage = stageOverrides[task.id];
      const body = {};
      if (waUrl) body.sent_via_whatsapp = true;
      if (overrideStage) body.override_stage = overrideStage;
      await agentsApi.approveTask(task.id, body);
      showToast(
        waUrl ? `#${task.id} WhatsApp'ta açıldı ve onaylandı.` : `#${task.id} onaylandı ve CRM/Pipeline güncellendi.`,
        'success'
      );
      await loadAll();
    } catch {
      showToast('Onay işlemi başarısız.', 'error');
    }
  };

  const handleReject = async (task) => {
    try {
      await agentsApi.rejectTask(task.id);
      showToast(`#${task.id} reddedildi.`, 'info');
      await loadAll();
    } catch {
      showToast('Red işlemi başarısız.', 'error');
    }
  };

  const startEdit = (task) => {
    setEditingTaskId(task.id);
    setEditSummary(task.summary || '');
    const wa = task.payload?.whatsapp_message || task.payload?.wa_message || task.payload?.vip_drafts?.[0]?.whatsapp_message || '';
    setEditMessage(wa);
  };

  const handleSaveEditApprove = async (task, sendPhone = null) => {
    const waUrl = sendPhone ? buildWaLink(sendPhone, editMessage) : null;
    if (waUrl) openExternal(waUrl);
    try {
      await agentsApi.editApproveTask(task.id, {
        summary: editSummary,
        whatsapp_message: editMessage,
        sent_via_whatsapp: Boolean(waUrl),
      });
      setEditingTaskId(null);
      showToast(waUrl ? `#${task.id} düzenlendi, WhatsApp'ta açıldı ve onaylandı.` : `#${task.id} düzenlenerek onaylandı.`, 'success');
      await loadAll();
    } catch {
      showToast('Düzenleme/onay hatası.', 'error');
    }
  };

  const handleRunChain = async () => {
    setChainRunning(true);
    setChainResult(null);
    try {
      const res = await agentsApi.runChain({
        user_goal: chainGoal,
        city: chainCity,
        sector: chainSector,
        dry_run: chainDryRun,
      });
      setChainResult(res.data);
      showToast(
        res.data?.ok
          ? `Zincir tamamlandı (${res.data.total_tool_calls} tool, ${res.data.total_handoffs} devir).`
          : 'Zincir kısmi uyarıyla tamamlandı.',
        res.data?.ok ? 'success' : 'error'
      );
      if (!chainDryRun) await loadAll();
    } catch (err) {
      showToast('Zincir çalıştırma hatası: ' + (err?.response?.data?.detail || err.message), 'error');
    } finally {
      setChainRunning(false);
    }
  };

  const handleRunTestCenter = async (scope = testAgentScope) => {
    setTestRunning(true);
    try {
      const res = await agentsApi.runTestCenter(scope);
      setTestResult(res.data);
      showToast(
        `DRY-RUN tamamlandı: ${res.data.passed}/${res.data.total_tests} geçti (%${res.data.pass_rate_pct}).`,
        res.data.ok ? 'success' : 'error'
      );
    } catch (err) {
      showToast('Test merkezi hatası: ' + (err?.response?.data?.detail || err.message), 'error');
    } finally {
      setTestRunning(false);
    }
  };

  const handleUpdateSchedule = async (agentKey, patch) => {
    try {
      await agentsApi.updateSchedule(agentKey, patch);
      showToast(`${agentKey} zamanlama güncellendi.`, 'success');
      await loadAll();
    } catch {
      showToast('Zamanlama güncellenemedi.', 'error');
    }
  };

  const handleTogglePush = async () => {
    try {
      if (pushState === 'enabled') {
        await disablePush();
        setPushState('off');
        showToast('Bu cihazda bildirimler kapatıldı.', 'info');
      } else {
        await enablePush();
        setPushState('enabled');
        showToast('Bildirimler bu cihazda açıldı. Deneme bildirimi gönderildi.', 'success');
      }
    } catch (err) {
      showToast(err?.message || 'Bildirim ayarı değiştirilemedi.', 'error');
      getPushState().then(setPushState).catch(() => {});
    }
  };

  const handleRunBrief = async () => {
    setBriefRunning(true);
    try {
      await agentsApi.runDailyBrief();
      showToast('Sabah özeti yeniden hazırlandı.', 'success');
      await loadAll();
    } catch {
      showToast('Özet hazırlanamadı.', 'error');
    } finally {
      setBriefRunning(false);
    }
  };

  const PUSH_LABEL = {
    enabled: 'Telefon bildirimi: açık',
    off: 'Telefon bildirimlerini aç',
    denied: 'Bildirim izni reddedildi',
    ios_needs_install: 'Bildirim için ana ekrana ekleyin',
    unsupported: 'Bildirim desteklenmiyor',
    unknown: 'Telefon bildirimi',
  };

  const stats = overview?.stats || {};
  const brief = overview?.daily_brief;
  const auto = overview?.autonomous || {};
  const agents = overview?.agents || [];

  return (
    <div style={{ padding: '16px', maxWidth: 1440, margin: '0 auto', color: '#f1f5f9' }}>
      {toast && (
        <div
          style={{
            position: 'fixed',
            top: 16,
            right: 16,
            zIndex: 9999,
            padding: '10px 16px',
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            background: toast.type === 'error' ? '#7f1d1d' : toast.type === 'success' ? '#14532d' : '#1e293b',
            border: '1px solid rgba(255,255,255,0.2)',
            color: '#fff',
            boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
          }}
        >
          {toast.msg}
        </div>
      )}

      {/* Üst Başlık + Model & Otonom Kontrol */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 16,
          padding: '14px 16px',
          borderRadius: 12,
          background: 'linear-gradient(135deg, rgba(15,23,42,0.95), rgba(30,41,59,0.9))',
          border: '1px solid rgba(56,189,248,0.25)',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>
            IVECO ERC otonom AI satış ekibi (merkezi Orchestrator)
          </h1>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <span>
              Model: <strong style={{ color: '#38bdf8' }}>{auto.model_id || 'gemini-3.5-flash-lite'}</strong>
            </span>
            <span>
              Gemini API:{' '}
              <strong style={{ color: auto.gemini_api_configured ? '#4ade80' : '#fbbf24' }}>
                {auto.gemini_api_configured ? 'Aktif (Function Calling)' : 'Anahtar eksik (Tool-Backed deterministik mod)'}
              </strong>
            </span>
            <span>Son çalışma: {fmtTime(auto.last_run_at)}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            onClick={handleTogglePush}
            disabled={pushState === 'unsupported' || pushState === 'denied'}
            title={pushState === 'ios_needs_install' ? "iPhone'da Paylaş > Ana Ekrana Ekle ile yükleyip oradan açın." : undefined}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid rgba(245,158,11,0.45)',
              background: pushState === 'enabled' ? 'rgba(245,158,11,0.18)' : 'rgba(15,23,42,0.6)',
              color: pushState === 'enabled' ? '#fcd34d' : '#e2e8f0',
              fontWeight: 700,
              fontSize: 12,
              cursor: pushState === 'unsupported' || pushState === 'denied' ? 'not-allowed' : 'pointer',
            }}
          >
            {PUSH_LABEL[pushState] || PUSH_LABEL.unknown}
          </button>
          <button
            onClick={handleToggleAutonomous}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.18)',
              background: auto.enabled ? 'rgba(34,197,94,0.18)' : 'rgba(148,163,184,0.15)',
              color: auto.enabled ? '#86efac' : '#cbd5e1',
              fontWeight: 700,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            {auto.enabled ? 'Akıllı zamanlayıcı: açık' : 'Akıllı zamanlayıcı: kapalı'}
          </button>
          <button
            onClick={() => handleRunAgent('all')}
            disabled={!!runningScope}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: 'none',
              background: 'linear-gradient(135deg, #2563eb, #0284c7)',
              color: '#fff',
              fontWeight: 700,
              fontSize: 12,
              cursor: runningScope ? 'wait' : 'pointer',
            }}
          >
            {runningScope === 'all' ? 'Ekip çalışıyor...' : 'Tüm ajanları çalıştır'}
          </button>
        </div>
      </div>

      {/* KPI Şeridi */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
          gap: 10,
          marginBottom: 16,
        }}
      >
        {[
          { label: 'Bugün tamamlanan', value: stats.completed_today ?? 0, color: '#4ade80' },
          { label: 'Onay bekleyen', value: stats.pending_approval ?? 0, color: '#c084fc' },
          { label: 'Hatalı görev', value: stats.failed_count ?? 0, color: '#f87171' },
          { label: 'Yeni keşif (7 gün)', value: stats.new_discoveries ?? 0, color: '#38bdf8' },
          { label: 'Olası mükerrer', value: stats.dedup_proposals ?? 0, color: '#a78bfa' },
          { label: 'Bekleyen VIP paketi', value: stats.vip_drafts ?? 0, color: '#22c55e' },
          { label: 'Sıcak fırsat / proforma', value: `${stats.opportunities_found ?? 0} / ${stats.proforma_drafts ?? 0}`, color: '#fbbf24' },
          {
            label: 'Bugün AI maliyet',
            value: `$${Number(stats.today_cost_usd || 0).toFixed(4)} / $${Number(stats.cost_limit_usd || 2).toFixed(1)}`,
            color: '#67e8f9',
          },
          { label: 'Ort. süre', value: `${stats.avg_duration_ms ?? 0} ms`, color: '#cbd5e1' },
        ].map((k, idx) => (
          <div
            key={idx}
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: 'rgba(15,23,42,0.85)',
              border: '1px solid rgba(148,163,184,0.18)',
            }}
          >
            <div style={{ fontSize: 11, color: '#94a3b8' }}>{k.label}</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: k.color, marginTop: 2 }}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Sabah özeti (ajan raporlarının yerine tek özet) */}
      <div
        style={{
          marginBottom: 16,
          padding: '12px 14px',
          borderRadius: 12,
          background: 'rgba(15,23,42,0.85)',
          border: '1px solid rgba(234,179,8,0.35)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14, color: '#fde68a' }}>{brief?.title || 'Sabah özeti'}</div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>
              Her sabah 08:00'de hazırlanır ve telefona bildirim olarak gelir.{brief?.created_at ? ` Son: ${fmtTime(brief.created_at)}` : ''}
            </div>
          </div>
          <button
            onClick={handleRunBrief}
            disabled={briefRunning}
            style={{
              padding: '6px 12px',
              borderRadius: 6,
              border: '1px solid rgba(234,179,8,0.5)',
              background: 'transparent',
              color: '#fde68a',
              fontWeight: 700,
              fontSize: 12,
              cursor: briefRunning ? 'wait' : 'pointer',
            }}
          >
            {briefRunning ? 'Hazırlanıyor...' : 'Şimdi yenile'}
          </button>
        </div>
        {brief?.summary ? (
          <ul style={{ margin: '10px 0 0', paddingLeft: 18, fontSize: 13, color: '#e2e8f0', lineHeight: 1.6 }}>
            {brief.summary.split(/\r?\n/).filter(Boolean).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        ) : (
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>Henüz özet yok. İlki yarın sabah 08:00'de hazırlanacak.</div>
        )}
      </div>

      {/* 8 Ajan Kartları */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(265px, 100%), 1fr))',
          gap: 12,
          marginBottom: 18,
        }}
      >
        {agents.map((a) => {
          const st = STATE_META[a.live_state] || STATE_META.IDLE;
          const isSel = selectedAgent === a.key;
          return (
            <div
              key={a.key}
              onClick={() => setSelectedAgent(isSel ? 'all' : a.key)}
              style={{
                padding: 12,
                borderRadius: 12,
                cursor: 'pointer',
                background: isSel ? 'rgba(30,58,138,0.35)' : 'rgba(15,23,42,0.85)',
                border: `1px solid ${isSel ? a.color : 'rgba(148,163,184,0.2)'}`,
                transition: 'all 0.15s',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 20 }}>{a.emoji}</span>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 14 }}>{a.name}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{a.role}</div>
                  </div>
                </div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    padding: '3px 7px',
                    borderRadius: 99,
                    background: st.bg,
                    border: `1px solid ${st.border}`,
                    color: st.color,
                  }}
                >
                  {st.label}
                </span>
              </div>

              <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 8, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span>{a.pending_count} Bekleyen</span>
                <span>{a.completed_count} Tamamlanan</span>
                <span>{a.failed_count} Hata</span>
              </div>

              <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6, minHeight: 28 }}>
                {a.last_summary ? a.last_summary.slice(0, 95) : 'Henüz doğrulanmış görev kaydı yok.'}
              </div>

              {a.key === 'kaan' && (
                <Link to="/discovery?tab=kaan" onClick={(e) => e.stopPropagation()} style={{ display: 'inline-block', marginTop: 6, fontSize: 12, fontWeight: 700, color: a.color }}>
                  Günün adaylarını aç
                </Link>
              )}

              {a.notice && (
                <div
                  style={{
                    fontSize: 11,
                    marginTop: 6,
                    padding: '5px 7px',
                    borderRadius: 6,
                    color: a.notice_level === 'warning' ? '#fcd34d' : '#bae6fd',
                    background: a.notice_level === 'warning' ? 'rgba(245,158,11,0.14)' : 'rgba(56,189,248,0.1)',
                  }}
                >
                  {a.notice}
                </div>
              )}

              {a.last_error && a.notice_level !== 'warning' && (
                <div style={{ fontSize: 11, color: '#fca5a5', marginTop: 4 }}>
                  {a.last_error.slice(0, 85)}
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 8,
                  paddingTop: 8,
                  borderTop: '1px solid rgba(148,163,184,0.12)',
                }}
              >
                <span style={{ fontSize: 11, color: '#64748b' }}>
                  Son: {fmtTime(a.last_run_at)} • {a.avg_duration_ms}ms
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRunAgent(a.key);
                  }}
                  disabled={!!runningScope}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: `1px solid ${a.color}`,
                    background: 'rgba(15,23,42,0.8)',
                    color: a.color,
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {runningScope === a.key ? '...' : '▶ Çalıştır'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4 Sekme */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        {[
          { id: 'inbox', label: `Onay Kutusu (${stats.pending_approval ?? 0})` },
          { id: 'chain', label: 'Görev zinciri (HakanKaanSelinEmreDeniz)' },
          { id: 'test_center', label: `Agent test merkezi (DRY RUN • ${scenarios.length})` },
          { id: 'scheduler', label: `Zamanlayıcı & Handoff akışı (${messages.length})` },
        ].map((tb) => (
          <button
            key={tb.id}
            onClick={() => setActiveTab(tb.id)}
            style={{
              padding: '9px 14px',
              borderRadius: 8,
              border: activeTab === tb.id ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.2)',
              background: activeTab === tb.id ? 'rgba(56,189,248,0.16)' : 'rgba(15,23,42,0.75)',
              color: activeTab === tb.id ? '#7dd3fc' : '#cbd5e1',
              fontWeight: 700,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {/* SEKME 1: ONAY KUTUSU */}
      {activeTab === 'inbox' && (
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            background: 'rgba(15,23,42,0.85)',
            border: '1px solid rgba(148,163,184,0.2)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { v: 'WAITING_FOR_APPROVAL', l: 'Onay bekleyenler' },
                { v: 'COMPLETED', l: 'Tamamlananlar' },
                { v: 'FAILED', l: 'Hatalı / reddedilen' },
                { v: 'all', l: 'Tümü' },
              ].map((f) => (
                <button
                  key={f.v}
                  onClick={() => setTaskStatusFilter(f.v)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: 6,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: taskStatusFilter === f.v ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.2)',
                    background: taskStatusFilter === f.v ? 'rgba(56,189,248,0.16)' : 'transparent',
                    color: '#e2e8f0',
                  }}
                >
                  {f.l}
                </button>
              ))}
            </div>
            {selectedAgent !== 'all' && (
              <button
                onClick={() => setSelectedAgent('all')}
                style={{ fontSize: 12, background: 'transparent', border: 'none', color: '#38bdf8', cursor: 'pointer' }}
              >
                Filtreyi temizle ({selectedAgent}) 
              </button>
            )}
          </div>

          {loading ? (
            <div style={{ padding: 20, color: '#94a3b8' }}>Yükleniyor...</div>
          ) : tasks.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
              Bu filtrede görev bulunamadı.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {tasks.map((t) => {
                const risk = RISK_META[t.risk_level] || RISK_META.low;
                const waText = t.payload?.whatsapp_message || t.payload?.wa_message || t.payload?.vip_drafts?.[0]?.whatsapp_message || '';
                const waPhone = t.phone || t.payload?.vip_drafts?.[0]?.phone;
                const waUrl = waText ? buildWaLink(waPhone, waText) : null;
                const isWaiting = t.status === 'WAITING_FOR_APPROVAL' || t.status === 'pending_approval';
                const isEditing = editingTaskId === t.id;

                return (
                  <div
                    key={t.id}
                    style={{
                      padding: 12,
                      borderRadius: 8,
                      background: 'rgba(30,41,59,0.75)',
                      border: '1px solid rgba(148,163,184,0.2)',
                    }}
                  >
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, color: t.agent_color }}>
                          {t.agent_emoji} {t.agent_name}
                        </span>
                        <span style={{ fontWeight: 700, fontSize: 14 }}>#{t.id} — {t.title}</span>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: 99,
                            background: risk.bg,
                            color: risk.color,
                          }}
                        >
                          {risk.label}
                        </span>
                        <span style={{ fontSize: 11, color: '#94a3b8' }}>
                          [{t.status}] • {t.tool_calls?.length || 0} tool • {t.duration_ms || 0}ms
                        </span>
                      </div>
                      <span style={{ fontSize: 11, color: '#94a3b8' }}>{fmtTime(t.created_at)}</span>
                    </div>

                    <div style={{ fontSize: 13, color: '#e2e8f0', marginTop: 6 }}>{t.summary}</div>

                    {t.company_name && (
                      <div style={{ fontSize: 12, color: '#93c5fd', marginTop: 4 }}>
                        Müşteri: <strong>{t.company_name}</strong> {t.city ? `(${t.city})` : ''} {t.phone ? `• ${t.phone}` : ''}{' '}
                        {t.customer_id && (
                          <Link to={`/customers/${t.customer_id}`} style={{ color: '#38bdf8', marginLeft: 6 }}>
                            Kartı aç 
                          </Link>
                        )}
                      </div>
                    )}

                    {t.task_type === 'whatsapp_pipeline_update' && t.payload && (
                      <div style={{
                        marginTop: 8,
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: 'rgba(37, 211, 102, 0.1)',
                        border: '1px solid rgba(37, 211, 102, 0.35)',
                        fontSize: 12,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6
                      }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                          <span style={{ fontWeight: 800, color: '#4ade80' }}>
                            Pipeline Hamlesi: {t.payload.current_stage_label || 'Havuz'} →{' '}
                          </span>
                          {isWaiting ? (
                            <select
                              value={stageOverrides[t.id] || t.payload.suggested_stage || 'contact'}
                              onChange={(e) => setStageOverrides(prev => ({ ...prev, [t.id]: e.target.value }))}
                              style={{
                                padding: '3px 8px',
                                borderRadius: 6,
                                background: '#0f172a',
                                color: '#86efac',
                                border: '1px solid #22c55e',
                                fontSize: 12,
                                fontWeight: 800
                              }}
                            >
                              <option value="lead">Potansiyel (Lead)</option>
                              <option value="contact">İlk Temas & Ziyaret</option>
                              <option value="proposal">Teklif & Proforma</option>
                              <option value="negotiation">Ticari Pazarlık</option>
                              <option value="won">Teslimat & Satış</option>
                              <option value="lost">Arşiv / İptal</option>
                            </select>
                          ) : (
                            <strong style={{ color: '#86efac' }}>{t.payload.suggested_stage_label}</strong>
                          )}
                          {t.payload.is_status_reply && (
                            <span style={{ padding: '2px 7px', borderRadius: 99, background: 'rgba(245,158,11,0.22)', color: '#fcd34d', fontSize: 11, fontWeight: 800 }}>
                              📸 WhatsApp Durum Yanıtı
                            </span>
                          )}
                          {t.payload.detected_vehicle && (
                            <span style={{ padding: '2px 7px', borderRadius: 99, background: 'rgba(56,189,248,0.18)', color: '#7dd3fc', fontSize: 11, fontWeight: 700 }}>
                              🚚 {t.payload.detected_vehicle}
                            </span>
                          )}
                          {t.payload.detected_trade_in && (
                            <span style={{ padding: '2px 7px', borderRadius: 99, background: 'rgba(168,85,247,0.2)', color: '#e9d5ff', fontSize: 11, fontWeight: 700 }}>
                              🔄 Takas: {t.payload.detected_trade_in}
                            </span>
                          )}
                          {t.payload.followup_date && (
                            <span style={{ padding: '2px 7px', borderRadius: 99, background: 'rgba(234,179,8,0.2)', color: '#fde68a', fontSize: 11, fontWeight: 700 }}>
                              📅 Takip: {t.payload.followup_date}
                            </span>
                          )}
                        </div>
                        {t.payload.raw_excerpt && (
                          <div style={{ fontSize: 11, color: '#cbd5e1', fontStyle: 'italic' }}>
                            “{t.payload.raw_excerpt.slice(0, 220)}{t.payload.raw_excerpt.length > 220 ? '…' : ''}”
                          </div>
                        )}
                      </div>
                    )}

                    {t.evidence?.length > 0 && (
                      <div style={{ marginTop: 6, fontSize: 11, color: '#86efac', background: 'rgba(20,83,45,0.25)', padding: '6px 8px', borderRadius: 6 }}>
                        <strong>Kanıtlar:</strong> {t.evidence.join(' | ')}
                      </div>
                    )}

                    {t.error_message && (
                      <div style={{ marginTop: 6, fontSize: 11, color: '#fca5a5' }}>
                        Not/hata: {t.error_message}
                      </div>
                    )}

                    {isEditing ? (
                      <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <input
                          value={editSummary}
                          onChange={(e) => setEditSummary(e.target.value)}
                          placeholder="Görev özeti..."
                          style={{ padding: 8, borderRadius: 6, background: '#0f172a', color: '#fff', border: '1px solid #475569' }}
                        />
                        <textarea
                          rows={3}
                          value={editMessage}
                          onChange={(e) => setEditMessage(e.target.value)}
                          placeholder="WhatsApp mesaj taslağı..."
                          style={{ padding: 8, borderRadius: 6, background: '#0f172a', color: '#fff', border: '1px solid #475569' }}
                        />
                        <div style={{ display: 'flex', gap: 8 }}>
                          {buildWaLink(waPhone, 'x') && (
                            <button
                              onClick={() => handleSaveEditApprove(t, waPhone)}
                              style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: '#15803d', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Kaydet, WhatsApp'ta gönder & onayla
                            </button>
                          )}
                          <button
                            onClick={() => handleSaveEditApprove(t)}
                            style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #16a34a', background: 'transparent', color: '#86efac', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Kaydet & onayla (göndermeden)
                          </button>
                          <button
                            onClick={() => setEditingTaskId(null)}
                            style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #475569', background: 'transparent', color: '#cbd5e1', cursor: 'pointer' }}
                          >
                            İptal
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                        {isWaiting && (
                          <>
                            {waUrl && (
                              <button
                                onClick={() => handleApprove(t, waUrl)}
                                style={{ padding: '6px 12px', borderRadius: 6, border: 'none', background: '#15803d', color: '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                              >
                                WhatsApp'ta gönder & onayla
                              </button>
                            )}
                            <button
                              onClick={() => handleApprove(t)}
                              style={{ padding: '6px 12px', borderRadius: 6, border: waUrl ? '1px solid #16a34a' : 'none', background: waUrl ? 'transparent' : '#16a34a', color: waUrl ? '#86efac' : '#fff', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                            >
                              {waUrl ? 'Onayla (göndermeden)' : 'Onayla'}
                            </button>
                            <button
                              onClick={() => startEdit(t)}
                              style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #38bdf8', background: 'rgba(56,189,248,0.12)', color: '#7dd3fc', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                            >
                              Düzenle
                            </button>
                            <button
                              onClick={() => handleReject(t)}
                              style={{ padding: '6px 12px', borderRadius: 6, border: '1px solid #ef4444', background: 'rgba(239,68,68,0.12)', color: '#fca5a5', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}
                            >
                              Reddet
                            </button>
                          </>
                        )}
                        {waUrl && !isWaiting && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ padding: '6px 12px', borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 700, textDecoration: 'none' }}
                          >
                            WhatsApp taslağını aç
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SEKME 2: GÖREV ZİNCİRİ (KABUL TESTİ) */}
      {activeTab === 'chain' && (
        <div
          style={{
            padding: 16,
            borderRadius: 12,
            background: 'rgba(15,23,42,0.85)',
            border: '1px solid rgba(56,189,248,0.25)',
          }}
        >
          <h3 style={{ marginTop: 0 }}>Uçtan Uca Satış Hattı Zinciri (Hakan Kaan Selin Emre Deniz Hakan)</h3>
          <textarea
            rows={2}
            value={chainGoal}
            onChange={(e) => setChainGoal(e.target.value)}
            style={{ width: '100%', padding: 10, borderRadius: 8, background: '#0f172a', color: '#fff', border: '1px solid #334155', marginBottom: 10 }}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 14 }}>
            <input
              value={chainCity}
              onChange={(e) => setChainCity(e.target.value)}
              placeholder="Şehir (örn: Amasya)"
              style={{ padding: '8px 10px', borderRadius: 6, background: '#0f172a', color: '#fff', border: '1px solid #334155' }}
            />
            <input
              value={chainSector}
              onChange={(e) => setChainSector(e.target.value)}
              placeholder="Sektör (örn: nakliye)"
              style={{ padding: '8px 10px', borderRadius: 6, background: '#0f172a', color: '#fff', border: '1px solid #334155' }}
            />
            <label style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <input type="checkbox" checked={chainDryRun} onChange={(e) => setChainDryRun(e.target.checked)} />
              DRY RUN (DB'ye yazmadan simüle et)
            </label>
            <button
              onClick={handleRunChain}
              disabled={chainRunning}
              style={{
                padding: '9px 16px',
                borderRadius: 8,
                border: 'none',
                background: 'linear-gradient(135deg, #2563eb, #10b981)',
                color: '#fff',
                fontWeight: 800,
                cursor: chainRunning ? 'wait' : 'pointer',
              }}
            >
              {chainRunning ? 'Zincir çalışıyor...' : '▶ Zinciri başlat'}
            </button>
          </div>

          {chainResult && (
            <div>
              <div style={{ padding: 10, borderRadius: 8, background: 'rgba(20,83,45,0.28)', border: '1px solid rgba(34,197,94,0.4)', marginBottom: 12, fontSize: 13 }}>
                <strong>Sonuç:</strong> {chainResult.ok ? 'Başarılı' : 'Kısmi'} | Kök Görev ID: <strong>#{chainResult.root_task_id || 'DRY'}</strong> |{' '}
                {chainResult.total_steps} Adım • {chainResult.total_tool_calls} Gerçek Tool • {chainResult.total_handoffs} Yapısal Devir • {chainResult.total_duration_ms}ms
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {(chainResult.steps || []).map((st) => (
                  <div key={st.step} style={{ padding: 10, borderRadius: 8, background: 'rgba(30,41,59,0.75)', border: '1px solid rgba(148,163,184,0.2)' }}>
                    <div style={{ fontWeight: 700, fontSize: 13 }}>
                      Adım {st.step}: {st.agent?.toUpperCase()} ({st.role}) — <span style={{ color: '#4ade80' }}>{st.status}</span> (Task #{st.task_id})
                    </div>
                    <div style={{ fontSize: 12, color: '#e2e8f0', marginTop: 4 }}>{st.summary}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>
                      Tools: {(st.tool_calls || []).map((tc) => `${tc.tool}(${tc.ok ? 'OK' : 'ERR'})`).join(', ')} • {st.duration_ms}ms
                    </div>
                    {st.evidence?.length > 0 && (
                      <div style={{ fontSize: 11, color: '#86efac', marginTop: 3 }}>Kanıt: {st.evidence.join(' | ')}</div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SEKME 3: AGENT TEST MERKEZİ (DRY RUN - 40 SENARYO) */}
      {activeTab === 'test_center' && (
        <div
          style={{
            padding: 16,
            borderRadius: 12,
            background: 'rgba(15,23,42,0.85)',
            border: '1px solid rgba(168,85,247,0.3)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0 }}>Agent Test Merkezi (DRY RUN — 8 Ajan × 5 Senaryo = 40 Test)</h3>
              <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 3 }}>
                Gerçek DB verisini okur, tool allowlist & deterministik matematik & güvenlik kurallarını doğrular; canlı müşteriye yazmaz veya mesaj göndermez.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <select
                value={testAgentScope}
                onChange={(e) => setTestAgentScope(e.target.value)}
                style={{ padding: '7px 10px', borderRadius: 6, background: '#0f172a', color: '#fff', border: '1px solid #475569' }}
              >
                <option value="all">Tüm 8 Ajan (40 Test)</option>
                {agents.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.emoji} {a.name} (5 Test)
                  </option>
                ))}
              </select>
              <button
                onClick={() => handleRunTestCenter(testAgentScope)}
                disabled={testRunning}
                style={{
                  padding: '8px 14px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#7c3aed',
                  color: '#fff',
                  fontWeight: 700,
                  cursor: testRunning ? 'wait' : 'pointer',
                }}
              >
                {testRunning ? 'Testler çalışıyor...' : '▶ DRY-RUN testleri çalıştır'}
              </button>
            </div>
          </div>

          {testResult && (
            <div style={{ marginBottom: 14 }}>
              <div
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: testResult.ok ? 'rgba(20,83,45,0.3)' : 'rgba(127,29,29,0.35)',
                  border: `1px solid ${testResult.ok ? '#22c55e' : '#ef4444'}`,
                  marginBottom: 10,
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                Sonuç: {testResult.passed}/{testResult.total_tests} Geçti (%{testResult.pass_rate_pct}) • Toplam Süre: {testResult.total_duration_ms}ms
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #334155', textAlign: 'left', color: '#94a3b8' }}>
                      <th style={{ padding: 6 }}>Durum</th>
                      <th style={{ padding: 6 }}>Ajan</th>
                      <th style={{ padding: 6 }}>Senaryo</th>
                      <th style={{ padding: 6 }}>Beklenen Tool</th>
                      <th style={{ padding: 6 }}>Özet / kanıt</th>
                      <th style={{ padding: 6 }}>Süre</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(testResult.results || []).map((r) => (
                      <tr key={r.test_id} style={{ borderBottom: '1px solid rgba(51,65,85,0.5)' }}>
                        <td style={{ padding: 6, fontWeight: 800, color: r.passed ? '#4ade80' : '#f87171' }}>
                          {r.passed ? 'PASS' : 'FAIL'}
                        </td>
                        <td style={{ padding: 6 }}>{r.agent_key}</td>
                        <td style={{ padding: 6 }}>{r.name}</td>
                        <td style={{ padding: 6, fontFamily: 'monospace', color: '#7dd3fc' }}>{r.expected_tool}</td>
                        <td style={{ padding: 6 }}>
                          {r.passed ? r.summary : <span style={{ color: '#fca5a5' }}>{(r.failed_reasons || []).join('; ')}</span>}
                        </td>
                        <td style={{ padding: 6 }}>{r.duration_ms}ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!testResult && (
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              Hazır senaryo sayısı: <strong>{scenarios.length}</strong>. Başlatmak için yukarıdaki "DRY-RUN testleri çalıştır" butonuna tıklayın.
            </div>
          )}
        </div>
      )}

      {/* SEKME 4: ZAMANLAYICI & HANDOFF AKIŞI */}
      {activeTab === 'scheduler' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(360px, 100%), 1fr))', gap: 14 }}>
          <div style={{ padding: 14, borderRadius: 12, background: 'rgba(15,23,42,0.85)', border: '1px solid rgba(148,163,184,0.2)' }}>
            <h3 style={{ marginTop: 0 }}>Ajan bazlı akıllı zamanlayıcı</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {schedules.map((sc) => (
                <div
                  key={sc.agent_key}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: 8,
                    borderRadius: 8,
                    background: 'rgba(30,41,59,0.7)',
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700 }}>
                    {sc.emoji} {sc.name}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <select
                      value={sc.trigger_mode}
                      onChange={(e) => handleUpdateSchedule(sc.agent_key, { trigger_mode: e.target.value })}
                      style={{ padding: '4px 6px', borderRadius: 6, background: '#0f172a', color: '#fff', border: '1px solid #475569', fontSize: 11 }}
                    >
                      <option value="daily">Günlük</option>
                      <option value="interval">Aralıklı</option>
                      <option value="event_only">Yalnızca olay</option>
                    </select>
                    <input
                      type="number"
                      min={10}
                      max={1440}
                      defaultValue={sc.interval_minutes}
                      onBlur={(e) => handleUpdateSchedule(sc.agent_key, { interval_minutes: Number(e.target.value) })}
                      style={{ width: 64, padding: '4px 6px', borderRadius: 6, background: '#0f172a', color: '#fff', border: '1px solid #475569', fontSize: 11 }}
                    />
                    <button
                      onClick={() => handleUpdateSchedule(sc.agent_key, { enabled: !sc.enabled })}
                      style={{
                        padding: '4px 8px',
                        borderRadius: 6,
                        border: 'none',
                        background: sc.enabled ? '#16a34a' : '#475569',
                        color: '#fff',
                        fontSize: 11,
                        cursor: 'pointer',
                      }}
                    >
                      {sc.enabled ? 'Aktif' : 'Pasif'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ padding: 14, borderRadius: 12, background: 'rgba(15,23,42,0.85)', border: '1px solid rgba(148,163,184,0.2)' }}>
            <h3 style={{ marginTop: 0 }}>Yapısal Görev Devirleri (Structured Handoffs)</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 420, overflowY: 'auto' }}>
              {messages.map((m) => (
                <div key={m.id} style={{ padding: 8, borderRadius: 8, background: 'rgba(30,41,59,0.7)', fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: 11 }}>
                    <span>
                      <strong style={{ color: m.from_color }}>{m.from_emoji} {m.from_name}</strong> {' '}
                      <strong style={{ color: m.to_color }}>{m.to_emoji} {m.to_name}</strong> [{m.message_type}]
                    </span>
                    <span>{fmtTime(m.created_at)}</span>
                  </div>
                  <div style={{ marginTop: 4, color: '#e2e8f0' }}>{m.message}</div>
                  {m.expected_output && (
                    <div style={{ marginTop: 3, fontSize: 11, color: '#7dd3fc' }}>Beklenen çıktı: {m.expected_output}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
