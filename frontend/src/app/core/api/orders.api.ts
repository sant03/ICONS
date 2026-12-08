import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PageResponse } from './api.types';

export interface CustomerOrderItemResponse {
  id: number;
  productId: number;
  productName: string;
  productCode: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
  priceVariantLabel?: string | null;
}

export interface CustomerOrderResponse {
  id: number;
  code: string;
  customerId: number;
  customerName: string;
  date: string;
  status: string;
  paymentStatus: string | null;
  totalUnits: number;
  totalAmount: number;
  totalCost?: number;
  profit?: number;
  profitMargin?: number;
  amountPaid: number;
  amountDue: number;
  itemsSummary: string | null;
  comments: string | null;
  availableForDispatch: boolean;
  items: CustomerOrderItemResponse[];
  saleIds: number[];
  createdAt: string;
  businessLineId?: number | null;
}

export interface CreateOrderItemRequest {
  productId: number;
  quantity: number;
  unitPrice: number;
  priceVariantLabel?: string;
}

export interface CreateOrderRequest {
  customerId?: number;
  customerName: string;
  date: string;
  paymentStatus?: string;
  amountPaid?: number;
  comments?: string;
  itemsSummary?: string;
  items?: CreateOrderItemRequest[];
  businessLineId?: number;
}

@Injectable({ providedIn: 'root' })
export class OrdersApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/orders`;

  list(params?: { search?: string; status?: string; from?: string; to?: string; page?: number; size?: number }) {
    let p = new HttpParams();
    if (params?.search) p = p.set('search', params.search);
    if (params?.status) p = p.set('status', params.status);
    if (params?.from) p = p.set('from', params.from);
    if (params?.to) p = p.set('to', params.to);
    if (params?.page != null) p = p.set('page', params.page);
    if (params?.size != null) p = p.set('size', params.size);
    return this.http.get<PageResponse<CustomerOrderResponse>>(this.base, { params: p });
  }

  getById(id: number) {
    return this.http.get<CustomerOrderResponse>(`${this.base}/${id}`);
  }

  create(body: CreateOrderRequest) {
    return this.http.post<CustomerOrderResponse>(this.base, body);
  }

  linkSale(orderId: number, saleId: number) {
    return this.http.post<CustomerOrderResponse>(`${this.base}/${orderId}/sales/${saleId}`, {});
  }

  update(id: number, body: CreateOrderRequest) {
    return this.http.put<CustomerOrderResponse>(`${this.base}/${id}`, body);
  }

  updateStatus(id: number, status: string) {
    return this.http.patch<CustomerOrderResponse>(`${this.base}/${id}/status`, { status });
  }

  toggleDispatch(id: number) {
    return this.http.patch<CustomerOrderResponse>(`${this.base}/${id}/toggle-dispatch`, {});
  }

  bulkSendToDispatch() {
    return this.http.post<{ updated: number }>(`${this.base}/bulk-send-to-dispatch`, {});
  }

  delete(id: number) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
