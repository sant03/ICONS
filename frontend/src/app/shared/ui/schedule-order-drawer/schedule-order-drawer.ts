import { Component, computed, effect, inject, OnDestroy, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LucideAlertTriangle,
  LucideBell,
  LucideCalendar,
  LucideCheckCircle2,
  LucideChevronDown,
  LucideChevronUp,
  LucideClock,
  LucidePackage,
  LucidePause,
  LucidePlay,
  LucideShieldCheck,
  LucideSparkles,
  LucideTrash2,
  LucideX,
  LucideZap,
} from '@lucide/angular';
import { RecurrenceFrequency, ScheduledOrderRule, TriggerMode } from '../../../core/models/types';
import { AppStore } from '../../../core/state/app-store';
import {
  EMPTY_FINANCIAL_SNAPSHOT,
  FinancialOverviewService,
  FinancialSnapshot,
} from '../../../core/services/financial-overview.service';
import {
  PurchaseOrdersApi,
  ScheduledOrderRulesApi,
  ScheduledOrderRuleResponse,
  SuppliersApi,
} from '../../../core/api';
import { SwipeDismissDirective } from '../../directives/swipe-dismiss.directive';
import { CustomSelectComponent, SelectOption } from '../custom-select/custom-select';
import { CustomDatePickerComponent } from '../custom-datepicker/custom-datepicker';
import { BusinessLineService } from '../../../core/services/business-line.service';

const WEEK_DAYS = [
  { id: 'L', label: 'L' },
  { id: 'M', label: 'M' },
  { id: 'X', label: 'X' },
  { id: 'J', label: 'J' },
  { id: 'V', label: 'V' },
  { id: 'S', label: 'S' },
  { id: 'D', label: 'D' },
];

interface SupplierOption {
  id: number;
  name: string;
}

interface TemplateOption {
  id: number;
  code: string;
  supplierId: number | null;
  supplierName: string;
  itemsCount: number;
  total: number;
  paymentMethod: string;
}

@Component({
  selector: 'app-schedule-order-drawer',
  imports: [
    FormsModule,
    SwipeDismissDirective,
    CustomSelectComponent,
    CustomDatePickerComponent,
    LucideAlertTriangle,
    LucideBell,
    LucideCalendar,
    LucideCheckCircle2,
    LucideChevronDown,
    LucideChevronUp,
    LucideClock,
    LucidePackage,
    LucidePause,
    LucidePlay,
    LucideShieldCheck,
    LucideSparkles,
    LucideTrash2,
    LucideX,
    LucideZap,
  ],
  templateUrl: './schedule-order-drawer.html',
})
export class ScheduleOrderDrawer implements OnDestroy {
  private switchLocked = false;
  protected readonly store = inject(AppStore);
  private readonly rulesApi = inject(ScheduledOrderRulesApi);
  private readonly suppliersApi = inject(SuppliersApi);
  private readonly ordersApi = inject(PurchaseOrdersApi);
  private readonly financialOverview = inject(FinancialOverviewService);
  private readonly blService = inject(BusinessLineService);

  private readonly financialSnapshot = signal<FinancialSnapshot>(EMPTY_FINANCIAL_SNAPSHOT);

  protected readonly availableCapital = computed(() => {
    const snap = this.financialSnapshot();
    const sales = [...snap.todaySales, ...snap.historicalSales];
    const collectedSales = sales
      .filter(s => s.status !== 'Pendiente' && s.status !== 'Reembolsado')
      .reduce((sum, s) => sum + s.total - (s.profit ?? 0), 0);
    const collectedOrders = snap.orders
      .filter(o => o.status === 'COMPLETED' || o.paymentStatus === 'Pagado')
      .reduce((sum, o) => sum + (o.totalAmount ?? o.units * 400) - (o.totalProfit ?? 0), 0);
    const committedPOs = snap.purchaseOrders
      .filter(po => po.status === 'Disponible')
      .reduce((sum, po) => sum + po.total, 0);
    return collectedSales + collectedOrders - committedPOs;
  });

