import { IVECO_PRICING_CATALOG, type CatalogVehicleItem } from '../data/ivecoPricingCatalog';

export type ModelFamilyId =
  | 'daily35_chassis'
  | 'daily35_van'
  | 'daily70'
  | 'eurocargo'
  | 'sway'
  | 'tway';

export type Daily35Variant = 'cift_teker' | 'tek_teker' | 'cift_kabin';
export type Daily35Chassis = '3450' | '3750' | '4100';
export type GearChoice = 'manuel' | 'otomatik';

export type VanVolume = '12' | '16' | '18';
export type RearWheelKind = 'single' | 'twin';

export type Daily70Chassis = 'kisa' | 'orta' | 'uzun';

export type EurocargoCab = 'yataksiz' | 'yatakli';

export type SWayChassis = 'kisa' | 'uzun';
export type SWayTrailerMode = 'dorsesiz' | 'dorseli';
export type SWayCabKind = 'yatakli_yuksek_tavan';

export type TWayBodyKind = 'mikser' | 'damper';
export type TWayWheels = '10_teker' | '12_teker';

export interface EurocargoBodyOption {
  readonly id: string;
  readonly catalogVehicleId: string;
  readonly cab: EurocargoCab;
  readonly bodyLengthLabel: string;
  readonly shortLabel: string;
  readonly wheelbaseMm: number;
  readonly tonnageLabel: string;
}

export interface SWayPackageOption {
  readonly id: string;
  readonly label: string;
  readonly catalogVehicleId: string | null;
  readonly allowShortChassis: boolean;
  /** 500 Full Plus ve 580 şasisi birebir aynıdır ve 500 Full'den 15 cm uzundur */
  readonly hasPlus15CmExtension: boolean;
  readonly chassisGeometryGroup: '500_full_base' | 'full_plus_and_580_shared' | 'extra_long_only';
}

export interface ConfiguratorSelection {
  readonly family: ModelFamilyId;
  // 1. 3,5 ton kamyonet
  readonly daily35Variant: Daily35Variant;
  readonly daily35Chassis: Daily35Chassis;
  // 2. Kapalı panelvan
  readonly vanVolume: VanVolume;
  readonly vanWheel: RearWheelKind;
  // 3. 7 ton (Daily 70C)
  readonly daily70Chassis: Daily70Chassis;
  // 4. Eurocargo
  readonly eurocargoCab: EurocargoCab;
  readonly eurocargoBodyId: string;
  // 5. S-Way çekici
  readonly swayCab: SWayCabKind;
  readonly swayPackageId: string;
  readonly swayChassis: SWayChassis;
  readonly swayTrailer: SWayTrailerMode;
  // 6. T-Way mikser & hafriyat
  readonly twayBody: TWayBodyKind;
  readonly twayWheels: TWayWheels;
  // Ortak vites
  readonly gear: GearChoice;
}

export type ControlDimensionKey =
  | 'daily35Variant'
  | 'daily35Chassis'
  | 'vanVolume'
  | 'vanWheel'
  | 'daily70Chassis'
  | 'eurocargoCab'
  | 'eurocargoBodyId'
  | 'swayPackageId'
  | 'swayChassis'
  | 'swayTrailer'
  | 'twayBody'
  | 'twayWheels'
  | 'gear';

export interface ControlOptionItem {
  readonly value: string;
  readonly label: string;
  readonly subLabel?: string;
}

export interface ControlDimensionDef {
  readonly key: ControlDimensionKey;
  readonly label: string;
  readonly getOptions: (state: ConfiguratorSelection) => readonly ControlOptionItem[];
  readonly isVisible: (state: ConfiguratorSelection) => boolean;
  readonly isOptionAllowed: (state: ConfiguratorSelection, optionValue: string) => boolean;
}

export interface ModelFamilyRuleDef {
  readonly id: ModelFamilyId;
  readonly title: string;
  readonly subtitle: string;
  readonly dimensions: readonly ControlDimensionDef[];
  readonly isSelectionValid: (state: ConfiguratorSelection) => boolean;
  readonly normalizeSelection: (state: ConfiguratorSelection) => ConfiguratorSelection;
  readonly getRearWheelKind: (state: ConfiguratorSelection) => RearWheelKind;
  readonly getSummaryParts: (state: ConfiguratorSelection) => readonly string[];
}

export interface Plus15CmMarkerSpec {
  readonly visible: boolean;
  readonly baselineAxleX: number;
  readonly actualAxleX: number;
  readonly deltaCm: 15;
  readonly label: '+15 cm';
}

export interface SketchGeometry {
  readonly family: ModelFamilyId;
  readonly cabStyle:
    | 'daily_single'
    | 'daily_double'
    | 'daily_van'
    | 'eurocargo_day'
    | 'eurocargo_sleeper'
    | 'sway_high_sleeper'
    | 'tway_construction';
  readonly bodyStyle:
    | 'dropside_bed'
    | 'integral_van'
    | 'cargo_box'
    | 'tractor_fifth_wheel'
    | 'tractor_with_trailer'
    | 'mixer_drum'
    | 'tipper_bed';
  readonly cabX: number;
  readonly cabWidth: number;
  readonly cabHeight: number;
  readonly roofRaisePx: number;
  readonly chassisStartX: number;
  readonly chassisLengthPx: number;
  readonly bodyStartX: number;
  readonly bodyLengthPx: number;
  readonly bodyHeightPx: number;
  readonly frontAxleXs: readonly number[];
  readonly rearAxleXs: readonly number[];
  readonly trailerAxleXs: readonly number[];
  readonly wheelRadiusPx: number;
  readonly groundY: number;
  readonly rearWheelKind: RearWheelKind;
  readonly isAutomatic: boolean;
  readonly plus15Cm: Plus15CmMarkerSpec;
}

export interface UnpricedConfigurationNotice {
  readonly title: string;
  readonly description: string;
  readonly whatsappMessage: string;
}

export interface ResolvedCatalogMatch {
  readonly vehicles: readonly CatalogVehicleItem[];
  readonly applyEurocargoAutoOption: boolean;
  readonly eurocargoAutoExtraTl: number;
  readonly unpricedNotice: UnpricedConfigurationNotice | null;
}

