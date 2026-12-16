import { Component, computed, effect, ElementRef, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SelectOption } from '../../shared/ui/custom-select/custom-select';
import { CustomDatePickerComponent } from '../../shared/ui/custom-datepicker/custom-datepicker';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';
import { SortPopoverComponent, SortPopoverOption } from '../../shared/ui/sort-popover/sort-popover';
import {
  LucideAlertCircle,
  LucideArrowDownRight,
  LucideArrowUp,
  LucideArrowUpRight,
  LucideCalendar,
  LucideCheckCircle,
  LucideChevronDown,
  LucideChevronUp,
  LucideDollarSign,
  LucideDownload,
  LucideEdit,
  LucideFilter,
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
import { PaymentStatus, ProductPriceVariant, SaleRecord } from '../../core/models/types';
import { AppStore } from '../../core/state/app-store';
import { AuthService } from '../../core/auth/auth.service';
import { BusinessLineService } from '../../core/services/business-line.service';
import { DataCacheService } from '../../core/services/data-cache.service';
import { SalesApi, SaleResponse, OrdersApi, CreateOrderRequest } from '../../core/api';
import { CustomersApi, CustomerResponse } from '../../core/api/customers.api';
import { ProductsApi, ProductResponse } from '../../core/api/products.api';
import { ClientPickerDrawerComponent } from '../../shared/ui/client-picker-drawer/client-picker-drawer';
import { ProductPickerDrawerComponent } from '../../shared/ui/product-picker-drawer/product-picker-drawer';

type SortOption =
  | 'date_desc'
  | 'date_asc'
  | 'alpha_asc'
  | 'alpha_desc'
  | 'amount_desc'
  | 'amount_asc';

type EditPriceVariantId = 'base' | 'discount10' | 'wholesale15' | 'special15' | 'custom';

function localIsoDate(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

@Component({
  selector: 'app-sales-view',
  imports: [
    DecimalPipe,
    FormsModule,
    CustomDatePickerComponent,
    ClientPickerDrawerComponent,
    ProductPickerDrawerComponent,
    SortPopoverComponent,
    LucideAlertCircle,
    LucideArrowDownRight,
    LucideArrowUp,
    LucideArrowUpRight,
    LucideCalendar,
    LucideCheckCircle,
    LucideChevronDown,
    LucideChevronUp,
    LucideDollarSign,
    LucideDownload,
    LucideEdit,
    LucideFilter,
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
export class SalesView implements OnInit, OnDestroy {
  private blSwitchLockCount = 0;
  protected readonly store = inject(AppStore);
  private readonly api = inject(SalesApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly customersApi = inject(CustomersApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly auth = inject(AuthService);
  protected readonly blService = inject(BusinessLineService);
  private readonly dataCache = inject(DataCacheService);
  private readonly route = inject(ActivatedRoute);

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
  protected readonly canViewReconciliation = computed(() =>
    this.auth.currentUser()?.permissions?.includes('RECONCILIATION_VIEW') ?? false
  );

  protected readonly isLoading = signal(true);
  protected readonly allSales = signal<SaleRecord[]>([]);
  protected readonly customers = signal<CustomerResponse[]>([]);
  protected readonly customerOptions = computed(() => this.customers().map((c) => c.name));
  protected readonly products = signal<ProductResponse[]>([]);
  protected readonly productOptions = computed(() => this.products().map((p) => p.reference));
  protected readonly searchTerm = signal('');
  protected readonly searchByDate = signal(true);
  protected readonly searchByProduct = signal(true);
  protected readonly searchByClient = signal(true);
  protected readonly searchByCode = signal(false);
  protected readonly todayLabel = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  protected readonly today = new Date();

  protected readonly isDatePickerOpen = signal(false);
  private static initialLast7() {
    const today = new Date();
    const from = new Date(today);
    from.setDate(from.getDate() - 6);
    return { from: localIsoDate(from), to: localIsoDate(today) };
  }
  private readonly _initRange = SalesView.initialLast7();
  protected readonly dateFrom = signal<string | null>(this._initRange.from);
  protected readonly dateTo = signal<string | null>(this._initRange.to);
  protected readonly activeDatePreset = signal<string | null>('last7');

  protected readonly selectedSaleIds = signal<string[]>([]);
  protected readonly sortOption = signal<SortOption>('date_desc');
  protected readonly sortPopover = viewChild<SortPopoverComponent>('sortPopover');
  protected readonly sortOptions: readonly SortPopoverOption<SortOption>[] = [
    { value: 'date_desc', label: 'Más recientes' },
    { value: 'date_asc', label: 'Más antiguos' },
    { value: 'alpha_asc', label: 'Cliente A-Z' },
    { value: 'alpha_desc', label: 'Cliente Z-A' },
    { value: 'amount_desc', label: 'Mayor monto' },
    { value: 'amount_asc', label: 'Menor monto' },
  ];
  protected readonly filterStatus = signal<string>('all');
  protected readonly isFilterModalOpen = signal(false);
  protected readonly filterModalAnimatingOut = signal(false);
  protected readonly filterStatusOptions: { value: string; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'Pagado', label: 'Pagado' },
    { value: 'Parcial', label: 'Abono' },
    { value: 'Debe', label: 'Debe' },
  ];
  protected readonly editForm = signal<SaleRecord | null>(null);
  protected readonly editVariantId = signal<EditPriceVariantId>('base');
  protected readonly editSelectedCustomVariantLabel = signal<string | null>(null);
  protected readonly editVariantOptions: { id: EditPriceVariantId; label: string }[] = [
    { id: 'base', label: 'Base' },
    { id: 'discount10', label: '-10% Desc.' },
    { id: 'wholesale15', label: '-15% May.' },
    { id: 'special15', label: '+15% Esp.' },
  ];
  protected readonly deleteSaleId = signal<string | null>(null);
  protected readonly deleteSaleBackendId = signal<number | null>(null);
  protected readonly isGroupModalOpen = signal(false);
  protected readonly isGroupAlertVisible = signal(false);
  protected readonly groupClient = signal('');
  protected readonly isClientPickerOpen = signal(false);
  protected readonly clientPickerAnimatingOut = signal(false);
  protected readonly clientPickerSearch = signal('');
  protected readonly filteredPickerClients = computed(() => {
    const term = this.clientPickerSearch().toLowerCase();
    const clients = this.uniqueVisibleClients();
    if (!term) return clients;
    return clients.filter((c) => c.toLowerCase().includes(term));
  });

  protected readonly editModalAnimatingOut = signal(false);
  protected readonly formBusinessLineId = signal<number | null>(null);
  protected readonly blOptions = computed<SelectOption[]>(() =>
    this.blService.businessLines().map((bl) => ({ value: bl.id, label: bl.name }))
  );

  protected readonly isSaving = signal(false);
  protected readonly isSavingEdit = signal(false);
  protected readonly toastOpen = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly toastType = signal<'success' | 'error'>('success');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly salesScroll = viewChild<ElementRef<HTMLElement>>('salesScroll');
  protected readonly showScrollTop = signal(false);

  protected onSalesScroll(event: Event): void {
    const el = event.target as HTMLElement;
    this.showScrollTop.set(el.scrollTop > 500);
  }

  protected scrollToTop(): void {
    this.salesScroll()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected readonly totalRevenue = computed(() =>
    this.allSales().filter(s => s.date === this.todayStr).reduce((sum, s) => sum + s.total, 0),
  );

  protected readonly totalRevenueFormatted = computed(() =>
    this.totalRevenue().toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  );

  protected readonly avgTicket = computed(() => {
    const todaySales = this.allSales().filter(s => s.date === this.todayStr);
    return todaySales.length ? this.totalRevenue() / todaySales.length : 0;
  });

  protected readonly avgTicketFormatted = computed(() =>
    Math.round(this.avgTicket()).toLocaleString('es-CO'),
  );

  protected readonly editSelectedProduct = computed(() => {
    const form = this.editForm();
    if (!form) return undefined;
    return form.productId != null
      ? this.products().find((p) => p.id === form.productId)
      : this.products().find((p) => p.reference === form.product);
  });

  protected readonly editBasePrice = computed(
    () => this.editSelectedProduct()?.salePrice ?? this.editForm()?.baseUnitPrice ?? this.editForm()?.unitPrice ?? 0,
  );

  protected readonly editCostPrice = computed(() => {
    const prod = this.editSelectedProduct();
    if (prod) return prod.purchasePrice ?? Math.round(prod.salePrice * 0.6);
    const form = this.editForm();
    if (form?.costUnitPrice != null) return form.costUnitPrice;
    return Math.round(this.editBasePrice() * 0.6);
  });

  protected readonly editProductVariants = computed<ProductPriceVariant[]>(() => {
    const prod = this.editSelectedProduct();
    return (prod?.priceVariants ?? []) as unknown as ProductPriceVariant[];
  });

  protected readonly editTotalAmount = computed(() => {
    const form = this.editForm();
    if (!form) return 0;
    return Math.max(1, form.quantity) * form.unitPrice;
  });

  protected readonly editSaleProfit = computed(() => {
    const form = this.editForm();
    if (!form) return 0;
    return this.editTotalAmount() - Math.max(1, form.quantity) * this.editCostPrice();
  });

  protected readonly editSaleMargin = computed(() => {
    const total = this.editTotalAmount();
    return total > 0 ? (this.editSaleProfit() / total) * 100 : 0;
  });

  protected readonly editVarianceVsBase = computed(() => {
    const form = this.editForm();
    if (!form) return 0;
    return (form.unitPrice - this.editBasePrice()) * Math.max(1, form.quantity);
  });

  constructor() {
    effect(() => {
      this.store.saleCreatedTick();
      this.blService.activeBusinessLineId();
      this.loadSales();
      this.loadCustomers();
      this.loadProducts();
    });
  }

  private lockBlSwitch(): void { if (this.blSwitchLockCount++ === 0) this.blService.lockSwitching(); }
  private unlockBlSwitch(): void { if (this.blSwitchLockCount > 0 && --this.blSwitchLockCount === 0) this.blService.unlockSwitching(); }
  ngOnDestroy(): void { while (this.blSwitchLockCount > 0) this.unlockBlSwitch(); }

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap.get('search');
    if (q) this.searchTerm.set(q);

    this.loadSales();
    this.loadCustomers();
    this.loadProducts();
  }

  private loadCustomers(): void {
    this.dataCache.getCustomers().subscribe({
      next: (page) => this.customers.set(page.content),
    });
  }

  private loadProducts(): void {
    this.dataCache.getProducts().subscribe({
      next: (page) => this.products.set(page.content),
    });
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
    const total = s.total;
    const profit = s.profit ?? undefined;
    const profitMargin = s.profitMargin ?? (profit != null && total > 0 ? Number(((profit / total) * 100).toFixed(1)) : undefined);
    return {
      id: s.code ?? String(s.id),
      backendId: s.id,
      client: s.customerName,
      productId: firstItem?.productId,
      product: firstItem?.productName ?? '(varios)',
      quantity: firstItem?.quantity ?? s.items.reduce((sum, i) => sum + i.quantity, 0),
      unitPrice: firstItem?.unitPrice ?? 0,
      priceVariantLabel: firstItem?.priceVariantLabel ?? undefined,
      profit,
      profitMargin,
      total,
      date: s.date,
      code: s.code,
      status: s.status === 'CANCELLED' ? 'Reembolsado' : s.amountDue > 0 ? 'Pendiente' : 'Completado',
      paymentStatus: s.paymentStatus === 'PAGADO' ? 'Pagado' : s.paymentStatus === 'PARCIAL' ? 'Parcial' : 'Debe',
      amountPaid: s.amountPaid,
      amountDue: s.amountDue,
      notes: s.notes ?? undefined,
    };
  }

  private readonly todayStr = localIsoDate(new Date());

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

  private readonly presetLabels: Record<string, string> = {
    today: 'Hoy',
    yesterday: 'Ayer',
    last7: 'Últimos 7 Días',
    last30: 'Últimos 30 Días',
    thisMonth: 'Este Mes',
    lastMonth: 'Mes Anterior',
  };

  protected readonly historicalTableLabel = computed(() => {
    const preset = this.activeDatePreset();
    if (preset && this.presetLabels[preset]) return `Registros — ${this.presetLabels[preset]}`;
    if (this.hasDateFilter()) return `Registros — ${this.dateFilterLabel()}`;
    return 'Todos los Registros Históricos';
  });

  protected toggleDatePicker(): void {
    this.isDatePickerOpen.update((v) => !v);
  }

  protected setDatePreset(preset: string): void {
    const today = new Date();
    const iso = (d: Date) => localIsoDate(d);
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
    this.activeDatePreset.set(preset);
    this.isDatePickerOpen.set(false);
  }

  protected clearDateFilter(): void {
    const range = SalesView.initialLast7();
    this.dateFrom.set(range.from);
    this.dateTo.set(range.to);
    this.activeDatePreset.set('last7');
    this.isDatePickerOpen.set(false);
  }

  protected toggleFilterModal(): void {
    if (this.isFilterModalOpen()) {
      this.closeFilterModal();
    } else {
      this.sortPopover()?.close();
      this.filterModalAnimatingOut.set(false);
      this.isFilterModalOpen.set(true);
    }
  }

  protected closeFilterModal(): void {
    if (!this.isFilterModalOpen() || this.filterModalAnimatingOut()) return;
    this.filterModalAnimatingOut.set(true);
    setTimeout(() => {
      this.isFilterModalOpen.set(false);
      this.filterModalAnimatingOut.set(false);
    }, 180);
  }

  protected selectFilterStatus(value: string): void {
    this.filterStatus.set(value);
    this.closeFilterModal();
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
    if (this.searchByCode() && s.code && s.code.toLowerCase().includes(term)) return true;
    return false;
  }

  protected readonly filteredTodaySales = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const status = this.filterStatus();
    return this.allSales()
      .filter((s) => s.date === this.todayStr)
      .filter((s) => this.matchesDateRange(s))
      .filter((s) => this.matchesSearch(s, term))
      .filter((s) => status === 'all' || s.paymentStatus === status);
  });

  protected readonly filteredHistoricalSales = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const status = this.filterStatus();
    return this.allSales()
      .filter((s) => s.date !== this.todayStr)
      .filter((s) => this.matchesDateRange(s))
      .filter((s) => this.matchesSearch(s, term))
      .filter((s) => status === 'all' || s.paymentStatus === status);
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

  protected readonly hasMixedSelectedClients = computed(() => {
    const names = new Set(
      this.selectedSales()
        .map((s) => s.client.trim().toLowerCase())
        .filter((name) => name.length > 0),
    );
    return names.size > 1;
  });

  protected readonly selectedDistinctProducts = computed(() => {
    const products = new Set(this.selectedSales().map(s => s.product));
    return products.size;
  });

  protected readonly canGroupSales = computed(() => {
    const selected = this.selectedSales();
    if (selected.length === 0) return false;
    if (this.hasMixedSelectedClients()) return false;
    return this.selectedDistinctProducts() >= 3;
  });

  protected readonly groupDisabledReason = computed(() => {
    const selected = this.selectedSales();
    if (selected.length === 0) return '';
    if (this.hasMixedSelectedClients()) return 'Solo puedes agrupar ventas del mismo cliente';
    const count = this.selectedDistinctProducts();
    if (count < 3) return `Mínimo 3 productos distintos (tienes ${count})`;
    return '';
  });

  protected readonly uniqueVisibleClients = computed(() => {
    const all = [...this.sortedTodaySales(), ...this.sortedHistoricalSales()];
    const clients = new Set(all.map(s => s.client));
    return [...clients].sort();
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


  protected toggleSelectSale(id: string, event?: Event): void {
    const sale = this.allSales().find((s) => s.id === id);
    if (!sale) return;
    const isSelected = this.selectedSaleIds().includes(id);
    if (!isSelected && this.selectedSaleIds().length > 0) {
      const existingClient = this.selectedSales().find(Boolean)?.client
        ?? this.allSales().find((s) => this.selectedSaleIds().includes(s.id))?.client;
      if (existingClient && existingClient !== sale.client) {
        if (event) (event.target as HTMLInputElement).checked = false;
        this.showToast('Solo puedes agrupar ventas del mismo cliente', 'error');
        return;
      }
    }
    this.selectedSaleIds.update((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }

  protected closeClientPicker(): void {
    if (!this.isClientPickerOpen() || this.clientPickerAnimatingOut()) return;
    this.clientPickerAnimatingOut.set(true);
    setTimeout(() => {
      this.isClientPickerOpen.set(false);
      this.clientPickerAnimatingOut.set(false);
      this.clientPickerSearch.set('');
    }, 220);
  }

  protected selectAllByClient(client: string): void {
    const all = [...this.sortedTodaySales(), ...this.sortedHistoricalSales()];
    const ids = all.filter(s => s.client === client).map(s => s.id);
    this.selectedSaleIds.set(ids);
    this.closeClientPicker();
  }

  protected deselectAll(): void {
    this.selectedSaleIds.set([]);
    this.isClientPickerOpen.set(false);
  }

  protected openGroupModal(): void {
    if (!this.groupModalBlLocked) {
      this.blService.lockSwitching();
      this.groupModalBlLocked = true;
    }
    const selected = this.selectedSales();
    if (selected.length === 0) {
      this.isGroupAlertVisible.set(true);
      return;
    }
    const clients = new Set(selected.map((s) => s.client));
    if (clients.size > 1) {
      this.showToast('Solo puedes agrupar ventas del mismo cliente', 'error');
      return;
    }
    const distinctProducts = new Set(selected.map(s => s.product));
    if (distinctProducts.size < 3) {
      this.showToast(`Mínimo 3 productos distintos para agrupar (tienes ${distinctProducts.size})`, 'error');
      return;
    }
    this.groupClient.set(selected[0].client);
    this.isGroupModalOpen.set(true);
  }

  protected closeGroupModal(): void {
    this.isGroupModalOpen.set(false);
    if (this.groupModalBlLocked) { this.blService.unlockSwitching(); this.groupModalBlLocked = false; }
  }

  protected dismissGroupAlert(): void {
    this.isGroupAlertVisible.set(false);
  }

  protected saveGroupedOrder(): void {
    const selected = this.selectedSales();
    if (selected.length === 0) return;

    const clients = new Set(selected.map((s) => s.client));
    if (clients.size > 1) {
      this.showToast('Solo puedes agrupar ventas del mismo cliente', 'error');
      return;
    }

    const distinctProducts = new Set(selected.map(s => s.product));
    if (distinctProducts.size < 3) {
      this.showToast(`Mínimo 3 productos distintos para agrupar (tienes ${distinctProducts.size})`, 'error');
      return;
    }

    this.isSaving.set(true);

    const paymentStatus = this.groupComputedPaymentStatus();
    const amountPaid = this.selectedAmountPaid();

    const request: CreateOrderRequest = {
      customerName: selected[0].client,
      date: localIsoDate(new Date()),
      paymentStatus,
      amountPaid: paymentStatus !== 'Pagado' ? amountPaid : undefined,
      itemsSummary: selected.map((s) => `${s.quantity} x ${s.product}`).join(', '),
    };

    const saleBackendIds = selected
      .map((s) => s.backendId)
      .filter((id): id is number => id != null);

    this.ordersApi.create(request).pipe(
      switchMap((order) => {
        if (saleBackendIds.length > 0) {
          return concat(
            ...saleBackendIds.map((saleId) => this.ordersApi.linkSale(order.id, saleId))
          ).pipe(last());
        }
        return of(null);
      }),
      switchMap(() => {
        if (saleBackendIds.length > 0) {
          return concat(
            ...saleBackendIds.map((saleId) => this.api.delete(saleId))
          ).pipe(last());
        }
        return of(null);
      }),
      finalize(() => this.isSaving.set(false)),
    ).subscribe({
      next: () => {
        this.selectedSaleIds.set([]);
        this.isGroupModalOpen.set(false);
        if (this.groupModalBlLocked) { this.blService.unlockSwitching(); this.groupModalBlLocked = false; }
        this.showToast('Pedido creado. Las ventas asociadas fueron eliminadas.', 'success');
        this.store.navigate('orders');
      },
      error: (err) => {
        this.showToast(err?.error?.detail ?? 'Error al crear el pedido', 'error');
      },
    });
  }

  private editModalBlLocked = false;
  private groupModalBlLocked = false;

  protected openEditModal(sale: SaleRecord): void {
    if (!this.editModalBlLocked) {
      this.blService.lockSwitching();
      this.editModalBlLocked = true;
    }
    this.editModalAnimatingOut.set(false);
    const metrics = this.getSaleMetrics(sale);
    const prod = sale.productId != null
      ? this.products().find((p) => p.id === sale.productId)
      : this.products().find((p) => p.reference === sale.product);
    const base = metrics.basePrice;
    const price = metrics.unitPrice;

    let detectedVariantId: EditPriceVariantId = 'custom';
    let detectedCustomLabel: string | null = null;
    const customVariants = (prod?.priceVariants ?? []) as Array<{ label: string; price: number }>;
    const matchedCustom = customVariants.find(
      (v) => v.label === metrics.variantLabel || Number(v.price) === price,
    );

    if (matchedCustom && metrics.variantLabel === matchedCustom.label) {
      detectedVariantId = 'custom';
      detectedCustomLabel = matchedCustom.label;
    } else if (price === base) {
      detectedVariantId = 'base';
    } else if (price === Math.round(base * 0.9)) {
      detectedVariantId = 'discount10';
    } else if (price === Math.round(base * 0.85)) {
      detectedVariantId = 'wholesale15';
    } else if (price === Math.round(base * 1.15)) {
      detectedVariantId = 'special15';
    }

    this.editVariantId.set(detectedVariantId);
    this.editSelectedCustomVariantLabel.set(detectedCustomLabel);
    this.editForm.set({
      ...sale,
      unitPrice: price,
      baseUnitPrice: base,
      costUnitPrice: metrics.costUnit,
      total: sale.quantity * price,
      priceVariantLabel: metrics.variantLabel,
    });
    this.formBusinessLineId.set(this.blService.activeBusinessLineId());
    this.loadCustomers();
    this.loadProducts();
  }

  protected closeEditModal(): void {
    if (!this.editForm() || this.editModalAnimatingOut()) return;
    this.editModalAnimatingOut.set(true);
    setTimeout(() => {
      this.editForm.set(null);
      this.editModalAnimatingOut.set(false);
      if (this.editModalBlLocked) {
        this.blService.unlockSwitching();
        this.editModalBlLocked = false;
      }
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

    // Manual payment status toggle keeps explicit choice.
    const isManualStatusOnly = patch.paymentStatus !== undefined
      && patch.quantity === undefined
      && patch.unitPrice === undefined
      && patch.amountPaid === undefined
      && patch.product === undefined;

    if (isManualStatusOnly) {
      if (next.paymentStatus === 'Pagado') {
        next.amountPaid = next.total;
        next.amountDue = 0;
      } else if (next.paymentStatus === 'Debe') {
        next.amountPaid = 0;
        next.amountDue = next.total;
      } else {
        next.amountDue = Math.max(0, next.total - (next.amountPaid ?? 0));
      }
      this.editForm.set(next);
      return;
    }

    const amountPaid = next.amountPaid ?? 0;
    if (amountPaid <= 0) {
      next.paymentStatus = 'Debe';
      next.amountPaid = 0;
      next.amountDue = next.total;
    } else if (amountPaid >= next.total) {
      next.paymentStatus = 'Pagado';
      next.amountPaid = next.total;
      next.amountDue = 0;
    } else {
      next.paymentStatus = 'Parcial';
      next.amountDue = next.total - amountPaid;
    }

    this.editForm.set(next);
  }

  protected selectEditBaseVariantFromCustomRow(): void {
    const base = this.editBasePrice();
    this.editVariantId.set('base');
    this.editSelectedCustomVariantLabel.set(null);
    this.patchEditForm({
      unitPrice: base,
      baseUnitPrice: base,
      costUnitPrice: this.editCostPrice(),
      priceVariantLabel: 'Precio Base',
    });
  }

  protected selectEditCustomVariant(variant: ProductPriceVariant): void {
    this.editVariantId.set('custom');
    this.editSelectedCustomVariantLabel.set(variant.label);
    this.patchEditForm({
      unitPrice: variant.price,
      baseUnitPrice: this.editBasePrice(),
      costUnitPrice: this.editCostPrice(),
      priceVariantLabel: variant.label,
    });
  }

  protected selectEditPresetVariant(id: EditPriceVariantId): void {
    this.editSelectedCustomVariantLabel.set(null);
    this.editVariantId.set(id);
    const base = this.editBasePrice();
    let price = base;
    let label = 'Precio Base';
    if (id === 'discount10') {
      price = Math.round(base * 0.9);
      label = 'Descuento (-10%)';
    } else if (id === 'wholesale15') {
      price = Math.round(base * 0.85);
      label = 'Mayorista (-15%)';
    } else if (id === 'special15') {
      price = Math.round(base * 1.15);
      label = 'Especial (+15%)';
    }
    this.patchEditForm({
      unitPrice: price,
      baseUnitPrice: base,
      costUnitPrice: this.editCostPrice(),
      priceVariantLabel: label,
    });
  }

  protected onEditUnitPriceChange(val: number): void {
    const clean = Math.max(0, Number(val) || 0);
    const base = this.editBasePrice();
    const diffPct = base > 0 ? Math.round(((clean - base) / base) * 100) : 0;
    const label =
      clean === base ? 'Precio Base' : diffPct > 0 ? `Especial (+${diffPct}%)` : `Descuento (${diffPct}%)`;
    this.editSelectedCustomVariantLabel.set(null);
    this.editVariantId.set('custom');
    this.patchEditForm({
      unitPrice: clean,
      baseUnitPrice: base,
      costUnitPrice: this.editCostPrice(),
      priceVariantLabel: label,
    });
  }

  protected onEditProductChange(productName: string): void {
    const current = this.editForm();
    if (!current) return;
    const product = this.products().find((p) => p.reference === productName);
    if (!product) {
      this.patchEditForm({ product: productName, productId: undefined });
      return;
    }

    const unitPrice = product.salePrice ?? 0;
    const costUnitPrice = product.purchasePrice ?? Math.round(unitPrice * 0.6);
    const total = current.quantity * unitPrice;
    const amountPaid = current.amountPaid ?? 0;

    let paymentStatus: PaymentStatus;
    let nextPaid = amountPaid;
    let amountDue = 0;

    if (amountPaid <= 0) {
      paymentStatus = 'Debe';
      nextPaid = 0;
      amountDue = total;
    } else if (amountPaid >= total) {
      paymentStatus = 'Pagado';
      nextPaid = total;
      amountDue = 0;
    } else {
      paymentStatus = 'Parcial';
      amountDue = total - amountPaid;
    }

    this.editVariantId.set('base');
    this.editSelectedCustomVariantLabel.set(null);
    this.editForm.set({
      ...current,
      productId: product.id,
      product: product.reference,
      unitPrice,
      baseUnitPrice: unitPrice,
      costUnitPrice,
      priceVariantLabel: 'Precio Base',
      total,
      paymentStatus,
      amountPaid: nextPaid,
      amountDue,
    });
  }

  protected onEditProductChangeById(productId: number): void {
    const product = this.products().find((p) => p.id === productId);
    if (product) this.onEditProductChange(product.reference);
  }

  private getEditVariantLabel(form: SaleRecord): string {
    const customLabel = this.editSelectedCustomVariantLabel();
    if (customLabel) return customLabel;
    const base = this.editBasePrice();
    if (form.unitPrice === base) return 'Precio Base';
    const vId = this.editVariantId();
    if (vId === 'discount10') return 'Descuento (-10%)';
    if (vId === 'wholesale15') return 'Mayorista (-15%)';
    if (vId === 'special15') return 'Especial (+15%)';
    const diffPct = base > 0 ? Math.round(((form.unitPrice - base) / base) * 100) : 0;
    return diffPct > 0 ? `Especial (+${diffPct}%)` : `Descuento (${diffPct}%)`;
  }

  protected saveEdit(): void {
    const form = this.editForm();
    if (!form || this.isSavingEdit()) return;

    const variantLabel = this.getEditVariantLabel(form);
    const baseUnitPrice = this.editBasePrice();
    const costUnitPrice = this.editCostPrice();
    const updatedForm: SaleRecord = {
      ...form,
      total: form.quantity * form.unitPrice,
      baseUnitPrice,
      costUnitPrice,
      priceVariantLabel: variantLabel,
      profit: this.editSaleProfit(),
      profitMargin: Number(this.editSaleMargin().toFixed(1)),
    };

    const customer = this.customers().find((c) => c.name === updatedForm.client);
    const selectedProduct = updatedForm.productId != null
      ? this.products().find((p) => p.id === updatedForm.productId)
      : this.products().find((p) => p.reference === updatedForm.product);
    const selectedRealVariant = (selectedProduct?.priceVariants ?? []).find((v: any) => v.label === variantLabel);
    const payload = {
      customerId: customer?.id,
      customerName: updatedForm.client,
      date: updatedForm.date,
      amountPaid: updatedForm.amountPaid ?? 0,
      notes: updatedForm.notes ?? '',
      businessLineId: this.formBusinessLineId() ?? undefined,
      ...(selectedProduct ? {
        items: [{
          productId: selectedProduct.id,
          quantity: Math.max(1, updatedForm.quantity),
          ...(selectedRealVariant ? { priceVariantLabel: selectedRealVariant.label } : {}),
        }],
      } : {}),
    };

    this.store.setSalePriceMeta(updatedForm.code ?? updatedForm.id, {
      unitPrice: updatedForm.unitPrice,
      baseUnitPrice,
      costUnitPrice,
      priceVariantLabel: variantLabel,
    });

    if (updatedForm.backendId) {
      this.isSavingEdit.set(true);
      this.api.update(updatedForm.backendId, payload)
        .pipe(finalize(() => this.isSavingEdit.set(false)))
        .subscribe({
          next: () => {
            this.allSales.update((list) => list.map((s) => (s.id === updatedForm.id ? updatedForm : s)));
            this.editForm.set(null);
            this.showToast('Venta actualizada', 'success');
            this.dataCache.invalidateProducts();
            this.loadSales();
          },
          error: (err) => {
            this.showToast(err?.error?.detail ?? 'Error al actualizar la venta', 'error');
          },
        });
      return;
    }

    this.allSales.update((list) => list.map((s) => (s.id === updatedForm.id ? updatedForm : s)));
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
      this.api.delete(backendId).subscribe({
        next: () => {
          this.showToast('Venta eliminada exitosamente', 'success');
          this.dataCache.invalidateProducts();
          this.loadSales();
        },
        error: (err) => this.showToast(err?.error?.detail ?? 'Error al eliminar la venta', 'error'),
      });
    } else {
      this.allSales.update((list) => list.filter((s) => s.id !== id));
    }

    this.selectedSaleIds.update((ids) => ids.filter((item) => item !== id));
    this.store.removeSalePriceMeta(id);
    this.deleteSaleId.set(null);
    this.deleteSaleBackendId.set(null);
  }

  protected getSaleMetrics(item: SaleRecord): {
    unitPrice: number;
    basePrice: number;
    costUnit: number;
    total: number;
    profit: number;
    margin: number;
    priceDiff: number;
    variantLabel: string;
  } {
    const meta = this.store.getSalePriceMeta(item.code ?? item.id);
    const prod = item.productId != null
      ? this.products().find((p) => p.id === item.productId)
      : this.products().find((p) => p.reference === item.product);
    const fallbackUnitPrice =
      item.unitPrice || (item.quantity > 0 ? Math.round(item.total / item.quantity) : item.total);
    const unitPrice = meta?.unitPrice ?? fallbackUnitPrice;
    const total = meta ? item.quantity * unitPrice : item.total;
    const basePrice = meta?.baseUnitPrice ?? item.baseUnitPrice ?? prod?.salePrice ?? unitPrice;
    const costUnit =
      meta?.costUnitPrice ?? item.costUnitPrice ?? prod?.purchasePrice ?? Math.round(basePrice * 0.6);
    const profit = meta ? total - costUnit * item.quantity : (item.profit ?? total - costUnit * item.quantity);
    const margin = total > 0 ? Number(((profit / total) * 100).toFixed(1)) : 0;
    const priceDiff = (unitPrice - basePrice) * item.quantity;

    let variantLabel = meta?.priceVariantLabel ?? item.priceVariantLabel;
    if (!variantLabel) {
      const customVariants = prod ? this.store.getProductPriceVariants(prod.id) : [];
      const matchedCustom = customVariants.find((v) => v.price === unitPrice);
      if (matchedCustom) {
        variantLabel = matchedCustom.label;
      } else {
        variantLabel = priceDiff === 0 ? 'Precio Base' : priceDiff > 0 ? 'Sobre Base' : 'Descuento';
      }
    }

    return { unitPrice, basePrice, costUnit, total, profit, margin, priceDiff, variantLabel };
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

  protected downloadPdf(): void {
    const today = [...this.sortedTodaySales()];
    if (today.length === 0) return;

    const totalRevenue = today.reduce((sum, s) => sum + s.total, 0);
    const totalPaid = today.reduce((sum, s) => sum + (s.amountPaid ?? (s.paymentStatus === 'Pagado' ? s.total : 0)), 0);
    const totalDue = totalRevenue - totalPaid;
    const avgTicket = today.length ? Math.round(totalRevenue / today.length) : 0;

    const productPriceMap = new Map<string, number>();
    for (const p of this.products()) {
      productPriceMap.set(p.reference, p.purchasePrice ?? p.salePrice);
    }
    const replacementCost = today.filter((s) => s.status !== 'Reembolsado')
      .reduce((sum, s) => {
        const cost = productPriceMap.get(s.product) ?? s.costUnitPrice ?? 0;
        return sum + cost * s.quantity;
      }, 0);
    const profit = totalRevenue - replacementCost;

    const badge = (s: SaleRecord) => {
      if (s.paymentStatus === 'Pagado') {
        return '<span style="display:inline-block;padding:2px 8px;border-radius:20px;font-size:9px;font-weight:700;background:#d1fae5;color:#059669">Pagado</span>';
      }
      const due = s.amountDue || s.total;
      return `<span style="display:inline-block;padding:2px 8px;border-radius:20px;font-size:9px;font-weight:700;background:#fef3c7;color:#d97706">Debe ${this.formatMoney(due)}</span>`;
    };

    const rows = (sales: SaleRecord[]) => sales.map((s) => `
      <tr>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;font-family:monospace;color:#6b7280">${s.date}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#1f2937;font-weight:600">${s.client}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#374151">${s.product}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:center;font-family:monospace;font-weight:600;color:#1f2937">${s.quantity}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:right;font-family:monospace;color:#374151">${this.formatMoney(s.unitPrice)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:right;font-family:monospace;font-weight:700;color:#059669">${this.formatMoney(s.total)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:center">${badge(s)}</td>
      </tr>
    `).join('');

    const thStyle = 'padding:6px 8px;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;border-bottom:2px solid #e5e7eb';

    const tableHead = `<thead><tr>
      <th style="${thStyle};text-align:left">Fecha</th>
      <th style="${thStyle};text-align:left">Cliente</th>
      <th style="${thStyle};text-align:left">Producto</th>
      <th style="${thStyle};text-align:center">Cant.</th>
      <th style="${thStyle};text-align:right">Precio Und.</th>
      <th style="${thStyle};text-align:right">Total</th>
      <th style="${thStyle};text-align:center">Estado</th>
    </tr></thead>`;

    const todaySection = `
      <div style="margin-bottom:6px;font-size:11px;font-weight:700;color:#1f2937">Ventas de Hoy — ${this.todayLabel} <span style="font-weight:500;color:#06b6d4;font-size:10px">(${today.length})</span></div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:16px">${tableHead}<tbody>${rows(today)}</tbody></table>
    `;

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Reporte de Ventas de Hoy — ${this.todayLabel}</title>
<style>
  @page { size: letter landscape; margin: 14mm 12mm; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Segoe UI',system-ui,-apple-system,sans-serif; color:#1f2937; background:#fff; }
</style>
</head><body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:14px;border-bottom:2px solid #06b6d4;margin-bottom:18px">
    <div>
      <div style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#06b6d4">ICONS<span style="display:block;font-size:10px;font-weight:500;color:#6b7280;letter-spacing:1px;text-transform:uppercase;margin-top:2px">Sistema de Gestión</span></div>
    </div>
    <div style="text-align:right">
      <h1 style="font-size:14px;font-weight:700;color:#111827;margin-bottom:2px">Reporte de Ventas de Hoy</h1>
      <div style="font-size:10px;color:#6b7280;font-family:monospace;margin-top:4px">${this.todayLabel}</div>
    </div>
  </div>

  <div style="display:flex;gap:12px;margin-bottom:18px">
    <div style="flex:1;padding:10px 14px;background:#f0fdfa;border:1px solid #ccfbf1;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Ingresos Totales</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#059669">${this.formatMoney(totalRevenue)}</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Transacciones</div>
      <div style="font-size:18px;font-weight:800;color:#1f2937">${today.length}</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Ticket Promedio</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#1f2937">${this.formatMoney(avgTicket)}</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:${totalDue > 0 ? '#fef3c7' : '#d1fae5'};border:1px solid ${totalDue > 0 ? '#fde68a' : '#a7f3d0'};border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Pendiente por Cobrar</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:${totalDue > 0 ? '#d97706' : '#059669'}">${this.formatMoney(totalDue)}</div>
    </div>
  </div>

  <div style="display:flex;gap:12px;margin-bottom:18px">
    <div style="flex:1;padding:10px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Costo de Reposición</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#dc2626">${this.formatMoney(replacementCost)}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">Inversión para reponer lo vendido</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:${profit >= 0 ? '#f0fdfa' : '#fef3c7'};border:1px solid ${profit >= 0 ? '#ccfbf1' : '#fde68a'};border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Ganancia</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:${profit >= 0 ? '#059669' : '#d97706'}">${this.formatMoney(profit)}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">Margen: ${totalRevenue > 0 ? Math.round((profit / totalRevenue) * 100) : 0}%</div>
    </div>
  </div>

  ${todaySection}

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
