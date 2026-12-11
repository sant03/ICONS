import { Injectable, inject } from '@angular/core';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import {
  OrdersApi,
  ProductResponse,
  ProductsApi,
  PurchaseOrdersApi,
  SalesApi,
} from '../api';
import { DataCacheService } from './data-cache.service';
import {
  OrderItem,
  ProductCatalogItem,
  ProductUnit,
  PurchaseOrder,
  SaleRecord,
} from '../models/types';
import { AppStore } from '../state/app-store';

export interface FinancialSnapshot {
  todaySales: SaleRecord[];
  historicalSales: SaleRecord[];
  orders: OrderItem[];
  purchaseOrders: PurchaseOrder[];
  products: ProductCatalogItem[];
}

export const EMPTY_FINANCIAL_SNAPSHOT: FinancialSnapshot = {
  todaySales: [],
  historicalSales: [],
  orders: [],
  purchaseOrders: [],
  products: [],
};

@Injectable({ providedIn: 'root' })
export class FinancialOverviewService {
  private readonly store = inject(AppStore);
  private readonly productsApi = inject(ProductsApi);
  private readonly dataCache = inject(DataCacheService);
  private readonly salesApi = inject(SalesApi);
  private readonly ordersApi = inject(OrdersApi);
  private readonly purchaseOrdersApi = inject(PurchaseOrdersApi);

