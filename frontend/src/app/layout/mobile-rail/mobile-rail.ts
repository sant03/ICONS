import { Component, computed, DestroyRef, effect, inject } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { AppStore } from '../../core/state/app-store';
import { MobileRailService } from '../../core/services/mobile-rail.service';

@Component({
  selector: 'app-mobile-rail',
  imports: [LucideDynamicIcon],
  template: `
    @if (rail.enabled() && rail.items().length > 0) {
      @let isHidden = store.sidebarOpen() || rail.scrollHidden();
      <nav
        [class]="
          'fixed inset-x-0 z-10 lg:hidden transition-all duration-200 ease-out ' +
          (hasBottomFooter() ? 'bottom-[5.5rem]' : 'bottom-0') +
          (isHidden
            ? ' pointer-events-none opacity-0 ' +
              (hasBottomFooter() ? 'translate-y-[calc(100%+6rem)]' : 'translate-y-full')
            : ' opacity-100 translate-y-0')
        "
      >
        <!-- Glassmorphic rail -->
        <div class="mx-3 mb-3 px-1 py-1.5 rounded-2xl bg-[var(--bg-card)]/85 backdrop-blur-xl border border-[var(--border-color)] shadow-[0_-4px_24px_rgba(0,0,0,0.12)] dark:shadow-[0_-4px_24px_rgba(0,0,0,0.4)]">
          <div class="flex items-center justify-around">
            @for (item of rail.items(); track item.id) {
              @let isActive = store.isViewActive(item.id);
              <button
                type="button"
                (click)="store.navigate(item.id); store.closeSidebar()"
                class="relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-2 min-w-[3.5rem] rounded-xl transition-all duration-200 cursor-pointer"
                [class]="isActive
                  ? 'text-cyan-500 dark:text-cyan-400'
                  : 'text-[var(--text-muted)] active:scale-95'"
              >
                <!-- Active background pill -->
                @if (isActive) {
                  <span class="absolute inset-0 rounded-xl bg-cyan-500/10 dark:bg-cyan-400/10 animate-rail-active"></span>
                }

                <!-- Active top dot indicator -->
                @if (isActive) {
                  <span class="absolute -top-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-cyan-500 dark:bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.8)]"></span>
                }

                <svg
                  [lucideIcon]="item.icon"
                  class="w-5 h-5 relative z-10 transition-transform duration-200"
                  [class]="isActive ? 'scale-110' : ''"
                ></svg>
                <span
                  class="text-[9px] font-semibold leading-none relative z-10 transition-all duration-200"
                  [class]="isActive ? 'text-cyan-500 dark:text-cyan-400 font-bold' : ''"
                >{{ item.label }}</span>
              </button>
            }
          </div>
        </div>
      </nav>
    }
  `,
})
export class MobileRail {
  protected readonly store = inject(AppStore);
  protected readonly rail = inject(MobileRailService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly isVisible = computed(() => this.rail.enabled() && this.rail.items().length > 0);

  /**
   * The reconciliation view renders its own fixed footer with the
   * "Arqueo de Caja" / "Arqueos" actions. Lift the rail above it so the
   * footer stays visible and the rail is not hidden underneath it.
   */
  protected readonly hasBottomFooter = computed(() => this.store.currentView() === 'reconciliation');

  constructor() {
    effect(() => {
      document.documentElement.classList.toggle('mobile-rail-active', this.isVisible());
    });
    this.destroyRef.onDestroy(() => {
      document.documentElement.classList.remove('mobile-rail-active');
    });
  }
}
