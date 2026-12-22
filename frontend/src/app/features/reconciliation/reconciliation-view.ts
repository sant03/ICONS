import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCalculator,
  LucideCalendar,
  LucideCheckCircle,
  LucideCreditCard,
  LucideDollarSign,
  LucideDownload,
  LucideHistory,
  LucideLock,
  LucideSearch,
  LucideShoppingBag,
  LucideTriangleAlert,
  LucideTrendingUp,
  LucideWallet,
  LucideArrowUp,
  LucideX,
} from '@lucide/angular';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';
import { CustomDatePickerComponent } from '../../shared/ui/custom-datepicker/custom-datepicker';
import { forkJoin } from 'rxjs';

function localIsoDate(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
import {
  SalesApi,
  SaleResponse,
  OrdersApi,
  CustomerOrderResponse,
  DailyClosesApi,
  DailyCloseResponse,
  CreateDailyCloseRequest,
} from '../../core/api';
import { AuthService } from '../../core/auth/auth.service';
import { BusinessLineService } from '../../core/services/business-line.service';
import { AppStore } from '../../core/state/app-store';
import {
  EMPTY_FINANCIAL_SNAPSHOT,
  FinancialOverviewService,
  FinancialSnapshot,
} from '../../core/services/financial-overview.service';
import { ProfitabilityCard } from '../dashboard/profitability-card/profitability-card';

interface UnifiedIncomeRow {
  id: string;
  reference: string;
  source: 'Venta' | 'Pedido';
  client: string;
  detail: string;
  date: string;
  isPaid: boolean;
  statusLabel: string;
  amountDue: number;
  amount: number;
  profit: number;
  profitMargin: number;
  isToday: boolean;
  isThisWeek: boolean;
}

@Component({
  selector: 'app-reconciliation-view',
  imports: [
    FormsModule,
    DecimalPipe,
    NgTemplateOutlet,
    LucideArrowLeft,
    LucideCalculator,
    LucideCalendar,
    LucideCheckCircle,
    LucideCreditCard,
    LucideDollarSign,
    LucideDownload,
    LucideHistory,
    LucideLock,
    LucideSearch,
    LucideShoppingBag,
    LucideTriangleAlert,
    LucideTrendingUp,
    LucideWallet,
    LucideArrowUp,
    LucideX,
    SwipeDismissDirective,
    CustomDatePickerComponent,
    ProfitabilityCard,
  ],
  host: { class: 'flex-1 min-h-0 flex flex-col overflow-hidden' },
  templateUrl: './reconciliation-view.html',
})
export class ReconciliationView implements OnInit {
  protected readonly store = inject(AppStore);
  private readonly financialOverview = inject(FinancialOverviewService);
  private readonly router = inject(Router);
  private readonly salesApi = inject(SalesApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly dailyClosesApi = inject(DailyClosesApi);
  private readonly auth = inject(AuthService);
  private readonly blService = inject(BusinessLineService);
  private readonly todayStr = localIsoDate(new Date());

  protected readonly viewScroll = viewChild<ElementRef<HTMLElement>>('viewScroll');
  protected readonly showScrollTop = signal(false);

  protected onViewScroll(event: Event): void {
    this.showScrollTop.set((event.target as HTMLElement).scrollTop > 500);
  }

  protected scrollToTop(): void {
    this.viewScroll()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
  }

  private initialized = false;

  constructor() {
    effect(() => {
      this.blService.activeBusinessLineId();
      if (this.initialized) {
        this.fetchData();
      }
    });
  }

  protected readonly canView = computed(() =>
    this.auth.currentUser()?.permissions?.includes('RECONCILIATION_VIEW') ?? false
  );

  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly sales = signal<SaleResponse[]>([]);
  protected readonly orders = signal<CustomerOrderResponse[]>([]);
  protected readonly financialSnapshot = signal<FinancialSnapshot>(EMPTY_FINANCIAL_SNAPSHOT);

  protected readonly period = signal<'daily' | 'weekly' | 'all'>('daily');
  protected readonly sourceFilter = signal<'all' | 'Venta' | 'Pedido' | 'pending'>('all');
  protected readonly searchTerm = signal('');
  protected readonly filterFrom = signal('');
  protected readonly filterTo = signal('');
  protected readonly isDateFiltered = computed(() => this.filterFrom() !== '' || this.filterTo() !== '');

  protected readonly cashCounted = signal('');
  protected readonly bankTransfers = signal('');
  protected readonly minorExpenses = signal('0');
  protected readonly closingNotes = signal('');
  protected readonly closedHistory = signal<DailyCloseResponse[]>([]);
  protected readonly todayClosed = signal(false);
  protected readonly justClosed = signal(false);
  protected readonly isClosing = signal(false);

  protected readonly isArqueoDrawerOpen = signal(false);
  protected readonly isArqueoDrawerReady = signal(false);
  protected readonly isHistoryDrawerOpen = signal(false);
  protected readonly isHistoryDrawerReady = signal(false);

  protected readonly unifiedRows = computed<UnifiedIncomeRow[]>(() => {
    const today = localIsoDate(new Date());
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = localIsoDate(weekAgo);

    // Fallback de rentabilidad desde el snapshot (calcula costo por producto cuando el backend no lo trae)
    const snapshotOrderProfit = new Map<string, { profit: number; profitMargin: number }>();
    for (const o of this.financialSnapshot().orders) {
      const profit = o.totalProfit ?? 0;
      const profitMargin = o.profitMargin ?? (o.totalAmount && o.totalAmount > 0
        ? Math.round((profit / o.totalAmount) * 1000) / 10
        : 0);
      snapshotOrderProfit.set(String(o.id), { profit, profitMargin });
      if (o.orderNumber) snapshotOrderProfit.set(o.orderNumber, { profit, profitMargin });
    }

    const saleRows: UnifiedIncomeRow[] = this.sales()
      .filter(s => s.status !== 'CANCELLED')
      .map(s => {
        const cost = s.totalCost ?? 0;
        const profit = s.profit ?? (s.total - cost);
        const profitMargin = s.profitMargin ?? (s.total > 0 ? Math.round((profit / s.total) * 1000) / 10 : 0);
        return {
          id: `sale-${s.id}`,
          reference: `#VT-${s.code}`,
          source: 'Venta' as const,
          client: s.customerName,
          detail: s.items.map(i => `${i.productName} (${i.quantity})`).join(', ') || 'Venta directa',
          date: s.date,
          isPaid: s.paymentStatus === 'PAGADO',
          statusLabel: s.paymentStatus === 'PAGADO' ? 'Pagado' : s.paymentStatus === 'PARCIAL' ? 'Parcial' : 'Pendiente',
          amountDue: s.amountDue ?? (s.paymentStatus === 'PAGADO' ? 0 : s.total),
          amount: s.total,
          profit,
          profitMargin,
          isToday: s.date === today,
          isThisWeek: s.date >= weekAgoStr,
        };
      });

    const orderRows: UnifiedIncomeRow[] = this.orders()
      .filter(o => o.status !== 'CANCELLED')
      .map(o => {
        const snap = snapshotOrderProfit.get(String(o.id)) ?? snapshotOrderProfit.get(o.code);
        // El backend puede devolver profit=0 en pedidos antiguos no recalculados; usar snapshot como respaldo.
        const backendProfit = o.profit ?? 0;
        const backendMargin = o.profitMargin ?? 0;
        const useSnapshot = (backendProfit === 0 && backendMargin === 0 && (snap?.profit ?? 0) !== 0);
        const profit = useSnapshot ? (snap?.profit ?? 0) : backendProfit;
        const profitMargin = useSnapshot
          ? (snap?.profitMargin ?? 0)
          : (o.profitMargin ?? (o.totalAmount > 0 ? Math.round((profit / o.totalAmount) * 1000) / 10 : 0));
        return {
          id: `order-${o.id}`,
          reference: o.code,
          source: 'Pedido' as const,
          client: o.customerName,
          detail: `${o.totalUnits} unidades`,
          date: o.date,
          isPaid: o.status === 'COMPLETED' || o.paymentStatus === 'Pagado',
          statusLabel: o.paymentStatus || o.status,
          amountDue: o.amountDue ?? (o.paymentStatus === 'Pagado' || o.status === 'COMPLETED' ? 0 : o.totalAmount),
          amount: o.totalAmount,
          profit,
          profitMargin,
          isToday: o.date === today,
          isThisWeek: o.date >= weekAgoStr,
        };
      });

    return [...saleRows, ...orderRows].sort((a, b) => b.date.localeCompare(a.date));
  });

  protected readonly periodRows = computed(() => {
    const rows = this.unifiedRows();
    if (this.isDateFiltered()) return rows;
    const p = this.period();
    if (p === 'daily') return rows.filter(r => r.isToday);
    if (p === 'weekly') return rows.filter(r => r.isThisWeek);
    return rows;
  });

  protected readonly salesTotal = computed(() =>
    this.periodRows().filter(r => r.source === 'Venta' && r.isPaid).reduce((sum, r) => sum + r.amount, 0)
  );
  protected readonly ordersPaidTotal = computed(() =>
    this.periodRows().filter(r => r.source === 'Pedido' && r.isPaid).reduce((sum, r) => sum + r.amount, 0)
  );
  protected readonly pendingTotal = computed(() =>
    this.periodRows().filter(r => !r.isPaid).reduce((sum, r) => sum + r.amountDue, 0)
  );
  protected readonly expectedTotal = computed(() => this.salesTotal() + this.ordersPaidTotal());

  protected readonly numericCash = computed(() => parseFloat(this.cashCounted()) || 0);
  protected readonly numericBank = computed(() => parseFloat(this.bankTransfers()) || 0);
  protected readonly numericExpenses = computed(() => parseFloat(this.minorExpenses()) || 0);
  protected readonly reportedTotal = computed(() => this.numericCash() + this.numericBank() - this.numericExpenses());
  protected readonly hasCountInput = computed(() => this.cashCounted() !== '' || this.bankTransfers() !== '');
  protected readonly difference = computed(() => this.reportedTotal() - this.expectedTotal());

  protected readonly visibleRows = computed(() => {
    const filter = this.sourceFilter();
    const q = this.searchTerm().toLowerCase();
    return this.periodRows().filter(r => {
      const matchesSource =
        filter === 'all' ||
        (filter === 'pending' ? !r.isPaid : r.source === filter);
      const matchesSearch =
        !q ||
        r.reference.toLowerCase().includes(q) ||
        r.client.toLowerCase().includes(q) ||
        r.detail.toLowerCase().includes(q);
      return matchesSource && matchesSearch;
    });
  });

  protected readonly filteredCardSales = computed(() => {
    const snap = this.financialSnapshot();
    const all = [...snap.todaySales, ...snap.historicalSales];
    const allowed = new Set(this.visibleRows().filter(r => r.source === 'Venta').map(r => r.id.replace('sale-', '')));
    const source = this.sourceFilter();
    if (source === 'Pedido') return [];
    return all.filter(s => allowed.has(String(s.backendId)));
  });

  protected readonly filteredCardOrders = computed(() => {
    const orders = this.financialSnapshot().orders;
    const visibleOrderRefs = new Set(this.visibleRows().filter(r => r.source === 'Pedido').map(r => r.reference));
    const source = this.sourceFilter();
    if (source === 'Venta') return [];
    return orders.filter(o => visibleOrderRefs.has(o.id) || visibleOrderRefs.has(o.orderNumber));
  });

  protected readonly cardFilterLabel = computed(() => {
    const parts: string[] = [];
    if (this.isDateFiltered()) {
      const from = this.filterFrom();
      const to = this.filterTo();
      parts.push(from && to ? `${from} a ${to}` : (from ? `Desde ${from}` : `Hasta ${to}`));
    } else {
      parts.push(this.periodLabels[this.period()] ?? this.period());
    }
    const src = this.sourceFilter();
    if (src === 'Venta') parts.push('solo ventas');
    if (src === 'Pedido') parts.push('solo pedidos');
    if (src === 'pending') parts.push('solo por cobrar');
    const q = this.searchTerm().trim();
    if (q) parts.push(`búsqueda: "${q}"`);
    return `Filtrado por: ${parts.join(' · ')}`;
  });

  protected readonly salesCount = computed(() => this.periodRows().filter(r => r.source === 'Venta').length);
  protected readonly ordersPaidCount = computed(() => this.periodRows().filter(r => r.source === 'Pedido' && r.isPaid).length);
  protected readonly pendingCount = computed(() => this.periodRows().filter(r => !r.isPaid).length);

  protected readonly periodLabels: Record<string, string> = {
    daily: 'Cierre del Día',
    weekly: 'Cierre Semanal (7 días)',
    all: 'Historial Completo',
  };

  ngOnInit(): void {
    if (!this.canView()) {
      this.router.navigate(['/sales']);
      return;
    }
    this.fetchData();
    this.initialized = true;
  }

  protected fetchData(): void {
    this.loading.set(true);
    this.error.set('');

    const from = this.filterFrom() || undefined;
    const to = this.filterTo() || undefined;

    forkJoin({
      sales: this.salesApi.list({ size: 500, from, to }),
      orders: this.ordersApi.list({ size: 500, from, to }),
      exists: this.dailyClosesApi.existsByDate(this.todayStr),
      history: this.dailyClosesApi.list({ size: 50, from, to }),
      financial: this.financialOverview.loadSnapshot(),
    }).subscribe({
      next: ({ sales, orders, exists, history, financial }) => {
        this.sales.set(sales.content);
        this.orders.set(orders.content);
        this.todayClosed.set(exists.closed);
        this.closedHistory.set(history.content);
        this.financialSnapshot.set(financial);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.detail ?? 'Error al cargar datos');
        this.loading.set(false);
      },
    });
  }

  protected setPeriod(p: 'daily' | 'weekly' | 'all'): void {
    this.period.set(p);
  }

  protected setSourceFilter(f: 'all' | 'Venta' | 'Pedido' | 'pending'): void {
    this.sourceFilter.set(f);
  }

  protected clearFilters(): void {
    this.sourceFilter.set('all');
    this.searchTerm.set('');
  }

  protected applyDateFilter(): void {
    this.fetchData();
  }

  protected clearDateFilter(): void {
    this.filterFrom.set('');
    this.filterTo.set('');
    this.fetchData();
  }

  protected autofillExpected(): void {
    const expected = this.expectedTotal();
    this.cashCounted.set(String(Math.round(expected * 0.6)));
    this.bankTransfers.set(String(expected - Math.round(expected * 0.6)));
    this.minorExpenses.set('0');
  }

  protected openArqueoDrawer(): void {
    this.closeHistoryDrawer();
    const needsReady = !this.isArqueoDrawerReady();
    this.isArqueoDrawerReady.set(true);
    if (needsReady) {
      requestAnimationFrame(() => this.isArqueoDrawerOpen.set(true));
    } else {
      this.isArqueoDrawerOpen.set(true);
    }
  }

  protected closeArqueoDrawer(): void {
    this.isArqueoDrawerOpen.set(false);
  }

  protected openHistoryDrawer(): void {
    this.closeArqueoDrawer();
    const needsReady = !this.isHistoryDrawerReady();
    this.isHistoryDrawerReady.set(true);
    if (needsReady) {
      requestAnimationFrame(() => this.isHistoryDrawerOpen.set(true));
    } else {
      this.isHistoryDrawerOpen.set(true);
    }
  }

  protected closeHistoryDrawer(): void {
    this.isHistoryDrawerOpen.set(false);
  }

  protected closeArqueo(): void {
    if (this.isClosing() || this.todayClosed()) return;
    this.isClosing.set(true);

    const body: CreateDailyCloseRequest = {
      closeDate: this.todayStr,
      periodType: this.period().toUpperCase(),
      periodLabel: this.periodLabels[this.period()],
      expectedSales: this.salesTotal(),
      expectedOrders: this.ordersPaidTotal(),
      expectedTotal: this.expectedTotal(),
      pendingTotal: this.pendingTotal(),
      cashCounted: this.numericCash(),
      bankTransfers: this.numericBank(),
      minorExpenses: this.numericExpenses(),
      reportedTotal: this.hasCountInput() ? this.reportedTotal() : this.expectedTotal(),
      difference: this.hasCountInput() ? this.difference() : 0,
      notes: this.closingNotes().trim() || undefined,
    };

    this.dailyClosesApi.create(body).subscribe({
      next: (created) => {
        this.closedHistory.update(prev => [created, ...prev]);
        this.todayClosed.set(true);
        this.closingNotes.set('');
        this.cashCounted.set('');
        this.bankTransfers.set('');
        this.minorExpenses.set('0');
        this.isClosing.set(false);
        this.justClosed.set(true);
        setTimeout(() => this.justClosed.set(false), 3500);
      },
      error: (err) => {
        this.isClosing.set(false);
        if (err.status === 409) {
          this.todayClosed.set(true);
          this.error.set('Ya existe un cierre registrado para hoy.');
          setTimeout(() => this.error.set(''), 4000);
        } else {
          this.error.set(err?.error?.detail ?? 'Error al registrar el cierre');
          setTimeout(() => this.error.set(''), 4000);
        }
      },
    });
  }

  protected exportCsv(): void {
    const header = 'Referencia,Origen,Cliente,Detalle,Fecha,Estado,Monto,Rentabilidad,Margen %\n';
    const body = this.visibleRows()
      .map(r => `${r.reference},${r.source},"${r.client}","${r.detail}",${r.date},${r.statusLabel},${r.amount},${r.profit},${r.profitMargin}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `historial_${this.period()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected downloadPdf(): void {
    const rows = this.visibleRows();
    if (rows.length === 0) return;

    const periodLabel = this.periodLabels[this.period()];

    const badge = (r: UnifiedIncomeRow) => {
      if (r.isPaid) {
        return '<span style="display:inline-block;padding:2px 8px;border-radius:20px;font-size:9px;font-weight:700;background:#d1fae5;color:#059669">Pagado</span>';
      }
      return `<span style="display:inline-block;padding:2px 8px;border-radius:20px;font-size:9px;font-weight:700;background:#fef3c7;color:#d97706">${r.statusLabel}</span>`;
    };

    const sourceBadge = (r: UnifiedIncomeRow) => {
      const bg = r.source === 'Venta' ? '#ecfeff' : '#eef2ff';
      const color = r.source === 'Venta' ? '#06b6d4' : '#6366f1';
      return `<span style="display:inline-block;padding:2px 8px;border-radius:20px;font-size:9px;font-weight:700;background:${bg};color:${color}">${r.source}</span>`;
    };

    const tableRows = rows.map((r) => `
      <tr>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;font-family:monospace;font-weight:700;color:#06b6d4">${r.reference}<br><span style="font-weight:400;color:#9ca3af;font-size:9px">${r.date}</span></td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:center">${sourceBadge(r)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#1f2937"><strong>${r.client}</strong><br><span style="color:#6b7280;font-size:9px">${r.detail}</span></td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:center">${badge(r)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:right;font-family:monospace;font-weight:700;color:#1f2937">${this.formatMoney(r.amount)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:right;font-family:monospace;font-weight:700;color:${r.profit >= 0 ? '#059669' : '#e11d48'}">${r.profit >= 0 ? '+' : '-'}${this.formatMoney(Math.abs(r.profit))}<br><span style="font-weight:500;color:#6b7280;font-size:9px">${r.profitMargin.toFixed(1)}%</span></td>
      </tr>
    `).join('');

    const thStyle = 'padding:6px 8px;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;border-bottom:2px solid #e5e7eb';

    const diff = this.hasCountInput() ? this.difference() : null;
    const arqueoSection = this.hasCountInput() ? `
      <div style="margin-top:20px;padding:14px 16px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px">
        <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:#9ca3af;margin-bottom:10px">Arqueo de Caja</div>
        <div style="display:flex;gap:16px;font-size:11px;margin-bottom:6px">
          <span style="color:#6b7280">Efectivo Contado:</span>
          <span style="font-family:monospace;font-weight:700;color:#1f2937">${this.formatMoney(this.numericCash())}</span>
        </div>
        <div style="display:flex;gap:16px;font-size:11px;margin-bottom:6px">
          <span style="color:#6b7280">Transferencias / Datáfono:</span>
          <span style="font-family:monospace;font-weight:700;color:#1f2937">${this.formatMoney(this.numericBank())}</span>
        </div>
        <div style="display:flex;gap:16px;font-size:11px;margin-bottom:6px">
          <span style="color:#6b7280">Gastos Menores:</span>
          <span style="font-family:monospace;font-weight:700;color:#1f2937">-${this.formatMoney(this.numericExpenses())}</span>
        </div>
        <div style="border-top:1px solid #e5e7eb;margin-top:8px;padding-top:8px;display:flex;gap:16px;font-size:11px">
          <span style="font-weight:700;color:#1f2937">Total Reportado:</span>
          <span style="font-family:monospace;font-weight:800;color:#06b6d4">${this.formatMoney(this.reportedTotal())}</span>
        </div>
        <div style="display:flex;gap:16px;font-size:11px;margin-top:4px">
          <span style="font-weight:700;color:#1f2937">Diferencia:</span>
          <span style="font-family:monospace;font-weight:800;color:${diff === 0 ? '#059669' : diff! > 0 ? '#06b6d4' : '#e11d48'}">${diff === 0 ? '$0 (Cuadrado)' : diff! > 0 ? '+' + this.formatMoney(diff!) + ' (Sobrante)' : '-' + this.formatMoney(-diff!) + ' (Faltante)'}</span>
        </div>
      </div>
    ` : '';

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Historial — ${periodLabel}</title>
<style>
  @page { size: letter; margin: 16mm 14mm; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Segoe UI',system-ui,-apple-system,sans-serif; color:#1f2937; background:#fff; }
</style>
</head><body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:14px;border-bottom:2px solid #06b6d4;margin-bottom:18px">
    <div>
      <div style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#06b6d4">ICONS<span style="display:block;font-size:10px;font-weight:500;color:#6b7280;letter-spacing:1px;text-transform:uppercase;margin-top:2px">Sistema de Gestión</span></div>
    </div>
    <div style="text-align:right">
      <h1 style="font-size:14px;font-weight:700;color:#111827;margin-bottom:2px">Historial de Ventas y Pedidos</h1>
      <div style="font-size:10px;color:#6b7280;font-family:monospace;margin-top:4px">${periodLabel}</div>
    </div>
  </div>

  <div style="display:flex;gap:12px;margin-bottom:18px">
    <div style="flex:1;padding:10px 14px;background:#f0fdfa;border:1px solid #ccfbf1;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Ingresos Conciliados</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#059669">${this.formatMoney(this.expectedTotal())}</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Ventas Directas</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#06b6d4">${this.formatMoney(this.salesTotal())}</div>
      <div style="font-size:9px;color:#06b6d4;font-weight:600;margin-top:2px">${this.salesCount()} ventas</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Pedidos Cobrados</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#6366f1">${this.formatMoney(this.ordersPaidTotal())}</div>
      <div style="font-size:9px;color:#6366f1;font-weight:600;margin-top:2px">${this.ordersPaidCount()} pedidos</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:${this.pendingTotal() > 0 ? '#fef3c7' : '#d1fae5'};border:1px solid ${this.pendingTotal() > 0 ? '#fde68a' : '#a7f3d0'};border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Pendiente por Cobrar</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:${this.pendingTotal() > 0 ? '#d97706' : '#059669'}">${this.formatMoney(this.pendingTotal())}</div>
      <div style="font-size:9px;color:#6b7280;font-weight:600;margin-top:2px">${this.pendingCount()} pendientes</div>
    </div>
  </div>

  ${this.buildProfitabilitySectionHtml()}

  <div style="margin-bottom:6px;font-size:11px;font-weight:700;color:#1f2937">Movimientos <span style="font-weight:500;color:#06b6d4;font-size:10px">(${rows.length} registros)</span></div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px">
    <thead><tr>
      <th style="${thStyle};text-align:left">Referencia</th>
      <th style="${thStyle};text-align:center">Origen</th>
      <th style="${thStyle};text-align:left">Cliente & Detalle</th>
      <th style="${thStyle};text-align:center">Estado</th>
      <th style="${thStyle};text-align:right">Monto</th>
      <th style="${thStyle};text-align:right">Rentabilidad</th>
    </tr></thead>
    <tbody>${tableRows}</tbody>
  </table>

  ${arqueoSection}

  <div style="margin-top:24px;text-align:center;font-size:9px;color:#9ca3af;border-top:1px dashed #d1d5db;padding-top:10px">
    Documento generado por ICONS · ${new Date().toLocaleDateString('es-CO')} ${new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
  </div>
</body></html>`;

    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.addEventListener('afterprint', () => win.close());
    setTimeout(() => win.print(), 300);
  }

  private buildProfitabilitySectionHtml(): string {
    const sales = this.filteredCardSales();
    const orders = this.filteredCardOrders();
    const products = this.financialSnapshot().products;

    const productPriceMap = new Map<string, number>();
    for (const p of products) {
      productPriceMap.set(p.name, p.purchasePrice ?? p.unitPrice);
    }

    const salesRevenue = sales.filter(s => s.status !== 'Reembolsado')
      .reduce((sum, s) => sum + s.total, 0);
    const salesCost = sales.filter(s => s.status !== 'Reembolsado')
      .reduce((sum, s) => {
        const cost = s.costUnitPrice ?? 0;
        return sum + cost * s.quantity;
      }, 0);

    const paidOrders = orders.filter(o => o.status === 'COMPLETED' || o.paymentStatus === 'Pagado');
    const ordersRevenue = paidOrders.reduce((sum, o) => sum + (o.totalAmount ?? 0), 0);
    const ordersCost = paidOrders.reduce((sum, o) => {
      const amt = o.totalAmount ?? 0;
      const prof = o.totalProfit ?? 0;
      return sum + Math.max(0, amt - prof);
    }, 0);

    const revenue = salesRevenue + ordersRevenue;
    const costOfGoods = salesCost + ordersCost;
    const netProfit = Math.max(0, revenue - costOfGoods);
    const marginPct = revenue > 0 ? ((netProfit / revenue) * 100).toFixed(1) : '0.0';

    const productPriceById = new Map<number, number>();
    for (const p of products) {
      productPriceById.set(Number(p.id), p.purchasePrice ?? p.unitPrice);
    }

    const salesReplacementCost = sales.filter(s => s.status !== 'Reembolsado')
      .reduce((sum, s) => {
        const cost = productPriceMap.get(s.product) ?? s.costUnitPrice ?? 0;
        return sum + cost * s.quantity;
      }, 0);

    const ordersReplacementCost = orders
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

    const costPct = revenue > 0 ? Math.min(100, (costOfGoods / revenue) * 100) : 0;
    const profitPct = Math.max(0, 100 - costPct);

    return `
    <div style="padding:14px 16px;background:#f0fdfa;border:1px solid #ccfbf1;border-radius:8px;margin-bottom:18px">
      <div style="font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:#059669;margin-bottom:12px">Ganancias del Negocio</div>
      <div style="display:flex;gap:12px;margin-bottom:12px">
        <div style="flex:1;padding:8px 12px;background:#fff;border:1px solid #d1fae5;border-radius:6px">
          <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Ganancia</div>
          <div style="font-size:16px;font-weight:800;font-family:monospace;color:#059669">${this.formatMoney(netProfit)}</div>
        </div>
        <div style="flex:1;padding:8px 12px;background:#fff;border:1px solid #d1fae5;border-radius:6px">
          <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Margen</div>
          <div style="font-size:16px;font-weight:800;font-family:monospace;color:#1f2937">${marginPct}%</div>
        </div>
        <div style="flex:1;padding:8px 12px;background:#fff;border:1px solid #d1fae5;border-radius:6px">
          <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Costo de Reposición</div>
          <div style="font-size:16px;font-weight:800;font-family:monospace;color:#dc2626">${this.formatMoney(replacementCost)}</div>
        </div>
      </div>
      <div style="font-size:9px;font-weight:600;color:#6b7280;margin-bottom:4px">Desglose de Ventas (${this.formatMoney(revenue)})<span style="float:right;color:#059669;font-weight:700">${profitPct.toFixed(0)}% ganancia</span></div>
      <div style="display:flex;height:10px;border-radius:6px;overflow:hidden;border:1px solid #e5e7eb">
        <div style="width:${profitPct}%;background:#059669"></div>
        <div style="width:${costPct}%;background:#06b6d4"></div>
      </div>
      <div style="display:flex;gap:16px;margin-top:6px;font-size:9px">
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#059669;margin-right:4px"></span>Ganancia: ${this.formatMoney(netProfit)}</span>
        <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#06b6d4;margin-right:4px"></span>Costo productos: ${this.formatMoney(costOfGoods)}</span>
      </div>
    </div>`;
  }

  protected goBack(): void {
    void this.router.navigate(['/sales']);
  }

  protected formatMoney(value: number): string {
    return '$' + Math.round(value).toLocaleString('es-CO');
  }
}
