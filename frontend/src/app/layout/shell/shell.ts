import { Component, DestroyRef, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppStore } from '../../core/state/app-store';
import { BusinessLineService } from '../../core/services/business-line.service';
import { Header } from '../header/header';
import { Sidebar } from '../sidebar/sidebar';
import { NewSaleModal } from '../../features/sales/new-sale-modal';
import { NotificationsSidebar } from '../notifications-sidebar/notifications-sidebar';
import { ToastNotifications } from '../../shared/ui/toast-notifications/toast-notifications';
import { MobileRail } from '../mobile-rail/mobile-rail';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, Header, Sidebar, NewSaleModal, NotificationsSidebar, ToastNotifications, MobileRail],
  templateUrl: './shell.html',
})
export class Shell {
  protected readonly store = inject(AppStore);
  protected readonly blService = inject(BusinessLineService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // Refresca el badge/lista para que las notificaciones generadas por el
    // job automático aparezcan sin tener que reabrir la campana.
    const timer = setInterval(() => this.store.loadNotifications(), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }
}
