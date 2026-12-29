export interface CatalogVehicleItem {
  id: string;
  segment: string;
  category: string;
  model: string;
  engine: string;
  power: string;
  transmission: string;
  wheelbase: number;
  bodyLength?: string;
  bodyVolume?: string;
  tonnage: string;
  year: string;
  campaignPrice?: number;
  cashDiscount?: number;
  cashPrice?: number;
  eurPrice?: number;
  isCustomPrice?: boolean;
  customPricePrompt?: string;
  currency: 'TRY' | 'EUR';
  otvRate: number;
  kdvRate: number;
  autoTransmissionCost?: number;
  finderKey?: string;
}

export interface CalculatedPricingResult {
  currency: 'TRY' | 'EUR';
  isCustomPrice?: boolean;
  customPricePrompt?: string;
  eurPrice?: number;
  eurExchangeRate?: number;
  tryEquivalent?: number;
  basePrice: number | null;
  discount?: number;
  finalPrice: number | null;
  paymentType?: 'campaign' | 'cash';
  isCash?: boolean;
  hasAutoTransmission?: boolean;
}

export const IVECO_PRICING_CATALOG: CatalogVehicleItem[];

export function calculatePricing(
  vehicle: CatalogVehicleItem,
  paymentType?: 'campaign' | 'cash',
  options?: { hasAutoTransmission?: boolean; eurExchangeRate?: number }
): CalculatedPricingResult | null;

export function getVehicleSticker(
  vehicleOrKey: CatalogVehicleItem | string
): { src: string; label: string } | null;
