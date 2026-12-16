import { Injectable, computed, inject, signal } from '@angular/core';
import { BusinessLinesApi, BusinessLineResponse } from '../api/business-lines.api';

const STORAGE_KEY = 'icons_active_business_line';

@Injectable({ providedIn: 'root' })
export class BusinessLineService {
  private readonly api = inject(BusinessLinesApi);

  readonly businessLines = signal<BusinessLineResponse[]>([]);
  readonly activeBusinessLineId = signal<number | null>(this.loadFromStorage());
  /** When > 0, switching business line is blocked (important in-progress action). */
  private readonly lockCount = signal(0);
  readonly switchingLocked = computed(() => this.lockCount() > 0);

  readonly activeBusinessLine = computed(() => {
    const id = this.activeBusinessLineId();
    if (id == null) return null;
    return this.businessLines().find((bl) => bl.id === id) ?? null;
  });

  readonly hasBusinessLines = computed(() => this.businessLines().length > 0);

  loadBusinessLines(): void {
    this.api.list().subscribe({
      next: (lines) => {
        this.businessLines.set(lines);
        const activeId = this.activeBusinessLineId();
        if (activeId != null && !lines.some((l) => l.id === activeId)) {
          this.setActive(lines.length > 0 ? lines[0].id : null);
        }
        if (activeId == null && lines.length > 0) {
          this.setActive(lines[0].id);
        }
      },
      error: () => this.businessLines.set([]),
    });
  }

  setActive(id: number | null): void {
    if (this.switchingLocked()) return;
    this.activeBusinessLineId.set(id);
    if (id != null) {
      localStorage.setItem(STORAGE_KEY, String(id));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  /** Prevent business line switching while an important action is in progress. */
  lockSwitching(): void {
    this.lockCount.update((n) => n + 1);
  }

  unlockSwitching(): void {
    this.lockCount.update((n) => Math.max(0, n - 1));
  }

  private loadFromStorage(): number | null {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored == null) return null;
    const parsed = Number(stored);
    return Number.isFinite(parsed) ? parsed : null;
  }
}
