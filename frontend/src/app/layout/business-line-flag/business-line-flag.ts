import { Component, computed, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { LucideBuilding2, LucideCheck } from '@lucide/angular';
import { BusinessLineService } from '../../core/services/business-line.service';

/** Height of the pull-down rail in px (must match the template rail height). */
const RAIL_HEIGHT = 40;
/** Base height of the tab/tongue in px. */
const TAB_HEIGHT = 30;
/** Maximum extra px the tongue can stretch while dragging. */
const MAX_STRETCH = 8;
/** Stretch needed (in px) to open/close the rail on release. */
const TOGGLE_THRESHOLD = 5;
/** Ignore tiny movements so a normal tap still works. */
const DEAD_ZONE = 3;

/**
 * Colored tongue under the header that pulls down a full-width rail with the
 * business lines as chips. The tongue only stretches a few pixels while
 * dragging, and stays below the rail once it is open.
 */
@Component({
  selector: 'app-business-line-flag',
  imports: [LucideBuilding2, LucideCheck],
  templateUrl: './business-line-flag.html',
})
export class BusinessLineFlag {
  protected readonly blService = inject(BusinessLineService);
  private readonly router = inject(Router);

  protected readonly railHeight = RAIL_HEIGHT;
  protected readonly tabHeight = TAB_HEIGHT;
  protected readonly railOpen = signal(false);
  protected readonly stretch = signal(0);
  protected readonly dragging = signal(false);

  private startY = 0;
  private tracking = false;
  private ignoreClick = false;
  private ignoreClickTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  /** In reconciliation the selector can also show "Todas las líneas". */
  protected readonly allowAll = computed(() => this.currentUrl().startsWith('/reconciliation'));

  constructor() {
    // Close the rail whenever the user navigates to another view.
    effect(() => {
      this.currentUrl();
      this.railOpen.set(false);
    });
  }

  protected toggleRail(): void {
    if (!this.railOpen() && this.blService.switchingLocked()) return;
    this.railOpen.update((v) => !v);
  }

  protected select(id: number | null): void {
    if (this.blService.switchingLocked()) return;
    this.blService.setActive(id);
    this.railOpen.set(false);
  }

  protected onTouchStart(event: TouchEvent): void {
    if (event.touches.length !== 1) {
      this.resetDrag();
      return;
    }
    this.startY = event.touches[0].clientY;
    this.tracking = true;
    this.dragging.set(false);
    this.stretch.set(0);
  }

  protected onTouchMove(event: TouchEvent): void {
    if (!this.tracking || event.touches.length !== 1) return;

    const deltaY = event.touches[0].clientY - this.startY;
    if (!this.dragging()) {
      if (deltaY < DEAD_ZONE) return;
      this.dragging.set(true);
    }

    if (event.cancelable) event.preventDefault();
    this.stretch.set(Math.min(Math.max(deltaY, 0), MAX_STRETCH));
  }

  protected onTouchEnd(): void {
    if (!this.tracking) return;

    const shouldToggle = this.dragging() && this.stretch() >= TOGGLE_THRESHOLD;

    this.tracking = false;
    this.dragging.set(false);
    this.stretch.set(0);

    if (shouldToggle) {
      this.suppressNextClick();
      this.toggleRail();
    }
  }

  protected onTouchCancel(): void {
    this.resetDrag();
  }

  private resetDrag(): void {
    this.tracking = false;
    this.dragging.set(false);
    this.stretch.set(0);
  }

  protected onTabClick(): void {
    if (this.ignoreClick) return;
    this.toggleRail();
  }

  /** Avoid the synthetic click that may follow a drag gesture. */
  private suppressNextClick(): void {
    this.ignoreClick = true;
    if (this.ignoreClickTimer) clearTimeout(this.ignoreClickTimer);
    this.ignoreClickTimer = setTimeout(() => {
      this.ignoreClick = false;
      this.ignoreClickTimer = null;
    }, 350);
  }
}
