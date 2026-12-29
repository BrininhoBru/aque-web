import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GoalsComponent } from './goals.component';
import { Asset, Goal } from '../../core/models';
import { errorInterceptor } from '../../core/http/error.interceptor';
import { ToastService } from '../../shared/services/toast.service';
import { SECONDARY_NAV } from '../../layout/nav-items';

function goal(overrides: Partial<Goal>): Goal {
  return {
    id: 'g-1',
    name: 'CAIXINHA FICTICIA',
    targetAmount: 4000,
    targetDate: null,
    savedAmount: 1500,
    remainingAmount: 2500,
    monthlyAmount: null,
    completedAt: null,
    ...overrides,
  };
}

function asset(overrides: Partial<Asset>): Asset {
  return {
    id: 'a-1',
    name: 'CDB FICTICIO',
    type: 'RENDA_FIXA',
    currentValue: 1000,
    source: 'PLUGGY',
    institution: 'BANCO FICTICIO',
    subtype: null,
    quantity: null,
    purchaseDate: '2026-03-10',
    valueDate: null,
    person: null,
    goalStatus: 'PENDING',
    goalId: null,
    ...overrides,
  };
}

const untargeted = goal({
  id: 'r',
  name: 'Reserva',
  targetAmount: null,
  remainingAmount: null,
});
const paint = goal({ id: 'p', name: 'Pintar' });
const videogame = goal({ id: 'c', name: 'Videogame' });

