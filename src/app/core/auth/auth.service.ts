import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs/operators';
import { Observable } from 'rxjs';
import { EXPECTED_STATUS } from '../http/error.interceptor';
import { environment } from '../../../environments/environment';

export interface LoginResponse {
  token: string;
  expiresIn: number;
}

const TOKEN_KEY = 'aque_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly _token = signal<string | null>(localStorage.getItem(TOKEN_KEY));

  readonly isAuthenticated = computed(() => {
    const token = this._token();
    if (!token) return false;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now();
    } catch {
      return false;
    }
  });
  readonly token = this._token.asReadonly();

  /** A volta ao login foi por sessão vencida, e não por "Sair". */
  readonly sessionEnded = signal(false);

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(
        `${environment.apiBaseUrl}/api/auth/login`,
        { username, password },
        // a tela de login explica qualquer falha no próprio formulário
        { context: new HttpContext().set(EXPECTED_STATUS, 'any') },
      )
      .pipe(
        tap((res) => {
          localStorage.setItem(TOKEN_KEY, res.token);
          this._token.set(res.token);
          this.sessionEnded.set(false);
        }),
      );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    this._token.set(null);
    this.sessionEnded.set(false);
    this.router.navigate(['/login']);
  }

  expireSession(): void {
    this.logout();
    this.sessionEnded.set(true);
  }

  getToken(): string | null {
    return this._token();
  }
}
