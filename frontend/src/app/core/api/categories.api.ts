import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface CategoryResponse {
  id: number;
  name: string;
  status: string;
  productCount: number;
  businessLineIds: number[];
}

@Injectable({ providedIn: 'root' })
export class CategoriesApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/categories`;

  list() {
    return this.http.get<CategoryResponse[]>(this.base);
  }

  getById(id: number) {
    return this.http.get<CategoryResponse>(`${this.base}/${id}`);
  }

  create(body: { name: string; businessLineIds?: number[] }) {
    return this.http.post<CategoryResponse>(this.base, body);
  }

  update(id: number, body: { name?: string; businessLineIds?: number[] }) {
    return this.http.put<CategoryResponse>(`${this.base}/${id}`, body);
  }

  delete(id: number) {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
