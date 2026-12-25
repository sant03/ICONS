import { afterNextRender, Component, DestroyRef, ElementRef, inject, viewChild } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppStore } from '../../core/state/app-store';
import { MobileRailService } from '../../core/services/mobile-rail.service';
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
  private readonly mobileRail = inject(MobileRailService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mainScrollHost = viewChild<ElementRef<HTMLElement>>('mainScrollHost');

  constructor() {
    // Refresca el badge/lista para que las notificaciones generadas por el
    // job automático aparezcan sin tener que reabrir la campana.
    const timer = setInterval(() => this.store.loadNotifications(), 30_000);
    this.destroyRef.onDestroy(() => clearInterval(timer));

    afterNextRender(() => {
      const host = this.mainScrollHost()?.nativeElement;
      if (!host) return;

      const onCaptureScroll = (event: Event) => {
        if (event.target instanceof HTMLElement) {
          this.mobileRail.handleScroll(event.target);
        }
      };

      const onResize = () => {
        if (window.innerWidth >= 1024) {
          this.mobileRail.resetScrollVisibility();
        }
      };

      host.addEventListener('scroll', onCaptureScroll, { capture: true, passive: true });
      window.addEventListener('resize', onResize, { passive: true });

      this.destroyRef.onDestroy(() => {
        host.removeEventListener('scroll', onCaptureScroll, { capture: true });
        window.removeEventListener('resize', onResize);
        this.mobileRail.resetScrollVisibility();
      });
    });
  }
}
