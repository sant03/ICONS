import { Component, computed, effect, ElementRef, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SelectOption } from '../../shared/ui/custom-select/custom-select';
import { CustomDatePickerComponent } from '../../shared/ui/custom-datepicker/custom-datepicker';
import { ProductPickerDrawerComponent } from '../../shared/ui/product-picker-drawer/product-picker-drawer';
import { ClientPickerDrawerComponent } from '../../shared/ui/client-picker-drawer/client-picker-drawer';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';
import {
  LucideAlertCircle,
  LucideArrowUp,
  LucideArrowUpDown,
  LucideBox,
  LucideCalendar,
  LucideCheckCircle,
  LucideChevronDown,
  LucideDatabase,
  LucideDollarSign,
  LucideEdit,
  LucideFileDown,
  LucideFilter,
  LucidePlus,
  LucideSearch,
  LucideSend,
  LucideShoppingBag,
  LucideTag,
  LucideTrash2,
  LucideTrendingUp,
  LucideTruck,
  LucideUser,
  LucideX,
} from '@lucide/angular';

function localIsoDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
import { OrderItem, ProductPriceVariant } from '../../core/models/types';
import { AppStore } from '../../core/state/app-store';
import { AuthService } from '../../core/auth/auth.service';
import { BusinessLineService } from '../../core/services/business-line.service';
import { DataCacheService } from '../../core/services/data-cache.service';
import { OrdersApi, CustomerOrderResponse } from '../../core/api';
import { CustomersApi, CustomerResponse } from '../../core/api/customers.api';
import { ProductsApi, ProductResponse } from '../../core/api/products.api';

type SortOption = 'date_desc' | 'date_asc' | 'alpha_asc' | 'alpha_desc';

interface OrderLineItem {
  productId: number;
  name: string;
  code: string;
  quantity: number;
  unitPrice: number;
  baseUnitPrice: number;
  costUnitPrice: number;
  priceVariantLabel: string;
  profit: number;
  profitMargin: number;
}

type ModalPaymentStatus = 'Pagado' | 'Pendiente' | 'Abono';

