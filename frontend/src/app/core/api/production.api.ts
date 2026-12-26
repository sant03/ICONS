import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PageResponse } from './api.types';

export interface ProdMaterial {
  id: number;
  code: string;
  reference: string;
  unit: string;
  purchasePackSize: number;
  stock: number;
  minStock: number;
  minPurchase: number;
  purchasePrice: number;
  inUse: boolean;
}

export interface ProdProductOption {
  id: number;
  code: string;
  reference: string;
  dailyTarget: number | null;
  hasRecipe: boolean;
}

export interface ProdRecipe {
  productId: number;
  productReference: string;
  dailyTarget: number | null;
  materials: { materialId: number; materialReference: string; quantityPerUnit: number }[];
}

export interface ProdRun {
  id: number;
  code: string;
  runDate: string;
  status: string;
  comment: string | null;
  createdBy: string;
  createdAt: string | null;
  items: {
    productId: number;
    productReference: string;
    quantity: number;
    consumptions: {
      materialId: number;
      materialReference: string;
      quantityPerUnit: number;
      quantityConsumed: number;
    }[];
  }[];
}

export interface ProdMaterialMovement {
  id: number;
  type: string;
  quantity: number;
  stockAfter: number;
  reason: string | null;
  referenceType: string | null;
  referenceId: number | null;
  createdBy: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class ProductionApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/production`;

  listMaterials() {
    return this.http.get<ProdMaterial[]>(`${this.base}/materials`);
  }

  createMaterial(body: {
    reference: string;
    unit?: string;
    purchasePackSize?: number;
    initialStock?: number;
    minStock?: number;
    minPurchase?: number;
    purchasePrice?: number;
  }) {
    return this.http.post<ProdMaterial>(`${this.base}/materials`, body);
  }

  updateMaterial(id: number, body: {
    reference: string;
    unit?: string;
    purchasePackSize?: number;
    minStock?: number;
    minPurchase?: number;
    purchasePrice?: number;
  }) {
    return this.http.put<ProdMaterial>(`${this.base}/materials/${id}`, body);
  }

  deleteMaterial(id: number) {
    return this.http.delete<void>(`${this.base}/materials/${id}`);
  }

  purchaseMaterial(id: number, packs: number, packPrice?: number) {
    return this.http.post<ProdMaterial>(`${this.base}/materials/${id}/purchase`, {
      packs,
      packPrice: packPrice || undefined,
    });
  }

  adjustMaterial(id: number, quantity: number, reason: string) {
    return this.http.post<ProdMaterial>(`${this.base}/materials/${id}/adjust`, { quantity, reason });
  }

  materialMovements(id: number, size = 20) {
    return this.http.get<PageResponse<ProdMaterialMovement>>(
      `${this.base}/materials/${id}/movements`, { params: { size } }
    );
  }

  listProductOptions() {
    return this.http.get<ProdProductOption[]>(`${this.base}/products`);
  }

  getRecipe(productId: number) {
    return this.http.get<ProdRecipe>(`${this.base}/products/${productId}/recipe`);
  }

  saveRecipe(productId: number, body: {
    dailyTarget: number | null;
    materials: { materialId: number; quantityPerUnit: number }[];
  }) {
    return this.http.put<ProdRecipe>(`${this.base}/products/${productId}/recipe`, body);
  }

  createRun(body: {
    runDate?: string;
    comment?: string;
    items: { productId: number; quantity: number }[];
  }) {
    return this.http.post<ProdRun>(`${this.base}/runs`, body);
  }

  listRuns(size = 20) {
    return this.http.get<PageResponse<ProdRun>>(`${this.base}/runs`, { params: { size } });
  }

  getRun(id: number) {
    return this.http.get<ProdRun>(`${this.base}/runs/${id}`);
  }

  cancelRun(id: number) {
    return this.http.post<ProdRun>(`${this.base}/runs/${id}/cancel`, {});
  }
}
