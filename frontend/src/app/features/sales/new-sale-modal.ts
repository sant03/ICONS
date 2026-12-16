import { Component, computed, effect, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomDatePickerComponent } from '../../shared/ui/custom-datepicker/custom-datepicker';
import { ProductPickerDrawerComponent } from '../../shared/ui/product-picker-drawer/product-picker-drawer';
import { ClientPickerDrawerComponent } from '../../shared/ui/client-picker-drawer/client-picker-drawer';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';
import {
  LucideArrowDownRight,
  LucideArrowUpRight,
  LucideCheckCircle2,
  LucideAlertCircle,
  LucideCheckCircle,
  LucideTag,
  LucideTrendingUp,
  LucideUser,
  LucideX,
} from '@lucide/angular';
import { timeout, finalize } from 'rxjs';
import { ProductPriceVariant } from '../../core/models/types';
import { AppStore } from '../../core/state/app-store';
import { SalesApi, CreateSaleRequest } from '../../core/api/sales.api';
import { ProductsApi, ProductResponse } from '../../core/api/products.api';
import { CustomersApi, CustomerResponse } from '../../core/api/customers.api';
import { ToastNotificationService } from '../../core/services/toast-notification.service';
import { BusinessLineService } from '../../core/services/business-line.service';
import { DataCacheService } from '../../core/services/data-cache.service';
import { SelectOption } from '../../shared/ui/custom-select/custom-select';

