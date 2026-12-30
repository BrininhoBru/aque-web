import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TransactionFormComponent } from './transaction-form.component';
import { MonthYearService } from '../../../core/services/month-year.service';
import { ToastService } from '../../../shared/services/toast.service';

describe('TransactionFormComponent', () => {
  // o mês escolhido fica na sessão do navegador e passaria para o teste seguinte
  afterEach(() => sessionStorage.clear());

  let component: TransactionFormComponent;
  let fixture: ComponentFixture<TransactionFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TransactionFormComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(TransactionFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  describe('formValid()', () => {
    it('deve ser inválido com campos vazios', () => {
      expect(component.formValid()).toBeFalse();
    });

    it('deve ser válido com todos os campos obrigatórios preenchidos', () => {
      component['model'].set({
        description: 'Aluguel',
        categoryId: 'cat-1',
        type: 'DESPESA',
        referencePeriod: '2026-03',
        amountExpected: 1800,
        amountPaid: null,
        dueDate: null,
      });
      fixture.detectChanges();
      expect(component.formValid()).toBeTrue();
    });

    it('deve ser inválido com valor previsto zero', () => {
      component['model'].set({
        description: 'Aluguel',
        categoryId: 'cat-1',
        type: 'DESPESA',
        referencePeriod: '2026-03',
        amountExpected: 0,
        amountPaid: null,
        dueDate: null,
      });
      fixture.detectChanges();
      expect(component.formValid()).toBeFalse();
    });

    it('deve ser inválido sem descrição', () => {
      component['model'].set({
        description: '',
        categoryId: 'cat-1',
        type: 'DESPESA',
        referencePeriod: '2026-03',
        amountExpected: 500,
        amountPaid: null,
        dueDate: null,
      });
      fixture.detectChanges();
      expect(component.formValid()).toBeFalse();
    });

    it('deve ser inválido quando o ano de referência está fora de uma faixa plausível', () => {
      component['model'].set({
        description: 'Aluguel',
        categoryId: 'cat-1',
        type: 'DESPESA',
        referencePeriod: '1999-12',
        amountExpected: 500,
        amountPaid: null,
        dueDate: null,
      });
      fixture.detectChanges();
      expect(component.formValid()).toBeFalse();

      component['model'].update((m) => ({ ...m, referencePeriod: '9999-01' }));
      fixture.detectChanges();
      expect(component.formValid()).toBeFalse();

      // o que um navegador sem campo de mês deixaria digitar
      component['model'].update((m) => ({ ...m, referencePeriod: 'março de 2026' }));
      expect(component.formValid()).toBeFalse();
    });

    it('deve recusar valor pago zero e descrição só com espaços, que o servidor não aceita', () => {
      component['model'].set({
        description: '   ',
        categoryId: 'cat-1',
        type: 'DESPESA',
        referencePeriod: '2026-03',
        amountExpected: 500,
        amountPaid: 0,
        dueDate: null,
      });
      expect(component.transactionForm.description().valid()).toBeFalse();
      expect(component.transactionForm.amountPaid().errors()[0].message).toBe(
        'Valor pago deve ser maior que zero',
      );
    });

    it('deve ser inválido quando o valor pago é negativo', () => {
      component['model'].set({
        description: 'Aluguel',
        categoryId: 'cat-1',
        type: 'DESPESA',
        referencePeriod: '2026-03',
        amountExpected: 500,
        amountPaid: -50,
        dueDate: null,
      });
      fixture.detectChanges();
      expect(component.formValid()).toBeFalse();
    });
  });

  describe('setType()', () => {
    it('deve atualizar o tipo e limpar a categoria', () => {
      component.transactionForm.categoryId().value.set('cat-123');
      component.setType('RECEITA');
      expect(component.transactionForm.type().value()).toBe('RECEITA');
      expect(component.transactionForm.categoryId().value()).toBe('');

      component.transactionForm.categoryId().value.set('cat-456');
      component.setType('RECEITA');
      expect(component.transactionForm.categoryId().value()).toBe('cat-456');
    });
  });

  // aque-web#35: o componente disparava um toast.error() próprio em cima do que o
  // errorInterceptor já mostra pra qualquer erro HTTP — usuário via 2 toasts por 1 erro só.
  describe('tratamento de erro HTTP (delegado ao errorInterceptor, não duplicado localmente)', () => {
    let http: HttpTestingController;

    beforeEach(() => {
      http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('não deve chamar toast.error localmente quando falha o carregamento de categorias', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'error');

      http
        .expectOne((req) => req.url.includes('/api/categories'))
        .flush('erro', { status: 500, statusText: 'Server Error' });

      expect(toast.error).not.toHaveBeenCalled();
    });

    it('não deve chamar toast.error localmente quando falha o carregamento do lançamento, e reseta loading', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'error');
      http.expectOne((req) => req.url.includes('/api/categories')).flush([]);

      component.loadTransaction('id-inexistente');
      http
        .expectOne((req) => req.url.includes('/api/transactions'))
        .flush('erro', { status: 500, statusText: 'Server Error' });

      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain(
        'O lançamento não carregou',
      );
      expect(fixture.nativeElement.querySelector('form')).toBeNull();
      expect(component.loading()).toBeFalse();
      expect(toast.error).not.toHaveBeenCalled();
    });

    it('não deve chamar toast.error localmente quando falha o salvamento, e reseta saving', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'error');
      http.expectOne((req) => req.url.includes('/api/categories')).flush([]);

      component['model'].set({
        description: 'Aluguel',
        categoryId: 'cat-1',
        type: 'DESPESA',
        referencePeriod: '2026-03',
        amountExpected: 1800,
        amountPaid: null,
        dueDate: null,
      });
      fixture.detectChanges();
      component.save();

      http
        .expectOne((req) => req.url.includes('/api/transactions'))
        .flush('erro', { status: 500, statusText: 'Server Error' });

      expect(component.saving()).toBeFalse();
      expect(toast.error).not.toHaveBeenCalled();
    });
  });

  // aque-web#35 (gap encontrado pelo /spec-verify): critério de aceite "abrir o formulário de
  // edição com um id inexistente continua mostrando 'Lançamento não encontrado.' e voltando pra
  // tela anterior" nunca tinha teste de regressão, antes ou depois da Fase 1.
  describe('loadTransaction() — lançamento não encontrado na listagem', () => {
    let http: HttpTestingController;

    beforeEach(() => {
      http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('mostra "Lançamento não encontrado." e volta pra tela de lançamentos', () => {
      const toast = TestBed.inject(ToastService);
      const router = TestBed.inject(Router);
      spyOn(toast, 'error');
      spyOn(router, 'navigate');

      http.expectOne((req) => req.url.includes('/api/categories')).flush([]);

      component.loadTransaction('id-inexistente');
      http.expectOne((req) => req.url.includes('/api/transactions')).flush([]);

      expect(toast.error).toHaveBeenCalledWith('Lançamento não encontrado.');
      expect(router.navigate).toHaveBeenCalledWith(['/transactions'], {
        queryParamsHandling: 'preserve',
      });
      expect(component.loading()).toBeFalse();
    });
  });

  describe('salvar com campos faltando', () => {
    const page = (): HTMLElement => fixture.nativeElement;

    it('deixa o botão ativo, mostra o que falta e leva o foco ao primeiro campo', () => {
      const saveButton = page().querySelector<HTMLButtonElement>('button[type="submit"]')!;
      expect(saveButton.disabled).toBeFalse();
      expect(page().querySelector('.ledger-error')).toBeNull();

      saveButton.click();
      fixture.detectChanges();
      TestBed.tick();

      const errors = Array.from(page().querySelectorAll('.ledger-error'));
      expect(errors.map((e) => e.textContent)).toEqual([
        'Descrição obrigatória',
        'Valor previsto obrigatório',
        'Categoria obrigatória',
      ]);
      expect(document.activeElement).toBe(page().querySelector('#description'));
      TestBed.inject(HttpTestingController).expectNone('/api/transactions');
    });

    it('leva o foco ao campo de valor quando só ele falta', () => {
      component['model'].update((m) => ({ ...m, description: 'Luz', categoryId: 'cat-1' }));
      component.save();
      fixture.detectChanges();
      TestBed.tick();

      const input = page().querySelector('#amount-expected')!;
      expect(document.activeElement).toBe(input);
      expect(input.getAttribute('aria-describedby')).toBe('amount-expected-error');
    });

    it('envia mês e ano separados, como o backend espera', () => {
      component['model'].update((m) => ({
        ...m,
        description: 'Luz',
        categoryId: 'cat-1',
        amountExpected: 90,
        referencePeriod: '2027-02',
      }));
      component.save();

      const { request } = TestBed.inject(HttpTestingController).expectOne('/api/transactions');
      expect(request.body).toEqual(
        jasmine.objectContaining({ referenceMonth: 2, referenceYear: 2027, amountPaid: null }),
      );
    });

    it('todo campo tem rótulo', () => {
      page()
        .querySelectorAll<HTMLInputElement>('input, select')
        .forEach((field) => expect(field.labels!.length).withContext(field.id).toBe(1));
    });
  });

  // aque-web#18: o campo de mês, então um <select>, não refletia o valor real do model no DOM (mostrava
  // sempre a primeira opção) — esses dois testes inspecionam o elemento renderizado,
  // não só o model, porque foi exatamente aí que o bug vivia.
  describe('sincronização do mês de referência', () => {
    let http: HttpTestingController;
    let monthYearService: MonthYearService;

    function setupWithRoute(routeParams: Record<string, string> = {}): void {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [TransactionFormComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: { snapshot: { paramMap: convertToParamMap(routeParams) } },
          },
        ],
      });

      monthYearService = TestBed.inject(MonthYearService);
      monthYearService.setMonthYear(5, 2027);

      fixture = TestBed.createComponent(TransactionFormComponent);
      http = TestBed.inject(HttpTestingController);
    }

    afterEach(() => http.verify());

    it('mostra o mês correto assim que a tela carrega, sem precisar tocar no campo', async () => {
      setupWithRoute();
      fixture.detectChanges();
      http.expectOne((req) => req.url.includes('/api/categories')).flush([]);
      // afterRenderEffect só roda depois que a view (incluindo as <option> do @for)
      // termina de montar — precisa esperar estabilizar antes de checar o DOM
      await fixture.whenStable();

      const input: HTMLInputElement = fixture.nativeElement.querySelector('#reference-period');
      expect(input.value).toBe('2027-05');
    });

    it('reflete o mês do lançamento carregado na edição, não o mês global atual', async () => {
      setupWithRoute({ id: 'transacao-1' });
      fixture.detectChanges();
      http.expectOne((req) => req.url.includes('/api/categories')).flush([]);
      await fixture.whenStable();

      http
        .expectOne((req) => req.url.includes('/api/transactions'))
        .flush([
          {
            id: 'transacao-1',
            description: 'Aluguel',
            category: { id: 'cat-1', name: 'Moradia', type: 'DESPESA', predefined: true },
            type: 'DESPESA',
            referenceMonth: 8,
            referenceYear: 2026,
            amountExpected: 1500,
            amountPaid: null,
            status: 'PENDENTE',
            dueDate: null,
            recurringId: null,
            isOverride: false,
          },
        ]);
      fixture.detectChanges();
      await fixture.whenStable();

      const input: HTMLInputElement = fixture.nativeElement.querySelector('#reference-period');
      expect(input.value).toBe('2026-08');
    });
  });
});
