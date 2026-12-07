import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CustomSelectComponent, GroupedSelectOption } from '../../shared/ui/custom-select/custom-select';
import { CustomDatePickerComponent } from '../../shared/ui/custom-datepicker/custom-datepicker';
import { ProductPickerDrawerComponent } from '../../shared/ui/product-picker-drawer/product-picker-drawer';
import { ClientPickerDrawerComponent } from '../../shared/ui/client-picker-drawer/client-picker-drawer';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';
import {
  LucideCheckCircle2,
  LucideAlertCircle,
  LucideCheckCircle,
  LucideTrendingUp,
  LucideUser,
  LucideX,
} from '@lucide/angular';
import { timeout, finalize } from 'rxjs';
import { AppStore } from '../../core/state/app-store';
import { SalesApi, CreateSaleRequest } from '../../core/api/sales.api';
import { ProductsApi, ProductResponse } from '../../core/api/products.api';
import { CustomersApi, CustomerResponse } from '../../core/api/customers.api';
import { ToastNotificationService } from '../../core/services/toast-notification.service';

function localIsoDate(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

@Component({
  selector: 'app-new-sale-modal',
  imports: [
    DecimalPipe,
    FormsModule,
    CustomSelectComponent,
    CustomDatePickerComponent,
    ProductPickerDrawerComponent,
    ClientPickerDrawerComponent,
    SwipeDismissDirective,
    LucideAlertCircle,
    LucideCheckCircle,
    LucideCheckCircle2,
    LucideTrendingUp,
    LucideX,
    LucideUser,
  ],
  templateUrl: './new-sale-modal.html',
})
export class NewSaleModal implements OnInit {
  protected readonly store = inject(AppStore);
  private readonly salesApi = inject(SalesApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly customersApi = inject(CustomersApi);
  private readonly toastNotification = inject(ToastNotificationService);

  protected readonly isVisible = signal(false);
  protected readonly isAnimatingOut = signal(false);
  protected readonly submitting = signal(false);
  private closeTimer?: ReturnType<typeof setTimeout>;

  protected readonly apiProducts = signal<ProductResponse[]>([]);
  protected readonly apiCustomers = signal<CustomerResponse[]>([]);

  protected readonly clientName = signal('');
  protected readonly saleDate = signal(localIsoDate(new Date()));
  protected readonly selectedProductId = signal<number | null>(null);
  protected readonly quantity = signal(1);
  protected readonly paymentMode = signal<'pagado' | 'abono' | 'debe'>('pagado');
  protected readonly partialAmount = signal('');
  protected readonly notes = signal('');

  protected readonly toastOpen = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly toastType = signal<'success' | 'error'>('success');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  protected readonly productOptions = computed(() =>
    this.apiProducts()
      .filter((p) => !p.blocked && p.stock > 0)
      .map((p) => ({ value: p.id, label: p.reference })),
  );

  protected readonly groupedProductOptions = computed<GroupedSelectOption[]>(() => {
    const products = this.apiProducts().filter((p) => !p.blocked && p.stock > 0);
    const groups = new Map<string, { value: any; label: string }[]>();
    for (const p of products) {
      const cat = p.categoryName || 'Sin categoría';
      if (!groups.has(cat)) groups.set(cat, []);
      groups.get(cat)!.push({ value: p.id, label: p.reference });
    }
    return Array.from(groups, ([label, items]) => ({ label, items }));
  });

  protected readonly selectedProduct = computed(() => {
    const id = this.selectedProductId();
    return id != null ? this.apiProducts().find((p) => p.id === id) : undefined;
  });

  protected readonly unitPrice = computed(() => this.selectedProduct()?.salePrice ?? 0);
  protected readonly totalAmount = computed(() => this.quantity() * this.unitPrice());

  protected readonly customerOptions = computed(() =>
    this.apiCustomers().map((c) => c.name),
  );

  constructor() {
    effect(() => {
      const open = this.store.isNewSaleModalOpen();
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
        }, 220);
      }
    });
  }

  ngOnInit(): void {
    this.loadData();
  }

  private loadData(): void {
    this.productsApi.list({ size: 500 }).subscribe({
      next: (page) => this.apiProducts.set(page.content),
    });
    this.customersApi.list({ size: 500 }).subscribe({
      next: (page) => this.apiCustomers.set(page.content),
    });
  }

  private resetForm(): void {
    this.clientName.set('');
    this.saleDate.set(localIsoDate(new Date()));
    this.selectedProductId.set(null);
    this.quantity.set(1);
    this.paymentMode.set('pagado');
    this.partialAmount.set('');
    this.notes.set('');
    this.submitting.set(false);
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
      items: [{ productId: product.id, quantity: this.quantity() }],
    };

    this.salesApi.create(request).pipe(
      timeout(10000),
      finalize(() => this.submitting.set(false)),
    ).subscribe({
      next: (sale) => {
        this.toastNotification.show({
          title: 'Nueva venta ' + sale.code,
          body: 'Venta por $' + total.toLocaleString() + ' a ' + this.clientName().trim(),
          type: 'order',
          url: '/sales',
        });
        this.store.saleCreatedTick.set(Date.now());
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
