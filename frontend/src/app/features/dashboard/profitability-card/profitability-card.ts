import { Component, computed, input, output, signal } from '@angular/core';
import {
  LucideBarChart3,
  LucideChevronRight,
  LucideDollarSign,
  LucidePercent,
  LucideRefreshCw,
  LucideTrendingUp,
} from '@lucide/angular';
import {
  OrderItem,
  ProductCatalogItem,
  PurchaseOrder,
  SaleRecord,
  ViewMode,
} from '../../../core/models/types';

export type PeriodOption = 'today' | 'yesterday' | 'week' | 'month';

@Component({
  selector: 'app-profitability-card',
  standalone: true,
  imports: [
    LucideTrendingUp,
    LucideDollarSign,
    LucidePercent,
    LucideRefreshCw,
    LucideChevronRight,
    LucideBarChart3,
  ],
  templateUrl: './profitability-card.html',
})
export class ProfitabilityCard {
  readonly todaySales = input<SaleRecord[]>([]);
  readonly historicalSales = input<SaleRecord[]>([]);
  readonly orders = input<OrderItem[]>([]);
  readonly purchaseOrders = input<PurchaseOrder[]>([]);
  readonly products = input<ProductCatalogItem[]>([]);

  /** When provided, the card uses these as the only dataset (external filter mode). */
  readonly filteredSales = input<SaleRecord[] | null>(null);
  readonly filteredOrders = input<OrderItem[] | null>(null);
  readonly filterLabel = input<string>('');

  readonly navigate = output<ViewMode>();

  protected readonly period = signal<PeriodOption>('today');

  protected readonly periodOptions: { id: PeriodOption; label: string }[] = [
    { id: 'today', label: 'Hoy' },
    { id: 'yesterday', label: 'Ayer' },
    { id: 'week', label: '7 Días' },
    { id: 'month', label: 'Mes' },
  ];

  protected readonly usesExternalFilter = computed(
    () => this.filteredSales() !== null || this.filteredOrders() !== null,
  );

