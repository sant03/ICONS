import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface BusinessLineResponse {
  id: number;
  name: string;
  description: string | null;
  color: string | null;
  status: string;
  createdAt: string;
  productionEnabled: boolean;
  productionEligible: boolean;
}

export interface CreateBusinessLineRequest {
  name: string;
  description?: string;
  color?: string;
  productionEnabled?: boolean;
}

export interface UpdateBusinessLineRequest {
  name?: string;
  description?: string;
  color?: string;
  productionEnabled?: boolean;
}

@Injectable({ providedIn: 'root' })
export class BusinessLinesApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/business-lines`;

  list() {
    return this.http.get<BusinessLineResponse[]>(this.base);
  }

  getById(id: number) {
    return this.http.get<BusinessLineResponse>(`${this.base}/${id}`);
  }

  create(body: CreateBusinessLineRequest) {
    return this.http.post<BusinessLineResponse>(this.base, body);
  }

  update(id: number, body: UpdateBusinessLineRequest) {
    return this.http.put<BusinessLineResponse>(`${this.base}/${id}`, body);
  }

  delete(id: number) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
