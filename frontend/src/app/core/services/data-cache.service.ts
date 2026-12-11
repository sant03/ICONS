import { Injectable, inject, signal, computed } from '@angular/core';
import { Observable, of, tap } from 'rxjs';
import { ProductsApi, ProductResponse } from '../api/products.api';
import { CustomersApi, CustomerResponse } from '../api/customers.api';
import { PageResponse } from '../api/api.types';
import { BusinessLineService } from './business-line.service';

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  businessLineId: number | null;
}

const DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes

@Injectable({ providedIn: 'root' })
export class DataCacheService {
  private readonly productsApi = inject(ProductsApi);
  private readonly customersApi = inject(CustomersApi);
  private readonly blService = inject(BusinessLineService);

  private productsCache: CacheEntry<ProductResponse[]> | null = null;
  private customersCache: CacheEntry<CustomerResponse[]> | null = null;

  readonly products = signal<ProductResponse[]>([]);
  readonly customers = signal<CustomerResponse[]>([]);

  getProducts(): Observable<PageResponse<ProductResponse>> {
    const blId = this.blService.activeBusinessLineId();
    if (this.isValid(this.productsCache, blId)) {
      return of({ content: this.productsCache!.data, totalElements: this.productsCache!.data.length, totalPages: 1, page: 0, size: 500 });
    }
    return this.productsApi.list({ size: 500 }).pipe(
      tap((page) => {
        this.productsCache = { data: page.content, timestamp: Date.now(), businessLineId: blId };
        this.products.set(page.content);
      }),
    );
  }

  getCustomers(): Observable<PageResponse<CustomerResponse>> {
    const blId = this.blService.activeBusinessLineId();
    if (this.isValid(this.customersCache, blId)) {
      return of({ content: this.customersCache!.data, totalElements: this.customersCache!.data.length, totalPages: 1, page: 0, size: 500 });
    }
    return this.customersApi.list({ size: 500 }).pipe(
      tap((page) => {
        this.customersCache = { data: page.content, timestamp: Date.now(), businessLineId: blId };
        this.customers.set(page.content);
      }),
    );
  }

  invalidateProducts(): void {
    this.productsCache = null;
  }

  invalidateCustomers(): void {
    this.customersCache = null;
  }

  invalidateAll(): void {
    this.productsCache = null;
    this.customersCache = null;
  }

  private isValid<T>(entry: CacheEntry<T> | null, currentBlId: number | null): boolean {
    if (!entry) return false;
    if (entry.businessLineId !== currentBlId) return false;
    return Date.now() - entry.timestamp < DEFAULT_TTL;
  }
}
