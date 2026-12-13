import { Component, DestroyRef, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppStore } from '../../core/state/app-store';
import { Header } from '../header/header';
import { Sidebar } from '../sidebar/sidebar';
import { NewSaleModal } from '../../features/sales/new-sale-modal';
import { NotificationsSidebar } from '../notifications-sidebar/notifications-sidebar';
import { ToastNotifications } from '../../shared/ui/toast-notifications/toast-notifications';
import { MobileRail } from '../mobile-rail/mobile-rail';
import { BusinessLineFlag } from '../business-line-flag/business-line-flag';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, Header, Sidebar, NewSaleModal, NotificationsSidebar, ToastNotifications, MobileRail, BusinessLineFlag],
  templateUrl: './shell.html',
})
export class Shell {
  protected readonly store = inject(AppStore);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // Refresca el badge/lista para que las notificaciones generadas por el
    // job automático aparezcan sin tener que reabrir la campana.
    const timer = setInterval(() => this.store.loadNotifications(), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }
}
