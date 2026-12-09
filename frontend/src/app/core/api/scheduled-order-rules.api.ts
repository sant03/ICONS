import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PageResponse } from './api.types';

export interface ScheduledOrderRuleResponse {
  id: number;
  name: string;
  supplierId: number | null;
  supplierName: string | null;
  templateOrderId: number | null;
  triggerMode: string;
  frequency: string;
  startDate: string;
  executionTime: string;
  weekDays: string[];
  autoApprove: boolean;
  notifyEmail: boolean;
  maxBudget: number;
  estimatedTotal: number;
  itemsCount: number;
  active: boolean;
  lastRunAt: string | null;
  createdAt: string;
  templateCode: string | null;
  templateMissing: boolean;
  businessLineId?: number | null;
}

export interface CreateScheduledOrderRuleRequest {
  name: string;
  supplierId?: number | null;
  supplierName?: string | null;
  templateOrderId?: number | null;
  triggerMode: string;
  frequency: string;
  startDate: string;
  executionTime: string;
  weekDays: string[];
  autoApprove: boolean;
  notifyEmail: boolean;
  maxBudget: number;
  estimatedTotal: number;
  itemsCount: number;
  businessLineId?: number;
}

@Injectable({ providedIn: 'root' })
export class ScheduledOrderRulesApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/scheduled-purchase-orders`;

  list(params?: { page?: number; size?: number }) {
    let p = new HttpParams();
    if (params?.page != null) p = p.set('page', params.page);
    if (params?.size != null) p = p.set('size', params.size);
    return this.http.get<PageResponse<ScheduledOrderRuleResponse>>(this.base, { params: p });
  }

  create(body: CreateScheduledOrderRuleRequest) {
    return this.http.post<ScheduledOrderRuleResponse>(this.base, body);
  }

  toggle(id: number) {
    return this.http.patch<ScheduledOrderRuleResponse>(`${this.base}/${id}/toggle`, null);
  }

  updateTemplate(id: number, templateOrderId: number | null) {
    return this.http.patch<ScheduledOrderRuleResponse>(`${this.base}/${id}/template`, {
      templateOrderId,
    });
  }

  delete(id: number) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
