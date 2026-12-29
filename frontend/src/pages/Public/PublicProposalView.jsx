import { useState, useEffect, useLayoutEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { startLightTheme, stopLightTheme } from '../../theme/lightTheme';
import { crmApi } from '../../api/client';
import { openWhatsAppChat } from '../../utils/openExternal';
import BodyworkExamplesGallery from '../../components/Portal/BodyworkExamplesGallery';
import { 
  FiTruck, FiFileText, FiMapPin, FiPhoneCall, FiMessageSquare, 
  FiCheckCircle, FiShield, FiCalendar, FiUser, FiAlertCircle
} from 'react-icons/fi';

export default function PublicProposalView() {
  const { token } = useParams();
  // Teklif sayfası da varsayılan açık tema; ?tema=koyu eski görünüm
  const [searchParams] = useSearchParams();
  const proposalLight = searchParams.get('tema') !== 'koyu';
  useLayoutEffect(() => {
    if (!proposalLight) return undefined;
    startLightTheme();
    return () => stopLightTheme();
  }, [proposalLight]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [proposal, setProposal] = useState(null);
  const [consentDone, setConsentDone] = useState(false);
  const [iysChecked, setIysChecked] = useState(true);
  const [consentSubmitting, setConsentSubmitting] = useState(false);

  useEffect(() => {
    if (!token) return;
    const fetchProposal = async () => {
      try {
        setLoading(true);
        const res = await crmApi.getPublicProformaView(token);
        setProposal(res.data);
        if (res.data?.kvkk_consent === 'approved') {
          setConsentDone(true);
        }
      } catch (err) {
        console.error(err);
        setError('Bu teklif bağlantısı bulunamadı ya da süresi dolmuş.');
      } finally {
        setLoading(false);
      }
    };
    fetchProposal();
  }, [token]);

  const handleApproveConsent = async () => {
    try {
      setConsentSubmitting(true);
      await crmApi.submitPublicConsent({
        token,
        cid: proposal?.customer_id || undefined,
        kvkk_approved: true,
        iys_approved: iysChecked,
        source: 'public_proforma',
      });
      setConsentDone(true);
    } catch (_) {} finally {
      setConsentSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#142238', color: '#e2e8f0' }}>
        <div style={{ textAlign: 'center' }}>
          <div className="loading-pulse" style={{ margin: '0 auto 16px auto', width: 36, height: 36 }}></div>
          <div style={{ color: '#38bdf8', fontWeight: '700', fontSize: '16px', letterSpacing: '0.02em' }}>
            Teklif yükleniyor...
          </div>
          <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: 4 }}>
            IVECO ERC Samsun Otomotiv
          </div>
        </div>
      </div>
    );
  }

  if (error || !proposal) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#142238', padding: '20px' }}>
        <div style={{ maxWidth: '480px', width: '100%', background: '#1c2f4f', border: '1px solid rgba(148, 163, 184, 0.3)', padding: '32px', borderRadius: '12px', textAlign: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.4)' }}>
          <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px auto', color: '#f87171' }}>
            <FiAlertCircle size={28} />
          </div>
          <h2 style={{ fontSize: '20px', color: '#ffffff', marginBottom: '8px', fontWeight: 800 }}>Teklif açılamadı</h2>
          <p style={{ color: '#e2e8f0', fontSize: '14px', lineHeight: 1.6 }}>{error || 'Teklif detaylarına ulaşılamadı.'} Güncel teklif için 0544 622 59 31'den ulaşabilirsiniz.</p>
          <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid rgba(148, 163, 184, 0.25)', fontSize: '12px', color: '#cbd5e1' }}>
            IVECO ERC Samsun Otomotiv • 0544 622 59 31
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: '#142238', padding: 'clamp(14px, 3vw, 28px) clamp(10px, 2vw, 18px)', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <div style={{ maxWidth: '820px', margin: '0 auto', background: '#1c2f4f', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)', border: '1px solid rgba(125, 211, 252, 0.25)' }}>
        
        {/* Kurumsal Başlık Şeridi */}
        <div style={{ background: 'linear-gradient(135deg, #002c6c 0%, #004b93 100%)', color: '#ffffff', padding: 'clamp(20px, 4vw, 30px) clamp(16px, 4vw, 26px)', position: 'relative', borderBottom: '2px solid rgba(56, 189, 248, 0.3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', marginBottom: '16px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <img src="/logo-iveco-white.png" alt="IVECO" style={{ height: '24px', objectFit: 'contain' }} />
              <div style={{ height: '20px', width: '1px', background: 'rgba(255, 255, 255, 0.3)' }} />
              <img src="/logo-erc-samsun-white.png" alt="ERC Samsun Otomotiv" style={{ height: '28px', objectFit: 'contain' }} />
            </div>

            <div style={{
              fontSize: '11px',
              fontWeight: 800,
              color: '#38bdf8',
              background: 'rgba(15, 23, 42, 0.6)',
              padding: '4px 12px',
              borderRadius: '6px',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              letterSpacing: '0.04em',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}>
              <FiShield size={12} /> Yetkili satıcı ve servis
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.12)', padding: '3px 10px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', marginBottom: '8px' }}>
                <FiFileText size={12} /> Fiyat teklifi
              </div>
              <h1 style={{ margin: 0, fontSize: 'clamp(19px, 4.5vw, 24px)', fontWeight: '800', letterSpacing: '-0.02em' }}>{proposal.dealer_title}</h1>
              <p style={{ margin: '4px 0 0 0', opacity: 0.9, fontSize: '13px', color: '#f1f5f9' }}>{proposal.dealer_address}</p>
            </div>
            <div style={{ textAlign: 'right', background: 'rgba(15, 23, 42, 0.5)', padding: '10px 16px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.18)' }}>
              <div style={{ fontSize: '11px', color: '#e2e8f0', fontWeight: 700 }}>Teklif no</div>
              <div style={{ fontSize: '16px', fontWeight: '800', letterSpacing: '0.5px', color: '#ffffff' }}>{proposal.invoice_number}</div>
              <div style={{ fontSize: '11px', color: '#e2e8f0', marginTop: '3px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4 }}>
                <FiCalendar size={11} /> {proposal.date}
              </div>
            </div>
          </div>
        </div>

        {/* Gövde ve Teklif İçeriği */}
        <div style={{ padding: 'clamp(16px, 4vw, 26px)' }}>
          
          {/* Müşteri Ünvan Kutusu */}
          <div style={{ background: '#243b61', border: '1px solid rgba(148, 163, 184, 0.3)', borderRadius: '8px', padding: '16px', marginBottom: '20px' }}>
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#7dd3fc', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '4px' }}>
              Teklif verilen firma
            </div>
            <div style={{ fontSize: '18px', fontWeight: '800', color: '#ffffff' }}>
              {proposal.company_name}
            </div>
            {proposal.city && (
              <div style={{ fontSize: '13px', color: '#e2e8f0', marginTop: '4px', display: 'flex', alignItems: 'center', gap: 4 }}>
                <FiMapPin size={12} style={{ color: '#38bdf8' }} /> {proposal.city}
              </div>
            )}
          </div>

          {/* Araç ve Teknik Veriler */}
          <div style={{ marginBottom: '22px' }}>
            <div style={{ fontSize: '13px', fontWeight: '800', color: '#e2e8f0', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              <FiTruck size={14} style={{ color: '#38bdf8' }} /> Araç bilgileri
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '10px' }}>
              <div style={{ background: '#243b61', border: '1px solid rgba(148, 163, 184, 0.28)', padding: '12px 14px', borderRadius: '8px' }}>
                <span style={{ display: 'block', fontSize: '11px', color: '#cbd5e1', fontWeight: 700 }}>Model</span>
                <strong style={{ fontSize: '14px', color: '#ffffff' }}>{proposal.vehicle_model}</strong>
              </div>
              <div style={{ background: '#243b61', border: '1px solid rgba(148, 163, 184, 0.28)', padding: '12px 14px', borderRadius: '8px' }}>
                <span style={{ display: 'block', fontSize: '11px', color: '#cbd5e1', fontWeight: 700 }}>Model yılı / motor</span>
                <strong style={{ fontSize: '14px', color: '#ffffff' }}>{proposal.model_year || '2026'} • {proposal.motor_power || 'Standard'}</strong>
              </div>
              <div style={{ background: '#243b61', border: '1px solid rgba(148, 163, 184, 0.28)', padding: '12px 14px', borderRadius: '8px' }}>
                <span style={{ display: 'block', fontSize: '11px', color: '#cbd5e1', fontWeight: 700 }}>Renk / teslim yeri</span>
                <strong style={{ fontSize: '14px', color: '#ffffff' }}>{proposal.color || 'Beyaz'} • {proposal.delivery_place || 'ERC Samsun'}</strong>
              </div>
            </div>
          </div>

          {/* Fiyat ve Anahtar Teslim Bedeli */}
          <div style={{
            background: 'linear-gradient(135deg, rgba(5, 150, 105, 0.2) 0%, rgba(28, 47, 79, 0.9) 100%)',
            border: '1px solid rgba(16, 185, 129, 0.45)', 
            borderRadius: '12px', 
            padding: 'clamp(16px, 4vw, 22px)', 
            marginBottom: '22px',
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center', 
            flexWrap: 'wrap', 
            gap: '16px'
          }}>
            <div>
              <span style={{ fontSize: '12px', fontWeight: '800', color: '#34d399', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Anahtar teslim fiyat (KDV dahil)
              </span>
              <div style={{ fontSize: 'clamp(24px, 5.5vw, 32px)', fontWeight: '900', color: '#ffffff', marginTop: '3px' }}>
                {Number(proposal.grand_total).toLocaleString('tr-TR')} TL
              </div>
              {proposal.notes && proposal.notes.toLowerCase().includes('peşin alım indirimi') && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: 'rgba(16, 185, 129, 0.22)', color: '#6ee7b7', fontSize: '12px', fontWeight: 700, padding: '3px 9px', borderRadius: '6px', border: '1px solid rgba(16, 185, 129, 0.45)', marginTop: '8px' }}>
                  <FiCheckCircle size={12} /> Peşin alım indirimi uygulandı
                </div>
              )}
            </div>
            {proposal.payment_terms && (
              <div style={{ background: '#172844', padding: '10px 14px', borderRadius: '8px', border: '1px solid rgba(148, 163, 184, 0.3)', maxWidth: '340px' }}>
                <span style={{ fontSize: '11px', fontWeight: '800', color: '#7dd3fc', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Ödeme / finansman</span>
                <div style={{ fontSize: '13px', color: '#ffffff', fontWeight: '600', marginTop: '3px', lineHeight: 1.4 }}>{proposal.payment_terms}</div>
              </div>
            )}
          </div>

          {/* Notlar & Satış Koşulları */}
          {proposal.notes && (
            <div style={{ background: '#172844', border: '1px solid rgba(148, 163, 184, 0.28)', borderRadius: '8px', padding: '14px', marginBottom: '24px' }}>
              <span style={{ fontSize: '12px', fontWeight: '800', color: '#7dd3fc', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Notlar ve satış koşulları</span>
              <p style={{ margin: '5px 0 0 0', fontSize: '13px', color: '#f1f5f9', lineHeight: 1.6 }}>{proposal.notes}</p>
            </div>
          )}

          {/* Satış Danışmanı Kartı & WhatsApp Aksiyonu */}
          <div style={{
            background: '#243b61', 
            border: '1px solid rgba(56, 189, 248, 0.4)', 
            borderRadius: '12px', 
            padding: '16px 20px',
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center', 
            flexWrap: 'wrap', 
            gap: '16px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{ width: '42px', height: '42px', borderRadius: '8px', background: 'rgba(2, 132, 199, 0.3)', border: '1px solid #38bdf8', color: '#7dd3fc', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FiUser size={20} />
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#cbd5e1', fontWeight: 700 }}>Satış sorumlunuz</div>
                <div style={{ fontSize: '16px', fontWeight: '800', color: '#ffffff' }}>{proposal.sales_rep_name ? proposal.sales_rep_name.replace(/Can Murat\s*ONAY/i, 'Can Murat') : 'Can Murat'}</div>
                <div style={{ fontSize: '12px', color: '#7dd3fc', fontWeight: 600, marginTop: 1 }}>IVECO ERC Samsun Otomotiv • 0544 622 59 31</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flex: '1 1 240px' }}>
              <button
                type="button"
                onClick={() => openWhatsAppChat('905446225931', `Merhaba Can Murat Bey, ${proposal.invoice_number} numaralı ${proposal.vehicle_model} teklifinizi inceledim. Detayları konuşmak isterim.`)}
                style={{
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  gap: '8px',
                  background: '#10b981', 
                  color: '#ffffff', 
                  padding: '11px 18px', 
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: '700', 
                  fontSize: '13px', 
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                  width: '100%'
                }}
              >
                <FiMessageSquare size={16} /> WhatsApp'tan yazın
              </button>
            </div>
          </div>

          {/* Şasi Üzerine Yapılabilecek Örnek Üstyapı (Kasa) Uygulamaları */}
          <BodyworkExamplesGallery
            selectedModelHint={proposal.vehicle_model || ''}
            compact
          />

          {/* Dijital KVKK & Ticari İletişim (İYS) Onay Şeridi */}
          <div style={{
            marginTop: '18px',
            padding: '12px 16px',
            borderRadius: '10px',
            background: consentDone ? 'rgba(16, 185, 129, 0.14)' : 'rgba(15, 23, 42, 0.55)',
            border: consentDone ? '1px solid rgba(16, 185, 129, 0.45)' : '1px solid rgba(148, 163, 184, 0.28)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            {consentDone ? (
              <div style={{ fontSize: '12.5px', color: '#6ee7b7', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <FiCheckCircle size={15} /> 6698 sayılı KVKK aydınlatma ve iletişim tercihiniz dijital zaman damgasıyla kaydedilmiştir.
              </div>
            ) : (
              <>
                <div style={{ flex: '1 1 260px', fontSize: '12px', color: '#cbd5e1', lineHeight: 1.45 }}>
                  <div style={{ fontWeight: 800, color: '#f1f5f9', marginBottom: 3, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <FiShield size={13} style={{ color: '#38bdf8' }} /> KVKK Aydınlatma & Kampanya Bilgilendirme Tercihi
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={iysChecked}
                      onChange={e => setIysChecked(e.target.checked)}
                      style={{ accentColor: '#10b981' }}
                    />
                    <span>6698 sayılı KVKK aydınlatma metnini okudum; kampanya, fiyat ve kredi güncellemelerinden haberdar olmak istiyorum.</span>
                  </label>
                </div>
                <button
                  type="button"
                  disabled={consentSubmitting}
                  onClick={handleApproveConsent}
                  style={{
                    background: '#0284c7',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '7px',
                    padding: '8px 14px',
                    fontSize: '12px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {consentSubmitting ? 'Kaydediliyor...' : '✓ Dijital Onay Ver'}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Kurumsal Alt Bilgi */}
        <div style={{ background: '#172844', padding: '16px 24px', borderTop: '1px solid rgba(148, 163, 184, 0.25)', textAlign: 'center', fontSize: '11px', color: '#cbd5e1', lineHeight: 1.5 }}>
          <div style={{ fontWeight: 700, color: '#f1f5f9', marginBottom: '3px' }}>
            ERC Samsun Otomotiv San. ve Tic. A.Ş. – IVECO yetkili satıcısı
          </div>
          <div>
            Bu teklif bilgilendirme amaçlıdır, kesin satış taahhüdü değildir. Son fiyat, teslim tarihi ve banka kredi onayı satış sözleşmesiyle kesinleşir.
          </div>
        </div>
      </div>
    </div>
  );
}
