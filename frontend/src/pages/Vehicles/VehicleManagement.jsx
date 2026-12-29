import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { vehiclesApi } from '../../api/client';
import { FiTruck, FiPlus, FiEdit2, FiTrash2, FiSearch, FiCheck, FiX, FiBarChart2, FiLayers, FiPackage, FiUsers, FiShield, FiClock, FiFileText, FiAlertTriangle } from 'react-icons/fi';
import StockMatchModal from './StockMatchModal';
import SmartChassisMatcherModal from '../../components/Vehicles/SmartChassisMatcherModal';
import toast from 'react-hot-toast';

const EMPTY_STOCK_FORM = {
  vehicle_id: '',
  chassis_no: '',
  motor_no: '',
  package_code: '',
  status: 'in_stock',
  location: 'Samsun Merkez Bayi',
  year: 2026,
  color: 'Beyaz',
  list_price: '',
  currency: 'TL',
  notes: '',
  reserved_customer_name: '',
  reserved_until: '',
  manufacturing_date: '',
  homologation_category: 'N1',
  certificate_type: 'incomplete',
  artes_uploaded: false,
};

const STOCK_STATUS_META = {
  in_stock: { label: 'Hazır Stokta', bg: 'rgba(16, 185, 129, 0.2)', color: '#34d399', border: 'rgba(52, 211, 153, 0.4)' },
  in_transit: { label: 'Yolda / Sevkiyatta', bg: 'rgba(56, 189, 248, 0.2)', color: '#38bdf8', border: 'rgba(56, 189, 248, 0.4)' },
  reserved: { label: 'Opsiyonlu (Rezerve)', bg: 'rgba(245, 158, 11, 0.22)', color: '#fbbf24', border: 'rgba(251, 191, 36, 0.45)' },
  sold: { label: 'Satıldı / Faturalandı', bg: 'rgba(148, 163, 184, 0.2)', color: '#cbd5e1', border: 'rgba(148, 163, 184, 0.35)' },
};

