import { AfterViewInit, Component, computed, effect, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomSelectComponent } from '../../shared/ui/custom-select/custom-select';
import {
  LucideAlertCircle,
  LucideAlertTriangle,
  LucideArrowDownToLine,
  LucideArrowUp,
  LucideChevronLeft,
  LucideChevronRight,
  LucideBarcode,
  LucideBoxes,
  LucideCamera,
  LucideCheckCircle,
  LucideDollarSign,
  LucideEdit,
  LucideFileDown,
  LucideFolderPlus,
  LucideImage,
  LucideLink,
  LucidePackage,
  LucidePackageOpen,
  LucidePlus,
  LucideRotateCcw,
  LucideSearch,
  LucideShoppingCart,
  LucideSparkles,
  LucideTag,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import { AvatarConfig, ProductCatalogItem, ProductPriceVariant, ProductUnit } from '../../core/models/types';
import { UploadPhotoModalComponent } from '../../shared/ui/upload-photo-modal/upload-photo-modal';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';
import { StorageUrlPipe } from '../../shared/pipes/resolve-storage-url.pipe';
import { AppStore } from '../../core/state/app-store';
import { AuthService } from '../../core/auth/auth.service';
import { ProductsApi, ProductResponse, CategoriesApi, CategoryResponse } from '../../core/api';
import { DataCacheService } from '../../core/services/data-cache.service';
import { BusinessLineService } from '../../core/services/business-line.service';
import { SelectOption } from '../../shared/ui/custom-select/custom-select';
import { SortPopoverComponent, SortPopoverOption } from '../../shared/ui/sort-popover/sort-popover';

type ProductSortOption = 'default' | 'alpha_asc' | 'alpha_desc' | 'price_desc' | 'price_asc' | 'stock_desc' | 'stock_asc';

@Component({
  selector: 'app-products-view',
  imports: [
    DecimalPipe,
    FormsModule,
    CustomSelectComponent,
    SwipeDismissDirective,
    UploadPhotoModalComponent,
    SortPopoverComponent,
    StorageUrlPipe,
    LucideAlertCircle,
    LucideAlertTriangle,
    LucideArrowDownToLine,
    LucideArrowUp,
    LucideChevronLeft,
    LucideChevronRight,
    LucideBarcode,
    LucideBoxes,
    LucideCamera,
    LucideCheckCircle,
    LucideDollarSign,
    LucideEdit,
    LucideFileDown,
    LucideFolderPlus,
    LucideImage,
    LucideLink,
    LucidePackage,
    LucidePackageOpen,
    LucidePlus,
    LucideRotateCcw,
    LucideSearch,
    LucideShoppingCart,
    LucideSparkles,
    LucideTag,
    LucideTrash2,
    LucideX,
  ],
  templateUrl: './products-view.html',
})
export class ProductsView implements OnInit, AfterViewInit {
  protected readonly store = inject(AppStore);
  private readonly productsApi = inject(ProductsApi);
  private readonly dataCache = inject(DataCacheService);
  private readonly categoriesApi = inject(CategoriesApi);
  private readonly auth = inject(AuthService);
  protected readonly blService = inject(BusinessLineService);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    effect(() => {
      this.blService.activeBusinessLineId();
      this.reloadProducts();
      this.reloadCategories();
    });
  }

  protected readonly canCreate = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PRODUCTS_CREATE') ?? false
  );
  protected readonly canEdit = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PRODUCTS_EDIT') ?? false
  );
  protected readonly canDelete = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PRODUCTS_DELETE') ?? false
  );
  protected readonly canDeleteSelected = computed(() => {
    const p = this.selectedProduct();
    if (!p) return false;
    return !(p.unitsPerPackage != null && p.linkedProductId != null);
  });
  protected readonly canWrite = computed(() => this.canCreate() || this.canEdit() || this.canDelete());

  protected readonly isLoading = signal(true);
  protected readonly products = signal<ProductCatalogItem[]>([]);
  protected readonly apiCategories = signal<CategoryResponse[]>([]);

  protected readonly allCategory = 'Todas';

  protected readonly searchTerm = signal('');
  protected readonly selectedCategory = signal(this.allCategory);
  protected readonly stockFilter = signal<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');

  protected readonly selectedProductId = signal<string | null>(null);
  protected readonly isProductModalOpen = signal(false);
  protected readonly productModalAnimatingOut = signal(false);
  protected readonly isCategoryModalOpen = signal(false);
  protected readonly categoryModalAnimatingOut = signal(false);
  protected readonly editingProductId = signal<string | null>(null);
  protected readonly newCategoryName = signal('');
  protected readonly editingCategoryId = signal<number | null>(null);
  protected readonly editingCategoryName = signal('');
  protected readonly categorySaving = signal(false);

  protected readonly deletePopupOpen = signal(false);
  protected readonly deletePopupAnimatingOut = signal(false);

  protected readonly toastOpen = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly toastType = signal<'success' | 'error'>('success');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly reference = signal('');
  protected readonly code = signal('1247');
  protected readonly category = signal('');
  protected readonly stock = signal(10);
  protected readonly salePrice = signal(1500);
  protected readonly purchasePrice = signal(1000);
  protected readonly priceVariants = signal<ProductPriceVariant[]>([]);
  protected readonly variantLabel = signal('');
  protected readonly variantPrice = signal(0);
  protected readonly baseProfit = computed(() => this.salePrice() - this.purchasePrice());
  protected readonly baseMarginPct = computed(() => {
    const price = this.salePrice();
    const cost = this.purchasePrice();
    return price > 0 ? ((price - cost) / price) * 100 : 0;
  });
  protected readonly minPurchase = signal(10);
  protected readonly minStock = signal(0);
  protected readonly unit = signal<ProductUnit>('Und');
  protected readonly productImageUrl = signal<string | null>(null);
  protected readonly isPhotoModalOpen = signal(false);

  protected readonly units: ProductUnit[] = ['Und', 'Pqt', 'Kg', 'Lb'];

  protected readonly sellsByPackageAndUnit = signal(false);
  protected readonly hadLinkedProduct = signal(false);
  protected readonly editingLinkedProductId = signal<number | null>(null);
  protected readonly unitsPerPackage = signal(1);
  protected readonly unitSalePrice = signal(0);
  protected readonly unitPurchasePrice = signal(0);

  protected readonly productSaving = signal(false);
  protected readonly breakPackageOpen = signal(false);
  protected readonly breakPackageAnimatingOut = signal(false);
  protected readonly breakQuantity = signal(1);
  protected readonly formBusinessLineIds = signal<number[]>([]);
  protected readonly blOptions = computed<SelectOption[]>(() =>
    this.blService.businessLines().map((bl) => ({ value: bl.id, label: bl.name }))
  );
  protected readonly categoryBusinessLineIds = signal<number[]>([]);

  protected readonly chipsContainer = viewChild<ElementRef<HTMLElement>>('chipsContainer');
  protected readonly productsScroll = viewChild<ElementRef<HTMLElement>>('productsScroll');
  protected readonly canScrollLeft = signal(false);
  protected readonly canScrollRight = signal(false);
  protected readonly showScrollTop = signal(false);

  protected readonly categoryNames = computed(() => (this.apiCategories() ?? []).map((c) => c.name));

  protected readonly categories = computed(() => [
    this.allCategory,
    ...this.categoryNames(),
  ]);

  protected readonly formCategories = computed(() => this.categories().slice(1));

  ngAfterViewInit(): void {
    this.updateChipsScroll();
  }

  protected updateChipsScroll(): void {
    const el = this.chipsContainer()?.nativeElement;
    if (!el) return;
    this.canScrollLeft.set(el.scrollLeft > 0);
    this.canScrollRight.set(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }

  protected scrollChips(direction: 'left' | 'right'): void {
    const el = this.chipsContainer()?.nativeElement;
    if (!el) return;
    el.scrollBy({ left: direction === 'left' ? -200 : 200, behavior: 'smooth' });
    setTimeout(() => this.updateChipsScroll(), 350);
  }

  protected onProductsScroll(event: Event): void {
    const el = event.target as HTMLElement;
    this.showScrollTop.set(el.scrollTop > 500);
  }

  protected scrollToTop(): void {
    this.productsScroll()?.nativeElement.scrollTo({ top: 0, behavior: 'smooth' });
  }

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap.get('search');
    if (q) this.searchTerm.set(q);

    this.reloadCategories();
    this.dataCache.getProducts().subscribe({
      next: (page) => {
        this.products.set(page.content.map((p) => this.mapProduct(p)));
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.showToast(err?.error?.detail ?? 'Error al cargar productos', 'error');
      },
    });
  }

  protected clearFilters(): void {
    this.searchTerm.set('');
    this.selectedCategory.set(this.allCategory);
    this.stockFilter.set('all');
  }

  private mapProduct(p: ProductResponse): ProductCatalogItem {
    const status: ProductCatalogItem['status'] =
      p.stock <= 0 ? 'OUT_OF_STOCK' : p.stock <= p.minStock ? 'LOW_STOCK' : 'IN_STOCK';
    const category = p.categoryName
      ?? this.apiCategories().find((c) => c.id === p.categoryId)?.name
      ?? '';
    const variants = (p.priceVariants ?? []).map((v) => ({ id: v.id, label: v.label, price: Number(v.price) }));
    return {
      id: String(p.id),
      name: p.reference,
      code: p.code,
      stock: p.stock,
      unitPrice: p.salePrice,
      purchasePrice: p.purchasePrice,
      priceVariants: variants.length > 0 ? variants : undefined,
      minPurchase: p.minPurchase,
      minStock: p.minStock,
      unit: (p.unit as ProductUnit) || 'Und',
      status,
      category,
      imageUrl: p.imageUrl,
      linkedProductId: p.linkedProductId,
      unitsPerPackage: p.unitsPerPackage,
      linkedProductCode: p.linkedProductCode,
      linkedProductReference: p.linkedProductReference,
      totalPackagesOpened: p.totalPackagesOpened,
      linkedProductStock: p.linkedProductStock,
      businessLineIds: p.businessLineIds,
    };
  }

  protected readonly sortOption = signal<ProductSortOption>('default');
  protected readonly sortOptions: readonly SortPopoverOption<ProductSortOption>[] = [
    { value: 'default', label: 'Por defecto' },
    { value: 'alpha_asc', label: 'Nombre A-Z' },
    { value: 'alpha_desc', label: 'Nombre Z-A' },
    { value: 'price_desc', label: 'Mayor precio' },
    { value: 'price_asc', label: 'Menor precio' },
    { value: 'stock_desc', label: 'Mayor stock' },
    { value: 'stock_asc', label: 'Menor stock' },
  ];

  private compareProducts(a: ProductCatalogItem, b: ProductCatalogItem, sort: ProductSortOption): number {
    switch (sort) {
      case 'alpha_asc':
        return a.name.localeCompare(b.name) || a.code.localeCompare(b.code);
      case 'alpha_desc':
        return b.name.localeCompare(a.name) || b.code.localeCompare(a.code);
      case 'price_desc':
        return b.unitPrice - a.unitPrice || a.name.localeCompare(b.name);
      case 'price_asc':
        return a.unitPrice - b.unitPrice || a.name.localeCompare(b.name);
      case 'stock_desc':
        return b.stock - a.stock || a.name.localeCompare(b.name);
      case 'stock_asc':
        return a.stock - b.stock || a.name.localeCompare(b.name);
      default:
        return 0;
    }
  }

  protected readonly filteredProducts = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const category = this.selectedCategory();
    const filtered = this.products().filter((p) => {
      const matchesTerm =
        !term ||
        p.name.toLowerCase().includes(term) ||
        p.code.toLowerCase().includes(term);
      const matchesCategory = category === this.allCategory || p.category === category;
      const filter = this.stockFilter();
      const matchesStock =
        filter === 'all' ||
        (filter === 'in_stock' && p.status === 'IN_STOCK') ||
        (filter === 'low_stock' && p.status === 'LOW_STOCK') ||
        (filter === 'out_of_stock' && p.status === 'OUT_OF_STOCK');
      return matchesTerm && matchesCategory && matchesStock;
    });
    const sort = this.sortOption();
    if (sort === 'default') return filtered;
    return [...filtered].sort((a, b) => this.compareProducts(a, b, sort));
  });

  protected readonly groupedProducts = computed(() => {
    const sort = this.sortOption();
    // Se mantiene la agrupación por categorías; el criterio elegido se aplica
    // a los productos dentro de cada categoría. "Por defecto" conserva el
    // orden por precio ascendente que ya tenían los grupos.
    const effectiveSort: ProductSortOption = sort === 'default' ? 'price_asc' : sort;

    const groups = new Map<string, ProductCatalogItem[]>();
    for (const product of this.filteredProducts()) {
      const bucket = groups.get(product.category);
      if (bucket) bucket.push(product);
      else groups.set(product.category, [product]);
    }
    return this.categories()
      .filter((cat) => cat !== this.allCategory && groups.has(cat))
      .map((cat) => ({
        category: cat,
        products: [...(groups.get(cat) ?? [])].sort((a, b) => this.compareProducts(a, b, effectiveSort)),
      }));
  });

  protected readonly selectedProduct = computed<ProductCatalogItem | null>(() => {
    const list = this.products();
    const id = this.selectedProductId();
    return list.find((p) => p.id === id) ?? list.at(0) ?? null;
  });

  protected readonly hasDetailVisible = computed(
    () => !this.isLoading() && this.filteredProducts().length > 0 && this.selectedProduct() !== null,
  );

  protected readonly isEditing = computed(() => this.editingProductId() !== null);

  protected stockLabel(product: ProductCatalogItem): string {
    if (product.status === 'OUT_OF_STOCK') return 'AGOTADO';
    return product.status === 'LOW_STOCK' ? 'STOCK BAJO' : 'DISPONIBLE';
  }

  protected readonly isMobileDrawerOpen = signal(false);
  protected readonly isMobileDrawerReady = signal(false);

  protected selectProduct(product: ProductCatalogItem): void {
    this.selectedProductId.set(product.id);
    this.isMobileDrawerReady.set(true);
    this.isMobileDrawerOpen.set(true);
  }

  protected closeMobileDrawer(): void {
    this.isMobileDrawerOpen.set(false);
  }

  protected openProductModal(): void {
    this.editingProductId.set(null);
    const activeFilter = this.selectedCategory();
    const preselected = activeFilter !== this.allCategory ? activeFilter : '';
    this.reference.set('');
    this.code.set('');
    this.category.set(preselected);
    this.stock.set(0);
    this.salePrice.set(0);
    this.purchasePrice.set(0);
    this.priceVariants.set([]);
    this.variantLabel.set('');
    this.variantPrice.set(0);
    this.minPurchase.set(1);
    this.minStock.set(0);
    this.unit.set('Und');
    this.productImageUrl.set(null);
    this.sellsByPackageAndUnit.set(false);
    this.unitsPerPackage.set(1);
    this.unitSalePrice.set(0);
    this.unitPurchasePrice.set(0);
    this.formBusinessLineIds.set(this.blService.activeBusinessLineId() != null ? [this.blService.activeBusinessLineId()!] : []);
    this.productModalAnimatingOut.set(false);
    this.isProductModalOpen.set(true);
  }

  protected openEditProduct(product: ProductCatalogItem): void {
    this.editingProductId.set(product.id);
    this.reference.set(product.name);
    this.code.set(product.code);
    this.category.set(product.category);
    this.stock.set(product.stock);
    this.salePrice.set(product.unitPrice);
    this.purchasePrice.set(product.purchasePrice);
    const existingVariants = product.priceVariants ?? [];
    this.priceVariants.set(existingVariants.map((v) => ({ ...v })));
    this.variantLabel.set('');
    this.variantPrice.set(product.unitPrice);
    this.minPurchase.set(product.minPurchase);
    this.minStock.set(product.minStock);
    this.unit.set(product.unit);
    this.productImageUrl.set(product.imageUrl ?? null);
    this.sellsByPackageAndUnit.set(!!product.linkedProductId);
    this.hadLinkedProduct.set(!!product.linkedProductId);
    this.editingLinkedProductId.set(product.linkedProductId ?? null);
    this.unitsPerPackage.set(product.unitsPerPackage ?? 1);
    this.unitSalePrice.set(0);
    this.unitPurchasePrice.set(0);
    this.formBusinessLineIds.set(product.businessLineIds?.length ? [...product.businessLineIds] : (this.blService.activeBusinessLineId() != null ? [this.blService.activeBusinessLineId()!] : []));
    if (product.linkedProductId) {
      this.productsApi.getById(product.linkedProductId).subscribe({
        next: (linked) => {
          this.unitSalePrice.set(linked.salePrice);
          this.unitPurchasePrice.set(linked.purchasePrice);
          if (product.unitsPerPackage == null && linked.unitsPerPackage != null) {
            this.unitsPerPackage.set(linked.unitsPerPackage);
          }
        },
      });
    }
    this.productModalAnimatingOut.set(false);
    this.isProductModalOpen.set(true);
  }

  protected closeProductModal(): void {
    this.productModalAnimatingOut.set(true);
    setTimeout(() => {
      this.isProductModalOpen.set(false);
      this.productModalAnimatingOut.set(false);
    }, 220);
  }

  protected onProductModalBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeProductModal();
  }

  protected saveProduct(): void {
    const reference = this.reference().trim();
    if (!reference || !this.category() || this.productSaving()) return;
    const minPurchase = Math.max(1, this.minPurchase());
    const minStock = Math.max(0, this.minStock());
    if (minPurchase <= minStock) {
      this.showToast('El mínimo de compra debe ser mayor que el mínimo en stock', 'error');
      return;
    }
    this.productSaving.set(true);
    const catObj = this.apiCategories().find((c) => c.name === this.category());
    const editingId = this.editingProductId();
    const variantsToSave = this.priceVariants()
      .map((v) => ({ label: v.label.trim(), price: Number(v.price) }))
      .filter((v) => !!v.label && !Number.isNaN(v.price) && v.price >= 0);
    if (editingId) {
      const sel = this.selectedProduct();
      const isPackageSide = sel?.unitsPerPackage != null;
      this.productsApi.update(Number(editingId), {
        reference,
        categoryId: catObj?.id,
        stock: Math.max(0, this.stock()),
        minPurchase,
        minStock,
        purchasePrice: this.purchasePrice(),
        salePrice: this.salePrice(),
        unit: this.unit(),
        imageUrl: this.productImageUrl() ?? undefined,
        priceVariants: variantsToSave,
        businessLineIds: this.formBusinessLineIds().length ? this.formBusinessLineIds() : undefined,
        ...(this.sellsByPackageAndUnit() && (this.unit() === 'Pqt')
          ? { unitsPerPackage: Math.max(1, this.unitsPerPackage()) }
          : {}),
      }).subscribe({
        next: (res) => {
          const mapped = this.mapProduct(res);
          this.products.update((list) => list.map((p) => (p.id === editingId ? mapped : p)));

          const isPqt = this.unit() === 'Pqt';
          const wantsLink = this.sellsByPackageAndUnit() && !this.hadLinkedProduct() && isPqt;
          const wantsUpdate = this.sellsByPackageAndUnit() && this.hadLinkedProduct() && isPqt;

          if (wantsLink) {
            this.productsApi.linkVariant(Number(editingId), {
              unitsPerPackage: Math.max(1, this.unitsPerPackage()),
              variantSalePrice: this.unitSalePrice(),
              variantPurchasePrice: this.unitPurchasePrice(),
            }).subscribe({
              next: () => {
                this.reloadProducts();
                this.showToast('Variante vinculada creada exitosamente', 'success');
                this.productSaving.set(false);
                this.closeProductModal();
              },
              error: (err) => {
                this.showToast(err?.error?.detail ?? 'Error al crear variante', 'error');
                this.productSaving.set(false);
                this.closeProductModal();
              },
            });
          } else if (wantsUpdate && this.editingLinkedProductId()) {
            this.productsApi.update(this.editingLinkedProductId()!, {
              salePrice: this.unitSalePrice(),
              purchasePrice: this.unitPurchasePrice(),
            }).subscribe({
              next: () => {
                this.reloadProducts();
                this.showToast('Producto y variante actualizados', 'success');
                this.productSaving.set(false);
                this.closeProductModal();
              },
              error: (err) => {
                this.showToast(err?.error?.detail ?? 'Error al actualizar variante', 'error');
                this.productSaving.set(false);
                this.closeProductModal();
              },
            });
          } else {
            this.showToast('Producto actualizado exitosamente', 'success');
            this.productSaving.set(false);
            this.closeProductModal();
          }
        },
        error: (err) => {
          this.showToast(err?.error?.detail ?? 'Error al actualizar producto', 'error');
          this.productSaving.set(false);
        },
      });
    } else {
      const isPackage = this.sellsByPackageAndUnit() && this.unit() === 'Pqt';
      this.productsApi.create({
        reference,
        categoryId: catObj?.id ?? 0,
        stock: Math.max(0, this.stock()),
        minPurchase,
        minStock,
        purchasePrice: this.purchasePrice(),
        salePrice: this.salePrice(),
        unit: this.unit(),
        imageUrl: this.productImageUrl() ?? undefined,
        priceVariants: variantsToSave,
        businessLineIds: this.formBusinessLineIds().length ? this.formBusinessLineIds() : undefined,
        ...(isPackage ? {
          unitsPerPackage: Math.max(1, this.unitsPerPackage()),
          unitSalePrice: this.unitSalePrice(),
          unitPurchasePrice: this.unitPurchasePrice(),
        } : {}),
      }).subscribe({
        next: (res) => {
          const mapped = this.mapProduct(res);
          this.products.update((list) => [...list, mapped]);
          if (isPackage) {
            this.reloadProducts();
            this.showToast('Producto creado con variante por paquete y unidad', 'success');
          } else {
            this.showToast('Producto creado exitosamente', 'success');
          }
          this.productSaving.set(false);
          this.closeProductModal();
        },
        error: (err) => {
          this.showToast(err?.error?.detail ?? 'Error al crear producto', 'error');
          this.productSaving.set(false);
        },
      });
    }
  }

  protected handleAddVariant(): void {
    const cleanLabel = this.variantLabel().trim();
    const price = Number(this.variantPrice());
    if (!cleanLabel || Number.isNaN(price) || price < 0) return;
    this.priceVariants.update((prev) => [
      ...prev,
      {
        id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label: cleanLabel,
        price,
      },
    ]);
    this.variantLabel.set('');
    this.variantPrice.set(this.salePrice());
  }

  protected handleAddPresetVariant(label: string, multiplier: number): void {
    const computedPrice = Math.max(0, Math.round(this.salePrice() * multiplier));
    if (this.priceVariants().some((v) => v.label.toLowerCase() === label.toLowerCase())) return;
    this.priceVariants.update((prev) => [
      ...prev,
      {
        id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label,
        price: computedPrice,
      },
    ]);
  }

  protected removePriceVariant(id: string | number): void {
    this.priceVariants.update((prev) => prev.filter((item) => item.id !== id));
  }

  protected getBusinessLineName(id: number): string {
    return this.blService.businessLines().find((bl) => bl.id === id)?.name ?? '';
  }

  protected toggleProductBL(id: number): void {
    this.formBusinessLineIds.update((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    );
  }

  protected toggleCategoryBL(id: number): void {
    this.categoryBusinessLineIds.update((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    );
  }

  protected openCategoryModal(): void {
    this.newCategoryName.set('');
    this.editingCategoryId.set(null);
    this.editingCategoryName.set('');
    this.categoryBusinessLineIds.set(this.blService.activeBusinessLineId() != null ? [this.blService.activeBusinessLineId()!] : []);
    this.categoryModalAnimatingOut.set(false);
    this.isCategoryModalOpen.set(true);
  }

  protected closeCategoryModal(): void {
    this.categoryModalAnimatingOut.set(true);
    setTimeout(() => {
      this.isCategoryModalOpen.set(false);
      this.categoryModalAnimatingOut.set(false);
      this.editingCategoryId.set(null);
      this.editingCategoryName.set('');
    }, 220);
  }

  protected onCategoryModalBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeCategoryModal();
  }

  protected saveCategory(): void {
    const name = this.newCategoryName().trim();
    if (!name || this.categorySaving()) return;
    this.categorySaving.set(true);
    const blIds = this.categoryBusinessLineIds().length ? this.categoryBusinessLineIds() : undefined;
    this.categoriesApi.create({ name, businessLineIds: blIds }).subscribe({
      next: (res) => {
        this.apiCategories.update((list) => [...list, res].sort((a, b) => a.name.localeCompare(b.name)));
        this.newCategoryName.set('');
        this.showToast('Categoría creada exitosamente', 'success');
        this.categorySaving.set(false);
      },
      error: (err) => {
        this.showToast(err?.error?.detail ?? 'Error al crear categoría', 'error');
        this.categorySaving.set(false);
      },
    });
  }

  protected startEditCategory(cat: CategoryResponse): void {
    this.editingCategoryId.set(cat.id);
    this.editingCategoryName.set(cat.name);
    this.categoryBusinessLineIds.set(cat.businessLineIds?.length ? [...cat.businessLineIds] : []);
  }

  protected cancelEditCategory(): void {
    this.editingCategoryId.set(null);
    this.editingCategoryName.set('');
  }

  protected saveEditCategory(cat: CategoryResponse): void {
    const name = this.editingCategoryName().trim();
    if (!name || this.categorySaving()) return;
    const blIds = this.categoryBusinessLineIds();
    const nameChanged = name !== cat.name;
    const blsChanged = JSON.stringify([...blIds].sort()) !== JSON.stringify([...(cat.businessLineIds ?? [])].sort());
    if (!nameChanged && !blsChanged) {
      this.cancelEditCategory();
      return;
    }
    this.categorySaving.set(true);
    this.categoriesApi.update(cat.id, { name, businessLineIds: blIds }).subscribe({
      next: (res) => {
        this.apiCategories.update((list) =>
          list.map((c) => (c.id === res.id ? res : c)).sort((a, b) => a.name.localeCompare(b.name)),
        );
        if (this.selectedCategory() === cat.name) this.selectedCategory.set(res.name);
        this.showToast('Categoría actualizada', 'success');
        this.cancelEditCategory();
        this.categorySaving.set(false);
      },
      error: (err) => {
        this.showToast(err?.error?.detail ?? 'Error al actualizar categoría', 'error');
        this.categorySaving.set(false);
      },
    });
  }

  protected deleteCategory(cat: CategoryResponse): void {
    if (cat.productCount > 0 || this.categorySaving()) return;
    this.categorySaving.set(true);
    this.categoriesApi.delete(cat.id).subscribe({
      next: () => {
        this.apiCategories.update((list) => list.filter((c) => c.id !== cat.id));
        if (this.selectedCategory() === cat.name) this.selectedCategory.set(this.allCategory);
        this.showToast('Categoría eliminada', 'success');
        this.categorySaving.set(false);
      },
      error: (err) => {
        this.showToast(err?.error?.detail ?? 'Error al eliminar categoría', 'error');
        this.categorySaving.set(false);
      },
    });
  }

  protected openDeletePopup(): void {
    this.deletePopupAnimatingOut.set(false);
    this.deletePopupOpen.set(true);
  }

  protected closeDeletePopup(): void {
    this.deletePopupAnimatingOut.set(true);
    setTimeout(() => {
      this.deletePopupOpen.set(false);
      this.deletePopupAnimatingOut.set(false);
    }, 220);
  }

  protected onDeleteBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeDeletePopup();
  }

  protected confirmDelete(): void {
    const sel = this.selectedProduct();
    if (!sel) return;
    this.closeDeletePopup();
    this.productsApi.delete(Number(sel.id)).subscribe({
      next: () => {
        this.products.update((list) => list.filter((p) => p.id !== sel.id));
        this.reloadProducts();
        this.showToast('Producto eliminado exitosamente', 'success');
      },
      error: (err) => this.showToast(err?.error?.detail ?? 'Error al eliminar producto', 'error'),
    });
  }

  /**
   * The unit side of a package/unit link (e.g. "X (Und)" linked to "X (Pqt)")
   * is not stocked on its own: its units come from opening packages. Counting
   * it in the inventory report duplicates stock and inflates replenishment
   * costs, so the report only considers the package side.
   */
  private isLinkedUnitVariant(product: ProductCatalogItem): boolean {
    return product.linkedProductId != null && product.unitsPerPackage == null;
  }

  protected downloadInventoryPdf(): void {
    const products = this.products().filter((p) => !this.isLinkedUnitVariant(p));
    if (products.length === 0) return;

    const now = new Date();
    const dateLabel = now.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const lineName = this.blService.activeBusinessLine()?.name ?? 'Todas las líneas de negocio';

    const groups = new Map<string, ProductCatalogItem[]>();
    for (const product of products) {
      const category = product.category?.trim() || 'Sin categoría';
      const bucket = groups.get(category);
      if (bucket) bucket.push(product);
      else groups.set(category, [product]);
    }

    const knownCategories = this.categoryNames();
    const orderedCategories = [
      ...knownCategories.filter((name) => groups.has(name)),
      ...[...groups.keys()]
        .filter((name) => !knownCategories.includes(name))
        .sort((a, b) => a.localeCompare(b)),
    ];

    const statusLabel = (product: ProductCatalogItem): string =>
      product.status === 'OUT_OF_STOCK' ? 'Agotado'
        : product.status === 'LOW_STOCK' ? 'Stock bajo'
        : 'Disponible';

    const statusColor = (product: ProductCatalogItem): string =>
      product.status === 'OUT_OF_STOCK' ? '#dc2626'
        : product.status === 'LOW_STOCK' ? '#d97706'
        : '#059669';

    const thStyle = 'padding:6px 8px;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#9ca3af;border-bottom:2px solid #e5e7eb;text-align:left';
    const tdStyle = 'padding:5px 8px;border-bottom:1px solid #e5e7eb;font-size:9px;color:#374151';

    let totalProducts = 0;
    let productsToReplenish = 0;
    let totalMissing = 0;
    let totalReplenishmentCost = 0;
    let totalInventoryValue = 0;

    const sectionsHtml = orderedCategories.map((category) => {
      const items = [...(groups.get(category) ?? [])].sort((a, b) => a.unitPrice - b.unitPrice);

      let categoryMissing = 0;
      let categoryReplenishmentCost = 0;
      let categoryInventoryValue = 0;

      const rows = items.map((product) => {
        const missing = Math.max(0, product.minPurchase - product.stock);
        const replenishmentCost = missing * product.purchasePrice;
        const inventoryValue = product.stock * product.purchasePrice;

        categoryMissing += missing;
        categoryReplenishmentCost += replenishmentCost;
        categoryInventoryValue += inventoryValue;
        if (missing > 0) productsToReplenish += 1;

        return `
          <tr>
            <td style="${tdStyle};font-family:monospace;font-weight:700;color:#06b6d4">${this.escapeHtml(product.code)}</td>
            <td style="${tdStyle};font-weight:600;color:#1f2937">${this.escapeHtml(product.name)}</td>
            <td style="${tdStyle};text-align:center">${this.escapeHtml(product.unit)}</td>
            <td style="${tdStyle};text-align:right;font-family:monospace;font-weight:700">${product.stock}</td>
            <td style="${tdStyle};text-align:right;font-family:monospace">${product.minPurchase}</td>
            <td style="${tdStyle};text-align:right;font-family:monospace">${product.minStock}</td>
            <td style="${tdStyle};text-align:right;font-family:monospace;font-weight:700;color:${missing > 0 ? '#dc2626' : '#059669'}">${missing}</td>
            <td style="${tdStyle};text-align:right;font-family:monospace">${this.formatMoney(product.purchasePrice)}</td>
            <td style="${tdStyle};text-align:right;font-family:monospace;font-weight:700;color:${replenishmentCost > 0 ? '#dc2626' : '#6b7280'}">${this.formatMoney(replenishmentCost)}</td>
            <td style="${tdStyle};text-align:center;font-weight:700;color:${statusColor(product)}">${statusLabel(product)}</td>
          </tr>`;
      }).join('');

      totalProducts += items.length;
      totalMissing += categoryMissing;
      totalReplenishmentCost += categoryReplenishmentCost;
      totalInventoryValue += categoryInventoryValue;

      return `
        <div style="margin-bottom:16px;page-break-inside:avoid">
          <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px">
            <div style="font-size:11px;font-weight:700;color:#1f2937">${this.escapeHtml(category)} <span style="font-weight:500;color:#06b6d4;font-size:9px">(${items.length} producto${items.length === 1 ? '' : 's'})</span></div>
            <div style="font-size:9px;color:#6b7280">Faltante: <strong style="color:#dc2626">${categoryMissing}</strong> · Reposición: <strong style="color:#dc2626">${this.formatMoney(categoryReplenishmentCost)}</strong></div>
          </div>
          <table style="width:100%;border-collapse:collapse">
            <thead><tr>
              <th style="${thStyle}">Código</th>
              <th style="${thStyle}">Referencia</th>
              <th style="${thStyle};text-align:center">Unidad</th>
              <th style="${thStyle};text-align:right">Stock actual</th>
              <th style="${thStyle};text-align:right">Mín. compra</th>
              <th style="${thStyle};text-align:right">Stock mín.</th>
              <th style="${thStyle};text-align:right">Faltante</th>
              <th style="${thStyle};text-align:right">Costo unit.</th>
              <th style="${thStyle};text-align:right">Costo reposición</th>
              <th style="${thStyle};text-align:center">Estado</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>`;
    }).join('');

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Reporte de Inventario — ${this.escapeHtml(lineName)}</title>
<style>
  @page { size: letter landscape; margin: 12mm 10mm; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family:'Segoe UI',system-ui,-apple-system,sans-serif; color:#1f2937; background:#fff; }
</style>
</head><body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:14px;border-bottom:2px solid #06b6d4;margin-bottom:18px">
    <div>
      <div style="font-size:22px;font-weight:800;letter-spacing:-0.5px;color:#06b6d4">ICONS<span style="display:block;font-size:10px;font-weight:500;color:#6b7280;letter-spacing:1px;text-transform:uppercase;margin-top:2px">Sistema de Gestión</span></div>
    </div>
    <div style="text-align:right">
      <h1 style="font-size:14px;font-weight:700;color:#111827;margin-bottom:2px">Reporte de Inventario</h1>
      <div style="font-size:10px;color:#374151;font-weight:600;margin-top:4px">Línea de negocio: ${this.escapeHtml(lineName)}</div>
      <div style="font-size:10px;color:#6b7280;font-family:monospace;margin-top:2px">${dateLabel}</div>
    </div>
  </div>

  <div style="display:flex;gap:10px;margin-bottom:18px">
    <div style="flex:1;padding:10px 14px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Total Productos</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#06b6d4">${totalProducts}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">En ${orderedCategories.length} categoría${orderedCategories.length === 1 ? '' : 's'}</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#fffbeb;border:1px solid #fde68a;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Productos a Reponer</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#d97706">${productsToReplenish}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">Por debajo del mínimo de compra</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Unidades Faltantes</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#dc2626">${totalMissing}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">Para completar mínimos de compra</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Costo de Reposición</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#dc2626">${this.formatMoney(totalReplenishmentCost)}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">Inversión para completar mínimos</div>
    </div>
    <div style="flex:1;padding:10px 14px;background:#f0fdfa;border:1px solid #ccfbf1;border-radius:8px">
      <div style="font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#9ca3af;margin-bottom:3px">Valor del Inventario</div>
      <div style="font-size:18px;font-weight:800;font-family:monospace;color:#059669">${this.formatMoney(totalInventoryValue)}</div>
      <div style="font-size:9px;color:#6b7280;margin-top:2px">Stock actual × costo unitario</div>
    </div>
  </div>

  ${sectionsHtml}

  <div style="margin-top:24px;text-align:center;font-size:9px;color:#9ca3af;border-top:1px dashed #d1d5db;padding-top:10px">
    Documento generado por ICONS · ${now.toLocaleDateString('es-CO')} ${now.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
    <div style="margin-top:4px">Las variantes de unidad vinculadas a un paquete no se incluyen: su stock se obtiene abriendo paquetes.</div>
  </div>
</body></html>`;

    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.addEventListener('afterprint', () => win.close());
    setTimeout(() => win.print(), 300);
  }

  private formatMoney(value: number): string {
    return `$${Math.round(value).toLocaleString('es-CO')}`;
  }

  private escapeHtml(value: string): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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

  private reloadCategories(): void {
    this.categoriesApi.list().subscribe({
      next: (list) => {
        this.apiCategories.set(list);
        setTimeout(() => this.updateChipsScroll(), 100);
      },
      error: (err) => this.showToast(err?.error?.detail ?? 'Error al cargar categorías', 'error'),
    });
  }

  private reloadProducts(): void {
    this.dataCache.invalidateProducts();
    this.dataCache.getProducts().subscribe({
      next: (page) => this.products.set(page.content.map((p) => this.mapProduct(p))),
    });
  }

  protected openBreakPackage(): void {
    this.breakQuantity.set(1);
    this.breakPackageAnimatingOut.set(false);
    this.breakPackageOpen.set(true);
  }

  protected closeBreakPackage(): void {
    this.breakPackageAnimatingOut.set(true);
    setTimeout(() => {
      this.breakPackageOpen.set(false);
      this.breakPackageAnimatingOut.set(false);
    }, 220);
  }

  protected onBreakPackageBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeBreakPackage();
  }

  protected confirmBreakPackage(): void {
    const sel = this.selectedProduct();
    if (!sel || !sel.unitsPerPackage) return;
    const qty = Math.max(1, this.breakQuantity());
    this.closeBreakPackage();
    this.productsApi.breakPackage(Number(sel.id), qty).subscribe({
      next: () => {
        this.reloadProducts();
        const totalUnits = qty * sel.unitsPerPackage!;
        this.showToast(`${qty} paquete(s) abierto(s) → ${totalUnits} unidades liberadas`, 'success');
      },
      error: (err) => this.showToast(err?.error?.detail ?? 'Error al romper paquete', 'error'),
    });
  }

  protected handlePhotoSaved(event: { avatarUrl: string; config: AvatarConfig }): void {
    this.productImageUrl.set(event.avatarUrl);
    const editingId = this.editingProductId();
    if (editingId) {
      this.productsApi.update(Number(editingId), { imageUrl: event.avatarUrl }).subscribe({
        next: (res) => {
          const mapped = this.mapProduct(res);
          this.products.update((list) => list.map((p) => (p.id === editingId ? mapped : p)));
        },
      });
    }
  }
}
