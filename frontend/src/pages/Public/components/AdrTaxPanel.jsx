import React, { useState } from 'react';
import { FiMessageSquare, FiShare2 } from 'react-icons/fi';
import { ADR_REF, ADR_VEHICLES, splitVehicleTaxes } from '../../../data/adrVehicles';
import { openWhatsAppPartnerShare } from '../../../utils/openExternal';
import { PUBLIC_ORIGIN } from '../../../utils/publicUrl';

const BLUE = '#1d4ed8';

const PHOTOS = {
  Eurocargo: { src: '/vehicles/adr-eurocargo.jpg', text: 'Örnek: Eurocargo 150E21 üzerine akaryakıt tankeri' },
  'S-Way': { src: '/vehicles/adr-sway.jpg', text: 'Örnek: S-Way çekici ve akaryakıt tankeri' }
};

const Row = ({ label, note, value, strong }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', padding: '8px 0', borderBottom: '1px solid #e2e8f0' }}>
    <span style={{ fontSize: '14px', fontWeight: strong ? 800 : 600, color: '#0f172a' }}>
      {label}
      {note && <span style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#475569' }}>{note}</span>}
    </span>
    <span style={{ fontSize: strong ? '17px' : '15px', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>{value}</span>
  </div>
);

// ADR linkinin açılış bölümü: araç seç → fatura içindeki KDV ve ÖTV ayrı, bu yıl düşülecek tutarlar net.
export default function AdrTaxPanel({ eurRate, onDirectWhatsApp, onTrackFootprint }) {
  const [id, setId] = useState(ADR_VEHICLES[0].id);
  const v = ADR_VEHICLES.find((x) => x.id === id);
  const t = splitVehicleTaxes(v);
  const photo = PHOTOS[v.segment];
  const year = new Date().getFullYear();
  const isEur = v.currency === 'EUR';
  const money = (n) => (isEur ? `${n.toLocaleString('tr-TR')} €` : `${n.toLocaleString('tr-TR')} TL`);

  const ask = () => {
    onTrackFootprint?.('ADR Proforma İstendi', v.model, `Fatura toplamı: ${money(t.gross)}`);
    onDirectWhatsApp?.(
      `Merhaba Can Murat Bey, ADR'li taşıma için ${v.label} ile ilgileniyoruz.\n\n` +
      `KDV ve ÖTV ayrı yazılmış proforma ve ${year} içinde fatura için bilgi rica ederiz.`
    );
  };

  const share = () => {
    onTrackFootprint?.('ADR Vergi Tablosu Muhasebeye İletildi', v.model, `KDV: ${money(t.kdv)} | ÖTV: ${money(t.otv)}`);
    openWhatsAppPartnerShare(
      `IVECO ${v.label} (ADR uyumlu) — ${year} vergi tablosu\n\n` +
      `Vergisiz bedel: ${money(t.net)}\n` +
      `ÖTV (%${v.otvRate}): ${money(t.otv)}\n` +
      `KDV (%${v.kdvRate}): ${money(t.kdv)}\n` +
      `Fatura toplamı: ${money(t.gross)}\n\n` +
      `İndirilecek KDV: ${money(t.kdv)}\n` +
      `Gider yazılabilecek ÖTV (VUK 262): ${money(t.otv)}\n` +
      `1. yıl amortismanı (%20): ${money(t.depreciation)}\n\n` +
      `${PUBLIC_ORIGIN}/adr/\n` +
      `Can Murat, IVECO ERC Samsun – 0544 622 59 31`,
      `${v.label} vergi tablosu`
    );
  };

  const btn = { flex: '1 1 220px', minHeight: '48px', borderRadius: '8px', fontSize: '14px', fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' };

  return (
    <section
      data-testid="adr-panel"
      data-ref={ADR_REF}
      style={{ maxWidth: '1080px', margin: '0 auto 12px', background: '#ffffff', border: `2px solid ${BLUE}`, borderRadius: '12px', padding: 'clamp(14px, 3vw, 22px)', textAlign: 'left', color: '#0f172a' }}
    >
      <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: '0 0 4px', color: '#0f172a' }}>
        ADR uyumlu araçlar ve {year} vergi avantajı
      </h2>
      <p style={{ fontSize: '14px', color: '#334155', margin: '0 0 14px', lineHeight: 1.5 }}>
        31 Aralık {year} tarihine kadar faturalanan araçta KDV ve ÖTV ayrı gösterilir, bu yılın hesabına girer.
      </p>

      <div role="group" aria-label="ADR uyumlu araç" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
        {ADR_VEHICLES.map((x) => {
          const on = x.id === id;
          return (
            <button
              key={x.id}
              type="button"
              aria-pressed={on}
              onClick={() => { setId(x.id); onTrackFootprint?.('ADR Vergi Tablosu İncelendi', x.model, 'ADR vergi tablosu'); }}
              style={{ minHeight: '44px', padding: '6px 13px', borderRadius: '8px', border: `2px solid ${on ? BLUE : '#cbd5e1'}`, background: on ? BLUE : '#ffffff', color: on ? '#ffffff' : '#0f172a', fontSize: '13px', fontWeight: 800, cursor: 'pointer' }}
            >
              {x.label}
            </button>
          );
        })}
      </div>

      <figure style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '0 0 14px' }}>
        <img
          src={photo.src}
          alt={photo.text}
          width="720"
          height="480"
          style={{ width: 'clamp(132px, 38%, 210px)', height: 'auto', aspectRatio: '3 / 2', objectFit: 'cover', borderRadius: '8px', flexShrink: 0 }}
        />
        <figcaption style={{ fontSize: '13px', color: '#334155', lineHeight: 1.45 }}>{photo.text}</figcaption>
      </figure>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: '14px 28px' }}>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 800, color: BLUE }}>Faturada</div>
          <Row label="Vergisiz araç bedeli" value={money(t.net)} />
          <Row label={`ÖTV (%${v.otvRate})`} value={money(t.otv)} />
          <Row label={`KDV (%${v.kdvRate})`} value={money(t.kdv)} />
          <Row strong label="Fatura toplamı" note={isEur ? `TCMB kuruyla yaklaşık ${Math.round(t.gross * eurRate).toLocaleString('tr-TR')} TL` : 'Nakit fiyat'} value={money(t.gross)} />
        </div>
        <div>
          <div style={{ fontSize: '13px', fontWeight: 800, color: '#047857' }}>{year} içinde düşebileceğiniz</div>
          <Row label="KDV indirimi" note="Tamamı, ödenecek KDV'den" value={money(t.kdv)} />
          <Row label="ÖTV gideri" note="Tamamı gider yazılabilir" value={money(t.otv)} />
          <Row label="1. yıl amortismanı (%20)" note="Kamyon ve çekicide ay hesabı yok, tam yıl" value={money(t.depreciation)} />
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '14px' }}>
        <button type="button" onClick={ask} style={{ ...btn, background: '#22c55e', color: '#052e16', border: 'none' }}>
          <FiMessageSquare size={16} /> Proforma iste
        </button>
        <button type="button" onClick={share} style={{ ...btn, background: '#ffffff', color: BLUE, border: `2px solid ${BLUE}` }}>
          <FiShare2 size={16} /> Muhasebeme ilet
        </button>
      </div>
      <p style={{ fontSize: '12px', color: '#475569', margin: '12px 0 0', lineHeight: 1.5 }}>
        {isEur ? 'Tanker dorsesi fiyata dahil değildir; aracın ADR donanımı proformada belirtilir.' : 'ADR donanımı ve tanker üstyapısı proformada ayrıca yazılır.'} Amortisman, araç kullanıma hazır olduğunda başlar; ÖTV'yi gider yazma tercihini mali müşavirinizle netleştirin.
      </p>
    </section>
  );
}