// ── VERİDEN TÜRETİLEN EUROCARGO KASA BOYLARI (TEK DOĞRU KAYNAK: IVECO_PRICING_CATALOG) ──
function deriveEurocargoBodies(catalog: readonly CatalogVehicleItem[]): readonly EurocargoBodyOption[] {
  return catalog
    .filter((v) => v.segment === 'Eurocargo')
    .map((v) => {
      const upperModel = v.model.toUpperCase();
      const upperCat = v.category.toLowerCase();
      const isSleeper =
        upperModel.includes('MLL') ||
        upperModel.includes('YATAKLI') ||
        upperCat.includes('yataklı');
      const cab: EurocargoCab = isSleeper ? 'yatakli' : 'yataksiz';
      const rawBody = (v.bodyLength || `${v.wheelbase} mm şasi`).trim();
      const tonMatch = v.tonnage.match(/\d+/);
      const tonNum = tonMatch ? Math.round(Number(tonMatch[0]) / 1000) : 10;
      const shortBody = rawBody.replace(/\s*Kasa$/i, '').trim();
      return {
        id: v.id,
        catalogVehicleId: v.id,
        cab,
        bodyLengthLabel: rawBody,
        shortLabel: `${shortBody} (${tonNum}T)`,
        wheelbaseMm: v.wheelbase,
        tonnageLabel: `${tonNum} Ton`,
      };
    });
}

// ── VERİDEN TÜRETİLEN S-WAY PAKETLERİ (TEK DOĞRU KAYNAK: IVECO_PRICING_CATALOG) ──
function deriveSWayPackages(catalog: readonly CatalogVehicleItem[]): readonly SWayPackageOption[] {
  const swayRows = catalog.filter((v) => v.segment === 'S-Way');

  const row500Full = swayRows.find(
    (v) =>
      v.id === 'sway-500-full' ||
      (/500/.test(v.model) && /FULL/i.test(v.model) && !/PLUS/i.test(v.model))
  );
  const row500FullPlus = swayRows.find(
    (v) =>
      v.id === 'sway-500-full-plus' ||
      (/500/.test(v.model) && /FULL\s*PLUS/i.test(v.model))
  );
  const row580Base = swayRows.find(
    (v) =>
      v.id === 'sway-580-full-plus' ||
      v.id === 'sway-580' ||
      (/580/.test(v.model) && !/DIAMOND/i.test(v.model))
  );

  const coreIds = new Set(
    [row500Full?.id, row500FullPlus?.id, row580Base?.id].filter((x): x is string => Boolean(x))
  );

  const corePackages: SWayPackageOption[] = [
    {
      id: '500_full',
      label: '500 Full',
      catalogVehicleId: row500Full ? row500Full.id : null,
      allowShortChassis: true,
      hasPlus15CmExtension: false,
      chassisGeometryGroup: '500_full_base',
    },
    {
      id: '500_full_plus',
      label: '500 Full Plus',
      catalogVehicleId: row500FullPlus ? row500FullPlus.id : null,
      allowShortChassis: true,
      hasPlus15CmExtension: true,
      chassisGeometryGroup: 'full_plus_and_580_shared',
    },
    {
      id: '580',
      label: '580',
      catalogVehicleId: row580Base ? row580Base.id : null,
      allowShortChassis: true,
      hasPlus15CmExtension: true,
      chassisGeometryGroup: 'full_plus_and_580_shared',
    },
  ];

  // Kural: "Veride başka S-Way paketi varsa: yalnızca uzun şasi."
  const extraPackages: SWayPackageOption[] = swayRows
    .filter((v) => !coreIds.has(v.id))
    .map((v) => {
      const cleanLabel = v.model
        .replace(/^IVECO\s+S-WAY\s+/i, '')
        .replace(/\s+ÇEKİCİ$/i, '')
        .replace(/EDİTİON/gi, 'Edition')
        .replace(/DIAMOND/gi, 'Diamond')
        .trim();
      return {
        id: v.id,
        label: cleanLabel || v.model,
        catalogVehicleId: v.id,
        allowShortChassis: false,
        hasPlus15CmExtension: true,
        chassisGeometryGroup: 'extra_long_only' as const,
      };
    });

  return [...corePackages, ...extraPackages];
}

export const EUROCARGO_BODY_OPTIONS: readonly EurocargoBodyOption[] =
  deriveEurocargoBodies(IVECO_PRICING_CATALOG);

export const SWAY_PACKAGE_OPTIONS: readonly SWayPackageOption[] =
  deriveSWayPackages(IVECO_PRICING_CATALOG);

export function getEurocargoBodiesForCab(cab: EurocargoCab): readonly EurocargoBodyOption[] {
  return EUROCARGO_BODY_OPTIONS.filter((b) => b.cab === cab);
}

export function getSWayPackageById(packageId: string): SWayPackageOption | undefined {
  return SWAY_PACKAGE_OPTIONS.find((p) => p.id === packageId);
}

const DEFAULT_YATAKSIZ_BODY_ID =
  getEurocargoBodiesForCab('yataksiz')[0]?.id ?? 'eurocargo-mlc-100e19-3690';

export const DEFAULT_CONFIGURATOR_SELECTION: ConfiguratorSelection = {
  family: 'daily35_chassis',
  daily35Variant: 'cift_teker',
  daily35Chassis: '3450',
  vanVolume: '16',
  vanWheel: 'single',
  daily70Chassis: 'orta',
  eurocargoCab: 'yataksiz',
  eurocargoBodyId: DEFAULT_YATAKSIZ_BODY_ID,
  swayCab: 'yatakli_yuksek_tavan',
  swayPackageId: '500_full_plus',
  swayChassis: 'uzun',
  swayTrailer: 'dorsesiz',
  twayBody: 'damper',
  twayWheels: '12_teker',
  gear: 'manuel',
};

const VALID_DAILY35_VARIANTS: readonly Daily35Variant[] = ['cift_teker', 'tek_teker', 'cift_kabin'];
const VALID_DAILY35_CHASSIS: readonly Daily35Chassis[] = ['3450', '3750', '4100'];
const VALID_GEARS: readonly GearChoice[] = ['manuel', 'otomatik'];
const VALID_VAN_VOLUMES: readonly VanVolume[] = ['12', '16', '18'];
const VALID_VAN_WHEELS: readonly RearWheelKind[] = ['single', 'twin'];
const VALID_DAILY70_CHASSIS: readonly Daily70Chassis[] = ['kisa', 'orta', 'uzun'];
const VALID_EUROCARGO_CABS: readonly EurocargoCab[] = ['yataksiz', 'yatakli'];
const VALID_SWAY_CHASSIS: readonly SWayChassis[] = ['kisa', 'uzun'];
const VALID_SWAY_TRAILERS: readonly SWayTrailerMode[] = ['dorsesiz', 'dorseli'];
const VALID_TWAY_BODIES: readonly TWayBodyKind[] = ['mikser', 'damper'];
const VALID_TWAY_WHEELS: readonly TWayWheels[] = ['10_teker', '12_teker'];

