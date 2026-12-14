import React, { useState, useMemo } from 'react';
import { 
  BANK_LIST, 
  EUR_LOAN_PRESETS, 
  EUR_PARTNER_BANKS, 
  getCampaignsForVehicleAndBank,
  HEAVY_CAMPAIGNS
} from '../../../data/bankCampaigns';
import KuveytGraceBoard from './KuveytGraceBoard';
import { GRACE_BANKS, graceBankName } from '../../../data/kuveytGraceTable';
import { FiDollarSign, FiCheckCircle, FiShield, FiPercent, FiMessageSquare, FiGlobe } from 'react-icons/fi';

// Not: Kaynaksız "hızlı kredi paketi" örnekleri kaldırıldı; yalnızca resmi banka tablolarındaki kampanyalar gösterilir.

export default function LoanFinanceTab({ onDirectWhatsApp, salesRep, lockedBank = null }) {
  // Para Birimi Modu: 'TRY' veya 'EUR' (?loan=eur veya ihracat_euro linklerinde otomatik EUR açılır)
  const [currencyMode, setCurrencyMode] = useState(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      const loan = (p.get('loan') || p.get('kredi') || p.get('currency') || '').toLowerCase();
      const ref = (p.get('ref') || '').toLowerCase();
      if (loan === 'eur' || loan === 'euro' || ref.includes('ihracat') || ref.includes('euro')) {
        return 'EUR';
      }
    }
    return 'TRY';
  });

  // TL Kredi State'leri
  const [selectedBankId, setSelectedBankId] = useState(lockedBank?.id || 'teb_cetelem');
  const [loanAmount, setLoanAmount] = useState(1000000);
  const [loanTerm, setLoanTerm] = useState(12);

  // Araç Sınıfı & Kampanya Tipi Filtreleri (Excel Entegrasyonu)
  const [selectedVehicleCategory, setSelectedVehicleCategory] = useState('daily35');
  const [campaignTypeFilter, setCampaignTypeFilter] = useState('all'); // 'all', 'zero', 'grace'

  // EUR Kredi State'leri — paketler doğrudan banka Excel tablolarından
  const [selectedEurBankId, setSelectedEurBankId] = useState(
    lockedBank?.hasEurCampaigns ? lockedBank.id : 'kuveyt_turk'
  );
  const [selectedEurPresetId, setSelectedEurPresetId] = useState(null);
  const [eurTypeFilter, setEurTypeFilter] = useState('all'); // 'all' | 'zero' | 'grace' | 'equal'

  React.useEffect(() => {
    if (lockedBank?.id) {
      setSelectedBankId(lockedBank.id);
      const hasLm = ['daily35', 'daily70', 'eurocargo'].some(
        cat => getCampaignsForVehicleAndBank(cat, lockedBank.id).campaigns.length > 0
      );
      if (!hasLm && getCampaignsForVehicleAndBank('heavy', lockedBank.id).campaigns.length > 0) {
        setSelectedVehicleCategory('heavy');
      }
      if (lockedBank.hasEurCampaigns) {
        setSelectedEurBankId(lockedBank.id);
      } else {
        setCurrencyMode('TRY');
      }
    }
  }, [lockedBank?.id, lockedBank?.hasEurCampaigns]);

  const visibleBanks = useMemo(() => {
    if (lockedBank) return BANK_LIST.filter(b => b.id === lockedBank.id);
    return BANK_LIST.filter(b => {
      if (b.id === 'diger_yok') return true;
      return getCampaignsForVehicleAndBank(selectedVehicleCategory, b.id).campaigns.length > 0;
    });
  }, [lockedBank, selectedVehicleCategory]);

  const visibleEurBanks = useMemo(
    () => (lockedBank ? EUR_PARTNER_BANKS.filter(b => b.id === lockedBank.id) : EUR_PARTNER_BANKS),
    [lockedBank]
  );

  const effectiveBankId = lockedBank?.id
    || (visibleBanks.some(b => b.id === selectedBankId) ? selectedBankId : (visibleBanks[0]?.id || 'teb_cetelem'));
  const effectiveEurBankId = lockedBank?.hasEurCampaigns ? lockedBank.id : selectedEurBankId;

  const activeBank = BANK_LIST.find(b => b.id === effectiveBankId) || visibleBanks[0] || BANK_LIST[0];
  const activeEurBank = EUR_PARTNER_BANKS.find(b => b.id === effectiveEurBankId) || visibleEurBanks[0] || EUR_PARTNER_BANKS[0];
  // Katılım bankaları faizsiz çalışır: onların ekranında "faiz" yerine "kâr payı" yazılır.
  const PARTICIPATION_BANK_IDS = ['kuveyt_turk', 'albaraka', 'vakif_katilim'];
  const isParticipationLocked = !!lockedBank && PARTICIPATION_BANK_IDS.includes(lockedBank.id);
  const isParticipationTry = PARTICIPATION_BANK_IDS.includes(activeBank.id);
  const isParticipationEur = PARTICIPATION_BANK_IDS.includes(activeEurBank.id);

  const eurPackages = useMemo(() => {
    let list = EUR_LOAN_PRESETS.filter(p => p.bankId === activeEurBank.id);
    if (eurTypeFilter === 'zero') list = list.filter(p => p.rate === 0);
    else if (eurTypeFilter === 'grace') list = list.filter(p => p.gracePeriodMonths);
    else if (eurTypeFilter === 'equal') list = list.filter(p => !p.gracePeriodMonths && p.rate !== 0);
    return list;
  }, [activeEurBank.id, eurTypeFilter]);

  const activeEurPreset = eurPackages.find(p => p.id === selectedEurPresetId) || eurPackages[0] || null;

  // Seçili banka ve araç grubuna ait resmi Excel kampanyaları
  const realCampaigns = useMemo(() => {
    const res = getCampaignsForVehicleAndBank(selectedVehicleCategory, effectiveBankId);
    let list = res.campaigns || [];
    if (campaignTypeFilter === 'zero') {
      list = list.filter(c => c.rate === 0);
    } else if (campaignTypeFilter === 'grace') {
      list = list.filter(c => c.gracePeriodMonths || c.gracePeriod || (c.title && c.title.toLowerCase().includes('ödemesiz')) || (c.desc && c.desc.toLowerCase().includes('ödemesiz')));
    }
    return list;
  }, [selectedVehicleCategory, effectiveBankId, campaignTypeFilter]);

  const handleApplyPreset = (preset) => {
    setLoanAmount(preset.amount);
    setLoanTerm(preset.term);
  };

  const handleApplyEurPreset = (preset) => {
    setSelectedEurPresetId(preset.id);
  };

  const handleWhatsAppLoan = () => {
    if (onDirectWhatsApp) {
      const msg = `Merhaba Can Murat Bey, IVECO ERC Samsun finansman portalından ${activeBank.name} için ${loanAmount.toLocaleString('tr-TR')} TL tutarında ${loanTerm} Ay Vadeli ticari kredi imkanları ve şirketimize özel ön onay şartları hakkında bilgi almak istiyorum.`;
      onDirectWhatsApp(msg);
    }
  };

  const handleWhatsAppEurLoan = (amount, term, monthly, bankName) => {
    if (onDirectWhatsApp) {
      const msg = `Merhaba Can Murat Bey, şirketimiz ihracat/döviz gelirine sahip olup (32 Sayılı Karar kapsamında), ${bankName || activeEurBank.name} üzerinden €${amount.toLocaleString('tr-TR')} tutarında ${term} Ay Vadeli (Aylık Yaklaşık €${monthly.toLocaleString('tr-TR')}) ihracatçı Euro taşıt kredisi için bilgi ve ön onay rica ediyoruz.`;
      onDirectWhatsApp(msg);
    }
  };

  return (
    <div style={{ color: '#f8fafc' }}>
      {/* Tab Banner */}
      <div style={{
        background: currencyMode === 'EUR' 
          ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(15, 23, 42, 0.85) 100%)'
          : 'linear-gradient(135deg, rgba(245, 158, 11, 0.25) 0%, rgba(15, 23, 42, 0.7) 100%)',
        border: currencyMode === 'EUR' ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid rgba(245, 158, 11, 0.35)',
        borderRadius: '12px',
        padding: '18px 20px',
        marginBottom: '20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div>
          <div style={{ 
            fontSize: '12px', 
            color: currencyMode === 'EUR' ? '#34d399' : '#fbbf24', 
            fontWeight: 800, 
            letterSpacing: '0.8px' 
          }}>
            {lockedBank
              ? `${lockedBank.icon} ${lockedBank.name} ticari portföy & KOBİ özel finansman ekranı`
              : currencyMode === 'EUR' 
                ? 'İhracatçı & uluslararası nakliyeye özel döviz kredisi' 
                : 'Resmi anlaşmalı bankalar & %0 faiz'}
          </div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '4px 0 2px', color: '#fff' }}>
            {lockedBank
              ? `${lockedBank.name} — 2026 IVECO resmi kredi oranları & ödeme tablosu`
              : currencyMode === 'EUR' 
                ? 'S-Way & T-Way ihracatçı Euro (EUR) kredisi' 
                : 'IVECO ticari finansman & kredi çözümleri'}
          </h2>
          <p style={{ fontSize: '13px', color: '#94a3b8', margin: 0 }}>
            {lockedBank
              ? `${lockedBank.bankerName ? `Sayın ${lockedBank.bankerName} portföyüne özel hazırlanan bu ekranda ` : 'Bu özel banka bağlantısında '}yalnızca ${lockedBank.name} resmi ticari taşıt kredisi oranları ve vade seçenekleri listelenmektedir. Seçilen şasi için proforma fatura aynı gün kesilir.`
              : currencyMode === 'EUR'
                ? '32 Sayılı Karar kapsamında döviz geliri olan ihracatçı ve uluslararası lojistik firmalarına Kuveyt Türk, Garanti BBVA, Albaraka Türk ve DenizBank resmi kampanya tablolarından Euro finansman: Kuveyt Türk\'te €50K-€60K\'da 24 aya kadar, €80K-€110K\'da 12 aya kadar %0 kâr payı, 6 ay ödemesiz dönem ve 60 aya kadar eşit taksit seçenekleri.'
                : 'Vergi levhalı işletmelere ve KOBİ\'lere özel 800.000 TL - 2.180.000 TL arası %0 faiz; Daily 35 için 2.000.000 TL (Kuveyt Türk ve Albaraka 6 ay ödemesizde 4.000.000 TL), Daily 70C & Eurocargo için 4.000.000 TL, S-Way & T-Way için 6.000.000 TL\'ye varan ticari krediler.'}
          </p>
        </div>
        <div style={{
          background: currencyMode === 'EUR' ? 'rgba(56, 189, 248, 0.15)' : 'rgba(34, 197, 94, 0.15)',
          border: currencyMode === 'EUR' ? '1px solid rgba(56, 189, 248, 0.4)' : '1px solid rgba(34, 197, 94, 0.4)',
          borderRadius: '12px',
          padding: '8px 14px',
          textAlign: 'right'
        }}>
          <div style={{ fontSize: '11px', color: currencyMode === 'EUR' ? '#38bdf8' : '#4ade80', fontWeight: 700 }}>
            {lockedBank ? `Yalnızca ${lockedBank.shortName}` : (currencyMode === 'EUR' ? '32 sayılı karar' : '1 saatte ön onay')}
          </div>
          <div style={{ fontSize: '14px', color: '#fff', fontWeight: 800 }}>
            {lockedBank ? 'Aynı gün şasi proforma' : (currencyMode === 'EUR' ? 'Döviz gelirine özel düşük faiz / kâr payı' : 'Kefilsiz & hızlı başvuru')}
          </div>
        </div>
      </div>

      {/* Currency Switcher: TL vs EUR Toggle (EUR toggle hidden if lockedBank does not have EUR campaigns) */}
      {(!lockedBank || lockedBank.hasEurCampaigns) && (
        <div style={{
          display: 'flex',
          gap: '8px',
          marginBottom: '20px',
          background: 'rgba(15, 23, 42, 0.8)',
          padding: '6px',
          borderRadius: '12px',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          width: 'fit-content',
          flexWrap: 'wrap'
        }}>
          <button
            type="button"
            onClick={() => setCurrencyMode('TRY')}
            style={{
              minHeight: '44px',
              background: currencyMode === 'TRY' ? '#0284c7' : 'transparent',
              color: currencyMode === 'TRY' ? '#fff' : '#94a3b8',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s'
            }}
          >
            {lockedBank ? `${lockedBank.shortName} TL ticari krediler` : 'TL ticari krediler & %0 faiz'}
          </button>

          <button
            type="button"
            onClick={() => setCurrencyMode('EUR')}
            style={{
              minHeight: '44px',
              background: currencyMode === 'EUR' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'transparent',
              color: currencyMode === 'EUR' ? '#fff' : '#94a3b8',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s'
            }}
          >
            {lockedBank ? `${lockedBank.shortName} Euro (EUR) kredisi` : 'İhracatçıya özel Euro (EUR) kredisi'}
            <span style={{ fontSize: '11px', background: '#f59e0b', color: '#000', padding: '1px 6px', borderRadius: '4px', fontWeight: 900 }}>
              {isParticipationLocked ? 'Düşük kâr payı' : 'Düşük faiz'}
            </span>
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* 1. SEÇENEK: İHRACATÇI EURO KREDİLERİ (EUR MODE)          */}
      {/* ======================================================== */}
      {currencyMode === 'EUR' ? (
        <div>
          {/* Legislative Warning & Benefit Box */}
          <div style={{
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: '12px',
            padding: '12px 16px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px'
          }}>
            <span style={{ fontSize: '24px' }}></span>
            <div style={{ fontSize: '12px', color: '#cbd5e1', lineHeight: 1.5 }}>
              <strong style={{ color: '#4ade80' }}>İhracatçı firmalar için Euro kredisi neden çok büyük avantajdır?</strong><br />
              {lockedBank ? (
                <>
                  Uluslararası taşımacılık (TIR/Lojistik), ihracat taahhüdü veya döviz geliri olan şirketler, Türk Parasını Koruma Kanunu (32 Sayılı Karar) uyarınca <strong>{lockedBank.name} üzerinden dövizle (Euro) borçlanma hakkına</strong> sahiptir. Aşağıda yalnızca <strong>{lockedBank.name}</strong> resmi Euro finansman paketleri yer almaktadır.
                </>
              ) : (
                <>
                  Uluslararası taşımacılık (TIR/Lojistik), ihracat taahhüdü veya döviz geliri olan şirketler, Türk Parasını Koruma Kanunu (32 Sayılı Karar) uyarınca <strong>dövizle (Euro) borçlanma hakkına</strong> sahiptir. Örneğin Kuveyt Türk'te <strong>€50.000 - €60.000 için 24 aya kadar, €80.000 - €110.000 için 12 aya kadar %0 kâr payı</strong> ve 6 ay ödemesiz dönem; Albaraka Türk'te <strong>düşük kâr paylı</strong>, Garanti BBVA ve DenizBank'ta ise <strong>60 aya kadar çok düşük faizli sabit Euro taksit</strong> imkanı vardır.
                </>
              )}
            </div>
          </div>

          {/* Euro Partner Financial Institutions */}
          <div style={{ marginBottom: '22px' }}>
            <div style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 800, marginBottom: '8px' }}>
              {lockedBank ? `${lockedBank.name} Euro finansman programı` : 'Anlaşmalı Euro finansman kurumları'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))', gap: '10px' }}>
              {visibleEurBanks.map(bank => {
                const isSelected = effectiveEurBankId === bank.id;
                return (
                  <button
                    key={bank.id}
                    type="button"
                    onClick={() => setSelectedEurBankId(bank.id)}
                    style={{
                      background: isSelected ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.35) 0%, rgba(15, 23, 42, 0.9) 100%)' : 'rgba(15, 23, 42, 0.65)',
                      border: isSelected ? '2px solid #10b981' : '1px solid rgba(255, 255, 255, 0.1)',
                      borderRadius: '12px',
                      padding: '12px 14px',
                      textAlign: 'left',
                      cursor: 'pointer',
                      color: '#fff',
                      boxShadow: isSelected ? '0 4px 16px rgba(16, 185, 129, 0.35)' : 'none',
                      transition: 'all 0.2s'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <span style={{ fontSize: '20px' }}>{bank.icon}</span>
                      <span style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        background: 'rgba(16, 185, 129, 0.2)',
                        color: '#4ade80',
                        padding: '2px 6px',
                        borderRadius: '6px'
                      }}>
                        {bank.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: '14px', fontWeight: 800, color: '#f8fafc' }}>
                      {bank.name}
                    </div>
                    <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '4px', lineHeight: 1.3 }}>
                      {bank.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Euro Loan Presets Grid */}
          <div style={{
            background: 'rgba(15, 23, 42, 0.9)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            borderRadius: '12px',
            padding: '20px',
            marginBottom: '22px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', borderBottom: '1px solid rgba(255, 255, 255, 0.08)', paddingBottom: '12px' }}>
              <div>
                <span style={{ fontSize: '24px', marginRight: '6px' }}>{activeEurBank.icon}</span>
                <span style={{ fontSize: '18px', fontWeight: 800, color: '#f8fafc' }}>{activeEurBank.name} — İhracatçı Euro Paketleri</span>
                <div style={{ fontSize: '12px', color: '#4ade80', marginTop: '2px' }}>{activeEurBank.desc}</div>
              </div>

              <button
                type="button"
                onClick={() => activeEurPreset && handleWhatsAppEurLoan(activeEurPreset.principal, activeEurPreset.term, activeEurPreset.monthly, activeEurBank.name)}
                style={{
                  background: '#22c55e',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '9px 18px',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <FiMessageSquare size={14} /> Bu Euro paketi için ön başvuru yap
              </button>
            </div>

            {/* Bank Euro Packages (resmi banka tablosu) */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
              <div style={{ fontSize: '12px', color: '#94a3b8', fontWeight: 700 }}>
                {activeEurBank.shortName} Euro paketleri ({eurPackages.length} seçenek) – S-Way ve T-Way
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[['all', 'Tümü'], ['zero', isParticipationEur ? '%0 kâr payı' : '%0 faiz / kâr payı'], ['grace', '6 ay ödemesiz'], ['equal', 'Eşit taksit']].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => { setEurTypeFilter(key); setSelectedEurPresetId(null); }}
                    style={{
                      background: eurTypeFilter === key ? '#10b981' : 'rgba(255,255,255,0.05)',
                      color: eurTypeFilter === key ? '#fff' : '#cbd5e1',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '8px',
                      padding: '4px 10px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {eurPackages.length === 0 && (
              <div style={{ fontSize: '13px', color: '#94a3b8', padding: '12px', border: '1px dashed rgba(255,255,255,0.15)', borderRadius: '8px', marginBottom: '10px' }}>
                Bu bankada seçili tipte Euro paketi yok. Diğer filtreleri deneyin veya satış temsilcimize danışın.
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '12px' }}>
              {eurPackages.map((preset) => {
                const isSelected = activeEurPreset?.id === preset.id;
                return (
                  <div
                    key={preset.id}
                    onClick={() => handleApplyEurPreset(preset)}
                    style={{
                      background: isSelected ? 'rgba(16, 185, 129, 0.22)' : 'rgba(255, 255, 255, 0.04)',
                      border: isSelected ? '1.5px solid #10b981' : '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '12px',
                      padding: '14px',
                      cursor: 'pointer',
                      transition: 'all 0.15s'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '16px', fontWeight: 900, color: '#fff' }}>€{preset.principal.toLocaleString('tr-TR')}</span>
                      <span style={{ fontSize: '11px', fontWeight: 800, background: '#10b981', color: '#fff', padding: '2px 8px', borderRadius: '4px' }}>
                        {preset.rateLabel}
                      </span>
                    </div>
                    {preset.tag && (
                      <div style={{ fontSize: '12px', color: '#fbbf24', margin: '4px 0', fontWeight: 700 }}>
                        {preset.tag}
                      </div>
                    )}
                    <div style={{ fontSize: '12px', color: '#e2e8f0', margin: '4px 0', fontWeight: 600 }}>
                      {preset.title}
                    </div>
                    {preset.desc && (
                      <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '8px' }}>
                        {preset.desc}
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', borderTop: '1px dashed rgba(255, 255, 255, 0.1)', paddingTop: '8px' }}>
                      <span style={{ color: '#cbd5e1' }}>Aylık taksit: <strong style={{ color: '#4ade80', fontSize: '16px' }}>€{preset.monthly.toLocaleString('tr-TR')}</strong></span>
                      <span style={{ color: '#94a3b8' }}>Vade: <strong>{preset.term} Ay</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Seçili paket özeti — tüm rakamlar banka tablosundan, formülle hesaplanmaz */}
            {activeEurPreset && (
              <div style={{
                marginTop: '18px',
                padding: '14px',
                background: 'rgba(18, 34, 60, 0.85)',
                borderRadius: '8px',
                border: '1px solid rgba(16, 185, 129, 0.42)',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: '12px',
                fontSize: '12px'
              }}>
                <div><div style={{ color: '#cbd5e1', fontWeight: 600 }}>Seçili paket</div><strong style={{ color: '#fff' }}>{activeEurPreset.title}</strong></div>
                <div><div style={{ color: '#cbd5e1', fontWeight: 600 }}>Aylık taksit</div><strong style={{ color: '#10b981', fontSize: '18px' }}>€{activeEurPreset.monthly.toLocaleString('tr-TR')}</strong></div>
                <div><div style={{ color: '#cbd5e1', fontWeight: 600 }}>Toplam geri ödeme</div><strong style={{ color: '#f1f5f9' }}>€{activeEurPreset.total.toLocaleString('tr-TR')}</strong></div>
                <div><div style={{ color: '#cbd5e1', fontWeight: 600 }}>Oran</div><strong style={{ color: '#38bdf8' }}>{activeEurPreset.rateLabel}</strong></div>
                <div style={{ gridColumn: '1 / -1', fontSize: '11px', color: '#94a3b8' }}>
                  Rakamlar {activeEurBank.name} resmi kampanya tablosundan alınmıştır. Kesin ödeme planı banka onayıyla netleşir.
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ======================================================== */
        /* 2. SEÇENEK: TL TİCARİ KREDİLER (TRY MODE)                */
        /* ======================================================== */
        <div>
          {graceBankName(lockedBank, effectiveBankId) && (
            <KuveytGraceBoard
              bankName={graceBankName(lockedBank, effectiveBankId)}
              category={selectedVehicleCategory}
              onCategoryChange={setSelectedVehicleCategory}
              onDirectWhatsApp={onDirectWhatsApp}
            />
          )}

          {/* Partner Banks Grid (Hidden when lockedBank is active since the header already highlights activeBank) */}
          {!lockedBank && (
            <div style={{ marginBottom: '22px' }}>
              <div style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 800, marginBottom: '8px' }}>
                Anlaşmalı resmi finansman kurumları
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))', gap: '10px' }}>
                {visibleBanks.map(bank => {
                  const isSelected = effectiveBankId === bank.id;
                  return (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => setSelectedBankId(bank.id)}
                      style={{
                        background: isSelected ? 'linear-gradient(135deg, rgba(2, 132, 199, 0.45) 0%, rgba(28, 48, 80, 0.92) 100%)' : 'rgba(30, 52, 86, 0.82)',
                        border: isSelected ? '2px solid #38bdf8' : '1px solid rgba(148, 163, 184, 0.25)',
                        borderRadius: '12px',
                        padding: '12px 14px',
                        textAlign: 'left',
                        cursor: 'pointer',
                        color: '#fff',
                        boxShadow: isSelected ? '0 4px 16px rgba(2, 132, 199, 0.35)' : 'none',
                        transition: 'all 0.2s'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <span style={{ fontSize: '20px' }}>{bank.icon}</span>
                        <span style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          background: bank.bg || 'rgba(56, 189, 248, 0.15)',
                          color: bank.color || '#38bdf8',
                          padding: '2px 6px',
                          borderRadius: '6px'
                        }}>
                          {bank.badge}
                        </span>
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 800, color: '#ffffff' }}>
                        {bank.name}
                      </div>
                      <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '4px', lineHeight: 1.3 }}>
                        {bank.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Selected Bank Highlight & Presets */}
          <div style={{
            background: 'rgba(26, 44, 74, 0.92)',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            borderRadius: '12px',
            padding: '20px',
            marginBottom: '22px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', borderBottom: '1px solid rgba(255, 255, 255, 0.12)', paddingBottom: '12px' }}>
              <div>
                <span style={{ fontSize: '24px', marginRight: '6px' }}>{activeBank.icon}</span>
                <span style={{ fontSize: '18px', fontWeight: 800, color: '#ffffff' }}>{activeBank.name} kampanyaları</span>
                <div style={{ fontSize: '12px', color: '#7dd3fc', marginTop: '2px' }}>{activeBank.description}</div>
              </div>

              <button
                type="button"
                onClick={() => handleWhatsAppLoan()}
                style={{
                  minHeight: '44px',
                  background: '#22c55e',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <FiMessageSquare size={14} /> Bu banka için kredi başvurusu yap
              </button>
            </div>

            {/* Vehicle Segment & Campaign Type Filters */}
            <div style={{ marginBottom: '18px' }}>
              <div style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>Araç segmenti seçin:</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                {[
                  { id: 'daily35', label: GRACE_BANKS[activeBank.id] ? 'Daily 35' : 'Daily 35 (maks 2M TL)' },
                  { id: 'daily70', label: '72C / Daily 70 (maks 4M TL)' },
                  { id: 'eurocargo', label: 'Eurocargo (maks 4M TL)' },
                  { id: 'heavy', label: 'S-Way & T-Way (6M TL Filo)' }
                ].map(cat => {
                  const isSel = selectedVehicleCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedVehicleCategory(cat.id)}
                      style={{
                        minHeight: '44px',
                        background: isSel ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' : 'rgba(35, 58, 94, 0.85)',
                        border: isSel ? '1px solid #38bdf8' : '1px solid rgba(148, 163, 184, 0.25)',
                        color: isSel ? '#fff' : '#e2e8f0',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {/* Campaign Type Pills */}
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                {[
                  { id: 'all', label: 'Tüm kampanyalar' },
                  { id: 'zero', label: isParticipationTry ? 'Sadece %0 kâr paylı paketler' : 'Sadece %0 faizli paketler' },
                  { id: 'grace', label: 'Şimdi al, 6 ay sonra öde (ödemesiz dönem)' }
                ].map(f => {
                  const isSel = campaignTypeFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setCampaignTypeFilter(f.id)}
                      style={{
                        minHeight: '44px',
                        background: isSel ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)' : 'rgba(35, 58, 94, 0.85)',
                        border: isSel ? '1.5px solid #4ade80' : '1px solid rgba(148, 163, 184, 0.28)',
                        color: '#ffffff',
                        padding: '7px 12px',
                        borderRadius: '8px',
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        cursor: 'pointer'
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              {/* Takas Peşinat Destek Kutusu */}
              <div style={{
                background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.14) 0%, rgba(15, 28, 50, 0.85) 100%)',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                borderRadius: '8px',
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px'
              }}>
                <div style={{ fontSize: '12px', color: '#fde68a', fontWeight: 700 }}>
                  <strong>Nakit peşinatınız yok mu?</strong> Mevcut aracınızın <strong>4 resmini (1 dışarıdan, 1 içeriden, KM ve ruhsat)</strong> göndererek takas peşinatına saydırıp kalan tutara kredi kullanabilirsiniz.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onDirectWhatsApp) {
                      const msg =
                        `Merhaba Can Murat Bey, mevcut ticari aracımı takasa vererek peşinat saydırmak ve kalan tutar için ${activeBank.name} üzerinden ticari kredi kullanmak istiyorum.\n\n` +
                        `Takas için göndereceğim 4 fotoğraf:\n` +
                        `1. Dış görünüm\n` +
                        `2. Kabin içi\n` +
                        `3. KM göstergesi\n` +
                        `4. Ruhsat\n\n` +
                        `Takas değerleme ve kredi ödeme planı hakkında bilgi alabilir miyim?`;
                      onDirectWhatsApp(msg);
                    }
                  }}
                  style={{
                    minHeight: '44px',
                    background: '#f59e0b',
                    color: '#0f172a',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '6px 12px',
                    fontSize: '12px',
                    fontWeight: 900,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  4 resimle takas + kredi iste
                </button>
              </div>
            </div>

            {/* Real Bank Campaigns List from Excel */}
            {realCampaigns && realCampaigns.length > 0 && (
              <div style={{ marginBottom: '22px' }}>
                <div style={{ fontSize: '12px', color: '#fbbf24', fontWeight: 800, marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                  <span>{activeBank.name} kampanya paketleri ({realCampaigns.length} seçenek)</span>
                  <span style={{ fontSize: '11px', color: '#cbd5e1', fontWeight: 600 }}>Tüm rakamlar resmi banka tablolarından alınmıştır</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 270px), 1fr))', gap: '10px' }}>
                  {realCampaigns.map((camp, idx) => {
                    const isZero = camp.rate === 0;
                    const isGrace = camp.gracePeriodMonths || camp.gracePeriod || (camp.title && camp.title.includes('Ödemesiz'));
                    return (
                      <div
                        key={camp.id || idx}
                        style={{
                          background: 'linear-gradient(135deg, rgba(35, 58, 94, 0.9) 0%, rgba(25, 43, 72, 0.92) 100%)',
                          border: isZero ? '1px solid rgba(16, 185, 129, 0.45)' : (isGrace ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid rgba(148, 163, 184, 0.24)'),
                          borderRadius: '12px',
                          padding: '12px 14px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '8px'
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', marginBottom: '6px' }}>
                            <span style={{ fontSize: '13px', fontWeight: 800, color: '#ffffff' }}>
                              {camp.title || `${(camp.principal || 0).toLocaleString('tr-TR')} TL — ${camp.term} Ay`}
                            </span>
                            {camp.tag && (
                              <span style={{
                                fontSize: '11px',
                                fontWeight: 800,
                                background: isZero ? '#10b981' : (isGrace ? '#f59e0b' : '#0284c7'),
                                color: isZero || !isGrace ? '#fff' : '#000',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                whiteSpace: 'nowrap'
                              }}>
                                {camp.tag}
                              </span>
                            )}
                          </div>
                          {camp.desc && (
                            <div style={{ fontSize: '11px', color: '#cbd5e1', marginBottom: '6px' }}>{camp.desc}</div>
                          )}
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', background: 'rgba(15, 28, 50, 0.6)', border: '1px solid rgba(148, 163, 184, 0.16)', padding: '8px', borderRadius: '8px', fontSize: '12px' }}>
                            <div>
                              <div style={{ color: '#cbd5e1', fontWeight: 600 }}>Kredi tutarı:</div>
                              <strong style={{ color: '#fff' }}>{(camp.principal || 0).toLocaleString('tr-TR')} TL</strong>
                            </div>
                            <div>
                              <div style={{ color: '#cbd5e1', fontWeight: 600 }}>{isParticipationTry ? 'Kâr payı:' : 'Faiz / kâr payı:'}</div>
                              <strong style={{ color: isZero ? '#4ade80' : '#38bdf8' }}>{camp.rateLabel || `%${camp.rate}`}</strong>
                            </div>
                            <div>
                              <div style={{ color: '#cbd5e1', fontWeight: 600 }}>Aylık taksit:</div>
                              <strong style={{ color: '#4ade80', fontSize: '13px' }}>{(camp.monthly || 0).toLocaleString('tr-TR')} TL</strong>
                            </div>
                            <div>
                              <div style={{ color: '#cbd5e1', fontWeight: 600 }}>Toplam ödeme:</div>
                              <strong style={{ color: '#f1f5f9' }}>{(camp.total || (camp.monthly * camp.term) || 0).toLocaleString('tr-TR')} TL</strong>
                            </div>
                          </div>
                          <div style={{ fontSize: '11px', color: '#7dd3fc', fontWeight: 700, marginTop: '6px' }}>
                            Not: Satış sorumlusu Can Murat • 0544 622 59 31
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (onDirectWhatsApp) {
                              const msg = `Merhaba Can Murat Bey, IVECO portalından ${activeBank.name} bünyesindeki ${camp.title || (camp.principal + ' TL')} kampanyası (Aylık ${(camp.monthly || 0).toLocaleString('tr-TR')} TL) için ön onay ve başvuru şartlarını öğrenmek istiyorum.`;
                              onDirectWhatsApp(msg);
                            }
                          }}
                          style={{
                            minHeight: '44px',
                            background: 'rgba(34, 197, 94, 0.15)',
                            border: '1px solid rgba(34, 197, 94, 0.35)',
                            color: '#4ade80',
                            borderRadius: '8px',
                            padding: '6px 10px',
                            fontSize: '12px',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px',
                            width: '100%',
                            transition: 'all 0.15s'
                          }}
                        >
                          <FiMessageSquare size={13} /> Bu paketle WhatsApp'tan başvur
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {realCampaigns.length === 0 && (
              <div style={{ fontSize: '13px', color: '#94a3b8', padding: '14px', border: '1px dashed rgba(255,255,255,0.15)', borderRadius: '8px' }}>
                Bu banka için seçili araç grubunda resmi kampanya tablosu bulunmuyor. Size özel teklif için Satış Sorumlusu Can Murat (0544 622 59 31) ile iletişime geçin.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tax & Business Advantages Guide */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.9) 0%, rgba(2, 6, 23, 0.95) 100%)',
        border: '1px solid rgba(255, 255, 255, 0.12)',
        borderRadius: '12px',
        padding: '20px'
      }}>
        <div style={{ fontSize: '12px', color: '#fbbf24', fontWeight: 800, marginBottom: '4px' }}>
          Şirketler & KOBİ'ler için vergi ve amortisman rehberi
        </div>
        <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#f8fafc', margin: '0 0 14px' }}>
          Ticari araç alımında şirketinizin elde ettiği nakit & vergi avantajları
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '14px' }}>
          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '14px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#38bdf8', marginBottom: '4px' }}>
              1. %20 KDV'nin tamamını indirim konusu yapma
            </div>
            <p style={{ fontSize: '12px', color: '#94a3b8', margin: 0, lineHeight: 1.45 }}>
              Binek araçların aksine, IVECO ticari araç (kamyonet, kamyon, çekici) faturasında yer alan KDV'nin tamamı, şirketinizin o ayki KDV beyannamesinde ödenecek KDV'den doğrudan mahsup edilir. Şirketinize anında net nakit avantajı sağlar.
            </p>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '14px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#4ade80', marginBottom: '4px' }}>
              2. 5 yıl boyunca %20 yıllık amortisman (gider yazma)
            </div>
            <p style={{ fontSize: '12px', color: '#94a3b8', margin: 0, lineHeight: 1.45 }}>
              Aracın KDV hariç bedelinin tamamı 5 yıl boyunca amortismana tabi tutularak şirket bilançonuzda gider gösterilir. Böylece kurumlar vergisi (veya gelir vergisi) matrahınız ciddi oranda düşer.
            </p>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '14px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#fbbf24', marginBottom: '4px' }}>
              {isParticipationLocked ? '3. Kâr payı ve masrafların gider gösterilmesi' : '3. Kredi faizleri ve masrafların gider gösterilmesi'}
            </div>
            <p style={{ fontSize: '12px', color: '#94a3b8', margin: 0, lineHeight: 1.45 }}>
              {isParticipationLocked
                ? 'Ticari taşıt finansmanında ödenen kâr payı tutarları ve masraflar şirketin finansman gideri olarak kaydedilir ve vergi matrahından düşülür.'
                : 'Ticari taşıt kredisinde ödenen faiz tutarları ve finansman giderleri şirketin finansman gideri olarak kaydedilir ve vergi matrahından düşülür.'}
            </p>
          </div>

          <div style={{ background: 'rgba(255, 255, 255, 0.03)', padding: '14px', borderRadius: '8px', border: '1px solid rgba(255, 255, 255, 0.08)' }}>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#a78bfa', marginBottom: '4px' }}>
              4. 6 aya varan ödemesiz dönem (katılım finansmanı)
            </div>
            <p style={{ fontSize: '12px', color: '#94a3b8', margin: 0, lineHeight: 1.45 }}>
              Kuveyt Türk ve Vakıf Katılım anlaşmalarımızla aracınızı hemen teslim alıp işe başlatabilir, ilk 6 ay taksit ödemeden aracın kendi gelirini üretmesini sağlayabilirsiniz.
            </p>
          </div>

          <div style={{ background: 'rgba(16, 185, 129, 0.06)', padding: '14px', borderRadius: '8px', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
            <div style={{ fontSize: '14px', fontWeight: 800, color: '#34d399', marginBottom: '4px' }}>
              {isParticipationLocked ? '5. İhracatçılar için düşük kâr paylı Euro finansmanı & kur koruması' : '5. İhracatçılar için düşük faizli Euro kredisi & kur koruması'}
            </div>
            <p style={{ fontSize: '12px', color: '#cbd5e1', margin: 0, lineHeight: 1.45 }}>
              {isParticipationLocked
                ? 'Döviz kazandırıcı faaliyeti olan lojistik ve ihracat şirketleri, 32 Sayılı Karar kapsamında çok düşük kâr paylı Euro finansmanı kullanarak navlun gelirleriyle taksitlerini döviz olarak kur riski olmadan doğrudan ödeyebilir.'
                : 'Döviz kazandırıcı faaliyeti olan lojistik ve ihracat şirketleri, 32 Sayılı Karar kapsamında yıllık %4.50 - %6.00 arası çok düşük Euro faiziyle kredi kullanarak navlun gelirleriyle taksitlerini döviz olarak kur riski olmadan doğrudan ödeyebilir.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
