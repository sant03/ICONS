import {
  AfterViewInit,
  Component,
  computed,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import {
  LucideAlertCircle,
  LucideArrowLeft,
  LucideCheckCircle,
  LucideChevronLeft,
  LucideChevronRight,
  LucideClock,
  LucideFileCheck,
  LucideFilter,
  LucideGripVertical,
  LucideGrid,
  LucidePackage,
  LucideSearch,
  LucideSparkles,
  LucideTrash2,
  LucideWallet,
  LucideArrowUp,
  LucideX,
} from '@lucide/angular';
import { CustomSelectComponent, SelectOption } from '../../shared/ui/custom-select/custom-select';
import { CustomDatePickerComponent } from '../../shared/ui/custom-datepicker/custom-datepicker';
import { AvailableCapitalDialog } from '../../shared/ui/available-capital-dialog/available-capital-dialog';
import { ProductPickerDrawerComponent } from '../../shared/ui/product-picker-drawer/product-picker-drawer';
import { ScheduleOrderDrawer } from '../../shared/ui/schedule-order-drawer/schedule-order-drawer';
import { AppStore } from '../../core/state/app-store';
import { AuthService } from '../../core/auth/auth.service';
import {
  EMPTY_FINANCIAL_SNAPSHOT,
  FinancialOverviewService,
  FinancialSnapshot,
} from '../../core/services/financial-overview.service';
import { PurchaseOrdersApi, CreatePurchaseOrderRequest } from '../../core/api/purchase-orders.api';
import { SuppliersApi, SupplierResponse } from '../../core/api/suppliers.api';
import { ProductResponse, ProductsApi } from '../../core/api/products.api';
import { DataCacheService } from '../../core/services/data-cache.service';
import { BusinessLineService } from '../../core/services/business-line.service';

function localIsoDate(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface OrderLineItem {
  id: string;
  productId: number;
  description: string;
  quantity: number;
  unitPrice: number;
}

interface CatalogProduct {
  id: string;
  code: string;
  name: string;
  category: string;
  stockText: string;
  stock: number;
  minStock: number;
  price: number;
}

@Component({
  selector: 'app-purchase-order-view',
  imports: [
    FormsModule,
    CustomSelectComponent,
    CustomDatePickerComponent,
    AvailableCapitalDialog,
    ProductPickerDrawerComponent,
    ScheduleOrderDrawer,
    LucideAlertCircle,
    LucideArrowLeft,
    LucideCheckCircle,
    LucideChevronLeft,
    LucideChevronRight,
    LucideClock,
    LucideFileCheck,
    LucideFilter,
    LucideGripVertical,
    LucideGrid,
    LucidePackage,
    LucideSearch,
    LucideSparkles,
    LucideTrash2,
    LucideWallet,
    LucideArrowUp,
    LucideX,
  ],
  templateUrl: './purchase-order-view.html',
})
export class PurchaseOrderView implements OnInit, AfterViewInit, OnDestroy {
  protected readonly store = inject(AppStore);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseOrdersApi);
  private readonly suppliersApi = inject(SuppliersApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly dataCache = inject(DataCacheService);
  private readonly financialOverview = inject(FinancialOverviewService);
  private readonly route = inject(ActivatedRoute);
  protected readonly blService = inject(BusinessLineService);
  private businessLineLocked = false;

  protected readonly viewScroll = viewChild<ElementRef<HTMLElement>>('viewScroll');
  protected readonly showScrollTop = signal(false);

  protected onViewScroll(event: Event): void {
    this.showScrollTop.set((event.target as HTMLElement).scrollTop > 500);
  }

  protected scrollToTop(): void {
    this.viewScroll()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected readonly formBusinessLineId = signal<number | null>(null);
  protected readonly blOptions = computed<SelectOption[]>(() =>
    this.blService.businessLines().map((bl) => ({ value: bl.id, label: bl.name }))
  );

  protected readonly canCreate = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PURCHASE_ORDERS_CREATE') ?? false
  );
  protected readonly canEdit = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PURCHASE_ORDERS_EDIT') ?? false
  );

  protected readonly editingOrderId = signal<number | null>(null);
  protected readonly isEditMode = computed(() => this.editingOrderId() !== null);
  protected readonly isLoadingOrder = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly isCapitalDialogOpen = signal(false);
  private readonly editSupplierFallback = signal<{ id?: number; name: string; address?: string; phone?: string; email?: string } | null>(null);

  private readonly apiSuppliers = signal<SupplierResponse[]>([]);
  protected readonly supplierOptions = computed(() => this.apiSuppliers().map((s) => s.name));
  protected readonly apiProducts = signal<ProductResponse[]>([]);
  protected readonly allProducts = signal<CatalogProduct[]>([]);
  protected readonly isLoadingProducts = signal(true);

  protected readonly poSearch = signal('');
  protected readonly poCategory = signal('');
  protected readonly poStockStatus = signal('');

  protected readonly categoryOptions = computed(() => {
    const cats = [...new Set(this.allProducts().map((p) => p.category))].filter(Boolean).sort();
    return ['Todas', ...cats];
  });
  protected readonly stockStatusOptions = ['Todos', 'En Stock', 'Stock Bajo', 'Agotado'];

  protected readonly availableProducts = computed(() => {
    let products = this.allProducts();
    const search = this.poSearch().trim().toLowerCase();
    if (search) {
      products = products.filter(
        (p) => p.name.toLowerCase().includes(search) || p.code.toLowerCase().includes(search),
      );
    }
    const cat = this.poCategory();
    if (cat && cat !== 'Todas') {
      products = products.filter((p) => p.category === cat);
    }
    const status = this.poStockStatus();
    if (status && status !== 'Todos') {
      if (status === 'En Stock') products = products.filter((p) => p.stock >= 5);
      else if (status === 'Stock Bajo') products = products.filter((p) => p.stock > 0 && p.stock <= p.minStock);
      else if (status === 'Agotado') products = products.filter((p) => p.stock === 0);
    }
    return products;
  });

  protected readonly activeFilterCount = computed(() => {
    let count = 0;
    if (this.poSearch().trim()) count++;
    if (this.poCategory() && this.poCategory() !== 'Todas') count++;
    if (this.poStockStatus() && this.poStockStatus() !== 'Todos') count++;
    return count;
  });

  protected readonly supplier = signal('');
  protected readonly creationDate = signal(localIsoDate(new Date()));
  protected readonly receptionDate = signal('');
  protected readonly madeBy = signal('');
  protected readonly department = signal('');
  protected readonly departmentOptions = ['Operaciones', 'Logística', 'Ventas', 'Administración'];
  protected readonly paymentMethod = signal('');
  protected readonly paymentMethodOptions = ['Transferencia', 'Efectivo', 'Crédito 30 días'];

  protected readonly selectedSupplier = computed(() => {
    const name = this.supplier();
    return this.apiSuppliers().find((s) => s.name === name) ?? null;
  });

  protected readonly productsContainer = viewChild<ElementRef<HTMLDivElement>>('productsContainer');
  protected readonly poProductPicker = viewChild<ProductPickerDrawerComponent>('poProductPicker');
  protected readonly canScrollLeft = signal(false);
  protected readonly canScrollRight = signal(true);

  protected readonly isDragging = signal(false);
  protected readonly isOverDropZone = signal(false);
  protected readonly justDropped = signal(false);
  private draggedProduct: CatalogProduct | null = null;

  protected readonly lineItems = signal<OrderLineItem[]>([]);

  protected readonly totalEstimate = computed(() =>
    this.lineItems().reduce((acc, item) => acc + item.quantity * item.unitPrice, 0),
  );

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

  protected readonly exceedsCapital = computed(() =>
    this.totalEstimate() > 0 && this.totalEstimate() > this.availableCapital()
  );

  protected readonly capitalExcess = computed(() =>
    Math.max(0, this.totalEstimate() - this.availableCapital())
  );

  protected readonly toastOpen = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly toastType = signal<'success' | 'error'>('success');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    if (!this.businessLineLocked) {
      this.blService.lockSwitching();
      this.businessLineLocked = true;
    }
    this.suppliersApi.list({ size: 500 }).subscribe({
      next: (page) => this.apiSuppliers.set(page.content),
      error: (err) => this.showToast(err?.error?.detail ?? 'Error al cargar proveedores', 'error'),
    });
    this.dataCache.getProducts().subscribe({
      next: (page) => {
        this.apiProducts.set(page.content);
        this.allProducts.set(
          page.content
            .filter((p) => {
              // Solo se excluye la variante unidad vinculada al paquete: esa
              // se repone abriendo paquetes. El paquete sí debe poder agregarse
              // a la orden de compra, igual que una unidad solitaria.
              const isLinkedUnitVariant = p.linkedProductId != null && p.unitsPerPackage == null;
              return !p.blocked && !isLinkedUnitVariant;
            })
            .map((p) => ({
              id: String(p.id),
              code: p.code,
              name: p.reference,
              category: p.categoryName,
              stockText: p.stock === 0 ? 'AGOTADO' : p.stock <= p.minStock ? `SOLO ${p.stock}` : `STOCK: ${p.stock}`,
              stock: p.stock,
              minStock: p.minStock,
              price: p.purchasePrice,
            })),
        );
        this.isLoadingProducts.set(false);
      },
      error: (err) => {
        this.isLoadingProducts.set(false);
        this.showToast(err?.error?.detail ?? 'Error al cargar productos', 'error');
      },
    });

    this.financialOverview.loadSnapshot().subscribe({
      next: (snap) => this.financialSnapshot.set(snap),
    });

    this.formBusinessLineId.set(this.blService.activeBusinessLineId());

    const idParam = this.route.snapshot.paramMap.get('id');
    const editId = idParam ? parseInt(idParam, 10) : NaN;
    if (editId && !isNaN(editId)) {
      this.loadOrderForEdit(editId);
    }
  }

  ngOnDestroy(): void {
    if (this.businessLineLocked) {
      this.blService.unlockSwitching();
      this.businessLineLocked = false;
    }
  }

  private loadOrderForEdit(id: number): void {
    this.isLoadingOrder.set(true);
    this.api.getById(id).subscribe({
      next: (po) => {
        if (po.status !== 'PENDIENTE' && po.status !== 'DISPONIBLE') {
          this.isLoadingOrder.set(false);
          this.showToast('Solo se pueden editar órdenes en estado Pendiente o Disponible', 'error');
          setTimeout(() => this.store.navigate('purchase-orders'), 600);
          return;
        }
        this.editingOrderId.set(id);
        this.supplier.set(po.supplierName ?? '');
        this.editSupplierFallback.set({
          id: po.supplierId ?? undefined,
          name: po.supplierName ?? '',
          address: po.supplierAddress ?? undefined,
          phone: po.supplierPhone ?? undefined,
          email: po.supplierEmail ?? undefined,
        });
        this.creationDate.set(po.date ?? localIsoDate(new Date()));
        this.receptionDate.set(po.receptionDate ?? '');
        this.madeBy.set(po.madeBy ?? '');
        this.department.set(po.area ?? '');
        this.paymentMethod.set(po.paymentMethod ?? '');
        this.lineItems.set(
          po.items.map((item, idx) => ({
            id: String(item.id ?? `${Date.now()}-${idx}`),
            productId: item.productId,
            description: item.productName,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
        );
        this.isLoadingOrder.set(false);
      },
      error: (err) => {
        this.isLoadingOrder.set(false);
        this.showToast(err?.error?.detail ?? 'Error al cargar la orden para edición', 'error');
        setTimeout(() => this.store.navigate('purchase-orders'), 600);
      },
    });
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.checkScroll(), 100);
  }

  protected checkScroll(): void {
    const el = this.productsContainer()?.nativeElement;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    this.canScrollLeft.set(scrollLeft > 10);
    this.canScrollRight.set(scrollLeft < scrollWidth - clientWidth - 10);
  }

  protected scrollProducts(direction: 'left' | 'right'): void {
    const el = this.productsContainer()?.nativeElement;
    if (!el) return;
    el.scrollBy({
      left: direction === 'right' ? 240 : -240,
      behavior: 'smooth',
    });
    setTimeout(() => this.checkScroll(), 350);
  }

  protected openAllProductsDrawer(): void {
    this.poProductPicker()?.open();
  }

  protected onPickerProductSelected(productId: number): void {
    const found = this.allProducts().find((p) => p.id === String(productId));
    if (found) {
      this.addProductToPO(found);
    }
  }

  protected clearFilters(): void {
    this.poSearch.set('');
    this.poCategory.set('');
    this.poStockStatus.set('');
  }

  protected onDragStart(event: DragEvent, product: CatalogProduct): void {
    this.draggedProduct = product;
    this.isDragging.set(true);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData('text/plain', product.id);
      const el = event.target as HTMLElement;
      const ghost = el.cloneNode(true) as HTMLElement;
      ghost.style.width = `${el.offsetWidth}px`;
      ghost.style.opacity = '0.9';
      ghost.style.transform = 'rotate(3deg) scale(1.05)';
      ghost.style.borderColor = 'rgb(6, 182, 212)';
      ghost.style.boxShadow = '0 20px 40px rgba(6, 182, 212, 0.3)';
      document.body.appendChild(ghost);
      event.dataTransfer.setDragImage(ghost, el.offsetWidth / 2, el.offsetHeight / 2);
      requestAnimationFrame(() => document.body.removeChild(ghost));
    }
  }

  protected onDragEnd(): void {
    this.isDragging.set(false);
    this.isOverDropZone.set(false);
    this.draggedProduct = null;
  }

  protected onDropZoneDragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    this.isOverDropZone.set(true);
  }

  protected onDropZoneDragLeave(event: DragEvent): void {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      this.isOverDropZone.set(false);
    }
  }

  protected onDropZoneDrop(event: DragEvent): void {
    event.preventDefault();
    this.isOverDropZone.set(false);
    if (this.draggedProduct) {
      this.addProductToPO(this.draggedProduct);
      this.justDropped.set(true);
      setTimeout(() => this.justDropped.set(false), 600);
    }
    this.draggedProduct = null;
    this.isDragging.set(false);
  }

  protected addProductToPO(prod: CatalogProduct): void {
    const prodId = parseInt(prod.id, 10);
    this.lineItems.update((items) => {
      const existing = items.find((item) => item.productId === prodId);
      if (existing) {
        return items.map((item) =>
          item.productId === prodId ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }
      return [
        ...items,
        { id: Date.now().toString(), productId: prodId, description: prod.name, quantity: 1, unitPrice: prod.price },
      ];
    });
  }

  protected changeQuantity(id: string, newQty: number): void {
    this.lineItems.update((items) =>
      newQty <= 0
        ? items.filter((i) => i.id !== id)
        : items.map((i) => (i.id === id ? { ...i, quantity: newQty } : i)),
    );
  }

  protected removeItem(id: string): void {
    this.lineItems.update((items) => items.filter((i) => i.id !== id));
  }

  protected submitOrder(): void {
    if (this.isSubmitting()) return;
    const supplierObj = this.selectedSupplier() ?? this.editSupplierFallback();
    if (!supplierObj || !supplierObj.name?.trim()) {
      this.showToast('Selecciona un proveedor', 'error');
      return;
    }
    if (this.lineItems().length === 0) {
      this.showToast('Agrega al menos un producto a la orden', 'error');
      return;
    }
    if (!this.madeBy().trim()) {
      this.showToast('El campo "Elaborado por" es obligatorio', 'error');
      return;
    }

    const request: CreatePurchaseOrderRequest = {
      supplierId: supplierObj.id ?? 0,
      supplierName: supplierObj.name,
      supplierAddress: supplierObj.address,
      supplierPhone: supplierObj.phone,
      supplierEmail: supplierObj.email,
      date: this.creationDate(),
      madeOn: this.creationDate(),
      receptionDate: this.receptionDate() || undefined,
      madeBy: this.madeBy().trim(),
      area: this.department() || undefined,
      paymentMethod: this.paymentMethod() || undefined,
      businessLineId: this.formBusinessLineId() ?? undefined,
      items: this.lineItems().map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
    };

    this.isSubmitting.set(true);
    const editId = this.editingOrderId();
    const req$ = editId ? this.api.update(editId, request) : this.api.create(request);

    req$.subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.showToast(
          editId ? 'Orden de compra actualizada exitosamente' : 'Orden de compra creada exitosamente',
          'success',
        );
        setTimeout(() => this.store.navigate('purchase-orders'), 500);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.showToast(err?.error?.detail ?? (editId ? 'Error al actualizar la orden' : 'Error al crear la orden'), 'error');
      },
    });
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
    this.store.openScheduleDrawer({
      supplierId: this.selectedSupplier()?.id ?? null,
      supplier: this.supplier() || 'Global Logistics S.A.',
      orderNumber: 'Nueva',
      templateOrderId: null,
      paymentMethod: this.paymentMethod() || 'Transferencia',
      itemsCount: this.lineItems().length,
      estimatedTotal: this.totalEstimate(),
    });
  }
}
