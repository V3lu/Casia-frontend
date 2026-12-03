import { ProductDto } from 'Shared/Models/inventory.models';

export interface InventoryForecast {
  stockoutDays: number | null;
  reorderQuantity: number | null;
  projectedStockAtHorizon: number | null;
  daysUntilExpiry: number | null;
  expiryExposureUnits: number;
  isStockoutRisk: boolean;
}

export function calculateInventoryForecast(
  product: Pick<ProductDto, 'expiryDate' | 'stockQuantity'>,
  averageDailyDemand: number | null,
  leadTimeDays: number,
  targetCoverDays: number,
  proposedOrderQuantity = 0,
  asOfDate = new Date(),
): InventoryForecast {
  const stock = Math.max(0, Number.isFinite(Number(product.stockQuantity)) ? Number(product.stockQuantity) : 0);
  const planningDays = Math.max(1, leadTimeDays + targetCoverDays);
  const hasDemand = averageDailyDemand !== null && Number.isFinite(averageDailyDemand) && averageDailyDemand >= 0;
  const demand = hasDemand ? averageDailyDemand : 0;
  const stockoutDays = demand > 0 ? stock / demand : null;
  const daysUntilExpiry = getDaysUntilExpiry(product.expiryDate, asOfDate);

  return {
    stockoutDays,
    reorderQuantity: hasDemand ? Math.max(0, Math.ceil(demand * planningDays - stock)) : null,
    projectedStockAtHorizon: hasDemand
      ? stock + Math.max(0, proposedOrderQuantity) - demand * planningDays
      : null,
    daysUntilExpiry,
    expiryExposureUnits: daysUntilExpiry !== null && daysUntilExpiry <= planningDays ? stock : 0,
    isStockoutRisk: stockoutDays !== null && stockoutDays <= leadTimeDays,
  };
}

function getDaysUntilExpiry(expiryDate: string, asOfDate: Date): number | null {
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) {
    return null;
  }

  const dayInMilliseconds = 24 * 60 * 60 * 1000;
  const expiryDay = Date.UTC(expiry.getUTCFullYear(), expiry.getUTCMonth(), expiry.getUTCDate());
  const currentDay = Date.UTC(asOfDate.getUTCFullYear(), asOfDate.getUTCMonth(), asOfDate.getUTCDate());

  return Math.ceil((expiryDay - currentDay) / dayInMilliseconds);
}
