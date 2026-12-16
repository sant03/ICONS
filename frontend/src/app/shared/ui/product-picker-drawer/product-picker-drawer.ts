import { Component, computed, effect, ElementRef, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { LucideBox, LucideChevronLeft, LucideChevronRight, LucideSearch, LucideX } from '@lucide/angular';
import { SwipeDismissDirective } from '../../directives/swipe-dismiss.directive';
import { StorageUrlPipe } from '../../pipes/resolve-storage-url.pipe';
import { ProductResponse } from '../../../core/api/products.api';

@Component({
  selector: 'app-product-picker-drawer',
  standalone: true,
  imports: [
    FormsModule,
    DecimalPipe,
    SwipeDismissDirective,
    StorageUrlPipe,
    LucideBox,
    LucideChevronLeft,
    LucideChevronRight,
    LucideSearch,
    LucideX,
  ],
  templateUrl: './product-picker-drawer.html',
})
export class ProductPickerDrawerComponent {
  readonly products = input<ProductResponse[]>([]);
  readonly selectedId = input<number | null>(null);
  readonly hideTrigger = input<boolean>(false);
  readonly allowOutOfStock = input<boolean>(false);
  readonly priceField = input<'sale' | 'purchase'>('sale');
  readonly productSelected = output<number>();

  protected readonly catScrollContainer = viewChild<ElementRef<HTMLDivElement>>('catScrollContainer');
  protected readonly canScrollCatLeft = signal(false);
  protected readonly canScrollCatRight = signal(false);

  protected readonly isOpen = signal(false);
  protected readonly isAnimatingOut = signal(false);
  protected readonly searchTerm = signal('');
  protected readonly selectedCategory = signal<string | null>(null);

  protected readonly availableProducts = computed(() =>
    this.products().filter((p) => !p.blocked && (this.allowOutOfStock() || p.stock > 0)),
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

  constructor() {
    effect(() => {
      this.categories();
      if (this.isOpen()) {
        setTimeout(() => this.checkCategoryScroll(), 60);
      }
    });
  }

  open(): void {
    this.searchTerm.set('');
    this.selectedCategory.set(null);
    this.isAnimatingOut.set(false);
    this.isOpen.set(true);
    setTimeout(() => this.checkCategoryScroll(), 60);
  }

  protected checkCategoryScroll(): void {
    const el = this.catScrollContainer()?.nativeElement;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    this.canScrollCatLeft.set(scrollLeft > 4);
    this.canScrollCatRight.set(scrollLeft < scrollWidth - clientWidth - 4);
  }

  protected scrollCategories(direction: 'left' | 'right'): void {
    const el = this.catScrollContainer()?.nativeElement;
    if (!el) return;
    el.scrollBy({
      left: direction === 'right' ? 180 : -180,
      behavior: 'smooth',
    });
    setTimeout(() => this.checkCategoryScroll(), 300);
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
