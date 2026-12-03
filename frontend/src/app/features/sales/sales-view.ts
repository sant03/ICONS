import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomSelectComponent } from '../../shared/ui/custom-select/custom-select';
import { CustomDatePickerComponent } from '../../shared/ui/custom-datepicker/custom-datepicker';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';
import {
  LucideAlertCircle,
  LucideArrowUpDown,
  LucideCalendar,
  LucideCheckCircle,
  LucideChevronDown,
  LucideDollarSign,
  LucideDownload,
  LucideEdit,
  LucideFolderPlus,
  LucideLayers,
  LucidePlus,
  LucideRotateCcw,
  LucideSearch,
  LucideShoppingBag,
  LucideTag,
  LucideTrash2,
  LucideTrendingUp,
  LucideX,
} from '@lucide/angular';
import { concat, EMPTY, last, of, switchMap, finalize } from 'rxjs';
import { PaymentStatus, SaleRecord } from '../../core/models/types';
import { AppStore } from '../../core/state/app-store';
import { AuthService } from '../../core/auth/auth.service';
import { SalesApi, SaleResponse, OrdersApi, CreateOrderRequest } from '../../core/api';

type SortOption =
  | 'date_desc'
  | 'date_asc'
  | 'alpha_asc'
  | 'alpha_desc'
  | 'amount_desc'
  | 'amount_asc';

