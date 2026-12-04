import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PageResponse } from './api.types';

export interface DailyCloseResponse {
  id: number;
  code: string;
  closeDate: string;
  periodType: string;
  periodLabel: string;
  expectedSales: number;
  expectedOrders: number;
  expectedTotal: number;
  pendingTotal: number;
  cashCounted: number;
  bankTransfers: number;
  minorExpenses: number;
  reportedTotal: number;
  difference: number;
  notes: string | null;
  closedByUsername: string;
  createdAt: string;
}

export interface CreateDailyCloseRequest {
  closeDate: string;
  periodType: string;
  periodLabel: string;
  expectedSales: number;
  expectedOrders: number;
  expectedTotal: number;
  pendingTotal: number;
  cashCounted: number;
  bankTransfers: number;
  minorExpenses: number;
  reportedTotal: number;
  difference: number;
  notes?: string;
}

@Injectable({ providedIn: 'root' })
export class DailyClosesApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/daily-closes`;

  create(body: CreateDailyCloseRequest) {
    return this.http.post<DailyCloseResponse>(this.base, body);
  }

  list(params?: { from?: string; to?: string; page?: number; size?: number }) {
    let p = new HttpParams();
    if (params?.from) p = p.set('from', params.from);
    if (params?.to) p = p.set('to', params.to);
    if (params?.page != null) p = p.set('page', params.page);
    if (params?.size != null) p = p.set('size', params.size);
    return this.http.get<PageResponse<DailyCloseResponse>>(this.base, { params: p });
  }

  existsByDate(date: string) {
    return this.http.get<{ closed: boolean }>(`${this.base}/exists`, {
      params: new HttpParams().set('date', date),
    });
  }
}
