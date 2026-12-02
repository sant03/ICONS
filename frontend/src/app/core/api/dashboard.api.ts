import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface DashboardStats {
  salesToday: { total: number; count: number };
  stockAlert: { outOfStock: number; lowStock: number };
  pendingOrders: number;
  newCustomersThisMonth: number;
  recentTransactions: RecentTransaction[];
}

export interface RecentTransaction {
  id: string;
  module: string;
  description: string;
  status: string;
  amount: number;
  date: string;
  client: string | null;
}

export interface ReconciliationResponse {
  from: string;
  to: string;
  sales: ReconciliationSummary;
  purchases: ReconciliationSummary;
  orders: OrdersSummary;
  netBalance: number;
  daily: DailyRow[];
}

export interface ReconciliationSummary {
  count: number;
  total: number;
  cancelledCount: number;
  cancelledTotal: number;
}

export interface OrdersSummary {
  count: number;
  total: number;
  pendingCount: number;
  completedCount: number;
  cancelledCount: number;
}

export interface DailyRow {
  date: string;
  salesTotal: number;
  salesCount: number;
  purchasesTotal: number;
  purchasesCount: number;
  ordersTotal: number;
  ordersCount: number;
  net: number;
}

@Injectable({ providedIn: 'root' })
export class DashboardApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/dashboard`;

  getStats() {
    return this.http.get<DashboardStats>(`${this.base}/stats`);
  }

  getReconciliation(from: string, to: string) {
    return this.http.get<ReconciliationResponse>(`${this.base}/reconciliation`, {
      params: { from, to },
    });
  }
}