  loadSnapshot(): Observable<FinancialSnapshot> {
    return forkJoin({
      products: this.dataCache.getProducts().pipe(catchError(() => of(null))),
      sales: this.salesApi.list({ size: 500 }).pipe(catchError(() => of(null))),
      orders: this.ordersApi.list({ size: 500 }).pipe(catchError(() => of(null))),
      purchaseOrders: this.purchaseOrdersApi.list({ size: 500 }).pipe(catchError(() => of(null))),
    }).pipe(
      map(({ products, sales, orders, purchaseOrders }) => {
        const productList = products?.content ?? [];
        const productMap = new Map<number, ProductResponse>(productList.map((p) => [p.id, p]));

        const mappedProducts: ProductCatalogItem[] = productList.map((p) => {
          const variants = (p.priceVariants ?? []).map((v) => ({
            id: v.id,
            label: v.label,
            price: Number(v.price),
          }));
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
            status:
              p.stock <= 0
                ? 'OUT_OF_STOCK'
                : p.stock <= p.minStock
                  ? 'LOW_STOCK'
                  : 'IN_STOCK',
            category: p.categoryName ?? '',
            imageUrl: p.imageUrl,
          };
        });

        const now = new Date();
        const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

        const mappedSales: SaleRecord[] = (sales?.content ?? []).map((s) => {
          const totalQty = s.items.reduce((sum, i) => sum + i.quantity, 0) || 1;
          const firstItem = s.items[0];
          const meta = this.store.getSalePriceMeta(s.code ?? s.id);
          const totalCost = s.items.reduce((sum, i) => {
            const prod = productMap.get(i.productId);
            const costUnit = meta?.costUnitPrice ?? prod?.purchasePrice ?? Math.round(i.unitPrice * 0.6);
            return sum + costUnit * i.quantity;
          }, 0);
          const totalBase = s.items.reduce((sum, i) => {
            const prod = productMap.get(i.productId);
            const baseUnit = meta?.baseUnitPrice ?? prod?.salePrice ?? i.unitPrice;
            return sum + baseUnit * i.quantity;
          }, 0);

          const effectiveTotal = meta ? totalQty * meta.unitPrice : s.total;
          const unitPrice = meta
            ? meta.unitPrice
            : s.items.length > 0
              ? s.total / totalQty
              : s.total;

          const profit = s.profit ?? (effectiveTotal - totalCost);
          const profitMargin = s.profitMargin ?? (effectiveTotal > 0 ? Number(((profit / effectiveTotal) * 100).toFixed(1)) : 0);

          return {
            id: s.code ?? String(s.id),
            backendId: s.id,
            client: s.customerName,
            product: firstItem?.productName ?? '(varios)',
            quantity: totalQty,
            unitPrice,
            baseUnitPrice: s.items.length > 0 ? totalBase / totalQty : effectiveTotal,
            costUnitPrice:
              s.items.length > 0 ? totalCost / totalQty : Math.round(effectiveTotal * 0.6),
            priceVariantLabel: meta?.priceVariantLabel ?? firstItem?.priceVariantLabel ?? undefined,
            profit,
            profitMargin,
            total: effectiveTotal,
            date: s.date,
            code: s.code,
            status:
              s.status === 'CANCELLED'
                ? 'Reembolsado'
                : s.amountDue > 0
                  ? 'Pendiente'
                  : 'Completado',
            paymentStatus:
              s.paymentStatus === 'PAGADO' || s.paymentStatus === 'PAID'
                ? 'Pagado'
                : s.paymentStatus === 'PARCIAL' || s.paymentStatus === 'PARTIAL'
                  ? 'Parcial'
                  : 'Debe',
            amountPaid: s.amountPaid,
            amountDue: s.amountDue,
            notes: s.notes ?? undefined,
          };
        });

        const mappedOrders: OrderItem[] = (orders?.content ?? []).map((o) => {
          const items = o.items ?? [];
          const hasItemCosts = items.length > 0 && items.some((i) => productMap.has(i.productId));
          const computedProfit = hasItemCosts
            ? items.reduce((sum, i) => {
                const prod = productMap.get(i.productId);
                const costUnit = prod?.purchasePrice ?? Math.round(i.unitPrice * 0.6);
                return sum + (i.unitPrice - costUnit) * i.quantity;
              }, 0)
            : undefined;

          // El backend puede traer 0/0 en pedidos antiguos no recalculados; usar cálculo por items como respaldo.
          const backendProfit = o.profit;
          const backendMargin = o.profitMargin;
          const backendLooksUncalculated =
            backendProfit != null &&
            backendProfit === 0 &&
            (backendMargin == null || backendMargin === 0) &&
            (o.totalCost == null || o.totalCost === 0) &&
            computedProfit != null &&
            computedProfit !== 0;

          const totalProfit = (backendProfit == null || backendLooksUncalculated)
            ? computedProfit
            : backendProfit;
          const profitMargin = ((backendMargin == null || backendLooksUncalculated) && o.totalAmount > 0 && totalProfit != null)
            ? Number(((totalProfit / o.totalAmount) * 100).toFixed(1))
            : (backendMargin ?? undefined);

          return {
            id: String(o.id),
            orderNumber: o.code,
            status: (o.status as OrderItem['status']) ?? 'PENDING',
            client: o.customerName,
            customerId: o.customerId,
            date: o.date,
            units: o.totalUnits,
            totalAmount: o.totalAmount,
            totalProfit,
            profitMargin,
            amountPaid: o.amountPaid,
            amountDue: o.amountDue,
            itemsSummary: o.itemsSummary ?? undefined,
            paymentStatus: o.paymentStatus ?? undefined,
            comments: o.comments ?? undefined,
            availableForDispatch: o.availableForDispatch,
            items: items.map((i) => ({
              productId: i.productId,
              productName: i.productName,
              productCode: i.productCode,
              quantity: i.quantity,
              unitPrice: i.unitPrice,
              total: i.total,
              priceVariantLabel: i.priceVariantLabel ?? undefined,
            })),
          };
        });

        const statusMap: Record<string, PurchaseOrder['status']> = {
          DISPONIBLE: 'Disponible',
          USADA: 'Usada',
          PENDIENTE: 'Pendiente',
          CANCELADA: 'Cancelada',
          Disponible: 'Disponible',
          Usada: 'Usada',
          Pendiente: 'Pendiente',
          Cancelada: 'Cancelada',
        };

        const mappedPurchaseOrders: PurchaseOrder[] = (purchaseOrders?.content ?? []).map((po) => ({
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
        }));

        return {
          todaySales: mappedSales.filter((s) => s.date === todayIso),
          historicalSales: mappedSales.filter((s) => s.date !== todayIso),
          orders: mappedOrders,
          purchaseOrders: mappedPurchaseOrders,
          products: mappedProducts,
        };
      }),
    );
  }
}
