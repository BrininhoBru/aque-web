import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { TransactionsComponent } from './transactions.component';
import { Transaction, Category } from '../../core/models';
import { ToastService } from '../../shared/services/toast.service';

const despesaCategory: Category = { id: 'c1', name: 'Casa', type: 'DESPESA', predefined: false };
const receitaCategory: Category = { id: 'c2', name: 'Salário', type: 'RECEITA', predefined: false };

function tx(overrides: Partial<Transaction>): Transaction {
  return {
    id: '1',
    description: 'X',
    category: despesaCategory,
    type: 'DESPESA',
    referenceMonth: 3,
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

describe('TransactionsComponent', () => {
  // o mês escolhido fica na sessão do navegador e passaria para o teste seguinte
  afterEach(() => sessionStorage.clear());

  let component: TransactionsComponent;
  let fixture: ComponentFixture<TransactionsComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TransactionsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(TransactionsComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  const toasts = () => TestBed.inject(ToastService).toasts();
  const lastToast = () => toasts()[toasts().length - 1];

  // responde o PATCH de pagamento e devolve o corpo enviado
  function flushPayment(id: string): unknown {
    const req = httpMock.expectOne(`/api/transactions/${id}/payment`);
    req.flush(tx({ id }));
    return req.request.body;
  }

  function failPayment(id: string): void {
    httpMock
      .expectOne(`/api/transactions/${id}/payment`)
      .flush('erro', { status: 500, statusText: 'Server Error' });
  }

  function flushReload(): void {
    httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);
  }

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  describe('load() — race condition entre trocas rápidas de mês', () => {
    it('mantém o resultado da carga mais recente, mesmo se a resposta antiga chegar depois', () => {
      fixture.detectChanges(); // dispara o effect() do construtor (carga inicial)
      const { month, year } = component.monthYear.selected();

      const req1 = httpMock.expectOne(
        (r) => r.params.get('month') === String(month) && r.params.get('year') === String(year),
      );

      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      component.load(nextMonth, nextYear);

      const req2 = httpMock.expectOne(
        (r) =>
          r.params.get('month') === String(nextMonth) && r.params.get('year') === String(nextYear),
      );

      // resposta da 2ª (mais nova) chega primeiro, depois a da 1ª (obsoleta)
      req2.flush([tx({ id: 'novo' })]);
      req1.flush([tx({ id: 'antigo' })]);

      expect(component.transactions().map((t) => t.id)).toEqual(['novo']);
    });
  });

  describe('filtered()', () => {
    beforeEach(() => {
      component.transactions.set([
        tx({ id: '1', type: 'DESPESA', status: 'PENDENTE', category: despesaCategory }),
        tx({ id: '2', type: 'RECEITA', status: 'PAGO', category: receitaCategory }),
      ]);
    });

    it('sem filtros retorna tudo', () => {
      expect(component.filtered().length).toBe(2);
    });

    it('filtra por tipo', () => {
      component.setFilterType('RECEITA');
      expect(component.filtered().map((t) => t.id)).toEqual(['2']);
    });

    it('filtra por status', () => {
      component.setFilterStatus('PAGO');
      expect(component.filtered().map((t) => t.id)).toEqual(['2']);
    });

    it('filtra por categoria', () => {
      component.setFilterCategory('c1');
      expect(component.filtered().map((t) => t.id)).toEqual(['1']);
    });

    it('combina filtros (E lógico, não OU)', () => {
      component.setFilterType('DESPESA');
      component.setFilterStatus('PAGO');
      expect(component.filtered().length).toBe(0);
    });

    it('clearFilters() reseta todos os filtros', () => {
      component.setFilterType('RECEITA');
      component.setFilterStatus('PAGO');
      component.setFilterCategory('c2');
      component.clearFilters();
      expect(component.filtered().length).toBe(2);
    });

    it('clearFilters() também reseta busca, vencidos e ordenação', () => {
      component.searchText.set('algo');
      component.setFilterStatus('VENCIDO');
      component.setSort('description');
      component.clearFilters();
      expect(component.searchText()).toBe('');
      expect(component.filterStatus()).toBe('TODOS');
      expect(component.sortColumn()).toBeNull();
    });
  });

  describe('busca por texto (searchText)', () => {
    beforeEach(() => {
      component.transactions.set([
        tx({ id: '1', description: 'Aluguel de março', type: 'DESPESA' }),
        tx({ id: '2', description: 'Supermercado', type: 'DESPESA' }),
      ]);
    });

    it('filtra por descrição, case-insensitive', () => {
      component.searchText.set('aluguel');
      expect(component.filtered().map((t) => t.id)).toEqual(['1']);
    });

    it('combina com outros filtros já ativos', () => {
      component.setFilterType('RECEITA');
      component.searchText.set('aluguel');
      expect(component.filtered().length).toBe(0);
    });

    // gap encontrado pelo /spec-verify: os testes acima só chamavam searchText.set()
    // direto, nunca o evento (input) real do campo de busca renderizado.
    it('digitar no campo de busca (evento DOM real) filtra a tabela', () => {
      fixture.detectChanges();
      const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type="search"]');
      input.value = 'supermercado';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();

      expect(component.filtered().map((t) => t.id)).toEqual(['2']);
    });
  });

  describe('ordenação de colunas (setSort)', () => {
    it('ordena por descrição, ascendente', () => {
      component.transactions.set([
        tx({ id: '1', description: 'Banana' }),
        tx({ id: '2', description: 'Abacaxi' }),
      ]);
      component.setSort('description');
      expect(component.filtered().map((t) => t.id)).toEqual(['2', '1']);
    });

    it('clicar na mesma coluna de novo inverte a direção', () => {
      component.transactions.set([
        tx({ id: '1', description: 'Banana' }),
        tx({ id: '2', description: 'Abacaxi' }),
      ]);
      component.setSort('description');
      component.setSort('description');
      expect(component.filtered().map((t) => t.id)).toEqual(['1', '2']);
    });

    it('trocar de coluna volta a ordenar ascendente', () => {
      component.transactions.set([
        tx({ id: '1', description: 'Banana', amountExpected: 100 }),
        tx({ id: '2', description: 'Abacaxi', amountExpected: 300 }),
      ]);
      component.setSort('description');
      component.setSort('description'); // desc: ['1', '2']
      component.setSort('amountExpected'); // troca de coluna: volta pra asc
      expect(component.filtered().map((t) => t.id)).toEqual(['1', '2']);
    });

    it('ordena por valor previsto numericamente', () => {
      component.transactions.set([
        tx({ id: '1', amountExpected: 300 }),
        tx({ id: '2', amountExpected: 100 }),
        tx({ id: '3', amountExpected: 200 }),
      ]);
      component.setSort('amountExpected');
      expect(component.filtered().map((t) => t.id)).toEqual(['2', '3', '1']);
    });

    it('ordena por vencimento sem quebrar quando algum é null', () => {
      component.transactions.set([
        tx({ id: '1', dueDate: '2026-03-15' }),
        tx({ id: '2', dueDate: null }),
        tx({ id: '3', dueDate: '2026-01-01' }),
      ]);
      component.setSort('dueDate');
      expect(component.filtered().map((t) => t.id)).toEqual(['2', '3', '1']);
    });

    it('ordena pelo botão do cabeçalho e informa a direção ao leitor de tela', () => {
      fixture.detectChanges();
      httpMock
        .expectOne((r) => r.url === '/api/transactions')
        .flush([tx({ id: '1', description: 'Banana' }), tx({ id: '2', description: 'Abacaxi' })]);
      fixture.detectChanges();

      const header: HTMLElement = fixture.nativeElement.querySelectorAll('th')[1];
      const sortButton = header.querySelector('button')!;
      sortButton.click();
      fixture.detectChanges();

      expect(component.filtered().map((t) => t.id)).toEqual(['2', '1']);
      expect(header.getAttribute('aria-sort')).toBe('ascending');

      sortButton.click();
      fixture.detectChanges();
      expect(header.getAttribute('aria-sort')).toBe('descending');

      sortButton.click();
      fixture.detectChanges();
      expect(header.getAttribute('aria-sort')).toBeNull();
      expect(component.sortColumn()).toBeNull();
    });

    // gap: nenhum teste combinava sort com um filtro de categoria/status ativo —
    // só busca+tipo tinha esse cruzamento coberto.
    it('ordenação opera só sobre os itens já filtrados por categoria/status', () => {
      component.transactions.set([
        tx({ id: '1', description: 'Zebra', category: despesaCategory, status: 'PENDENTE' }),
        tx({ id: '2', description: 'Abacaxi', category: despesaCategory, status: 'PAGO' }),
        tx({ id: '3', description: 'Mesa', category: receitaCategory, status: 'PENDENTE' }),
      ]);
      component.setFilterStatus('PENDENTE');
      component.setSort('description');

      // '2' está fora por causa do filtro de status, mesmo sendo alfabeticamente
      // o primeiro — a ordenação nunca deveria trazê-lo de volta
      expect(component.filtered().map((t) => t.id)).toEqual(['3', '1']);
    });
  });

  describe('status "Vencidos"', () => {
    it('mostra só lançamentos PENDENTE com vencimento no passado quando ativado', () => {
      component.transactions.set([
        tx({ id: '1', status: 'PENDENTE', dueDate: '2000-01-01' }),
        tx({ id: '2', status: 'PENDENTE', dueDate: '2999-01-01' }),
        tx({ id: '3', status: 'PAGO', dueDate: '2000-01-01' }),
        tx({ id: '4', status: 'PENDENTE', dueDate: null }),
      ]);
      component.setFilterStatus('VENCIDO');
      expect(component.filtered().map((t) => t.id)).toEqual(['1']);
    });

    it('escolher outro status desativa o filtro de vencidos', () => {
      component.transactions.set([
        tx({ id: '1', status: 'PENDENTE', dueDate: '2000-01-01' }),
        tx({ id: '2', status: 'PENDENTE', dueDate: '2999-01-01' }),
      ]);
      component.setFilterStatus('VENCIDO');
      component.setFilterStatus('TODOS');
      expect(component.filtered().length).toBe(2);
    });
  });

  describe('persistência de filtros na URL', () => {
    describe('leitura inicial dos query params', () => {
      function setupWithQueryParams(params: Record<string, string> = {}): void {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
          imports: [TransactionsComponent],
          providers: [
            provideHttpClient(),
            provideHttpClientTesting(),
            provideRouter([]),
            {
              provide: ActivatedRoute,
              useValue: { snapshot: { queryParamMap: convertToParamMap(params) } },
            },
          ],
        });

        fixture = TestBed.createComponent(TransactionsComponent);
        component = fixture.componentInstance;
        httpMock = TestBed.inject(HttpTestingController);
      }

      it('inicializa os filtros a partir dos query params da URL', () => {
        setupWithQueryParams({
          categoryId: 'c1',
          type: 'DESPESA',
          status: 'PENDENTE',
          search: 'luz',
          overdue: '1',
          sortBy: 'description',
          sortDir: 'desc',
        });

        expect(component.filterCategoryId()).toBe('c1');
        expect(component.filterType()).toBe('DESPESA');
        expect(component.filterStatus()).toBe('VENCIDO');
        expect(component.searchText()).toBe('luz');
        expect(component.sortColumn()).toBe('description');
        expect(component.sortDirection()).toBe('desc');
      });

      it('ignora valores inválidos na URL e usa os defaults', () => {
        setupWithQueryParams({ type: 'LIXO', sortBy: 'campo-invalido', sortDir: 'lateral' });

        expect(component.filterType()).toBe('TODOS');
        expect(component.sortColumn()).toBeNull();
        expect(component.sortDirection()).toBe('asc');
      });
    });

    describe('escrita na URL', () => {
      it('atualiza a URL quando um filtro muda', () => {
        const router = TestBed.inject(Router);
        spyOn(router, 'navigate');

        component.setFilterType('RECEITA');
        fixture.detectChanges();

        expect(router.navigate).toHaveBeenCalledWith(
          [],
          jasmine.objectContaining({
            queryParams: jasmine.objectContaining({ type: 'RECEITA' }),
            queryParamsHandling: 'merge',
          }),
        );
      });

      it('remove o param da URL quando o filtro volta pro default', () => {
        const router = TestBed.inject(Router);
        component.setFilterType('RECEITA');
        fixture.detectChanges();
        spyOn(router, 'navigate');

        component.setFilterType('TODOS');
        fixture.detectChanges();

        expect(router.navigate).toHaveBeenCalledWith(
          [],
          jasmine.objectContaining({
            queryParams: jasmine.objectContaining({ type: null }),
          }),
        );
      });

      // gap encontrado pelo /spec-verify: "Limpar filtros" só era testado no estado
      // dos signals, nunca que a limpeza também é escrita na URL.
      it('clearFilters() reflete na URL — todos os params voltam a null', () => {
        const router = TestBed.inject(Router);
        component.setFilterType('RECEITA');
        component.setFilterStatus('PAGO');
        component.setFilterCategory('c2');
        component.searchText.set('luz');
        component.setFilterStatus('VENCIDO');
        component.setSort('description');
        fixture.detectChanges();
        spyOn(router, 'navigate');

        component.clearFilters();
        fixture.detectChanges();

        expect(router.navigate).toHaveBeenCalledWith(
          [],
          jasmine.objectContaining({
            queryParams: {
              categoryId: null,
              type: null,
              status: null,
              search: null,
              overdue: null,
              sortBy: null,
              sortDir: null,
            },
          }),
        );
      });
    });

    // gap: a leitura inicial e a escrita eram testadas separadamente, sem provar que
    // os mesmos nomes/formatos de query param usados na escrita são os que a leitura
    // espera de volta — o round-trip nunca era exercitado ponta a ponta.
    it('round-trip: os params escritos na URL restauram o mesmo estado numa nova instância', () => {
      const router = TestBed.inject(Router);
      spyOn(router, 'navigate');

      component.setFilterCategory('c1');
      component.setFilterType('DESPESA');
      component.searchText.set('luz');
      component.setFilterStatus('VENCIDO');
      component.setSort('description');
      fixture.detectChanges();

      const lastCall = (router.navigate as jasmine.Spy).calls.mostRecent();
      const writtenParams = lastCall.args[1].queryParams as Record<string, string | null>;

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [TransactionsComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: {
              snapshot: {
                queryParamMap: convertToParamMap(writtenParams as Record<string, string>),
              },
            },
          },
        ],
      });
      const restoredFixture = TestBed.createComponent(TransactionsComponent);
      const restored = restoredFixture.componentInstance;

      expect(restored.filterCategoryId()).toBe('c1');
      expect(restored.filterType()).toBe('DESPESA');
      expect(restored.searchText()).toBe('luz');
      expect(restored.filterStatus()).toBe('VENCIDO');
      expect(restored.sortColumn()).toBe('description');
    });

    // gap: nenhum teste provava que trocar de mês preserva os filtros — verdade hoje
    // só porque o effect() de recarga só chama load(), mas sem regressão automatizada.
    it('trocar de mês/ano mantém os filtros ativos', () => {
      component.setFilterType('DESPESA');
      component.searchText.set('luz');
      component.setSort('description');

      const { month, year } = component.monthYear.selected();
      const nextMonth = month === 12 ? 1 : month + 1;
      const nextYear = month === 12 ? year + 1 : year;
      component.monthYear.setMonthYear(nextMonth, nextYear);

      expect(component.filterType()).toBe('DESPESA');
      expect(component.searchText()).toBe('luz');
      expect(component.sortColumn()).toBe('description');
    });
  });

  describe('totais', () => {
    beforeEach(() => {
      component.transactions.set([
        tx({ id: '1', type: 'DESPESA', amountExpected: 500, amountPaid: 480, status: 'PAGO' }),
        tx({ id: '2', type: 'DESPESA', amountExpected: 200, amountPaid: null, status: 'PENDENTE' }),
        tx({
          id: '3',
          type: 'RECEITA',
          amountExpected: 3000,
          amountPaid: 3000,
          status: 'PAGO',
          category: receitaCategory,
        }),
      ]);
    });

    it('separa receitas e despesas, e só soma como pago o que foi pago', () => {
      expect(component.totals()).toEqual([
        { label: 'Receitas', expected: 3000, paid: 3000 },
        { label: 'Despesas', expected: 700, paid: 480 },
      ]);
    });

    it('acompanha os filtros da lista', () => {
      component.setFilterType('DESPESA');
      component.setFilterStatus('PENDENTE');
      expect(component.totals()).toEqual([{ label: 'Despesas', expected: 200, paid: 0 }]);
    });
  });

  describe('togglePayment()', () => {
    it('marca como PAGO usando amountExpected quando o lançamento está PENDENTE', () => {
      component.togglePayment(tx({ id: '1', status: 'PENDENTE', amountExpected: 250 }));

      const req = httpMock.expectOne('/api/transactions/1/payment');
      expect(req.request.method).toBe('PATCH');
      expect(req.request.body).toEqual({ amountPaid: 250 });
      req.flush(tx({ id: '1', status: 'PAGO', amountPaid: 250 }));

      httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);
      expect(component.busy()).toBeFalse();
    });

    it('marca como PENDENTE enviando amountPaid nulo quando o lançamento está PAGO', () => {
      component.togglePayment(tx({ id: '1', status: 'PAGO', amountPaid: 250 }));

      const req = httpMock.expectOne('/api/transactions/1/payment');
      expect(req.request.body).toEqual({ amountPaid: null });
      req.flush(tx({ id: '1', status: 'PENDENTE', amountPaid: null }));

      httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);
    });

    it('ignora outro pagamento enquanto a requisição está em voo', () => {
      component.togglePayment(tx({ id: '1', status: 'PENDENTE' }));
      expect(component.busy()).toBeTrue();
      component.togglePayment(tx({ id: '2', status: 'PENDENTE' }));
      httpMock.expectNone('/api/transactions/2/payment');

      const req = httpMock.expectOne('/api/transactions/1/payment');
      req.flush(tx({ id: '1', status: 'PAGO' }));
      httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);

      expect(component.busy()).toBeFalse();
    });

    it('em caso de erro, libera os botões e não recarrega a lista', () => {
      component.togglePayment(tx({ id: '1', status: 'PENDENTE' }));

      const req = httpMock.expectOne('/api/transactions/1/payment');
      req.flush('erro', { status: 500, statusText: 'Server Error' });

      expect(component.busy()).toBeFalse();
      httpMock.expectNone((r) => r.url === '/api/transactions');
    });

    it('desfazer devolve o valor real pago, acima do previsto, e recarrega a lista', () => {
      component.togglePayment(
        tx({ id: '1', status: 'PAGO', amountExpected: 100, amountPaid: 112 }),
      );
      flushPayment('1');
      flushReload();

      const toast = lastToast();
      expect(toast.message).toBe('X: lançamento marcado como pendente.');
      expect(toast.action?.label).toBe('Desfazer');
      toast.action!.onClick();

      expect(flushPayment('1')).toEqual({ amountPaid: 112 });
      flushReload();
    });

    it('desfazer devolve valor pago zero, sem trocar pelo previsto', () => {
      component.togglePayment(tx({ id: '1', status: 'PAGO', amountExpected: 100, amountPaid: 0 }));
      flushPayment('1');
      flushReload();
      lastToast().action!.onClick();

      expect(flushPayment('1')).toEqual({ amountPaid: 0 });
      flushReload();
    });

    it('marcar como pago oferece "Desfazer", que devolve a conta a pendente', () => {
      component.togglePayment(tx({ id: '1', status: 'PENDENTE', amountExpected: 0 }));
      flushPayment('1');
      flushReload();

      expect(lastToast().message).toBe('X: lançamento marcado como pago, R$\u00a00,00.');
      lastToast().action!.onClick();
      expect(flushPayment('1')).toEqual({ amountPaid: null });
      flushReload();
    });

    it('só a última ação oferece "Desfazer"', () => {
      for (const id of ['1', '2']) {
        component.togglePayment(tx({ id, description: id }));
        flushPayment(id);
        flushReload();
      }

      expect(toasts().map((t) => t.message)).toEqual([
        '2: lançamento marcado como pago, R$\u00a0100,00.',
      ]);
    });

    it('retira o "Desfazer" ao sair da tela', () => {
      component.togglePayment(tx({ id: '1' }));
      flushPayment('1');
      fixture.destroy();

      expect(toasts()).toEqual([]);
    });

    it('avisa para conferir quando desfazer falha', () => {
      component.togglePayment(tx({ id: '1', status: 'PAGO', amountPaid: 112 }));
      flushPayment('1');
      flushReload();
      lastToast().action!.onClick();
      failPayment('1');
      flushReload();

      expect(lastToast().message).toBe(
        'Não foi possível desfazer 1 lançamento(s). Confira os valores.',
      );
    });

    it('deve deixar os botões bloqueados quando "Desfazer" está em voo, até a recarga', () => {
      component.togglePayment(tx({ id: '1', status: 'PAGO', amountPaid: 112 }));
      flushPayment('1');
      flushReload();
      // a barra de ação em lote fica fora do carregamento: a seleção também precisa sair
      component.toggleSelect('1');
      lastToast().action!.onClick();

      expect(component.busy()).toBeTrue();
      expect(component.selectedIds().size).toBe(0);
      flushPayment('1');
      expect(component.busy()).toBeTrue();
      flushReload();
      expect(component.busy()).toBeFalse();
    });

    it('deve manter os botões bloqueados quando uma recarga anterior responde durante o "Desfazer"', () => {
      component.togglePayment(tx({ id: '1', status: 'PAGO', amountPaid: 112 }));
      flushPayment('1');
      const staleReload = httpMock.expectOne((r) => r.url === '/api/transactions');
      lastToast().action!.onClick();
      staleReload.flush([tx({ id: '1' })]);

      expect(component.busy()).toBeTrue();
      flushPayment('1');
      flushReload();
      expect(component.busy()).toBeFalse();
    });
  });

  describe('seleção múltipla e ação em lote', () => {
    beforeEach(() => {
      component.transactions.set([
        tx({ id: '1', status: 'PENDENTE', amountExpected: 100 }),
        tx({ id: '2', status: 'PENDENTE', amountExpected: 200 }),
      ]);
    });

    // achado do /code-review na PR #44: o fix do checkbox invisível (0x0px, CSS
    // appearance:none global) foi mergeado sem teste de regressão — standards.md
    // exige teste antes de mexer em código legado sem cobertura.
    //
    // Usa getComputedStyle (não offsetWidth/offsetHeight): a tabela desktop tem
    // "hidden md:block" e o viewport padrão do Karma/ChromeHeadless fica abaixo do
    // breakpoint md, então offsetWidth zeraria por causa do display:none responsivo,
    // não pela regra global de input, que já deixou a caixa com 0x0.
    it('os checkboxes de seleção têm caixa visível e mostram a marca quando selecionados', () => {
      fixture.detectChanges();
      httpMock
        .expectOne((r) => r.url === '/api/transactions')
        .flush([tx({ id: '1', status: 'PENDENTE' })]);
      fixture.detectChanges();

      const checkboxes: NodeListOf<HTMLInputElement> =
        fixture.nativeElement.querySelectorAll('input[type="checkbox"]');
      expect(checkboxes.length).toBeGreaterThan(0);
      checkboxes.forEach((checkbox) => {
        const box = getComputedStyle(checkbox);
        expect(parseFloat(box.width)).toBeGreaterThanOrEqual(16);
        expect(parseFloat(box.height)).toBeGreaterThanOrEqual(16);
        expect(parseFloat(box.borderTopWidth)).toBeGreaterThan(0);

        const mark = getComputedStyle(checkbox, '::before');
        checkbox.checked = false;
        checkbox.indeterminate = false;
        expect(mark.content).toBe('none');
        checkbox.checked = true;
        expect(mark.content).toBe('""');
      });
    });

    it('toggleSelect() adiciona e remove o id do conjunto selecionado', () => {
      component.toggleSelect('1');
      expect(component.isSelected('1')).toBeTrue();
      component.toggleSelect('1');
      expect(component.isSelected('1')).toBeFalse();
    });

    it('toggleSelectAll() seleciona todos os ids visíveis e, chamado de novo, desmarca todos', () => {
      component.toggleSelectAll();
      expect(component.selectedIds().size).toBe(2);
      component.toggleSelectAll();
      expect(component.selectedIds().size).toBe(0);
    });

    it('bulkUpdatePayment(true) marca cada id selecionado como pago, limpa a seleção e recarrega', () => {
      component.toggleSelect('1');
      component.toggleSelect('2');
      component.bulkUpdatePayment(true);

      const req1 = httpMock.expectOne('/api/transactions/1/payment');
      expect(req1.request.body).toEqual({ amountPaid: 100 });
      req1.flush(tx({ id: '1', status: 'PAGO', amountPaid: 100 }));

      const req2 = httpMock.expectOne('/api/transactions/2/payment');
      expect(req2.request.body).toEqual({ amountPaid: 200 });
      req2.flush(tx({ id: '2', status: 'PAGO', amountPaid: 200 }));

      httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);

      expect(component.selectedIds().size).toBe(0);
    });

    it('uma falha entre várias no lote não impede as demais de serem atualizadas', () => {
      component.toggleSelect('1');
      component.toggleSelect('2');
      component.bulkUpdatePayment(true);

      httpMock
        .expectOne('/api/transactions/1/payment')
        .flush('erro', { status: 500, statusText: 'Server Error' });
      httpMock
        .expectOne('/api/transactions/2/payment')
        .flush(tx({ id: '2', status: 'PAGO', amountPaid: 200 }));

      httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);

      // a que falhou continua selecionada, para tentar de novo sem procurar
      expect([...component.selectedIds()]).toEqual(['1']);
    });

    it('não reenvia a conta já paga, que mantém o valor real diferente do previsto', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'actionable');
      component.transactions.set([
        tx({ id: '1', status: 'PENDENTE', amountExpected: 100 }),
        tx({ id: '2', status: 'PAGO', amountExpected: 200, amountPaid: 250 }),
      ]);
      component.toggleSelectAll();
      component.bulkUpdatePayment(true);

      httpMock.expectNone('/api/transactions/2/payment');
      const req = httpMock.expectOne('/api/transactions/1/payment');
      expect(req.request.body).toEqual({ amountPaid: 100 });
      req.flush(tx({ id: '1', status: 'PAGO', amountPaid: 100 }));
      httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);

      expect(toast.actionable).toHaveBeenCalledWith(
        '1 lançamento(s) marcado(s) como pago(s) pelo valor previsto.',
        'success',
        jasmine.objectContaining({ label: 'Desfazer' }),
        { sticky: true },
      );
    });

    it('não envia nada e avisa quando a seleção só tem contas pagas', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'warning');
      component.transactions.set([tx({ id: '1', status: 'PAGO', amountPaid: 250 })]);
      component.toggleSelect('1');
      component.bulkUpdatePayment(true);

      httpMock.expectNone('/api/transactions/1/payment');
      expect(toast.warning).toHaveBeenCalledWith('Nenhum lançamento pendente na seleção.');
      expect(component.isSelected('1')).toBeTrue();
    });

    it('"Marcar como pendente" envia só as contas pagas', () => {
      component.transactions.set([
        tx({ id: '1', status: 'PENDENTE' }),
        tx({ id: '2', status: 'PAGO', amountPaid: 250 }),
      ]);
      component.toggleSelectAll();
      component.bulkUpdatePayment(false);

      httpMock.expectNone('/api/transactions/1/payment');
      const req = httpMock.expectOne('/api/transactions/2/payment');
      expect(req.request.body).toEqual({ amountPaid: null });
      req.flush(tx({ id: '2', status: 'PENDENTE' }));
      httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);

      expect(lastToast().message).toBe('1 lançamento(s) marcado(s) como pendente(s).');
    });

    it('não envia nada e avisa quando não há conta paga para voltar a pendente', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'warning');
      component.toggleSelect('1');
      component.bulkUpdatePayment(false);

      httpMock.expectNone('/api/transactions/1/payment');
      expect(toast.warning).toHaveBeenCalledWith('Nenhum lançamento pago na seleção.');
    });

    it('a contagem de sucesso e falha considera só as contas enviadas', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'actionable');
      component.transactions.set([
        tx({ id: '1', status: 'PENDENTE' }),
        tx({ id: '2', status: 'PENDENTE' }),
        tx({ id: '3', status: 'PAGO', amountPaid: 250 }),
      ]);
      component.toggleSelectAll();
      component.bulkUpdatePayment(true);

      httpMock
        .expectOne('/api/transactions/1/payment')
        .flush('erro', { status: 500, statusText: 'Server Error' });
      httpMock
        .expectOne('/api/transactions/2/payment')
        .flush(tx({ id: '2', status: 'PAGO', amountPaid: 100 }));
      httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);

      expect(toast.actionable).toHaveBeenCalledWith(
        '1 marcado(s) como pago(s) pelo valor previsto, 1 falharam e continuam selecionados.',
        'warning',
        jasmine.objectContaining({ label: 'Desfazer' }),
        { sticky: true },
      );
    });

    it('a busca ignora acentos', () => {
      component.transactions.set([
        tx({ id: '1', description: 'Energia elétrica' }),
        tx({ id: '2', description: 'Água' }),
      ]);
      component.searchText.set('eletrica');
      expect(component.filtered().map((t) => t.id)).toEqual(['1']);
    });

    it('não altera a conta selecionada que um filtro escondeu', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'actionable');
      component.transactions.set([
        tx({ id: '1', description: 'Luz' }),
        tx({ id: '2', description: 'Água' }),
      ]);
      component.toggleSelectAll();
      component.searchText.set('Luz');
      component.bulkUpdatePayment(true);

      httpMock.expectNone('/api/transactions/2/payment');
      httpMock.expectOne('/api/transactions/1/payment').flush(tx({ id: '1', status: 'PAGO' }));
      httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);

      expect(toast.actionable).toHaveBeenCalledWith(
        '1 lançamento(s) marcado(s) como pago(s) pelo valor previsto.',
        'success',
        jasmine.objectContaining({ label: 'Desfazer' }),
        { sticky: true },
      );
    });

    describe('desfazer "Marcar como pendente"', () => {
      beforeEach(() => {
        component.transactions.set([
          tx({ id: '1', status: 'PAGO', amountExpected: 100, amountPaid: 112 }),
          tx({ id: '2', status: 'PAGO', amountExpected: 200, amountPaid: 180 }),
          tx({ id: '3', status: 'PENDENTE', amountExpected: 300 }),
        ]);
        component.toggleSelectAll();
        component.bulkUpdatePayment(false);
      });

      it('devolve cada conta paga com o próprio valor e deixa a pendente como estava', () => {
        flushPayment('1');
        flushPayment('2');
        flushReload();

        expect(toasts().length).toBe(1);
        expect(lastToast().message).toBe('2 lançamento(s) marcado(s) como pendente(s).');
        lastToast().action!.onClick();

        httpMock.expectNone('/api/transactions/3/payment');
        expect(flushPayment('1')).toEqual({ amountPaid: 112 });
        expect(flushPayment('2')).toEqual({ amountPaid: 180 });
        flushReload();
      });

      it('em falha parcial, informa as contagens e desfaz só as contas que mudaram', () => {
        failPayment('1');
        flushPayment('2');
        flushReload();

        expect(lastToast().message).toBe(
          '1 marcado(s) como pendente(s), 1 falharam e continuam selecionados.',
        );
        lastToast().action!.onClick();

        httpMock.expectNone('/api/transactions/1/payment');
        expect(flushPayment('2')).toEqual({ amountPaid: 180 });
        flushReload();
      });

      it('não oferece "Desfazer" quando todas falham', () => {
        failPayment('1');
        failPayment('2');
        flushReload();

        expect(toasts().some((t) => t.action)).toBeFalse();
        // um aviso só, e não um por conta
        expect(toasts().length).toBe(1);
      });

      it('uma falha ao desfazer não impede as outras e avisa para conferir', () => {
        flushPayment('1');
        flushPayment('2');
        flushReload();
        lastToast().action!.onClick();
        failPayment('1');
        expect(flushPayment('2')).toEqual({ amountPaid: 180 });
        flushReload();

        expect(lastToast().message).toBe(
          'Não foi possível desfazer 1 lançamento(s). Confira os valores.',
        );
      });
    });

    it('marcar como pago em massa oferece "Desfazer" para todas', () => {
      component.toggleSelectAll();
      component.bulkUpdatePayment(true);
      flushPayment('1');
      flushPayment('2');
      flushReload();
      lastToast().action!.onClick();

      expect(flushPayment('1')).toEqual({ amountPaid: null });
      expect(flushPayment('2')).toEqual({ amountPaid: null });
      flushReload();
    });
  });

  describe('exclusão com desfazer', () => {
    it('askDelete() mostra um toast com ação "Desfazer" e marca a linha como pendente de exclusão', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'actionable');

      component.askDelete(tx({ id: '1' }));

      expect(component.isPendingDelete('1')).toBeTrue();
      expect(toast.actionable).toHaveBeenCalledWith(
        'Lançamento "X" excluído.',
        'warning',
        jasmine.objectContaining({ label: 'Desfazer' }),
      );
    });

    it('bloqueia "Gerar Recorrentes" enquanto a exclusão aguarda a janela de desfazer', () => {
      // sem isso, clicar em Gerar dentro dos 4s manda o backend gerar contra um lançamento
      // que ele ainda enxerga — resposta 0, sem nada na tela explicando
      jasmine.clock().install();
      try {
        expect(component.deletePending()).toBeFalse();

        component.askDelete(tx({ id: '1' }));
        expect(component.deletePending()).toBeTrue();

        jasmine.clock().tick(4000);
        expect(component.deletePending()).toBeFalse();
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('libera "Gerar Recorrentes" assim que a exclusão é desfeita', () => {
      jasmine.clock().install();
      try {
        component.askDelete(tx({ id: '1' }));
        component.undoDelete('1');

        expect(component.deletePending()).toBeFalse();
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('undoDelete() dentro da janela cancela a exclusão — nenhuma chamada DELETE é feita', () => {
      jasmine.clock().install();
      try {
        component.askDelete(tx({ id: '1' }));
        component.undoDelete('1');
        jasmine.clock().tick(4000);

        expect(component.isPendingDelete('1')).toBeFalse();
        httpMock.expectNone((r) => r.method === 'DELETE');
      } finally {
        jasmine.clock().uninstall();
      }
    });

    it('deixar o timer expirar sem desfazer exclui o lançamento de verdade', () => {
      jasmine.clock().install();
      try {
        component.askDelete(tx({ id: '1' }));
        jasmine.clock().tick(4000);

        const req = httpMock.expectOne('/api/transactions/1');
        expect(req.request.method).toBe('DELETE');
        req.flush(null);

        httpMock.expectOne((r) => r.url === '/api/transactions').flush([]);
        expect(component.isPendingDelete('1')).toBeFalse();
      } finally {
        jasmine.clock().uninstall();
      }
    });

    describe('vários lançamentos em sequência', () => {
      const groceries = tx({ id: '1', description: 'Mercado' });
      const rent = tx({ id: '2', description: 'Aluguel' });

      beforeEach(() => {
        jasmine.clock().install();
        fixture.detectChanges();
        httpMock.expectOne((r) => r.url === '/api/transactions').flush([groceries, rent]);
        fixture.detectChanges();
      });

      afterEach(() => jasmine.clock().uninstall());

      function row(description: string): HTMLTableRowElement {
        const rows: HTMLTableRowElement[] = Array.from(
          fixture.nativeElement.querySelectorAll('tbody tr'),
        );
        return rows.find((r) => r.textContent!.includes(description))!;
      }

      // devolve o aviso que a exclusão abriu, para clicar no "Desfazer" dele depois
      function deleteRow(description: string) {
        row(description).querySelector<HTMLButtonElement>('[aria-label^="Mais ações"]')!.click();
        fixture.detectChanges();
        row(description).querySelector<HTMLButtonElement>('[aria-label^="Excluir"]')!.click();
        fixture.detectChanges();
        return TestBed.inject(ToastService).toasts().at(-1)!;
      }

      function expectDelete(id: string) {
        return httpMock.expectOne({ method: 'DELETE', url: `/api/transactions/${id}` });
      }

      function expectNoDelete(): void {
        httpMock.expectNone((r) => r.method === 'DELETE');
      }

      it('o aviso diz qual lançamento foi excluído', () => {
        expect(deleteRow('Mercado').message).toBe('Lançamento "Mercado" excluído.');
      });

      it('desfaz o segundo depois de o prazo do primeiro acabar', () => {
        deleteRow('Mercado');
        jasmine.clock().tick(1000);
        const second = deleteRow('Aluguel');
        jasmine.clock().tick(3000);
        expectDelete('1');

        second.action!.onClick();
        jasmine.clock().tick(4000);

        expectNoDelete();
      });

      it('desfaz só o primeiro quando os dois estão pendentes', () => {
        const first = deleteRow('Mercado');
        deleteRow('Aluguel');

        first.action!.onClick();
        jasmine.clock().tick(4000);

        expectDelete('2');
        expectNoDelete();
      });

      it('sem desfazer nenhum, exclui os dois', () => {
        deleteRow('Mercado');
        deleteRow('Aluguel');

        jasmine.clock().tick(4000);

        expectDelete('1');
        expectDelete('2');
      });

      it('desfazendo os dois, não exclui nenhum', () => {
        const first = deleteRow('Mercado');
        const second = deleteRow('Aluguel');

        first.action!.onClick();
        second.action!.onClick();
        jasmine.clock().tick(4000);

        expectNoDelete();
      });

      it('troca as ações por "Desfazer" em todas as linhas que aguardam exclusão', () => {
        deleteRow('Mercado');
        deleteRow('Aluguel');

        for (const description of ['Mercado', 'Aluguel']) {
          const buttons = Array.from(row(description).querySelectorAll('button'));
          expect(buttons.map((b) => b.textContent!.trim())).toEqual(['Desfazer']);
        }

        row('Mercado').querySelector('button')!.click();
        fixture.detectChanges();
        expect(row('Mercado').textContent).toContain('Marcar como pago');
      });

      it('bloqueia "Gerar Recorrentes" até o último prazo acabar', () => {
        const isBlocked = () => {
          fixture.detectChanges();
          const buttons: HTMLButtonElement[] = Array.from(
            fixture.nativeElement.querySelectorAll('button'),
          );
          return (
            buttons.find((b) => b.textContent!.includes('Gerar Recorrentes'))!.ariaDisabled ===
            'true'
          );
        };
        deleteRow('Mercado');
        jasmine.clock().tick(1000);
        deleteRow('Aluguel');

        jasmine.clock().tick(3000);
        expect(isBlocked()).toBeTrue();

        jasmine.clock().tick(1000);
        expect(isBlocked()).toBeFalse();
      });

      it('leva o foco ao título quando a linha focada sai da lista', () => {
        document.body.appendChild(fixture.nativeElement);
        deleteRow('Mercado');
        row('Mercado').querySelector('button')!.focus();
        jasmine.clock().tick(4000);
        expectDelete('1').flush(null);
        expect(document.activeElement).toBe(fixture.nativeElement.querySelector('h1'));
      });

      it('falha no servidor em um deles não mexe na pendência do outro', () => {
        deleteRow('Mercado');
        jasmine.clock().tick(1000);
        deleteRow('Aluguel');
        jasmine.clock().tick(3000);

        expectDelete('1').flush('erro', { status: 500, statusText: 'Server Error' });
        fixture.detectChanges();

        expect(row('Mercado').textContent).toContain('Marcar como pago');
        expect(row('Aluguel').textContent).toContain('Desfazer');
        jasmine.clock().tick(1000);
        expectDelete('2');
      });

      it('a ação em massa ignora as linhas aguardando exclusão', () => {
        component.toggleSelectAll();
        deleteRow('Mercado');

        component.bulkUpdatePayment(true);

        httpMock.expectNone('/api/transactions/1/payment');
        httpMock.expectOne('/api/transactions/2/payment');
      });
    });
  });

  describe('indicador de isOverride', () => {
    let httpMock: HttpTestingController;

    beforeEach(() => {
      httpMock = TestBed.inject(HttpTestingController);
    });

    it('aparece quando a instância gerada por recorrente foi editada manualmente', () => {
      // dispara o effect() do construtor (load() inicial); só o flush aplica os dados
      // no signal transactions — loading() fica true até a resposta chegar, e a
      // tabela/cards ficam ocultos enquanto loading() for true
      fixture.detectChanges();
      httpMock
        .expectOne((r) => r.url === '/api/transactions')
        .flush([tx({ recurringId: 'r1', isOverride: true })]);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('tbody').textContent).toContain(
        'recorrente · editado',
      );
    });

    it('não aparece quando a instância do recorrente não foi editada', () => {
      fixture.detectChanges();
      httpMock
        .expectOne((r) => r.url === '/api/transactions')
        .flush([tx({ recurringId: 'r1', isOverride: false })]);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('tbody').textContent).not.toContain('editado');
    });
  });

  describe('mês que não carregou', () => {
    const page = (): HTMLElement => fixture.nativeElement;
    const alert = () => page().querySelector('[role="alert"]');

    function expectLoad() {
      return httpMock.expectOne((r) => r.url === '/api/transactions');
    }

    function answer(description: string): void {
      expectLoad().flush([tx({ id: description, description })]);
      fixture.detectChanges();
    }

    function fail(request = expectLoad()): void {
      request.flush('erro', { status: 500, statusText: 'Server Error' });
      fixture.detectChanges();
    }

    function changeMonth(): void {
      component.monthYear.nextMonth();
      fixture.detectChanges();
    }

    function retry(): void {
      const button = Array.from(alert()!.querySelectorAll('button')).find((b) =>
        b.textContent!.includes('Tentar de novo'),
      )!;
      button.click();
      fixture.detectChanges();
    }

    beforeEach(() => fixture.detectChanges());

    it('mostra o erro no lugar do conteúdo quando a primeira carga falha', () => {
      fail();

      expect(alert()!.textContent).toContain('O mês não carregou');
      expect(page().textContent).not.toContain('Nenhum lançamento');
      expect(page().querySelector('table')).toBeNull();
      // o aviso é do errorInterceptor; a tela não dispara um segundo
      expect(toasts().length).toBe(0);
    });

    it('descarta linhas e totais do mês anterior quando a troca de mês falha', () => {
      answer('Aluguel');
      changeMonth();
      fail();

      expect(alert()).not.toBeNull();
      expect(page().textContent).not.toContain('Aluguel');
      expect(page().textContent).not.toContain('Totais do mês');
      expect(page().textContent).not.toContain('Despesas previstas');
    });

    it('recarrega o mês selecionado em "Tentar de novo", mantendo os filtros', () => {
      component.searchText.set('alu');
      component.setFilterType('DESPESA');
      answer('Aluguel');
      changeMonth();
      fail();
      retry();

      const { month, year } = component.monthYear.selected();
      const request = expectLoad();
      expect(request.request.params.get('month')).toBe(String(month));
      expect(request.request.params.get('year')).toBe(String(year));
      request.flush([
        tx({ id: '1', description: 'Aluguel' }),
        tx({ id: '2', description: 'Mercado' }),
        tx({ id: '3', description: 'Aluguel recebido', type: 'RECEITA' }),
      ]);
      fixture.detectChanges();

      expect(page().textContent).not.toContain('Aluguel recebido');
      expect(alert()).toBeNull();
      expect(page().textContent).toContain('Aluguel');
      expect(page().textContent).not.toContain('Mercado');
    });

    it('ignora a resposta antiga que chega depois da falha', () => {
      const oldRequest = expectLoad();
      changeMonth();
      fail();
      oldRequest.flush([tx({ description: 'Aluguel' })]);
      fixture.detectChanges();

      expect(alert()).not.toBeNull();
      expect(page().textContent).not.toContain('Aluguel');
    });

    it('descarta as linhas quando a recarga depois de uma ação falha', () => {
      answer('Aluguel');
      page().querySelector<HTMLButtonElement>('[aria-label^="Marcar como pago"]')!.click();
      flushPayment('Aluguel');
      fail();

      expect(alert()).not.toBeNull();
      expect(page().textContent).not.toContain('Aluguel');
    });

    it('não mostra o erro junto com o carregamento do "Desfazer"', () => {
      expectLoad().flush([tx({ description: 'Aluguel', status: 'PAGO', amountPaid: 100 })]);
      fixture.detectChanges();
      page().querySelector<HTMLButtonElement>('[aria-label^="Mais ações"]')!.click();
      fixture.detectChanges();
      page().querySelector<HTMLButtonElement>('[aria-label^="Marcar como pendente"]')!.click();
      flushPayment('1');
      fail();

      lastToast().action!.onClick();
      fixture.detectChanges();

      expect(alert()).toBeNull();
      expect(page().querySelector('.ledger-skeleton')).not.toBeNull();
      flushPayment('1');
      flushReload();
    });
  });

  describe('lista na tela', () => {
    const page = (): HTMLElement => fixture.nativeElement;
    const names = () =>
      Array.from(page().querySelectorAll('.list-name')).map((el) => el.textContent!.trim());
    const button = (label: string) =>
      page().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

    const month = [
      tx({ id: 'paid', description: 'Aluguel', status: 'PAGO', dueDate: '2000-01-01' }),
      tx({ id: 'undated', description: 'Presente' }),
      tx({ id: 'future', description: 'Luz', dueDate: '2999-01-01' }),
      tx({ id: 'late', description: 'Internet', dueDate: '2000-01-02' }),
    ];

    function answerList(transactions: Transaction[]): void {
      httpMock.expectOne((r) => r.url === '/api/transactions').flush(transactions);
      fixture.detectChanges();
    }

    beforeEach(() => {
      document.body.appendChild(page());
      fixture.detectChanges();
    });

    it('mostra as pendentes primeiro, da mais antiga para a mais nova', () => {
      answerList(month);
      expect(names()).toEqual(['Internet', 'Luz', 'Presente', 'Aluguel']);
    });

    it('não muda a linha de lugar nem mostra o esqueleto depois de pagar', () => {
      answerList(month);
      button('Marcar como pago: Internet').click();
      const paid = { ...month[3], status: 'PAGO' as const, amountPaid: 100 };
      httpMock.expectOne('/api/transactions/late/payment').flush(paid);
      fixture.detectChanges();

      expect(page().querySelector('.ledger-skeleton')).toBeNull();
      expect(button('Marcar como pago: Internet')).toBeNull();

      answerList([...month.slice(0, 3), paid]);
      expect(names()).toEqual(['Internet', 'Luz', 'Presente', 'Aluguel']);
    });

    it('não muda a linha de lugar ao pagar com a lista ordenada por "Pago"', () => {
      answerList(month);
      component.setSort('amountPaid');
      fixture.detectChanges();
      const before = names();
      button(`Marcar como pago: ${before[0]}`).click();
      const target = month.find((t) => t.description === before[0])!;
      const paid = { ...target, status: 'PAGO' as const, amountPaid: 9000 };
      httpMock.expectOne(`/api/transactions/${target.id}/payment`).flush(paid);
      fixture.detectChanges();
      expect(names()).toEqual(before);

      answerList(month.map((t) => (t.id === target.id ? paid : t)));
      expect(names()).toEqual(before);
    });

    it('leva o foco às ações da linha depois de pagar, e ao título quando a linha sai', () => {
      answerList(month);
      button('Marcar como pago: Internet').click();
      httpMock
        .expectOne('/api/transactions/late/payment')
        .flush({ ...month[3], status: 'PAGO', amountPaid: 100 });
      fixture.detectChanges();
      TestBed.tick(); // o foco vem depois do desenho da tela
      expect(document.activeElement).toBe(button('Mais ações: Internet'));
      answerList(month.filter((t) => t.id !== 'late'));

      component.setFilterStatus('PENDENTE');
      fixture.detectChanges();
      button('Marcar como pago: Luz').click();
      httpMock
        .expectOne('/api/transactions/future/payment')
        .flush({ ...month[2], status: 'PAGO', amountPaid: 100 });
      fixture.detectChanges();
      TestBed.tick();
      expect(document.activeElement).toBe(page().querySelector('h1'));
    });

    it('fecha o menu da linha com Esc, com clique fora e ao sair com Tab', () => {
      answerList(month);
      const menu = button('Mais ações: Internet');
      const isOpen = () => {
        fixture.detectChanges();
        return menu.getAttribute('aria-expanded') === 'true';
      };

      menu.click();
      expect(isOpen()).toBeTrue();
      menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(isOpen()).toBeFalse();
      TestBed.tick();
      expect(document.activeElement).toBe(menu);

      menu.click();
      page().querySelector('h1')!.click();
      expect(isOpen()).toBeFalse();

      menu.click();
      menu.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, relatedTarget: page().querySelector('h1') }),
      );
      expect(isOpen()).toBeFalse();
    });

    it('distingue o mês vazio da lista vazia por causa dos filtros', () => {
      answerList(month);
      component.searchText.set('nada parecido');
      fixture.detectChanges();
      expect(page().textContent).toContain('Nenhum lançamento com esses filtros');
      expect(page().textContent).toContain('Mostrando 0 de 4.');

      component.load();
      answerList([]);
      expect(page().textContent).toContain('Nenhum lançamento neste mês');
      expect(page().textContent).not.toContain('com esses filtros');
    });

    it('marca a categoria da URL mesmo quando as opções chegam depois', () => {
      component.setFilterCategory('c2');
      answerList(month);
      httpMock.expectOne('/api/categories').flush([despesaCategory, receitaCategory]);
      fixture.detectChanges();

      const select = page().querySelector<HTMLSelectElement>('select[aria-label="Categoria"]')!;
      expect(select.value).toBe('c2');

      component.setFilterType('DESPESA');
      fixture.detectChanges();
      expect(component.filterCategoryId()).toBe('');
      expect(select.value).toBe('');
    });

    it('abre o formulário levando os filtros na URL', () => {
      const router = TestBed.inject(Router);
      answerList(month);
      spyOn(router, 'navigate');
      component.goToEdit('late');

      expect(router.navigate).toHaveBeenCalledWith(['/transactions/form', 'late'], {
        queryParamsHandling: 'preserve',
      });
    });
  });

  describe('resumo do mês em uma frase', () => {
    const late = { dueDate: '2000-01-01' };
    const paid = { status: 'PAGO' as const };
    const cases: [string, Partial<Transaction>[]][] = [
      ['É 1 lançamento, e está pendente.', [{}]],
      ['É 1 lançamento, e está pago.', [paid]],
      ['É 1 lançamento, e já venceu.', [late]],
      ['São 2 lançamentos, todos pagos.', [paid, paid]],
      ['São 2 lançamentos. 1 está pendente.', [{}, paid]],
      ['São 2 lançamentos. 1 está pendente, e já venceu.', [late, paid]],
      ['São 2 lançamentos. 2 estão pendentes, e todos já venceram.', [late, late]],
      ['São 3 lançamentos. 3 estão pendentes, e 1 já venceu.', [late, {}, {}]],
      ['São 3 lançamentos. 3 estão pendentes, e 2 já venceram.', [late, late, {}]],
    ];

    cases.forEach(([sentence, transactions]) =>
      it(sentence, () => {
        component.transactions.set(transactions.map((t, i) => tx({ id: String(i), ...t })));
        expect(component.monthSentence()).toBe(sentence);
      }),
    );
  });
});
