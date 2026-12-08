import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideCheck,
  LucideChevronRight,
  LucideClock,
  LucideFileText,
  LucideLandmark,
  LucidePackage,
  LucideSlidersHorizontal,
  LucideWallet,
} from '@lucide/angular';
import {
  OrderItem,
  ProductCatalogItem,
  PurchaseOrder,
  SaleRecord,
  ViewMode,
} from '../../../core/models/types';

const RESERVE_STORAGE_KEY = 'icons_dashboard_base_reserve';

@Component({
  selector: 'app-available-capital-card',
  standalone: true,
  imports: [
    FormsModule,
    LucideWallet,
    LucideLandmark,
    LucideClock,
    LucidePackage,
    LucideFileText,
    LucideChevronRight,
    LucideSlidersHorizontal,
    LucideCheck,
  ],
  templateUrl: './available-capital-card.html',
})
export class AvailableCapitalCard {
  readonly todaySales = input<SaleRecord[]>([]);
  readonly historicalSales = input<SaleRecord[]>([]);
  readonly orders = input<OrderItem[]>([]);
  readonly purchaseOrders = input<PurchaseOrder[]>([]);
  readonly products = input<ProductCatalogItem[]>([]);

  readonly navigate = output<ViewMode>();

  protected readonly baseReserve = signal<number>(this.loadSavedReserve());
  protected readonly isEditingReserve = signal(false);
  protected readonly reserveDraft = signal(String(this.baseReserve()));

  protected readonly metrics = computed(() => {
    const baseReserve = this.baseReserve();
    const todaySales = this.todaySales();
    const historicalSales = this.historicalSales();
    const orders = this.orders();
    const purchaseOrders = this.purchaseOrders();
    const products = this.products();

    const collectedSales = [...todaySales, ...historicalSales]
      .filter((s) => s.status !== 'Pendiente' && s.status !== 'Reembolsado')
      .reduce((sum, s) => sum + s.total, 0);

    const collectedOrders = orders
      .filter((o) => o.status === 'COMPLETED' || o.paymentStatus === 'Pagado')
      .reduce((sum, o) => sum + (o.totalAmount ?? o.units * 400), 0);

    const accountsReceivable = orders
      .filter(
        (o) =>
          o.status !== 'COMPLETED' &&
          o.status !== 'CANCELLED' &&
          o.paymentStatus !== 'Pagado',
      )
      .reduce((sum, o) => sum + (o.totalAmount ?? o.units * 400), 0);

    const committedPOs = purchaseOrders
      .filter((po) => po.status === 'Disponible')
      .reduce((sum, po) => sum + po.total, 0);

    const inventoryValue = products.reduce(
      (sum, p) => sum + p.stock * p.unitPrice,
      0,
    );

    const cashInHand = baseReserve + collectedSales + collectedOrders;
    const availableCapital = cashInHand - committedPOs;
    const totalWorkingCapital = Math.max(
      1,
      Math.max(0, availableCapital) + accountsReceivable + inventoryValue,
    );

    const liquidPct = Math.max(
      0,
      Math.min(100, (Math.max(0, availableCapital) / totalWorkingCapital) * 100),
    );
    const receivablePct = Math.max(
      0,
      Math.min(100 - liquidPct, (accountsReceivable / totalWorkingCapital) * 100),
    );
    const inventoryPct = Math.max(0, 100 - liquidPct - receivablePct);

    const liquidityStatus =
      availableCapital >= 100000
        ? { label: 'Liquidez Óptima', tone: 'cyan' as const }
        : availableCapital >= 30000
          ? { label: 'Liquidez Moderada', tone: 'amber' as const }
          : { label: 'Liquidez Ajustada', tone: 'rose' as const };

    return {
      cashInHand,
      committedPOs,
      availableCapital,
      accountsReceivable,
      inventoryValue,
      totalWorkingCapital,
      liquidPct,
      receivablePct,
      inventoryPct,
      liquidityStatus,
      pendingPOCount: purchaseOrders.filter((po) => po.status === 'Disponible').length,
    };
  });

  protected readonly badgeClasses = computed(() => {
    const tone = this.metrics().liquidityStatus.tone;
    if (tone === 'cyan') return 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20';
    if (tone === 'amber') return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
    return 'bg-rose-500/10 text-rose-500 border-rose-500/20';
  });

  protected startEditReserve(): void {
    this.reserveDraft.set(String(this.baseReserve()));
    this.isEditingReserve.set(true);
  }

  protected handleSaveReserve(): void {
    const parsed = parseFloat(this.reserveDraft());
    if (!Number.isNaN(parsed) && parsed >= 0) {
      this.baseReserve.set(parsed);
      this.saveReserve(parsed);
    } else {
      this.reserveDraft.set(String(this.baseReserve()));
    }
    this.isEditingReserve.set(false);
  }

  protected formatCurrency(value: number): string {
    return `$${Math.round(value).toLocaleString('es-CO', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }

  private loadSavedReserve(): number {
    try {
      const raw = localStorage.getItem(RESERVE_STORAGE_KEY);
      if (raw != null) {
        const parsed = parseFloat(raw);
        if (!Number.isNaN(parsed) && parsed >= 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return 180000;
  }

  private saveReserve(value: number): void {
    try {
      localStorage.setItem(RESERVE_STORAGE_KEY, String(value));
    } catch {
      // ignore storage errors
    }
  }
}