@Component({
  selector: 'app-sales-view',
  imports: [
    DecimalPipe,
    FormsModule,
    CustomSelectComponent,
    CustomDatePickerComponent,
    LucideAlertCircle,
    LucideArrowUpDown,
    LucideCalendar,
    LucideCheckCircle,
    LucideChevronDown,
    LucideDollarSign,
    LucideDownload,
    LucideEdit,
    LucideFolderPlus,
    LucideLayers,
    LucidePlus,
    LucideRotateCcw,
    LucideSearch,
    LucideShoppingBag,
    LucideTag,
    LucideTrash2,
    LucideTrendingUp,
    LucideX,
    SwipeDismissDirective,
  ],
  templateUrl: './sales-view.html',
})
export class SalesView implements OnInit {
  protected readonly store = inject(AppStore);
  private readonly api = inject(SalesApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly auth = inject(AuthService);

  protected readonly canCreate = computed(() =>
    this.auth.currentUser()?.permissions?.includes('SALES_CREATE') ?? false
  );
  protected readonly canEdit = computed(() =>
    this.auth.currentUser()?.permissions?.includes('SALES_EDIT') ?? false
  );
  protected readonly canCancel = computed(() =>
    this.auth.currentUser()?.permissions?.includes('SALES_CANCEL') ?? false
  );
  protected readonly canExport = computed(() => this.canCreate());
  protected readonly canWrite = computed(() => this.canCreate() || this.canEdit() || this.canCancel());

  protected readonly isLoading = signal(true);
  protected readonly allSales = signal<SaleRecord[]>([]);
  protected readonly searchTerm = signal('');
  protected readonly searchByDate = signal(true);
  protected readonly searchByProduct = signal(true);
  protected readonly searchByClient = signal(true);
  protected readonly searchByOrder = signal(false);
  protected readonly searchByCode = signal(false);
  protected readonly todayLabel = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });

  protected readonly isDatePickerOpen = signal(false);
  protected readonly dateFrom = signal<string | null>(null);
  protected readonly dateTo = signal<string | null>(null);

  protected readonly selectedSaleIds = signal<string[]>([]);
  protected readonly sortOption = signal<SortOption>('date_desc');
  protected readonly isSortModalOpen = signal(false);
  protected readonly editForm = signal<SaleRecord | null>(null);
  protected readonly deleteSaleId = signal<string | null>(null);
  protected readonly deleteSaleBackendId = signal<number | null>(null);
  protected readonly isGroupModalOpen = signal(false);
  protected readonly isGroupAlertVisible = signal(false);
  protected readonly groupClient = signal('');

  protected readonly editModalAnimatingOut = signal(false);

  protected readonly isSaving = signal(false);
  protected readonly toastOpen = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly toastType = signal<'success' | 'error'>('success');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly totalRevenue = computed(() =>
    this.allSales().reduce((sum, s) => sum + s.total, 0),
  );

  protected readonly totalRevenueFormatted = computed(() =>
    this.totalRevenue().toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  );

  protected readonly avgTicket = computed(() => {
    const sales = this.allSales();
    return sales.length ? this.totalRevenue() / sales.length : 0;
  });

  protected readonly avgTicketFormatted = computed(() =>
    Math.round(this.avgTicket()).toLocaleString('es-CO'),
  );

  constructor() {
    effect(() => {
      this.store.saleCreatedTick();
      this.loadSales();
    });
  }

  ngOnInit(): void {
    this.loadSales();
  }

  private loadSales(): void {
    this.api.list({ size: 500 }).subscribe({
      next: (page) => {
        this.allSales.set(page.content.map((s) => SalesView.mapSale(s)));
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.showToast(err?.error?.detail ?? 'Error al cargar ventas', 'error');
      },
    });
  }

  private static mapSale(s: SaleResponse): SaleRecord {
    const firstItem = s.items[0];
    return {
      id: s.code ?? String(s.id),
      backendId: s.id,
      client: s.customerName,
      product: firstItem?.productName ?? '(varios)',
      quantity: firstItem?.quantity ?? s.items.reduce((sum, i) => sum + i.quantity, 0),
      unitPrice: firstItem?.unitPrice ?? 0,
      total: s.total,
      date: s.date,
      code: s.code,
      status: s.status === 'CANCELLED' ? 'Reembolsado' : s.amountDue > 0 ? 'Pendiente' : 'Completado',
      paymentStatus: s.paymentStatus === 'PAGADO' ? 'Pagado' : s.paymentStatus === 'PARCIAL' ? 'Parcial' : 'Debe',
      amountPaid: s.amountPaid,
      amountDue: s.amountDue,
      notes: s.notes ?? undefined,
    };
  }

  private readonly todayStr = new Date().toISOString().slice(0, 10);

  protected readonly hasDateFilter = computed(() => this.dateFrom() !== null || this.dateTo() !== null);

  protected readonly dateFilterLabel = computed(() => {
    const from = this.dateFrom();
    const to = this.dateTo();
    if (!from && !to) return this.todayLabel;
    const fmt = (d: string) => {
      const [y, m, day] = d.split('-');
      return `${day}/${m}/${y}`;
    };
    if (from && to) return from === to ? fmt(from) : `${fmt(from)} — ${fmt(to)}`;
    if (from) return `Desde ${fmt(from)}`;
    return `Hasta ${fmt(to!)}`;
  });

  protected toggleDatePicker(): void {
    this.isDatePickerOpen.update((v) => !v);
  }

  protected setDatePreset(preset: string): void {
    const today = new Date();
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    switch (preset) {
      case 'today':
        this.dateFrom.set(iso(today));
        this.dateTo.set(iso(today));
        break;
      case 'yesterday': {
        const y = new Date(today);
        y.setDate(y.getDate() - 1);
        this.dateFrom.set(iso(y));
        this.dateTo.set(iso(y));
        break;
      }
      case 'last7': {
        const d = new Date(today);
        d.setDate(d.getDate() - 6);
        this.dateFrom.set(iso(d));
        this.dateTo.set(iso(today));
        break;
      }
      case 'last30': {
        const d = new Date(today);
        d.setDate(d.getDate() - 29);
        this.dateFrom.set(iso(d));
        this.dateTo.set(iso(today));
        break;
      }
      case 'thisMonth':
        this.dateFrom.set(iso(new Date(today.getFullYear(), today.getMonth(), 1)));
        this.dateTo.set(iso(today));
        break;
      case 'lastMonth': {
        const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
        const last = new Date(today.getFullYear(), today.getMonth(), 0);
        this.dateFrom.set(iso(first));
        this.dateTo.set(iso(last));
        break;
      }
    }
    this.isDatePickerOpen.set(false);
  }

  protected clearDateFilter(): void {
    this.dateFrom.set(null);
    this.dateTo.set(null);
    this.isDatePickerOpen.set(false);
  }

  private matchesDateRange(s: SaleRecord): boolean {
    const from = this.dateFrom();
    const to = this.dateTo();
    if (!from && !to) return true;
    if (from && s.date < from) return false;
    if (to && s.date > to) return false;
    return true;
  }

  private matchesSearch(s: SaleRecord, term: string): boolean {
    if (!term) return true;
    if (this.searchByDate() && s.date.includes(term)) return true;
    if (this.searchByProduct() && s.product.toLowerCase().includes(term)) return true;
    if (this.searchByClient() && s.client.toLowerCase().includes(term)) return true;
    if (this.searchByOrder() && s.id.toLowerCase().includes(term)) return true;
    if (this.searchByCode() && s.code && s.code.toLowerCase().includes(term)) return true;
    return false;
  }

  protected readonly filteredTodaySales = computed(() => {
    const term = this.searchTerm().toLowerCase();
    return this.allSales()
      .filter((s) => s.date === this.todayStr)
      .filter((s) => this.matchesDateRange(s))
      .filter((s) => this.matchesSearch(s, term));
  });

  protected readonly filteredHistoricalSales = computed(() => {
    const term = this.searchTerm().toLowerCase();
    return this.allSales()
      .filter((s) => s.date !== this.todayStr)
      .filter((s) => this.matchesDateRange(s))
      .filter((s) => this.matchesSearch(s, term));
  });

  protected readonly sortedTodaySales = computed(() =>
    this.sortSales(this.filteredTodaySales()),
  );

  protected readonly sortedHistoricalSales = computed(() =>
    this.sortSales(this.filteredHistoricalSales()),
  );

  protected readonly selectedSales = computed<SaleRecord[]>(() => {
    const ids = new Set(this.selectedSaleIds());
    return this.allSales().filter((s) => ids.has(s.id));
  });

  protected readonly selectedUnits = computed(() =>
    this.selectedSales().reduce((sum, s) => sum + s.quantity, 0),
  );

  protected readonly selectedTotal = computed(() =>
    this.selectedSales().reduce((sum, s) => sum + s.total, 0),
  );

  protected readonly selectedAmountPaid = computed(() =>
    this.selectedSales().reduce((sum, s) => sum + (s.amountPaid ?? (s.paymentStatus === 'Pagado' ? s.total : 0)), 0),
  );

  protected readonly selectedAmountDue = computed(() =>
    this.selectedTotal() - this.selectedAmountPaid(),
  );

  protected readonly groupComputedPaymentStatus = computed<'Pagado' | 'Abono' | 'Pendiente'>(() => {
    const total = this.selectedTotal();
    const paid = this.selectedAmountPaid();
    if (paid >= total) return 'Pagado';
    if (paid > 0) return 'Abono';
    return 'Pendiente';
  });

  protected isSelected(id: string): boolean {
    return this.selectedSaleIds().includes(id);
  }

  protected isAllSelected(list: SaleRecord[]): boolean {
    return list.length > 0 && list.every((s) => this.selectedSaleIds().includes(s.id));
  }

  protected toggleSelectSale(id: string): void {
    this.selectedSaleIds.update((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }

  protected toggleSelectAll(list: SaleRecord[]): void {
    const allIds = list.map((s) => s.id);
    const everySelected = allIds.every((id) => this.selectedSaleIds().includes(id));
    this.selectedSaleIds.update((ids) =>
      everySelected ? ids.filter((id) => !allIds.includes(id)) : [...new Set([...ids, ...allIds])],
    );
  }

  protected openGroupModal(): void {
    const selected = this.selectedSales();
    if (selected.length === 0) {
      this.isGroupAlertVisible.set(true);
      return;
    }
    this.groupClient.set(selected[0].client);
    this.isGroupModalOpen.set(true);
  }

  protected dismissGroupAlert(): void {
    this.isGroupAlertVisible.set(false);
  }

  protected saveGroupedOrder(): void {
    const selected = this.selectedSales();
    if (selected.length === 0) return;

    this.isSaving.set(true);

    const paymentStatus = this.groupComputedPaymentStatus();
    const amountPaid = this.selectedAmountPaid();

    const request: CreateOrderRequest = {
      customerName: this.groupClient() || 'Cliente Varios',
      date: new Date().toISOString().slice(0, 10),
      paymentStatus,
      amountPaid: paymentStatus !== 'Pagado' ? amountPaid : undefined,
      itemsSummary: selected.map((s) => `${s.quantity} x ${s.product}`).join(', '),
    };

    this.ordersApi.create(request).pipe(
      switchMap((order) => {
        const saleBackendIds = selected
          .map((s) => s.backendId)
          .filter((id): id is number => id != null);

        if (saleBackendIds.length > 0) {
          return concat(
            ...saleBackendIds.map((saleId) => this.ordersApi.linkSale(order.id, saleId))
          ).pipe(last());
        }
        return of(null);
      }),
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: () => {
        this.selectedSaleIds.set([]);
        this.isGroupModalOpen.set(false);
        this.showToast('Pedido creado exitosamente', 'success');
        this.store.navigate('orders');
      },
      error: (err) => {
        this.showToast(err?.error?.detail ?? 'Error al crear el pedido', 'error');
      },
    });
  }

  protected openEditModal(sale: SaleRecord): void {
    this.editModalAnimatingOut.set(false);
    this.editForm.set({ ...sale });
  }

  protected closeEditModal(): void {
    if (!this.editForm() || this.editModalAnimatingOut()) return;
    this.editModalAnimatingOut.set(true);
    setTimeout(() => {
      this.editForm.set(null);
      this.editModalAnimatingOut.set(false);
    }, 220);
  }

  protected onEditModalBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeEditModal();
    }
  }

  protected patchEditForm(patch: Partial<SaleRecord>): void {
    const current = this.editForm();
    if (!current) return;
    const next: SaleRecord = { ...current, ...patch };
    next.total = next.quantity * next.unitPrice;
    if (next.paymentStatus === 'Pagado') {
      next.amountPaid = next.total;
      next.amountDue = 0;
    } else if (next.paymentStatus === 'Debe') {
      next.amountPaid = 0;
      next.amountDue = next.total;
    } else if (next.paymentStatus === 'Parcial') {
      next.amountDue = next.total - (next.amountPaid ?? 0);
    }
    this.editForm.set(next);
  }

  protected saveEdit(): void {
    const form = this.editForm();
    if (!form) return;
    this.allSales.update((list) => list.map((s) => (s.id === form.id ? form : s)));
    this.editForm.set(null);
  }

  protected askDelete(sale: SaleRecord): void {
    this.deleteSaleId.set(sale.id);
    this.deleteSaleBackendId.set(sale.backendId ?? null);
  }

  protected confirmDelete(): void {
    const id = this.deleteSaleId();
    const backendId = this.deleteSaleBackendId();
    if (!id) return;

    if (backendId) {
      this.api.cancel(backendId).subscribe({
        next: () => {
          this.showToast('Venta cancelada exitosamente', 'success');
          this.loadSales();
        },
        error: (err) => this.showToast(err?.error?.detail ?? 'Error al cancelar la venta', 'error'),
      });
    } else {
      this.allSales.update((list) => list.filter((s) => s.id !== id));
    }

    this.selectedSaleIds.update((ids) => ids.filter((item) => item !== id));
    this.deleteSaleId.set(null);
    this.deleteSaleBackendId.set(null);
  }

  protected formatMoney(value: number): string {
    return `$${value.toLocaleString('es-CO')}`;
  }

  protected exportCsv(): void {
    const csv =
      'ID,Client,Product,Quantity,UnitPrice,Total,Date,PaymentStatus\n' +
      this.allSales()
        .map(
          (s) =>
            `${s.id},${s.client},${s.product},${s.quantity},$${s.unitPrice},$${s.total},${s.date},${s.paymentStatus}`,
        )
        .join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sales_records.csv';
    a.click();
  }

  private static dateValue(date: string): number {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])).getTime();
    const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
    if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])).getTime();
    return 0;
  }

  private sortSales(list: SaleRecord[]): SaleRecord[] {
    const option = this.sortOption();
    return [...list].sort((a, b) => {
      switch (option) {
        case 'amount_desc':
          return b.total - a.total;
        case 'amount_asc':
          return a.total - b.total;
        case 'alpha_asc':
          return a.client.localeCompare(b.client);
        case 'alpha_desc':
          return b.client.localeCompare(a.client);
        case 'date_asc':
          return SalesView.dateValue(a.date) - SalesView.dateValue(b.date);
        default:
          return SalesView.dateValue(b.date) - SalesView.dateValue(a.date);
      }
    });
  }

  private showToast(message: string, type: 'success' | 'error'): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastMessage.set(message);
    this.toastType.set(type);
    this.toastOpen.set(true);
    this.toastTimer = setTimeout(() => this.toastOpen.set(false), 4000);
  }

  protected closeToast(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastOpen.set(false);
  }
}
