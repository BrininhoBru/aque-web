import { NgZone } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RecurringComponent } from './recurring.component';
import { RecurringTransaction, Category } from '../../core/models';

const despesaCategory: Category = { id: 'c1', name: 'Aluguel', type: 'DESPESA', predefined: false };
const receitaCategory: Category = { id: 'c2', name: 'Salário', type: 'RECEITA', predefined: false };

function recurring(overrides: Partial<RecurringTransaction>): RecurringTransaction {
  return {
    id: '1',
    description: 'Aluguel',
    category: despesaCategory,
    type: 'DESPESA',
    defaultAmount: 1500,
    active: true,
    dueDay: null,
    ...overrides,
  };
}

describe('RecurringComponent', () => {
  let component: RecurringComponent;
  let fixture: ComponentFixture<RecurringComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecurringComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(RecurringComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  describe('filtered()', () => {
    beforeEach(() => {
      component.recurrings.set([
        recurring({ id: '1', active: true }),
        recurring({ id: '2', active: false }),
      ]);
    });

    it('filtro padrão (ATIVOS) mostra só os ativos', () => {
      expect(component.filtered().map((r) => r.id)).toEqual(['1']);
    });

    it('INATIVOS mostra só os inativos', () => {
      component.setFilter('INATIVOS');
      expect(component.filtered().map((r) => r.id)).toEqual(['2']);
    });

    it('TODOS mostra os dois', () => {
      component.setFilter('TODOS');
      expect(component.filtered().length).toBe(2);
    });
  });

  describe('busca por texto (searchText)', () => {
    beforeEach(() => {
      component.recurrings.set([
        recurring({ id: '1', description: 'Aluguel', active: true }),
        recurring({ id: '2', description: 'Internet', active: true }),
      ]);
    });

    it('filtra por descrição, case-insensitive', () => {
      component.searchText.set('aluguel');
      expect(component.filtered().map((r) => r.id)).toEqual(['1']);
    });

    it('combina com o filtro de ativo/inativo já existente', () => {
      component.recurrings.set([
        recurring({ id: '1', description: 'Aluguel', active: false }),
        recurring({ id: '2', description: 'Aluguel', active: true }),
      ]);
      component.searchText.set('aluguel');
      expect(component.filtered().map((r) => r.id)).toEqual(['2']);
    });
  });

  describe('ordenação de colunas (setSort)', () => {
    it('ordena por descrição, ascendente', () => {
      component.recurrings.set([
        recurring({ id: '1', description: 'Internet' }),
        recurring({ id: '2', description: 'Aluguel' }),
      ]);
      component.setSort('description');
      expect(component.filtered().map((r) => r.id)).toEqual(['2', '1']);
    });

    it('clicar na mesma coluna de novo inverte a direção', () => {
      component.recurrings.set([
        recurring({ id: '1', description: 'Internet' }),
        recurring({ id: '2', description: 'Aluguel' }),
      ]);
      component.setSort('description');
      component.setSort('description');
      expect(component.filtered().map((r) => r.id)).toEqual(['1', '2']);
    });

    it('trocar de coluna volta a ordenar ascendente', () => {
      component.recurrings.set([
        recurring({ id: '1', description: 'Internet', defaultAmount: 100 }),
        recurring({ id: '2', description: 'Aluguel', defaultAmount: 300 }),
      ]);
      component.setSort('description');
      component.setSort('description'); // desc: ['1', '2']
      component.setSort('defaultAmount'); // troca de coluna: volta pra asc
      expect(component.filtered().map((r) => r.id)).toEqual(['1', '2']);
    });

    it('ordena por categoria (nome)', () => {
      component.recurrings.set([
        recurring({ id: '1', category: receitaCategory }), // Salário
        recurring({ id: '2', category: despesaCategory }), // Aluguel
      ]);
      component.setSort('category');
      expect(component.filtered().map((r) => r.id)).toEqual(['2', '1']);
    });

    it('ordena por valor padrão numericamente', () => {
      component.recurrings.set([
        recurring({ id: '1', defaultAmount: 300 }),
        recurring({ id: '2', defaultAmount: 100 }),
        recurring({ id: '3', defaultAmount: 200 }),
      ]);
      component.setSort('defaultAmount');
      expect(component.filtered().map((r) => r.id)).toEqual(['2', '3', '1']);
    });
  });

  describe('categoriesByType()', () => {
    beforeEach(() => {
      component.categories.set([despesaCategory, receitaCategory]);
    });

    it('mostra só categorias do tipo selecionado no form (default DESPESA)', () => {
      expect(component.categoriesByType()).toEqual([despesaCategory]);
    });

    it('setType() troca o filtro e limpa a categoria selecionada', () => {
      component.recurringForm.categoryId().value.set(despesaCategory.id);
      component.setType('RECEITA');
      expect(component.categoriesByType()).toEqual([receitaCategory]);
      expect(component.recurringForm.categoryId().value()).toBe('');
    });
  });

  describe('formValid()', () => {
    it('é inválido com o form em branco (estado inicial)', () => {
      expect(component.formValid()).toBeFalse();
    });

    it('é válido com todos os campos obrigatórios preenchidos', () => {
      component.recurringForm.description().value.set('Aluguel');
      component.recurringForm.categoryId().value.set(despesaCategory.id);
      component.recurringForm.defaultAmount().value.set(1500);
      expect(component.formValid()).toBeTrue();
    });

    it('é inválido com valor <= 0', () => {
      component.recurringForm.description().value.set('Aluguel');
      component.recurringForm.categoryId().value.set(despesaCategory.id);
      component.recurringForm.defaultAmount().value.set(0);
      expect(component.formValid()).toBeFalse();
    });
  });

  describe('openEdit() / openCreate()', () => {
    it('openEdit() carrega os dados do recorrente no form e marca editingId', () => {
      component.openEdit(recurring({ id: '42', description: 'Internet', defaultAmount: 120 }));

      expect(component.editingId()).toBe('42');
      expect(component.showForm()).toBeTrue();
      expect(component.recurringForm.description().value()).toBe('Internet');
      expect(component.recurringForm.defaultAmount().value()).toBe(120);
    });

    it('openCreate() limpa o form e o editingId', () => {
      component.openEdit(recurring({ id: '42' }));
      component.openCreate();

      expect(component.editingId()).toBeNull();
      expect(component.recurringForm.description().value()).toBe('');
    });
  });

  describe('dueDay', () => {
    it('openEdit() carrega o dueDay do recorrente quando presente', () => {
      component.openEdit(recurring({ id: '42', dueDay: 15 }));
      expect(component.recurringForm.dueDay().value()).toBe(15);
    });

    it('openEdit() carrega null quando o recorrente não tem dueDay', () => {
      component.openEdit(recurring({ id: '42', dueDay: null }));
      expect(component.recurringForm.dueDay().value()).toBeNull();
    });

    it('openCreate() reseta o dueDay para null', () => {
      component.openEdit(recurring({ id: '42', dueDay: 15 }));
      component.openCreate();
      expect(component.recurringForm.dueDay().value()).toBeNull();
    });

    it('rejeita valor fora de 1-31', () => {
      component.recurringForm.description().value.set('Aluguel');
      component.recurringForm.categoryId().value.set(despesaCategory.id);
      component.recurringForm.defaultAmount().value.set(1500);
      component.recurringForm.dueDay().value.set(32);
      expect(component.formValid()).toBeFalse();

      component.recurringForm.dueDay().value.set(0);
      expect(component.formValid()).toBeFalse();

      component.recurringForm.dueDay().value.set(15);
      expect(component.formValid()).toBeTrue();
    });

    it('save() envia o dueDay no payload', () => {
      component.recurringForm.description().value.set('Aluguel');
      component.recurringForm.categoryId().value.set(despesaCategory.id);
      component.recurringForm.defaultAmount().value.set(1500);
      component.recurringForm.dueDay().value.set(5);

      component.save();

      const req = httpMock.expectOne('/api/recurring');
      expect(req.request.body.dueDay).toBe(5);
      req.flush(recurring({ dueDay: 5 }));
    });
  });

  describe('na tela', () => {
    const page = (): HTMLElement => fixture.nativeElement;
    const text = () => page().textContent!.replace(/\s+/g, ' ');
    const names = () =>
      [...page().querySelectorAll('.list-name')].map((n) => n.textContent!.trim());
    const dialog = () => page().querySelector<HTMLDialogElement>('dialog[open]');

    function button(label: string, root: ParentNode = page()): HTMLButtonElement {
      return [...root.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!;
    }

    // dentro da zona, como no app: fora dela, um efeito da tela pediria outro tick no meio deste
    async function settle(): Promise<void> {
      const tick = () => TestBed.inject(NgZone).run(() => TestBed.tick());
      tick();
      await fixture.whenStable();
      tick();
    }

    async function start(list: RecurringTransaction[]): Promise<void> {
      fixture.detectChanges();
      httpMock.expectOne('/api/recurring').flush(list);
      httpMock.expectOne('/api/categories').flush([despesaCategory, receitaCategory]);
      await settle();
    }

    beforeEach(() => document.body.appendChild(fixture.nativeElement));
    afterEach(() => page().remove());

    it('diz quanto entra e quanto sai todo mês, contando só os ativos', async () => {
      await start([
        recurring({ id: '1', defaultAmount: 1500 }),
        recurring({ id: '2', defaultAmount: 200.5 }),
        recurring({ id: '3', defaultAmount: 900, active: false }),
        recurring({ id: '4', type: 'RECEITA', category: receitaCategory, defaultAmount: 6200 }),
      ]);
      expect(text()).toContain('Todo mês entram R$ 6.200,00 e saem R$ 1.700,50.');
    });

    it('não fala em entrada quando só há despesas', async () => {
      await start([recurring({ defaultAmount: 1500 })]);
      expect(text()).toContain('Todo mês saem R$ 1.500,00.');
      expect(text()).not.toContain('entram');
    });

    it('começa pelo dia do vencimento, com os sem dia no fim', async () => {
      await start([
        recurring({ id: '1', description: 'Sem dia', dueDay: null }),
        recurring({ id: '2', description: 'Dia vinte', dueDay: 20 }),
        recurring({ id: '3', description: 'Dia cinco', dueDay: 5 }),
        recurring({ id: '4', description: 'Cinco também', dueDay: 5 }),
      ]);
      expect(names()).toEqual(['Cinco também', 'Dia cinco', 'Dia vinte', 'Sem dia']);
      expect(text()).toContain('Todo dia 5');
      expect(text()).toContain('Sem dia definido');

      component.setSort('dueDay');
      await settle();
      expect(names()).toEqual(['Dia vinte', 'Cinco também', 'Dia cinco', 'Sem dia']);
    });

    it('mostra erro com nova tentativa, e não lista vazia, quando a carga falha', async () => {
      fixture.detectChanges();
      httpMock.expectOne('/api/recurring').flush('erro', { status: 500, statusText: 'Erro' });
      await settle();

      expect(page().querySelector('[role="alert"]')).not.toBeNull();
      expect(text()).not.toContain('Nenhum recorrente');

      button('Tentar de novo').click();
      httpMock.expectOne('/api/recurring').flush([recurring({})]);
      await settle();
      expect(page().querySelector('[role="alert"]')).toBeNull();
      expect(names()).toEqual(['Aluguel']);
    });

    it('separa lista vazia de filtro sem resultado', async () => {
      await start([recurring({ active: true })]);
      component.setFilter('INATIVOS');
      await settle();
      expect(text()).toContain('Nenhum recorrente com esses filtros');
    });

    it('salvar vazio não envia nada, mostra os erros e foca a descrição', async () => {
      await start([]);
      component.openCreate();
      await settle();
      button('Criar recorrente', dialog()!).click();
      await settle();

      httpMock.expectNone((r) => r.method === 'POST');
      expect(text()).toContain('Descrição obrigatória');
      expect(text()).toContain('Categoria obrigatória');
      expect(text()).toContain('Valor obrigatório');
      expect((document.activeElement as HTMLElement).id).toBe('recurring-description');
    });

    it('abrir de novo não mostra os erros da vez anterior', async () => {
      await start([]);
      component.openCreate();
      await settle();
      component.save();
      await settle();
      expect(text()).toContain('Descrição obrigatória');
      component.closeForm();
      await settle();
      component.openCreate();
      await settle();
      expect(text()).not.toContain('Descrição obrigatória');
    });

    it('falha ao gravar aparece dentro da janela e some na nova tentativa', async () => {
      await start([]);
      component.openEdit(recurring({ id: '42' }));
      component.save();
      httpMock
        .expectOne((r) => r.method === 'PUT')
        .flush('erro', { status: 500, statusText: 'Erro' });
      await settle();
      // o aviso comum fica atrás da janela modal
      expect(dialog()!.querySelector('[role="alert"]')!.textContent).toContain(
        'Não foi possível salvar',
      );

      component.save();
      await settle();
      expect(dialog()!.querySelector('[role="alert"]')).toBeNull();
    });

    it('diz quantos aparecem quando há busca ou outra situação, e nada na abertura', async () => {
      const status = () =>
        page().querySelector('.rec-result')!.textContent!.replace(/\s+/g, ' ').trim();
      await start([
        recurring({ id: '1', description: 'Aluguel' }),
        recurring({ id: '2', description: 'Internet' }),
        recurring({ id: '3', description: 'Antigo', active: false }),
      ]);
      expect(status()).toBe('');
      component.searchText.set('alu');
      await settle();
      expect(status()).toBe('Mostrando 1 de 3.');
      component.searchText.set('nada');
      await settle();
      expect(status()).toBe('Mostrando 0 de 3.');
    });

    it('clicar fora da janela não a fecha nem perde o que foi digitado', async () => {
      await start([]);
      component.openCreate();
      component.recurringForm.description().value.set('Seguro');
      await settle();
      dialog()!.click();
      await settle();
      expect(dialog()).not.toBeNull();
      expect(component.recurringForm.description().value()).toBe('Seguro');
    });

    it('fechar pelo navegador, com Esc, também fecha o formulário', async () => {
      await start([]);
      component.openCreate();
      await settle();
      const open = dialog()!;
      const closed = new Promise((resolve) => open.addEventListener('close', resolve));
      open.close();
      await closed;
      expect(component.showForm()).toBeFalse();
    });

    it('Esc só é bloqueado com a gravação em andamento, e um segundo envio é ignorado', async () => {
      await start([]);
      component.openEdit(recurring({ id: '42' }));
      await settle();
      const idle = new Event('cancel', { cancelable: true });
      dialog()!.dispatchEvent(idle);
      expect(idle.defaultPrevented).toBeFalse();

      component.save();
      component.save();
      httpMock.expectOne((r) => r.method === 'PUT');

      const cancel = new Event('cancel', { cancelable: true });
      dialog()!.dispatchEvent(cancel);
      expect(cancel.defaultPrevented).toBeTrue();
    });

    it('recarrega depois de salvar sem trocar a lista pelo carregamento', async () => {
      await start([recurring({})]);
      component.openEdit(recurring({}));
      component.save();
      httpMock.expectOne((r) => r.method === 'PUT').flush(recurring({}));
      await settle();
      expect(names()).toEqual(['Aluguel']);
      httpMock.expectOne('/api/recurring').flush([recurring({ description: 'Aluguel novo' })]);
      await settle();
      expect(names()).toEqual(['Aluguel novo']);
    });

    it('avisa que desativar não tem volta e só envia depois de confirmar', async () => {
      await start([recurring({ id: '7', description: 'Academia' })]);
      button('Desativar').click();
      await settle();
      expect(dialog()!.textContent).toContain('Academia');
      expect(dialog()!.textContent).toContain('Ainda não dá para reativar');
      httpMock.expectNone((r) => r.method === 'DELETE');

      button('Desativar', dialog()!).click();
      httpMock.expectOne((r) => r.method === 'DELETE' && r.url === '/api/recurring/7').flush(null);
      httpMock.expectOne('/api/recurring').flush([]);
      await settle();
      expect(dialog()).toBeNull();
      // a linha focada sumiu da lista: o foco não pode cair no começo da página
      expect(document.activeElement!.tagName).toBe('H1');
    });

    it('não oferece desativar o que já está inativo', async () => {
      await start([recurring({ active: false })]);
      component.setFilter('TODOS');
      await settle();
      expect(button('Desativar')).toBeUndefined();
      expect(text()).toContain('inativo');
    });
  });

  it('clicar no tipo já escolhido não apaga a categoria', () => {
    component.recurringForm.categoryId().value.set(despesaCategory.id);
    component.setType('DESPESA');
    expect(component.recurringForm.categoryId().value()).toBe(despesaCategory.id);
  });

  it('recusa descrição só com espaços, como o backend', () => {
    component.recurringForm.description().value.set('   ');
    expect(component.recurringForm.description().valid()).toBeFalse();
  });

  it('recusa dia do vencimento quebrado', () => {
    component.recurringForm.dueDay().value.set(5.5);
    expect(component.recurringForm.dueDay().valid()).toBeFalse();
  });
});
