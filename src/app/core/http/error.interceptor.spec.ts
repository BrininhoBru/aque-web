import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EXPECTED_STATUS, errorInterceptor } from './error.interceptor';
import { ToastService } from '../../shared/services/toast.service';

describe('errorInterceptor com EXPECTED_STATUS', () => {
  function toastsAfter(status: number, expected: number | 'any' | null): number {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const context = new HttpContext().set(EXPECTED_STATUS, expected);
    let failed = false;
    TestBed.inject(HttpClient)
      .get('/x', { context })
      .subscribe({ error: () => (failed = true) });
    TestBed.inject(HttpTestingController)
      .expectOne('/x')
      .flush({ message: 'erro' }, { status, statusText: 'Erro' });

    expect(failed).withContext('o erro precisa continuar chegando a quem chamou').toBeTrue();
    return TestBed.inject(ToastService).toasts().length;
  }

  it('não avisa quando a tela já espera aquele status', () => {
    expect(toastsAfter(404, 404)).toBe(0);
  });

  it('avisa em qualquer outro erro, mesmo com um status esperado', () => {
    expect(toastsAfter(500, 404)).toBe(1);
  });

  it('não avisa em erro nenhum quando a tela explica todos', () => {
    expect(toastsAfter(500, 'any')).toBe(0);
  });

  it('avisa em 404 quando ninguém declarou que ele é esperado', () => {
    expect(toastsAfter(404, null)).toBe(1);
  });
});
