import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DashboardComponent } from './dashboard.component';
import { DashboardSummary } from '../../core/models';
import { ToastService } from '../../shared/services/toast.service';

function summary(overrides: Partial<DashboardSummary>): DashboardSummary {
  return {
    totalIncomeExpected: 100,
    totalIncomePaid: 100,
    totalExpenseExpected: 50,
    totalExpensePaid: 50,
    balanceExpected: 50,
    balancePaid: 50,
    totalIncomePending: 0,
    totalExpensePending: 0,
    totalOverdueAmount: 0,
    totalOverdueCount: 0,
    ...overrides,
  };
}

describe('DashboardComponent', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    // dispara a change detection pra rodar o effect() do construtor (que faz o load() inicial)
    fixture.detectChanges();
  });

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  describe('balanceExpectedPositive() / balancePaidPositive()', () => {
    it('é true quando ainda não carregou nada (default 0)', () => {
      expect(component.balanceExpectedPositive()).toBeTrue();
      expect(component.balancePaidPositive()).toBeTrue();
    });

    it('é true quando o saldo é positivo ou zero', () => {
      component.summary.set(summary({ balanceExpected: 50, balancePaid: 0 }));
      expect(component.balanceExpectedPositive()).toBeTrue();
      expect(component.balancePaidPositive()).toBeTrue();
    });

    it('é false quando o saldo é negativo', () => {
      component.summary.set(summary({ balanceExpected: -100, balancePaid: -50 }));
      expect(component.balanceExpectedPositive()).toBeFalse();
      expect(component.balancePaidPositive()).toBeFalse();
    });
  });

  describe('load() — mês sem regra de divisão configurada', () => {
    it('mantém summary/byCategory/evolution e marca splitError quando split retorna 404, sem duplicar nenhuma request', () => {
      const { month, year } = component.monthYear.selected();
      const base = '/api/dashboard';

      // forkJoin dos 4 endpoints, disparada pelo effect() do construtor — split falhando
      // (404) não pode mais derrubar o forkJoin inteiro nem disparar uma 2ª rodada
      httpMock.expectOne(`${base}/summary/${year}/${month}`).flush(summary({}));
      httpMock.expectOne(`${base}/by-category/${year}/${month}`).flush([]);
      httpMock.expectOne(`${base}/evolution/${year}`).flush([]);
      httpMock
        .expectOne(`${base}/split/${year}/${month}`)
        .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });

      expect(component.split()).toBeNull();
      expect(component.splitError()).toBeTrue();
      expect(component.summary()).not.toBeNull();
      expect(component.loading()).toBeFalse();
      httpMock.verify();
    });
  });

  // aque-web#35: o componente disparava um toast.error() próprio em cima do que o
  // errorInterceptor já mostra pra qualquer erro HTTP — usuário via 2 toasts por 1 erro só.
  describe('load() — falha no forkJoin', () => {
    it('não deve chamar toast.error localmente quando summary falha, e reseta loading (delegado ao errorInterceptor)', () => {
      const { month, year } = component.monthYear.selected();
      const base = '/api/dashboard';
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'error');

      httpMock.expectOne(`${base}/by-category/${year}/${month}`).flush([]);
      httpMock.expectOne(`${base}/evolution/${year}`).flush([]);
      httpMock
        .expectOne(`${base}/split/${year}/${month}`)
        .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
      httpMock
        .expectOne(`${base}/summary/${year}/${month}`)
        .flush('erro', { status: 500, statusText: 'Server Error' });

      expect(component.loading()).toBeFalse();
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  describe('load() — race condition entre trocas rápidas de mês', () => {
    it('mantém o resultado da carga mais recente, mesmo se a resposta antiga chegar depois', () => {
      const { month, year } = component.monthYear.selected();
      const base = '/api/dashboard';

      // 1ª rodada (carga inicial do effect do construtor)
      const req1 = httpMock.expectOne(`${base}/summary/${year}/${month}`);
      httpMock.expectOne(`${base}/by-category/${year}/${month}`).flush([]);
      httpMock.expectOne(`${base}/evolution/${year}`).flush([]);
      httpMock
        .expectOne(`${base}/split/${year}/${month}`)
        .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });

      // usuário navega rápido pro mês seguinte antes da 1ª rodada responder
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      component.load(nextYear, nextMonth);

      const req2 = httpMock.expectOne(`${base}/summary/${nextYear}/${nextMonth}`);
      httpMock.expectOne(`${base}/by-category/${nextYear}/${nextMonth}`).flush([]);
      httpMock.expectOne(`${base}/evolution/${nextYear}`).flush([]);
      httpMock
        .expectOne(`${base}/split/${nextYear}/${nextMonth}`)
        .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });

      // resposta da 2ª (mais nova) chega primeiro, depois a da 1ª (obsoleta)
      req2.flush(summary({ totalIncomeExpected: 999 }));
      req1.flush(summary({ totalIncomeExpected: 1 }));

      expect(component.summary()?.totalIncomeExpected).toBe(999);
    });
  });

  describe('mês que não carregou', () => {
    const page = (): HTMLElement => fixture.nativeElement;
    const alert = () => page().querySelector('[role="alert"]');
    const serverError = { status: 500, statusText: 'Server Error' };

    // as quatro chamadas de um mês, pegas antes de outra carga sair
    function takeRequests() {
      const { month, year } = component.monthYear.selected();
      const base = '/api/dashboard';
      return {
        summary: httpMock.expectOne(`${base}/summary/${year}/${month}`),
        byCategory: httpMock.expectOne(`${base}/by-category/${year}/${month}`),
        evolution: httpMock.expectOne(`${base}/evolution/${year}`),
        split: httpMock.expectOne(`${base}/split/${year}/${month}`),
      };
    }

    function succeed(requests = takeRequests(), totalIncomeExpected = 111): void {
      requests.byCategory.flush([]);
      requests.evolution.flush([]);
      requests.split.flush({
        totalExpenseExpected: 50,
        items: [{ person: { id: 'p1', name: 'Ana' }, percentage: 100, amount: 50 }],
      });
      requests.summary.flush(summary({ totalIncomeExpected }));
      fixture.detectChanges();
    }

    function fail(requests = takeRequests()): void {
      requests.summary.flush('erro', serverError);
      fixture.detectChanges();
    }

    function changeMonth(): void {
      component.monthYear.nextMonth();
      fixture.detectChanges();
    }

    it('mostra o erro no lugar dos blocos quando a primeira carga falha', () => {
      const toast = TestBed.inject(ToastService);
      fail();

      expect(alert()!.textContent).toContain('O mês não carregou');
      expect(page().querySelector('.charts-grid')).toBeNull();
      // o aviso é do errorInterceptor; a tela não dispara um segundo
      expect(toast.toasts().length).toBe(0);
    });

    it('descarta os números do mês anterior quando a troca de mês falha', () => {
      succeed();
      changeMonth();
      fail();

      expect(alert()).not.toBeNull();
      expect(page().textContent).not.toContain('R$');
      expect(page().textContent).not.toContain('Ana');
    });

    it('recarrega o mês selecionado em "Tentar de novo"', () => {
      succeed();
      changeMonth();
      fail();
      alert()!.querySelector('button')!.click();
      fixture.detectChanges();
      succeed(takeRequests(), 222);

      expect(alert()).toBeNull();
      expect(page().textContent).toContain('222,00');
    });

    it('ignora a resposta antiga que chega depois da falha', () => {
      const oldRequests = takeRequests();
      changeMonth();
      fail();
      succeed(oldRequests);

      expect(alert()).not.toBeNull();
      expect(page().textContent).not.toContain('R$');
    });

    it('não trata como erro um mês sem regra de divisão', () => {
      const requests = takeRequests();
      requests.split.flush('sem regra', { status: 404, statusText: 'Not Found' });
      requests.byCategory.flush([]);
      requests.evolution.flush([]);
      requests.summary.flush(summary({ totalIncomeExpected: 111 }));
      fixture.detectChanges();

      expect(alert()).toBeNull();
      expect(page().textContent).toContain('111,00');
      expect(page().textContent).toContain('Sem regra configurada');
    });

    it('não deixa a falha atrasada da divisão de outro mês afetar o atual', () => {
      const oldRequests = takeRequests();
      changeMonth();
      succeed();
      oldRequests.split.flush('erro', serverError);
      fixture.detectChanges();

      expect(page().textContent).not.toContain('Sem regra configurada');
      expect(page().textContent).toContain('Ana');
    });
  });
});
