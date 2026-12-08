import { Component, inject, signal } from '@angular/core';
import { LucideBuilding2, LucideCheck, LucideChevronDown } from '@lucide/angular';
import { BusinessLineService } from '../../core/services/business-line.service';

@Component({
  selector: 'app-business-line-selector',
  imports: [LucideBuilding2, LucideChevronDown, LucideCheck],
  templateUrl: './business-line-selector.html',
})
export class BusinessLineSelector {
  protected readonly blService = inject(BusinessLineService);
  protected readonly dropdownOpen = signal(false);

  protected toggle(): void {
    this.dropdownOpen.update((v) => !v);
  }

  protected close(): void {
    this.dropdownOpen.set(false);
  }

  protected select(id: number | null): void {
    this.blService.setActive(id);
    this.close();
  }
}