export default function VehicleManagement() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('master'); // 'master', 'stock', 'reports'
  const [showChassisMatcher, setShowChassisMatcher] = useState(false);

  // Master Vehicles State
  const [masterVehicles, setMasterVehicles] = useState([]);
  const [groupFilter, setGroupFilter] = useState('');
  const [searchCode, setSearchCode] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState(null);
  const [masterForm, setMasterForm] = useState({
    brand: 'IVECO',
    vehicle_group: 'Daily',
    vehicle_sub_group: 'Şasi Kamyonet',
    model_code: '',
    tonnage_kg: 3500,
    wheel_type: 'twin',
    wheel_count: 6,
    engine_code: 'F1A',
    engine_power: 160,
    engine_volume: 2.3,
    transmission: 'Manuel',
    transmission_code: 'MAN',
    body_volume: '',
    wheelbase: '',
    wbs: '',
    equipment_level: '',
    usage_type: '',
    body_type: '',
    body_length: '',
    body_width: '',
    body_height: '',
    body_brand: '',
    body_price: '',
    active: true
  });

  // Stock State
  const [stocks, setStocks] = useState([]);
  const [stockStatusFilter, setStockStatusFilter] = useState('all');
  const [selectedStockForMatch, setSelectedStockForMatch] = useState(null);
  const [showAddStockModal, setShowAddStockModal] = useState(false);
  const [editingStock, setEditingStock] = useState(null);
  const [stockForm, setStockForm] = useState({ ...EMPTY_STOCK_FORM });

  // Reports State
  const [reports, setReports] = useState(null);
  const [loadingReports, setLoadingReports] = useState(false);

  useEffect(() => {
    loadMasterVehicles();
    loadStocks();
    loadReports();
  }, []);

  const loadMasterVehicles = () => {
    vehiclesApi.getMasterVehicles({
      vehicle_group: groupFilter || undefined,
      model_code: searchCode || undefined,
      active_only: false,
      limit: 200
    })
      .then(res => setMasterVehicles(res.data || []))
      .catch(() => toast.error('Araç kataloğu yüklenemedi'));
  };

  const loadStocks = () => {
    vehiclesApi.getStockList()
      .then(res => setStocks(res.data || []))
      .catch(() => toast.error('Stok listesi yüklenemedi'));
  };

  const loadReports = () => {
    setLoadingReports(true);
    vehiclesApi.getDemandReports()
      .then(res => setReports(res.data))
      .catch(() => toast.error('Talep raporları yüklenemedi'))
      .finally(() => setLoadingReports(false));
  };

  useEffect(() => {
    loadMasterVehicles();
  }, [groupFilter, searchCode]);

  // Master Vehicle Handlers
  const handleSaveMaster = async (e) => {
    e.preventDefault();
    if (!masterForm.model_code) {
      toast.error('Model kodu zorunludur');
      return;
    }

    try {
      const payload = {
        ...masterForm,
        tonnage_kg: masterForm.tonnage_kg ? parseInt(masterForm.tonnage_kg) : null,
        engine_power: masterForm.engine_power ? parseInt(masterForm.engine_power) : null,
        engine_volume: masterForm.engine_volume ? parseFloat(masterForm.engine_volume) : null,
        body_volume: masterForm.body_volume ? parseFloat(masterForm.body_volume) : null,
        wheelbase: masterForm.wheelbase ? parseInt(masterForm.wheelbase) : null,
        wbs: masterForm.wbs ? parseInt(masterForm.wbs) : null,
        body_length: masterForm.body_length ? parseFloat(masterForm.body_length) : null,
        body_width: masterForm.body_width ? parseFloat(masterForm.body_width) : null,
        body_height: masterForm.body_height ? parseFloat(masterForm.body_height) : null,
        body_price: masterForm.body_price ? parseFloat(masterForm.body_price) : null,
      };

      if (editingVehicle) {
        await vehiclesApi.updateMasterVehicle(editingVehicle.id, payload);
        toast.success('Araç tanımı güncellendi');
      } else {
        await vehiclesApi.createMasterVehicle(payload);
        toast.success('Yeni araç tanımı eklendi');
      }

      setShowAddModal(false);
      setEditingVehicle(null);
      loadMasterVehicles();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Kayıt sırasında hata oluştu');
    }
  };

  const handleToggleActive = async (v) => {
    try {
      await vehiclesApi.updateMasterVehicle(v.id, { active: !v.active });
      toast.success(v.active ? 'Araç pasife alındı' : 'Araç aktifleştirildi');
      loadMasterVehicles();
    } catch {
      toast.error('Durum değiştirilemedi');
    }
  };

  // Stock Handlers
  const openNewStockModal = () => {
    setEditingStock(null);
    setStockForm({ ...EMPTY_STOCK_FORM });
    setShowAddStockModal(true);
  };

  const openEditStockModal = (st) => {
    setEditingStock(st);
    setStockForm({
      vehicle_id: st.vehicle_id || '',
      chassis_no: st.chassis_no || '',
      motor_no: st.motor_no || '',
      package_code: st.package_code || '',
      status: st.status || 'in_stock',
      location: st.location || 'Samsun Merkez Bayi',
      year: st.year || 2026,
      color: st.color || 'Beyaz',
      list_price: st.list_price ?? '',
      currency: st.currency || 'TL',
      notes: st.notes || '',
      reserved_customer_name: st.reserved_customer_name || '',
      reserved_until: st.reserved_until || '',
      manufacturing_date: st.manufacturing_date || '',
      homologation_category: st.homologation_category || 'N1',
      certificate_type: st.certificate_type || 'incomplete',
      artes_uploaded: Boolean(st.artes_uploaded),
    });
    setShowAddStockModal(true);
  };

  const handleSaveStock = async (e) => {
    e.preventDefault();
    if (!stockForm.vehicle_id) {
      toast.error('Lütfen araç modelini seçin');
      return;
    }

    const payload = {
      ...stockForm,
      vehicle_id: parseInt(stockForm.vehicle_id, 10),
      year: parseInt(stockForm.year, 10) || 2026,
      list_price: stockForm.list_price !== '' && stockForm.list_price !== null ? parseFloat(stockForm.list_price) : null,
      chassis_no: stockForm.chassis_no?.trim() || null,
      motor_no: stockForm.motor_no?.trim() || null,
      package_code: stockForm.package_code?.trim() || null,
      reserved_customer_name: stockForm.status === 'reserved' ? (stockForm.reserved_customer_name?.trim() || null) : null,
      reserved_until: stockForm.status === 'reserved' && stockForm.reserved_until ? stockForm.reserved_until : null,
      manufacturing_date: stockForm.manufacturing_date || null,
      artes_uploaded: Boolean(stockForm.artes_uploaded),
    };

    try {
      if (editingStock) {
        await vehiclesApi.updateStock(editingStock.id, payload);
        toast.success('Şasi ve opsiyon bilgileri güncellendi.');
      } else {
        await vehiclesApi.createStock(payload);
        toast.success('Stok şasisi envantere eklendi.');
      }
      setShowAddStockModal(false);
      setEditingStock(null);
      loadStocks();
    } catch {
      toast.error('Stok kaydedilemedi');
    }
  };

  const handleQuickReleaseReservation = async (st) => {
    try {
      await vehiclesApi.updateStock(st.id, {
        status: 'in_stock',
        reserved_customer_name: null,
        reserved_until: null,
      });
      toast.success('Opsiyon kaldırıldı, şasi tekrar hazır stoğa alındı.');
      loadStocks();
    } catch {
      toast.error('Opsiyon kaldırılamadı');
    }
  };

  const handleQuickMarkArtesUploaded = async (st) => {
    try {
      await vehiclesApi.updateStock(st.id, { artes_uploaded: true });
      toast.success('ARTES uygunluk belgesi yüklendi olarak işaretlendi.');
      loadStocks();
    } catch {
      toast.error('ARTES durumu güncellenemedi');
    }
  };

  const handleDeleteStock = async (stockId) => {
    if (!confirm('Bu stok kaydını silmek istediğinize emin misiniz?')) return;
    try {
      await vehiclesApi.deleteStock(stockId);
      toast.success('Stok aracı silindi');
      loadStocks();
    } catch {
      toast.error('Silme başarısız');
    }
  };

  return (
    <div className="animate-in" style={{ padding: '0 0 2rem 0' }}>
      {/* Page Header */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        flexWrap: 'wrap', gap: 12, marginBottom: '1.5rem'
      }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '24px', fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 10 }}>
            <FiTruck color="#38bdf8" /> IVECO araç yönetimi & talep zekâsı
          </h2>
          <p style={{ margin: '4px 0 0 0', fontSize: '14px', color: '#94a3b8' }}>
            Merkezi dinamik araç master verileri, bayi fiziksel stok envanteri ve müşteri talep analizleri
          </p>
        </div>

        {/* Tab Switcher */}
        <div style={{ display: 'flex', gap: 6, background: '#1e293b', padding: 4, borderRadius: 8, border: '1px solid rgba(255,255,255,0.08)' }}>
          <button
            type="button"
            onClick={() => setActiveTab('master')}
            style={{
              padding: '8px 16px', borderRadius: 8, fontSize: '13px', fontWeight: 700,
              border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
              background: activeTab === 'master' ? '#004B93' : 'transparent',
              color: activeTab === 'master' ? '#fff' : '#94a3b8'
            }}
          >
            <FiTruck size={14} /> Araç Kataloğu ({masterVehicles.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            style={{
              padding: '8px 16px', borderRadius: 8, fontSize: '13px', fontWeight: 700,
              border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
              background: activeTab === 'stock' ? '#059669' : 'transparent',
              color: activeTab === 'stock' ? '#fff' : '#94a3b8'
            }}
          >
            <FiPackage size={14} /> Stok Envanteri ({stocks.length})
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('reports'); loadReports(); }}
            style={{
              padding: '8px 16px', borderRadius: 8, fontSize: '13px', fontWeight: 700,
              border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6,
              background: activeTab === 'reports' ? '#4f46e5' : 'transparent',
              color: activeTab === 'reports' ? '#fff' : '#94a3b8'
            }}
          >
            <FiBarChart2 size={14} /> Talep & trend raporları
          </button>
          <button
            type="button"
            onClick={() => setShowChassisMatcher(true)}
            style={{
              padding: '8px 16px', borderRadius: 8, fontSize: '13px', fontWeight: 800,
              border: '1px solid rgba(56, 189, 248, 0.4)', cursor: 'pointer',
              background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
              color: '#fff', display: 'flex', alignItems: 'center', gap: 6,
              boxShadow: '0 2px 8px rgba(2, 132, 199, 0.3)'
            }}
          >
            <FiLayers size={14} /> Şasi & üstyapı hesaplayıcı
          </button>
        </div>
      </div>

      {/* ── TAB 1: VEHICLE MASTER DATA ── */}
      {activeTab === 'master' && (
        <div className="card">
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="form-select"
                style={{ width: 140 }}
                value={groupFilter}
                onChange={e => setGroupFilter(e.target.value)}
              >
                <option value="">Tüm gruplar</option>
                <option value="Daily">Daily</option>
                <option value="Eurocargo">Eurocargo</option>
                <option value="S-Way">S-Way</option>
                <option value="X-Way">X-Way</option>
                <option value="T-Way">T-Way</option>
              </select>
              <input
                type="text"
                className="form-input"
                placeholder="Model kodu ara (35C16, 150E21...)"
                value={searchCode}
                onChange={e => setSearchCode(e.target.value)}
                style={{ width: 220 }}
              />
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => { setEditingVehicle(null); setShowAddModal(true); }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
            >
              <FiPlus size={14} /> Yeni model / WBS ekle
            </button>
          </div>

          <div className="vm-table-wrap" style={{ overflowX: 'auto' }}>
            <table className="table" style={{ width: '100%', fontSize: '14px' }}>
              <thead>
                <tr>
                  <th>Grup</th>
                  <th>Kategori</th>
                  <th>Model kodu</th>
                  <th>Tonaj / teker</th>
                  <th>Motor (BG)</th>
                  <th>Dingil / WBS / hacim</th>
                  <th>Şanzıman</th>
                  <th>Donanım / kullanım</th>
                  <th>Durum</th>
                  <th style={{ textAlign: 'right' }}>İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {masterVehicles.map(v => (
                  <tr key={v.id} style={{ opacity: v.active ? 1 : 0.5 }}>
                    <td><strong style={{ color: '#38bdf8' }}>{v.vehicle_group}</strong></td>
                    <td>{v.vehicle_sub_group || '-'}</td>
                    <td><span style={{ fontWeight: 800, color: '#f8fafc' }}>{v.model_code}</span></td>
                    <td>{v.tonnage_kg ? `${v.tonnage_kg} kg` : '-'} / {v.wheel_type === 'twin' ? 'Çift' : 'Tek'}</td>
                    <td>{v.engine_power ? `${v.engine_power} BG` : '-'}</td>
                    <td>
                      {v.wheelbase ? `${v.wheelbase} mm Dingil` : v.wbs ? `WBS ${v.wbs}` : v.body_volume ? `${v.body_volume} m³` : '-'}
                    </td>
                    <td>{v.transmission}</td>
                    <td>{v.equipment_level || v.usage_type || '-'}</td>
                    <td>
                      {v.active ? (
                        <span className="badge badge-green">Aktif</span>
                      ) : (
                        <span className="badge" style={{ background: '#334155', color: '#94a3b8' }}>Pasif</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        onClick={() => { setEditingVehicle(v); setMasterForm({ ...v }); setShowAddModal(true); }}
                        style={{ background: 'none', border: 'none', color: '#60a5fa', cursor: 'pointer', marginRight: 8 }}
                        title="Düzenle"
                      >
                        <FiEdit2 size={14} />
                      </button>
                      <button
                        onClick={() => handleToggleActive(v)}
                        style={{ background: 'none', border: 'none', color: v.active ? '#ef4444' : '#10b981', cursor: 'pointer' }}
                        title={v.active ? 'Pasife al' : 'Aktifleştir'}
                      >
                        {v.active ? <FiTrash2 size={14} /> : <FiCheck size={14} />}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 2: PHYSICAL VEHICLE STOCK ── */}
      {activeTab === 'stock' && (
        <div className="card">
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 className="card-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                <FiPackage size={18} color="#059669" /> Canlı şasi stoğu, opsiyon & ARTES tescil takibi
              </h3>
              <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: 4 }}>
                Hazır Stok: <strong style={{ color: '#34d399' }}>{stocks.filter(s => s.status === 'in_stock').length}</strong> •{' '}
                Opsiyonlu: <strong style={{ color: '#fbbf24' }}>{stocks.filter(s => s.status === 'reserved').length}</strong> •{' '}
                Yolda: <strong style={{ color: '#38bdf8' }}>{stocks.filter(s => s.status === 'in_transit').length}</strong>
                {stocks.some(s => s.artes_status === 'required') && (
                  <span style={{ marginLeft: 8, color: '#f87171', fontWeight: 800 }}>
                    • ⚠️ ARTES Yükleme Bekleyen: {stocks.filter(s => s.artes_status === 'required').length}
                  </span>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select
                className="form-select"
                style={{ width: 175 }}
                value={stockStatusFilter}
                onChange={e => setStockStatusFilter(e.target.value)}
              >
                <option value="all">Tüm şasiler ({stocks.length})</option>
                <option value="in_stock">Hazır stokta</option>
                <option value="reserved">Opsiyonlu (rezerve)</option>
                <option value="in_transit">Yolda / sevkiyatta</option>
                <option value="sold">Satıldı / faturalandı</option>
              </select>
              <button
                className="btn btn-success btn-sm"
                onClick={openNewStockModal}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700 }}
              >
                <FiPlus size={14} /> Yeni şasi ekle
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto', padding: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(340px, 100%), 1fr))', gap: '1rem' }}>
              {stocks
                .filter(st => stockStatusFilter === 'all' || st.status === stockStatusFilter)
                .map(st => {
                const v = st.vehicle;
                const statusMeta = STOCK_STATUS_META[st.status] || STOCK_STATUS_META.in_stock;
                const isArtesRequired = st.artes_status === 'required';
                const isArtesUploaded = st.artes_status === 'uploaded';
                return (
                  <div key={st.id} style={{
                    background: 'var(--bg-input)', borderRadius: 12, padding: '1.1rem',
                    border: isArtesRequired
                      ? '1px solid rgba(248, 113, 113, 0.55)'
                      : st.status === 'reserved'
                        ? '1px solid rgba(251, 191, 36, 0.45)'
                        : '1px solid rgba(255, 255, 255, 0.08)',
                    display: 'flex', flexDirection: 'column', gap: 10
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#f8fafc' }}>
                          {v?.display_title || `${v?.vehicle_group || 'IVECO'} ${v?.model_code || ''}`}
                        </h4>
                        <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: 2, fontFamily: 'monospace' }}>
                          Şasi: <strong style={{ color: '#e2e8f0' }}>{st.chassis_no || 'Belirtilmedi'}</strong>
                          {st.motor_no ? ` • Motor: ${st.motor_no}` : ''}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#7dd3fc', marginTop: 2 }}>
                          📍 {st.location}{st.package_code ? ` • Paket: ${st.package_code}` : ''}
                        </div>
                      </div>
                      <span style={{
                        padding: '3px 9px', borderRadius: 99, fontSize: '11px', fontWeight: 800,
                        background: statusMeta.bg, color: statusMeta.color, border: `1px solid ${statusMeta.border}`,
                        whiteSpace: 'nowrap'
                      }}>
                        {statusMeta.label}
                      </span>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: '12.5px', color: '#cbd5e1' }}>
                      <span>Model: <strong>{st.year}</strong></span>
                      <span>• Renk: <strong>{st.color}</strong></span>
                      <span>• Sınıf: <strong>{st.homologation_category || 'N1'} ({st.certificate_type === 'complete' ? 'TAM ARAÇ' : 'Şasi'})</strong></span>
                      {st.list_price && (
                        <span style={{ color: '#10b981', fontWeight: 800 }}>
                          • {st.list_price.toLocaleString('tr-TR')} {st.currency}
                        </span>
                      )}
                    </div>

                    {/* ARTES Uygunluk & Tescil Durumu Şeridi */}
                    <div style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
                      padding: '6px 10px', borderRadius: 8, fontSize: '11.5px', fontWeight: 700,
                      background: isArtesRequired
                        ? 'rgba(239, 68, 68, 0.16)'
                        : isArtesUploaded
                          ? 'rgba(16, 185, 129, 0.15)'
                          : 'rgba(148, 163, 184, 0.12)',
                      color: isArtesRequired ? '#fca5a5' : isArtesUploaded ? '#6ee7b7' : '#cbd5e1',
                      border: `1px solid ${isArtesRequired ? 'rgba(239, 68, 68, 0.4)' : isArtesUploaded ? 'rgba(16, 185, 129, 0.35)' : 'rgba(148, 163, 184, 0.2)'}`
                    }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        {isArtesRequired ? <FiAlertTriangle size={13} /> : <FiShield size={13} />}
                        {st.artes_label || 'ARTES Muaf • Standart Tescil'}
                        {st.manufacturing_date ? ` (İmal: ${st.manufacturing_date})` : ''}
                      </span>
                      {isArtesRequired && (
                        <button
                          type="button"
                          onClick={() => handleQuickMarkArtesUploaded(st)}
                          style={{
                            background: '#ef4444', color: '#fff', border: 'none', borderRadius: 5,
                            padding: '2px 7px', fontSize: '11px', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap'
                          }}
                        >
                          ARTES Yüklendi İşaretle
                        </button>
                      )}
                    </div>

                    {/* Opsiyon / Rezervasyon Bilgisi */}
                    {st.status === 'reserved' && (
                      <div style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
                        padding: '6px 10px', borderRadius: 8, fontSize: '12px',
                        background: st.reservation_expired ? 'rgba(239, 68, 68, 0.18)' : 'rgba(245, 158, 11, 0.15)',
                        border: `1px solid ${st.reservation_expired ? 'rgba(239, 68, 68, 0.45)' : 'rgba(245, 158, 11, 0.35)'}`,
                        color: st.reservation_expired ? '#fca5a5' : '#fde68a'
                      }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700 }}>
                          <FiClock size={13} />
                          Opsiyon: {st.reserved_customer_name || 'Müşteri belirtilmedi'}
                          {st.reserved_until ? ` (${st.reserved_until}${st.reservation_expired ? ' — SÜRESİ DOLDU' : ''})` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleQuickReleaseReservation(st)}
                          style={{
                            background: 'rgba(15, 23, 42, 0.7)', color: '#f8fafc', border: '1px solid rgba(255,255,255,0.2)',
                            borderRadius: 5, padding: '2px 7px', fontSize: '11px', fontWeight: 700, cursor: 'pointer'
                          }}
                        >
                          Boşa çıkar
                        </button>
                      </div>
                    )}

                    {st.notes && (
                      <div style={{ fontSize: '0.75rem', color: '#94a3b8', background: 'rgba(0,0,0,0.2)', padding: '6px 8px', borderRadius: 6 }}>
                        {st.notes}
                      </div>
                    )}

                    <div style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6,
                      borderTop: '1px dashed rgba(255,255,255,0.08)', paddingTop: 10, marginTop: 4
                    }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => setSelectedStockForMatch(st.id)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: '11.5px' }}
                        >
                          <FiUsers size={13} /> Eşleşen müşteriler ({st.matching_customer_count || 0})
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/proforma/quick?stock_id=${st.id}`)}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 700, fontSize: '11.5px',
                            padding: '5px 9px', borderRadius: 6, cursor: 'pointer',
                            background: 'rgba(2, 132, 199, 0.22)', color: '#7dd3fc', border: '1px solid rgba(56, 189, 248, 0.4)'
                          }}
                          title="Bu şasinin bilgileriyle hızlı proforma hazırla"
                        >
                          <FiFileText size={12} /> Proforma kes
                        </button>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => openEditStockModal(st)}
                          style={{ background: 'none', border: 'none', color: '#60a5fa', cursor: 'pointer', padding: 4 }}
                          title="Şasi / opsiyon / ARTES düzenle"
                        >
                          <FiEdit2 size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStock(st.id)}
                          style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                          title="Sil"
                        >
                          <FiTrash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: DEMAND INTELLIGENCE REPORTS ── */}
      {activeTab === 'reports' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {loadingReports ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>Raporlar hesaplanıyor...</div>
          ) : reports ? (
            <>
              {/* Total demand summary bar */}
              <div className="card" style={{ padding: '1.25rem', background: 'linear-gradient(90deg, rgba(30, 58, 138, 0.4), rgba(15, 23, 42, 0.8))' }}>
                <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FiBarChart2 size={18} color="#38bdf8" /> IVECO müşteri talep dağılımı ve trend analizi
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#94a3b8' }}>
                  Toplam incelenen talep: <strong>{reports.total_interests} araç ihtiyacı</strong>
                </p>
              </div>

              {/* Grid of Report Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.25rem' }}>
                {/* 1. By Group */}
                <div className="card">
                  <div className="card-header"><h4 className="card-title">Araç grubuna göre talep</h4></div>
                  <div style={{ padding: '1rem' }}>
                    {reports.by_group.map(it => (
                      <div key={it.key} style={{ marginBottom: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: 4 }}>
                          <span><strong>{it.label}</strong></span>
                          <span>{it.demand_count} müşteri (%{it.percentage})</span>
                        </div>
                        <div style={{ width: '100%', height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 4 }}>
                          <div style={{ width: `${it.percentage}%`, height: '100%', background: '#3b82f6', borderRadius: 4 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. By Model */}
                <div className="card">
                  <div className="card-header"><h4 className="card-title">Model bazında talep</h4></div>
                  <div style={{ padding: '1rem' }}>
                    {reports.by_model.slice(0, 6).map(it => (
                      <div key={it.key} style={{ marginBottom: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: 4 }}>
                          <span><strong>{it.label}</strong></span>
                          <span>{it.demand_count} müşteri (%{it.percentage})</span>
                        </div>
                        <div style={{ width: '100%', height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 4 }}>
                          <div style={{ width: `${it.percentage}%`, height: '100%', background: '#10b981', borderRadius: 4 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. By Interest Level */}
                <div className="card">
                  <div className="card-header"><h4 className="card-title">İlgi seviyesi dağılımı</h4></div>
                  <div style={{ padding: '1rem' }}>
                    {reports.by_interest_level.map(it => (
                      <div key={it.key} style={{ marginBottom: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: 4 }}>
                          <span><strong>{it.label}</strong></span>
                          <span>{it.demand_count} talep (%{it.percentage})</span>
                        </div>
                        <div style={{ width: '100%', height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 4 }}>
                          <div style={{ width: `${it.percentage}%`, height: '100%', background: '#f59e0b', borderRadius: 4 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 4. By Purchase Timeframe */}
                <div className="card">
                  <div className="card-header"><h4 className="card-title">Satın alma zamanı</h4></div>
                  <div style={{ padding: '1rem' }}>
                    {reports.by_purchase_timeframe.map(it => (
                      <div key={it.key} style={{ marginBottom: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: 4 }}>
                          <span><strong>{it.label}</strong></span>
                          <span>{it.demand_count} talep (%{it.percentage})</span>
                        </div>
                        <div style={{ width: '100%', height: 6, background: 'rgba(255,255,255,0.06)', borderRadius: 4 }}>
                          <div style={{ width: `${it.percentage}%`, height: '100%', background: '#8b5cf6', borderRadius: 4 }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Stock Match Modal */}
      {selectedStockForMatch && (
        <StockMatchModal
          stockId={selectedStockForMatch}
          onClose={() => setSelectedStockForMatch(null)}
        />
      )}

      {/* Add Master Vehicle Modal */}
      {showAddModal && (
        <div className="modal-overlay" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999
        }}>
          <div className="modal-card animate-in" style={{
            background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 12, width: '100%', maxWidth: 640, maxHeight: '90vh',
            display: 'flex', flexDirection: 'column', overflow: 'hidden'
          }}>
            <div style={{ padding: '1.25rem', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, color: '#f8fafc' }}>
                {editingVehicle ? 'Araç modelini düzenle' : 'Yeni araç modeli tanımla'}
              </h3>
              <button onClick={() => setShowAddModal(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><FiX size={20} /></button>
            </div>
            <form onSubmit={handleSaveMaster} style={{ padding: '1.25rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                <div>
                  <label className="form-label">Araç grubu *</label>
                  <select
                    className="form-control"
                    value={masterForm.vehicle_group}
                    onChange={e => setMasterForm({ ...masterForm, vehicle_group: e.target.value })}
                  >
                    <option value="Daily">Daily</option>
                    <option value="Eurocargo">Eurocargo</option>
                    <option value="S-Way">S-Way</option>
                    <option value="X-Way">X-Way</option>
                    <option value="T-Way">T-Way</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Model kodu *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Örn: 35C16, 150E21, 580"
                    value={masterForm.model_code}
                    onChange={e => setMasterForm({ ...masterForm, model_code: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <div>
                  <label className="form-label">Tonaj (kg)</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="3500, 7200..."
                    value={masterForm.tonnage_kg}
                    onChange={e => setMasterForm({ ...masterForm, tonnage_kg: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Motor Gücü (BG)</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="160, 210, 500..."
                    value={masterForm.engine_power}
                    onChange={e => setMasterForm({ ...masterForm, engine_power: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Motor Hacmi (L)</label>
                  <input
                    type="number"
                    step="0.1"
                    className="form-control"
                    placeholder="2.3, 3.0, 6.7..."
                    value={masterForm.engine_volume}
                    onChange={e => setMasterForm({ ...masterForm, engine_volume: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <div>
                  <label className="form-label">Dingil (Wheelbase mm)</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="3750, 4350..."
                    value={masterForm.wheelbase}
                    onChange={e => setMasterForm({ ...masterForm, wheelbase: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">WBS (Eurocargo)</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="3690, 5175..."
                    value={masterForm.wbs}
                    onChange={e => setMasterForm({ ...masterForm, wbs: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Hacim (Panelvan m³)</label>
                  <input
                    type="number"
                    step="0.1"
                    className="form-control"
                    placeholder="12, 16, 18..."
                    value={masterForm.body_volume}
                    onChange={e => setMasterForm({ ...masterForm, body_volume: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                <div>
                  <label className="form-label">Kasa Uzunluğu (mm - Opsiyonel)</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="Örn: 4200 (wheelbase'den ayrı)"
                    value={masterForm.body_length}
                    onChange={e => setMasterForm({ ...masterForm, body_length: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Kasa tipi / üst yapı</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Açık sac kasa, damper, frigo..."
                    value={masterForm.body_type}
                    onChange={e => setMasterForm({ ...masterForm, body_type: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>İptal</button>
                <button type="submit" className="btn btn-primary">Kaydet</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Stock Modal */}
      {showAddStockModal && (
        <div className="modal-overlay" style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999,
          padding: 12
        }}>
          <div className="modal-card animate-in" style={{
            background: '#0f172a', border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 12, width: '100%', maxWidth: 620, maxHeight: '92vh', overflowY: 'auto', padding: '1.4rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, color: '#f8fafc' }}>
                {editingStock ? 'Şasi, opsiyon & ARTES bilgilerini düzenle' : 'Yeni hazır şasi / stok aracı girişi'}
              </h3>
              <button type="button" onClick={() => setShowAddStockModal(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                <FiX size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveStock} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
                <div>
                  <label className="form-label">Araç modeli *</label>
                  <select
                    className="form-control"
                    value={stockForm.vehicle_id}
                    onChange={e => setStockForm({ ...stockForm, vehicle_id: e.target.value })}
                    required
                  >
                    <option value="">-- Araç seçin --</option>
                    {masterVehicles.filter(v => v.active).map(v => (
                      <option key={v.id} value={v.id}>
                        {v.display_title || `${v.vehicle_group} ${v.model_code}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Stok durumu</label>
                  <select
                    className="form-control"
                    value={stockForm.status}
                    onChange={e => setStockForm({ ...stockForm, status: e.target.value })}
                  >
                    <option value="in_stock">Hazır Stokta</option>
                    <option value="reserved">Opsiyonlu (Rezerve)</option>
                    <option value="in_transit">Yolda / Sevkiyatta</option>
                    <option value="sold">Satıldı / Faturalandı</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <div>
                  <label className="form-label">Şasi No (VIN)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="ZCF35C..."
                    value={stockForm.chassis_no}
                    onChange={e => setStockForm({ ...stockForm, chassis_no: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Motor No</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="F1CFL411..."
                    value={stockForm.motor_no}
                    onChange={e => setStockForm({ ...stockForm, motor_no: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Paket / Donanım</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Business / Comfort / ADR"
                    value={stockForm.package_code}
                    onChange={e => setStockForm({ ...stockForm, package_code: e.target.value })}
                  />
                </div>
              </div>

              {stockForm.status === 'reserved' && (
                <div style={{
                  display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10,
                  padding: '10px', borderRadius: 8, background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.35)'
                }}>
                  <div>
                    <label className="form-label" style={{ color: '#fcd34d' }}>Opsiyonlanan müşteri / firma</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Firma veya müşteri adı"
                      value={stockForm.reserved_customer_name}
                      onChange={e => setStockForm({ ...stockForm, reserved_customer_name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ color: '#fcd34d' }}>Opsiyon bitiş tarihi</label>
                    <input
                      type="date"
                      className="form-control"
                      value={stockForm.reserved_until}
                      onChange={e => setStockForm({ ...stockForm, reserved_until: e.target.value })}
                    />
                  </div>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                <div>
                  <label className="form-label">Bulunduğu yer</label>
                  <input
                    type="text"
                    className="form-control"
                    value={stockForm.location}
                    onChange={e => setStockForm({ ...stockForm, location: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Model yılı</label>
                  <input
                    type="number"
                    className="form-control"
                    value={stockForm.year}
                    onChange={e => setStockForm({ ...stockForm, year: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Renk</label>
                  <input
                    type="text"
                    className="form-control"
                    value={stockForm.color}
                    onChange={e => setStockForm({ ...stockForm, color: e.target.value })}
                  />
                </div>
                <div>
                  <label className="form-label">Fiyat (TL)</label>
                  <input
                    type="number"
                    className="form-control"
                    placeholder="Liste fiyatı"
                    value={stockForm.list_price}
                    onChange={e => setStockForm({ ...stockForm, list_price: e.target.value, currency: 'TL' })}
                  />
                </div>
              </div>

              {/* ARTES & Uygunluk Belgesi Kutusu */}
              <div style={{
                padding: '10px 12px', borderRadius: 8,
                background: 'rgba(2, 132, 199, 0.1)', border: '1px solid rgba(56, 189, 248, 0.3)',
                display: 'flex', flexDirection: 'column', gap: 8
              }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: '#7dd3fc' }}>
                  🛡️ Uygunluk Belgesi & ARTES Tescil Kontrolü (01.01.2026 / 15.04.2026 Kuralı)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                  <div>
                    <label className="form-label">İmal Tarihi</label>
                    <input
                      type="date"
                      className="form-control"
                      value={stockForm.manufacturing_date}
                      onChange={e => setStockForm({ ...stockForm, manufacturing_date: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label">Araç Sınıfı</label>
                    <select
                      className="form-control"
                      value={stockForm.homologation_category}
                      onChange={e => setStockForm({ ...stockForm, homologation_category: e.target.value })}
                    >
                      <option value="N1">N1 (3.5T Kamyonet)</option>
                      <option value="N2">N2 (Orta Kamyon)</option>
                      <option value="N3">N3 (Ağır Kamyon / Çekici)</option>
                      <option value="M2">M2 (Minibüs)</option>
                      <option value="M3">M3 (Otobüs)</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Uygunluk Belgesi Tipi</label>
                    <select
                      className="form-control"
                      value={stockForm.certificate_type}
                      onChange={e => setStockForm({ ...stockForm, certificate_type: e.target.value })}
                    >
                      <option value="incomplete">Şasi (Tamamlanmamış Araç)</option>
                      <option value="complete">TAM ARAÇ (Panelvan / Fabrika Kasa)</option>
                    </select>
                  </div>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '12.5px', color: '#e2e8f0', cursor: 'pointer', marginTop: 2 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(stockForm.artes_uploaded)}
                    onChange={e => setStockForm({ ...stockForm, artes_uploaded: e.target.checked })}
                  />
                  ARTES Bayi Uygulamasına uygunluk belgesi yüklendi
                </label>
              </div>

              <div>
                <label className="form-label">Notlar (opsiyonel)</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder="Üstyapı, kasko kodu veya özel iskonto notu..."
                  value={stockForm.notes}
                  onChange={e => setStockForm({ ...stockForm, notes: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowAddStockModal(false)}>İptal</button>
                <button type="submit" className="btn btn-success">{editingStock ? 'Güncelle' : 'Stoka ekle'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Akıllı Şasi, Kasa ve Kantar Hesaplayıcı Modalı */}
      <SmartChassisMatcherModal
        isOpen={showChassisMatcher}
        onClose={() => setShowChassisMatcher(false)}
      />
    </div>
  );
}
