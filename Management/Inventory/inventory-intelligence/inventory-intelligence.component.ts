import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToolbarModule } from 'primeng/toolbar';
import { ProductDto } from 'Shared/Models/inventory.models';
import { InventoryAPIConnectorService } from 'Shared/Services/inventory-apiconnector.service';
import { calculateInventoryForecast, InventoryForecast } from './inventory-forecast';

interface ForecastRow extends InventoryForecast {
  product: ProductDto;
  averageDailyDemand: number | null;
  proposedOrderQuantity: number;
}

const DEMO_DAILY_DEMAND_RATES = [0.6, 1.2, 2.4, 0.8, 1.8];

@Component({
  selector: 'app-inventory-intelligence',
  imports: [ToolbarModule, CardModule, ButtonModule, InputTextModule, TableModule, TagModule, DecimalPipe],
  templateUrl: './inventory-intelligence.component.html',
  styleUrl: './inventory-intelligence.component.scss',
})
export class InventoryIntelligenceComponent implements OnInit {
  private readonly inventoryApiConnector = inject(InventoryAPIConnectorService);

  readonly isLoading = signal(true);
  readonly hasError = signal(false);
  readonly products = signal<ProductDto[]>([]);
  readonly demandRates = signal<Record<string, number | null>>({});
  readonly proposedOrders = signal<Record<string, number>>({});
  readonly inputErrors = signal<Record<string, string>>({});
  readonly searchTerm = signal('');
  readonly leadTimeDays = signal(3);
  readonly targetCoverDays = signal(14);
  readonly planningError = signal('');

  readonly planningDays = computed(() => this.leadTimeDays() + this.targetCoverDays());
  readonly forecastRows = computed<ForecastRow[]>(() =>
    this.products().map((product, index) => {
      const averageDailyDemand = this.demandRates()[product.id] ?? null;
      const proposedOrderQuantity = this.proposedOrders()[product.id] ?? 0;

      return {
        product,
        averageDailyDemand,
        proposedOrderQuantity,
        ...calculateInventoryForecast(
          product,
          averageDailyDemand,
          this.leadTimeDays(),
          this.targetCoverDays(),
          proposedOrderQuantity,
        ),
      };
    }),
  );
  readonly filteredRows = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    if (!term) {
      return this.forecastRows();
    }

    return this.forecastRows().filter(({ product }) =>
      product.name.toLowerCase().includes(term) ||
      (product.categoryName ?? '').toLowerCase().includes(term) ||
      product.categoryId.toLowerCase().includes(term),
    );
  });
  readonly stockoutRiskCount = computed(() => this.forecastRows().filter((row) => row.isStockoutRisk).length);
  readonly reorderCount = computed(() => this.forecastRows().filter((row) => (row.reorderQuantity ?? 0) > 0).length);
  readonly expiryExposureUnits = computed(() =>
    this.forecastRows().reduce((total, row) => total + row.expiryExposureUnits, 0),
  );

  ngOnInit(): void {
    this.loadProducts();
  }

  loadProducts(): void {
    this.isLoading.set(true);
    this.hasError.set(false);
    this.inventoryApiConnector.getAllProducts().subscribe({
      next: (products) => {
        this.products.set(products);
        this.isLoading.set(false);
      },
      error: () => {
        this.hasError.set(true);
        this.isLoading.set(false);
      },
    });
  }

  setSearchTerm(value: string): void {
    this.searchTerm.set(value);
  }

  setDemandRate(productId: string, value: string): void {
    if (!value.trim()) {
      this.demandRates.update((rates) => ({ ...rates, [productId]: null }));
      this.clearInputError(productId);
      return;
    }

    const rate = Number(value);
    if (!Number.isFinite(rate) || rate < 0) {
      this.setInputError(productId, 'Enter a non-negative daily demand.');
      return;
    }

    this.demandRates.update((rates) => ({ ...rates, [productId]: rate }));
    this.clearInputError(productId);
  }

  setProposedOrder(productId: string, value: string): void {
    const quantity = value.trim() ? Number(value) : 0;
    if (!Number.isInteger(quantity) || quantity < 0) {
      this.setInputError(productId, 'Enter a non-negative whole number of units.');
      return;
    }

    this.proposedOrders.update((orders) => ({ ...orders, [productId]: quantity }));
    this.clearInputError(productId);
  }

  setPlanningDays(field: 'leadTimeDays' | 'targetCoverDays', value: string): void {
    const days = Number(value);
    if (!Number.isInteger(days) || days < 1) {
      this.planningError.set('Enter a whole number of days greater than zero.');
      return;
    }

    this[field].set(days);
    this.planningError.set('');
  }

  loadDemoAssumptions(): void {
    const rates = this.products().reduce<Record<string, number>>((assumptions, product, index) => {
      assumptions[product.id] = DEMO_DAILY_DEMAND_RATES[index % DEMO_DAILY_DEMAND_RATES.length];
      return assumptions;
    }, {});
    this.demandRates.set(rates);
    this.proposedOrders.set({});
    this.inputErrors.set({});
  }

  clearAssumptions(): void {
    this.demandRates.set({});
    this.proposedOrders.set({});
    this.inputErrors.set({});
    this.leadTimeDays.set(3);
    this.targetCoverDays.set(14);
    this.planningError.set('');
  }

  applySuggestedOrder(row: ForecastRow): void {
    if (row.reorderQuantity === null) {
      return;
    }

    this.proposedOrders.update((orders) => ({ ...orders, [row.product.id]: row.reorderQuantity ?? 0 }));
    this.clearInputError(row.product.id);
  }

  formatStockout(row: ForecastRow): string {
    if (row.averageDailyDemand === null) {
      return 'Enter demand';
    }

    return row.stockoutDays === null ? 'No stockout predicted' : `${row.stockoutDays.toFixed(1)} days`;
  }

  formatExpiry(row: ForecastRow): string {
    if (row.daysUntilExpiry === null) {
      return 'Unknown';
    }

    if (row.daysUntilExpiry <= 0) {
      return 'Expired';
    }

    return `${row.daysUntilExpiry} days`;
  }

  private setInputError(productId: string, message: string): void {
    this.inputErrors.update((errors) => ({ ...errors, [productId]: message }));
  }

  private clearInputError(productId: string): void {
    this.inputErrors.update((errors) => {
      const { [productId]: _removed, ...remaining } = errors;
      return remaining;
    });
  }
}
