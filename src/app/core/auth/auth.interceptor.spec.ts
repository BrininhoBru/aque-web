import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let authService: AuthService;

  beforeEach(() => {
    localStorage.clear();

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('deve injetar Bearer token quando autenticado', () => {
    localStorage.setItem('aque_token', 'meu-jwt');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);

    http.get('/api/categories').subscribe();

    const req = httpMock.expectOne('/api/categories');
    expect(req.request.headers.get('Authorization')).toBe('Bearer meu-jwt');
    req.flush([]);
  });

  it('não deve injetar Authorization quando não autenticado', () => {
    http.get('/api/categories').subscribe();

    const req = httpMock.expectOne('/api/categories');
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush([]);
  });

  it('deve chamar logout e redirecionar ao receber 401', () => {
    localStorage.setItem('aque_token', 'token-expirado');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideRouter([{ path: 'login', component: class {} as any }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);

    spyOn(authService, 'logout');
    http.get('/api/transactions').subscribe({ error: () => {} });

    httpMock
      .expectOne('/api/transactions')
      .flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(authService.logout).toHaveBeenCalled();
  });

  it('deve chamar logout e redirecionar ao receber 403 (é o que o backend realmente retorna pra token inválido/expirado)', () => {
    localStorage.setItem('aque_token', 'token-invalido');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideRouter([{ path: 'login', component: class {} as any }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);

    spyOn(authService, 'logout');
    http.get('/api/transactions').subscribe({ error: () => {} });

    httpMock
      .expectOne('/api/transactions')
      .flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });

    expect(authService.logout).toHaveBeenCalled();
  });

  it('deve marcar a sessão como vencida mesmo quando vários pedidos falham juntos', () => {
    authService['_token'].set('token-invalido');
    http.get('/api/transactions').subscribe({ error: () => {} });
    http.get('/api/categories').subscribe({ error: () => {} });
    for (const url of ['/api/transactions', '/api/categories']) {
      httpMock.expectOne(url).flush({}, { status: 403, statusText: 'Forbidden' });
    }
    expect(authService.sessionEnded()).toBeTrue();
  });

  it('não deve chamar logout quando /auth/login retorna 401 (credencial errada, não sessão expirada)', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideRouter([{ path: 'login', component: class {} as any }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);

    spyOn(authService, 'logout');
    let capturedError: unknown;
    http.post('/api/auth/login', { username: 'admin', password: 'errada' }).subscribe({
      error: (err) => (capturedError = err),
    });

    httpMock
      .expectOne('/api/auth/login')
      .flush({ message: 'Credenciais inválidas' }, { status: 401, statusText: 'Unauthorized' });

    expect(authService.logout).not.toHaveBeenCalled();
    expect(capturedError).toBeTruthy();
  });

  it('não deve chamar logout quando /auth/login retorna 403 (ex.: rejeição de CORS, não sessão expirada)', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideRouter([{ path: 'login', component: class {} as any }]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
    authService = TestBed.inject(AuthService);

    spyOn(authService, 'logout');
    let capturedError: unknown;
    http.post('/api/auth/login', { username: 'admin', password: '123456' }).subscribe({
      error: (err) => (capturedError = err),
    });

    httpMock
      .expectOne('/api/auth/login')
      .flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });

    expect(authService.logout).not.toHaveBeenCalled();
    expect(capturedError).toBeTruthy();
  });
});