  protected readonly metrics = computed(() => {
    const todaySales = this.todaySales();
    const historicalSales = this.historicalSales();
    const orders = this.orders();
    const purchaseOrders = this.purchaseOrders();
    const period = this.period();
    const filteredSales = this.filteredSales();
    const filteredOrders = this.filteredOrders();

    const computeSalesStats = (sales: SaleRecord[]) =>
      sales
        .filter((s) => s.status !== 'Reembolsado')
        .reduce(
          (acc, s) => {
            const unitPrice = s.unitPrice ?? (s.quantity > 0 ? s.total / s.quantity : s.total);
            const basePrice = s.baseUnitPrice ?? unitPrice;
            const costUnit = s.costUnitPrice ?? 0;
            const costTotal = costUnit * s.quantity;
            const variantImpact = (unitPrice - basePrice) * s.quantity;
            const paidRatio = s.paymentStatus === 'Pagado' ? 1
              : s.paymentStatus === 'Parcial' && s.amountPaid ? s.amountPaid / s.total
              : 0;
            return {
              revenue: acc.revenue + s.total,
              cost: acc.cost + costTotal,
              variantImpact: acc.variantImpact + variantImpact,
              paidRevenue: acc.paidRevenue + s.total * paidRatio,
              paidCost: acc.paidCost + costTotal * paidRatio,
            };
          },
          { revenue: 0, cost: 0, variantImpact: 0, paidRevenue: 0, paidCost: 0 },
        );

    const todayStats = computeSalesStats(todaySales);
    const historicalStats = computeSalesStats(historicalSales);

    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayIso = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoIso = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, '0')}-${String(weekAgo.getDate()).padStart(2, '0')}`;
    const monthStartIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

    const computeOrderStats = (filtered: OrderItem[]) => {
      const paid = filtered.filter(
        (o) => o.status === 'COMPLETED' || o.paymentStatus === 'Pagado',
      );
      const paidTotal = paid.reduce(
        (sum, o) => sum + (o.totalAmount ?? 0), 0,
      );
      const paidCost = paid.reduce((sum, o) => {
        const amt = o.totalAmount ?? 0;
        const prof = o.totalProfit ?? 0;
        return sum + Math.max(0, amt - prof);
      }, 0);
      const pendingTotal = filtered
        .filter(
          (o) =>
            o.status !== 'COMPLETED' &&
            o.status !== 'CANCELLED' &&
            o.paymentStatus !== 'Pagado',
        )
        .reduce((sum, o) => sum + (o.totalAmount ?? 0), 0);
      return { paidTotal, paidCost, pendingTotal };
    };

    let revenue = 0;
    let costOfGoods = 0;
    let priceVariantImpact = 0;
    let paidRevenue = 0;

    if (filteredSales !== null || filteredOrders !== null) {
      const fSales = filteredSales ?? [];
      const fOrders = filteredOrders ?? [];
      const fSalesStats = computeSalesStats(fSales);
      const fOrderStats = computeOrderStats(fOrders);
      revenue = fSalesStats.revenue + fOrderStats.paidTotal;
      costOfGoods = fSalesStats.cost + fOrderStats.paidCost;
      priceVariantImpact = fSalesStats.variantImpact;
      paidRevenue = fSalesStats.paidRevenue + fOrderStats.paidTotal;
    } else if (period === 'today') {
      const todayOrders = orders.filter((o) => o.date === todayIso);
      const oStats = computeOrderStats(todayOrders);
      revenue = todayStats.revenue + oStats.paidTotal;
      costOfGoods = todayStats.cost + oStats.paidCost;
      priceVariantImpact = todayStats.variantImpact;
      paidRevenue = todayStats.paidRevenue + oStats.paidTotal;
    } else if (period === 'yesterday') {
      const yesterdaySales = historicalSales.filter(s => s.date === yesterdayIso);
      const yStats = computeSalesStats(yesterdaySales);
      const yesterdayOrders = orders.filter((o) => o.date === yesterdayIso);
      const oStats = computeOrderStats(yesterdayOrders);
      revenue = yStats.revenue + oStats.paidTotal;
      costOfGoods = yStats.cost + oStats.paidCost;
      priceVariantImpact = yStats.variantImpact;
      paidRevenue = yStats.paidRevenue + oStats.paidTotal;
    } else if (period === 'week') {
      const weekOrders = orders.filter((o) => o.date >= weekAgoIso);
      const oStats = computeOrderStats(weekOrders);
      revenue = todayStats.revenue + historicalStats.revenue + oStats.paidTotal;
      costOfGoods = todayStats.cost + historicalStats.cost + oStats.paidCost;
      priceVariantImpact = todayStats.variantImpact + historicalStats.variantImpact;
      paidRevenue = todayStats.paidRevenue + historicalStats.paidRevenue + oStats.paidTotal;
    } else {
      const monthOrders = orders.filter((o) => o.date >= monthStartIso);
      const oStats = computeOrderStats(monthOrders);
      revenue = todayStats.revenue + historicalStats.revenue + oStats.paidTotal;
      costOfGoods = todayStats.cost + historicalStats.cost + oStats.paidCost;
      priceVariantImpact = todayStats.variantImpact + historicalStats.variantImpact;
      paidRevenue = todayStats.paidRevenue + historicalStats.paidRevenue + oStats.paidTotal;
    }

    const netProfit = Math.max(0, revenue - costOfGoods);
    const paidRatio = revenue > 0 ? Math.min(1, paidRevenue / revenue) : 0;
    const collectedProfit = Math.round(netProfit * paidRatio);
    const pendingProfit = netProfit - collectedProfit;
    const marginPct = revenue > 0 ? (netProfit / revenue) * 100 : 0;
    const costPct = revenue > 0 ? Math.min(100, (costOfGoods / revenue) * 100) : 0;
    const profitBarPct = revenue > 0 ? Math.max(0, 100 - costPct) : 0;

    const counterRevenue = filteredSales !== null || filteredOrders !== null
      ? computeSalesStats(filteredSales ?? []).revenue
      : period === 'today'
        ? todayStats.revenue
        : period === 'yesterday'
          ? computeSalesStats(historicalSales.filter(s => s.date === yesterdayIso)).revenue
          : todayStats.revenue + historicalStats.revenue;
    const counterShare =
      revenue > 0
        ? Math.round((counterRevenue / revenue) * 100)
        : 0;
    const ordersShare = revenue > 0 ? 100 - counterShare : 0;

    const products = this.products();
    const productPriceMap = new Map<string, number>();
    const productPriceById = new Map<number, number>();
    for (const p of products) {
      productPriceMap.set(p.name, p.purchasePrice ?? p.unitPrice);
      productPriceById.set(Number(p.id), p.purchasePrice ?? p.unitPrice);
    }
    const salesForRestock = filteredSales !== null
      ? (filteredSales ?? [])
      : period === 'today'
        ? todaySales
        : period === 'yesterday'
          ? historicalSales.filter(s => s.date === yesterdayIso)
          : [...todaySales, ...historicalSales];
    const salesReplacementCost = salesForRestock
      .filter((s) => s.status !== 'Reembolsado')
      .reduce((sum, s) => {
        const currentCost = productPriceMap.get(s.product) ?? s.costUnitPrice ?? 0;
        return sum + currentCost * s.quantity;
      }, 0);

    const ordersForRestock = filteredOrders !== null
      ? (filteredOrders ?? [])
      : period === 'today'
        ? orders.filter(o => o.date === todayIso)
        : period === 'yesterday'
          ? orders.filter(o => o.date === yesterdayIso)
          : period === 'week'
            ? orders.filter(o => o.date >= weekAgoIso)
            : orders.filter(o => o.date >= monthStartIso);
    const ordersReplacementCost = ordersForRestock
      .filter(o => o.status !== 'CANCELLED')
      .reduce((sum, o) => {
        if (o.items && o.items.length > 0) {
          return sum + o.items.reduce((s, i) => {
            const cost = productPriceById.get(i.productId) ?? i.costUnitPrice ?? Math.round(i.unitPrice * 0.6);
            return s + cost * i.quantity;
          }, 0);
        }
        const amt = o.totalAmount ?? 0;
        const prof = o.totalProfit ?? 0;
        return sum + Math.max(0, amt - prof);
      }, 0);

    const replacementCost = salesReplacementCost + ordersReplacementCost;

    const salesForTop = filteredSales !== null
      ? (filteredSales ?? [])
      : period === 'today'
        ? todaySales
        : period === 'yesterday'
          ? historicalSales.filter(s => s.date === yesterdayIso)
          : [...todaySales, ...historicalSales];
    const productTotals = new Map<string, number>();
    for (const s of salesForTop.filter((s) => s.status !== 'Reembolsado')) {
      productTotals.set(s.product, (productTotals.get(s.product) ?? 0) + s.total);
    }
    const topProducts = [...productTotals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name, total]) => ({ name, total }));

    return {
      revenue,
      costOfGoods,
      netProfit,
      collectedProfit,
      pendingProfit,
      marginPct,
      costPct,
      profitBarPct,
      priceVariantImpact,
      replacementCost,
      counterShare,
      ordersShare,
      topProducts,
    };
  });

  protected readonly isHealthyMargin = computed(() => this.metrics().marginPct >= 25);
  protected readonly absVariantImpact = computed(() =>
    Math.abs(Math.round(this.metrics().priceVariantImpact)).toLocaleString('es-CO'),
  );

  protected formatCurrency(value: number): string {
    return `$${Math.round(value).toLocaleString('es-CO', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }
}
