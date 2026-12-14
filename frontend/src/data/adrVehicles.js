import { IVECO_PRICING_CATALOG } from './ivecoPricingCatalog';

// ADR'li (tehlikeli madde / akaryakıt) taşımaya uyumlu modeller: 150E21, 160E32 ve tüm S-Way çekiciler.
export const ADR_REF = 'adr_akaryakit';
const LABELS = {
  'eurocargo-mlc-150e21-4185': 'Eurocargo 150E21',
  'eurocargo-mll-160e32-5175': 'Eurocargo 160E32',
  'sway-500-full-plus': 'S-Way 500',
  'sway-580-full-plus': 'S-Way 580',
  'sway-580-diamond': 'S-Way 580 Diamond'
};

export const ADR_VEHICLES = IVECO_PRICING_CATALOG
  .filter((v) => v.id === 'eurocargo-mlc-150e21-4185' || v.id === 'eurocargo-mll-160e32-5175' || v.segment === 'S-Way')
  .map((v) => ({ ...v, label: LABELS[v.id] || v.model }));
export const ADR_MODEL_IDS = ADR_VEHICLES.map((v) => v.id);

export const isAdrRef = (ref) => String(ref || '').toLowerCase().startsWith('adr');

// Fatura toplamından (KDV ve ÖTV dahil) vergileri ayırır.
// ÖTV gider yazılırsa (VUK 262) amortisman ÖTV hariç bedelden hesaplanır.
export function splitVehicleTaxes(v) {
  const gross = v.cashPrice;
  const beforeVat = gross / (1 + v.kdvRate / 100);
  const net = Math.round(beforeVat / (1 + v.otvRate / 100));
  const kdv = Math.round(gross - beforeVat);
  return { gross, net, kdv, otv: gross - kdv - net, depreciation: Math.round(net * 0.2) };
}