function getAllowedVanWheels(volume: VanVolume): readonly RearWheelKind[] {
  if (volume === '12') return ['single'];
  if (volume === '18') return ['twin'];
  // 16 m³ için fiyat verisinde hem 35S tek teker hem 35C çift teker mevcuttur
  const has16Single = IVECO_PRICING_CATALOG.some((v) => v.id === 'daily-35s16-van-4100-h2');
  const has16Twin = IVECO_PRICING_CATALOG.some((v) => v.id === 'daily-35c16-van-4100-h2');
  if (has16Single && has16Twin) return ['single', 'twin'];
  return has16Twin ? ['twin'] : ['single'];
}

// ── TEK TİPLİ MODEL KURALLARI YAPILANDIRMASI ──
export const VEHICLE_CONFIGURATOR_RULES: Readonly<Record<ModelFamilyId, ModelFamilyRuleDef>> = {
  daily35_chassis: {
    id: 'daily35_chassis',
    title: '3,5 ton kamyonet',
    subtitle: 'B ehliyet • Açık/kapalı kasa',
    dimensions: [
      {
        key: 'daily35Variant',
        label: 'Teker / kabin',
        isVisible: () => true,
        getOptions: () => [
          { value: 'cift_teker', label: 'Çift teker', subLabel: '35C • 3.0 motor' },
          { value: 'tek_teker', label: 'Tek teker', subLabel: '35S • 2.3 motor' },
          { value: 'cift_kabin', label: 'Çift kabin', subLabel: '6+1 ekip kabini' },
        ],
        isOptionAllowed: (_s, val) => (VALID_DAILY35_VARIANTS as readonly string[]).includes(val),
      },
      {
        key: 'daily35Chassis',
        label: 'Şasi',
        isVisible: () => true,
        getOptions: () => [
          { value: '3450', label: 'Kısa 3450', subLabel: '3.5–3.8 m kasa' },
          { value: '3750', label: 'Orta 3750', subLabel: '4.1–4.3 m kasa' },
          { value: '4100', label: 'Uzun 4100', subLabel: '4.5–4.8 m kasa' },
        ],
        isOptionAllowed: (_s, val) => (VALID_DAILY35_CHASSIS as readonly string[]).includes(val),
      },
      {
        key: 'gear',
        label: 'Vites',
        isVisible: () => true,
        getOptions: () => [
          { value: 'manuel', label: 'Manuel' },
          { value: 'otomatik', label: 'Otomatik' },
        ],
        isOptionAllowed: (s, val) => {
          if (!(VALID_GEARS as readonly string[]).includes(val)) return false;
          if (s.daily35Variant === 'cift_kabin') {
            return val === 'otomatik';
          }
          return true;
        },
      },
    ],
    isSelectionValid: (s) => {
      if (s.family !== 'daily35_chassis') return false;
      if (!VALID_DAILY35_VARIANTS.includes(s.daily35Variant)) return false;
      if (!VALID_DAILY35_CHASSIS.includes(s.daily35Chassis)) return false;
      if (!VALID_GEARS.includes(s.gear)) return false;
      if (s.daily35Variant === 'cift_kabin' && s.gear !== 'otomatik') return false;
      return true;
    },
    normalizeSelection: (s) => {
      const variant: Daily35Variant = VALID_DAILY35_VARIANTS.includes(s.daily35Variant)
        ? s.daily35Variant
        : 'cift_teker';
      const chassis: Daily35Chassis = VALID_DAILY35_CHASSIS.includes(s.daily35Chassis)
        ? s.daily35Chassis
        : '3450';
      const gear: GearChoice =
        variant === 'cift_kabin'
          ? 'otomatik'
          : VALID_GEARS.includes(s.gear)
            ? s.gear
            : 'manuel';
      return { ...s, family: 'daily35_chassis', daily35Variant: variant, daily35Chassis: chassis, gear };
    },
    getRearWheelKind: (s) => (s.daily35Variant === 'cift_teker' ? 'twin' : 'single'),
    getSummaryParts: (s) => {
      const vLabel =
        s.daily35Variant === 'cift_teker'
          ? 'Çift teker (35C)'
          : s.daily35Variant === 'tek_teker'
            ? 'Tek teker (35S)'
            : 'Çift kabin';
      const cLabel =
        s.daily35Chassis === '3450'
          ? 'Kısa 3450'
          : s.daily35Chassis === '3750'
            ? 'Orta 3750'
            : 'Uzun 4100';
      const gLabel = s.gear === 'otomatik' ? 'Otomatik' : 'Manuel';
      return ['3,5 ton kamyonet', vLabel, cLabel, gLabel];
    },
  },

  daily35_van: {
    id: 'daily35_van',
    title: 'Kapalı panelvan',
    subtitle: 'B ehliyet • Hazır sac van',
    dimensions: [
      {
        key: 'vanVolume',
        label: 'Hacim',
        isVisible: () => true,
        getOptions: () => [
          { value: '12', label: '12 m³', subLabel: '3.54 m iç boy • Tek teker' },
          { value: '16', label: '16 m³', subLabel: '4.68 m iç boy • H2 tavan' },
          { value: '18', label: '18 m³', subLabel: '4.68 m iç boy • Yüksek tavan çift teker' },
        ],
        isOptionAllowed: (_s, val) => (VALID_VAN_VOLUMES as readonly string[]).includes(val),
      },
      {
        key: 'vanWheel',
        label: 'Arka teker',
        isVisible: () => true,
        getOptions: () => [
          { value: 'single', label: 'Tek teker (35S)' },
          { value: 'twin', label: 'Çift teker (35C)' },
        ],
        isOptionAllowed: (s, val) => {
          if (!(VALID_VAN_WHEELS as readonly string[]).includes(val)) return false;
          return getAllowedVanWheels(s.vanVolume).includes(val as RearWheelKind);
        },
      },
      {
        key: 'gear',
        label: 'Vites',
        isVisible: () => true,
        getOptions: () => [{ value: 'otomatik', label: 'Otomatik (Hi-Matic)' }],
        isOptionAllowed: (_s, val) => val === 'otomatik',
      },
    ],
    isSelectionValid: (s) => {
      if (s.family !== 'daily35_van') return false;
      if (!VALID_VAN_VOLUMES.includes(s.vanVolume)) return false;
      if (!VALID_VAN_WHEELS.includes(s.vanWheel)) return false;
      if (!getAllowedVanWheels(s.vanVolume).includes(s.vanWheel)) return false;
      if (s.gear !== 'otomatik') return false;
      return true;
    },
    normalizeSelection: (s) => {
      const volume: VanVolume = VALID_VAN_VOLUMES.includes(s.vanVolume) ? s.vanVolume : '16';
      const allowedWheels = getAllowedVanWheels(volume);
      const wheel: RearWheelKind = allowedWheels.includes(s.vanWheel)
        ? s.vanWheel
        : allowedWheels[0];
      return {
        ...s,
        family: 'daily35_van',
        vanVolume: volume,
        vanWheel: wheel,
        gear: 'otomatik',
      };
    },
    getRearWheelKind: (s) => (s.vanVolume === '18' ? 'twin' : s.vanWheel),
    getSummaryParts: (s) => [
      'Kapalı panelvan',
      `${s.vanVolume} m³`,
      s.vanWheel === 'twin' ? 'Çift teker' : 'Tek teker',
      'Otomatik',
    ],
  },

  daily70: {
    id: 'daily70',
    title: '7 ton kamyon',
    subtitle: 'Daily 70C • ~4.8 ton yük',
    dimensions: [
      {
        key: 'daily70Chassis',
        label: 'Şasi boyu',
        isVisible: () => true,
        getOptions: () => [
          { value: 'kisa', label: 'Kısa (3750)', subLabel: '4.1–4.3 m kasa' },
          { value: 'orta', label: 'Orta (4350)', subLabel: '5.1–5.3 m kasa' },
          { value: 'uzun', label: 'Uzun (4750)', subLabel: '5.6–5.9 m kasa' },
        ],
        isOptionAllowed: (_s, val) => (VALID_DAILY70_CHASSIS as readonly string[]).includes(val),
      },
      {
        key: 'gear',
        label: 'Vites',
        isVisible: () => true,
        getOptions: () => [
          { value: 'manuel', label: 'Manuel' },
          { value: 'otomatik', label: 'Otomatik' },
        ],
        isOptionAllowed: (_s, val) => (VALID_GEARS as readonly string[]).includes(val),
      },
    ],
    isSelectionValid: (s) => {
      if (s.family !== 'daily70') return false;
      if (!VALID_DAILY70_CHASSIS.includes(s.daily70Chassis)) return false;
      if (!VALID_GEARS.includes(s.gear)) return false;
      return true;
    },
    normalizeSelection: (s) => {
      const ch: Daily70Chassis = VALID_DAILY70_CHASSIS.includes(s.daily70Chassis)
        ? s.daily70Chassis
        : 'orta';
      const gear: GearChoice = VALID_GEARS.includes(s.gear) ? s.gear : 'manuel';
      return { ...s, family: 'daily70', daily70Chassis: ch, gear };
    },
    getRearWheelKind: () => 'twin',
    getSummaryParts: (s) => {
      const cLabel =
        s.daily70Chassis === 'kisa'
          ? 'Kısa şasi (3750)'
          : s.daily70Chassis === 'orta'
            ? 'Orta şasi (4350)'
            : 'Uzun şasi (4750)';
      return ['7 ton kamyon (Daily 70C)', cLabel, s.gear === 'otomatik' ? 'Otomatik' : 'Manuel'];
    },
  },

  eurocargo: {
    id: 'eurocargo',
    title: 'Eurocargo',
    subtitle: '10–16 ton • Orta ağır kamyon',
    dimensions: [
      {
        key: 'eurocargoCab',
        label: 'Kabin',
        isVisible: () => true,
        getOptions: () => [
          { value: 'yataksiz', label: 'Yataksız kabin', subLabel: 'MLC kısa kabin' },
          { value: 'yatakli', label: 'Yataklı kabin', subLabel: 'MLL uzun yol kabini' },
        ],
        isOptionAllowed: (_s, val) => (VALID_EUROCARGO_CABS as readonly string[]).includes(val),
      },
      {
        key: 'eurocargoBodyId',
        label: 'Kasa boyu',
        isVisible: () => true,
        getOptions: (s) =>
          getEurocargoBodiesForCab(s.eurocargoCab).map((b) => ({
            value: b.id,
            label: b.shortLabel,
            subLabel: `${b.bodyLengthLabel} • ${b.wheelbaseMm} mm`,
          })),
        isOptionAllowed: (s, val) =>
          getEurocargoBodiesForCab(s.eurocargoCab).some((b) => b.id === val),
      },
      {
        key: 'gear',
        label: 'Vites',
        isVisible: () => true,
        getOptions: () => [
          { value: 'manuel', label: 'Manuel' },
          { value: 'otomatik', label: 'Otomatik (ZF TraXon)', subLabel: '+220.000 TL opsiyon' },
        ],
        isOptionAllowed: (_s, val) => (VALID_GEARS as readonly string[]).includes(val),
      },
    ],
    isSelectionValid: (s) => {
      if (s.family !== 'eurocargo') return false;
      if (!VALID_EUROCARGO_CABS.includes(s.eurocargoCab)) return false;
      if (!getEurocargoBodiesForCab(s.eurocargoCab).some((b) => b.id === s.eurocargoBodyId)) {
        return false;
      }
      if (!VALID_GEARS.includes(s.gear)) return false;
      return true;
    },
    normalizeSelection: (s) => {
      const cab: EurocargoCab = VALID_EUROCARGO_CABS.includes(s.eurocargoCab)
        ? s.eurocargoCab
        : 'yataksiz';
      const bodies = getEurocargoBodiesForCab(cab);
      const bodyId = bodies.some((b) => b.id === s.eurocargoBodyId)
        ? s.eurocargoBodyId
        : (bodies[0]?.id ?? DEFAULT_YATAKSIZ_BODY_ID);
      const gear: GearChoice = VALID_GEARS.includes(s.gear) ? s.gear : 'manuel';
      return { ...s, family: 'eurocargo', eurocargoCab: cab, eurocargoBodyId: bodyId, gear };
    },
    getRearWheelKind: () => 'twin',
    getSummaryParts: (s) => {
      const bodyOpt = EUROCARGO_BODY_OPTIONS.find((b) => b.id === s.eurocargoBodyId);
      return [
        'Eurocargo',
        s.eurocargoCab === 'yatakli' ? 'Yataklı kabin' : 'Yataksız kabin',
        bodyOpt?.bodyLengthLabel ?? '',
        s.gear === 'otomatik' ? 'ZF TraXon Otomatik' : 'Manuel',
      ].filter(Boolean);
    },
  },

  sway: {
    id: 'sway',
    title: 'S-Way çekici',
    subtitle: '500–580 BG • Yataklı yüksek tavan',
    dimensions: [
      {
        key: 'swayPackageId',
        label: 'Paket & motor',
        isVisible: () => true,
        getOptions: () =>
          SWAY_PACKAGE_OPTIONS.map((p) => ({
            value: p.id,
            label: p.label,
            subLabel: p.allowShortChassis ? 'Kısa / Uzun şasi' : 'Yalnızca uzun şasi',
          })),
        isOptionAllowed: (_s, val) => SWAY_PACKAGE_OPTIONS.some((p) => p.id === val),
      },
      {
        key: 'swayChassis',
        label: 'Şasi',
        isVisible: () => true,
        getOptions: () => [
          { value: 'kisa', label: 'Kısa şasi', subLabel: '3650 mm' },
          { value: 'uzun', label: 'Uzun şasi', subLabel: '3800 mm' },
        ],
        isOptionAllowed: (s, val) => {
          if (!(VALID_SWAY_CHASSIS as readonly string[]).includes(val)) return false;
          const pkg = getSWayPackageById(s.swayPackageId);
          if (!pkg) return false;
          if (!pkg.allowShortChassis && val === 'kisa') return false;
          return true;
        },
      },
      {
        key: 'swayTrailer',
        label: 'Dorse görünümü',
        isVisible: () => true,
        getOptions: () => [
          { value: 'dorsesiz', label: 'Dorsesiz (çekici)' },
          { value: 'dorseli', label: 'Dorseli (13.60 m treyler)' },
        ],
        isOptionAllowed: (_s, val) => (VALID_SWAY_TRAILERS as readonly string[]).includes(val),
      },
      {
        key: 'gear',
        label: 'Vites / Şanzıman',
        isVisible: () => true,
        getOptions: () => [{ value: 'otomatik', label: 'Otomatik (ZF TraXon)', subLabel: '12 ileri otomatik' }],
        isOptionAllowed: (_s, val) => val === 'otomatik',
      },
    ],
    isSelectionValid: (s) => {
      if (s.family !== 'sway') return false;
      if (s.swayCab !== 'yatakli_yuksek_tavan') return false;
      const pkg = getSWayPackageById(s.swayPackageId);
      if (!pkg) return false;
      if (!VALID_SWAY_CHASSIS.includes(s.swayChassis)) return false;
      if (!pkg.allowShortChassis && s.swayChassis === 'kisa') return false;
      if (!VALID_SWAY_TRAILERS.includes(s.swayTrailer)) return false;
      if (s.gear !== 'otomatik') return false;
      return true;
    },
    normalizeSelection: (s) => {
      const pkg =
        getSWayPackageById(s.swayPackageId) ??
        getSWayPackageById('500_full_plus') ??
        SWAY_PACKAGE_OPTIONS[0];
      const rawCh: SWayChassis = VALID_SWAY_CHASSIS.includes(s.swayChassis)
        ? s.swayChassis
        : 'uzun';
      const ch: SWayChassis = !pkg.allowShortChassis && rawCh === 'kisa' ? 'uzun' : rawCh;
      const tr: SWayTrailerMode = VALID_SWAY_TRAILERS.includes(s.swayTrailer)
        ? s.swayTrailer
        : 'dorsesiz';
      return {
        ...s,
        family: 'sway',
        swayCab: 'yatakli_yuksek_tavan',
        swayPackageId: pkg.id,
        swayChassis: ch,
        swayTrailer: tr,
        gear: 'otomatik',
      };
    },
    getRearWheelKind: () => 'twin',
    getSummaryParts: (s) => {
      const pkg = getSWayPackageById(s.swayPackageId);
      return [
        'S-Way çekici',
        'Yataklı yüksek tavan',
        pkg?.label ?? s.swayPackageId,
        s.swayChassis === 'kisa' ? 'Kısa şasi' : 'Uzun şasi',
        s.swayTrailer === 'dorseli' ? 'Dorseli' : 'Dorsesiz (5. teker pleyt)',
        'ZF TraXon Otomatik',
      ];
    },
  },

  tway: {
    id: 'tway',
    title: 'Mikser & hafriyat',
    subtitle: 'T-Way • 10 & 12 teker şantiye',
    dimensions: [
      {
        key: 'twayBody',
        label: 'Üstyapı',
        isVisible: () => true,
        getOptions: () => [
          { value: 'damper', label: 'Damper (hafriyat)' },
          { value: 'mikser', label: 'Beton mikseri' },
        ],
        isOptionAllowed: (_s, val) => (VALID_TWAY_BODIES as readonly string[]).includes(val),
      },
      {
        key: 'twayWheels',
        label: 'Aks / teker',
        isVisible: () => true,
        getOptions: () => [
          { value: '12_teker', label: '12 teker (8x4)', subLabel: '32 ton kantar' },
          { value: '10_teker', label: '10 teker (6x4)', subLabel: '26 ton kantar' },
        ],
        isOptionAllowed: (_s, val) => (VALID_TWAY_WHEELS as readonly string[]).includes(val),
      },
      {
        key: 'gear',
        label: 'Vites / Şanzıman',
        isVisible: () => true,
        getOptions: () => [{ value: 'otomatik', label: 'Otomatik (ZF TraXon)', subLabel: '16 ileri şantiye tipi' }],
        isOptionAllowed: (_s, val) => val === 'otomatik',
      },
    ],
    isSelectionValid: (s) => {
      if (s.family !== 'tway') return false;
      if (!VALID_TWAY_BODIES.includes(s.twayBody)) return false;
      if (!VALID_TWAY_WHEELS.includes(s.twayWheels)) return false;
      if (s.gear !== 'otomatik') return false;
      return true;
    },
    normalizeSelection: (s) => {
      const body: TWayBodyKind = VALID_TWAY_BODIES.includes(s.twayBody) ? s.twayBody : 'damper';
      const wheels: TWayWheels = VALID_TWAY_WHEELS.includes(s.twayWheels)
        ? s.twayWheels
        : '12_teker';
      return {
        ...s,
        family: 'tway',
        twayBody: body,
        twayWheels: wheels,
        gear: 'otomatik',
      };
    },
    getRearWheelKind: () => 'twin',
    getSummaryParts: (s) => [
      'T-Way şantiye',
      s.twayBody === 'mikser' ? 'Beton mikseri' : 'Hafriyat damperi',
      s.twayWheels === '12_teker' ? '12 teker (8x4)' : '10 teker (6x4)',
      'ZF TraXon Otomatik',
    ],
  },
};

