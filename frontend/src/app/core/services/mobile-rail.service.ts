import { Injectable, signal, computed, inject, effect } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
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
  private readonly router = inject(Router);

  readonly enabled = signal<boolean>(this.loadEnabled());
  readonly selectedIds = signal<ViewMode[]>(this.loadItems());
  /** True when the user scrolls down on mobile/tablet (< 1024px) to clear reading space. */
  readonly scrollHidden = signal(false);

  private readonly lastScrollTops = new WeakMap<HTMLElement, number>();
  private readonly directionDeltas = new WeakMap<HTMLElement, number>();
  private activeScroller: HTMLElement | null = null;

  constructor() {
    effect(() => {
      document.documentElement.classList.toggle('mobile-scroll-hidden', this.scrollHidden());
    });

    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => this.resetScrollVisibility());
  }

  readonly items = computed<RailItem[]>(() => {
    const ids = this.selectedIds();
    return ids
      .map((id) => ALL_RAIL_OPTIONS.find((o) => o.id === id))
      .filter((o): o is RailItem => o != null);
  });

  setEnabled(value: boolean): void {
    this.enabled.set(value);
    localStorage.setItem(ENABLED_KEY, JSON.stringify(value));
    if (!value) {
      this.resetScrollVisibility();
    }
  }

  /**
   * Evaluates scroll direction on page-level scroll containers (< 1024px):
   * - Hides floating rail & FABs after scrolling down >= 28px cleanly past top.
   * - Restores them after scrolling up >= 18px or when returning near top (<= 28px).
   * - Ignores modals/dialogs, horizontal carousels, tiny containers, and iOS bottom bounce.
   */
  handleScroll(target: HTMLElement): void {
    if (typeof window === 'undefined' || window.innerWidth >= 1024) {
      this.resetScrollVisibility();
      return;
    }

    if (target.closest('[role="dialog"], .fixed, .p-select-overlay, .p-datepicker-panel')) {
      return;
    }

    // Ignore non-vertical containers (horizontal carousels) or compact inner boxes
    if (target.clientHeight < 250 || target.scrollHeight <= target.clientHeight + 24) {
      return;
    }

    if (this.activeScroller !== target) {
      this.activeScroller = target;
      this.directionDeltas.set(target, 0);
    }

    const currentTop = Math.max(0, target.scrollTop);
    const prevTop = this.lastScrollTops.get(target);
    this.lastScrollTops.set(target, currentTop);

    if (prevTop === undefined) {
      return;
    }

    const diff = currentTop - prevTop;
    if (Math.abs(diff) < 1) {
      return;
    }

    if (currentTop <= 28) {
      this.directionDeltas.set(target, 0);
      if (this.scrollHidden()) {
        this.scrollHidden.set(false);
      }
      return;
    }

    // Guard against iOS/Safari upward elastic rubber-band bounce at the very bottom
    const maxScroll = target.scrollHeight - target.clientHeight;
    if (diff < 0 && currentTop >= maxScroll - 2) {
      return;
    }

    let delta = this.directionDeltas.get(target) ?? 0;
    if ((diff > 0 && delta < 0) || (diff < 0 && delta > 0)) {
      delta = 0;
    }
    delta += diff;
    this.directionDeltas.set(target, delta);

    if (delta >= 28 && currentTop > 48) {
      if (!this.scrollHidden()) {
        this.scrollHidden.set(true);
      }
      this.directionDeltas.set(target, 0);
    } else if (delta <= -18) {
      if (this.scrollHidden()) {
        this.scrollHidden.set(false);
      }
      this.directionDeltas.set(target, 0);
    }
  }

  resetScrollVisibility(): void {
    if (this.activeScroller) {
      this.directionDeltas.set(this.activeScroller, 0);
    }
    if (this.scrollHidden()) {
      this.scrollHidden.set(false);
    }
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
