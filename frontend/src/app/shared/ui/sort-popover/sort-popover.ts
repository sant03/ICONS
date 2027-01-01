import { Component, HostListener, input, output, signal } from '@angular/core';
import { LucideArrowUpDown } from '@lucide/angular';

export interface SortPopoverOption<T extends string = string> {
  value: T;
  label: string;
}

@Component({
  selector: 'app-sort-popover',
  standalone: true,
  imports: [LucideArrowUpDown],
  template: `
    <div class="relative">
      <button
        type="button"
        title="Ordenar"
        aria-label="Ordenar"
        (click)="toggle()"
        [class]="
          'relative z-20 p-2 max-lg:min-w-[44px] max-lg:inline-flex max-lg:items-center max-lg:justify-center rounded-xl border transition-colors cursor-pointer ' +
          (isOpen() || (defaultValue() !== '' && value() !== defaultValue())
            ? 'bg-cyan-500/10 border-cyan-500 text-cyan-500'
            : 'bg-[var(--bg-tertiary)] border-[var(--border-color)] text-[var(--text-primary)] hover:border-cyan-500')
        "
      >
        <svg
          lucideArrowUpDown
          [class]="
            'w-3.5 h-3.5 ' +
            (isOpen() || (defaultValue() !== '' && value() !== defaultValue())
              ? 'text-cyan-500'
              : 'text-[var(--text-muted)]')
          "
        ></svg>
      </button>

      @if (isOpen()) {
        <div class="fixed inset-0 z-20" (click)="close()" aria-hidden="true"></div>
        <div
          [class]="
            'absolute top-full mt-2 z-30 bg-[var(--bg-card)] opacity-100 border border-[var(--border-color)] rounded-xl shadow-xl p-2 space-y-1 min-w-[180px] ' +
            (align() === 'left' ? 'left-0 ' : 'right-0 ') +
            (animatingOut() ? 'animate-dropdown-out' : 'animate-dropdown-in')
          "
        >
          <p class="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Ordenar por
          </p>
          @for (opt of options(); track opt.value) {
            <button
              type="button"
              (click)="selectOption(opt.value)"
              [class]="
                'w-full text-left px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-colors ' +
                (value() === opt.value
                  ? 'bg-cyan-500/10 text-cyan-500 font-semibold'
                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]')
              "
            >
              {{ opt.label }}
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class SortPopoverComponent {
  readonly options = input<readonly SortPopoverOption[]>([]);
  readonly value = input<string>('');
  readonly defaultValue = input<string>('');
  readonly align = input<'left' | 'right'>('right');
  readonly valueChange = output<string>();
  readonly opened = output<void>();

  protected readonly isOpen = signal(false);
  protected readonly animatingOut = signal(false);
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen()) this.close();
  }

  protected toggle(): void {
    if (this.isOpen()) {
      this.close();
    } else {
      if (this.closeTimer) {
        clearTimeout(this.closeTimer);
        this.closeTimer = null;
      }
      this.animatingOut.set(false);
      this.isOpen.set(true);
      this.opened.emit();
    }
  }

  close(): void {
    if (!this.isOpen() || this.animatingOut()) return;
    this.animatingOut.set(true);
    this.closeTimer = setTimeout(() => {
      this.isOpen.set(false);
      this.animatingOut.set(false);
      this.closeTimer = null;
    }, 180);
  }

  protected selectOption(val: string): void {
    this.valueChange.emit(val);
    this.close();
  }
}