  constructor() {
    effect(() => {
      const open = this.store.isScheduleDrawerOpen();
      if (open && !this.switchLocked) {
        this.blService.lockSwitching();
        this.switchLocked = true;
      } else if (!open && this.switchLocked) {
        this.blService.unlockSwitching();
        this.switchLocked = false;
      }
      if (open) {
        untracked(() => {
          this.syncFromContext();
          this.loadRules();
          this.loadSuppliers();
          this.loadTemplates();
          this.financialOverview.loadSnapshot().subscribe({
            next: (snap) => {
              this.financialSnapshot.set(snap);
              this.maxBudget.set(Math.max(0, this.availableCapital()));
            },
          });
        });
      }
    });
  }

  ngOnDestroy(): void {
    if (this.switchLocked) {
      this.blService.unlockSwitching();
      this.switchLocked = false;
    }
  }

  protected readonly WEEK_DAYS = WEEK_DAYS;

  protected readonly ruleName = signal('');
  protected readonly selectedSupplierId = signal<number>(0);
  protected readonly triggerMode = signal<TriggerMode>('schedule');
  protected readonly frequency = signal<RecurrenceFrequency>('weekly');
  protected readonly startDate = signal(this.todayLocal());
  protected readonly executionTime = signal('00:00');
  protected readonly weekDays = signal<string[]>(['L', 'J']);
  protected readonly autoApprove = signal(true);
  protected readonly maxBudget = signal(0);
  protected readonly notifyEmail = signal(true);
  protected readonly justSaved = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly isSaving = signal(false);
  protected readonly isLoadingRules = signal(false);
  protected readonly rules = signal<ScheduledOrderRule[]>([]);
  protected readonly supplierOptions = signal<SupplierOption[]>([]);
  protected readonly templateOptions = signal<TemplateOption[]>([]);
  protected readonly templateOrderId = signal<number | null>(null);
  protected readonly rulePendingDelete = signal<ScheduledOrderRule | null>(null);
  protected readonly isDeletePopupOpen = signal(false);
  protected readonly isDeletePopupAnimatingOut = signal(false);
  protected readonly isDeleting = signal(false);
  protected readonly ruleReassigning = signal<ScheduledOrderRule | null>(null);
  protected readonly isReassignAnimatingOut = signal(false);
  protected readonly reassignTemplateId = signal<number | null>(null);
  protected readonly reassignExtraOptions = signal<TemplateOption[]>([]);
  protected readonly isReassigning = signal(false);
  protected readonly reassignError = signal('');
  protected readonly expandedRuleId = signal<string | null>(null);

  protected readonly ctx = computed(() => this.store.scheduleDrawerContext());

  protected readonly selectedTemplate = computed(() => {
    const id = this.templateOrderId();
    if (id == null) return null;
    return this.templateOptions().find((t) => t.id === id) ?? null;
  });

  protected readonly selectedSupplierName = computed(() => {
    const id = this.selectedSupplierId();
    const option = this.supplierOptions().find((s) => s.id === id);
    return option?.name ?? this.ctx()?.supplier ?? '';
  });

  protected readonly reassignOptions = computed(() => {
    const base = this.templateOptions();
    const extra = this.reassignExtraOptions().filter(
      (t) => !base.some((b) => b.id === t.id),
    );
    return [...base, ...extra];
  });

  protected readonly NO_TEMPLATE_VALUE = '__NONE__';

  protected readonly frequencySelectOptions: SelectOption[] = [
    { value: 'once', label: 'Una sola vez' },
    { value: 'daily', label: 'Diaria' },
    { value: 'weekly', label: 'Semanal' },
    { value: 'biweekly', label: 'Quincenal' },
    { value: 'monthly', label: 'Mensual' },
  ];

  protected readonly templateSelectOptions = computed<SelectOption[]>(() => [
    { value: this.NO_TEMPLATE_VALUE, label: 'Sin plantilla (usar stock bajo)' },
    ...this.templateOptions().map((t) => ({
      value: t.id,
      label: `#${t.code} · ${t.supplierName} · ${t.itemsCount} prod · $${t.total.toLocaleString()}`,
    })),
  ]);

  protected readonly templateSelectValue = computed<string | number>(
    () => this.templateOrderId() ?? this.NO_TEMPLATE_VALUE,
  );

  protected readonly supplierSelectOptions = computed<SelectOption[]>(() =>
    this.supplierOptions().map((opt) => ({ value: opt.id, label: opt.name })),
  );

  protected readonly reassignAllowsNoTemplate = computed(
    () => this.ruleReassigning()?.triggerMode !== 'schedule',
  );

