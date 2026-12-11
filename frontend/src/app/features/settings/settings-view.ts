import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideBuilding2,
  LucideCheck,
  LucideDynamicIcon,
  LucidePencil,
  LucidePlus,
  LucideSave,
  LucideSmartphone,
  LucideSparkles,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import { AuthService } from '../../core/auth/auth.service';
import { AppStore } from '../../core/state/app-store';
import { BusinessLinesApi, BusinessLineResponse } from '../../core/api';
import { BusinessLineService } from '../../core/services/business-line.service';
import { MobileRailService, ALL_RAIL_OPTIONS } from '../../core/services/mobile-rail.service';

@Component({
  selector: 'app-settings-view',
  imports: [
    FormsModule,
    LucideBuilding2,
    LucideCheck,
    LucideDynamicIcon,
    LucidePencil,
    LucidePlus,
    LucideSave,
    LucideSmartphone,
    LucideSparkles,
    LucideTrash2,
    LucideX,
  ],
  templateUrl: './settings-view.html',
})
export class SettingsView implements OnInit {
  protected readonly store = inject(AppStore);
  private readonly auth = inject(AuthService);
  private readonly blApi = inject(BusinessLinesApi);
  private readonly blService = inject(BusinessLineService);
  protected readonly railService = inject(MobileRailService);
  protected readonly railOptions = ALL_RAIL_OPTIONS;

  protected readonly minStockAlert = signal(10);
  protected readonly enableEmailAlerts = signal(true);
  protected readonly currency = signal('COP ($)');
  protected readonly companyName = signal(this.auth.currentUser()?.tenantName ?? 'ICONS');
  protected readonly saved = signal(false);

  protected readonly businessLines = signal<BusinessLineResponse[]>([]);
  protected readonly blFormOpen = signal(false);
  protected readonly blEditingId = signal<number | null>(null);
  protected readonly blName = signal('');
  protected readonly blDescription = signal('');
  protected readonly blColor = signal('#3b82f6');
  protected readonly blSaving = signal(false);

  protected readonly colorPalette = [
    '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444',
    '#f97316', '#eab308', '#22c55e', '#06b6d4',
  ];

  ngOnInit(): void {
    this.loadBusinessLines();
  }

  private loadBusinessLines(): void {
    this.blApi.list().subscribe({
      next: (lines) => this.businessLines.set(lines),
      error: () => this.businessLines.set([]),
    });
  }

  protected openBlForm(bl?: BusinessLineResponse): void {
    if (bl) {
      this.blEditingId.set(bl.id);
      this.blName.set(bl.name);
      this.blDescription.set(bl.description ?? '');
      this.blColor.set(bl.color ?? '#3b82f6');
    } else {
      this.blEditingId.set(null);
      this.blName.set('');
      this.blDescription.set('');
      this.blColor.set('#3b82f6');
    }
    this.blFormOpen.set(true);
  }

  protected cancelBlForm(): void {
    this.blFormOpen.set(false);
  }

  protected saveBl(): void {
    const name = this.blName().trim();
    if (!name) return;
    this.blSaving.set(true);

    const body = { name, description: this.blDescription().trim() || undefined, color: this.blColor() };
    const editId = this.blEditingId();

    const req$ = editId != null
      ? this.blApi.update(editId, body)
      : this.blApi.create(body);

    req$.subscribe({
      next: () => {
        this.blFormOpen.set(false);
        this.blSaving.set(false);
        this.loadBusinessLines();
        this.blService.loadBusinessLines();
      },
      error: () => this.blSaving.set(false),
    });
  }

  protected deleteBl(id: number): void {
    this.blApi.delete(id).subscribe({
      next: () => {
        this.loadBusinessLines();
        this.blService.loadBusinessLines();
      },
    });
  }

  protected handleSave(): void {
    this.saved.set(true);
    setTimeout(() => this.saved.set(false), 2000);
  }
}