export const MODEL_FAMILY_ORDER: readonly ModelFamilyId[] = [
  'daily35_chassis',
  'daily35_van',
  'daily70',
  'eurocargo',
  'sway',
  'tway',
];

export function isConfiguratorSelectionValid(state: ConfiguratorSelection): boolean {
  const rule = VEHICLE_CONFIGURATOR_RULES[state.family];
  if (!rule) return false;
  return rule.isSelectionValid(state);
}

export function normalizeConfiguratorSelection(state: ConfiguratorSelection): ConfiguratorSelection {
  const family: ModelFamilyId = MODEL_FAMILY_ORDER.includes(state.family)
    ? state.family
    : 'daily35_chassis';
  return VEHICLE_CONFIGURATOR_RULES[family].normalizeSelection({ ...state, family });
}

export function applyConfiguratorChange(
  current: ConfiguratorSelection,
  patch: Partial<ConfiguratorSelection>
): ConfiguratorSelection {
  const merged: ConfiguratorSelection = { ...current, ...patch };
  return normalizeConfiguratorSelection(merged);
}

export function getSelectionSummaryText(state: ConfiguratorSelection): string {
  const normalized = normalizeConfiguratorSelection(state);
  return VEHICLE_CONFIGURATOR_RULES[normalized.family].getSummaryParts(normalized).join(', ');
}

