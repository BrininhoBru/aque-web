import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { errorInterceptor } from '../../core/http/error.interceptor';
import { ToastService } from '../../shared/services/toast.service';
import { AuthService } from '../../core/auth/auth.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'dashboard', component: class {} as any }]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate');
  });

  afterEach(() => http.verify());

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  // gap encontrado pelo /spec-verify (spec #38): a paleta de comando só é montada
  // dentro do AppShellComponent (rotas autenticadas) — LoginComponent nunca a
  // referencia, então ela nunca existe no DOM da tela de login. Era uma afirmação
  // arquitetural sem teste; isso é unitariamente testável, não exige browser.
  it('não monta a paleta de comando (Cmd/Ctrl+K) na tela de login', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-command-palette')).toBeNull();
  });

  it('deve navegar pro dashboard após login bem-sucedido', () => {
    component.loginForm.username().value.set('admin');
    component.loginForm.password().value.set('123456');

    component.onSubmit();

    const req = http.expectOne('/api/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ username: 'admin', password: '123456' });
    req.flush({ token: 'header.eyJleHAiOjk5OTk5OTk5OTl9.sig', expiresIn: 3600 });

    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
    expect(component.loading()).toBeFalse();
  });

  function query<T extends HTMLElement>(selector: string): T {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(selector) as T;
  }

  function fill(username: string, password: string): void {
    for (const [selector, value] of [
      ['#login-username', username],
      ['#login-password', password],
    ]) {
      const input = query<HTMLInputElement>(selector);
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
  }

  function submit(): void {
    query<HTMLButtonElement>('button[type="submit"]').click();
    fixture.detectChanges();
  }

  it('deve começar com o cursor em Usuário e ligar cada rótulo ao seu campo', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    const username = query<HTMLInputElement>('#login-username');
    expect(document.activeElement).toBe(username);
    expect(username.labels![0].textContent!.trim()).toBe('Usuário');
    expect(query<HTMLInputElement>('#login-password').labels![0].textContent!.trim()).toBe('Senha');
  });

  it('deve apontar o que falta e levar o foco ao primeiro, sem enviar', async () => {
    fill('   ', '');
    submit();
    await fixture.whenStable();
    expect(
      [...fixture.nativeElement.querySelectorAll('.ledger-error')].map((e) => e.textContent.trim()),
    ).toEqual(['Usuário obrigatório', 'Senha obrigatória']);
    expect(document.activeElement).toBe(query('#login-username'));
    http.expectNone('/api/auth/login');
  });

  it('deve mostrar e esconder a senha sem enviar nem apagar o digitado', () => {
    fill('admin', 'senha-ficticia');
    const password = () => query<HTMLInputElement>('#login-password');
    const eye = () => query<HTMLButtonElement>('[data-toggle-password]');
    expect(password().type).toBe('password');
    expect(eye().getAttribute('aria-label')).toBe('Mostrar senha');

    eye().click();
    expect(password().type).toBe('text');
    expect(password().value).toBe('senha-ficticia');
    expect(eye().getAttribute('aria-label')).toBe('Ocultar senha');

    eye().click();
    expect(password().type).toBe('password');
    http.expectNone('/api/auth/login');
  });

  it('deve esconder a senha de novo ao enviar', () => {
    fill('admin', 'senha-ficticia');
    query('[data-toggle-password]').click();
    submit();
    expect(query<HTMLInputElement>('#login-password').type).toBe('password');
    http.expectOne('/api/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });
  });

  it('deve explicar que a sessão terminou, até haver outro aviso', () => {
    expect(query('[data-session-ended]')).toBeNull();
    TestBed.inject(AuthService).sessionEnded.set(true);
    expect(query('[data-session-ended]').textContent!.trim()).toBe(
      'Sua sessão terminou. Entre de novo.',
    );
    expect(query('#login-username').getAttribute('aria-describedby')).toBe('login-session-ended');

    fill('admin', 'senha-ficticia');
    submit();
    http.expectOne('/api/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(query('[data-session-ended]')).toBeNull();
  });

  it('deve tirar o aviso anterior quando falta preencher um campo', () => {
    fill('admin', 'senha-ficticia');
    submit();
    http.expectOne('/api/auth/login').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(query('[role="alert"]')).not.toBeNull();
    fill('admin', '');
    submit();
    expect(query('[role="alert"]')).toBeNull();
  });

  it('deve culpar a senha só quando as credenciais são recusadas', () => {
    spyOn(console, 'error');
    const alert = () => query('[role="alert"]')?.textContent!.trim();
    for (const [status, expected] of [
      [401, 'Usuário ou senha incorretos.'],
      [500, 'Não foi possível entrar agora. Confira a conexão e tente de novo.'],
      [0, 'Não foi possível entrar agora. Confira a conexão e tente de novo.'],
    ] as const) {
      fill('admin', 'senha-ficticia');
      submit();
      expect(alert()).toBeUndefined();
      const req = http.expectOne('/api/auth/login');
      if (status === 0) req.error(new ProgressEvent('error'));
      else req.flush({}, { status, statusText: 'Erro' });
      expect(alert()).toBe(expected);
    }
    // a tela já explica a falha: o aviso comum repetiria
    expect(TestBed.inject(ToastService).toasts()).toEqual([]);
    expect(router.navigate).not.toHaveBeenCalled();
    expect(component.loading()).toBeFalse();
  });
});
