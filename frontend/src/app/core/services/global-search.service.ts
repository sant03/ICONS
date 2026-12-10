import { Injectable, inject, signal } from '@angular/core';
import { forkJoin, Subject, of } from 'rxjs';
import { debounceTime, switchMap, catchError, distinctUntilChanged, tap } from 'rxjs/operators';
import { ProductsApi } from '../api/products.api';
import { CustomersApi } from '../api/customers.api';
import { SuppliersApi } from '../api/suppliers.api';
import { SalesApi } from '../api/sales.api';
import { OrdersApi } from '../api/orders.api';

export interface SearchResult {
  id: number;
  label: string;
  subtitle: string;
  category: 'product' | 'client' | 'supplier' | 'sale' | 'order';
  route: string;
}

const CATEGORY_META: Record<SearchResult['category'], { title: string; icon: string }> = {
  product: { title: 'Productos', icon: 'box' },
  client: { title: 'Clientes', icon: 'user' },
  supplier: { title: 'Proveedores', icon: 'building' },
  sale: { title: 'Ventas', icon: 'receipt' },
  order: { title: 'Pedidos', icon: 'shopping-bag' },
};

@Injectable({ providedIn: 'root' })
export class GlobalSearchService {
  private readonly productsApi = inject(ProductsApi);
  private readonly customersApi = inject(CustomersApi);
  private readonly suppliersApi = inject(SuppliersApi);
  private readonly salesApi = inject(SalesApi);
  private readonly ordersApi = inject(OrdersApi);

  private readonly searchSubject = new Subject<string>();

  readonly results = signal<SearchResult[]>([]);
  readonly searching = signal(false);
  readonly hasSearched = signal(false);

  constructor() {
    this.searchSubject
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        tap((term) => {
          if (term.length < 2) {
            this.results.set([]);
            this.hasSearched.set(false);
            this.searching.set(false);
            return;
          }
          this.searching.set(true);
        }),
        switchMap((term) => {
          if (term.length < 2) return of(null);
          return forkJoin({
            products: this.productsApi.list({ search: term, size: 5 }).pipe(catchError(() => of({ content: [] }))),
            customers: this.customersApi.list({ search: term, size: 5 }).pipe(catchError(() => of({ content: [] }))),
            suppliers: this.suppliersApi.list({ search: term, size: 5 }).pipe(catchError(() => of({ content: [] }))),
            sales: this.salesApi.list({ search: term, size: 5 }).pipe(catchError(() => of({ content: [] }))),
            orders: this.ordersApi.list({ search: term, size: 5 }).pipe(catchError(() => of({ content: [] }))),
          });
        }),
      )
      .subscribe((data) => {
        if (!data) return;

        const items: SearchResult[] = [];

        for (const p of data.products.content) {
          items.push({
            id: p.id,
            label: p.reference,
            subtitle: `${p.code} · Stock: ${p.stock}`,
            category: 'product',
            route: '/products',
          });
        }

        for (const c of data.customers.content) {
          items.push({
            id: c.id,
            label: c.name,
            subtitle: c.phone || c.email || '',
            category: 'client',
            route: '/clients',
          });
        }

        for (const s of data.suppliers.content) {
          items.push({
            id: s.id,
            label: s.name,
            subtitle: s.phone || s.email || '',
            category: 'supplier',
            route: '/suppliers',
          });
        }

        for (const s of data.sales.content) {
          items.push({
            id: s.id,
            label: `Venta #${s.code}`,
            subtitle: `${s.customerName} · $${s.total.toLocaleString()}`,
            category: 'sale',
            route: '/sales',
          });
        }

        for (const o of data.orders.content) {
          items.push({
            id: o.id,
            label: `Pedido #${o.code}`,
            subtitle: `${o.customerName} · $${o.totalAmount.toLocaleString()}`,
            category: 'order',
            route: '/orders',
          });
        }

        this.results.set(items);
        this.hasSearched.set(true);
        this.searching.set(false);
      });
  }

  search(term: string): void {
    this.searchSubject.next(term.trim());
  }

  clear(): void {
    this.results.set([]);
    this.hasSearched.set(false);
    this.searching.set(false);
  }

  static categoryMeta(cat: SearchResult['category']) {
    return CATEGORY_META[cat];
  }

  groupedResults() {
    const groups = new Map<SearchResult['category'], SearchResult[]>();
    for (const r of this.results()) {
      const list = groups.get(r.category) ?? [];
      list.push(r);
      groups.set(r.category, list);
    }
    return groups;
  }
}
