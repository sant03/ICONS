import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { LucideWallet, LucideX } from '@lucide/angular';
import { ViewMode } from '../../../core/models/types';
import { AppStore } from '../../../core/state/app-store';
import {
  EMPTY_FINANCIAL_SNAPSHOT,
  FinancialOverviewService,
  FinancialSnapshot,
} from '../../../core/services/financial-overview.service';
import { AvailableCapitalCard } from '../../../features/dashboard/available-capital-card/available-capital-card';
import { SwipeDismissDirective } from '../../directives/swipe-dismiss.directive';

@Component({
  selector: 'app-available-capital-dialog',
  standalone: true,
  imports: [AvailableCapitalCard, SwipeDismissDirective, LucideWallet, LucideX],
  templateUrl: './available-capital-dialog.html',
})
export class AvailableCapitalDialog {
  private readonly store = inject(AppStore);
  private readonly financialOverview = inject(FinancialOverviewService);

  readonly isOpen = input<boolean>(false);
  readonly closed = output<void>();

  protected readonly isVisible = signal(false);
  protected readonly isAnimatingOut = signal(false);
  protected readonly loading = signal(false);
  protected readonly hasLoaded = signal(false);
  protected readonly snapshot = signal<FinancialSnapshot>(EMPTY_FINANCIAL_SNAPSHOT);
  private closeTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      const open = this.isOpen();
      if (open) {
        if (this.closeTimer) {
          clearTimeout(this.closeTimer);
          this.closeTimer = undefined;
        }
        this.isAnimatingOut.set(false);
        this.isVisible.set(true);
        untracked(() => this.refreshSnapshot());
      } else if (this.isVisible() && !this.isAnimatingOut()) {
        this.triggerCloseAnimation();
      }
    });
  }

  private refreshSnapshot(): void {
    if (!this.hasLoaded()) {
      this.loading.set(true);
    }
    this.financialOverview.loadSnapshot().subscribe({
      next: (data) => {
        this.snapshot.set(data);
        this.hasLoaded.set(true);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  protected requestClose(): void {
    if (this.isAnimatingOut()) return;
    this.triggerCloseAnimation(true);
  }

  private triggerCloseAnimation(emitClosed = false): void {
    this.isAnimatingOut.set(true);
    this.closeTimer = setTimeout(() => {
      this.isVisible.set(false);
      this.isAnimatingOut.set(false);
      if (emitClosed) {
        this.closed.emit();
      }
    }, 220);
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.requestClose();
    }
  }

  protected handleNavigate(view: ViewMode): void {
    this.requestClose();
    setTimeout(() => this.store.navigate(view), 230);
  }
}
