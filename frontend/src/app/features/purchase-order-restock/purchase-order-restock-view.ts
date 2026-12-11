import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  LucideAlertTriangle,
  LucideArrowLeft,
  LucideArrowRight,
  LucideCheck,
  LucideCheckCircle2,
  LucideClipboardCheck,
  LucidePackage,
  LucidePackageCheck,
  LucideRefreshCw,
  LucideXCircle,
} from '@lucide/angular';
import { AuthService } from '../../core/auth/auth.service';
import { PurchaseOrdersApi, PurchaseOrderResponse, ProductsApi, ProductResponse } from '../../core/api';
import { DataCacheService } from '../../core/services/data-cache.service';

interface RestockItemRow {
  productId: number;
  name: string;
  requestedQty: number;
  receivedQty: number;
  included: boolean;
}

@Component({
  selector: 'app-purchase-order-restock-view',
  imports: [
    FormsModule,
    LucideAlertTriangle,
    LucideArrowLeft,
    LucideArrowRight,
    LucideCheck,
    LucideCheckCircle2,
    LucideClipboardCheck,
    LucidePackage,
    LucidePackageCheck,
    LucideRefreshCw,
    LucideXCircle,
  ],
  host: { class: 'flex-1 min-h-0 flex flex-col overflow-hidden' },
  templateUrl: './purchase-order-restock-view.html',
})
export class PurchaseOrderRestockView implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly ordersApi = inject(PurchaseOrdersApi);
  private readonly productsApi = inject(ProductsApi);
  private readonly dataCache = inject(DataCacheService);

  protected readonly canRestock = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PURCHASE_ORDERS_RESTOCK') ?? false
  );

  protected readonly loading = signal(true);
  protected readonly order = signal<PurchaseOrderResponse | null>(null);
  protected readonly products = signal<ProductResponse[]>([]);
  protected readonly restockRows = signal<RestockItemRow[]>([]);
  protected readonly notes = signal('');
  protected readonly isCompleted = signal(false);
  protected readonly isSubmitting = signal(false);
  protected readonly submitError = signal('');

  protected readonly orderNumber = computed(() => {
    const po = this.order();
    if (!po) return '';
    return po.code ?? `Orden ${String(po.id).padStart(3, '0')}`;
  });

  protected readonly totalUnitsRequested = computed(() =>
    this.restockRows().reduce((sum, r) => sum + r.requestedQty, 0),
  );

  protected readonly totalUnitsToRestock = computed(() =>
    this.restockRows().reduce((sum, r) => sum + (r.included ? r.receivedQty : 0), 0),
  );

  protected readonly completeCount = computed(() =>
    this.restockRows().filter((r) => r.included && r.receivedQty === r.requestedQty).length,
  );

  protected readonly partialOrDiffCount = computed(() =>
    this.restockRows().filter((r) => !r.included || r.receivedQty !== r.requestedQty).length,
  );

  ngOnInit(): void {
    const id = parseInt(this.route.snapshot.paramMap.get('id') ?? '', 10);
    if (!id || Number.isNaN(id)) {
      this.loading.set(false);
      return;
    }

    this.ordersApi.getById(id).subscribe({
      next: (po) => {
        this.order.set(po);
        this.restockRows.set(
          po.items.map((item) => {
            const req = item.quantity || 1;
            return {
              productId: item.productId,
              name: item.productName,
              requestedQty: req,
              receivedQty: req,
              included: true,
            };
          }),
        );
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });

    this.dataCache.getProducts().subscribe({
      next: (page) => this.products.set(page.content),
      error: () => this.products.set([]),
    });
  }

  protected findCatalogProduct(itemName: string): ProductResponse | undefined {
    const normalized = itemName.trim().toLowerCase();
    return this.products().find((p) => {
      const ref = p.reference.trim().toLowerCase();
      return ref === normalized || ref.includes(normalized) || normalized.includes(ref);
    });
  }

  protected handleToggleInclude(idx: number): void {
    this.restockRows.update((rows) =>
      rows.map((row, i) =>
        i === idx
          ? {
              ...row,
              included: !row.included,
              receivedQty: !row.included ? row.requestedQty : 0,
            }
          : row,
      ),
    );
  }

  protected handleQtyChange(idx: number, value: string): void {
    const qty = Math.max(0, parseInt(value, 10) || 0);
    this.restockRows.update((rows) =>
      rows.map((row, i) =>
        i === idx
          ? {
              ...row,
              receivedQty: qty,
              included: qty > 0,
            }
          : row,
      ),
    );
  }

  protected handleMarkAllComplete(): void {
    this.restockRows.update((rows) =>
      rows.map((row) => ({ ...row, included: true, receivedQty: row.requestedQty })),
    );
  }

  protected handleClearAll(): void {
    this.restockRows.update((rows) =>
      rows.map((row) => ({ ...row, included: false, receivedQty: 0 })),
    );
  }

  protected handleSubmitRestock(): void {
    const po = this.order();
    if (!po || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.submitError.set('');

    this.ordersApi.restock(po.id, {
      items: this.restockRows().map((r) => ({
        productId: r.productId,
        receivedQty: r.receivedQty,
        included: r.included,
      })),
      notes: this.notes().trim() || undefined,
    }).subscribe({
      next: (updated) => {
        this.order.set(updated);
        this.isSubmitting.set(false);
        this.isCompleted.set(true);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.submitError.set(err?.error?.detail ?? 'No se pudo completar el reabastecimiento');
      },
    });
  }

  protected backToDetail(): void {
    const po = this.order();
    if (!po) {
      void this.router.navigate(['/purchase-orders']);
      return;
    }
    void this.router.navigate(['/purchase-order-detail', po.id]);
  }

  protected goToProducts(): void {
    void this.router.navigate(['/products']);
  }

  protected goToOrders(): void {
    void this.router.navigate(['/purchase-orders']);
  }

  protected diff(row: RestockItemRow): number {
    return row.receivedQty - row.requestedQty;
  }
}
