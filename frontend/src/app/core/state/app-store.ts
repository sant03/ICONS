import { Injectable, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import {
  AuditLog,
  Client,
  DeliveryDriver,
  DispatchRecord,
  DispatchStatus,
  NotificationItem,
  NotificationType,
  OrderItem,
  ProductCatalogItem,
  ProductPriceVariant,
  PurchaseOrder,
  SaleRecord,
  StaffMember,
  Supplier,
  ThemeMode,
  Transaction,
  UserProfile,
  ViewMode,
} from '../models/types';
import {
  historicalSalesRecords,
  initialClients,
  initialDeliveryDrivers,
  initialDispatches,
  initialOrders,
  initialProducts,
  initialProductCategories,
  initialPurchaseOrders,
  initialStaff,
  initialSuppliers,
  initialTransactions,
  initialUserProfile,
  todaySalesRecords,
  userAuditLogs,
} from '../models/mock-data';
import { NotificationsApi, NotificationResponse } from '../api/notifications.api';

export type FontSizeScale = 'normal' | 'medium' | 'large';

const ALL_VIEW_MODES: ViewMode[] = [
  'welcome',
  'login',
  'register',
  'dashboard',
  'sales',
  'orders',
  'purchase-orders',
  'purchase-order-detail',
  'purchase-order-restock',
  'purchase-order',
  'users',
  'profile',
  'products',
  'settings',
  'clients',
  'suppliers',
  'dispatches',
  'reconciliation',
  'production',
  'user-manual',
];

/**
 * Signal store that mirrors the state declared in the original `src/App.tsx`.
 *
 * Original React state -> Angular signal:
 *   theme                    -> theme
 *   transactions / todaySales / historicalSales / orders / products
 *   auditLogs / userProfile
 *   isNewSaleModalOpen
 *   currentView              -> handled by the Angular Router (see app.routes.ts)
 */
@Injectable({ providedIn: 'root' })
export class AppStore {
  private readonly router = inject(Router);
  private readonly notificationsApi = inject(NotificationsApi);

  private static readonly FONT_SIZE_STORAGE_KEY = 'icons_font_size';

  readonly theme = signal<ThemeMode>(
    (sessionStorage.getItem('icons-theme') as ThemeMode) || 'dark'
  );
  readonly fontSize = signal<FontSizeScale>(this.loadFontSize());
  readonly transactions = signal<Transaction[]>(structuredClone(initialTransactions));
  readonly todaySales = signal<SaleRecord[]>(structuredClone(todaySalesRecords));
  readonly historicalSales = signal<SaleRecord[]>(structuredClone(historicalSalesRecords));
  readonly orders = signal<OrderItem[]>(structuredClone(initialOrders));
  readonly products = signal<ProductCatalogItem[]>(structuredClone(initialProducts));
  /** Categorias del modulo Productos (chips de busqueda + modal "Nueva Categoria"). */
  readonly productCategories = signal<string[]>(structuredClone(initialProductCategories));
  readonly auditLogs = signal<AuditLog[]>(structuredClone(userAuditLogs));
  readonly userProfile = signal<UserProfile>(structuredClone(initialUserProfile));
  /** Personal list of the Users module (see mock-data `initialStaff`). */
  readonly staff = signal<StaffMember[]>(structuredClone(initialStaff));
  /** Clientes tab of the Clients/Prov module. */
  readonly clients = signal<Client[]>(structuredClone(initialClients));
  /** Proveedores tab of the Clients/Prov module. */
  readonly suppliers = signal<Supplier[]>(structuredClone(initialSuppliers));
  /** Documents of the Orden de Compra module (list + detail views). */
  readonly purchaseOrders = signal<PurchaseOrder[]>(structuredClone(initialPurchaseOrders));
  /** Notificaciones del sistema para el sidebar lateral derecho */
  readonly notifications = signal<NotificationItem[]>([]);
  readonly notificationsOpen = signal(false);
  private notificationsLoading = false;
  readonly deliveryDrivers = signal<DeliveryDriver[]>(structuredClone(initialDeliveryDrivers));
  readonly dispatches = signal<DispatchRecord[]>(structuredClone(initialDispatches));
  readonly isNewSaleModalOpen = signal(false);
  readonly saleCreatedTick = signal(0);

  /** Cantidad de notificaciones no leídas para el badge del header */
  readonly unreadNotificationsCount = computed(
    () => this.notifications().filter((n) => !n.read).length,
  );

  /** Drives the `${theme}` class that the original appended to the root container. */
  readonly themeClass = computed(() => this.theme());

  /** Reactive stand-in for the original `currentView` state. */
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  readonly currentView = computed<ViewMode>(() => {
    const segment = this.currentUrl().split('?')[0].replace(/^\//, '').split('/')[0];
    const match = ALL_VIEW_MODES.find((view) => view === segment);
    return match ?? 'dashboard';
  });

  isViewActive(view: ViewMode): boolean {
    const current = this.currentView();
    // The personal profile belongs to the Users module: keep "Usuarios"
    // highlighted while /profile is on screen.
    if (view === 'users') {
      return current === 'users' || current === 'profile';
    }
    // The Clients/Prov sidebar entry covers both tabs of the module:
    // keep it highlighted while /clients or /suppliers is on screen.
    if (view === 'clients') {
      return current === 'clients' || current === 'suppliers';
    }
    // "Orden de Compra" opens the order list; the document detail and the
    // create form are part of the same module, so all three keep it highlighted.
    if (view === 'purchase-orders') {
      return (
        current === 'purchase-orders' ||
        current === 'purchase-order-detail' ||
        current === 'purchase-order-restock' ||
        current === 'purchase-order'
      );
    }
    return current === view;
  }

  readonly sidebarOpen = signal(false);
  readonly sidebarCollapsed = signal(false);

  toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }

  toggleSidebarCollapsed(): void {
    this.sidebarCollapsed.update((collapsed) => !collapsed);
  }

  closeSidebar(): void {
    this.sidebarOpen.set(false);
  }

  openSidebar(): void {
    this.sidebarOpen.set(true);
  }

  toggleTheme(): void {
    this.theme.update((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      sessionStorage.setItem('icons-theme', next);
      return next;
    });
  }

  setFontSize(size: FontSizeScale): void {
    this.fontSize.set(size);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(AppStore.FONT_SIZE_STORAGE_KEY, size);
      } catch {
        // Ignore storage quota errors
      }
      document.documentElement.setAttribute('data-font-size', size);
    }
  }

  private loadFontSize(): FontSizeScale {
    if (typeof window === 'undefined') return 'normal';
    try {
      const stored = window.localStorage.getItem(AppStore.FONT_SIZE_STORAGE_KEY);
      if (stored === 'medium' || stored === 'large' || stored === 'normal') {
        return stored;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'normal';
  }

  toggleNotifications(): void {
    this.notificationsOpen.update((open) => !open);
  }

  openNotifications(): void {
    this.notificationsOpen.set(true);
  }

  closeNotifications(): void {
    this.notificationsOpen.set(false);
  }

  loadNotifications(): void {
    if (this.notificationsLoading) return;
    this.notificationsLoading = true;
    this.notificationsApi.list({ size: 50 }).subscribe({
      next: (page) => {
        this.notifications.set(page.content.map((n) => this.mapNotification(n)));
        this.notificationsLoading = false;
      },
      error: () => {
        this.notificationsLoading = false;
      },
    });
  }

  markNotificationAsRead(id: string): void {
    this.notifications.update((list) =>
      list.map((item) => (item.id === id ? { ...item, read: true } : item)),
    );
    this.notificationsApi.markAsRead(Number(id)).subscribe();
  }

  markAllNotificationsAsRead(): void {
    this.notifications.update((list) => list.map((item) => ({ ...item, read: true })));
    this.notificationsApi.markAllAsRead().subscribe();
  }

  clearNotification(id: string): void {
    this.notifications.update((list) => list.filter((item) => item.id !== id));
    this.notificationsApi.delete(Number(id)).subscribe();
  }

  clearAllNotifications(): void {
    this.notifications.set([]);
    this.notificationsApi.clearAll().subscribe();
  }

  private mapNotification(res: NotificationResponse): NotificationItem {
    return {
      id: String(res.id),
      title: res.title,
      description: res.description,
      time: this.formatRelativeTime(res.createdAt),
      type: (res.type as NotificationType) || 'system',
      read: res.read,
      link: res.link ?? undefined,
      businessLineName: res.businessLineName,
    };
  }

  private formatRelativeTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMin = Math.floor((now.getTime() - date.getTime()) / 60000);
    if (diffMin < 1) return 'Ahora';
    if (diffMin < 60) return `Hace ${diffMin} min`;
    const diffHour = Math.floor(diffMin / 60);
    if (diffHour < 24) return `Hace ${diffHour}h`;
    const diffDay = Math.floor(diffHour / 24);
    if (diffDay < 7) return `Hace ${diffDay}d`;
    return date.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
  }

  /** Replaces the `onNavigate` callback of the original components. */
  navigate(view: ViewMode): void {
    this.closeSidebar();
    this.closeNotifications();
    void this.router.navigate([`/${view}`]);
  }

  openNewSaleModal(): void {
    this.isNewSaleModalOpen.set(true);
  }

  closeNewSaleModal(): void {
    this.isNewSaleModalOpen.set(false);
  }

  addSale(newSale: SaleRecord, newTx: Transaction): void {
    this.todaySales.update((sales) => [newSale, ...sales]);
    this.transactions.update((tx) => [newTx, ...tx]);
  }

  addOrder(newOrder: OrderItem): void {
    this.orders.update((orders) => [newOrder, ...orders]);
  }

  /** Edit modal of the Sales module (ported from `onUpdateSale`). */
  updateSale(id: string, patch: Partial<SaleRecord>): void {
    const apply = (sale: SaleRecord): SaleRecord =>
      sale.id === id ? { ...sale, ...patch } : sale;
    this.todaySales.update((sales) => sales.map(apply));
    this.historicalSales.update((sales) => sales.map(apply));
  }

  /** Delete confirm modal of the Sales module (ported from `onDeleteSale`). */
  deleteSale(id: string): void {
    const drop = (sales: SaleRecord[]): SaleRecord[] => sales.filter((s) => s.id !== id);
    this.todaySales.update(drop);
    this.historicalSales.update(drop);
  }

  /**
   * "Agrupar en Pedido": stores the new order and removes the grouped records
   * from both sales tables (ported from `onCreateOrderFromSales(newOrder, ids)`).
   */
  createOrderFromSales(order: OrderItem, saleIds: string[]): void {
    const grouped = new Set(saleIds);
    const drop = (sales: SaleRecord[]): SaleRecord[] =>
      sales.filter((s) => !grouped.has(s.id));
    this.orders.update((orders) => [order, ...orders]);
    this.todaySales.update(drop);
    this.historicalSales.update(drop);
  }

  addProduct(newProd: ProductCatalogItem): void {
    this.products.update((products) => [
      { ...newProd, status: this.resolveProductStatus(newProd) },
      ...products,
    ]);
  }

  /**
   * "Editar Producto" del modulo Productos (portado de `onUpdateProduct`).
   * El estado de stock se recalcula con el minimo de compra del producto.
   */
  updateProduct(id: string, patch: Partial<ProductCatalogItem>): void {
    this.products.update((products) =>
      products.map((p) => {
        if (p.id !== id) return p;
        const next = { ...p, ...patch };
        return { ...next, status: this.resolveProductStatus(next) };
      }),
    );
  }

  /** "Nueva Categoria": agrega la categoria a los chips de busqueda (ignora duplicados). */
  addCategory(name: string): void {
    const clean = name.trim();
    if (!clean) return;
    const exists = this.productCategories().some(
      (c) => c.toLowerCase() === clean.toLowerCase(),
    );
    if (exists) return;
    this.productCategories.update((list) => [...list, clean]);
  }

  /**
   * 0 unidades -> agotado, por debajo del minimo de stock -> stock bajo,
   * en otro caso disponible.
   */
  private resolveProductStatus(p: ProductCatalogItem): ProductCatalogItem['status'] {
    if (p.stock <= 0) return 'OUT_OF_STOCK';
    return p.stock <= p.minStock ? 'LOW_STOCK' : 'IN_STOCK';
  }

  setUserProfile(profile: UserProfile): void {
    this.userProfile.set({ ...profile });
  }

  updateStaff(id: string, patch: Partial<StaffMember>): void {
    this.staff.update((list) =>
      list.map((m) => (m.idNumber === id ? { ...m, ...patch } : m)),
    );
  }

  clearStaffActivity(id: string): void {
    this.staff.update((list) =>
      list.map((m) => (m.idNumber === id ? { ...m, activities: [] } : m)),
    );
  }

  addClient(client: Client): void {
    this.clients.update((list) => [client, ...list]);
  }

  updateClient(id: string, patch: Partial<Client>): void {
    this.clients.update((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  addSupplier(supplier: Supplier): void {
    this.suppliers.update((list) => [supplier, ...list]);
  }

  updateSupplier(id: string, patch: Partial<Supplier>): void {
    this.suppliers.update((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  addPurchaseOrder(order: PurchaseOrder): void {
    this.purchaseOrders.update((list) => [order, ...list]);
  }

  deletePurchaseOrder(id: string): void {
    this.purchaseOrders.update((list) => list.filter((po) => po.id !== id));
  }

  updateStock(id: string, newStock: number): void {
    this.products.update((products) =>
      products.map((p) =>
        p.id === id
          ? { ...p, stock: newStock, status: this.resolveProductStatus({ ...p, stock: newStock }) }
          : p,
      ),
    );
  }

  assignDriver(
    dispatchId: string,
    driverId: string,
    priority?: 'NORMAL' | 'URGENTE',
    notes?: string,
    actorName?: string,
  ): void {
    const driver = this.deliveryDrivers().find((d) => d.id === driverId);
    if (!driver) return;
    const now = new Date().toLocaleString('es-ES', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    this.dispatches.update((list) =>
      list.map((d) =>
        d.id === dispatchId
          ? {
              ...d,
              assignedDriverId: driverId,
              status: 'ASIGNADO' as DispatchStatus,
              priority: priority ?? d.priority,
              notes: notes || d.notes,
              assignedAt: now,
              rejectedByDriverName: undefined,
              rejectionReason: undefined,
              history: [
                ...d.history,
                { timestamp: now, event: `Asignado a ${driver.name}`, actor: actorName ?? 'Sistema' },
              ],
            }
          : d,
      ),
    );
  }

  updateDispatchStatus(dispatchId: string, status: DispatchStatus, actorName: string): void {
    const now = new Date().toLocaleString('es-ES', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    const eventMap: Record<string, string> = {
      EN_CAMINO: 'Domiciliario inició ruta de entrega',
      ENTREGADO: 'Entrega confirmada al cliente',
    };
    this.dispatches.update((list) =>
      list.map((d) =>
        d.id === dispatchId
          ? {
              ...d,
              status,
              history: [
                ...d.history,
                { timestamp: now, event: eventMap[status] ?? `Estado cambiado a ${status}`, actor: actorName },
              ],
            }
          : d,
      ),
    );
  }

  rejectDispatch(dispatchId: string, driverName: string, reason: string): void {
    const now = new Date().toLocaleString('es-ES', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    this.dispatches.update((list) =>
      list.map((d) =>
        d.id === dispatchId
          ? {
              ...d,
              status: 'RECHAZADO' as DispatchStatus,
              assignedDriverId: null,
              rejectedByDriverName: driverName,
              rejectionReason: reason,
              history: [...d.history, { timestamp: now, event: `Rechazado: ${reason}`, actor: driverName }],
            }
          : d,
      ),
    );
  }

  reassignDispatch(dispatchId: string, fromDriverName: string, toDriverId: string, reason?: string): void {
    const toDriver = this.deliveryDrivers().find((d) => d.id === toDriverId);
    if (!toDriver) return;
    const now = new Date().toLocaleString('es-ES', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
    this.dispatches.update((list) =>
      list.map((d) =>
        d.id === dispatchId
          ? {
              ...d,
              assignedDriverId: toDriverId,
              status: 'ASIGNADO' as DispatchStatus,
              assignedAt: now,
              history: [
                ...d.history,
                {
                  timestamp: now,
                  event: `Reasignado de ${fromDriverName} a ${toDriver.name}${reason ? ` — ${reason}` : ''}`,
                  actor: 'Freddy60',
                },
              ],
            }
          : d,
      ),
    );
  }

  addDispatch(record: DispatchRecord): void {
    this.dispatches.update((list) => [record, ...list]);
  }

  // ── Scheduled Order Rules ──────────────────────────────────
  readonly isScheduleDrawerOpen = signal(false);
  readonly scheduleDrawerContext = signal<ScheduleDrawerContext | null>(null);

  openScheduleDrawer(ctx: ScheduleDrawerContext): void {
    this.scheduleDrawerContext.set(ctx);
    this.isScheduleDrawerOpen.set(true);
  }

  closeScheduleDrawer(): void {
    this.isScheduleDrawerOpen.set(false);
  }

  // ── Product Price Variants (frontend persistence) ────────────
  private static readonly PRODUCT_VARIANTS_STORAGE_KEY = 'icons_product_price_variants';

  private readonly productVariantsMap = signal<Record<string, ProductPriceVariant[]>>(
    this.loadProductVariants(),
  );

  private loadProductVariants(): Record<string, ProductPriceVariant[]> {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(AppStore.PRODUCT_VARIANTS_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, ProductPriceVariant[]>) : {};
    } catch {
      return {};
    }
  }

  getProductPriceVariants(productId: string | number | null | undefined): ProductPriceVariant[] {
    if (productId == null) return [];
    return this.productVariantsMap()[String(productId)] ?? [];
  }

  setProductPriceVariants(productId: string | number, variants: ProductPriceVariant[]): void {
    const key = String(productId);
    const next = { ...this.productVariantsMap() };
    if (variants.length > 0) {
      next[key] = variants.map((v) => ({ ...v }));
    } else {
      delete next[key];
    }
    this.productVariantsMap.set(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(AppStore.PRODUCT_VARIANTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  // ── Sale Price Variant Metadata (frontend persistence) ──────
  private static readonly SALE_PRICE_META_STORAGE_KEY = 'icons_sale_price_meta';

  private readonly salePriceMetaMap = signal<Record<string, SalePriceMeta>>(
    this.loadSalePriceMeta(),
  );

  private loadSalePriceMeta(): Record<string, SalePriceMeta> {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(AppStore.SALE_PRICE_META_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, SalePriceMeta>) : {};
    } catch {
      return {};
    }
  }

  getSalePriceMeta(saleKey: string | number | null | undefined): SalePriceMeta | undefined {
    if (saleKey == null) return undefined;
    return this.salePriceMetaMap()[String(saleKey)];
  }

  setSalePriceMeta(saleKey: string | number, meta: SalePriceMeta): void {
    const key = String(saleKey);
    const next = { ...this.salePriceMetaMap(), [key]: { ...meta } };
    this.salePriceMetaMap.set(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(AppStore.SALE_PRICE_META_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  removeSalePriceMeta(saleKey: string | number | null | undefined): void {
    if (saleKey == null) return;
    const key = String(saleKey);
    if (!(key in this.salePriceMetaMap())) return;
    const next = { ...this.salePriceMetaMap() };
    delete next[key];
    this.salePriceMetaMap.set(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(AppStore.SALE_PRICE_META_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
    }
  }
}

export interface SalePriceMeta {
  unitPrice: number;
  baseUnitPrice: number;
  costUnitPrice: number;
  priceVariantLabel: string;
}

export interface ScheduleDrawerContext {
  supplierId: number | null;
  supplier: string;
  orderNumber: string;
  templateOrderId: number | null;
  paymentMethod: string;
  itemsCount: number;
  estimatedTotal: number;
}
