import { EXPECTED_STATUS } from '../../core/http/error.interceptor';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SplitComponent } from './split.component';
import { MonthYearService } from '../../core/services/month-year.service';
import { ToastService } from '../../shared/services/toast.service';

describe('SplitComponent', () => {
  // o mês escolhido fica na sessão do navegador e passaria para o teste seguinte
  afterEach(() => sessionStorage.clear());

  let component: SplitComponent;
  let fixture: ComponentFixture<SplitComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SplitComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(SplitComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  describe('totalPercentage()', () => {
    it('deve somar corretamente os percentuais', () => {
      component['items'].set([
        { person: { id: '1', name: 'Eu' }, percentage: 60 },
        { person: { id: '2', name: 'Esposa' }, percentage: 40 },
      ]);
      expect(component.totalPercentage()).toBe(100);
    });

    it('deve retornar 0 quando não há itens', () => {
      component['items'].set([]);
      expect(component.totalPercentage()).toBe(0);
    });

    it('deve considerar válida uma soma que bate 100 em decimal mas sofre ruído de ponto flutuante', () => {
      component['items'].set([
        { person: { id: '1', name: 'A' }, percentage: 5.95 },
        { person: { id: '2', name: 'B' }, percentage: 7.41 },
        { person: { id: '3', name: 'C' }, percentage: 8.04 },
        { person: { id: '4', name: 'D' }, percentage: 5.82 },
        { person: { id: '5', name: 'E' }, percentage: 4.79 },
        { person: { id: '6', name: 'F' }, percentage: 8.96 },
        { person: { id: '7', name: 'G' }, percentage: 4.25 },
        { person: { id: '8', name: 'H' }, percentage: 10.9 },
        { person: { id: '9', name: 'I' }, percentage: 6.29 },
        { person: { id: '10', name: 'J' }, percentage: 11.79 },
        { person: { id: '11', name: 'K' }, percentage: 7.32 },
        { person: { id: '12', name: 'L' }, percentage: 18.48 },
      ]);
      expect(component.totalPercentage()).toBe(100);
      expect(component.totalValid()).toBeTrue();
    });
  });

  describe('totalValid()', () => {
    it('deve ser true quando soma é 100%', () => {
      component['items'].set([
        { person: { id: '1', name: 'Eu' }, percentage: 70 },
        { person: { id: '2', name: 'Esposa' }, percentage: 30 },
      ]);
      expect(component.totalValid()).toBeTrue();
    });

    it('deve ser false quando soma é diferente de 100%', () => {
      component['items'].set([
        { person: { id: '1', name: 'Eu' }, percentage: 60 },
        { person: { id: '2', name: 'Esposa' }, percentage: 30 },
      ]);
      expect(component.totalValid()).toBeFalse();
    });
  });

  describe('distributeEqually()', () => {
    it('deve distribuir 100% igualmente entre 2 pessoas', () => {
      component['items'].set([
        { person: { id: '1', name: 'Eu' }, percentage: 0 },
        { person: { id: '2', name: 'Esposa' }, percentage: 0 },
      ]);
      component.distributeEqually();
      const total = component.items().reduce((a, i) => a + i.percentage, 0);
      expect(total).toBe(100);
    });

    it('deve distribuir 100% igualmente entre 3 pessoas com resto na primeira', () => {
      component['items'].set([
        { person: { id: '1', name: 'A' }, percentage: 0 },
        { person: { id: '2', name: 'B' }, percentage: 0 },
        { person: { id: '3', name: 'C' }, percentage: 0 },
      ]);
      component.distributeEqually();
      const percentages = component.items().map((i) => i.percentage);
      const total = percentages.reduce((a, b) => a + b, 0);
      expect(total).toBe(100);
      // Primeiro recebe o resto (34, 33, 33)
      expect(percentages[0]).toBe(34);
      expect(percentages[1]).toBe(33);
      expect(percentages[2]).toBe(33);
    });
  });

  describe('updatePercentage()', () => {
    it('deve atualizar o percentual de uma pessoa específica', () => {
      component['items'].set([
        { person: { id: '1', name: 'Eu' }, percentage: 50 },
        { person: { id: '2', name: 'Esposa' }, percentage: 50 },
      ]);
      component.updatePercentage('1', '70');
      expect(component.items()[0].percentage).toBe(70);
      expect(component.items()[1].percentage).toBe(50);
    });
  });

  describe('save()', () => {
    it('não deve enviar pessoas com percentual 0 (backend rejeita percentage <= 0)', () => {
      component['items'].set([
        { person: { id: '1', name: 'Eu' }, percentage: 100 },
        { person: { id: '2', name: 'Esposa' }, percentage: 0 },
      ]);

      component.save();

      const req = httpMock.expectOne('/api/split');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.items).toEqual([{ personId: '1', percentage: 100 }]);
      req.flush({ effectiveFrom: '2026-01-01', items: [] });
    });

    it('não deve salvar quando a soma dos percentuais não é 100%', () => {
      component['items'].set([{ person: { id: '1', name: 'Eu' }, percentage: 50 }]);

      component.save();

      expect(component.saving()).toBeFalse();
      httpMock.expectNone((r) => r.method === 'PUT');
    });
  });

  describe('reload ao trocar mês/ano', () => {
    function flushInitialLoad(): void {
      fixture.detectChanges();
      httpMock.expectOne('/api/persons').flush([]);
      httpMock
        .expectOne((r) => r.url.startsWith('/api/split/'))
        .flush({
          effectiveFrom: '2026-01-01',
          items: [],
        });
      httpMock
        .expectOne((r) => r.url.startsWith('/api/dashboard/summary/'))
        .flush({
          totalIncomeExpected: 0,
          totalIncomePaid: 0,
          totalExpenseExpected: 0,
          totalExpensePaid: 0,
          balanceExpected: 0,
          balancePaid: 0,
          totalIncomePending: 0,
          totalExpensePending: 0,
          totalOverdueAmount: 0,
          totalOverdueCount: 0,
        });
    }

    it('deve buscar a regra de split apenas uma vez, mesmo trocando o mês selecionado', () => {
      flushInitialLoad();

      TestBed.inject(MonthYearService).nextMonth();
      fixture.detectChanges();

      // só o total de despesas acompanha a troca de mês
      httpMock
        .expectOne((r) => r.url.startsWith('/api/dashboard/summary/'))
        .flush({
          totalIncomeExpected: 0,
          totalIncomePaid: 0,
          totalExpenseExpected: 0,
          totalExpensePaid: 0,
          balanceExpected: 0,
          balancePaid: 0,
          totalIncomePending: 0,
          totalExpensePending: 0,
          totalOverdueAmount: 0,
          totalOverdueCount: 0,
        });
      const noSplitRequest = httpMock.match((r) => r.url.startsWith('/api/split/'));
      expect(noSplitRequest.length).toBe(0);
    });

    it('mantém o total de despesas da carga mais recente, mesmo se a resposta antiga chegar depois', () => {
      fixture.detectChanges();
      httpMock.expectOne('/api/persons').flush([]);
      httpMock
        .expectOne((r) => r.url.startsWith('/api/split/'))
        .flush({
          effectiveFrom: '2026-01-01',
          items: [],
        });

      // requisição de despesas disparada pelo effect() do construtor — ainda não respondida
      const req1 = httpMock.expectOne((r) => r.url.startsWith('/api/dashboard/summary/'));

      component.loadExpenses(2026, 4);
      const req2 = httpMock.expectOne(
        (r) => r.url.startsWith('/api/dashboard/summary/') && r.url.endsWith('/2026/4'),
      );

      // resposta da 2ª (mais nova) chega primeiro, depois a da 1ª (obsoleta)
      req2.flush({
        totalIncomeExpected: 0,
        totalIncomePaid: 0,
        totalExpenseExpected: 999,
        totalExpensePaid: 0,
        balanceExpected: 0,
        balancePaid: 0,
        totalIncomePending: 0,
        totalExpensePending: 0,
        totalOverdueAmount: 0,
        totalOverdueCount: 0,
      });
      req1.flush({
        totalIncomeExpected: 0,
        totalIncomePaid: 0,
        totalExpenseExpected: 1,
        totalExpensePaid: 0,
        balanceExpected: 0,
        balancePaid: 0,
        totalIncomePending: 0,
        totalExpensePending: 0,
        totalOverdueAmount: 0,
        totalOverdueCount: 0,
      });

      expect(component.totalExpenseExpected()).toBe(999);
    });
  });

  describe('isViewingPastMonth()', () => {
    it('deve ser true quando o mês/ano selecionado já passou', () => {
      TestBed.inject(MonthYearService).setMonthYear(1, 2000);
      expect(component.isViewingPastMonth()).toBeTrue();
    });

    it('deve ser false quando o mês/ano selecionado é o atual', () => {
      const now = new Date();
      TestBed.inject(MonthYearService).setMonthYear(now.getMonth() + 1, now.getFullYear());
      expect(component.isViewingPastMonth()).toBeFalse();
    });

    it('deve ser false quando o mês/ano selecionado é futuro', () => {
      TestBed.inject(MonthYearService).setMonthYear(1, 2999);
      expect(component.isViewingPastMonth()).toBeFalse();
    });
  });

  describe('total do mês que não carregou', () => {
    const page = (): HTMLElement => fixture.nativeElement;
    const alert = () => page().querySelector('[role="alert"]');

    function expectSummary() {
      return httpMock.expectOne((r) => r.url.startsWith('/api/dashboard/summary/'));
    }

    function answer(totalExpenseExpected: number, request = expectSummary()): void {
      request.flush({ totalExpenseExpected });
      fixture.detectChanges();
    }

    function fail(request = expectSummary()): void {
      request.flush('erro', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
    }

    function changeMonth(): void {
      TestBed.inject(MonthYearService).nextMonth();
      fixture.detectChanges();
    }

    beforeEach(() => {
      fixture.detectChanges();
      httpMock.expectOne('/api/persons').flush([]);
      httpMock
        .expectOne((r) => r.url.startsWith('/api/split/'))
        .flush({
          effectiveFrom: '2026-01-01',
          items: [{ person: { id: '1', name: 'Ana' }, percentage: 100 }],
        });
      fixture.detectChanges();
    });

    it('não mostra zero enquanto o total ainda não chegou', () => {
      const values = Array.from(page().querySelectorAll('.split-total, .split-amount'));
      expect(values.map((v) => v.textContent!.trim())).toEqual(['—', '—']);
    });

    it('mostra "Indisponível" no total e por pessoa quando a primeira carga falha', () => {
      fail();

      expect(alert()!.textContent).toContain('Indisponível');
      expect(page().textContent!.match(/Indisponível/g)!.length).toBe(2);
      expect(page().textContent).not.toContain('0,00');
      // o aviso é do errorInterceptor; a tela não dispara um segundo
      expect(TestBed.inject(ToastService).toasts().length).toBe(0);
    });

    it('descarta o total do mês anterior quando a troca de mês falha', () => {
      answer(500);
      changeMonth();
      fail();

      expect(alert()).not.toBeNull();
      expect(page().textContent).not.toContain('500,00');
    });

    it('recarrega o mês selecionado em "Tentar de novo"', () => {
      changeMonth();
      // a primeira requisição ficou obsoleta com a troca de mês
      const [, current] = httpMock.match((r) => r.url.startsWith('/api/dashboard/summary/'));
      fail(current);
      alert()!.querySelector('button')!.click();
      fixture.detectChanges();

      const { month, year } = component.monthYear.selected();
      const request = expectSummary();
      expect(request.request.url).toBe(`/api/dashboard/summary/${year}/${month}`);
      answer(500, request);

      expect(alert()).toBeNull();
      expect(page().textContent).toContain('500,00');
    });

    it('ignora a resposta antiga que chega depois da falha', () => {
      const oldRequest = expectSummary();
      changeMonth();
      fail();
      answer(500, oldRequest);

      expect(alert()).not.toBeNull();
      expect(page().textContent).not.toContain('500,00');
    });

    it('mostra R$ 0,00 quando o mês realmente não tem despesas', () => {
      answer(0);

      expect(alert()).toBeNull();
      expect(page().textContent).toContain('0,00');
      expect(page().textContent).not.toContain('Indisponível');
    });

    it('permite editar e salvar os percentuais sem o total do mês', () => {
      fail();
      const input = page().querySelector<HTMLInputElement>('input[type="number"]')!;
      input.value = '90';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      expect(page().textContent).toContain('Faltam 10%');
      input.value = '100';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      const save = Array.from(page().querySelectorAll('button')).find((b) =>
        b.textContent!.includes('Salvar divisão'),
      )!;
      save.click();

      const request = httpMock.expectOne('/api/split');
      expect(request.request.body.items).toEqual([{ personId: '1', percentage: 100 }]);
      request.flush({ effectiveFrom: '2026-01-01', items: [] });
      expect(TestBed.inject(ToastService).toasts()[0].message).toBe('Divisão salva!');
    });
  });

  describe('pessoas e percentuais na tela', () => {
    const page = (): HTMLElement => fixture.nativeElement;
    const text = () => page().textContent!.replace(/\s+/g, ' ');
    const inputs = () => [...page().querySelectorAll<HTMLInputElement>('input[type="number"]')];
    const ana = { id: '1', name: 'Ana' };
    const bia = { id: '2', name: 'Bia' };
    const splitRequest = () => httpMock.expectOne((r) => r.url.startsWith('/api/split/'));
    const failure = { status: 500, statusText: 'Erro' };

    function button(label: string): HTMLButtonElement {
      return [...page().querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!;
    }

    function type(index: number, value: string): void {
      inputs()[index].value = value;
      inputs()[index].dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    function start(persons: object[], items: object[]): void {
      fixture.detectChanges();
      httpMock.expectOne('/api/persons').flush(persons);
      splitRequest().flush({ effectiveFrom: '2026-01-01', items });
      httpMock
        .expectOne((r) => r.url.startsWith('/api/dashboard/summary/'))
        .flush({ totalExpenseExpected: 1000 });
      fixture.detectChanges();
    }

    beforeEach(() => document.body.appendChild(fixture.nativeElement));
    afterEach(() => page().remove());

    it('inclui com 0% quem foi cadastrado depois da regra', () => {
      start([ana, bia], [{ person: ana, percentage: 100 }]);
      expect(component.items()).toEqual([
        { person: ana, percentage: 100 },
        { person: bia, percentage: 0 },
      ]);
      expect(text()).toContain('Bia');
    });

    it('sem regra configurada, começa com todas as pessoas em 0%', () => {
      fixture.detectChanges();
      httpMock.expectOne('/api/persons').flush([ana, bia]);
      splitRequest().flush('', { status: 404, statusText: 'Not Found' });
      fixture.detectChanges();
      expect(component.items().map((i) => i.percentage)).toEqual([0, 0]);
    });

    it('mostra erro com nova tentativa quando a regra não carrega', () => {
      fixture.detectChanges();
      httpMock.expectOne('/api/persons').flush([ana]);
      splitRequest().flush('erro', failure);
      fixture.detectChanges();
      expect(text()).toContain('A divisão não carregou');
      expect(text()).not.toContain('Nenhuma pessoa cadastrada');

      button('Tentar de novo').click();
      httpMock.expectOne('/api/persons').flush([ana]);
      splitRequest().flush({
        effectiveFrom: '2026-01-01',
        items: [{ person: ana, percentage: 100 }],
      });
      fixture.detectChanges();
      expect(text()).not.toContain('A divisão não carregou');
      expect(inputs().length).toBe(1);
    });

    it('mostra erro quando as pessoas não carregam', () => {
      fixture.detectChanges();
      splitRequest().flush({ effectiveFrom: '2026-01-01', items: [] });
      httpMock.expectOne('/api/persons').flush('erro', failure);
      fixture.detectChanges();
      expect(text()).toContain('A divisão não carregou');
      expect(text()).not.toContain('Nenhuma pessoa cadastrada');
    });

    it('salvar com a soma errada não envia, marca os campos e foca o primeiro', () => {
      start([ana, bia], [{ person: ana, percentage: 100 }]);
      type(0, '85');
      expect(text()).toContain('Faltam 15% para chegar a 100%');
      expect(inputs()[0].getAttribute('aria-invalid')).toBeNull();

      button('Salvar divisão').click();
      fixture.detectChanges();
      TestBed.tick();
      httpMock.expectNone((r) => r.method === 'PUT');
      expect(inputs()[0].getAttribute('aria-invalid')).toBe('true');
      expect(document.activeElement).toBe(inputs()[0]);

      type(0, '100');
      expect(inputs()[0].getAttribute('aria-invalid')).toBeNull();
    });

    it('diz quanto passou de 100%', () => {
      start([ana], [{ person: ana, percentage: 100 }]);
      type(0, '110.5');
      expect(text()).toContain('Passou de 100% em 10,5%');
    });

    it('recusa percentual negativo mesmo quando a soma dá 100%', () => {
      start([ana, bia], [{ person: ana, percentage: 100 }]);
      type(0, '110');
      type(1, '-10');
      expect(component.totalPercentage()).toBe(100);
      button('Salvar divisão').click();
      fixture.detectChanges();
      httpMock.expectNone((r) => r.method === 'PUT');
      expect(text()).toContain('O percentual de Bia não pode ser negativo');
      TestBed.tick();
      // só o campo errado é marcado, e é nele que o foco cai
      expect(inputs().map((i) => i.getAttribute('aria-invalid'))).toEqual([null, 'true']);
      expect(document.activeElement).toBe(inputs()[1]);
    });

    it('usa duas casas na soma, no envio e no campo, como o backend guarda', () => {
      start([ana, bia, { id: '3', name: 'Caio' }], [{ person: ana, percentage: 100 }]);
      [0, 1, 2].forEach((index) => type(index, '33.333'));
      expect(text()).toContain('Faltam 0,01% para chegar a 100%');
      button('Salvar divisão').click();
      httpMock.expectNone((r) => r.method === 'PUT');

      inputs()[0].dispatchEvent(new Event('change'));
      expect(inputs()[0].value).toBe('33.33');
    });

    it('sem regra configurada não é um erro: nenhum aviso aparece', () => {
      fixture.detectChanges();
      expect(splitRequest().request.context.get(EXPECTED_STATUS)).toBe(404);
    });

    it('no singular, falta 1%', () => {
      start([ana], [{ person: ana, percentage: 99 }]);
      expect(text()).toContain('Falta 1% para chegar a 100%');
    });

    it('avisa que um mês passado não usa necessariamente estes percentuais', () => {
      start([ana], [{ person: ana, percentage: 100 }]);
      expect(text()).not.toContain('percentuais de hoje');
      TestBed.inject(MonthYearService).setMonthYear(1, 2000);
      fixture.detectChanges();
      expect(text()).toContain('percentuais de hoje');
    });
  });
});
