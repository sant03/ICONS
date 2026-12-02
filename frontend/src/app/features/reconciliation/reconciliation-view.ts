import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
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
  LucideX,
} from '@lucide/angular';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';
import { forkJoin } from 'rxjs';
import {
  SalesApi,
  SaleResponse,
  OrdersApi,
  CustomerOrderResponse,
} from '../../core/api';

interface UnifiedIncomeRow {
  id: string;
  reference: string;
  source: 'Venta' | 'Pedido';
  client: string;
  detail: string;
  date: string;
  isPaid: boolean;
  statusLabel: string;
  amount: number;
  isToday: boolean;
  isThisWeek: boolean;
}

interface ClosedAuditRecord {
  id: string;
  closedAt: string;
  periodLabel: string;
  expectedAmount: number;
  countedAmount: number;
  difference: number;
  notes: string;
  responsible: string;
}

@Component({
  selector: 'app-reconciliation-view',
  imports: [
    FormsModule,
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
    LucideX,
    SwipeDismissDirective,
  ],
  host: { class: 'flex-1 min-h-0 flex flex-col overflow-hidden' },
  templateUrl: './reconciliation-view.html',
})
export class ReconciliationView implements OnInit {
  private readonly router = inject(Router);
  private readonly salesApi = inject(SalesApi);
  private readonly ordersApi = inject(OrdersApi);

  protected readonly loading = signal(true);
  protected readonly error = signal('');

  protected readonly sales = signal<SaleResponse[]>([]);
  protected readonly orders = signal<CustomerOrderResponse[]>([]);

  protected readonly period = signal<'daily' | 'weekly' | 'all'>('daily');
  protected readonly sourceFilter = signal<'all' | 'Venta' | 'Pedido' | 'pending'>('all');
  protected readonly searchTerm = signal('');

  protected readonly cashCounted = signal('');
  protected readonly bankTransfers = signal('');
  protected readonly minorExpenses = signal('0');
  protected readonly closingNotes = signal('');
  protected readonly closedHistory = signal<ClosedAuditRecord[]>([]);
  protected readonly justClosed = signal(false);
  protected readonly isClosing = signal(false);

  protected readonly isArqueoDrawerOpen = signal(false);
  protected readonly isArqueoDrawerReady = signal(false);
  protected readonly isHistoryDrawerOpen = signal(false);
  protected readonly isHistoryDrawerReady = signal(false);

  protected readonly unifiedRows = computed<UnifiedIncomeRow[]>(() => {
    const today = new Date().toISOString().slice(0, 10);
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekAgoStr = weekAgo.toISOString().slice(0, 10);

    const saleRows: UnifiedIncomeRow[] = this.sales()
      .filter(s => s.status !== 'CANCELLED')
      .map(s => ({
        id: `sale-${s.id}`,
        reference: `#VT-${s.code}`,
        source: 'Venta' as const,
        client: s.customerName,
        detail: s.items.map(i => `${i.productName} (${i.quantity})`).join(', ') || 'Venta directa',
        date: s.date,
        isPaid: s.paymentStatus === 'PAID',
        statusLabel: s.paymentStatus === 'PAID' ? 'Pagado' : s.paymentStatus === 'PARTIAL' ? 'Parcial' : 'Pendiente',
        amount: s.total,
        isToday: s.date === today,
        isThisWeek: s.date >= weekAgoStr,
      }));

    const orderRows: UnifiedIncomeRow[] = this.orders()
      .filter(o => o.status !== 'CANCELLED')
      .map(o => ({
        id: `order-${o.id}`,
        reference: o.code,
        source: 'Pedido' as const,
        client: o.customerName,
        detail: `${o.totalUnits} unidades`,
        date: o.date,
        isPaid: o.status === 'COMPLETED' || o.paymentStatus === 'Pagado',
        statusLabel: o.paymentStatus || o.status,
        amount: o.totalAmount,
        isToday: o.date === today,
        isThisWeek: o.date >= weekAgoStr,
      }));

    return [...saleRows, ...orderRows].sort((a, b) => b.date.localeCompare(a.date));
  });

  protected readonly periodRows = computed(() => {
    const rows = this.unifiedRows();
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
    this.periodRows().filter(r => !r.isPaid).reduce((sum, r) => sum + r.amount, 0)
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

  protected readonly salesCount = computed(() => this.periodRows().filter(r => r.source === 'Venta').length);
  protected readonly ordersPaidCount = computed(() => this.periodRows().filter(r => r.source === 'Pedido' && r.isPaid).length);
  protected readonly pendingCount = computed(() => this.periodRows().filter(r => !r.isPaid).length);

  protected readonly periodLabels: Record<string, string> = {
    daily: 'Cierre del Día',
    weekly: 'Cierre Semanal (7 días)',
    all: 'Historial Completo',
  };

  ngOnInit(): void {
    this.fetchData();
  }

  protected fetchData(): void {
    this.loading.set(true);
    this.error.set('');
    forkJoin({
      sales: this.salesApi.list({ size: 500 }),
      orders: this.ordersApi.list({ size: 500 }),
    }).subscribe({
      next: ({ sales, orders }) => {
        this.sales.set(sales.content);
        this.orders.set(orders.content);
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
    if (this.isClosing()) return;
    this.isClosing.set(true);

    setTimeout(() => {
      const record: ClosedAuditRecord = {
        id: `ARQ-${100 + this.closedHistory().length + 1}`,
        closedAt: new Date().toLocaleString('es-ES', {
          day: '2-digit', month: '2-digit', year: 'numeric',
          hour: '2-digit', minute: '2-digit',
        }),
        periodLabel: this.periodLabels[this.period()],
        expectedAmount: this.expectedTotal(),
        countedAmount: this.hasCountInput() ? this.reportedTotal() : this.expectedTotal(),
        difference: this.hasCountInput() ? this.difference() : 0,
        notes: this.closingNotes().trim() || 'Cierre sin novedades.',
        responsible: 'Admin',
      };
      this.closedHistory.update(prev => [record, ...prev]);
      this.closingNotes.set('');
      this.cashCounted.set('');
      this.bankTransfers.set('');
      this.minorExpenses.set('0');
      this.isClosing.set(false);
      this.justClosed.set(true);
      setTimeout(() => this.justClosed.set(false), 3500);
    }, 600);
  }

  protected exportCsv(): void {
    const header = 'Referencia,Origen,Cliente,Detalle,Fecha,Estado,Monto\n';
    const body = this.visibleRows()
      .map(r => `${r.reference},${r.source},"${r.client}","${r.detail}",${r.date},${r.statusLabel},${r.amount}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `conciliacion_${this.period()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  protected goBack(): void {
    void this.router.navigate(['/sales']);
  }

  protected formatMoney(value: number): string {
    return '$' + Math.round(value).toLocaleString('es-CO');
  }
}
