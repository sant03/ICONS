import { Component, effect, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LucideLayoutGrid } from '@lucide/angular';
import { AppStore } from './core/state/app-store';
import { AuthService } from './core/auth/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, LucideLayoutGrid],
  template: `
    @if (splashState() !== 'hidden') {
      <div
        class="fixed inset-0 z-[9999] bg-[var(--bg-primary)] flex flex-col items-center justify-center p-4 overflow-hidden transition-all duration-500"
        [class.opacity-0]="splashState() === 'fade-out'"
        [class.scale-95]="splashState() === 'fade-out'"
        [class.pointer-events-none]="splashState() === 'fade-out'"
      >
        <div class="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-gradient-to-b from-cyan-500/10 via-sky-500/5 to-transparent blur-3xl pointer-events-none"></div>

        <div class="z-10 flex flex-col items-center gap-8 animate-scale-in">
          <div class="w-20 h-20 rounded-3xl bg-gradient-to-tr from-sky-600 via-cyan-500 to-teal-400 p-0.5 shadow-2xl shadow-cyan-500/30">
            <div class="w-full h-full bg-[var(--bg-secondary)] rounded-[22px] flex items-center justify-center">
              <svg lucideLayoutGrid class="w-10 h-10 text-cyan-500"></svg>
            </div>
          </div>

          <div class="text-center space-y-2">
            <h1 class="text-3xl font-bold text-[var(--text-primary)] tracking-tight">ICONS</h1>
            <p class="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-widest">
              Sistema de Control de Inventario
            </p>
          </div>

          <div class="flex flex-col items-center gap-5 animate-fade-up">
            <div class="relative w-14 h-14">
              <div class="absolute inset-0 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 animate-bounce-slow">
                <div class="w-full h-full flex items-center justify-center">
                  <svg lucideLayoutGrid class="w-7 h-7 text-cyan-500"></svg>
                </div>
              </div>
            </div>
            <div class="text-center space-y-1">
              <p class="text-sm font-semibold text-[var(--text-primary)]">Estamos preparando todo</p>
              <p class="text-xs text-[var(--text-muted)]">Verificando sesión...</p>
            </div>
            <div class="flex gap-1.5">
              <div class="w-2 h-2 rounded-full bg-cyan-500 animate-bounce-dot" style="animation-delay: 0ms"></div>
              <div class="w-2 h-2 rounded-full bg-cyan-500 animate-bounce-dot" style="animation-delay: 150ms"></div>
              <div class="w-2 h-2 rounded-full bg-cyan-500 animate-bounce-dot" style="animation-delay: 300ms"></div>
            </div>
          </div>
        </div>
      </div>
    }
    <router-outlet />
  `,
})
export class App {
  private readonly store = inject(AppStore);
  protected readonly auth = inject(AuthService);
  protected readonly splashState = signal<'hidden' | 'visible' | 'fade-out'>('hidden');
  private fadeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const root = document.documentElement;
      if (this.store.theme() === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    });

    effect(() => {
      document.documentElement.setAttribute('data-font-size', this.store.fontSize());
    });

    effect(() => {
      const booting = this.auth.booting();
      if (this.fadeTimer) {
        clearTimeout(this.fadeTimer);
        this.fadeTimer = null;
      }
      if (booting) {
        this.splashState.set('visible');
      } else if (this.splashState() === 'visible') {
        this.splashState.set('fade-out');
        this.fadeTimer = setTimeout(() => {
          this.splashState.set('hidden');
          this.fadeTimer = null;
        }, 500);
      }
    });
  }
}
