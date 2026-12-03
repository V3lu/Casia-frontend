import { calculateInventoryForecast } from './inventory-forecast';

describe('calculateInventoryForecast', () => {
  const asOfDate = new Date('2026-03-01T00:00:00Z');

  it('leaves demand-based estimates unavailable until a demand assumption is entered', () => {
    const forecast = calculateInventoryForecast(
      { stockQuantity: 12, expiryDate: '2026-03-05' },
      null,
      3,
      7,
      0,
      asOfDate,
    );

    expect(forecast.stockoutDays).toBeNull();
    expect(forecast.reorderQuantity).toBeNull();
    expect(forecast.projectedStockAtHorizon).toBeNull();
    expect(forecast.expiryExposureUnits).toBe(12);
  });

  it('calculates the reorder recommendation, stockout risk, and proposed-order scenario', () => {
    const forecast = calculateInventoryForecast(
      { stockQuantity: 10, expiryDate: '2027-01-01' },
      4,
      3,
      7,
      30,
      asOfDate,
    );

    expect(forecast.stockoutDays).toBe(2.5);
    expect(forecast.isStockoutRisk).toBe(true);
    expect(forecast.reorderQuantity).toBe(30);
    expect(forecast.projectedStockAtHorizon).toBe(0);
  });

  it('ignores malformed expiry dates and does not recommend orders for zero demand', () => {
    const forecast = calculateInventoryForecast(
      { stockQuantity: 8, expiryDate: 'not-a-date' },
      0,
      3,
      7,
      0,
      asOfDate,
    );

    expect(forecast.daysUntilExpiry).toBeNull();
    expect(forecast.expiryExposureUnits).toBe(0);
    expect(forecast.reorderQuantity).toBe(0);
    expect(forecast.isStockoutRisk).toBe(false);
  });
});
