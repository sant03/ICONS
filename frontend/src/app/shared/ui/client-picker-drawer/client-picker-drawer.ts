import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideSearch, LucideUser, LucideX } from '@lucide/angular';
import { SwipeDismissDirective } from '../../directives/swipe-dismiss.directive';
import { StorageUrlPipe } from '../../pipes/resolve-storage-url.pipe';
import { CustomerResponse } from '../../../core/api/customers.api';

@Component({
  selector: 'app-client-picker-drawer',
  standalone: true,
  imports: [FormsModule, SwipeDismissDirective, StorageUrlPipe, LucideSearch, LucideUser, LucideX],
  templateUrl: './client-picker-drawer.html',
})
export class ClientPickerDrawerComponent {
  readonly customers = input<CustomerResponse[]>([]);
  readonly selectedName = input<string>('');
  readonly customerSelected = output<string>();

  protected readonly isOpen = signal(false);
  protected readonly isAnimatingOut = signal(false);
  protected readonly searchTerm = signal('');

  protected readonly filteredCustomers = computed(() => {
    const term = this.searchTerm().toLowerCase();
    if (!term) return this.customers();
    return this.customers().filter((c) =>
      c.name.toLowerCase().includes(term) ||
      (c.phone && c.phone.toLowerCase().includes(term)) ||
      (c.docId && c.docId.toLowerCase().includes(term)),
    );
  });

  protected readonly selectedLabel = computed(() => this.selectedName() || '');

  open(): void {
    this.searchTerm.set('');
    this.isAnimatingOut.set(false);
    this.isOpen.set(true);
  }

  close(): void {
    if (!this.isOpen() || this.isAnimatingOut()) return;
    this.isAnimatingOut.set(true);
    setTimeout(() => {
      this.isOpen.set(false);
      this.isAnimatingOut.set(false);
    }, 220);
  }

  protected onBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.close();
  }

  protected selectCustomer(name: string): void {
    this.customerSelected.emit(name);
    this.close();
  }
}
