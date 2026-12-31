import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withNavigationErrorHandler } from '@angular/router';
import { ToastService } from '../shared/services/toast.service';
import { OPEN_FROM_SERVER, explainNavigationError } from './navigation-error';

describe('explainNavigationError', () => {
  let openFromServer: jasmine.Spy;
  let router: Router;
  const messages = () =>
    TestBed.inject(ToastService)
      .toasts()
      .map((toast) => toast.message);

  async function open(url: string): Promise<void> {
    await router.navigateByUrl(url).catch(() => {});
    // a consulta ao servidor não segura a navegação
    await new Promise((resolve) => setTimeout(resolve));
  }

  beforeEach(() => {
    spyOn(console, 'error');
    openFromServer = jasmine.createSpy('openFromServer');
    TestBed.configureTestingModule({
      providers: [
        { provide: OPEN_FROM_SERVER, useValue: openFromServer },
        provideRouter(
          [
            { path: 'dashboard', children: [] },
            { path: 'goals', loadComponent: () => Promise.reject(new Error('sem rede')) },
          ],
          withNavigationErrorHandler(explainNavigationError),
        ),
      ],
    });
    router = TestBed.inject(Router);
  });

  it('deve avisar quando a tela não abre e o servidor não responde', async () => {
    spyOn(window, 'fetch').and.rejectWith(new TypeError('Failed to fetch'));
    await open('/dashboard');
    await open('/goals');
    expect(messages()).toEqual([
      'Não foi possível abrir a tela. Confira a conexão e tente de novo.',
    ]);
    expect(openFromServer).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  // o navegador guarda a falha do arquivo: só recarregando a página ele tenta de novo
  it('deve recarregar na tela pedida quando o servidor responde', async () => {
    spyOn(window, 'fetch').and.resolveTo(new Response());
    await open('/dashboard');
    await open('/goals');
    expect(openFromServer).toHaveBeenCalledOnceWith('/goals');
    expect(messages()).toEqual([]);
  });

  it('não deve recarregar sem parar quando a primeira tela é que falha', async () => {
    spyOn(window, 'fetch').and.resolveTo(new Response());
    await open('/goals');
    expect(openFromServer).not.toHaveBeenCalled();
    expect(messages().length).toBe(1);
  });
});
