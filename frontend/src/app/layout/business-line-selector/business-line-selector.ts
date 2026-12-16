import { Component, computed, effect, inject, signal } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { LucideBuilding2, LucideCheck, LucideChevronDown } from '@lucide/angular';
import { BusinessLineService } from '../../core/services/business-line.service';

@Component({
  selector: 'app-business-line-selector',
  imports: [LucideBuilding2, LucideChevronDown, LucideCheck],
  templateUrl: './business-line-selector.html',
})
export class BusinessLineSelector {
  protected readonly blService = inject(BusinessLineService);
  private readonly router = inject(Router);
  protected readonly dropdownOpen = signal(false);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );

  protected readonly allowAll = computed(() => this.currentUrl().startsWith('/reconciliation'));

  constructor() {
    effect(() => {
      const onReconciliation = this.allowAll();
      const activeId = this.blService.activeBusinessLineId();
      const lines = this.blService.businessLines();
      if (!onReconciliation && activeId === null && lines.length > 0) {
        this.blService.setActive(lines[0].id);
      }
    });
  }

  protected toggle(): void {
    if (this.blService.switchingLocked()) return;
    this.dropdownOpen.update((v) => !v);
  }

  protected close(): void {
    this.dropdownOpen.set(false);
  }

  protected select(id: number | null): void {
    if (this.blService.switchingLocked()) return;
    this.blService.setActive(id);
    this.close();
  }
}
