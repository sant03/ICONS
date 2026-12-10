import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CustomSelectComponent } from '../../shared/ui/custom-select/custom-select';
import { CustomDatePickerComponent } from '../../shared/ui/custom-datepicker/custom-datepicker';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, forkJoin, timer } from 'rxjs';
import {
  LucideArrowLeft,
  LucideArrowRight,
  LucideBuilding,
  LucideCalendar,
  LucideCheckCircle2,
  LucideCreditCard,
  LucideEye,
  LucideEyeOff,
  LucideKey,
  LucideLayoutGrid,
  LucideLock,
  LucideLogIn,
  LucideMail,
  LucideMoon,
  LucidePhone,
  LucideShieldCheck,
  LucideSun,
  LucideUser,
  LucideUserPlus,
  LucideBuilding2,
  LucideRefreshCw,
  LucideWifiOff,
} from '@lucide/angular';
import { AppStore } from '../../core/state/app-store';
import { AuthService } from '../../core/auth/auth.service';
import { AuthApi, PublicRoleResponse, PublicTenantResponse } from '../../core/api/auth.api';

type AuthMode = 'welcome' | 'login' | 'register' | 'forgot';

@Component({
  selector: 'app-welcome-auth',
  imports: [
    FormsModule,
    CustomSelectComponent,
    CustomDatePickerComponent,
    LucideLayoutGrid,
    LucideMoon,
    LucideSun,
    LucideLogIn,
    LucideUserPlus,
    LucideArrowRight,
    LucideArrowLeft,
    LucideUser,
    LucideLock,
    LucideEye,
    LucideEyeOff,
    LucideKey,
    LucideShieldCheck,
    LucideCalendar,
    LucidePhone,
    LucideMail,
    LucideBuilding,
    LucideCreditCard,
    LucideCheckCircle2,
    LucideBuilding2,
    LucideRefreshCw,
    LucideWifiOff,
  ],
  templateUrl: './welcome-auth.html',
})
export class WelcomeAuth implements OnInit {
  protected readonly store = inject(AppStore);
  protected readonly auth = inject(AuthService);
  private readonly authApi = inject(AuthApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly mode = signal<AuthMode>(this.route.snapshot.data['mode'] ?? 'welcome');

  ngOnInit(): void {
    this.loadTenants();
    if (this.mode() === 'register') {
      this.loadPublicRoles();
    }
  }

  // Login fields
  protected readonly showPassword = signal(false);
  protected readonly tenant = signal('');
  protected readonly tenantOptions = signal<{ value: string; label: string }[]>([]);
  protected readonly tenantsLoading = signal(false);
  protected readonly tenantsState = signal<'loading' | 'loaded' | 'fade-out' | 'error'>('loading');
  protected readonly selectedTenantName = computed(() => {
    const slug = this.tenant();
    const match = this.tenantOptions().find((o) => o.value === slug);
    if (match) return match.label.replace(/\s*\([^)]*\)\s*$/, '');
    return 'ICONS';
  });
  protected readonly username = signal('');
  protected readonly password = signal('');

  // Register fields
  protected readonly regUsername = signal('');
  protected readonly regPassword = signal('');
  protected readonly regFirstName = signal('');
  protected readonly regLastName = signal('');
  protected readonly regEmail = signal('');
  protected readonly regPhone = signal('');
  protected readonly regDocId = signal('');
  protected readonly regDateOfBirth = signal('');
  protected readonly regPositionName = signal('');
  protected readonly regRoleId = signal('');
  protected readonly regShowPassword = signal(false);
  protected readonly agreeTerms = signal(false);

  // Forgot password fields
  // Forgot password fields
  protected readonly forgotStep = signal<'email' | 'verify' | 'reset' | 'success'>('email');
  protected readonly recoveryEmail = signal('');
  protected readonly verificationCode = signal('');
  protected readonly newPassword = signal('');
  protected readonly confirmNewPassword = signal('');
  protected readonly showNewPassword = signal(false);
  protected readonly forgotError = signal('');
  protected readonly forgotLoading = signal(false);

  // Available roles from backend
  protected readonly availableRoles = signal<PublicRoleResponse[]>([]);
  protected readonly roleOptions = signal<{ value: string; label: string }[]>([]);

  protected openForgotPassword(): void {
    this.forgotStep.set('email');
    this.verificationCode.set('');
    this.newPassword.set('');
    this.confirmNewPassword.set('');
    this.forgotError.set('');
    this.setMode('forgot');
  }

  protected async handleSendRecoveryCode(): Promise<void> {
    const email = this.recoveryEmail().trim();
    const tenant = this.tenant().trim();
    if (!email || !tenant) {
      this.forgotError.set('Ingresa el correo y el código de empresa.');
      return;
    }
    this.forgotError.set('');
    this.forgotLoading.set(true);
    try {
      await firstValueFrom(this.authApi.requestPasswordReset(tenant, email));
      this.forgotStep.set('verify');
    } catch (err: any) {
      this.forgotError.set(err?.error?.detail ?? 'No se pudo enviar el código de recuperación.');
    } finally {
      this.forgotLoading.set(false);
    }
  }

