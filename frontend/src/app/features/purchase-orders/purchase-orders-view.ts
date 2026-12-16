import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  LucideAlertCircle,
  LucideCalendar,
  LucideCheckCircle,
  LucideClock,
  LucideFileText,
  LucidePlus,
  LucideRotateCcw,
  LucideSearch,
  LucideWallet,
  LucideX,
} from '@lucide/angular';
import { PurchaseOrder } from '../../core/models/types';
import { AppStore } from '../../core/state/app-store';
import { AuthService } from '../../core/auth/auth.service';
import { BusinessLineService } from '../../core/services/business-line.service';
import { PurchaseOrdersApi, PurchaseOrderResponse } from '../../core/api';
import {
  EMPTY_FINANCIAL_SNAPSHOT,
  FinancialOverviewService,
  FinancialSnapshot,
} from '../../core/services/financial-overview.service';
import { AvailableCapitalDialog } from '../../shared/ui/available-capital-dialog/available-capital-dialog';
import { ScheduleOrderDrawer } from '../../shared/ui/schedule-order-drawer/schedule-order-drawer';
import { SortPopoverComponent, SortPopoverOption } from '../../shared/ui/sort-popover/sort-popover';

type PurchaseOrderSortOption = 'date_desc' | 'date_asc' | 'supplier_asc' | 'supplier_desc' | 'amount_desc' | 'amount_asc';

