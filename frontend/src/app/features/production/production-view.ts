import { Component, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import {
  LucideCheck,
  LucidePencil,
  LucidePlus,
  LucideTrash2,
  LucideX,
} from '@lucide/angular';
import {
  ProductionApi,
  ProdMaterial,
  ProdMaterialMovement,
  ProdProductOption,
  ProdRecipe,
  ProdRun,
} from '../../core/api/production.api';
import { UsersApi } from '../../core/api/users.api';
import { AuthService } from '../../core/auth/auth.service';
import { BusinessLineService } from '../../core/services/business-line.service';

interface RunRow {
  productId: number | null;
  quantity: number;
}

interface RecipeEntry {
  materialId: number;
  quantityPerUnit: number;
}

type Tab = 'runs' | 'materials' | 'recipes' | 'history';

@Component({
  selector: 'app-production-view',
  imports: [
    FormsModule,
    LucideCheck,
    LucidePencil,
    LucidePlus,
    LucideTrash2,
    LucideX,
  ],
  templateUrl: './production-view.html',
  host: { class: 'flex-1 min-h-0 flex flex-col overflow-hidden' },
})
export class ProductionView implements OnDestroy {
  private readonly api = inject(ProductionApi);
  private readonly usersApi = inject(UsersApi);
  private readonly auth = inject(AuthService);
  protected readonly blService = inject(BusinessLineService);
  private subs = new Subscription();
  private usersLoaded = false;

  protected readonly enabled = computed(() => !!this.blService.activeBusinessLine()?.productionEnabled);
  protected readonly userNamesById = signal<Record<string, string>>({});
  protected readonly tab = signal<Tab>('runs');
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly success = signal<string | null>(null);

  protected readonly materials = signal<ProdMaterial[]>([]);
  protected readonly products = signal<ProdProductOption[]>([]);
  protected readonly runs = signal<ProdRun[]>([]);

  // --- Daily run form
  protected readonly today = this.isoDate(new Date());
  protected readonly runDate = signal(this.today);
  protected readonly runComment = signal('');
  protected readonly runRows = signal<RunRow[]>([]);

  // --- Material CRUD / purchase / adjust / kardex
  protected readonly matFormOpen = signal(false);
  protected readonly matEditingId = signal<number | null>(null);
  protected readonly matReference = signal('');
  protected readonly matUnit = signal('Und');
  protected readonly matPackSize = signal(1);
  protected readonly matInitialStock = signal(0);
  protected readonly matMinStock = signal(0);
  protected readonly matMinPurchase = signal(1);
  protected readonly matPrice = signal(0);

  protected readonly purchaseTarget = signal<ProdMaterial | null>(null);
  protected readonly purchasePacks = signal(1);
  protected readonly purchasePackPrice = signal<number | null>(null);

  protected readonly adjustTarget = signal<ProdMaterial | null>(null);
  protected readonly adjustQuantity = signal(0);
  protected readonly adjustReason = signal('');

  protected readonly kardexTarget = signal<ProdMaterial | null>(null);
  protected readonly movements = signal<ProdMaterialMovement[]>([]);

  // --- Recipe editor
  protected readonly recipeProductId = signal<number | null>(null);
  protected readonly recipeDailyTarget = signal<number | null>(null);
  protected readonly recipeEntries = signal<RecipeEntry[]>([]);
  protected readonly savedRecipe = signal<ProdRecipe | null>(null);

  // --- Run detail
  protected readonly expandedRunId = signal<number | null>(null);

  constructor() {
    effect(() => {
      this.blService.activeBusinessLineId();
      this.blService.activeBusinessLine();
      untracked(() => {
        this.clearRecipeForm();
        this.refresh();
      });
    });
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  protected setTab(tab: Tab): void {
    this.tab.set(tab);
    this.clearMessages();
    if (tab === 'recipes' && !this.recipeProductId() && this.products().length > 0) {
      this.selectRecipeProduct(this.products()[0].id);
    }
  }

  protected refresh(): void {
    if (!this.enabled()) return;
    this.loading.set(true);
    this.error.set(null);
    this.subs.add(this.api.listMaterials().subscribe({
      next: (m) => this.materials.set(m),
      error: (e) => this.showError(e),
    }));
    this.subs.add(this.api.listProductOptions().subscribe({
      next: (p) => {
        this.products.set(p);
        const prefilled = p.filter((x) => x.dailyTarget && x.dailyTarget > 0)
          .map((x) => ({ productId: x.id, quantity: x.dailyTarget ?? 0 }));
        this.runRows.set(prefilled.length > 0 ? prefilled : [{ productId: p[0]?.id ?? null, quantity: 0 }]);
        const selected = this.recipeProductId();
        if (selected != null && p.some((x) => x.id === selected)) {
          this.loadRecipe(selected);
        } else {
          this.recipeProductId.set(null);
          this.savedRecipe.set(null);
          this.clearRecipeForm();
          if (p.length > 0 && this.tab() === 'recipes') this.loadRecipe(p[0].id);
        }
      },
      error: (e) => this.showError(e),
    }));
    this.subs.add(this.api.listRuns(30).subscribe({
      next: (page) => {
        this.runs.set(page.content);
        this.loading.set(false);
      },
      error: (e) => {
        this.showError(e);
        this.loading.set(false);
      },
    }));
    this.loadUserNamesIfAllowed();
  }

  private loadUserNamesIfAllowed(): void {
    if (this.usersLoaded) return;
    if (!this.auth.currentUser()?.permissions?.includes('USERS_VIEW')) return;
    this.usersLoaded = true;
    this.subs.add(
      this.usersApi.list({ size: 200 }).subscribe({
        next: (page) => {
          const map: Record<string, string> = {};
          for (const u of page.content) {
            map[String(u.id)] = u.fullName || u.username;
          }
          this.userNamesById.set(map);
        },
        error: () => {
          // Fallback to numeric ID formatting if user lookup fails
        },
      }),
    );
  }

  protected runTotalUnits(run: ProdRun): number {
    return run.items.reduce((acc, item) => acc + (Number(item.quantity) || 0), 0);
  }

  protected runProductsSummary(run: ProdRun): string {
    return run.items.map((item) => `${item.quantity} × ${item.productReference}`).join(' · ');
  }

  protected createdByLabel(createdBy: string): string {
    const raw = (createdBy ?? '').trim();
    if (!raw) return 'Sistema';
    const me = this.auth.currentUser();
    if (me && String(me.id) === raw) {
      return me.fullName || me.username;
    }
    const mapped = this.userNamesById()[raw];
    if (mapped) return mapped;
    return /^\d+$/.test(raw) ? `Usuario #${raw}` : raw;
  }

  protected productName(id: number | null): string {
    return this.products().find((p) => p.id === id)?.reference ?? '';
  }

  protected materialName(id: number): string {
    return this.materials().find((m) => m.id === id)?.reference ?? '#' + id;
  }

  // ------------------------------------------------------------- daily run

  protected addRunRow(): void {
    this.runRows.update((rows) => [...rows, { productId: this.products()[0]?.id ?? null, quantity: 0 }]);
  }

  protected removeRunRow(index: number): void {
    this.runRows.update((rows) => rows.filter((_, i) => i !== index));
  }

  protected submitRun(): void {
    const items = this.runRows()
      .filter((r) => r.productId != null && r.quantity > 0)
      .map((r) => ({ productId: r.productId as number, quantity: r.quantity }));
    if (items.length === 0) {
      this.error.set('Agregue al menos un producto con cantidad mayor a cero');
      return;
    }
    this.busy.set(true);
    this.clearMessages();
    this.subs.add(this.api.createRun({
      runDate: this.runDate(),
      comment: this.runComment().trim() || undefined,
      items,
    }).subscribe({
      next: (run) => {
        this.busy.set(false);
        this.runComment.set('');
        this.success.set('Producción ' + run.code + ' registrada correctamente');
        this.refresh();
      },
      error: (e) => {
        this.busy.set(false);
        this.showError(e);
      },
    }));
  }

  // ------------------------------------------------------------- materials

  protected openMatForm(material?: ProdMaterial): void {
    this.clearMessages();
    if (material) {
      this.matEditingId.set(material.id);
      this.matReference.set(material.reference);
      this.matUnit.set(material.unit);
      this.matPackSize.set(material.purchasePackSize);
      this.matInitialStock.set(0);
      this.matMinStock.set(material.minStock);
      this.matMinPurchase.set(material.minPurchase);
      this.matPrice.set(material.purchasePrice);
    } else {
      this.matEditingId.set(null);
      this.matReference.set('');
      this.matUnit.set('Und');
      this.matPackSize.set(1);
      this.matInitialStock.set(0);
      this.matMinStock.set(0);
      this.matMinPurchase.set(1);
      this.matPrice.set(0);
    }
    this.matFormOpen.set(true);
  }

  protected saveMat(): void {
    const reference = this.matReference().trim();
    if (!reference) return;
    this.busy.set(true);
    this.clearMessages();
    const editId = this.matEditingId();
    const req$ = editId != null
      ? this.api.updateMaterial(editId, {
          reference,
          unit: this.matUnit(),
          purchasePackSize: this.matPackSize(),
          minStock: this.matMinStock(),
          minPurchase: this.matMinPurchase(),
          purchasePrice: this.matPrice(),
        })
      : this.api.createMaterial({
          reference,
          unit: this.matUnit(),
          purchasePackSize: this.matPackSize(),
          initialStock: this.matInitialStock(),
          minStock: this.matMinStock(),
          minPurchase: this.matMinPurchase(),
          purchasePrice: this.matPrice(),
        });
    this.subs.add(req$.subscribe({
      next: () => {
        this.busy.set(false);
        this.matFormOpen.set(false);
        this.success.set('Material guardado');
        this.refresh();
      },
      error: (e) => {
        this.busy.set(false);
        this.showError(e);
      },
    }));
  }

  protected archiveMat(material: ProdMaterial): void {
    if (!confirm('¿Archivar el material "' + material.reference + '"?')) return;
    this.subs.add(this.api.deleteMaterial(material.id).subscribe({
      next: () => {
        this.success.set('Material archivado');
        this.refresh();
      },
      error: (e) => this.showError(e),
    }));
  }

  protected openPurchase(material: ProdMaterial): void {
    this.clearMessages();
    this.purchaseTarget.set(material);
    this.purchasePacks.set(1);
    this.purchasePackPrice.set(null);
  }

  protected submitPurchase(): void {
    const material = this.purchaseTarget();
    if (!material) return;
    this.busy.set(true);
    this.clearMessages();
    this.subs.add(this.api.purchaseMaterial(
      material.id, this.purchasePacks(), this.purchasePackPrice() ?? undefined
    ).subscribe({
      next: () => {
        this.busy.set(false);
        this.purchaseTarget.set(null);
        this.success.set('Compra registrada: +' + this.purchasePacks() * material.purchasePackSize + ' ' + material.unit);
        this.refresh();
      },
      error: (e) => {
        this.busy.set(false);
        this.showError(e);
      },
    }));
  }

  protected openAdjust(material: ProdMaterial): void {
    this.clearMessages();
    this.adjustTarget.set(material);
    this.adjustQuantity.set(0);
    this.adjustReason.set('');
  }

  protected submitAdjust(): void {
    const material = this.adjustTarget();
    if (!material) return;
    if (!this.adjustReason().trim()) {
      this.error.set('El motivo del ajuste es obligatorio');
      return;
    }
    if (this.adjustQuantity() === 0) {
      this.error.set('La cantidad debe ser distinta de cero');
      return;
    }
    this.busy.set(true);
    this.clearMessages();
    this.subs.add(this.api.adjustMaterial(
      material.id, this.adjustQuantity(), this.adjustReason().trim()
    ).subscribe({
      next: () => {
        this.busy.set(false);
        this.adjustTarget.set(null);
        this.success.set('Ajuste registrado');
        this.refresh();
      },
      error: (e) => {
        this.busy.set(false);
        this.showError(e);
      },
    }));
  }

  protected openKardex(material: ProdMaterial): void {
    this.clearMessages();
    this.kardexTarget.set(material);
    this.movements.set([]);
    this.subs.add(this.api.materialMovements(material.id, 50).subscribe({
      next: (page) => this.movements.set(page.content),
      error: (e) => this.showError(e),
    }));
  }

  // -------------------------------------------------------------- recipes

  protected selectRecipeProduct(productId: number): void {
    this.clearMessages();
    this.clearRecipeForm();
    this.loadRecipe(productId);
  }

  private clearRecipeForm(): void {
    this.recipeDailyTarget.set(null);
    this.recipeEntries.set([]);
  }

  private loadRecipe(productId: number): void {
    this.recipeProductId.set(productId);
    this.subs.add(this.api.getRecipe(productId).subscribe({
      next: (recipe) => this.savedRecipe.set(recipe),
      error: (e) => this.showError(e),
    }));
  }

  protected addRecipeEntry(): void {
    const used = new Set(this.recipeEntries().map((e) => e.materialId));
    const next = this.materials().find((m) => !used.has(m.id));
    if (!next) return;
    this.recipeEntries.update((entries) => [...entries, { materialId: next.id, quantityPerUnit: 1 }]);
  }

  protected removeRecipeEntry(index: number): void {
    this.recipeEntries.update((entries) => entries.filter((_, i) => i !== index));
  }

  protected availableMaterialsForRecipe(): ProdMaterial[] {
    const used = new Set(this.recipeEntries().map((e) => e.materialId));
    return this.materials().filter((m) => !used.has(m.id));
  }

  protected saveRecipe(): void {
    const productId = this.recipeProductId();
    if (productId == null) return;
    const target = Number(this.recipeDailyTarget()) > 0 ? Number(this.recipeDailyTarget()) : null;
    const materials = this.recipeEntries().filter((e) => e.quantityPerUnit > 0);
    if (materials.length === 0 && target == null) {
      this.error.set('Agregue materiales o una meta diaria antes de guardar');
      return;
    }
    this.busy.set(true);
    this.clearMessages();
    this.subs.add(this.api.saveRecipe(productId, {
      dailyTarget: target,
      materials,
    }).subscribe({
      next: (recipe) => {
        this.busy.set(false);
        this.savedRecipe.set(recipe);
        this.clearRecipeForm();
        this.success.set('Receta y meta diaria guardadas');
        this.refresh();
      },
      error: (e) => {
        this.busy.set(false);
        this.showError(e);
      },
    }));
  }

  // -------------------------------------------------------------- history

  protected toggleRunDetail(id: number): void {
    this.expandedRunId.update((current) => current === id ? null : id);
  }

  protected cancelRun(run: ProdRun): void {
    if (!confirm('¿Anular la producción ' + run.code + '? Se restituirán los materiales consumidos.')) return;
    this.busy.set(true);
    this.clearMessages();
    this.subs.add(this.api.cancelRun(run.id).subscribe({
      next: () => {
        this.busy.set(false);
        this.success.set('Producción ' + run.code + ' anulada');
        this.refresh();
      },
      error: (e) => {
        this.busy.set(false);
        this.showError(e);
      },
    }));
  }

  // -------------------------------------------------------------- helpers

  protected clearMessages(): void {
    this.error.set(null);
    this.success.set(null);
  }

  private showError(err: any): void {
    const detail = err?.error?.detail ?? err?.error?.message ?? 'No se pudo completar la operación';
    this.error.set(typeof detail === 'string' ? detail : 'No se pudo completar la operación');
  }

  private isoDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
}