function localIsoDate(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

type PriceVariantId = 'base' | 'discount10' | 'wholesale15' | 'special15' | 'custom';

@Component({
  selector: 'app-new-sale-modal',
  imports: [
    DecimalPipe,
    FormsModule,
    CustomDatePickerComponent,
    ProductPickerDrawerComponent,
    ClientPickerDrawerComponent,
    SwipeDismissDirective,
    LucideAlertCircle,
    LucideArrowDownRight,
    LucideArrowUpRight,
    LucideCheckCircle,
    LucideCheckCircle2,
    LucideTag,
    LucideTrendingUp,
    LucideX,
    LucideUser,
  ],
  templateUrl: './new-sale-modal.html',
})
export class NewSaleModal implements OnInit, OnDestroy {
  private blSwitchLocked = false;
  ngOnDestroy(): void { if (this.blSwitchLocked) { this.blService.unlockSwitching(); this.blSwitchLocked = false; } }
  protected readonly store = inject(AppStore);
  private readonly salesApi = inject(SalesApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly customersApi = inject(CustomersApi);
  private readonly dataCache = inject(DataCacheService);
  private readonly toastNotification = inject(ToastNotificationService);
  protected readonly blService = inject(BusinessLineService);

  protected readonly today = new Date();

  protected readonly isVisible = signal(false);
  protected readonly isAnimatingOut = signal(false);
  protected readonly submitting = signal(false);
  private closeTimer?: ReturnType<typeof setTimeout>;

  protected readonly apiProducts = signal<ProductResponse[]>([]);
  protected readonly productsLoaded = signal(false);
  protected readonly apiCustomers = signal<CustomerResponse[]>([]);

  protected readonly clientName = signal('');
  protected readonly saleDate = signal(localIsoDate(new Date()));
  protected readonly selectedProductId = signal<number | null>(null);
  protected readonly quantity = signal(1);
  protected readonly unitPrice = signal(0);
  protected readonly variantId = signal<PriceVariantId>('base');
  protected readonly selectedCustomVariantLabel = signal<string | null>(null);
  protected readonly paymentMode = signal<'pagado' | 'abono' | 'debe'>('pagado');
  protected readonly partialAmount = signal('');
  protected readonly notes = signal('');
  protected readonly formBusinessLineId = signal<number | null>(null);
  protected readonly blOptions = computed<SelectOption[]>(() =>
    this.blService.businessLines().map((bl) => ({ value: bl.id, label: bl.name }))
  );

  protected readonly variantOptions: { id: PriceVariantId; label: string }[] = [
    { id: 'base', label: 'Base' },
    { id: 'discount10', label: '-10% Desc.' },
    { id: 'wholesale15', label: '-15% May.' },
    { id: 'special15', label: '+15% Esp.' },
  ];

  protected readonly toastOpen = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly toastType = signal<'success' | 'error'>('success');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly productOptions = computed(() =>
    this.apiProducts()
      .filter((p) => !p.blocked && p.stock > 0)
      .map((p) => ({ value: p.id, label: p.reference })),
  );

  protected readonly selectedProduct = computed(() => {
    const id = this.selectedProductId();
    return id != null ? this.apiProducts().find((p) => p.id === id) : undefined;
  });

  protected readonly basePrice = computed(() => this.selectedProduct()?.salePrice ?? 0);
  protected readonly costPrice = computed(() => {
    const p = this.selectedProduct();
    if (!p) return 0;
    return p.purchasePrice ?? Math.round((p.salePrice ?? 0) * 0.6);
  });
  protected readonly selectedProductVariants = computed<ProductPriceVariant[]>(() => {
    const p = this.selectedProduct();
    return (p?.priceVariants ?? []) as ProductPriceVariant[];
  });
  protected readonly totalAmount = computed(() => Math.max(1, this.quantity()) * this.unitPrice());
  protected readonly totalCost = computed(() => Math.max(1, this.quantity()) * this.costPrice());
  protected readonly saleProfit = computed(() => this.totalAmount() - this.totalCost());
  protected readonly saleMargin = computed(() => {
    const total = this.totalAmount();
    return total > 0 ? (this.saleProfit() / total) * 100 : 0;
  });
  protected readonly varianceVsBase = computed(
    () => (this.unitPrice() - this.basePrice()) * Math.max(1, this.quantity()),
  );

  protected readonly customerOptions = computed(() =>
    this.apiCustomers().map((c) => c.name),
  );

  constructor() {
    effect(() => {
      const open = this.store.isNewSaleModalOpen();
      if (open && !this.blSwitchLocked) {
        this.blService.lockSwitching();
        this.blSwitchLocked = true;
      }
      if (open) {
        if (this.closeTimer) {
          clearTimeout(this.closeTimer);
          this.closeTimer = undefined;
        }
        this.isAnimatingOut.set(false);
        this.isVisible.set(true);
        this.resetForm();
        this.loadData();
      } else if (this.isVisible() && !this.isAnimatingOut()) {
        this.isAnimatingOut.set(true);
        this.closeTimer = setTimeout(() => {
          this.isVisible.set(false);
          this.isAnimatingOut.set(false);
          if (this.blSwitchLocked) { this.blService.unlockSwitching(); this.blSwitchLocked = false; }
        }, 220);
      } else if (!open && this.blSwitchLocked && !this.isVisible()) {
        this.blService.unlockSwitching();
        this.blSwitchLocked = false;
      }
    });
  }

  ngOnInit(): void {
    this.loadData();
  }

  private loadData(): void {
    this.productsLoaded.set(false);
    this.dataCache.getProducts().subscribe({
      next: (page) => {
        this.apiProducts.set(page.content);
        this.productsLoaded.set(true);
      },
      error: () => this.productsLoaded.set(true),
    });
    this.dataCache.getCustomers().subscribe({
      next: (page) => this.apiCustomers.set(page.content),
    });
  }

  private resetForm(): void {
    this.clientName.set('');
    this.saleDate.set(localIsoDate(new Date()));
    this.selectedProductId.set(null);
    this.quantity.set(1);
    this.unitPrice.set(0);
    this.variantId.set('base');
    this.selectedCustomVariantLabel.set(null);
    this.paymentMode.set('pagado');
    this.partialAmount.set('');
    this.notes.set('');
    this.submitting.set(false);
    this.formBusinessLineId.set(this.blService.activeBusinessLineId());
  }

  protected onProductChange(productId: number | null): void {
    this.selectedProductId.set(productId);
    this.selectedCustomVariantLabel.set(null);
    this.variantId.set('base');
    const prod = productId != null ? this.apiProducts().find((p) => p.id === productId) : undefined;
    this.unitPrice.set(prod?.salePrice ?? 0);
  }

  protected selectPresetVariant(id: PriceVariantId): void {
    this.selectedCustomVariantLabel.set(null);
    this.variantId.set(id);
    const base = this.basePrice();
    if (id === 'base') this.unitPrice.set(base);
    else if (id === 'discount10') this.unitPrice.set(Math.round(base * 0.9));
    else if (id === 'wholesale15') this.unitPrice.set(Math.round(base * 0.85));
    else if (id === 'special15') this.unitPrice.set(Math.round(base * 1.15));
  }

  protected selectCustomVariant(variant: ProductPriceVariant): void {
    this.variantId.set('custom');
    this.selectedCustomVariantLabel.set(variant.label);
    this.unitPrice.set(variant.price);
  }

  protected selectBaseVariantFromCustomRow(): void {
    this.variantId.set('base');
    this.selectedCustomVariantLabel.set(null);
    this.unitPrice.set(this.basePrice());
  }

  protected onUnitPriceChange(val: number): void {
    this.unitPrice.set(Math.max(0, Number(val) || 0));
    this.variantId.set('custom');
    this.selectedCustomVariantLabel.set(null);
  }

  private getVariantLabel(): string {
    const customLabel = this.selectedCustomVariantLabel();
    if (customLabel) return customLabel;
    const base = this.basePrice();
    const price = this.unitPrice();
    if (price === base) return 'Precio Base';
    const vId = this.variantId();
    if (vId === 'discount10') return 'Descuento (-10%)';
    if (vId === 'wholesale15') return 'Mayorista (-15%)';
    if (vId === 'special15') return 'Especial (+15%)';
    const diffPct = base > 0 ? Math.round(((price - base) / base) * 100) : 0;
    return diffPct > 0 ? `Especial (+${diffPct}%)` : `Descuento (${diffPct}%)`;
  }

  protected requestClose(): void {
    if (this.isAnimatingOut()) return;
    this.isAnimatingOut.set(true);
    this.closeTimer = setTimeout(() => {
      this.store.closeNewSaleModal();
      this.isVisible.set(false);
      this.isAnimatingOut.set(false);
    }, 220);
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.requestClose();
    }
  }

  protected handleSubmit(): void {
    const product = this.selectedProduct();
    if (!this.clientName().trim() || !product) return;
    if (this.submitting()) return;

    this.submitting.set(true);

    const customer = this.apiCustomers().find((c) => c.name === this.clientName().trim());
    const total = this.totalAmount();
    const selectedUnitPrice = this.unitPrice();
    const selectedBasePrice = this.basePrice();
    const selectedCostPrice = this.costPrice();
    const selectedVariantLabel = this.getVariantLabel();
    const selectedRealVariantLabel = this.selectedCustomVariantLabel();
    const mode = this.paymentMode();
    const amountPaid = mode === 'pagado' ? total
      : mode === 'abono' ? (parseFloat(this.partialAmount()) || 0)
      : 0;

    const request: CreateSaleRequest = {
      customerId: customer?.id,
      customerName: this.clientName().trim(),
      date: this.saleDate(),
      amountPaid,
      notes: this.notes().trim() || undefined,
      items: [{
        productId: product.id,
        quantity: this.quantity(),
        ...(selectedRealVariantLabel ? { priceVariantLabel: selectedRealVariantLabel } : {}),
      }],
      businessLineId: this.formBusinessLineId() ?? undefined,
    };

    this.salesApi.create(request).pipe(
      timeout(10000),
      finalize(() => this.submitting.set(false)),
    ).subscribe({
      next: (sale) => {
        this.store.setSalePriceMeta(sale.code ?? sale.id, {
          unitPrice: selectedUnitPrice,
          baseUnitPrice: selectedBasePrice,
          costUnitPrice: selectedCostPrice,
          priceVariantLabel: selectedVariantLabel,
        });
        this.toastNotification.show({
          title: 'Nueva venta ' + sale.code,
          body: 'Venta por $' + total.toLocaleString() + ' a ' + this.clientName().trim(),
          type: 'order',
          url: '/sales',
        });
        this.store.saleCreatedTick.set(Date.now());
        this.dataCache.invalidateProducts();
        setTimeout(() => this.requestClose(), 400);
      },
      error: (err) => {
        if (err?.name === 'TimeoutError') {
          this.toastNotification.show({
            title: 'Venta registrada',
            body: 'Venta por $' + total.toLocaleString() + ' a ' + this.clientName().trim(),
            type: 'order',
            url: '/sales',
          });
          this.store.saleCreatedTick.set(Date.now());
          this.dataCache.invalidateProducts();
          setTimeout(() => this.requestClose(), 400);
        } else {
          this.showToast(err?.error?.detail ?? 'Error al registrar la venta', 'error');
        }
      },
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
