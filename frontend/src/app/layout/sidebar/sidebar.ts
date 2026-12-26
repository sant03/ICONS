import { AfterViewInit, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  LucideChevronLeft,
  LucideChevronRight,
  LucideDynamicIcon,
  LucideFactory,
  LucideFileText,
  LucideHandshake,
  LucideHome,
  LucideLayoutGrid,
  LucideLogOut,
  LucidePackage,
  LucideSettings,
  LucideShoppingBag,
  LucideSparkles,
  LucideTrendingUp,
  LucideTruck,
  LucideUsers,
  LucideX,
  type LucideIcon,
} from '@lucide/angular';
import { ViewMode } from '../../core/models/types';
import { AppStore } from '../../core/state/app-store';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';
import { BusinessLineSelector } from '../business-line-selector/business-line-selector';
import { PurchaseOrdersApi } from '../../core/api/purchase-orders.api';
import { DispatchesApi } from '../../core/api/dispatches.api';
import { BusinessLineService } from '../../core/services/business-line.service';

interface MenuItem {
  id: ViewMode;
  label: string;
  icon: LucideIcon;
  badge?: string;
  highlight?: boolean;
}

@Component({
  selector: 'app-sidebar',
  imports: [
    LucideDynamicIcon,
    LucideChevronRight,
    LucideChevronLeft,
    LucideSparkles,
    LucideLogOut,
    LucideX,
    LucideLayoutGrid,
    SwipeDismissDirective,
    BusinessLineSelector,
  ],
  templateUrl: './sidebar.html',
})
export class Sidebar implements AfterViewInit {
  protected readonly store = inject(AppStore);
  private readonly purchaseOrdersApi = inject(PurchaseOrdersApi);
  private readonly dispatchesApi = inject(DispatchesApi);
  private readonly blService = inject(BusinessLineService);

  protected readonly desktopReady = signal(false);
  protected readonly isVisibleOnMobile = signal(false);
  protected readonly isAnimatingOut = signal(false);
  protected readonly isAnimatingIn = signal(false);
  private animTimeout: ReturnType<typeof setTimeout> | null = null;
  private dismissedBySwipe = false;

  private readonly hasPendingPOs = signal(false);
  private readonly hasPendingDispatches = signal(false);

  constructor() {
    effect(() => {
      const open = this.store.sidebarOpen();
      const visible = untracked(() => this.isVisibleOnMobile());
      if (open) {
        if (this.animTimeout) clearTimeout(this.animTimeout);
        this.dismissedBySwipe = false;
        this.isAnimatingOut.set(false);
        this.isAnimatingIn.set(true);
        this.isVisibleOnMobile.set(true);
        this.animTimeout = setTimeout(() => {
          this.isAnimatingIn.set(false);
        }, 420);
      } else if (visible) {
        this.isAnimatingIn.set(false);
        if (this.animTimeout) clearTimeout(this.animTimeout);
        if (this.dismissedBySwipe) {
          this.dismissedBySwipe = false;
          this.isAnimatingOut.set(false);
          this.animTimeout = setTimeout(() => {
            this.isVisibleOnMobile.set(false);
          }, 210);
        } else {
          this.isAnimatingOut.set(true);
          this.animTimeout = setTimeout(() => {
            this.isVisibleOnMobile.set(false);
            this.isAnimatingOut.set(false);
          }, 280);
        }
      }
    });

    effect(() => {
      this.blService.activeBusinessLineId();
      this.loadBadgeCounts();
    });
  }

  protected onSwipeDismiss(): void {
    this.dismissedBySwipe = true;
    this.store.closeSidebar();
  }

  ngAfterViewInit(): void {
    requestAnimationFrame(() => {
      this.desktopReady.set(true);
    });
  }

  private loadBadgeCounts(): void {
    this.purchaseOrdersApi.list({ status: 'PENDIENTE', size: 1 }).subscribe({
      next: (page) => this.hasPendingPOs.set(page.totalElements > 0),
      error: () => this.hasPendingPOs.set(false),
    });
    this.dispatchesApi.list({ status: 'POR_ASIGNAR', size: 1 }).subscribe({
      next: (page) => this.hasPendingDispatches.set(page.totalElements > 0),
      error: () => this.hasPendingDispatches.set(false),
    });
  }

  protected readonly menuItems = computed<MenuItem[]>(() => [
    { id: 'dashboard', label: 'Inicio', icon: LucideHome },
    { id: 'users', label: 'Usuarios', icon: LucideUsers },
    { id: 'sales', label: 'Ventas', icon: LucideTrendingUp },
    { id: 'orders', label: 'Pedidos / Ventas', icon: LucideShoppingBag },
    { id: 'products', label: 'Productos', icon: LucidePackage },
    { id: 'purchase-orders', label: 'Orden de Compra', icon: LucideFileText, highlight: this.hasPendingPOs() },
    { id: 'clients', label: 'Clientes / Proveedores', icon: LucideHandshake },
    { id: 'dispatches', label: 'Despachos', icon: LucideTruck, highlight: this.hasPendingDispatches() },
    ...(this.blService.activeBusinessLine()?.productionEnabled
      ? [{ id: 'production' as ViewMode, label: 'Producción', icon: LucideFactory }]
      : []),
    { id: 'settings', label: 'Ajustes', icon: LucideSettings },
  ]);
}