@Component({
  selector: 'app-orders-view',
  imports: [
    DecimalPipe,
    FormsModule,
    CustomDatePickerComponent,
    ProductPickerDrawerComponent,
    ClientPickerDrawerComponent,
    SwipeDismissDirective,
    LucideAlertCircle,
    LucideArrowUp,
    LucideArrowUpDown,
    LucideBox,
    LucideCalendar,
    LucideCheckCircle,
    LucideChevronDown,
    LucideDatabase,
    LucideDollarSign,
    LucideEdit,
    LucideFileDown,
    LucideFilter,
    LucidePlus,
    LucideSearch,
    LucideSend,
    LucideShoppingBag,
    LucideTag,
    LucideTrash2,
    LucideTrendingUp,
    LucideTruck,
    LucideUser,
    LucideX,
  ],
  templateUrl: './orders-view.html',
})
export class OrdersView implements OnInit, OnDestroy {
  private orderModalBlLocked = false;
  ngOnDestroy(): void { if (this.orderModalBlLocked) { this.blService.unlockSwitching(); this.orderModalBlLocked = false; } }
  protected readonly store = inject(AppStore);
  private readonly auth = inject(AuthService);
  private readonly api = inject(OrdersApi);
  private readonly customersApi = inject(CustomersApi);
  private readonly productsApi = inject(ProductsApi);
  protected readonly blService = inject(BusinessLineService);
  private readonly dataCache = inject(DataCacheService);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    effect(() => {
      this.blService.activeBusinessLineId();
      this.loadOrders();
      this.loadCustomers();
      this.loadProducts();
    });
  }

  protected readonly canCreate = computed(() =>
    this.auth.currentUser()?.permissions?.includes('ORDERS_CREATE') ?? false
  );
  protected readonly canEdit = computed(() =>
    this.auth.currentUser()?.permissions?.includes('ORDERS_EDIT') ?? false
  );
  protected readonly canViewReconciliation = computed(() =>
    this.auth.currentUser()?.permissions?.includes('RECONCILIATION_VIEW') ?? false
  );

  protected readonly isLoading = signal(true);
  protected readonly orders = signal<OrderItem[]>([]);
  protected readonly searchTerm = signal('');
  protected readonly selectedOrder = signal<OrderItem | null>(null);
  protected readonly detailAnimatingOut = signal(false);
  protected readonly isModalOpen = signal(false);
  protected readonly orderModalAnimatingOut = signal(false);
  protected readonly isEditMode = signal(false);
  protected readonly editingOrderId = signal<number | null>(null);
  protected readonly confirmDeleteOrder = signal<OrderItem | null>(null);
  protected readonly deleteDialogAnimatingOut = signal(false);
  protected readonly sortOption = signal<SortOption>('date_desc');
  protected readonly isSortModalOpen = signal(false);
  protected readonly sortModalAnimatingOut = signal(false);

  protected readonly apiCustomers = signal<CustomerResponse[]>([]);
  protected readonly clientName = signal('');
  protected readonly submitting = signal(false);

  protected readonly toastOpen = signal(false);
  protected readonly toastAnimatingOut = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly toastType = signal<'success' | 'error'>('success');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private toastOutTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly ordersScroll = viewChild<ElementRef<HTMLElement>>('ordersScroll');
  protected readonly showScrollTop = signal(false);

  protected onOrdersScroll(event: Event): void {
    const el = event.target as HTMLElement;
    this.showScrollTop.set(el.scrollTop > 500);
  }

  protected scrollToTop(): void {
    this.ordersScroll()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected readonly customerOptions = computed(() =>
    this.apiCustomers().map((c) => c.name),
  );

  protected readonly sortOptions: { value: SortOption; label: string }[] = [
    { value: 'date_desc', label: 'Más recientes' },
    { value: 'date_asc', label: 'Más antiguos' },
    { value: 'alpha_asc', label: 'Cliente A-Z' },
    { value: 'alpha_desc', label: 'Cliente Z-A' },
  ];

  protected readonly statusOptions = ['PENDING', 'COMPLETED', 'CANCELLED'];
  protected readonly filterStatus = signal<string>('all');
  protected readonly isFilterModalOpen = signal(false);
  protected readonly filterModalAnimatingOut = signal(false);

  protected readonly filterStatusOptions: { value: string; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'PENDING', label: 'Pendiente' },
    { value: 'COMPLETED', label: 'Completado' },
    { value: 'CANCELLED', label: 'Cancelado' },
  ];

  // ── Date filter state ──
  protected readonly isDatePickerOpen = signal(false);
  private static initialLast7() {
    const today = new Date();
    const from = new Date(today);
    from.setDate(from.getDate() - 6);
    return { from: localIsoDate(from), to: localIsoDate(today) };
  }
  private readonly _initRange = OrdersView.initialLast7();
  protected readonly dateFrom = signal<string | null>(this._initRange.from);
  protected readonly dateTo = signal<string | null>(this._initRange.to);
  protected readonly activeDatePreset = signal<string | null>('last7');
  private readonly todayStr = localIsoDate(new Date());
  protected readonly todayLabel = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  protected readonly today = new Date();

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

  // ── KPI computeds ──
  protected readonly todayOrders = computed(() =>
    this.orders().filter(o => o.date === this.todayStr && o.status !== 'CANCELLED'),
  );

  protected readonly totalRevenueToday = computed(() =>
    this.todayOrders().reduce((sum, o) => sum + (o.totalAmount ?? 0), 0),
  );

  protected readonly totalRevenueFormatted = computed(() =>
    this.totalRevenueToday().toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  );

  protected readonly avgTicket = computed(() => {
    const today = this.todayOrders();
    return today.length ? this.totalRevenueToday() / today.length : 0;
  });

  protected readonly avgTicketFormatted = computed(() =>
    Math.round(this.avgTicket()).toLocaleString('es-CO'),
  );

  protected readonly todayPaidTotal = computed(() =>
    this.todayOrders().filter(o => o.paymentStatus === 'Pagado' || o.status === 'COMPLETED').reduce((sum, o) => sum + (o.totalAmount ?? 0), 0),
  );

  protected readonly todayPaidFormatted = computed(() =>
    this.todayPaidTotal().toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
  );

  // ── Today vs Historical filtering ──
  private matchesDateRange(o: OrderItem): boolean {
    const from = this.dateFrom();
    const to = this.dateTo();
    if (!from && !to) return true;
    if (from && o.date < from) return false;
    if (to && o.date > to) return false;
    return true;
  }

  protected readonly filteredTodayOrders = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const status = this.filterStatus();
    return this.orders()
      .filter(o => o.date === this.todayStr)
      .filter(o => {
        const matchesTerm = o.orderNumber.toLowerCase().includes(term) || o.client.toLowerCase().includes(term);
        const matchesStatus = status === 'all' || o.status === status;
        return matchesTerm && matchesStatus;
      });
  });

  protected readonly filteredHistoricalOrders = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const status = this.filterStatus();
    return this.orders()
      .filter(o => o.date !== this.todayStr)
      .filter(o => this.matchesDateRange(o))
      .filter(o => {
        const matchesTerm = o.orderNumber.toLowerCase().includes(term) || o.client.toLowerCase().includes(term);
        const matchesStatus = status === 'all' || o.status === status;
        return matchesTerm && matchesStatus;
      });
  });

  protected readonly sortedTodayOrders = computed(() =>
    this.sortOrders(this.filteredTodayOrders()),
  );

  protected readonly sortedHistoricalOrders = computed(() =>
    this.sortOrders(this.filteredHistoricalOrders()),
  );

  protected readonly formBusinessLineId = signal<number | null>(null);
  protected readonly blOptions = computed<SelectOption[]>(() =>
    this.blService.businessLines().map((bl) => ({ value: bl.id, label: bl.name }))
  );

  // ── Multi-product create modal state ──
  protected readonly apiProducts = signal<ProductResponse[]>([]);
  protected readonly modalClientName = signal('');
  protected readonly modalOrderDate = signal(new Date().toISOString().split('T')[0]);
  protected readonly modalOrderCode = signal('');
  protected readonly modalPaymentStatus = signal<ModalPaymentStatus>('Pagado');
  protected readonly modalPartialAmount = signal('');
  protected readonly modalComments = signal('');
  protected readonly modalSelectedProductId = signal<number | null>(null);
  protected readonly modalItemQty = signal(1);
  protected readonly modalItemUnitPrice = signal(0);
  protected readonly modalItemVariantLabel = signal('Precio Base');
  protected readonly modalOrderLineItems = signal<OrderLineItem[]>([]);
  /** Original quantities per product when editing (allows re-saving the same order). */
  protected readonly originalOrderQtyByProduct = signal<Record<number, number>>({});

  protected readonly productOptions = computed(() => {
    const originals = this.originalOrderQtyByProduct();
    return this.apiProducts()
      .filter((p) => !p.blocked && (p.stock > 0 || (originals[p.id] ?? 0) > 0))
      .map((p) => ({ value: p.id, label: `${p.reference} / ${p.code} ($${p.salePrice.toLocaleString()})` }));
  });

  protected readonly modalSelectedProduct = computed(() => {
    const id = this.modalSelectedProductId();
    return id != null ? this.apiProducts().find((p) => p.id === Number(id)) : undefined;
  });

  protected readonly modalActiveBasePrice = computed(() => this.modalSelectedProduct()?.salePrice ?? 0);

  protected readonly modalActiveCostPrice = computed(() => {
    const prod = this.modalSelectedProduct();
    if (!prod) return 0;
    return prod.purchasePrice ?? Math.round(prod.salePrice * 0.6);
  });

  protected readonly modalActiveProductVariants = computed<ProductPriceVariant[]>(() => {
    const prod = this.modalSelectedProduct();
    return (prod?.priceVariants ?? []) as ProductPriceVariant[];
  });

  protected readonly modalPreviewTotal = computed(
    () => this.modalItemUnitPrice() * Math.max(1, this.modalItemQty()),
  );

  protected readonly modalPreviewProfit = computed(
    () => (this.modalItemUnitPrice() - this.modalActiveCostPrice()) * Math.max(1, this.modalItemQty()),
  );

  protected readonly modalPreviewMargin = computed(() => {
    const total = this.modalPreviewTotal();
    return total > 0 ? (this.modalPreviewProfit() / total) * 100 : 0;
  });

  /** Available stock for the selected product, accounting for qty already in the order. */
  protected readonly modalSelectedAvailableStock = computed(() => {
    const prod = this.modalSelectedProduct();
    if (!prod) return 0;
    const inCart = this.modalOrderLineItems()
      .filter((i) => i.productId === prod.id)
      .reduce((sum, i) => sum + i.quantity, 0);
    const original = this.originalOrderQtyByProduct()[prod.id] ?? 0;
    return Math.max(0, prod.stock + original - inCart);
  });

  protected readonly modalComputedTotalUnits = computed(() =>
    this.modalOrderLineItems().reduce((sum, i) => sum + i.quantity, 0),
  );

  protected readonly modalComputedTotalAmount = computed(() =>
    this.modalOrderLineItems().reduce((sum, i) => sum + i.quantity * i.unitPrice, 0),
  );

  protected readonly modalComputedTotalProfit = computed(() =>
    this.modalOrderLineItems().reduce(
      (sum, i) => sum + (i.profit ?? i.quantity * (i.unitPrice - (i.costUnitPrice ?? Math.round(i.unitPrice * 0.6)))),
      0,
    ),
  );

  protected readonly modalComputedOrderMargin = computed(() => {
    const total = this.modalComputedTotalAmount();
    return total > 0 ? Number(((this.modalComputedTotalProfit() / total) * 100).toFixed(1)) : 0;
  });

  protected readonly modalDistinctProductCount = computed(() => {
    const ids = new Set(this.modalOrderLineItems().map(i => i.productId));
    return ids.size;
  });

  protected readonly canSubmitOrder = computed(() =>
    this.modalDistinctProductCount() >= 3,
  );

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap.get('search');
    if (q) this.searchTerm.set(q);

    this.loadOrders();
    this.loadCustomers();
    this.loadProducts();
  }

  private loadCustomers(): void {
    this.dataCache.getCustomers().subscribe({
      next: (page) => this.apiCustomers.set(page.content),
    });
  }

  private loadProducts(): void {
    this.dataCache.getProducts().subscribe({
      next: (page) => this.apiProducts.set(page.content),
    });
  }

  private loadOrders(): void {
    this.api.list({ size: 200 }).subscribe({
      next: (page) => {
        this.orders.set(page.content.map((o) => OrdersView.mapOrder(o)));
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.showToast(err?.error?.detail ?? 'Error al cargar pedidos', 'error');
      },
    });
  }

  private static mapOrder(o: CustomerOrderResponse): OrderItem {
    return {
      id: String(o.id),
      orderNumber: o.code,
      status: (o.status as OrderItem['status']) ?? 'PENDING',
      client: o.customerName,
      customerId: o.customerId,
      date: o.date,
      units: o.totalUnits,
      totalAmount: o.totalAmount,
      totalProfit: o.profit ?? undefined,
      profitMargin: o.profitMargin ?? undefined,
      amountPaid: o.amountPaid,
      amountDue: o.amountDue,
      itemsSummary: o.itemsSummary ?? undefined,
      paymentStatus: o.paymentStatus ?? undefined,
      comments: o.comments ?? undefined,
      availableForDispatch: o.availableForDispatch,
      items: (o.items ?? []).map((i) => ({
        productId: i.productId,
        productName: i.productName,
        productCode: i.productCode,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        total: i.total,
        priceVariantLabel: i.priceVariantLabel ?? undefined,
      })),
    };
  }

  protected readonly filteredOrders = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const status = this.filterStatus();
    const list = this.orders().filter((o) => {
      const matchesTerm =
        o.orderNumber.toLowerCase().includes(term) || o.client.toLowerCase().includes(term);
      const matchesStatus = status === 'all' || o.status === status;
      return matchesTerm && matchesStatus;
    });
    return this.sortOrders(list);
  });

  private sortOrders(list: OrderItem[]): OrderItem[] {
    const option = this.sortOption();
    return [...list].sort((a, b) => {
      switch (option) {
        case 'alpha_asc':
          return a.client.localeCompare(b.client);
        case 'alpha_desc':
          return b.client.localeCompare(a.client);
        case 'date_asc':
          return a.date.localeCompare(b.date);
        default:
          return b.date.localeCompare(a.date);
      }
    });
  }

  private getOrderStockIssue(): string | null {
    const totals = new Map<number, { name: string; qty: number }>();
    for (const item of this.modalOrderLineItems()) {
      const prev = totals.get(item.productId);
      totals.set(item.productId, { name: item.name, qty: (prev?.qty ?? 0) + item.quantity });
    }
    for (const [productId, info] of totals) {
      const prod = this.apiProducts().find((p) => p.id === productId);
      if (!prod) continue;
      const original = this.originalOrderQtyByProduct()[productId] ?? 0;
      const available = Math.max(0, prod.stock + original);
      if (info.qty > available) {
        return `Stock insuficiente para "${info.name}". Disponible: ${available}, solicitado: ${info.qty}`;
      }
    }
    return null;
  }
  protected handleCreateOrderSubmit(): void {
    if (!this.modalClientName().trim()) {
      this.showToast('Selecciona un cliente', 'error');
      return;
    }
    if (this.modalOrderLineItems().length === 0) {
      this.showToast('Añade al menos un producto al pedido', 'error');
      return;
    }
    if (this.modalDistinctProductCount() < 3) {
      this.showToast('Se necesitan mínimo 3 productos distintos para crear un pedido', 'error');
      return;
    }
    const stockIssue = this.getOrderStockIssue();
    if (stockIssue) {
      this.showToast(stockIssue, 'error');
      return;
    }
    if (this.submitting()) return;

    this.submitting.set(true);

    const customer = this.apiCustomers().find((c) => c.name === this.modalClientName().trim());
    const lineItems = this.modalOrderLineItems();
    const itemsSummary = lineItems.map((i) => `${i.name} × ${i.quantity}`).join(', ');
    const date = this.modalOrderDate() || new Date().toISOString().split('T')[0];

    const paymentStatus = this.modalPaymentStatus();
    const totalAmount = this.modalComputedTotalAmount();
    const amountPaid = paymentStatus === 'Pagado' ? totalAmount
      : paymentStatus === 'Abono' ? (parseFloat(this.modalPartialAmount()) || 0)
      : 0;

    this.api.create({
      customerId: customer?.id,
      customerName: this.modalClientName().trim(),
      date,
      paymentStatus,
      amountPaid,
      comments: this.modalComments().trim() || undefined,
      itemsSummary,
      businessLineId: this.formBusinessLineId() ?? undefined,
      items: lineItems.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        ...(i.priceVariantLabel && i.priceVariantLabel !== 'Precio Base' && i.priceVariantLabel !== 'Personalizado'
          ? { priceVariantLabel: i.priceVariantLabel }
          : {}),
      })),
    }).subscribe({
      next: () => {
        this.showToast('Pedido creado exitosamente', 'success');
        this.dataCache.invalidateProducts();
        this.loadOrders();
        this.closeOrderModal();
        this.submitting.set(false);
      },
      error: (err) => {
        this.showToast(err?.error?.detail ?? 'Error al crear el pedido', 'error');
        this.submitting.set(false);
      },
    });
  }

  protected openOrderDetail(order: OrderItem): void {
    this.detailAnimatingOut.set(false);
    this.selectedOrder.set(order);
  }

  protected closeOrderDetail(): void {
    if (!this.selectedOrder() || this.detailAnimatingOut()) return;
    this.detailAnimatingOut.set(true);
    setTimeout(() => {
      this.selectedOrder.set(null);
      this.detailAnimatingOut.set(false);
    }, 220);
  }

  protected onOrderDetailBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeOrderDetail();
    }
  }

  protected toggleSortModal(): void {
    if (this.isSortModalOpen()) {
      this.closeSortModal();
    } else {
      if (this.isFilterModalOpen()) this.isFilterModalOpen.set(false);
      this.sortModalAnimatingOut.set(false);
      this.isSortModalOpen.set(true);
    }
  }

  protected closeSortModal(): void {
    if (!this.isSortModalOpen() || this.sortModalAnimatingOut()) return;
    this.sortModalAnimatingOut.set(true);
    setTimeout(() => {
      this.isSortModalOpen.set(false);
      this.sortModalAnimatingOut.set(false);
    }, 180);
  }

  protected selectSortOption(value: SortOption): void {
    this.sortOption.set(value);
    this.closeSortModal();
  }

  protected toggleFilterModal(): void {
    if (this.isFilterModalOpen()) {
      this.closeFilterModal();
    } else {
      if (this.isSortModalOpen()) this.isSortModalOpen.set(false);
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

  protected toggleDatePicker(): void {
    this.isDatePickerOpen.update(v => !v);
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
    const range = OrdersView.initialLast7();
    this.dateFrom.set(range.from);
    this.dateTo.set(range.to);
    this.activeDatePreset.set('last7');
    this.isDatePickerOpen.set(false);
  }

  protected openCreateModal(): void {
    if (!this.orderModalBlLocked) { this.blService.lockSwitching(); this.orderModalBlLocked = true; }
    this.isEditMode.set(false);
    this.editingOrderId.set(null);
    this.modalClientName.set('');
    this.modalOrderDate.set(new Date().toISOString().split('T')[0]);
    this.modalOrderCode.set(String(this.orders().length + 1));
    this.modalPaymentStatus.set('Pagado');
    this.modalPartialAmount.set('');
    this.modalComments.set('');
    this.modalSelectedProductId.set(null);
    this.modalItemQty.set(1);
    this.modalItemUnitPrice.set(0);
    this.modalItemVariantLabel.set('Precio Base');
    this.modalOrderLineItems.set([]);
    this.originalOrderQtyByProduct.set({});
    this.formBusinessLineId.set(this.blService.activeBusinessLineId());
    this.orderModalAnimatingOut.set(false);
    this.isModalOpen.set(true);
  }

  protected closeOrderModal(): void {
    if (!this.isModalOpen() || this.orderModalAnimatingOut()) return;
    this.orderModalAnimatingOut.set(true);
    setTimeout(() => {
      this.isModalOpen.set(false);
      this.isEditMode.set(false);
      this.editingOrderId.set(null);
      this.orderModalAnimatingOut.set(false);
      if (this.orderModalBlLocked) { this.blService.unlockSwitching(); this.orderModalBlLocked = false; }
    }, 220);
  }

  protected onOrderModalBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeOrderModal();
    }
  }

  protected openDeleteConfirm(order: OrderItem): void {
    this.deleteDialogAnimatingOut.set(false);
    this.confirmDeleteOrder.set(order);
  }

  protected closeDeleteConfirm(): void {
    if (!this.confirmDeleteOrder() || this.deleteDialogAnimatingOut()) return;
    this.deleteDialogAnimatingOut.set(true);
    setTimeout(() => {
      this.confirmDeleteOrder.set(null);
      this.deleteDialogAnimatingOut.set(false);
    }, 220);
  }

  protected onDeleteBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeDeleteConfirm();
    }
  }

  protected setModalItemQty(value: number): void {
    const max = this.modalSelectedProduct() ? this.modalSelectedAvailableStock() : Number.MAX_SAFE_INTEGER;
    const next = Math.max(1, Number.isFinite(value) ? value : 1);
    this.modalItemQty.set(max > 0 ? Math.min(next, max) : next);
  }

  protected handleModalSelectProduct(prodId: number | null): void {
    this.modalSelectedProductId.set(prodId);
    const found = prodId != null ? this.apiProducts().find((p) => p.id === Number(prodId)) : undefined;
    if (found) {
      this.modalItemUnitPrice.set(found.salePrice);
      this.modalItemVariantLabel.set('Precio Base');
    } else {
      this.modalItemUnitPrice.set(0);
      this.modalItemVariantLabel.set('Precio Base');
    }
  }

  protected selectOrderModalVariant(label: string, price: number): void {
    this.modalItemUnitPrice.set(Math.max(0, Math.round(price)));
    this.modalItemVariantLabel.set(label);
  }

  protected selectOrderModalCustomVariant(variant: ProductPriceVariant): void {
    this.modalItemUnitPrice.set(Math.max(0, variant.price));
    this.modalItemVariantLabel.set(variant.label);
  }

  protected onModalItemUnitPriceChange(value: number): void {
    const val = Math.max(0, Number(value) || 0);
    this.modalItemUnitPrice.set(val);
    const base = this.modalActiveBasePrice();
    if (base <= 0) {
      this.modalItemVariantLabel.set('Personalizado');
      return;
    }
    const diffPct = Math.round(((val - base) / base) * 100);
    this.modalItemVariantLabel.set(
      val === base ? 'Precio Base' : diffPct > 0 ? `Especial (+${diffPct}%)` : `Descuento (${diffPct}%)`,
    );
  }

  protected handleAddLineItem(): void {
    const prod = this.modalSelectedProduct();
    if (!prod) {
      this.showToast('Selecciona un producto antes de añadir', 'error');
      return;
    }
    const qty = Math.max(1, this.modalItemQty());
    if (qty <= 0) {
      this.showToast('La cantidad debe ser mayor a 0', 'error');
      return;
    }

    const inCart = this.modalOrderLineItems()
      .filter((i) => i.productId === prod.id)
      .reduce((sum, i) => sum + i.quantity, 0);
    const original = this.originalOrderQtyByProduct()[prod.id] ?? 0;
    const available = Math.max(0, prod.stock + original - inCart);
    if (qty > available) {
      this.showToast(
        available <= 0
          ? `Sin stock disponible para "${prod.reference}"`
          : `Stock insuficiente para "${prod.reference}". Disponible: ${available}`,
        'error',
      );
      this.modalItemQty.set(Math.max(1, available));
      return;
    }

    const basePrice = prod.salePrice;
    const costPrice = prod.purchasePrice ?? Math.round(basePrice * 0.6);
    const appliedPrice = this.modalItemUnitPrice() >= 0 ? this.modalItemUnitPrice() : basePrice;
    const variantLabel = this.modalItemVariantLabel() || 'Precio Base';
    const lineTotal = qty * appliedPrice;
    const lineProfit = lineTotal - qty * costPrice;
    const lineMargin = lineTotal > 0 ? Number(((lineProfit / lineTotal) * 100).toFixed(1)) : 0;

    this.modalOrderLineItems.update((prev) => {
      const existing = prev.find(
        (i) => i.productId === prod.id && i.unitPrice === appliedPrice && i.priceVariantLabel === variantLabel,
      );
      if (existing) {
        return prev.map((i) => {
          if (i.productId === prod.id && i.unitPrice === appliedPrice && i.priceVariantLabel === variantLabel) {
            const newQty = i.quantity + qty;
            const newTotal = newQty * appliedPrice;
            const newProfit = newTotal - newQty * costPrice;
            const newMargin = newTotal > 0 ? Number(((newProfit / newTotal) * 100).toFixed(1)) : 0;
            return { ...i, quantity: newQty, profit: newProfit, profitMargin: newMargin };
          }
          return i;
        });
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.reference,
          code: prod.code,
          quantity: qty,
          unitPrice: appliedPrice,
          baseUnitPrice: basePrice,
          costUnitPrice: costPrice,
          priceVariantLabel: variantLabel,
          profit: lineProfit,
          profitMargin: lineMargin,
        },
      ];
    });
    this.modalSelectedProductId.set(null);
    this.modalItemQty.set(1);
    this.modalItemUnitPrice.set(0);
    this.modalItemVariantLabel.set('Precio Base');
  }

  protected handleRemoveLineItem(index: number): void {
    this.modalOrderLineItems.update((prev) => prev.filter((_, idx) => idx !== index));
  }

  protected updateOrderStatus(order: OrderItem, newStatus: string): void {
    this.api.updateStatus(Number(order.id), newStatus).subscribe({
      next: (res) => {
        const updated = OrdersView.mapOrder(res);
        this.orders.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
        this.selectedOrder.set(updated);
        this.showToast('Estado actualizado exitosamente', 'success');
      },
      error: (err) => this.showToast(err?.error?.detail ?? 'Error al actualizar estado', 'error'),
    });
  }

  protected openEditModal(order: OrderItem): void {
    if (!this.orderModalBlLocked) { this.blService.lockSwitching(); this.orderModalBlLocked = true; }
    this.isEditMode.set(true);
    this.editingOrderId.set(Number(order.id));
    this.modalClientName.set(order.client);
    this.modalOrderDate.set(order.date);
    this.modalOrderCode.set(order.orderNumber);
    this.modalPaymentStatus.set((order.paymentStatus as ModalPaymentStatus) ?? 'Pagado');
    this.modalPartialAmount.set(order.amountPaid != null && order.paymentStatus === 'Abono' ? String(order.amountPaid) : '');
    this.modalComments.set(order.comments ?? '');
    this.modalSelectedProductId.set(null);
    this.modalItemQty.set(1);
    this.modalItemUnitPrice.set(0);
    this.modalItemVariantLabel.set('Precio Base');
    const lineItems = (order.items ?? []).map((i) => {
      const meta = this.getOrderItemProfitInfo(i);
      return {
        productId: i.productId,
        name: i.productName,
        code: i.productCode ?? '',
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        baseUnitPrice: meta.baseUnitPrice,
        costUnitPrice: meta.costUnitPrice,
        priceVariantLabel: i.priceVariantLabel ?? meta.priceVariantLabel ?? 'Precio Base',
        profit: meta.profit,
        profitMargin: meta.profitMargin,
      };
    });
    this.modalOrderLineItems.set(lineItems);
    const originals: Record<number, number> = {};
    for (const item of lineItems) originals[item.productId] = (originals[item.productId] ?? 0) + item.quantity;
    this.originalOrderQtyByProduct.set(originals);
    this.formBusinessLineId.set(this.blService.activeBusinessLineId());
    this.detailAnimatingOut.set(false);
    this.selectedOrder.set(null);
    this.orderModalAnimatingOut.set(false);
    this.isModalOpen.set(true);
  }

  protected handleEditOrderSubmit(): void {
    const id = this.editingOrderId();
    if (!id || this.submitting()) return;
    if (!this.modalClientName().trim()) {
      this.showToast('Selecciona un cliente', 'error');
      return;
    }
    if (this.modalOrderLineItems().length === 0) {
      this.showToast('Añade al menos un producto al pedido', 'error');
      return;
    }
    if (this.modalDistinctProductCount() < 3) {
      this.showToast('Se necesitan mínimo 3 productos distintos para guardar el pedido', 'error');
      return;
    }

    this.submitting.set(true);
    const customer = this.apiCustomers().find((c) => c.name === this.modalClientName().trim());
    const lineItems = this.modalOrderLineItems();
    const date = this.modalOrderDate() || new Date().toISOString().split('T')[0];
    const editPaymentStatus = this.modalPaymentStatus();
    const editTotal = this.modalComputedTotalAmount();
    const editAmountPaid = editPaymentStatus === 'Pagado' ? editTotal
      : editPaymentStatus === 'Abono' ? (parseFloat(this.modalPartialAmount()) || 0)
      : 0;

    this.api.update(id, {
      customerId: customer?.id,
      customerName: this.modalClientName().trim(),
      date,
      paymentStatus: editPaymentStatus,
      amountPaid: editAmountPaid,
      comments: this.modalComments().trim() || undefined,
      businessLineId: this.formBusinessLineId() ?? undefined,
      items: lineItems.map((i) => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        ...(i.priceVariantLabel && i.priceVariantLabel !== 'Precio Base' && i.priceVariantLabel !== 'Personalizado'
          ? { priceVariantLabel: i.priceVariantLabel }
          : {}),
      })),
    }).subscribe({
      next: () => {
        this.showToast('Pedido actualizado exitosamente', 'success');
        this.dataCache.invalidateProducts();
        this.loadOrders();
        this.closeOrderModal();
        this.submitting.set(false);
      },
      error: (err) => {
        this.showToast(err?.error?.message ?? 'Error al actualizar el pedido', 'error');
        this.submitting.set(false);
      },
    });
  }

  protected deleteOrder(order: OrderItem): void {
    this.api.delete(Number(order.id)).subscribe({
      next: () => {
        this.orders.update((list) => list.filter((o) => o.id !== order.id));
        this.closeDeleteConfirm();
        this.closeOrderDetail();
        this.showToast('Pedido eliminado exitosamente', 'success');
        this.dataCache.invalidateProducts();
      },
      error: (err) => {
        this.closeDeleteConfirm();
        this.showToast(err?.error?.message ?? 'Error al eliminar el pedido', 'error');
      },
    });
  }

  protected toggleDispatch(order: OrderItem): void {
    this.api.toggleDispatch(Number(order.id)).subscribe({
      next: (res) => {
        const updated = OrdersView.mapOrder(res);
        this.orders.update((list) => list.map((o) => (o.id === updated.id ? updated : o)));
        this.selectedOrder.set(updated);
        this.showToast(
          updated.availableForDispatch ? 'Pedido disponible para despacho' : 'Pedido retirado de despacho',
          'success',
        );
      },
      error: (err) => this.showToast(err?.error?.message ?? 'Error al cambiar estado de despacho', 'error'),
    });
  }

  protected bulkSendToDispatch(): void {
    this.api.bulkSendToDispatch().subscribe({
      next: (res) => {
        this.loadOrders();
        this.showToast(`${res.updated} pedido(s) enviados a despacho`, 'success');
      },
      error: (err) => this.showToast(err?.error?.message ?? 'Error al enviar a despacho', 'error'),
    });
  }

  protected readonly pendingCount = computed(() =>
    this.orders().filter((o) => o.status === 'PENDING' && !o.availableForDispatch).length,
  );

  protected formatMoney(value: number): string {
    return `$${value.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  }

  protected getOrderItemProfitInfo(item: {
    productId: number;
    quantity: number;
    unitPrice: number;
    baseUnitPrice?: number;
    costUnitPrice?: number;
    priceVariantLabel?: string;
    profit?: number;
    profitMargin?: number;
    total?: number;
  }): {
    baseUnitPrice: number;
    costUnitPrice: number;
    priceVariantLabel: string;
    profit: number;
    profitMargin: number;
    total: number;
  } {
    const prod = this.apiProducts().find((p) => p.id === item.productId);
    const baseUnitPrice = item.baseUnitPrice ?? prod?.salePrice ?? item.unitPrice;
    const costUnitPrice = item.costUnitPrice ?? prod?.purchasePrice ?? Math.round(item.unitPrice * 0.6);
    const total = item.total ?? item.quantity * item.unitPrice;
    const profit = item.profit ?? total - item.quantity * costUnitPrice;
    const profitMargin = item.profitMargin ?? (total > 0 ? Number(((profit / total) * 100).toFixed(1)) : 0);

    let priceVariantLabel = item.priceVariantLabel;
    if (!priceVariantLabel) {
      const variants = prod ? this.store.getProductPriceVariants(prod.id) : [];
      const matched = variants.find((v) => v.price === item.unitPrice);
      if (matched) {
        priceVariantLabel = matched.label;
      } else if (!prod || item.unitPrice === baseUnitPrice) {
        priceVariantLabel = 'Precio Base';
      } else {
        const diffPct = baseUnitPrice > 0 ? Math.round(((item.unitPrice - baseUnitPrice) / baseUnitPrice) * 100) : 0;
        if (diffPct === -10) priceVariantLabel = 'Descuento (-10%)';
        else if (diffPct === 15) priceVariantLabel = 'Especial (+15%)';
        else priceVariantLabel = diffPct > 0 ? `Especial (+${diffPct}%)` : `Descuento (${diffPct}%)`;
      }
    }

    return { baseUnitPrice, costUnitPrice, priceVariantLabel, profit, profitMargin, total };
  }

  protected getOrderProfitSummary(order: OrderItem): { profit: number; margin: number } {
    // Preferir valores persistidos en BD para evitar salto visual (fallback 40% antes de cargar productos).
    if (order.totalProfit != null && order.profitMargin != null) {
      return { profit: order.totalProfit, margin: order.profitMargin };
    }

    // Sin valores de BD: calcular desde items solo si ya tenemos catálogo de productos cargado (costo real).
    if (order.items && order.items.length > 0 && this.apiProducts().length > 0) {
      let totalAmt = 0;
      let totalProfit = 0;
      for (const item of order.items) {
        const info = this.getOrderItemProfitInfo(item);
        totalAmt += info.total;
        totalProfit += info.profit;
      }
      const amt = order.totalAmount ?? totalAmt;
      const margin = amt > 0 ? Number(((totalProfit / amt) * 100).toFixed(1)) : 0;
      return { profit: totalProfit, margin };
    }

    const amt = order.totalAmount ?? 0;
    const profit = order.totalProfit ?? 0;
    const margin = order.profitMargin ?? (amt > 0 ? Number(((profit / amt) * 100).toFixed(1)) : 0);
    return { profit, margin };
  }

  private showToast(message: string, type: 'success' | 'error'): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (this.toastOutTimer) clearTimeout(this.toastOutTimer);
    this.toastAnimatingOut.set(false);
    this.toastMessage.set(message);
    this.toastType.set(type);
    this.toastOpen.set(true);
    this.toastTimer = setTimeout(() => this.closeToast(), 4000);
  }

  protected downloadPdf(): void {
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const reportable = this.filteredOrders().filter((o) => o.status === 'COMPLETED' && o.date === todayIso);
    if (reportable.length === 0) return;
    const totalRevenue = reportable.reduce((sum, o) => sum + (o.totalAmount ?? 0), 0);
    const totalProfit = reportable.reduce((sum, o) => sum + this.getOrderProfitSummary(o).profit, 0);
    const productPriceMap = new Map<number, number>();
    for (const p of this.apiProducts()) {
      productPriceMap.set(p.id, p.purchasePrice ?? p.salePrice);
    }
    const replacementCost = reportable.reduce((sum, o) => {
      if (!o.items?.length) return sum;
      return sum + o.items.reduce((s, i) => {
        const cost = productPriceMap.get(i.productId) ?? i.costUnitPrice ?? 0;
        return s + cost * i.quantity;
      }, 0);
    }, 0);
    const marginPct = totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(1) : '0.0';

    const thStyle = 'padding:6px 8px;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;border-bottom:2px solid #e5e7eb';

    const tableRows = reportable.map(o => {
      const profit = this.getOrderProfitSummary(o).profit;
      return `
      <tr>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;font-family:monospace;font-weight:700;color:#06b6d4">${o.orderNumber}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#1f2937;font-weight:600">${o.client}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;color:#374151">${o.itemsSummary ?? `${o.units} uds`}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:right;font-family:monospace;font-weight:700;color:#1f2937">${this.formatMoney(o.totalAmount ?? 0)}</td>
        <td style="padding:6px 8px;border-bottom:1px solid #e5e7eb;font-size:10px;text-align:right;font-family:monospace;font-weight:700;color:${profit >= 0 ? '#059669' : '#e11d48'}">${this.formatMoney(profit)}</td>
      </tr>
    `;
    }).join('');

    const dateLabel = now.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Pedidos Completados de Hoy — ${dateLabel}</title>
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
      <h1 style="font-size:14px;font-weight:700;color:#111827;margin-bottom:2px">Pedidos Completados de Hoy</h1>
      <div style="font-size:10px;color:#6b7280;font-family:monospace;margin-top:4px">${dateLabel}</div>
    </div>
  </div>

  <div style="display:flex;gap:12px;margin-bottom:18px">
    <div style="flex:1;padding:10px 14px;background:#f0fdfa;border:1px solid #ccfbf1;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Ganancia</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#059669">${this.formatMoney(totalProfit)}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">Margen: ${marginPct}%</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Costo de Reposición</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#dc2626">${this.formatMoney(replacementCost)}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">Inversión para reponer lo vendido</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Costo de Productos</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#06b6d4">${this.formatMoney(totalRevenue - totalProfit)}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">Costo original de lo vendido</div>
    </div>
  </div>

  <div style="margin-bottom:6px;font-size:11px;font-weight:700;color:#1f2937">Pedidos Completados <span style="font-weight:500;color:#06b6d4;font-size:10px">(${reportable.length} registros)</span></div>
  <table style="width:100%;border-collapse:collapse;margin-bottom:16px">
    <thead><tr>
      <th style="${thStyle};text-align:left">Código</th>
      <th style="${thStyle};text-align:left">Cliente</th>
      <th style="${thStyle};text-align:left">Detalle</th>
      <th style="${thStyle};text-align:right">Total</th>
      <th style="${thStyle};text-align:right">Ganancia</th>
    </tr></thead>
    <tbody>${tableRows}</tbody>
  </table>

  <div style="margin-top:24px;text-align:center;font-size:9px;color:#9ca3af;border-top:1px dashed #d1d5db;padding-top:10px">
    Documento generado por ICONS · ${now.toLocaleDateString('es-CO')} ${now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
  </div>
</body></html>`;

    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.addEventListener('afterprint', () => win.close());
    setTimeout(() => win.print(), 300);
  }

  protected closeToast(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (!this.toastOpen() || this.toastAnimatingOut()) return;
    this.toastAnimatingOut.set(true);
    this.toastOutTimer = setTimeout(() => {
      this.toastOpen.set(false);
      this.toastAnimatingOut.set(false);
    }, 220);
  }
}
