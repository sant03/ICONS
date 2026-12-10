import { Component, computed, DestroyRef, ElementRef, HostListener, inject, OnInit, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import {
  LucideBell,
  LucideBox,
  LucideChevronDown,
  LucideLayoutGrid,
  LucideBookOpen,
  LucideLoader,
  LucideLogOut,
  LucideMoon,
  LucidePackage,
  LucideSearch,
  LucideShieldCheck,
  LucideShoppingBag,
  LucideSun,
  LucideTruck,
  LucideUser,
  LucideUsers,
  LucideX,
} from '@lucide/angular';
import { AppStore } from '../../core/state/app-store';
import { AuthService } from '../../core/auth/auth.service';
import { BusinessLineService } from '../../core/services/business-line.service';
import { BusinessLineSelector } from '../business-line-selector/business-line-selector';
import { StorageUrlPipe } from '../../shared/pipes/resolve-storage-url.pipe';
import { GlobalSearchService, SearchResult } from '../../core/services/global-search.service';

@Component({
  selector: 'app-header',
  imports: [
    LucideLayoutGrid,
    LucideSearch,
    LucideShieldCheck,
    LucideSun,
    LucideMoon,
    LucideBell,
    LucideUser,
    LucideChevronDown,
    LucideBookOpen,
    LucideLogOut,
    LucideLoader,
    LucideBox,
    LucideUsers,
    LucideTruck,
    LucidePackage,
    LucideShoppingBag,
    LucideX,
    StorageUrlPipe,
    BusinessLineSelector,
  ],
  templateUrl: './header.html',
})
export class Header implements OnInit {
  protected readonly store = inject(AppStore);
  protected readonly auth = inject(AuthService);
  protected readonly searchService = inject(GlobalSearchService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly blService = inject(BusinessLineService);

  protected readonly desktopSearchInput = viewChild<ElementRef<HTMLInputElement>>('desktopSearchInput');
  protected readonly mobileSearchInput = viewChild<ElementRef<HTMLInputElement>>('mobileSearchInput');

  private readonly now = signal(new Date());
  protected readonly searchQuery = signal('');
  protected readonly searchDropdownOpen = signal(false);

  protected readonly clockTime = computed(() => {
    const d = this.now();
    return d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true });
  });

  protected readonly clockDate = computed(() => {
    const d = this.now();
    return d.toLocaleDateString('es-CO', { day: 'numeric', month: 'long' });
  });

  protected readonly userMenuOpen = signal(false);
  protected readonly userMenuAnimatingOut = signal(false);
  protected readonly mobileSearchOpen = signal(false);
  protected readonly mobileSearchAnimatingOut = signal(false);

  protected readonly groupedResults = computed(() => {
    const groups: { category: SearchResult['category']; title: string; items: SearchResult[] }[] = [];
    const map = this.searchService.groupedResults();
    const order: { cat: SearchResult['category']; title: string }[] = [
      { cat: 'product', title: 'Productos' },
      { cat: 'client', title: 'Clientes' },
      { cat: 'supplier', title: 'Proveedores' },
      { cat: 'sale', title: 'Ventas' },
      { cat: 'order', title: 'Pedidos' },
    ];
    for (const { cat, title } of order) {
      const items = map.get(cat);
      if (items?.length) groups.push({ category: cat, title, items });
    }
    return groups;
  });

  ngOnInit(): void {
    const id = setInterval(() => this.now.set(new Date()), 1000);
    this.destroyRef.onDestroy(() => clearInterval(id));
    this.blService.loadBusinessLines();
  }

  protected readonly currentModuleName = computed(() => {
    const view = this.store.currentView();
    const map: Record<string, string> = {
      dashboard: 'Inicio',
      users: 'Usuarios',
      profile: 'Perfil',
      sales: 'Ventas',
      orders: 'Pedidos',
      products: 'Productos',
      'purchase-orders': 'Orden de Compra',
      'purchase-order-detail': 'Orden de Compra',
      'purchase-order-restock': 'Reabastecer Stock',
      'purchase-order': 'Orden de Compra',
      clients: 'Clientes',
      suppliers: 'Proveedores',
      dispatches: 'Despachos',
      settings: 'Ajustes',
      'user-manual': 'Manual de Usuario',
    };
    return map[view] ?? 'ICONS';
  });

  protected readonly avatarUrl = computed(() => this.auth.currentUser()?.avatarUrl ?? null);

  protected readonly initials = computed(() => {
    const name = this.auth.currentUser()?.fullName ?? '';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name.substring(0, 2).toUpperCase() || '??';
  });

  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
      event.preventDefault();
      this.desktopSearchInput()?.nativeElement.focus();
    }
    if (event.key === 'Escape') {
      this.closeSearch();
    }
  }

  protected onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.searchQuery.set(value);
    this.searchService.search(value);
    this.searchDropdownOpen.set(value.trim().length >= 2);
  }

  protected closeSearch(): void {
    this.searchDropdownOpen.set(false);
    this.desktopSearchInput()?.nativeElement.blur();
    this.mobileSearchInput()?.nativeElement.blur();
  }

  protected selectResult(result: SearchResult): void {
    this.closeSearch();
    this.searchQuery.set('');
    this.searchService.clear();
    if (this.mobileSearchOpen()) this.closeMobileSearch();
    void this.router.navigate([result.route], { queryParams: { search: result.label } });
  }

  protected closeSearchDropdown(): void {
    this.searchDropdownOpen.set(false);
  }

  protected toggleMobileSearch(): void {
    if (this.mobileSearchOpen()) {
      this.closeMobileSearch();
    } else {
      this.mobileSearchAnimatingOut.set(false);
      this.mobileSearchOpen.set(true);
      this.searchQuery.set('');
      this.searchService.clear();
      setTimeout(() => this.mobileSearchInput()?.nativeElement.focus(), 50);
    }
  }

  private closeMobileSearch(): void {
    this.mobileSearchAnimatingOut.set(true);
    this.searchDropdownOpen.set(false);
    setTimeout(() => {
      this.mobileSearchOpen.set(false);
      this.mobileSearchAnimatingOut.set(false);
    }, 200);
  }

  protected toggleUserMenu(): void {
    if (this.userMenuOpen()) {
      this.closeUserMenu();
    } else {
      this.userMenuAnimatingOut.set(false);
      this.userMenuOpen.set(true);
    }
  }

  protected closeUserMenu(): void {
    if (!this.userMenuOpen() || this.userMenuAnimatingOut()) return;
    this.userMenuAnimatingOut.set(true);
    setTimeout(() => {
      this.userMenuOpen.set(false);
      this.userMenuAnimatingOut.set(false);
    }, 180);
  }

  protected goToProfile(): void {
    this.closeUserMenu();
    void this.router.navigate(['/profile']);
  }

  protected goToManual(): void {
    this.closeUserMenu();
    void this.router.navigate(['/user-manual']);
  }

  protected logOut(): void {
    this.closeUserMenu();
    void this.auth.logout();
  }
}