  protected async handleVerifyCode(): Promise<void> {
    const code = this.verificationCode().trim();
    const tenant = this.tenant().trim();
    const email = this.recoveryEmail().trim();
    if (code.length < 4) {
      this.forgotError.set('Ingresa un código de verificación válido.');
      return;
    }
    this.forgotError.set('');
    this.forgotLoading.set(true);
    try {
      await firstValueFrom(this.authApi.verifyPasswordReset(tenant, email, code));
      this.forgotStep.set('reset');
    } catch (err: any) {
      this.forgotError.set(err?.error?.detail ?? 'El código de verificación no es válido.');
    } finally {
      this.forgotLoading.set(false);
    }
  }

  protected async handleResetPassword(): Promise<void> {
    const code = this.verificationCode().trim();
    const tenant = this.tenant().trim();
    const email = this.recoveryEmail().trim();
    if (this.newPassword().length < 8) {
      this.forgotError.set('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (this.newPassword() !== this.confirmNewPassword()) {
      this.forgotError.set('Las contraseñas no coinciden.');
      return;
    }
    this.forgotError.set('');
    this.forgotLoading.set(true);
    try {
      await firstValueFrom(this.authApi.confirmPasswordReset(tenant, email, code, this.newPassword()));
      this.forgotStep.set('success');
    } catch (err: any) {
      const fieldErrors = err?.error?.errors;
      if (fieldErrors && typeof fieldErrors === 'object') {
        this.forgotError.set(Object.values(fieldErrors).join('. '));
      } else {
        this.forgotError.set(err?.error?.detail ?? 'No se pudo restablecer la contraseña.');
      }
    } finally {
      this.forgotLoading.set(false);
    }
  }

  protected setMode(mode: AuthMode): void {
    this.mode.set(mode);
    this.auth.loginError.set(null);
    void this.router.navigate([`/${mode}`], { replaceUrl: true });

    if (mode === 'register' && this.availableRoles().length === 0) {
      this.loadPublicRoles();
    }
  }

  protected loadTenants(): void {
    this.tenantsLoading.set(true);
    this.tenantsState.set('loading');
    forkJoin([this.authApi.publicTenants(), timer(4000)]).subscribe({
      next: ([tenants]) => {
        const options = tenants.map((t) => ({ value: t.slug, label: `${t.name} (${t.slug})` }));
        this.tenantOptions.set(options);
        if (this.tenant() && !options.some((o) => o.value === this.tenant())) {
          this.tenant.set('');
        }
        if (this.mode() === 'register' && this.tenant()) {
          this.loadPublicRoles();
        }
        this.tenantsState.set('fade-out');
        setTimeout(() => this.tenantsState.set('loaded'), 600);
      },
      error: () => {
        this.tenantOptions.set([]);
        this.tenantsState.set('error');
      },
      complete: () => this.tenantsLoading.set(false),
    });
  }

  protected onTenantChange(slug: string): void {
    this.tenant.set(slug);
    if (this.mode() === 'register') {
      this.regRoleId.set('');
      this.loadPublicRoles();
    }
  }

  private loadPublicRoles(): void {
    const tenantCode = this.tenant().trim();
    if (!tenantCode) return;
    this.authApi.publicRoles(tenantCode).subscribe({
      next: (roles) => {
        this.availableRoles.set(roles);
        this.roleOptions.set(
          roles.map((r) => ({ value: String(r.id), label: r.name })),
        );
        if (roles.length > 0 && !this.regRoleId()) {
          this.regRoleId.set(String(roles[0].id));
        }
      },
    });
  }

  protected async onAuthenticate(): Promise<void> {
    const ok = await this.auth.login(
      this.tenant().trim(),
      this.username().trim(),
      this.password(),
    );
    if (ok) {
      void this.router.navigate(['/dashboard']);
    }
  }

  protected async onRegister(): Promise<void> {
    if (!this.agreeTerms()) return;

    const fullName = `${this.regFirstName().trim()} ${this.regLastName().trim()}`.trim();
    const ok = await this.auth.register({
      tenant: this.tenant().trim(),
      username: this.regUsername().trim(),
      email: this.regEmail().trim(),
      password: this.regPassword(),
      fullName,
      docId: this.regDocId().trim() || undefined,
      dateOfBirth: this.regDateOfBirth() || undefined,
      phone: this.regPhone().trim() || undefined,
      positionName: this.regPositionName().trim() || undefined,
      roleId: Number(this.regRoleId()),
    });
    if (ok) {
      void this.router.navigate(['/dashboard']);
    }
  }
}