export function getRearWheelKindForSelection(state: ConfiguratorSelection): RearWheelKind {
  const normalized = normalizeConfiguratorSelection(state);
  return VEHICLE_CONFIGURATOR_RULES[normalized.family].getRearWheelKind(normalized);
}

// ── ÇİZİMDEN BAĞIMSIZ SAF GEOMETRİ HESAPLAYICI (TÜM ARAÇLAR SOLA BAKAR, AYNI ÖLÇEK MANTIĞI) ──
const SWAY_PLUS_15_CM_OFFSET_PX = 18;

export function computeSketchGeometry(rawState: ConfiguratorSelection): SketchGeometry {
  const s = normalizeConfiguratorSelection(rawState);
  const groundY = 188;
  const rearWheelKind = getRearWheelKindForSelection(s);
  const isAutomatic = s.gear === 'otomatik';
  const hiddenPlus15: Plus15CmMarkerSpec = {
    visible: false,
    baselineAxleX: 0,
    actualAxleX: 0,
    deltaCm: 15,
    label: '+15 cm',
  };

  if (s.family === 'daily35_chassis') {
    const isDoubleCab = s.daily35Variant === 'cift_kabin';
    const cabX = 96;
    const cabWidth = isDoubleCab ? 156 : 112;
    const cabHeight = 96;
    const wbExtra = s.daily35Chassis === '3450' ? 0 : s.daily35Chassis === '3750' ? 38 : 78;
    const chassisStartX = cabX + cabWidth;
    const baseBed = isDoubleCab ? 150 : 192;
    const bodyLengthPx = baseBed + wbExtra;
    const chassisLengthPx = bodyLengthPx + 10;
    const frontAxleX = cabX + 42;
    const rearAxleX = chassisStartX + Math.round(bodyLengthPx * 0.66);

    return {
      family: s.family,
      cabStyle: isDoubleCab ? 'daily_double' : 'daily_single',
      bodyStyle: 'dropside_bed',
      cabX,
      cabWidth,
      cabHeight,
      roofRaisePx: 0,
      chassisStartX,
      chassisLengthPx,
      bodyStartX: chassisStartX + 4,
      bodyLengthPx,
      bodyHeightPx: 30,
      frontAxleXs: [frontAxleX],
      rearAxleXs: [rearAxleX],
      trailerAxleXs: [],
      wheelRadiusPx: 23,
      groundY,
      rearWheelKind,
      isAutomatic,
      plus15Cm: hiddenPlus15,
    };
  }

  if (s.family === 'daily35_van') {
    const cabX = 96;
    const cabWidth = 104;
    const cargoLengthPx = s.vanVolume === '12' ? 174 : 232;
    const roofRaisePx = s.vanVolume === '18' ? 18 : 0;
    const vanTotalHeight = 104 + roofRaisePx;
    const frontAxleX = cabX + 40;
    const rearAxleX = cabX + cabWidth + Math.round(cargoLengthPx * 0.66);

    return {
      family: s.family,
      cabStyle: 'daily_van',
      bodyStyle: 'integral_van',
      cabX,
      cabWidth,
      cabHeight: vanTotalHeight,
      roofRaisePx,
      chassisStartX: cabX + cabWidth,
      chassisLengthPx: cargoLengthPx,
      bodyStartX: cabX + cabWidth,
      bodyLengthPx: cargoLengthPx,
      bodyHeightPx: vanTotalHeight,
      frontAxleXs: [frontAxleX],
      rearAxleXs: [rearAxleX],
      trailerAxleXs: [],
      wheelRadiusPx: 23,
      groundY,
      rearWheelKind,
      isAutomatic: true,
      plus15Cm: hiddenPlus15,
    };
  }

  if (s.family === 'daily70') {
    const cabX = 92;
    const cabWidth = 116;
    const cabHeight = 100;
    const wbExtra = s.daily70Chassis === 'kisa' ? 14 : s.daily70Chassis === 'orta' ? 62 : 108;
    const chassisStartX = cabX + cabWidth;
    const bodyLengthPx = 212 + wbExtra;
    const chassisLengthPx = bodyLengthPx + 12;
    const frontAxleX = cabX + 44;
    const rearAxleX = chassisStartX + Math.round(bodyLengthPx * 0.67);

    return {
      family: s.family,
      cabStyle: 'daily_single',
      bodyStyle: 'dropside_bed',
      cabX,
      cabWidth,
      cabHeight,
      roofRaisePx: 0,
      chassisStartX,
      chassisLengthPx,
      bodyStartX: chassisStartX + 5,
      bodyLengthPx,
      bodyHeightPx: 34,
      frontAxleXs: [frontAxleX],
      rearAxleXs: [rearAxleX],
      trailerAxleXs: [],
      wheelRadiusPx: 24,
      groundY,
      rearWheelKind: 'twin',
      isAutomatic,
      plus15Cm: hiddenPlus15,
    };
  }

  if (s.family === 'eurocargo') {
    const isSleeper = s.eurocargoCab === 'yatakli';
    const cabX = 84;
    const cabWidth = isSleeper ? 124 : 98;
    const cabHeight = isSleeper ? 114 : 106;
    const bodyOpt = EUROCARGO_BODY_OPTIONS.find((b) => b.id === s.eurocargoBodyId);
    const cabBodies = getEurocargoBodiesForCab(s.eurocargoCab);
    const idxInCab = Math.max(0, cabBodies.findIndex((b) => b.id === bodyOpt?.id));

    const bodyLengthPx = isSleeper
      ? 282 + idxInCab * 38
      : 222 + idxInCab * 30;
    const chassisStartX = cabX + cabWidth;
    const chassisLengthPx = bodyLengthPx + 12;
    const frontAxleX = cabX + 44;
    const rearAxleX = chassisStartX + Math.round(bodyLengthPx * 0.66);

    return {
      family: s.family,
      cabStyle: isSleeper ? 'eurocargo_sleeper' : 'eurocargo_day',
      bodyStyle: 'cargo_box',
      cabX,
      cabWidth,
      cabHeight,
      roofRaisePx: isSleeper ? 8 : 0,
      chassisStartX,
      chassisLengthPx,
      bodyStartX: chassisStartX + 6,
      bodyLengthPx,
      bodyHeightPx: 98,
      frontAxleXs: [frontAxleX],
      rearAxleXs: [rearAxleX],
      trailerAxleXs: [],
      wheelRadiusPx: 25,
      groundY,
      rearWheelKind: 'twin',
      isAutomatic,
      plus15Cm: hiddenPlus15,
    };
  }

  if (s.family === 'sway') {
    // S-Way çekici: Yalnızca yataklı yüksek tavan kabin, otomatik vites.
    // 500 Full Plus ile 580 şasisi BİREBİR AYNIDIR ve ikisi de aynı şasi boyundaki 500 Full'den 15 cm uzundur.
    const cabX = 76;
    const cabWidth = 122;
    const cabHeight = 132;
    const chassisStartX = cabX + cabWidth;
    const frontAxleX = cabX + 48;

    const pkg = getSWayPackageById(s.swayPackageId);
    const baseChassisSpan = s.swayChassis === 'kisa' ? 128 : 158;
    const baselineRearAxleX = chassisStartX + baseChassisSpan - 32;

    const hasPlus15 = Boolean(pkg?.hasPlus15CmExtension);
    const extensionPx = hasPlus15 ? SWAY_PLUS_15_CM_OFFSET_PX : 0;

    const chassisLengthPx = baseChassisSpan + extensionPx;
    const actualRearAxleX = baselineRearAxleX + extensionPx;
    const withTrailer = s.swayTrailer === 'dorseli';

    const trailerStartX = chassisStartX + 22;
    const trailerLengthPx = 376;
    const trailerAxleXs = withTrailer
      ? [trailerStartX + 278, trailerStartX + 314, trailerStartX + 350]
      : [];

    return {
      family: s.family,
      cabStyle: 'sway_high_sleeper',
      bodyStyle: withTrailer ? 'tractor_with_trailer' : 'tractor_fifth_wheel',
      cabX,
      cabWidth,
      cabHeight,
      roofRaisePx: 18,
      chassisStartX,
      chassisLengthPx,
      bodyStartX: trailerStartX,
      bodyLengthPx: withTrailer ? trailerLengthPx : chassisLengthPx,
      bodyHeightPx: withTrailer ? 114 : 16,
      frontAxleXs: [frontAxleX],
      rearAxleXs: [actualRearAxleX],
      trailerAxleXs,
      wheelRadiusPx: 26,
      groundY,
      rearWheelKind: 'twin',
      isAutomatic: true,
      plus15Cm: {
        visible: hasPlus15,
        baselineAxleX: baselineRearAxleX,
        actualAxleX: actualRearAxleX,
        deltaCm: 15,
        label: '+15 cm',
      },
    };
  }

  // 6. T-Way Mikser & Hafriyat (10 / 12 teker)
  const is12Wheel = s.twayWheels === '12_teker';
  const cabX = 78;
  const cabWidth = 108;
  const cabHeight = 118;
  const chassisStartX = cabX + cabWidth;
  const chassisLengthPx = is12Wheel ? 286 : 244;
  const bodyLengthPx = chassisLengthPx - 12;
  const frontAxleXs = is12Wheel ? [cabX + 44, cabX + 108] : [cabX + 46];
  const tandemCenter = chassisStartX + chassisLengthPx - 64;
  const rearAxleXs = [tandemCenter - 28, tandemCenter + 28];

  return {
    family: 'tway',
    cabStyle: 'tway_construction',
    bodyStyle: s.twayBody === 'mikser' ? 'mixer_drum' : 'tipper_bed',
    cabX,
    cabWidth,
    cabHeight,
    roofRaisePx: 0,
    chassisStartX,
    chassisLengthPx,
    bodyStartX: chassisStartX + 8,
    bodyLengthPx,
    bodyHeightPx: s.twayBody === 'mikser' ? 92 : 76,
    frontAxleXs,
    rearAxleXs,
    trailerAxleXs: [],
    wheelRadiusPx: 26,
    groundY,
    rearWheelKind: 'twin',
    isAutomatic: true,
    plus15Cm: hiddenPlus15,
  };
}

