import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { DashboardComponent } from './dashboard.component';
import { DashboardSummary, SplitResult, Transaction } from '../../core/models';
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

function bill(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'b1',
    description: 'Internet',
    category: { id: 'c1', name: 'Moradia', type: 'DESPESA', predefined: true },
    type: 'DESPESA',
    referenceMonth: 6,
    referenceYear: 2026,
    amountExpected: 100,
    amountPaid: null,
    status: 'PENDENTE',
    dueDate: null,
    recurringId: null,
    isOverride: false,
    ...overrides,
  };
}

describe('DashboardComponent', () => {
  // o mês escolhido fica na sessão do navegador e passaria para o teste seguinte
  afterEach(() => sessionStorage.clear());

  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let httpMock: HttpTestingController;

  const takeTransactions = (year: number, month: number) =>
    httpMock.expectOne(
      (req) =>
        req.method === 'GET' &&
        req.url === '/api/transactions' &&
        req.params.get('month') === String(month) &&
        req.params.get('year') === String(year),
    );

  // as despesas pendentes de todos os meses, de onde saem as vencidas dos outros
  const takeAllPending = () =>
    httpMock.expectOne((req) => req.url === '/api/transactions' && !req.params.has('month'));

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

  describe('load() — mês sem regra de divisão configurada', () => {
    it('mantém summary/byCategory/evolution e não trata como erro quando split retorna 404, sem duplicar nenhuma request', () => {
      const { month, year } = component.monthYear.selected();
      const base = '/api/dashboard';

      takeTransactions(year, month).flush([]);
      takeAllPending().flush([]);
      // forkJoin dos 6 endpoints, disparada pelo effect() do construtor — split falhando
      // (404) não pode mais derrubar o forkJoin inteiro nem disparar uma 2ª rodada
      httpMock.expectOne(`${base}/summary/${year}/${month}`).flush(summary({}));
      httpMock.expectOne(`${base}/by-category/${year}/${month}`).flush([]);
      httpMock.expectOne(`${base}/evolution/${year}`).flush([]);
      httpMock
        .expectOne(`${base}/split/${year}/${month}`)
        .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });

      expect(component.split()).toBeNull();
      expect(component.splitError()).toBeFalse();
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
      takeTransactions(year, month).flush([]);
      takeAllPending().flush([]);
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

      takeTransactions(nextYear, nextMonth).flush([]);
      takeAllPending().flush([]);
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

    // as seis chamadas de um mês, pegas antes de outra carga sair
    function takeRequests() {
      const { month, year } = component.monthYear.selected();
      const base = '/api/dashboard';
      return {
        summary: httpMock.expectOne(`${base}/summary/${year}/${month}`),
        byCategory: httpMock.expectOne(`${base}/by-category/${year}/${month}`),
        evolution: httpMock.expectOne(`${base}/evolution/${year}`),
        split: httpMock.expectOne(`${base}/split/${year}/${month}`),
        transactions: takeTransactions(year, month),
        allPending: takeAllPending(),
      };
    }

    function succeed(requests = takeRequests(), totalIncomePaid = 111): void {
      requests.byCategory.flush([]);
      requests.evolution.flush([]);
      requests.transactions.flush([]);
      requests.allPending.flush([]);
      requests.split.flush({
        totalExpenseExpected: 50,
        items: [{ person: { id: 'p1', name: 'Ana' }, percentage: 100, amount: 50 }],
      });
      requests.summary.flush(summary({ totalIncomePaid }));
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
      expect(document.activeElement).toBe(page().querySelector('h1'));
      succeed(takeRequests(), 222);

      expect(alert()).toBeNull();
      expect(page().textContent).toContain('222,00');
    });

    it('mantém o mês quando só as categorias e a evolução falham, e recarrega no botão', () => {
      const requests = takeRequests();
      requests.byCategory.flush('erro', serverError);
      requests.evolution.flush('erro', serverError);
      requests.split.flush('erro', serverError);
      requests.transactions.flush([]);
      requests.allPending.flush('erro', serverError);
      requests.summary.flush(summary({ totalIncomePaid: 111 }));
      fixture.detectChanges();

      expect(alert()).toBeNull();
      expect(page().textContent).toContain('111,00');
      expect(page().textContent).toContain('As categorias não carregaram');
      expect(page().textContent).toContain('A evolução não carregou');
      expect(page().textContent).not.toContain('Sem despesas no mês');

      const retries = page().querySelectorAll<HTMLButtonElement>('[data-retry]');
      expect(retries.length).toBe(4);
      retries[0].click();
      fixture.detectChanges();
      // a tela não pisca nem finge que está tudo certo enquanto espera
      expect(component.loading()).toBeFalse();
      expect(page().textContent).not.toContain('Sem regra configurada');
      succeed();
      expect(page().querySelector('[data-retry]')).toBeNull();
      expect(document.activeElement).toBe(page().querySelector('h1'));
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
      requests.transactions.flush([]);
      requests.allPending.flush([]);
      requests.summary.flush(summary({ totalIncomePaid: 111 }));
      fixture.detectChanges();

      expect(alert()).toBeNull();
      expect(page().textContent).toContain('111,00');
      expect(page().textContent).toContain('Sem regra configurada');
    });

    it('diz que a divisão não carregou quando o servidor falha, sem culpar a configuração', () => {
      const requests = takeRequests();
      requests.split.flush('erro', serverError);
      requests.byCategory.flush([]);
      requests.evolution.flush([]);
      requests.transactions.flush([]);
      requests.allPending.flush([]);
      requests.summary.flush(summary({}));
      fixture.detectChanges();

      expect(alert()).toBeNull();
      expect(page().textContent).toContain('A divisão não carregou');
      expect(page().textContent).not.toContain('Sem regra configurada');
    });

    it('mantém o mês e avisa quando as vencidas de outros meses não carregam', () => {
      const requests = takeRequests();
      requests.split.flush({ totalExpenseExpected: 0, items: [] });
      requests.byCategory.flush([]);
      requests.evolution.flush([]);
      requests.transactions.flush([]);
      requests.allPending.flush('erro', serverError);
      requests.summary.flush(summary({}));
      fixture.detectChanges();

      expect(component.loadError()).toBeFalse();
      expect(page().textContent).toContain('Não foi possível verificar se há contas vencidas');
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

    it('diz de qual total sai a parte de cada pessoa', () => {
      succeed();
      expect(page().textContent!.replace(/\s+/g, ' ')).toContain('Do total previsto de R$ 50,00.');
    });
  });

  describe('contas para pagar', () => {
    const page = (): HTMLElement => fixture.nativeElement;
    const section = (name: string) =>
      page().querySelector<HTMLElement>(`[data-section="${name}"]`)!;
    const rows = () => Array.from(page().querySelectorAll<HTMLElement>('[data-bill]'));
    const names = () => rows().map((r) => r.querySelector('[data-bill-name]')!.textContent!.trim());

    // meio-dia de 15/06/2026: longe da virada do dia em qualquer fuso
    beforeEach(() => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(2026, 5, 15, 12));
      flushMonth([]);
    });

    afterEach(() => jasmine.clock().uninstall());

    function flushMonth(
      transactions: Transaction[],
      totals: Partial<DashboardSummary> = {},
      allPending: Transaction[] = [],
    ): void {
      const { month, year } = component.monthYear.selected();
      const base = '/api/dashboard';
      httpMock.expectOne(`${base}/by-category/${year}/${month}`).flush([
        { category: { id: 'c2', name: 'Lazer', type: 'DESPESA' }, totalExpected: 50, totalPaid: 0 },
        { category: { id: 'c1', name: 'Casa', type: 'DESPESA' }, totalExpected: 200, totalPaid: 0 },
        {
          category: { id: 'c3', name: 'Salário', type: 'RECEITA' },
          totalExpected: 9,
          totalPaid: 9,
        },
      ]);
      httpMock.expectOne(`${base}/evolution/${year}`).flush([]);
      httpMock
        .expectOne(`${base}/split/${year}/${month}`)
        .flush('sem regra', { status: 404, statusText: 'Not Found' });
      takeTransactions(year, month).flush(transactions);
      takeAllPending().flush(allPending);
      httpMock.expectOne(`${base}/summary/${year}/${month}`).flush(summary(totals));
      fixture.detectChanges();
    }

    function open(
      transactions: Transaction[],
      totals: Partial<DashboardSummary> = {},
      allPending: Transaction[] = [],
    ): void {
      component.monthYear.setMonthYear(6, 2026);
      fixture.detectChanges();
      flushMonth(transactions, totals, allPending);
    }

    it('lista só despesas pendentes, da mais antiga à sem vencimento', () => {
      open([
        bill({ id: '1', description: 'Sem data' }),
        bill({ id: '2', description: 'Streaming', dueDate: '2026-06-20' }),
        bill({ id: '3', description: 'Luz', dueDate: '2026-06-10' }),
        bill({ id: '4', description: 'Paga', status: 'PAGO', amountPaid: 100 }),
        bill({ id: '5', description: 'Salário', type: 'RECEITA' }),
      ]);

      expect(names()).toEqual(['Luz', 'Streaming', 'Sem data']);
    });

    it('a conta vencida fica com outra cor, e a que ainda vai vencer não', () => {
      open([
        bill({ id: '1', dueDate: '2026-06-10' }),
        bill({ id: '2', dueDate: '2026-06-20' }),
        bill({ id: '3', dueDate: '2026-06-21' }),
      ]);
      // fora do documento, o navegador não calcula as cores
      document.body.appendChild(fixture.nativeElement);
      const [late, ...upcoming] = [...fixture.nativeElement.querySelectorAll('.dash-due')].map(
        (due) => getComputedStyle(due as HTMLElement).color,
      );
      fixture.nativeElement.remove();

      expect(upcoming[0]).toBe(upcoming[1]);
      expect(late).not.toBe(upcoming[0]);
    });

    it('diz o vencimento em palavras e marca só as vencidas', () => {
      const dueLabel = (dueDate: string | null) => component.dueLabel(bill({ dueDate }));
      open([]);

      expect(dueLabel('2026-06-10')).toBe('Venceu dia 10');
      expect(dueLabel('2026-06-15')).toBe('Vence hoje');
      expect(dueLabel('2026-06-16')).toBe('Vence amanhã');
      expect(dueLabel('2026-06-20')).toBe('Vence dia 20');
      expect(dueLabel('2026-05-28')).toBe('Venceu em 28/05/2026');
      expect(dueLabel(null)).toBe('Sem vencimento');
      expect(component.isOverdue(bill({ dueDate: '2026-06-14' }))).toBeTrue();
      expect(component.isOverdue(bill({ dueDate: '2026-06-15' }))).toBeFalse();
      expect(component.isOverdue(bill({ dueDate: null }))).toBeFalse();
    });

    it('resume o que falta contando só as vencidas do mês', () => {
      open([bill({ id: '1', dueDate: '2026-06-10' }), bill({ id: '2', dueDate: '2026-06-20' })], {
        totalExpensePending: 200,
        totalOverdueCount: 3, // o total do backend soma todos os meses
      });

      expect(section('pending').textContent).toContain('200,00');
      expect(section('pending').textContent).toContain('São 2 contas, e 1 já venceu.');
    });

    it('agrupa as vencidas de outros meses e leva a cada um deles', () => {
      const june = bill({ id: '1', dueDate: '2026-06-10' });
      const may = { referenceMonth: 5, dueDate: '2026-05-10' };
      open([june], { totalExpensePending: 100 }, [
        june,
        bill({ id: '2', ...may }),
        bill({ id: '3', ...may, amountExpected: 50 }),
        bill({ id: '4', referenceMonth: 12, referenceYear: 2025, dueDate: '2025-12-01' }),
        bill({ id: '5', referenceMonth: 7, dueDate: '2026-07-10' }), // ainda vai vencer
      ]);
      const links = Array.from(section('other-overdue').querySelectorAll('a'));

      expect(links.map((a) => a.textContent)).toEqual(['Dezembro 2025', 'Maio 2026']);
      expect(section('other-overdue').textContent).toContain('2 contas');
      expect(section('other-overdue').textContent).toContain('150,00');
      expect(links[1].getAttribute('href')).toContain('overdue=1');

      spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
      links[1].click();
      expect(component.monthYear.selected()).toEqual({ month: 5, year: 2026 });
    });

    it('não mostra o aviso quando as vencidas são todas do mês', () => {
      const june = bill({ dueDate: '2026-06-10' });
      open([june], { totalExpensePending: 100 }, [june]);

      expect(section('other-overdue')).toBeNull();
      expect(section('pending').textContent).toContain('É 1 conta, e já venceu.');
    });

    it('diz "todas" quando nenhuma conta está em dia', () => {
      const late = { dueDate: '2026-06-10' };
      open([bill({ id: '1', ...late }), bill({ id: '2', ...late })], { totalExpensePending: 200 });

      expect(section('pending').textContent).toContain('São 2 contas, e todas já venceram.');
    });

    it('mede a barra pelo pago mais o pendente, que pode diferir do previsto', () => {
      open([bill({})], { totalExpensePaid: 300, totalExpensePending: 100 });

      const progress = section('pending').querySelector('progress')!;
      expect(progress.value / progress.max).toBe(0.75);
    });

    it('comemora o mês sem pendências e não confunde com mês vazio', () => {
      open([bill({ status: 'PAGO', amountPaid: 100 })], { totalExpensePaid: 100 });
      expect(section('pending').textContent).toContain('Tudo pago');

      component.monthYear.nextMonth();
      fixture.detectChanges();
      flushMonth([], { totalExpenseExpected: 0, totalExpensePaid: 0 });
      expect(section('pending').textContent).not.toContain('Tudo pago');
      expect(section('pending').textContent).toContain('Nenhuma despesa neste mês');
    });

    it('mostra por onde começar enquanto a casa não tem divisão', () => {
      open([], { totalExpenseExpected: 0, totalExpensePaid: 0 });
      const paths = () =>
        [...section('pending').querySelectorAll('a')].map((a) => a.getAttribute('href'));
      component.split.set({ persons: [] } as unknown as SplitResult);
      fixture.detectChanges();
      expect(paths()).toEqual(['/transactions']);

      component.split.set(null);
      fixture.detectChanges();
      expect(paths()).toEqual(['/persons', '/recurring', '/transactions']);
    });

    it('mostra as primeiras seis e leva ao resto em Lançamentos já filtrado', () => {
      open(Array.from({ length: 8 }, (_, i) => bill({ id: String(i), description: `Conta ${i}` })));
      const link = section('bills').querySelector('a')!;

      expect(rows().length).toBe(6);
      expect(link.textContent).toContain('Ver todas as 8');
      expect(link.getAttribute('href')).toContain('type=DESPESA');
      expect(link.getAttribute('href')).toContain('status=PENDENTE');
    });

    it('marca a conta como paga pelo valor previsto, sem esconder a tela na recarga', () => {
      open([bill({ id: 'x', amountExpected: 80 })]);
      rows()[0].querySelector('button')!.click();
      fixture.detectChanges();

      const patch = httpMock.expectOne('/api/transactions/x/payment');
      expect(patch.request.body).toEqual({ amountPaid: 80 });
      rows()[0].querySelector('button')!.click(); // clique duplo não paga de novo
      patch.flush(bill({ id: 'x', status: 'PAGO', amountPaid: 80 }));
      fixture.detectChanges();

      expect(component.loading()).toBeFalse();
      flushMonth([bill({ id: 'x', status: 'PAGO', amountPaid: 80 })]);
      expect(rows().length).toBe(0);
    });

    it('oferece desfazer, que devolve a conta para pendente', () => {
      const toast = TestBed.inject(ToastService);
      open([bill({ id: 'x' })]);
      component.markAsPaid(bill({ id: 'x' }));
      httpMock.expectOne('/api/transactions/x/payment').flush(bill({ id: 'x', status: 'PAGO' }));
      flushMonth([]);

      toast.toasts()[0].action!.onClick();
      const undo = httpMock.expectOne('/api/transactions/x/payment');
      expect(undo.request.body).toEqual({ amountPaid: null });
      undo.flush(bill({ id: 'x' }));
      flushMonth([bill({ id: 'x' })]);

      expect(rows().length).toBe(1);
    });

    it('mantém o desfazer na tela até ser fechado, e só o do último pagamento', () => {
      const toast = TestBed.inject(ToastService);
      open([bill({ id: 'x' }), bill({ id: 'y' })]);
      for (const id of ['x', 'y']) {
        component.markAsPaid(bill({ id, description: `Conta ${id}` }));
        httpMock.expectOne(`/api/transactions/${id}/payment`).flush(bill({ id, status: 'PAGO' }));
        flushMonth([]);
      }
      jasmine.clock().tick(60_000);

      expect(toast.toasts().map((t) => t.message)).toEqual([
        'Conta y: lançamento marcado como pago, R$\u00a0100,00.',
      ]);

      fixture.destroy();
      expect(toast.toasts()).toEqual([]);
    });

    it('oferece desfazer logo depois do título, sem passar pelas outras contas', () => {
      open([bill({ id: 'x', description: 'Luz' }), bill({ id: 'y' })]);
      component.markAsPaid(component.pendingBills()[0]);
      httpMock.expectOne('/api/transactions/x/payment').flush(bill({ id: 'x', status: 'PAGO' }));
      flushMonth([bill({ id: 'y' })]);
      fixture.detectChanges();

      const undo = section('bills').querySelector<HTMLElement>('h2 + button')!;
      expect(undo.textContent).toContain('Desfazer: Luz');
      undo.click();
      const request = httpMock.expectOne('/api/transactions/x/payment');
      expect(request.request.body).toEqual({ amountPaid: null });
      request.flush(bill({ id: 'x' }));
      flushMonth([]);
      fixture.detectChanges();

      expect(TestBed.inject(ToastService).toasts()).toEqual([]);
      expect(page().querySelector('.dash-undo')).toBeNull();
    });

    it('mantém a conta e libera o botão quando marcar como paga falha', () => {
      open([bill({ id: 'x' })]);
      component.markAsPaid(bill({ id: 'x' }));
      httpMock
        .expectOne('/api/transactions/x/payment')
        .flush('erro', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();

      expect(rows().length).toBe(1);
      expect(component.payingId()).toBeNull();
    });

    it('soma o que já foi pago com o que falta, e diz quanto isso difere do previsto', () => {
      const balance = () => section('balance').textContent!.replace(/\s+/g, ' ');
      open([], {
        totalIncomePaid: 900.1,
        totalIncomePending: 100.2,
        totalExpenseExpected: 500,
        totalExpensePaid: 320.4,
        totalExpensePending: 200,
        balanceExpected: 1,
      });
      expect(balance()).toContain('Entra no mêsR$ 1.000,30');
      expect(balance()).toContain('Sai no mêsR$ 520,40');
      expect(balance()).toContain('Deve sobrar R$ 479,90');
      expect(balance()).toContain('As despesas estão R$ 20,40 acima do previsto.');

      component.summary.update((s) => ({ ...s!, totalExpenseExpected: 530.4 }));
      fixture.detectChanges();
      expect(balance()).toContain('As despesas estão R$ 10,00 abaixo do previsto.');

      component.summary.update((s) => ({ ...s!, totalExpenseExpected: 520.4 }));
      fixture.detectChanges();
      expect(balance()).not.toContain('do previsto');
    });

    it('não diz que falta dinheiro quando a conta fecha em zero', () => {
      // 0,1 + 0,2 passa de 0,3 na conta do computador
      open([], { totalIncomePaid: 0.3, totalExpensePaid: 0.1, totalExpensePending: 0.2 });
      expect(section('balance').textContent).toContain('Deve sobrar');
    });

    it('diz quanto falta, em palavras, quando as despesas passam das receitas', () => {
      open([], { totalIncomePaid: 100, totalExpensePaid: 50, totalExpensePending: 170 });

      expect(section('balance').textContent).toContain('Deve faltar');
      expect(section('balance').textContent).toContain('120,00');
      expect(section('balance').textContent).not.toContain('-');
    });

    it('ordena as categorias da maior para a menor, em proporção ao total', () => {
      open([]);

      expect(component.categoryBars().map((b) => [b.category.name, b.share])).toEqual([
        ['Casa', 80],
        ['Lazer', 20],
      ]);
    });
  });
});