  protected readonly reassignSelectOptions = computed<SelectOption[]>(() => {
    const items = this.reassignOptions().map((t) => ({
      value: t.id,
      label: `#${t.code} · ${t.supplierName} · ${t.itemsCount} prod · $${t.total.toLocaleString()}`,
    }));
    if (this.reassignAllowsNoTemplate()) {
      return [{ value: this.NO_TEMPLATE_VALUE, label: 'Sin plantilla (usar stock bajo)' }, ...items];
    }
    return items;
  });

  protected readonly reassignSelectValue = computed<string | number | null>(
    () => this.reassignTemplateId() ?? (this.reassignAllowsNoTemplate() ? this.NO_TEMPLATE_VALUE : null),
  );

  protected readonly frequencyLabel = computed(() => {
    const labels: Record<RecurrenceFrequency, string> = {
      once: 'una única vez',
      daily: 'todos los días',
      weekly: `semanalmente (${this.weekDays().join(', ')})`,
      biweekly: 'cada 15 días',
      monthly: 'mensualmente',
    };
    return labels[this.frequency()];
  });

  private lastCtxId = '';

  protected readonly isOpen = computed(() => this.store.isScheduleDrawerOpen());

  private todayLocal(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  protected syncFromContext(): void {
    const c = this.ctx();
    if (!c) return;
    const ctxId = `${c.supplier}-${c.orderNumber}-${c.estimatedTotal}`;
    if (ctxId !== this.lastCtxId) {
      this.lastCtxId = ctxId;
      this.ruleName.set(`Auto-Reposición ${c.orderNumber}`);
      this.maxBudget.set(Math.max(0, this.availableCapital()));
      this.templateOrderId.set(c.templateOrderId ?? null);
    }
    if (c.supplierId != null) {
      this.selectedSupplierId.set(c.supplierId);
    } else {
      const match = this.supplierOptions().find((o) => o.name === c.supplier);
      this.selectedSupplierId.set(match?.id ?? 0);
    }
  }

  private loadRules(): void {
    this.errorMessage.set('');
    this.isLoadingRules.set(true);
    this.rulesApi.list({ size: 100 }).subscribe({
      next: (page) => {
        this.rules.set(page.content.map((r) => this.mapRule(r)));
        this.isLoadingRules.set(false);
      },
      error: (err) => {
        this.isLoadingRules.set(false);
        this.errorMessage.set(err?.error?.detail ?? 'No se pudieron cargar las programaciones');
      },
    });
  }

  private loadSuppliers(): void {
    this.suppliersApi.list({ size: 500 }).subscribe({
      next: (page) => {
        const options = page.content.map((s) => ({ id: s.id, name: s.name }));
        this.supplierOptions.set(options);
        const currentId = this.selectedSupplierId();
        if (!options.some((o) => o.id === currentId)) {
          const ctxSupplier = this.ctx()?.supplier ?? '';
          const match = options.find((o) => o.name === ctxSupplier);
          this.selectedSupplierId.set(match?.id ?? options[0]?.id ?? 0);
        }
      },
      error: () => this.supplierOptions.set([]),
    });
  }

  private loadTemplates(): void {
    this.ordersApi.list({ size: 200 }).subscribe({
      next: (page) => {
        const options: TemplateOption[] = page.content.map((po) => ({
          id: po.id,
          code: po.code,
          supplierId: po.supplierId ?? null,
          supplierName: po.supplierName ?? 'Sin proveedor',
          itemsCount: po.items.length,
          total: Number(po.total),
          paymentMethod: po.paymentMethod ?? 'Transferencia',
        }));
        this.templateOptions.set(options);
        const preferred = this.templateOrderId() ?? this.ctx()?.templateOrderId ?? null;
        const match = options.find((t) => t.id === preferred);
        this.templateOrderId.set(match?.id ?? options[0]?.id ?? null);
      },
      error: () => this.templateOptions.set([]),
    });
  }

  protected onTemplateChange(id: number | null): void {
    this.templateOrderId.set(id ?? null);
  }

  protected onTemplateSelectChange(val: string | number | null): void {
    this.onTemplateChange(val === this.NO_TEMPLATE_VALUE || val == null ? null : Number(val));
  }

  protected onReassignSelectChange(val: string | number | null): void {
    this.reassignTemplateId.set(val === this.NO_TEMPLATE_VALUE || val == null ? null : Number(val));
  }

  protected exceedsBudget(rule: ScheduledOrderRule): boolean {
    return rule.maxBudget > 0 && rule.estimatedTotal > rule.maxBudget;
  }

  protected toggleExpand(rule: ScheduledOrderRule): void {
    this.expandedRuleId.update((id) => (id === rule.id ? null : rule.id));
  }

  protected triggerLabel(mode: TriggerMode): string {
    switch (mode) {
      case 'schedule': return 'Calendario';
      case 'stock': return 'Stock mínimo';
      case 'hybrid': return 'Híbrido';
      default: return mode;
    }
  }

  protected frequencyLabelFor(freq: RecurrenceFrequency): string {
    switch (freq) {
      case 'once': return 'Una vez';
      case 'daily': return 'Diario';
      case 'weekly': return 'Semanal';
      case 'biweekly': return 'Quincenal';
      case 'monthly': return 'Mensual';
      default: return freq;
    }
  }

  protected weekDaysLabel(days: string[]): string {
    if (!days?.length) return '—';
    const labels: Record<string, string> = { L: 'Lun', M: 'Mar', X: 'Mié', J: 'Jue', V: 'Vie', S: 'Sáb', D: 'Dom' };
    return days.map((d) => labels[d] ?? d).join(', ');
  }

  private mapRule(r: ScheduledOrderRuleResponse): ScheduledOrderRule {
    return {
      id: String(r.id),
      backendId: r.id,
      name: r.name,
      supplier: r.supplierName ?? '',
      templateOrderId: r.templateOrderId ?? null,
      templateCode: r.templateCode ?? null,
      templateMissing: r.templateMissing ?? false,
      triggerMode: (r.triggerMode ?? 'SCHEDULE').toLowerCase() as TriggerMode,
      frequency: (r.frequency ?? 'WEEKLY').toLowerCase() as RecurrenceFrequency,
      startDate: r.startDate,
      executionTime: r.executionTime?.slice(0, 5) ?? '08:00',
      weekDays: r.weekDays ?? [],
      autoApprove: r.autoApprove,
      maxBudget: Number(r.maxBudget),
      notifyEmail: r.notifyEmail,
      estimatedTotal: Number(r.estimatedTotal),
      itemsCount: r.itemsCount,
      active: r.active,
      createdAt: r.createdAt,
    };
  }

  protected toggleWeekDay(dayId: string): void {
    this.weekDays.update((prev) =>
      prev.includes(dayId)
        ? prev.length > 1 ? prev.filter((d) => d !== dayId) : prev
        : [...prev, dayId],
    );
  }

  protected handleSave(): void {
    if (this.isSaving()) return;
    const c = this.ctx();
    if (!c) return;

    this.errorMessage.set('');
    this.justSaved.set(false);

    const name = this.ruleName().trim();
    if (!name) {
      this.errorMessage.set('El nombre de la automatización es obligatorio');
      return;
    }

    const supplierId = this.selectedSupplierId();
    if (!supplierId) {
      this.errorMessage.set('Selecciona un proveedor para la programación');
      return;
    }

    const supplierName = this.selectedSupplierName();
    const template = this.selectedTemplate();
    if (!template && this.triggerMode() === 'schedule') {
      this.errorMessage.set('Selecciona una orden plantilla para el modo Calendario');
      return;
    }

    this.isSaving.set(true);
    this.rulesApi.create({
      name,
      supplierId,
      supplierName,
      templateOrderId: template?.id ?? null,
      triggerMode: this.triggerMode(),
      frequency: this.frequency(),
      startDate: this.startDate(),
      executionTime: this.executionTime().slice(0, 5),
      weekDays: [...this.weekDays()],
      autoApprove: this.autoApprove(),
      notifyEmail: this.notifyEmail(),
      maxBudget: this.maxBudget(),
      estimatedTotal: template?.total ?? 0,
      itemsCount: template?.itemsCount ?? 0,
      businessLineId: this.blService.activeBusinessLineId() ?? undefined,
    }).subscribe({
      next: (saved) => {
        this.isSaving.set(false);
        this.rules.update((list) => [this.mapRule(saved), ...list]);
        this.justSaved.set(true);
        setTimeout(() => this.justSaved.set(false), 3500);
      },
      error: (err) => {
        this.isSaving.set(false);
        this.errorMessage.set(err?.error?.detail ?? 'No se pudo guardar la programación');
      },
    });
  }

  protected toggleRule(rule: ScheduledOrderRule): void {
    if (rule.backendId == null) return;
    this.errorMessage.set('');
    this.rulesApi.toggle(rule.backendId).subscribe({
      next: (updated) => {
        this.rules.update((list) =>
          list.map((r) => (r.backendId === updated.id ? this.mapRule(updated) : r)),
        );
      },
      error: (err) =>
        this.errorMessage.set(err?.error?.detail ?? 'No se pudo actualizar la programación'),
    });
  }

  protected requestDeleteRule(rule: ScheduledOrderRule): void {
    if (rule.backendId == null) return;
    this.rulePendingDelete.set(rule);
    this.isDeletePopupAnimatingOut.set(false);
    this.isDeletePopupOpen.set(true);
  }

  protected closeDeletePopup(): void {
    this.isDeletePopupAnimatingOut.set(true);
    setTimeout(() => {
      this.isDeletePopupOpen.set(false);
      this.isDeletePopupAnimatingOut.set(false);
      this.rulePendingDelete.set(null);
    }, 220);
  }

  protected onDeleteBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeDeletePopup();
  }