// ── KATALOG FİYAT VERİSİ EŞLEŞTİRİCİ (VERİ UYDURMAZ, TEK DOĞRU KAYNAK IVECO_PRICING_CATALOG) ──
function isAutoTransString(transmission: string, id: string): boolean {
  const t = (transmission || '').toLowerCase();
  const lowId = (id || '').toLowerCase();
  return (
    t.includes('otomatik') ||
    t.includes('hi-matic') ||
    t.includes('hi-tronix') ||
    t.includes('traxon') ||
    lowId.includes('himatic') ||
    lowId.includes('-a8-')
  );
}

export function resolveCatalogMatch(
  rawState: ConfiguratorSelection,
  catalog: readonly CatalogVehicleItem[] = IVECO_PRICING_CATALOG
): ResolvedCatalogMatch {
  const s = normalizeConfiguratorSelection(rawState);

  if (s.family === 'daily35_chassis') {
    const matches = catalog.filter((v) => {
      if (v.segment !== 'Daily 35' || v.category.toLowerCase().includes('panelvan')) return false;
      const isDoubleCab = v.category.toLowerCase().includes('çift kabin') || v.id.includes('-dc-');
      const isTwin =
        !isDoubleCab &&
        (v.category.toLowerCase().includes('çift teker') || v.model.toLowerCase().includes('35 c'));
      const isSingle = !isDoubleCab && !isTwin;

      if (s.daily35Variant === 'cift_kabin' && !isDoubleCab) return false;
      if (s.daily35Variant === 'cift_teker' && !isTwin) return false;
      if (s.daily35Variant === 'tek_teker' && !isSingle) return false;

      if (String(v.wheelbase) !== s.daily35Chassis) return false;

      const isAuto = isAutoTransString(v.transmission, v.id);
      return s.gear === 'otomatik' ? isAuto : !isAuto;
    });

    if (matches.length === 0) {
      const summary = getSelectionSummaryText(s);
      return {
        vehicles: [],
        applyEurocargoAutoOption: false,
        eurocargoAutoExtraTl: 0,
        unpricedNotice: {
          title: `${summary} — Özel Sipariş Şasi Kombinasyonu`,
          description:
            'Bu şasi ve vites kombinasyonu hazır fiyat listesinde yer almamaktadır. Fabrika özel sipariş uygunluğu ve fiyat teklifi için satış sorumlumuza danışabilirsiniz.',
          whatsappMessage: `Merhaba Can Murat Bey, ${summary} kombinasyonu için özel sipariş uygunluğu ve güncel fiyat bilgisi alabilir miyim?`,
        },
      };
    }

    return {
      vehicles: matches,
      applyEurocargoAutoOption: false,
      eurocargoAutoExtraTl: 0,
      unpricedNotice: null,
    };
  }

  if (s.family === 'daily35_van') {
    const targetVolume = `${s.vanVolume} m³`;
    const matches = catalog.filter((v) => {
      if (v.segment !== 'Daily 35' || !v.category.toLowerCase().includes('panelvan')) return false;
      const volMatch =
        (v.bodyVolume || '').toLowerCase() === targetVolume ||
        v.category.toLowerCase().includes(targetVolume) ||
        v.model.toLowerCase().includes(targetVolume);
      if (!volMatch) return false;
      const isTwin =
        v.category.toLowerCase().includes('çift teker') || v.model.toLowerCase().includes('35 c');
      return s.vanWheel === 'twin' ? isTwin : !isTwin;
    });

    return {
      vehicles: matches,
      applyEurocargoAutoOption: false,
      eurocargoAutoExtraTl: 0,
      unpricedNotice: null,
    };
  }

  if (s.family === 'daily70') {
    const targetWb = s.daily70Chassis === 'kisa' ? 3750 : s.daily70Chassis === 'orta' ? 4350 : 4750;
    const matches = catalog.filter((v) => {
      if (v.segment !== 'Daily 70 C') return false;
      if (v.category.toLowerCase().includes('panelvan') || v.id.includes('-van-')) return false;
      if (v.wheelbase !== targetWb) return false;
      const isAuto = isAutoTransString(v.transmission, v.id);
      return s.gear === 'otomatik' ? isAuto : !isAuto;
    });

    return {
      vehicles: matches,
      applyEurocargoAutoOption: false,
      eurocargoAutoExtraTl: 0,
      unpricedNotice: null,
    };
  }

  if (s.family === 'eurocargo') {
    const matched = catalog.filter(
      (v) => v.segment === 'Eurocargo' && v.id === s.eurocargoBodyId
    );
    const extraTl =
      s.gear === 'otomatik' && matched[0]?.autoTransmissionCost
        ? matched[0].autoTransmissionCost
        : 0;
    return {
      vehicles: matched,
      applyEurocargoAutoOption: s.gear === 'otomatik',
      eurocargoAutoExtraTl: extraTl,
      unpricedNotice: null,
    };
  }

  if (s.family === 'sway') {
    const pkg = getSWayPackageById(s.swayPackageId);
    const matched =
      pkg?.catalogVehicleId != null
        ? catalog.filter((v) => v.id === pkg.catalogVehicleId)
        : [];

    if (matched.length === 0) {
      const summary = getSelectionSummaryText(s);
      return {
        vehicles: [],
        applyEurocargoAutoOption: false,
        eurocargoAutoExtraTl: 0,
        unpricedNotice: {
          title: `IVECO S-Way ${pkg?.label ?? '500 Full'} (${s.swayChassis === 'kisa' ? 'Kısa Şasi' : 'Uzun Şasi'})`,
          description:
            'Bu paket güncel liste verisinde ayrı hazır fiyat satırı olarak yer almamaktadır. Sipariş ve filo fiyatı için doğrudan satış sorumlumuzdan teklif alabilirsiniz.',
          whatsappMessage: `Merhaba Can Murat Bey, ${summary} çekici paketi için güncel Euro fiyatı ve teslim süresi alabilir miyim?`,
        },
      };
    }

    return {
      vehicles: matched,
      applyEurocargoAutoOption: false,
      eurocargoAutoExtraTl: 0,
      unpricedNotice: null,
    };
  }

  // 6. T-Way Mikser & Hafriyat
  const matches = catalog.filter((v) => {
    if (v.segment !== 'T-Way') return false;
    const catLower = v.category.toLowerCase();
    const modelLower = v.model.toLowerCase();
    const is12 = catLower.includes('12 teker') || modelLower.includes('8x4');
    const is10 = catLower.includes('10 teker') || modelLower.includes('6x4');
    const isMixer = catLower.includes('mikser') || modelLower.includes('mikser');
    const isDamper = catLower.includes('damper') || catLower.includes('hafriyat') || modelLower.includes('damper');

    if (s.twayWheels === '12_teker' && !is12) return false;
    if (s.twayWheels === '10_teker' && !is10) return false;
    if (s.twayBody === 'mikser' && !isMixer) return false;
    if (s.twayBody === 'damper' && !isDamper) return false;
    return true;
  });

  if (matches.length === 0) {
    const summary = getSelectionSummaryText(s);
    return {
      vehicles: [],
      applyEurocargoAutoOption: false,
      eurocargoAutoExtraTl: 0,
      unpricedNotice: {
        title: `IVECO T-Way ${s.twayWheels === '10_teker' ? '10 Teker (6x4)' : '12 Teker (8x4)'} ${s.twayBody === 'mikser' ? 'Beton Mikseri Şasisi' : 'Hafriyat Damperi'}`,
        description:
          'Bu şantiye konfigürasyonu proje bazlı özel sipariş kapsamındadır. Üstyapı ve şantiye filo fiyatı için satış sorumlumuzla görüşebilirsiniz.',
        whatsappMessage: `Merhaba Can Murat Bey, ${summary} için şantiye proje fiyatı ve teslim süresi alabilir miyim?`,
      },
    };
  }

  return {
    vehicles: matches,
    applyEurocargoAutoOption: false,
    eurocargoAutoExtraTl: 0,
    unpricedNotice: null,
  };
}
