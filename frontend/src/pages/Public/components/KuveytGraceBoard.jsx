import React, { useEffect, useState } from 'react';
import { FiMessageSquare } from 'react-icons/fi';
import { KUVEYT_GRACE_TABLE } from '../../../data/kuveytGraceTable';

const GROUPS = [
  { id: 'daily35', label: 'Daily 35' },
  { id: 'eurocargo', label: 'Eurocargo' },
  { id: 'heavy', label: 'S-Way & T-Way' }
];

const tl = (n) => `${n.toLocaleString('tr-TR')} TL`;
const pct = (n) => `%${n.toFixed(2).replace('.', ',')}`;
const short = (n) => (n / 1000000).toLocaleString('tr-TR');

const hasKuveytGrace = (category) => Boolean(KUVEYT_GRACE_TABLE[category]);

const chip = (on) => ({
  minHeight: '44px',
  padding: '6px 13px',
  borderRadius: '8px',
  border: `2px solid ${on ? '#6ee7b7' : '#ffffff'}`,
  background: on ? '#059669' : '#ffffff',
  color: on ? '#ffffff' : '#0f172a',
  fontSize: '13px',
  fontWeight: 800,
  cursor: 'pointer'
});

// Kuveyt Türk / Albaraka Türk 6 ay ödemesiz tablo: tutarı seç → taksit seçeneklerini gör → WhatsApp'tan sor.
export default function KuveytGraceBoard({ bankName, category, onCategoryChange, onDirectWhatsApp }) {
  const [group, setGroup] = useState(hasKuveytGrace(category) ? category : 'daily35');
  const [principal, setPrincipal] = useState(null);
  const [term, setTerm] = useState(18);

  useEffect(() => {
    if (hasKuveytGrace(category)) setGroup(category);
  }, [category]);

  const amounts = KUVEYT_GRACE_TABLE[group];
  const active = amounts.find(a => a.principal === principal) || amounts[0];
  const row = active.rows.find(r => r[0] === term) || active.rows[active.rows.length - 1];
  const groupLabel = GROUPS.find(g => g.id === group).label;

  const ask = () => {
    const [n, monthly, total, rate] = row;
    onDirectWhatsApp?.(
      `Merhaba Can Murat Bey, IVECO ${groupLabel} için ${bankName} 6 ay ödemesiz finansman hakkında bilgi almak istiyorum.\n\n` +
      `• Tutar: ${tl(active.principal)}\n` +
      (n === 1
        ? `• Plan: ilk 6 ay ödeme yok, sonra tek ödeme ${tl(monthly)}\n`
        : `• Plan: ilk 6 ay ödeme yok, sonra ${n} eşit taksit × ${tl(monthly)}\n`) +
      `• Toplam geri ödeme: ${tl(total)}\n` +
      `• Kâr payı: ${pct(rate)}`
    );
  };

  return (
    <section
      data-testid="kuveyt-grace"
      style={{
        background: 'linear-gradient(150deg, #065f46 0%, #0b2f35 45%, #0f1c32 100%)',
        border: '2px solid #10b981',
        borderRadius: '12px',
        padding: 'clamp(12px, 3vw, 20px)',
        marginBottom: '18px',
        color: '#fff',
        textAlign: 'left'
      }}
    >
      <div style={{ fontSize: '12px', fontWeight: 800, color: '#a7f3d0' }}>Öne çıkan kampanya • {bankName}</div>
      <h3 style={{ fontSize: '1.2rem', fontWeight: 900, margin: '2px 0 4px', color: '#fff' }}>
        İlk 6 ay ödeme yok, sonra 18 aya kadar eşit taksit
      </h3>
      <p style={{ fontSize: '13px', color: '#d1fae5', margin: '0 0 14px', lineHeight: 1.45 }}>
        {groupLabel} için {short(amounts[0].principal)}–{short(amounts[amounts.length - 1].principal)} milyon TL arası. Tutarı seçin, size uyan taksite dokunun.
      </p>

      <div role="group" aria-label="Araç grubu" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
          {GROUPS.map(g => (
            <button
              key={g.id}
              type="button"
              aria-pressed={group === g.id}
              onClick={() => { setGroup(g.id); onCategoryChange?.(g.id); }}
              style={chip(group === g.id)}
            >
              {g.label}
            </button>
          ))}
      </div>

      <div style={{ fontSize: '12px', fontWeight: 700, color: '#a7f3d0', marginBottom: '6px' }}>Finansman tutarı (milyon TL)</div>
      <div role="group" aria-label="Finansman tutarı" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
        {amounts.map(a => (
          <button
            key={a.principal}
            type="button"
            aria-pressed={active === a}
            aria-label={tl(a.principal)}
            onClick={() => setPrincipal(a.principal)}
            style={chip(active === a)}
          >
            {short(a.principal)}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))', gap: '8px' }}>
        {active.rows.map(([n, monthly, total, rate]) => {
          const on = row[0] === n;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              onClick={() => setTerm(n)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 12px',
                borderRadius: '8px',
                border: `2px solid ${on ? '#6ee7b7' : '#ffffff'}`,
                background: on ? '#059669' : '#ffffff',
                color: on ? '#ffffff' : '#0f172a',
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <span>
                <span style={{ display: 'block', fontSize: '14px', fontWeight: 800 }}>{n === 1 ? 'Tek ödeme' : `${n} eşit taksit`}</span>
                <span style={{ display: 'block', fontSize: '12px', color: on ? '#ecfdf5' : '#475569' }}>Kâr payı {pct(rate)}</span>
              </span>
              <span style={{ textAlign: 'right' }}>
                <span style={{ display: 'block', fontSize: '17px', fontWeight: 900, color: on ? '#ffffff' : '#047857', whiteSpace: 'nowrap' }}>
                  {tl(monthly)}{n === 1 ? '' : <span style={{ fontSize: '12px', fontWeight: 700 }}> /ay</span>}
                </span>
                <span style={{ display: 'block', fontSize: '12px', color: on ? '#ecfdf5' : '#475569', whiteSpace: 'nowrap' }}>Toplam {tl(total)}</span>
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={ask}
        style={{
          width: '100%',
          minHeight: '48px',
          marginTop: '12px',
          background: '#22c55e',
          color: '#052e16',
          border: 'none',
          borderRadius: '8px',
          fontSize: '14px',
          fontWeight: 900,
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px'
        }}
      >
        <FiMessageSquare size={16} /> {tl(active.principal)}, {row[0] === 1 ? 'tek ödeme' : `${row[0]} taksit`}: WhatsApp'tan sor
      </button>
    </section>
  );
}