@Component({
  selector: 'app-purchase-orders-view',
  imports: [
    FormsModule,
    AvailableCapitalDialog,
    ScheduleOrderDrawer,
    SortPopoverComponent,
    LucideAlertCircle,
    LucideCalendar,
    LucideCheckCircle,
    LucideClock,
    LucideFileText,
    LucidePlus,
    LucideRotateCcw,
    LucideSearch,
    LucideWallet,
    LucideX,
  ],
  templateUrl: './purchase-orders-view.html',
})
export class PurchaseOrdersView implements OnInit {
  protected readonly store = inject(AppStore);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseOrdersApi);
  private readonly financialOverview = inject(FinancialOverviewService);
  private readonly blService = inject(BusinessLineService);

  constructor() {
    effect(() => {
      this.blService.activeBusinessLineId();
      this.loadPurchaseOrders();
    });
  }

  protected readonly canCreate = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PURCHASE_ORDERS_CREATE') ?? false
  );
  protected readonly canAutomate = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PURCHASE_ORDERS_CREATE') ?? false
  );

  protected readonly isLoading = signal(true);
  protected readonly purchaseOrders = signal<PurchaseOrder[]>([]);
  protected readonly searchTerm = signal('');
  protected readonly isCapitalDialogOpen = signal(false);
  private readonly financialSnapshot = signal<FinancialSnapshot>(EMPTY_FINANCIAL_SNAPSHOT);

  protected readonly availableCapital = computed(() => {
    const snap = this.financialSnapshot();
    const sales = [...snap.todaySales, ...snap.historicalSales];
    const collectedSales = sales
      .filter(s => s.status !== 'Pendiente' && s.status !== 'Reembolsado')
      .reduce((sum, s) => sum + s.total - (s.profit ?? 0), 0);
    const collectedOrders = snap.orders
      .filter(o => o.status === 'COMPLETED' || o.paymentStatus === 'Pagado')
      .reduce((sum, o) => sum + (o.totalAmount ?? o.units * 400) - (o.totalProfit ?? 0), 0);
    const committedPOs = snap.purchaseOrders
      .filter(po => po.status === 'Disponible')
      .reduce((sum, po) => sum + po.total, 0);
    return collectedSales + collectedOrders - committedPOs;
  });

  protected exceedsCapital(po: PurchaseOrder): boolean {
    return po.total > this.availableCapital() && (po.status === 'Disponible' || po.status === 'Pendiente');
  }

  protected readonly toastOpen = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly toastType = signal<'success' | 'error'>('success');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.loadPurchaseOrders();
    this.financialOverview.loadSnapshot().subscribe({
      next: (snap) => this.financialSnapshot.set(snap),
    });
  }

  private loadPurchaseOrders(): void {
    this.api.list({ size: 200 }).subscribe({
      next: (page) => {
        this.purchaseOrders.set(page.content.map((po) => PurchaseOrdersView.mapPO(po)));
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.showToast(err?.error?.detail ?? 'Error al cargar órdenes de compra', 'error');
      },
    });
  }

  private static mapPO(po: PurchaseOrderResponse): PurchaseOrder {
    const statusMap: Record<string, PurchaseOrder['status']> = {
      DISPONIBLE: 'Disponible', USADA: 'Usada', PENDIENTE: 'Pendiente', CANCELADA: 'Cancelada',
      Disponible: 'Disponible', Usada: 'Usada', Pendiente: 'Pendiente', Cancelada: 'Cancelada',
    };
    return {
      id: po.code ?? `Orden ${String(po.id).padStart(3, '0')}`,
      orderNo: String(po.id).padStart(3, '0'),
      date: po.date,
      madeOn: po.madeOn,
      receptionDate: po.receptionDate ?? '',
      status: statusMap[po.status] ?? 'Pendiente',
      supplierId: po.supplierId,
      supplier: po.supplierName,
      supplierAddress: po.supplierAddress ?? undefined,
      supplierPhone: po.supplierPhone ?? undefined,
      supplierEmail: po.supplierEmail ?? undefined,
      madeBy: po.madeBy,
      user: po.userUsername,
      area: po.area ?? '',
      paymentMethod: po.paymentMethod ?? '',
      items: po.items.map((i) => ({
        productId: String(i.productId),
        product: i.productName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        total: i.total,
      })),
      total: po.total,
      totalProducts: po.totalProducts,
      approvedBy: po.approvedBy ?? undefined,
    };
  }

  protected readonly sortOption = signal<PurchaseOrderSortOption>('date_desc');
  protected readonly sortOptions: readonly SortPopoverOption<PurchaseOrderSortOption>[] = [
    { value: 'date_desc', label: 'Más recientes' },
    { value: 'date_asc', label: 'Más antiguos' },
    { value: 'supplier_asc', label: 'Proveedor A-Z' },
    { value: 'supplier_desc', label: 'Proveedor Z-A' },
    { value: 'amount_desc', label: 'Mayor total' },
    { value: 'amount_asc', label: 'Menor total' },
  ];

  protected readonly filteredOrders = computed(() => {
    const query = this.searchTerm().trim().toLowerCase();
    const list = !query
      ? this.purchaseOrders()
      : this.purchaseOrders().filter(
          (po) =>
            po.id.toLowerCase().includes(query) || po.supplier.toLowerCase().includes(query),
        );
    const sort = this.sortOption();
    return [...list].sort((a, b) => {
      switch (sort) {
        case 'date_asc':
          return a.date.localeCompare(b.date) || Number(a.orderNo) - Number(b.orderNo);
        case 'supplier_asc':
          return a.supplier.localeCompare(b.supplier);
        case 'supplier_desc':
          return b.supplier.localeCompare(a.supplier);
        case 'amount_desc':
          return b.total - a.total;
        case 'amount_asc':
          return a.total - b.total;
        default:
          return b.date.localeCompare(a.date) || Number(b.orderNo) - Number(a.orderNo);
      }
    });
  });

  protected readonly availableCount = computed(
    () => this.purchaseOrders().filter((po) => po.status === 'Disponible').length,
  );

  protected openDetail(order: PurchaseOrder): void {
    void this.router.navigate(['/purchase-order-detail', order.orderNo]);
  }

  protected statusBadgeClass(status: PurchaseOrder['status']): string {
    const base =
      'px-2.5 py-0.5 text-[10px] font-mono font-extrabold uppercase rounded-full border ';
    switch (status) {
      case 'Disponible':
        return base + 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'Pendiente':
        return base + 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'Cancelada':
        return base + 'bg-rose-500/10 text-rose-500 border-rose-500/20';
      default:
        return base + 'bg-[var(--bg-tertiary)] text-[var(--text-muted)] border-[var(--border-color)]';
    }
  }

  protected formatMoney(value: number): string {
    return `$${value.toLocaleString('es-CO')}`;
  }

  protected showToast(message: string, type: 'success' | 'error'): void {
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

  protected openScheduleDrawer(): void {
    const template = this.purchaseOrders()[0];
    this.store.openScheduleDrawer({
      supplierId: template?.supplierId ?? null,
      supplier: template?.supplier ?? '',
      orderNumber: template?.orderNo ?? 'Nueva',
      templateOrderId: template ? Number(template.orderNo) : null,
      paymentMethod: template?.paymentMethod || 'Transferencia',
      itemsCount: template?.items.length ?? 0,
      estimatedTotal: template?.total ?? 0,
    });
  }
}
