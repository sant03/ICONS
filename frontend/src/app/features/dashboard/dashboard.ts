import {
  AfterViewInit,
  Component,
  ElementRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  LucideArrowDownRight,
  LucideArrowUpRight,
  LucideCheckCircle2,
  LucideChevronLeft,
  LucideChevronRight,
  LucideDownload,
  LucideFileText,
  LucideHandshake,
  LucidePackage,
  LucidePlusCircle,
  LucideShoppingBag,
  LucideSparkles,
  LucideTrendingUp,
  LucideUsers,
} from '@lucide/angular';
import { AppStore } from '../../core/state/app-store';
import { ScrollRevealDirective } from '../../shared/directives/scroll-reveal.directive';
import { DashboardApi, DashboardStats } from '../../core/api';
import { AuditApi, AuditLogResponse } from '../../core/api/audit.api';
import {
  OrderItem,
  ProductCatalogItem,
  PurchaseOrder,
  SaleRecord,
} from '../../core/models/types';
import { ProfitabilityCard } from './profitability-card/profitability-card';
import { AvailableCapitalCard } from './available-capital-card/available-capital-card';
import { FinancialOverviewService } from '../../core/services/financial-overview.service';
import { BusinessLineService } from '../../core/services/business-line.service';

@Component({
  selector: 'app-dashboard',
  imports: [
    LucideDownload,
    LucidePlusCircle,
    LucideTrendingUp,
    LucideArrowUpRight,
    LucidePackage,
    LucideArrowDownRight,
    LucideShoppingBag,
    LucideSparkles,
    LucideUsers,
    LucideCheckCircle2,
    LucideChevronLeft,
    LucideChevronRight,
    LucideHandshake,
    LucideFileText,
    ScrollRevealDirective,
    ProfitabilityCard,
    AvailableCapitalCard,
  ],
  templateUrl: './dashboard.html',
})
export class Dashboard implements AfterViewInit, OnInit {
  protected readonly store = inject(AppStore);
  private readonly dashboardApi = inject(DashboardApi);
  private readonly auditApi = inject(AuditApi);
  private readonly financialOverview = inject(FinancialOverviewService);
  private readonly blService = inject(BusinessLineService);

  protected readonly stats = signal<DashboardStats | null>(null);
  protected readonly recentActivities = signal<AuditLogResponse[]>([]);

  protected readonly todaySales = signal<SaleRecord[]>([]);
  protected readonly historicalSales = signal<SaleRecord[]>([]);
  protected readonly orders = signal<OrderItem[]>([]);
  protected readonly purchaseOrders = signal<PurchaseOrder[]>([]);
  protected readonly products = signal<ProductCatalogItem[]>([]);
  protected readonly financialLoaded = signal(false);

  private initialized = false;

  constructor() {
    effect(() => {
      // Recargar al registrar una venta o al cambiar de línea de negocio.
      this.store.saleCreatedTick();
      this.blService.activeBusinessLineId();
      if (this.initialized) {
        untracked(() => this.loadDashboardData());
      }
    });
  }

  protected readonly modulesContainer = viewChild<ElementRef<HTMLDivElement>>('modulesContainer');
  protected readonly canScrollLeft = signal(false);
  protected readonly canScrollRight = signal(true);

  protected readonly filterModule = signal<string>('all');

  protected readonly moduleFilters: { value: string; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'SALES', label: 'Ventas' },
    { value: 'ORDERS', label: 'Pedidos' },
    { value: 'PRODUCTS', label: 'Productos' },
    { value: 'USERS', label: 'Usuarios' },
    { value: 'PURCHASE_ORDERS', label: 'Órdenes de compra' },
    { value: 'CONTACTS', label: 'Clientes/Proveedores' },
    { value: 'DISPATCHES', label: 'Despachos' },
  ];

  ngOnInit(): void {
    this.initialized = true;
    this.loadDashboardData();
  }

  private loadDashboardData(): void {
    this.dashboardApi.getStats().subscribe({
      next: (data) => {
        this.stats.set(data);
      },
    });
    this.auditApi.recent().subscribe({
      next: (items) => this.recentActivities.set(items ?? []),
      error: () => this.recentActivities.set([]),
    });

    this.financialLoaded.set(false);
    this.financialOverview.loadSnapshot().subscribe((snapshot) => {
      this.products.set(snapshot.products);
      this.todaySales.set(snapshot.todaySales);
      this.historicalSales.set(snapshot.historicalSales);
      this.orders.set(snapshot.orders);
      this.purchaseOrders.set(snapshot.purchaseOrders);
      this.financialLoaded.set(true);
    });
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.checkScroll(), 100);
  }

  protected checkScroll(): void {
    const el = this.modulesContainer()?.nativeElement;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    this.canScrollLeft.set(scrollLeft > 10);
    this.canScrollRight.set(scrollLeft < scrollWidth - clientWidth - 10);
  }

  protected scrollModules(direction: 'left' | 'right'): void {
    const el = this.modulesContainer()?.nativeElement;
    if (!el) return;
    const scrollAmount = 390;
    el.scrollBy({
      left: direction === 'right' ? scrollAmount : -scrollAmount,
      behavior: 'smooth',
    });
    setTimeout(() => this.checkScroll(), 350);
  }

  protected readonly filteredActivities = computed(() =>
    this.recentActivities().filter((a) => {
      if (this.filterModule() === 'all') return true;
      return a.category === this.filterModule();
    }),
  );

  protected categoryLabel(category: string): string {
    const map: Record<string, string> = {
      SALES: 'Ventas',
      ORDERS: 'Pedidos',
      PRODUCTS: 'Productos',
      USERS: 'Usuarios',
      PURCHASE_ORDERS: 'Orden de compra',
      CONTACTS: 'Clientes y Proveedores',
      DISPATCHES: 'Despachos',
    };
    return map[category] ?? category;
  }

  protected categoryTone(category: string): string {
    const map: Record<string, string> = {
      SALES: 'bg-cyan-500/10 text-cyan-500',
      ORDERS: 'bg-violet-500/10 text-violet-500',
      PRODUCTS: 'bg-pink-500/10 text-pink-500',
      USERS: 'bg-indigo-500/10 text-indigo-500',
      PURCHASE_ORDERS: 'bg-sky-500/10 text-sky-500',
      CONTACTS: 'bg-amber-500/10 text-amber-500',
      DISPATCHES: 'bg-emerald-500/10 text-emerald-500',
    };
    return map[category] ?? 'bg-slate-500/10 text-slate-500';
  }

  protected actionLabel(action: string): string {
    const map: Record<string, string> = {
      CREATE: 'Creación',
      UPDATE: 'Actualización',
      DELETE: 'Eliminación',
      CANCEL: 'Cancelación',
      STATUS: 'Cambio de estado',
      RESTOCK: 'Reposición',
      RESTRICT: 'Restricción',
      UNRESTRICT: 'Sin restricción',
      SUSPEND: 'Suspensión',
      UNSUSPEND: 'Reactivación',
      DEACTIVATE: 'Desactivación',
      REACTIVATE: 'Reactivación',
      BLOCK: 'Bloqueo',
      UNBLOCK: 'Desbloqueo',
    };
    return map[action] ?? action;
  }

  protected formatDate(value: string): string {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
  }

  protected exportReport(): void {
    const rows = this.recentActivities()
      .map((a) => `${a.id},${this.categoryLabel(a.category)},"${a.description}",${a.action},${a.username}`)
      .join('\n');
    const csvContent = 'data:text/csv;charset=utf-8,ID,Modulo,Descripcion,Accion,Usuario\n' + rows;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', 'actividad_reciente.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
