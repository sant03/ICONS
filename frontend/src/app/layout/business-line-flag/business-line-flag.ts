import { Component, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { LucideBuilding2, LucideCheck } from '@lucide/angular';
import { BusinessLineService } from '../../core/services/business-line.service';
import { SwipeDismissDirective } from '../../shared/directives/swipe-dismiss.directive';

/**
 * Small colored flag under the header that shows the active business line.
 * Swiping it down (or tapping it) opens a chip menu to switch business line.
 * It mirrors the sidebar selector logic without replacing it.
 */
@Component({
  selector: 'app-business-line-flag',
  imports: [LucideBuilding2, LucideCheck, SwipeDismissDirective],
  templateUrl: './business-line-flag.html',
})
export class BusinessLineFlag {
  protected readonly blService = inject(BusinessLineService);
  private readonly router = inject(Router);

  protected readonly menuOpen = signal(false);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** In reconciliation the selector can also show "Todas las líneas". */
  protected readonly allowAll = computed(() => this.currentUrl().startsWith('/reconciliation'));

  protected toggleMenu(): void {
    this.menuOpen.update((v) => !v);
  }

  protected openMenu(): void {
    this.menuOpen.set(true);
  }

  protected closeMenu(): void {
    this.menuOpen.set(false);
  }

  protected select(id: number | null): void {
    this.blService.setActive(id);
    this.closeMenu();
  }
}
