import { Component, computed, input, output } from '@angular/core';
import {
  LucideChevronRight,
  LucideClock,
  LucideFileText,
  LucideLandmark,
  LucidePackage,
  LucideWallet,
} from '@lucide/angular';
import {
  OrderItem,
  ProductCatalogItem,
  PurchaseOrder,
  SaleRecord,
  ViewMode,
} from '../../../core/models/types';

@Component({
  selector: 'app-available-capital-card',
  standalone: true,
  imports: [
    LucideWallet,
    LucideLandmark,
    LucideClock,
    LucidePackage,
    LucideFileText,
    LucideChevronRight,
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

  protected readonly metrics = computed(() => {
    const todaySales = this.todaySales();
    const historicalSales = this.historicalSales();
    const orders = this.orders();
    const purchaseOrders = this.purchaseOrders();
    const products = this.products();

    const allSales = [...todaySales, ...historicalSales]
      .filter((s) => s.status !== 'Pendiente' && s.status !== 'Reembolsado');

    const collectedSales = allSales.reduce((sum, s) => {
      const cost = s.total - (s.profit ?? 0);
      if (s.paymentStatus === 'Pagado') return sum + cost;
      if (s.paymentStatus === 'Parcial' && s.amountPaid) {
        const paidRatio = s.amountPaid / s.total;
        return sum + cost * paidRatio;
      }
      return sum;
    }, 0);

    const salesReceivable = allSales
      .filter((s) => s.paymentStatus === 'Debe' || s.paymentStatus === 'Parcial')
      .reduce((sum, s) => sum + (s.amountDue ?? s.total), 0);

    const collectedOrders = orders
      .filter((o) => o.status === 'COMPLETED' || o.paymentStatus === 'Pagado')
      .reduce((sum, o) => sum + (o.totalAmount ?? o.units * 400) - (o.totalProfit ?? 0), 0);

    const ordersReceivable = orders
      .filter(
        (o) =>
          o.status !== 'COMPLETED' &&
          o.status !== 'CANCELLED' &&
          o.paymentStatus !== 'Pagado',
      )
      .reduce((sum, o) => sum + (o.totalAmount ?? o.units * 400), 0);

    const accountsReceivable = salesReceivable + ordersReceivable;

    const committedPOs = purchaseOrders
      .filter((po) => po.status === 'Disponible')
      .reduce((sum, po) => sum + po.total, 0);

    const inventoryValue = products.reduce(
      (sum, p) => sum + p.stock * (p.purchasePrice || p.unitPrice),
      0,
    );

    const cashInHand = collectedSales + collectedOrders;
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
        ? { label: 'Bien de Dinero', tone: 'cyan' as const }
        : availableCapital >= 30000
          ? { label: 'Dinero Justo', tone: 'amber' as const }
          : { label: 'Dinero Apretado', tone: 'rose' as const };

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

  protected formatCurrency(value: number): string {
    return `$${Math.round(value).toLocaleString('es-CO', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }
}
