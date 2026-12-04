import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  LucideAlertCircle,
  LucideArrowLeft,
  LucideCheck,
  LucideCheckCircle,
  LucideCreditCard,
  LucideDownload,
  LucideEdit,
  LucideMail,
  LucideMapPin,
  LucidePackage,
  LucidePackageCheck,
  LucidePhone,
  LucideShare2,
  LucideShieldCheck,
  LucideTrash2,
  LucideUser,
  LucideX,
} from '@lucide/angular';
import { PurchaseOrder } from '../../core/models/types';
import { AppStore } from '../../core/state/app-store';
import { AuthService } from '../../core/auth/auth.service';
import { PurchaseOrdersApi, PurchaseOrderResponse } from '../../core/api';

@Component({
  selector: 'app-purchase-order-detail-view',
  imports: [
    LucideAlertCircle,
    LucideArrowLeft,
    LucideCheck,
    LucideCheckCircle,
    LucideCreditCard,
    LucideDownload,
    LucideEdit,
    LucideMail,
    LucideMapPin,
    LucidePackage,
    LucidePackageCheck,
    LucidePhone,
    LucideShare2,
    LucideShieldCheck,
    LucideTrash2,
    LucideUser,
    LucideX,
  ],
  templateUrl: './purchase-order-detail-view.html',
})
export class PurchaseOrderDetailView implements OnInit {
  protected readonly store = inject(AppStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(PurchaseOrdersApi);

  protected readonly canEdit = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PURCHASE_ORDERS_EDIT') ?? false
  );
  protected readonly canDelete = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PURCHASE_ORDER_DELETE') ?? false
  );
  protected readonly canRestock = computed(() =>
    this.auth.currentUser()?.permissions?.includes('PURCHASE_ORDERS_RESTOCK') ?? false
  );

  private rawId = 0;

  protected readonly order = signal<PurchaseOrder | undefined>(undefined);
  protected readonly loading = signal(true);

  protected readonly confirmDelete = signal(false);
  protected readonly copied = signal(false);

  protected readonly toastOpen = signal(false);
  protected readonly toastMessage = signal('');
  protected readonly toastType = signal<'success' | 'error'>('success');
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    const idStr = this.route.snapshot.paramMap.get('id') ?? '';
    const id = parseInt(idStr, 10);
    if (!id || isNaN(id)) {
      this.loading.set(false);
      return;
    }
    this.rawId = id;
    this.api.getById(id).subscribe({
      next: (po) => {
        this.order.set(this.mapPO(po));
        this.loading.set(false);
      },
      error: (err) => {
        this.showToast(err?.error?.detail ?? 'Error al cargar la orden', 'error');
        this.loading.set(false);
      },
    });
  }

  private mapPO(po: PurchaseOrderResponse): PurchaseOrder {
    const statusMap: Record<string, PurchaseOrder['status']> = {
      DISPONIBLE: 'Disponible', USADA: 'Usada', PENDIENTE: 'Pendiente', CANCELADA: 'Cancelada',
    };
    return {
      id: po.code ?? `Orden ${String(po.id).padStart(3, '0')}`,
      orderNo: String(po.id).padStart(3, '0'),
      date: po.date,
      madeOn: po.madeOn,
      receptionDate: po.receptionDate ?? '',
      status: statusMap[po.status] ?? 'Pendiente',
      supplier: po.supplierName,
      supplierAddress: po.supplierAddress ?? undefined,
      supplierPhone: po.supplierPhone ?? undefined,
      supplierEmail: po.supplierEmail ?? undefined,
      madeBy: po.madeBy,
      user: po.userUsername,
      area: po.area ?? '',
      paymentMethod: po.paymentMethod ?? '',
      items: po.items.map((i) => ({
        productId: String(i.productId),
        product: i.productName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        total: i.total,
      })),
      total: po.total,
      totalProducts: po.totalProducts,
      approvedBy: po.approvedBy ?? undefined,
    };
  }

  protected backToList(): void {
    this.store.navigate('purchase-orders');
  }

  protected print(): void {
    const po = this.order();
    if (!po) return;

    const rows = po.items.map((i) => `
      <tr>
        <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-size:11px;color:#1f2937">${i.product}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-size:11px;text-align:center;color:#1f2937;font-weight:600">${i.quantity}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-size:11px;text-align:right;font-family:monospace;color:#374151">${this.formatMoney(i.unitPrice)}</td>
        <td style="padding:8px 10px;border-bottom:1px solid #e5e7eb;font-size:11px;text-align:right;font-family:monospace;font-weight:700;color:#059669">${this.formatMoney(i.total)}</td>
      </tr>
    `).join('');

    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Orden de Compra ${po.orderNo}</title>
<style>
  @page { size: letter; margin: 18mm 15mm; }
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color:#1f2937; background:#fff; padding:0; }
  .header { display:flex; justify-content:space-between; align-items:flex-start; padding-bottom:16px; border-bottom:2px solid #06b6d4; margin-bottom:20px; }
  .brand { font-size:22px; font-weight:800; letter-spacing:-0.5px; color:#06b6d4; }
  .brand small { display:block; font-size:10px; font-weight:500; color:#6b7280; letter-spacing:1px; text-transform:uppercase; margin-top:2px; }
  .doc-info { text-align:right; }
  .doc-info h1 { font-size:14px; font-weight:700; color:#111827; margin-bottom:2px; }
  .doc-info .order-num { font-size:24px; font-weight:800; color:#06b6d4; font-family:monospace; }
  .doc-info .date { font-size:10px; color:#6b7280; font-family:monospace; margin-top:4px; }
  .badge { display:inline-block; padding:3px 10px; border-radius:20px; font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; }
  .badge-disponible { background:#d1fae5; color:#059669; }
  .badge-pendiente { background:#fef3c7; color:#d97706; }
  .badge-cancelada { background:#fee2e2; color:#dc2626; }
  .badge-usada { background:#f3f4f6; color:#6b7280; }
  .section-title { font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:1.5px; color:#9ca3af; margin-bottom:8px; }
  .supplier-grid { display:grid; grid-template-columns:1fr 1fr; gap:6px 24px; font-size:11px; margin-bottom:20px; padding:12px; background:#f9fafb; border-radius:8px; border:1px solid #e5e7eb; }
  .supplier-grid .label { color:#6b7280; font-size:10px; }
  .supplier-grid .value { font-weight:600; color:#1f2937; }
  table { width:100%; border-collapse:collapse; margin-bottom:20px; }
  thead th { padding:8px 10px; font-size:9px; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:#9ca3af; border-bottom:2px solid #e5e7eb; text-align:left; }
  thead th.center { text-align:center; }
  thead th.right { text-align:right; }
  .total-row { display:flex; justify-content:flex-end; align-items:center; gap:16px; padding:14px 16px; background:#f0fdfa; border-radius:8px; border:1px solid #ccfbf1; }
  .total-label { font-size:11px; font-weight:600; color:#6b7280; }
  .total-value { font-size:22px; font-weight:800; font-family:monospace; color:#059669; }
  .total-units { font-size:10px; color:#06b6d4; font-weight:600; font-family:monospace; }
  .footer-info { display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px; margin-top:20px; padding-top:16px; border-top:1px solid #e5e7eb; }
  .footer-info .info-block { font-size:10px; }
  .footer-info .info-label { color:#9ca3af; font-weight:700; text-transform:uppercase; letter-spacing:1px; font-size:8px; margin-bottom:2px; }
  .footer-info .info-value { font-weight:600; color:#1f2937; }
  .footer-info .info-sub { font-size:9px; color:#6b7280; font-family:monospace; }
  .print-footer { margin-top:30px; text-align:center; font-size:9px; color:#9ca3af; border-top:1px dashed #d1d5db; padding-top:10px; }
</style>
</head><body>
  <div class="header">
    <div>
      <div class="brand">ICONS<small>Sistema de Gestión</small></div>
    </div>
    <div class="doc-info">
      <h1>Orden de Compra</h1>
      <div class="order-num">#${po.orderNo}</div>
      <span class="badge badge-${po.status.toLowerCase()}">${po.status}</span>
      <div class="date">Fecha: ${po.date}${po.receptionDate ? ' · Recepción: ' + po.receptionDate : ''}</div>
    </div>
  </div>

  <div class="section-title">Datos del Proveedor</div>
  <div class="supplier-grid">
    <div><span class="label">Nombre:</span> <span class="value">${po.supplier}</span></div>
    <div><span class="label">Teléfono:</span> <span class="value">${po.supplierPhone ?? '-'}</span></div>
    <div><span class="label">Dirección:</span> <span class="value">${po.supplierAddress ?? 'No disponible'}</span></div>
    <div><span class="label">Email:</span> <span class="value">${po.supplierEmail ?? '-'}</span></div>
  </div>

  <div class="section-title">Productos de la Orden (${po.items.length})</div>
  <table>
    <thead>
      <tr>
        <th>Producto</th>
        <th class="center">Cantidad</th>
        <th class="right">Precio Unidad</th>
        <th class="right">Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="total-row">
    <span class="total-units">${po.totalProducts} productos</span>
    <span class="total-label">Total Liquidado</span>
    <span class="total-value">${this.formatMoney(po.total)}</span>
  </div>

  <div class="footer-info">
    <div class="info-block">
      <div class="info-label">Elaborado por</div>
      <div class="info-value">${po.madeBy}</div>
      <div class="info-sub">@${po.user}</div>
    </div>
    <div class="info-block">
      <div class="info-label">Área / Método de Pago</div>
      <div class="info-value">${po.area}</div>
      <div class="info-sub">${po.paymentMethod}</div>
    </div>
    <div class="info-block">
      <div class="info-label">Aprobación</div>
      <div class="info-value">${po.approvedBy ?? 'Gerencia General'}</div>
      <div class="info-sub">Autorizado</div>
    </div>
  </div>

  <div class="print-footer">
    Documento generado por ICONS · ${new Date().toLocaleDateString('es-CO')} ${new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
  </div>
</body></html>`;

    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(html);
    win.document.close();
    win.addEventListener('afterprint', () => win.close());
    setTimeout(() => win.print(), 300);
  }

  protected async share(): Promise<void> {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {}
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2000);
  }

  protected requestDelete(): void {
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    if (!this.rawId) return;
    this.api.delete(this.rawId).subscribe({
      next: () => {
        this.showToast('Orden eliminada exitosamente', 'success');
        setTimeout(() => this.backToList(), 500);
      },
      error: (err) => {
        this.showToast(err?.error?.detail ?? 'Error al eliminar la orden', 'error');
        this.confirmDelete.set(false);
      },
    });
  }

  protected goToRestock(): void {
    if (!this.rawId) return;
    void this.router.navigate(['/purchase-order-restock', this.rawId]);
  }

  protected editOrder(): void {
    if (!this.rawId) return;
    void this.router.navigate(['/purchase-order', this.rawId]);
  }

  protected statusBadgeClass(status: PurchaseOrder['status']): string {
    const base =
      'px-3 py-1 text-[10px] font-mono font-extrabold uppercase rounded-full border ';
    switch (status) {
      case 'Disponible':
        return base + 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
      case 'Pendiente':
        return base + 'bg-amber-500/10 text-amber-500 border-amber-500/20';
      case 'Cancelada':
        return base + 'bg-rose-500/10 text-rose-500 border-rose-500/20';
      default:
        return base + 'bg-[var(--bg-tertiary)] text-[var(--text-muted)] border-[var(--border-color)]';
    }
  }

  protected formatMoney(value: number): string {
    return `$${value.toLocaleString('es-CO')}`;
  }

  protected showToast(message: string, type: 'success' | 'error'): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastMessage.set(message);
    this.toastType.set(type);
    this.toastOpen.set(true);
    this.toastTimer = setTimeout(() => this.toastOpen.set(false), 4000);
  }

  protected closeToast(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastOpen.set(false);
  }
}
