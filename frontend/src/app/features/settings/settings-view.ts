import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideCheck, LucideSave, LucideSparkles } from '@lucide/angular';
import { AuthService } from '../../core/auth/auth.service';
import { AppStore } from '../../core/state/app-store';

@Component({
  selector: 'app-settings-view',
  imports: [FormsModule, LucideCheck, LucideSave, LucideSparkles],
  templateUrl: './settings-view.html',
})
export class SettingsView {
  protected readonly store = inject(AppStore);
  private readonly auth = inject(AuthService);

  protected readonly minStockAlert = signal(10);
  protected readonly enableEmailAlerts = signal(true);
  protected readonly currency = signal('COP ($)');
  protected readonly companyName = signal(this.auth.currentUser()?.tenantName ?? 'ICONS');
  protected readonly saved = signal(false);

  protected handleSave(): void {
    this.saved.set(true);
    setTimeout(() => this.saved.set(false), 2000);
  }
}