  protected confirmDeleteRule(): void {
    const rule = this.rulePendingDelete();
    if (!rule || rule.backendId == null || this.isDeleting()) return;
    this.errorMessage.set('');
    this.isDeleting.set(true);
    this.rulesApi.delete(rule.backendId).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.rules.update((list) => list.filter((r) => r.backendId !== rule.backendId));
        if (this.expandedRuleId() === rule.id) this.expandedRuleId.set(null);
        this.closeDeletePopup();
      },
      error: (err) => {
        this.isDeleting.set(false);
        this.errorMessage.set(err?.error?.detail ?? 'No se pudo eliminar la programación');
        this.closeDeletePopup();
      },
    });
  }

  protected openReassignTemplate(rule: ScheduledOrderRule): void {
    this.reassignError.set('');
    this.reassignExtraOptions.set([]);
    this.reassignTemplateId.set(rule.templateOrderId ?? null);
    this.isReassignAnimatingOut.set(false);
    this.ruleReassigning.set(rule);

    const currentId = rule.templateOrderId ?? null;
    if (currentId != null && !this.templateOptions().some((t) => t.id === currentId)) {
      this.ordersApi.getById(currentId).subscribe({
        next: (po) => {
          const option: TemplateOption = {
            id: po.id,
            code: po.code,
            supplierId: po.supplierId ?? null,
            supplierName: po.supplierName ?? 'Sin proveedor',
            itemsCount: po.items.length,
            total: Number(po.total),
            paymentMethod: po.paymentMethod ?? 'Transferencia',
          };
          this.reassignExtraOptions.set([option]);
        },
        // Si la orden ya no existe seguimos mostrando el resto de opciones.
        error: () => this.reassignExtraOptions.set([]),
      });
    }
  }

  protected closeReassignTemplate(): void {
    if (!this.ruleReassigning() || this.isReassignAnimatingOut()) return;
    this.isReassignAnimatingOut.set(true);
    setTimeout(() => {
      this.ruleReassigning.set(null);
      this.isReassignAnimatingOut.set(false);
    }, 220);
  }

  protected onReassignBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeReassignTemplate();
  }

  protected confirmReassignTemplate(): void {
    const rule = this.ruleReassigning();
    const templateId = this.reassignTemplateId();
    if (!rule || rule.backendId == null || this.isReassigning()) return;
    if (rule.triggerMode === 'schedule' && templateId == null) return;

    this.isReassigning.set(true);
    this.reassignError.set('');
    this.rulesApi.updateTemplate(rule.backendId, templateId).subscribe({
      next: (updated) => {
        this.isReassigning.set(false);
        this.rules.update((list) =>
          list.map((r) => (r.backendId === updated.id ? this.mapRule(updated) : r)),
        );
        this.closeReassignTemplate();
      },
      error: (err) => {
        this.isReassigning.set(false);
        this.reassignError.set(err?.error?.detail ?? 'No se pudo reasignar la plantilla');
      },
    });
  }

  protected close(): void {
    this.store.closeScheduleDrawer();
  }
}
