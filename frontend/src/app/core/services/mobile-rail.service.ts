import { Injectable, signal, computed } from '@angular/core';
import { ViewMode } from '../models/types';
import {
  LucideFileText,
  LucideHandshake,
  LucideHistory,
  LucideHome,
  LucidePackage,
  LucideSettings,
  LucideShoppingBag,
  LucideTrendingUp,
  LucideTruck,
  LucideUsers,
  type LucideIcon,
} from '@lucide/angular';

export interface RailItem {
  id: ViewMode;
  label: string;
  icon: LucideIcon;
}

const ENABLED_KEY = 'icons_mobile_rail_enabled';
const ITEMS_KEY = 'icons_mobile_rail_items';

const DEFAULT_ITEMS: ViewMode[] = ['dashboard', 'sales', 'orders', 'products', 'reconciliation'];

export const ALL_RAIL_OPTIONS: RailItem[] = [
  { id: 'dashboard', label: 'Inicio', icon: LucideHome },
  { id: 'sales', label: 'Ventas', icon: LucideTrendingUp },
  { id: 'orders', label: 'Pedidos', icon: LucideShoppingBag },
  { id: 'products', label: 'Productos', icon: LucidePackage },
  { id: 'reconciliation', label: 'Historial', icon: LucideHistory },
  { id: 'users', label: 'Usuarios', icon: LucideUsers },
  { id: 'purchase-orders', label: 'Compras', icon: LucideFileText },
  { id: 'clients', label: 'Clientes', icon: LucideHandshake },
  { id: 'dispatches', label: 'Despachos', icon: LucideTruck },
  { id: 'settings', label: 'Ajustes', icon: LucideSettings },
];

@Injectable({ providedIn: 'root' })
export class MobileRailService {
  readonly enabled = signal<boolean>(this.loadEnabled());
  readonly selectedIds = signal<ViewMode[]>(this.loadItems());

  readonly items = computed<RailItem[]>(() => {
    const ids = this.selectedIds();
    return ids
      .map((id) => ALL_RAIL_OPTIONS.find((o) => o.id === id))
      .filter((o): o is RailItem => o != null);
  });

  setEnabled(value: boolean): void {
    this.enabled.set(value);
    localStorage.setItem(ENABLED_KEY, JSON.stringify(value));
  }

  toggleItem(id: ViewMode): void {
    const current = this.selectedIds();
    if (current.includes(id)) {
      this.selectedIds.set(current.filter((i) => i !== id));
    } else if (current.length < 5) {
      this.selectedIds.set([...current, id]);
    }
    localStorage.setItem(ITEMS_KEY, JSON.stringify(this.selectedIds()));
  }

  private loadEnabled(): boolean {
    const stored = localStorage.getItem(ENABLED_KEY);
    return stored != null ? JSON.parse(stored) : true;
  }

  private loadItems(): ViewMode[] {
    const stored = localStorage.getItem(ITEMS_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as ViewMode[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 5);
      } catch { /* use defaults */ }
    }
    return DEFAULT_ITEMS;
  }
}
