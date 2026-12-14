import { useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { crmApi } from '../../api/client';
import { BANK_LIST } from '../../data/bankCampaigns';
import { ADR_REF } from '../../data/adrVehicles';
import { parseCustomerCode } from '../../utils/shortLink';

const toPortal = (params, search) => {
  const out = new URLSearchParams(params);
  // Kısa linke elle eklenen bilgiler (iskonto, farklı ref...) önceliklidir
  new URLSearchParams(search).forEach((v, k) => out.set(k, v));
  return `/fiyat-listesi?${out.toString()}`;
};

const Loader = () => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
    <div className="loading-pulse"></div>
  </div>
);

/** /m/:token — müşteriye özel kısa link. Sunucu yanıt vermezse portal yine açılır, takip cid ile sürer. */
export function CustomerShortLink() {
  const { token } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const parsed = parseCustomerCode(token);
    const go = (params) => {
      if (!active) return;
      active = false;
      navigate(toPortal(params, search), { replace: true });
    };
    if (!parsed) {
      go({ ref: 'wa_ozel' });
      return undefined;
    }
    // İstemci zaman aşımında isteği tekrarlıyor; müşteri en fazla 4 sn bekler
    const timer = setTimeout(() => go(parsed.params), 4000);
    crmApi.resolveShortLink(parsed.cid, parsed.code)
      .then(({ data }) => {
        const extra = {};
        ['company', 'name', 'phone'].forEach((k) => { if (data?.[k]) extra[k] = data[k]; });
        go({ ...parsed.params, ...extra });
      })
      .catch(() => go(parsed.params));
    return () => { active = false; clearTimeout(timer); };
  }, [token, search, navigate]);

  return <Loader />;
}

/** /adr?t=5xxxxxxxxx — ADR'li taşıma yapan firmalara giden kısa link. */
export function AdrShortLink() {
  const { search } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const rest = new URLSearchParams(search);
    const params = { groups: 'eurocargo,sway', ref: ADR_REF };
    const phone = rest.get('t');
    rest.delete('t');
    if (phone) params.phone = phone;
    navigate(toPortal(params, rest.toString()), { replace: true });
  }, [search, navigate]);

  return <Loader />;
}

/** /b/:bank — banka çalışanına giden kısa link. */
export function BankShortLink() {
  const { bank } = useParams();
  const { search } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const rest = new URLSearchParams(search);
    const params = { bank, ref: `banka_${bank}` };
    const branch = rest.get('s');
    const phone = rest.get('t');
    rest.delete('s');
    rest.delete('t');
    if (branch) {
      const bankName = BANK_LIST.find((b) => b.id === bank)?.shortName || bank;
      params.bbranch = branch;
      params.company = `${bankName} - ${branch}`;
    }
    if (phone) params.phone = phone;
    navigate(toPortal(params, rest.toString()), { replace: true });
  }, [bank, search, navigate]);

  return <Loader />;
}
