import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { LucideBox, LucideSearch, LucideX } from '@lucide/angular';
import { SwipeDismissDirective } from '../../directives/swipe-dismiss.directive';
import { StorageUrlPipe } from '../../pipes/resolve-storage-url.pipe';
import { ProductResponse } from '../../../core/api/products.api';

@Component({
  selector: 'app-product-picker-drawer',
  standalone: true,
  imports: [FormsModule, DecimalPipe, SwipeDismissDirective, StorageUrlPipe, LucideBox, LucideSearch, LucideX],
  templateUrl: './product-picker-drawer.html',
})
export class ProductPickerDrawerComponent {
  readonly products = input<ProductResponse[]>([]);
  readonly selectedId = input<number | null>(null);
  readonly productSelected = output<number>();

  protected readonly isOpen = signal(false);
  protected readonly isAnimatingOut = signal(false);
  protected readonly searchTerm = signal('');
  protected readonly selectedCategory = signal<string | null>(null);

  protected readonly availableProducts = computed(() =>
    this.products().filter((p) => !p.blocked && p.stock > 0),
  );

  protected readonly categories = computed(() => {
    const cats = new Set<string>();
    for (const p of this.availableProducts()) {
      cats.add(p.categoryName || 'Sin categoría');
    }
    return Array.from(cats).sort();
  });

  protected readonly filteredProducts = computed(() => {
    let list = this.availableProducts();
    const cat = this.selectedCategory();
    if (cat) list = list.filter((p) => (p.categoryName || 'Sin categoría') === cat);
    const term = this.searchTerm().toLowerCase();
    if (term) list = list.filter((p) =>
      p.reference.toLowerCase().includes(term) || p.code.toLowerCase().includes(term),
    );
    return list;
  });

  protected readonly selectedProductLabel = computed(() => {
    const id = this.selectedId();
    if (id == null) return '';
    return this.products().find((p) => p.id === id)?.reference ?? '';
  });

  open(): void {
    this.searchTerm.set('');
    this.selectedCategory.set(null);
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

  protected selectProduct(id: number): void {
    this.productSelected.emit(id);
    this.close();
  }

  protected toggleCategory(cat: string): void {
    this.selectedCategory.update((prev) => (prev === cat ? null : cat));
  }
}
