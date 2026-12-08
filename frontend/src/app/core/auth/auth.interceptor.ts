import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { TokenService } from './token.service';
import { AuthApi } from '../api/auth.api';
import { BusinessLineService } from '../services/business-line.service';

const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/refresh', '/auth/register', '/auth/roles', '/auth/password-reset/', '/auth/tenants'];

let isRefreshing = false;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const tokens = inject(TokenService);
  const authApi = inject(AuthApi);
  const router = inject(Router);
  const blService = inject(BusinessLineService);

  const token = tokens.getAccessToken();
  const isPublic = PUBLIC_AUTH_PATHS.some((p) => req.url.includes(p));

  if (token && !isPublic) {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    const blId = blService.activeBusinessLineId();
    if (blId != null) {
      headers['X-Business-Line-Id'] = String(blId);
    }
    req = req.clone({ setHeaders: headers });
  }

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && !isPublic && !req.url.includes('/auth/refresh')) {
        const refreshToken = tokens.getRefreshToken();
        if (refreshToken && !isRefreshing) {
          isRefreshing = true;
          return authApi.refresh(refreshToken).pipe(
            switchMap((res) => {
              isRefreshing = false;
              tokens.setTokens(res.accessToken, res.refreshToken);
              const retryReq = req.clone({
                setHeaders: { Authorization: `Bearer ${res.accessToken}` },
              });
              return next(retryReq);
            }),
            catchError((refreshError) => {
              isRefreshing = false;
              tokens.clear();
              router.navigate(['/login']);
              return throwError(() => refreshError);
            }),
          );
        }

        tokens.clear();
        router.navigate(['/login']);
      }

      return throwError(() => error);
    }),
  );
};