describe('GoalsComponent', () => {
  let fixture: ComponentFixture<GoalsComponent>;
  let http: HttpTestingController;

  function text(): string {
    fixture.detectChanges();
    return (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
  }

  function query<T extends HTMLElement>(selector: string): T {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(selector) as T;
  }

  function button(label: string): HTMLButtonElement {
    return query<HTMLButtonElement>(`button[aria-label="${label}"]`);
  }

  function cards(): string[] {
    fixture.detectChanges();
    const items = fixture.nativeElement.querySelectorAll('[data-goal]') as NodeListOf<HTMLElement>;
    return [...items].map((el) => el.textContent!.replace(/\s+/g, ' ').trim());
  }

  function type(selector: string, value: string): void {
    const input = query<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function formDialog(): HTMLDialogElement {
    return query<HTMLDialogElement>('[data-form-dialog]');
  }

  function load(goals: Goal[]): void {
    http.expectOne('/api/goals').flush(goals);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GoalsComponent],
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalsComponent);
    http = TestBed.inject(HttpTestingController);
    // no documento: showModal e foco só funcionam em elemento conectado
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    fixture.nativeElement.remove();
  });

  it('deve ter Metas na navegação logo após Patrimônio', () => {
    load([]);
    const paths = SECONDARY_NAV.map((i) => i.path);

    expect(paths[paths.indexOf('/assets') + 1]).toBe('/goals');
  });

  it('deve explicar o primeiro passo e oferecer criar quando não há caixinhas', () => {
    load([]);

    expect(text()).toContain('Nenhuma caixinha ainda');
    expect(text()).toContain('Crie a primeira para dar um destino ao que você guarda.');
    query<HTMLButtonElement>('[data-create-first]').click();
    expect(formDialog().matches(':modal')).toBeTrue();
  });

  it('não deve afirmar que não há caixinhas quando a carga falha', () => {
    http.expectOne('/api/goals').flush({}, { status: 500, statusText: 'Erro' });

    expect(text()).not.toContain('Nenhuma caixinha ainda');
    query<HTMLButtonElement>('[data-retry]').click();
    load([paint]);
    expect(cards().length).toBe(1);
  });

  it('deve mostrar alvo, quanto falta e valor por mês', () => {
    load([goal({ name: 'Pintar', targetDate: '2999-06-30', monthlyAmount: 416.67 })]);

    const [card] = cards();
    expect(card).toContain('Pintar');
    expect(card).toContain('4.000,00');
    expect(card).toContain('2.500,00');
    expect(card).toContain('416,67');
    expect(card).toContain('30/06/2999');
    expect(card).not.toContain('Prazo vencido');
  });

  it('deve sinalizar prazo vencido', () => {
    load([goal({ targetDate: '2000-01-31' })]);

    expect(cards()[0]).toContain('Prazo vencido');
  });

  it('não deve sinalizar prazo vencido em meta já alcançada', () => {
    load([goal({ targetDate: '2000-01-31', remainingAmount: 0 })]);

    expect(cards()[0]).not.toContain('Prazo vencido');
  });

  it('deve listar as sem valor alvo primeiro, sem número de prioridade e sem barra', () => {
    load([paint, untargeted, videogame, goal({ id: 'x', completedAt: '2026-10-15' })]);

    const list = cards();
    expect(list.length).toBe(3);
    expect(list[0]).toMatch(/^Reserva/);
    expect(list[1]).toMatch(/^1\. Pintar/);
    expect(list[2]).toMatch(/^2\. Videogame/);
    expect(fixture.nativeElement.querySelectorAll('[data-goal] progress').length).toBe(2);
    expect(query('[data-goal]:first-child progress')).toBeNull();
  });

  it('deve mostrar o percentual arredondado para baixo em uma barra com nome', () => {
    load([goal({ name: 'Pintar', targetAmount: 3000, savedAmount: 2999.99 })]);

    const bar = query<HTMLProgressElement>('progress');
    expect(bar.value).toBe(99);
    expect(bar.max).toBe(100);
    expect(bar.getAttribute('aria-label')).toBe('Progresso de Pintar');
    expect(cards()[0]).toContain('99%');
  });

  it('não deve perder um ponto percentual por erro de ponto flutuante', () => {
    load([goal({ targetAmount: 100, savedAmount: 57 })]);

    expect(query<HTMLProgressElement>('progress').value).toBe(57);
  });

  it('deve limitar o percentual a 100%', () => {
    load([goal({ targetAmount: 1000, savedAmount: 2500, remainingAmount: 0 })]);

    expect(query<HTMLProgressElement>('progress').value).toBe(100);
    expect(cards()[0]).toContain('100%');
  });

  it('não deve salvar sem nome', () => {
    load([]);
    query<HTMLButtonElement>('[data-new]').click();

    type('#goal-name', '   ');
    expect(query<HTMLButtonElement>('[data-save]').disabled).toBeTrue();
  });

  it('deve tratar valor alvo 0,00 como sem valor alvo', () => {
    load([paint]);
    button('Editar Pintar').click();
    // apagar um dígito com a máscara deixa 0,00, não o campo vazio
    type('[data-form-dialog] app-currency-input input', '0,0');
    const save = query<HTMLButtonElement>('[data-save]');

    expect(query<HTMLInputElement>('[data-form-dialog] app-currency-input input').value).toBe(
      '0,00',
    );
    expect(save.disabled).toBeFalse();
    save.click();
    const req = http.expectOne('/api/goals/p');
    expect(req.request.body.targetAmount).toBeNull();
    req.flush(paint);
    load([paint]);
  });

  it('deve criar sem valor nem data, enviando null', () => {
    load([]);
    query<HTMLButtonElement>('[data-new]').click();
    type('#goal-name', 'Reserva');
    query<HTMLButtonElement>('[data-save]').click();

    const req = http.expectOne('/api/goals');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Reserva', targetAmount: null, targetDate: null });
    req.flush(untargeted);
    load([untargeted]);

    expect(formDialog().open).toBeFalse();
    expect(cards().length).toBe(1);
  });

  it('deve editar partindo dos dados atuais', () => {
    load([goal({ id: 'p', name: 'Pintar', targetDate: '2999-06-30' })]);
    button('Editar Pintar').click();

    expect(query<HTMLInputElement>('#goal-name').value).toBe('Pintar');
    expect(query<HTMLInputElement>('#goal-date').value).toBe('2999-06-30');
    type('[data-form-dialog] app-currency-input input', '');
    type('#goal-date', '2999-12-31');
    query<HTMLButtonElement>('[data-save]').click();

    const req = http.expectOne('/api/goals/p');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      name: 'Pintar',
      targetAmount: null,
      targetDate: '2999-12-31',
    });
    req.flush(paint);
    load([paint]);
  });

  it('deve salvar a nova prioridade com todas as ativas e manter o foco', async () => {
    load([untargeted, paint, videogame]);
    const up = button('Subir Videogame');
    up.focus();
    up.click();

    const req = http.expectOne('/api/goals/order');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ goalIds: ['r', 'c', 'p'] });
    req.flush(null);
    load([untargeted, videogame, paint]);
    await fixture.whenStable();

    expect(cards()[1]).toMatch(/^1\. Videogame/);
    expect(document.activeElement).toBe(button('Subir Videogame'));
  });

  it('deve descer uma caixinha', () => {
    load([paint, videogame]);
    button('Descer Pintar').click();

    const req = http.expectOne('/api/goals/order');
    expect(req.request.body).toEqual({ goalIds: ['c', 'p'] });
    req.flush(null);
    load([videogame, paint]);
  });

  it('não deve mover além das pontas nem entre com e sem valor alvo', () => {
    load([untargeted, paint]);

    for (const label of ['Subir Reserva', 'Descer Reserva', 'Subir Pintar', 'Descer Pintar']) {
      expect(button(label).getAttribute('aria-disabled')).withContext(label).toBe('true');
      button(label).click();
    }
    http.expectNone('/api/goals/order');
  });

  it('deve buscar de novo quando o backend recusa a nova ordem', () => {
    load([paint, videogame]);
    button('Descer Pintar').click();
    http.expectOne('/api/goals/order').flush({}, { status: 400, statusText: 'Erro' });
    load([paint, videogame]);

    expect(cards()[0]).toMatch(/^1\. Pintar/);
  });

  it('deve cancelar a carga anterior para a resposta velha não sobrescrever a nova', () => {
    load([paint, videogame]);
    button('Descer Pintar').click();
    http.expectOne('/api/goals/order').flush(null);
    const stale = http.expectOne('/api/goals');
    button('Subir Pintar').click();
    http.expectOne('/api/goals/order').flush(null);

    expect(stale.cancelled).toBeTrue();
    load([paint, videogame]);
  });

  for (const outcome of ['sucesso', 'erro']) {
    it(`não deve mexer no novo formulário quando a resposta antiga chega com ${outcome}`, () => {
      load([paint]);
      button('Editar Pintar').click();
      query<HTMLButtonElement>('[data-save]').click();
      const req = http.expectOne('/api/goals/p');
      formDialog().close(); // Cancelar, ✕ ou Esc
      query<HTMLButtonElement>('[data-new]').click();
      type('#goal-name', 'Viagem');

      if (outcome === 'sucesso') {
        req.flush(paint);
        load([paint]);
      } else {
        req.flush({}, { status: 500, statusText: 'Erro' });
      }

      expect(formDialog().open).toBeTrue();
      expect(query<HTMLInputElement>('#goal-name').value).toBe('Viagem');
      expect(query<HTMLButtonElement>('[data-save]').disabled).toBeFalse();
    });
  }

  it('não deve fechar a confirmação de outra caixinha quando a exclusão antiga termina', async () => {
    load([paint, videogame]);
    button('Excluir Pintar').click();
    query<HTMLButtonElement>('[data-confirm-delete]').click();
    const req = http.expectOne('/api/goals/p');
    const dialog = query<HTMLDialogElement>('[data-delete-dialog]');
    dialog.close();
    await new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));
    button('Excluir Videogame').click();

    req.flush(null);
    load([videogame]);

    expect(dialog.open).toBeTrue();
    expect(text()).toContain('Excluir Videogame?');
  });

  it('deve levar o foco para Nova caixinha depois de criar a primeira', async () => {
    load([]);
    const first = query<HTMLButtonElement>('[data-create-first]');
    first.focus();
    first.click();
    type('#goal-name', 'Reserva');
    query<HTMLButtonElement>('[data-save]').click();
    http.expectOne('/api/goals').flush(untargeted);
    load([untargeted]);
    await fixture.whenStable();

    expect(document.activeElement).toBe(query('[data-new]'));
  });

  it('deve manter o foco em Editar quando o cartão muda de grupo', async () => {
    load([videogame, paint]);
    const edit = button('Editar Pintar');
    edit.focus();
    edit.click();
    type('[data-form-dialog] app-currency-input input', '');
    query<HTMLButtonElement>('[data-save]').click();
    http.expectOne('/api/goals/p').flush(paint);
    load([{ ...paint, targetAmount: null, remainingAmount: null }, videogame]);
    await fixture.whenStable();

    expect(document.activeElement).toBe(button('Editar Pintar'));
  });

  it('deve manter o digitado e liberar o botão quando salvar falha', () => {
    load([]);
    query<HTMLButtonElement>('[data-new]').click();
    type('#goal-name', 'Viagem');
    query<HTMLButtonElement>('[data-save]').click();
    http.expectOne('/api/goals').flush({}, { status: 500, statusText: 'Erro' });

    expect(formDialog().open).toBeTrue();
    expect(query<HTMLInputElement>('#goal-name').value).toBe('Viagem');
    expect(query<HTMLButtonElement>('[data-save]').disabled).toBeFalse();
  });

  it('deve liberar a exclusão de novo quando excluir falha', async () => {
    load([paint]);
    button('Excluir Pintar').click();
    query<HTMLButtonElement>('[data-confirm-delete]').click();
    http.expectOne('/api/goals/p').flush({}, { status: 500, statusText: 'Erro' });
    load([paint]);
    await new Promise((resolve) => setTimeout(resolve));
    button('Excluir Pintar').click();

    expect(query<HTMLButtonElement>('[data-confirm-delete]').disabled).toBeFalse();
  });

  describe('escolher investimentos', () => {
    const here = asset({ id: 'aqui', name: 'CDB A', goalStatus: 'LINKED', goalId: 'p' });
    const elsewhere = asset({ id: 'outra', name: 'CDB B', goalStatus: 'LINKED', goalId: 'c' });
    const fresh = asset({ id: 'novo', name: 'CDB C', currentValue: 1234.5 });
    const manual = asset({
      id: 'manual',
      name: 'COFRE MANUAL',
      source: 'MANUAL',
      institution: null,
      purchaseDate: null,
      goalStatus: 'DISMISSED',
    });
    const all = [here, elsewhere, fresh, manual];

    function picker(): HTMLDialogElement {
      return query<HTMLDialogElement>('[data-picker-dialog]');
    }

    function row(id: string): string {
      return query(`[data-asset="${id}"]`).textContent!.replace(/\s+/g, ' ').trim();
    }

    function checkbox(id: string): HTMLInputElement {
      return query<HTMLInputElement>(`[data-asset="${id}"] input[type="checkbox"]`);
    }

    function flushAssets(assets: Asset[] = all): void {
      http.expectOne('/api/assets').flush(assets);
      fixture.detectChanges();
    }

    function open(name = 'Pintar', assets: Asset[] = all): void {
      button(`Escolher investimentos de ${name}`).click();
      flushAssets(assets);
    }

    function save(): HTMLButtonElement {
      return query<HTMLButtonElement>('[data-save-assets]');
    }

    function expectLink() {
      return http.expectOne('/api/assets/goal');
    }

    beforeEach(() => load([paint, videogame]));

    it('deve listar todos os ativos com seus dados e a caixinha atual', () => {
      open();

      expect(picker().matches(':modal')).toBeTrue();
      expect(row('aqui')).toContain('CDB A');
      expect(row('aqui')).toContain('BANCO FICTICIO');
      expect(row('aqui')).toContain('10/03/2026');
      expect(row('aqui')).toContain('1.000,00');
      expect(row('aqui')).toContain('Em Pintar');
      expect(row('outra')).toContain('Em Videogame');
      expect(row('novo')).toContain('1.234,50');
      expect(row('novo')).toContain('Sem caixinha');
      expect(row('manual')).toContain('Não é de caixinha');
      expect(all.map((a) => checkbox(a.id).checked)).toEqual([true, false, false, false]);
    });

    it('deve nomear cada checkbox com os dados do ativo', () => {
      open();

      expect(checkbox('outra').labels![0].textContent).toContain('CDB B');
      expect(checkbox('outra').labels![0].textContent).toContain('Em Videogame');
    });

    it('deve buscar a lista de novo a cada abertura', () => {
      open();
      picker().close();
      open('Pintar', [asset({ id: 'id-novo' })]);

      expect(query('[data-asset="aqui"]')).toBeNull();
      expect(query('[data-asset="id-novo"]')).not.toBeNull();
    });

    it('deve dizer que não há investimentos quando a lista vem vazia', () => {
      open('Pintar', []);

      expect(text()).toContain('Nenhum investimento cadastrado');
      expect(text()).not.toContain('Não foi possível carregar os investimentos');
    });

    it('deve separar erro de carga de lista vazia e permitir tentar de novo', () => {
      button('Escolher investimentos de Pintar').click();
      http.expectOne('/api/assets').flush({}, { status: 500, statusText: 'Erro' });

      expect(text()).toContain('Não foi possível carregar os investimentos');
      expect(text()).not.toContain('Nenhum investimento cadastrado');
      const retry = query<HTMLButtonElement>('[data-retry-assets]');
      retry.focus();
      retry.click();
      // o botão some: o foco continua dentro do diálogo
      fixture.detectChanges();
      expect(picker().contains(document.activeElement)).toBeTrue();
      flushAssets();
      expect(query('[data-asset="aqui"]')).not.toBeNull();
    });

    it('não deve gerar requisição sem mudança', () => {
      open();
      checkbox('novo').click();
      checkbox('novo').click();
      save().click();

      expect(picker().open).toBeFalse();
      http.expectNone('/api/assets/goal');
    });

    it('deve ligar vários de uma vez, trocar de caixinha, retirar e atualizar o cartão', () => {
      open();
      checkbox('aqui').click();
      checkbox('outra').click();
      checkbox('novo').click();
      save().click();

      const link = expectLink();
      expect(link.request.method).toBe('PUT');
      expect(link.request.body).toEqual({ assetIds: ['outra', 'novo'], goalId: 'p' });
      link.flush(null);
      const remove = expectLink();
      expect(remove.request.body).toEqual({ assetIds: ['aqui'], goalId: null });
      remove.flush(null);
      load([
        { ...paint, savedAmount: 2234.5, remainingAmount: 1765.5, monthlyAmount: 294.25 },
        videogame,
      ]);

      expect(picker().open).toBeFalse();
      expect(cards()[0]).toContain('2.234,50');
      expect(cards()[0]).toContain('1.765,50');
      expect(cards()[0]).toContain('294,25');
      expect(query<HTMLProgressElement>('[data-goal] progress').value).toBe(55);
    });

    it('deve enviar só a retirada quando nada novo foi marcado', () => {
      open();
      checkbox('aqui').click();
      save().click();

      const remove = expectLink();
      expect(remove.request.body).toEqual({ assetIds: ['aqui'], goalId: null });
      remove.flush(null);
      load([paint, videogame]);
    });

    it('deve devolver o foco ao botão que abriu depois de salvar', async () => {
      const opener = button('Escolher investimentos de Pintar');
      opener.focus();
      open();
      checkbox('novo').click();
      save().focus();
      save().click();
      // desabilitar o botão focado jogaria o foco no body
      fixture.detectChanges();
      expect(document.activeElement).toBe(save());
      save().click();
      expectLink().flush(null);
      load([paint, videogame]);
      await fixture.whenStable();

      expect(document.activeElement).toBe(opener);
    });

    it('deve mostrar a mensagem uma vez e recarregar quando a lista ficou velha', () => {
      open();
      checkbox('novo').click();
      save().click();
      expectLink().flush(
        { message: 'Atualize a página' },
        { status: 404, statusText: 'Not Found' },
      );

      load([paint, videogame]);
      flushAssets([asset({ id: 'id-novo' })]);
      expect(
        TestBed.inject(ToastService)
          .toasts()
          .map((t) => t.message),
      ).toEqual(['Atualize a página']);
      expect(picker().open).toBeTrue();
      expect(checkbox('id-novo').checked).toBeFalse();
    });

    it('deve mostrar o que o backend tem quando a segunda chamada falha', () => {
      open();
      checkbox('aqui').click();
      checkbox('novo').click();
      save().click();
      expectLink().flush(null);
      expectLink().flush({}, { status: 500, statusText: 'Erro' });

      load([paint, videogame]);
      flushAssets([here, { ...fresh, goalStatus: 'LINKED', goalId: 'p' }]);
      expect(checkbox('aqui').checked).toBeTrue();
      expect(checkbox('novo').checked).toBeTrue();
      expect(save().getAttribute('aria-disabled')).toBe('false');
    });

    for (const outcome of ['sucesso', 'erro']) {
      it(`não deve mexer no seletor aberto depois quando a resposta antiga chega com ${outcome}`, () => {
        open();
        checkbox('novo').click();
        save().click();
        const old = expectLink();
        picker().close();
        open('Videogame');
        checkbox('manual').click();
        // a marcação precisa chegar à tela antes da resposta antiga
        fixture.detectChanges();

        if (outcome === 'sucesso') {
          old.flush(null);
          load([paint, videogame]);
          // a lista nova pode ter sido lida antes da gravação: busca outra vez
          flushAssets([here, elsewhere, { ...fresh, goalStatus: 'LINKED', goalId: 'p' }, manual]);
          expect(row('novo')).toContain('Em Pintar');
        } else {
          old.flush({}, { status: 500, statusText: 'Erro' });
          load([paint, videogame]);
          flushAssets();
        }

        expect(picker().open).toBeTrue();
        expect(checkbox('manual').checked).toBeTrue();
        expect(save().getAttribute('aria-disabled')).toBe('false');
      });
    }

    it('não deve trazer de volta nem gravar a escolha descartada ao reabrir', () => {
      open();
      checkbox('novo').click();
      fixture.detectChanges();
      picker().close();
      open();

      expect(checkbox('novo').checked).toBeFalse();
      save().click();
      http.expectNone('/api/assets/goal');
    });

    it('não deve mostrar a lista antiga nem deixar salvar antes da nova chegar', () => {
      open();
      picker().close();
      button('Escolher investimentos de Pintar').click();

      expect(query('[data-asset]')).toBeNull();
      expect(save().getAttribute('aria-disabled')).toBe('true');
      flushAssets();
    });

    it('não deve liberar Salvar quando a resposta antiga chega durante a gravação atual', () => {
      open();
      checkbox('novo').click();
      save().click();
      const old = expectLink();
      picker().close();
      open('Videogame');
      checkbox('manual').click();
      save().click();
      const current = expectLink();

      old.flush(null);
      load([paint, videogame]);
      flushAssets();

      expect(save().getAttribute('aria-disabled')).toBe('true');
      save().click();
      http.expectNone('/api/assets/goal');
      current.flush(null);
      load([paint, videogame]);
    });

    it('deve dizer que está em outra caixinha quando ela não está na lista da tela', () => {
      open('Pintar', [asset({ id: 'x', goalStatus: 'LINKED', goalId: 'desconhecida' })]);

      expect(row('x')).toContain('Em outra caixinha');
      expect(row('x')).not.toContain('Sem caixinha');
    });

    it('deve voltar a carregar depois de uma falha ao salvar, sem perder o foco', () => {
      open();
      checkbox('novo').click();
      save().click();
      checkbox('novo').focus();
      expectLink().flush({}, { status: 500, statusText: 'Erro' });

      expect(query('[data-asset]')).toBeNull();
      expect(text()).toContain('Carregando investimentos');
      expect(save().getAttribute('aria-disabled')).toBe('true');
      expect(picker().contains(document.activeElement)).toBeTrue();
      load([paint, videogame]);
      flushAssets();
    });

    it('deve cancelar a lista pedida por uma abertura anterior', () => {
      button('Escolher investimentos de Pintar').click();
      const stale = http.expectOne('/api/assets');
      picker().close();
      open('Videogame');

      expect(stale.cancelled).toBeTrue();
    });
  });

  it('deve excluir só depois de confirmar, avisando que os investimentos ficam', () => {
    load([paint]);
    button('Excluir Pintar').click();

    const dialog = query<HTMLDialogElement>('[data-delete-dialog]');
    expect(dialog.matches(':modal')).toBeTrue();
    expect(text()).toContain('Os investimentos ligados a ela não são apagados');
    http.expectNone('/api/goals/p');

    query<HTMLButtonElement>('[data-confirm-delete]').click();
    const req = http.expectOne('/api/goals/p');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    load([]);

    expect(dialog.open).toBeFalse();
    expect(document.activeElement).toBe(query('[data-new]'));
  });
});
