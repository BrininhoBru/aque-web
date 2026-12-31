import { TestBed, ComponentFixture } from '@angular/core/testing';
import { formatDate } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { GoalsComponent } from './goals.component';
import { Asset, Goal } from '../../core/models';
import { errorInterceptor } from '../../core/http/error.interceptor';
import { MonthYearService } from '../../core/services/month-year.service';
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
  // o mês escolhido fica na sessão do navegador e passaria para o teste seguinte
  afterEach(() => sessionStorage.clear());

  let fixture: ComponentFixture<GoalsComponent>;
  let http: HttpTestingController;
  /** pedido de ativos que o aviso faz ao abrir a tela */
  let notice: TestRequest;

  function text(): string {
    fixture.detectChanges();
    return (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
  }

  function query<T extends HTMLElement>(selector: string): T {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(selector) as T;
  }

  function menu(name: string): HTMLButtonElement {
    return query<HTMLButtonElement>(`button[aria-label="Mais ações de ${name}"]`);
  }

  /** o que não está à vista na caixinha é procurado em "Mais ações" */
  function button(label: string): HTMLButtonElement {
    const selector = `button[aria-label="${label}"]`;
    const trigger = menu(label.slice(label.indexOf(' ') + 1));
    if (!query(selector) && trigger?.getAttribute('aria-expanded') === 'false') trigger.click();
    return query<HTMLButtonElement>(selector);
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
        provideRouter([]),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GoalsComponent);
    http = TestBed.inject(HttpTestingController);
    // no documento: showModal e foco só funcionam em elemento conectado
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    notice = http.expectOne('/api/assets');
  });

  afterEach(() => {
    // o cartão do mês pede a cada recarga; os testes dele conferem isso um a um
    http.match('/api/goals/availability');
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

  it('deve anunciar a falha da carga e não perder o foco ao tentar de novo', () => {
    const fail = () => http.expectOne('/api/goals').flush({}, { status: 500, statusText: 'Erro' });
    fail();

    expect(query('[role="alert"]').textContent).toContain('As caixinhas não carregaram');
    const retry = query<HTMLButtonElement>('[data-retry]');
    retry.focus();
    retry.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(query('[data-new]'));
    fail();
    expect(query('[role="alert"]')).not.toBeNull();
  });

  it('deve avisar que a lista está velha quando a recarga falha e permitir tentar de novo', () => {
    load([paint, videogame]);
    expect(query('[data-stale]')).toBeNull();
    button('Descer Pintar').click();
    http.expectOne('/api/goals/order').flush(null);
    http.expectOne('/api/goals').flush({}, { status: 500, statusText: 'Erro' });

    const warning = query('[data-stale]');
    expect(warning.querySelector('[role="alert"]')!.textContent).toContain('desatualizada');
    expect(warning.compareDocumentPosition(query('[data-goal]'))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(cards().length).toBe(2);
    const retry = query<HTMLButtonElement>('[data-retry-stale]');
    retry.focus();
    retry.click();
    expect(document.activeElement).toBe(query('[data-new]'));
    load([videogame, paint]);
    expect(query('[data-stale]')).toBeNull();
  });

  for (const [description, overrides, sentence] of [
    ['quanto falta', {}, '37%. Faltam R$ 2.500,00.'],
    [
      'quanto guardar por mês até a data',
      { targetDate: '2999-06-30', monthlyAmount: 416.67 },
      '37%. Faltam R$ 2.500,00. Guardando R$ 416,67 por mês, chega lá até 30/06/2999.',
    ],
    [
      'que o prazo venceu',
      { targetDate: '2000-01-31' },
      '37%. Faltam R$ 2.500,00. O prazo venceu em 31/01/2000.',
    ],
    ['que alcançou', { savedAmount: 4000, remainingAmount: 0 }, 'Valor alcançado.'],
    [
      'quanto passou do valor',
      { savedAmount: 4100.1, remainingAmount: 0 },
      'Valor alcançado, com R$ 100,10 a mais.',
    ],
    ['que não tem valor alvo', { targetAmount: null, remainingAmount: null }, 'Sem valor alvo.'],
    [
      'a data de quem não tem valor alvo',
      { targetAmount: null, remainingAmount: null, targetDate: '2999-06-30' },
      'Sem valor alvo. A data é 30/06/2999.',
    ],
  ] as [string, Partial<Goal>, string][]) {
    it(`deve dizer em frase ${description}`, () => {
      load([goal(overrides)]);
      expect(query('[data-sentence]').textContent!.replace(/\s+/g, ' ').trim()).toBe(sentence);
    });
  }

  it('deve mostrar quanto tem e o valor alvo', () => {
    load([paint, untargeted]);

    expect(cards()[1]).toContain('R$ 1.500,00 de R$ 4.000,00');
    expect(cards()[0]).toContain('R$ 1.500,00');
    expect(cards()[0]).not.toContain('de R$');
  });

  it('deve pintar de vermelho só o prazo vencido', () => {
    load([goal({ targetDate: '2000-01-31' }), videogame]);

    expect(query('[data-goal="g-1"] .due-late').textContent!.trim()).toBe(
      'O prazo venceu em 31/01/2000.',
    );
    expect(query('[data-goal="c"] .due-late')).toBeNull();
  });

  it('deve deixar à vista só escolher investimentos, ou concluir quando alcançou', () => {
    const reached = goal({ id: 'p', name: 'Pintar', savedAmount: 4000, remainingAmount: 0 });
    load([reached, videogame]);
    const visible = (id: string) =>
      [...query(`[data-goal="${id}"]`).querySelectorAll('button')].map((b) =>
        b.getAttribute('aria-label'),
      );
    expect(visible('p')).toEqual(['Concluir Pintar', 'Mais ações de Pintar']);
    expect(visible('c')).toEqual([
      'Escolher investimentos de Videogame',
      'Mais ações de Videogame',
    ]);

    menu('Pintar').click();
    expect(visible('p').slice(2)).toEqual([
      'Editar Pintar',
      'Descer Pintar',
      'Escolher investimentos de Pintar',
      'Excluir Pintar',
    ]);
    menu('Videogame').click();
    expect(visible('c').slice(2)).toEqual([
      'Editar Videogame',
      'Subir Videogame',
      'Concluir Videogame',
      'Excluir Videogame',
    ]);
  });

  it('não deve sinalizar prazo vencido em meta já alcançada', () => {
    load([goal({ targetDate: '2000-01-31', remainingAmount: 0 })]);

    expect(cards()[0]).not.toContain('prazo venceu');
  });

  it('não deve tratar como vencido o prazo que vence hoje', () => {
    load([goal({ targetDate: formatDate(new Date(), 'yyyy-MM-dd', 'en-US') })]);

    expect(cards()[0]).not.toContain('prazo venceu');
  });

  it('deve listar as sem valor alvo primeiro, sem barra, e as outras na ordem de prioridade', () => {
    load([paint, untargeted, videogame, goal({ id: 'x', completedAt: '2026-10-15' })]);

    const list = cards();
    expect(list.length).toBe(3);
    expect(list[0]).toMatch(/^Reserva/);
    expect(list[1]).toMatch(/^Pintar/);
    expect(list[2]).toMatch(/^Videogame/);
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
  });

  it('não deve salvar sem nome', () => {
    load([]);
    query<HTMLButtonElement>('[data-new]').click();

    expect(query('#goal-name-error')).toBeNull();
    type('#goal-name', '   ');
    query<HTMLButtonElement>('[data-save]').click();
    fixture.detectChanges();
    TestBed.tick(); // o foco vem depois do desenho da tela

    http.expectNone((r) => r.method === 'POST');
    expect(query('#goal-name-error').textContent).toContain('Nome obrigatório');
    expect(document.activeElement).toBe(query('#goal-name'));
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
    save.click();
    const req = http.expectOne('/api/goals/p');
    expect(req.request.body.targetAmount).toBeNull();
    req.flush(paint);
    load([paint]);
  });

  it('deve explicar no campo de valor alvo como deixar sem valor', () => {
    load([]);
    query<HTMLButtonElement>('[data-new]').click();

    const input = query<HTMLInputElement>('[data-form-dialog] app-currency-input input');
    const hint = query(`#${input.getAttribute('aria-describedby')}`);
    expect(hint.textContent!.trim()).toBe('0,00 ou vazio: sem valor alvo.');
    // a dica descreve o campo, não entra no nome dele
    expect(input.labels![0].textContent).not.toContain('0,00 ou vazio');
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

  it('deve remover os espaços em volta do nome', () => {
    load([]);
    query<HTMLButtonElement>('[data-new]').click();
    type('#goal-name', '  Reserva  ');
    query<HTMLButtonElement>('[data-save]').click();

    const req = http.expectOne('/api/goals');
    expect(req.request.body.name).toBe('Reserva');
    req.flush(untargeted);
    load([untargeted]);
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
    button('Subir Videogame').focus();
    button('Subir Videogame').click();

    const req = http.expectOne('/api/goals/order');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ goalIds: ['r', 'c', 'p'] });
    req.flush(null);
    load([untargeted, videogame, paint]);
    await fixture.whenStable();

    expect(cards()[1]).toMatch(/^Videogame/);
    expect(document.activeElement).toBe(menu('Videogame'));
  });

  it('não deve puxar o foco de quem foi para outro lugar enquanto movia', async () => {
    load([paint, videogame]);
    const up = button('Subir Videogame');
    up.focus();
    up.click();
    const elsewhere = query<HTMLButtonElement>('[data-new]');
    elsewhere.focus();
    http.expectOne('/api/goals/order').flush(null);
    load([videogame, paint]);
    await fixture.whenStable();

    expect(document.activeElement).toBe(elsewhere);
  });

  it('deve descer uma caixinha', () => {
    load([paint, videogame]);
    button('Descer Pintar').click();

    const req = http.expectOne('/api/goals/order');
    expect(req.request.body).toEqual({ goalIds: ['c', 'p'] });
    req.flush(null);
    load([videogame, paint]);
  });

  it('deve enviar uma ordem só com clique duplo em Descer', () => {
    load([paint, videogame]);
    const down = button('Descer Pintar');
    down.click();
    down.click();

    http.expectOne('/api/goals/order').flush(null);
    load([videogame, paint]);
  });

  it('não deve pedir o livre do mês de novo ao salvar nem ao mover', () => {
    load([paint, videogame]);
    http.expectOne('/api/goals/availability');
    button('Descer Pintar').click();
    http.expectOne('/api/goals/order').flush(null);
    load([videogame, paint]);
    button('Editar Pintar').click();
    query<HTMLButtonElement>('[data-save]').click();
    http.expectOne('/api/goals/p').flush(paint);
    load([videogame, paint]);

    http.expectNone('/api/goals/availability');
  });

  it('não deve mover além das pontas nem entre com e sem valor alvo', () => {
    load([untargeted, paint]);

    for (const label of ['Subir Reserva', 'Descer Reserva', 'Subir Pintar', 'Descer Pintar']) {
      expect(button(label)).withContext(label).toBeNull();
    }
  });

  it('deve buscar de novo quando o backend recusa a nova ordem', () => {
    load([paint, videogame]);
    button('Descer Pintar').click();
    http.expectOne('/api/goals/order').flush({}, { status: 400, statusText: 'Erro' });
    load([paint, videogame]);

    expect(cards()[0]).toMatch(/^Pintar/);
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
      expect(query('[data-save]').getAttribute('aria-disabled')).toBe('false');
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
    http.expectOne('/api/assets').flush([]);

    expect(dialog.open).toBeTrue();
    expect(text()).toContain('Excluir “Videogame”?');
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

  it('deve manter o foco na caixinha quando ela muda de grupo', async () => {
    load([videogame, paint]);
    const edit = button('Editar Pintar');
    edit.focus();
    edit.click();
    type('[data-form-dialog] app-currency-input input', '');
    query<HTMLButtonElement>('[data-save]').click();
    http.expectOne('/api/goals/p').flush(paint);
    load([{ ...paint, targetAmount: null, remainingAmount: null }, videogame]);
    await fixture.whenStable();

    expect(document.activeElement).toBe(menu('Pintar'));
  });

  it('não deve puxar o foco de quem foi para outro lugar enquanto salvava', async () => {
    load([paint, videogame]);
    button('Editar Pintar').click();
    query<HTMLButtonElement>('[data-save]').click();
    http.expectOne('/api/goals/p').flush(paint);
    const elsewhere = menu('Videogame');
    elsewhere.focus();
    load([paint, videogame]);
    await fixture.whenStable();

    expect(document.activeElement).toBe(elsewhere);
  });

  it('deve manter o digitado e liberar o botão quando salvar falha', () => {
    load([]);
    query<HTMLButtonElement>('[data-new]').click();
    type('#goal-name', 'Viagem');
    query<HTMLButtonElement>('[data-save]').click();
    http.expectOne('/api/goals').flush({}, { status: 500, statusText: 'Erro' });

    expect(formDialog().open).toBeTrue();
    expect(query<HTMLInputElement>('#goal-name').value).toBe('Viagem');
    expect(query('[data-save]').getAttribute('aria-disabled')).toBe('false');
    expect(query('[data-form-dialog] [role="alert"]').textContent).toContain(
      'Não foi possível salvar',
    );
    // reabrir não pode trazer o aviso da vez anterior
    formDialog().close();
    query<HTMLButtonElement>('[data-new]').click();
    expect(query('[data-form-dialog] [role="alert"]')).toBeNull();
  });

  for (const status of [404, 409]) {
    it(`deve recarregar a lista e manter o formulário quando a edição recebe ${status}`, async () => {
      load([paint, videogame]);
      const edit = button('Editar Pintar');
      edit.focus();
      edit.click();
      type('#goal-name', 'Pintar a casa');
      query<HTMLButtonElement>('[data-save]').click();
      http.expectOne('/api/goals/p').flush({}, { status, statusText: 'Erro' });
      load([videogame]);
      http.expectOne('/api/assets').flush([]);

      expect(cards().length).toBe(1);
      expect(formDialog().open).toBeTrue();
      expect(query<HTMLInputElement>('#goal-name').value).toBe('Pintar a casa');
      formDialog().close();
      await new Promise((resolve) =>
        formDialog().addEventListener('close', resolve, { once: true }),
      );
      // o botão que abriu o formulário saiu com o cartão
      expect(document.activeElement).toBe(query('[data-new]'));
    });
  }

  it('não deve puxar o foco de quem foi para outro lugar enquanto excluía', async () => {
    load([paint, videogame]);
    button('Excluir Pintar').click();
    query<HTMLButtonElement>('[data-confirm-delete]').click();
    query<HTMLDialogElement>('[data-delete-dialog]').close();
    const elsewhere = menu('Videogame');
    elsewhere.focus();
    http.expectOne('/api/goals/p').flush(null);
    load([videogame]);
    http.expectOne('/api/assets').flush([]);
    await fixture.whenStable();

    expect(document.activeElement).toBe(elsewhere);
  });

  it('deve continuar na janela e dizer que não excluiu quando falha', () => {
    load([paint]);
    button('Excluir Pintar').click();
    query<HTMLButtonElement>('[data-confirm-delete]').click();
    http.expectOne('/api/goals/p').flush({}, { status: 500, statusText: 'Erro' });

    const dialog = query<HTMLDialogElement>('[data-delete-dialog]');
    expect(dialog.open).toBeTrue();
    expect(query('[data-delete-dialog] [role="alert"]').textContent!.trim()).toBe(
      'Não foi possível excluir. Tente de novo.',
    );
    expect(query('[data-confirm-delete]').getAttribute('aria-disabled')).toBe('false');

    dialog.close();
    button('Excluir Pintar').click();
    expect(query('[data-delete-dialog] [role="alert"]')).toBeNull();
  });

  it('deve aplicar os estilos de diálogo, barra e select', () => {
    load([paint]);
    notice.flush([asset({})]);
    const style = (selector: string) => getComputedStyle(query(selector));

    expect(style('[data-goal] progress').appearance).toBe('none');
    expect(style('[data-goal] progress').height).toBe('10px');
    expect(style('[data-notice] select').cursor).toBe('pointer');
    button('Concluir Pintar').click();
    expect(style('[data-complete-dialog]').paddingTop).toBe('0px');
    expect(parseFloat(style('[data-complete-dialog]').width)).toBeLessThanOrEqual(384);
    // margin: auto centraliza o modal
    expect(parseFloat(style('[data-complete-dialog]').marginLeft)).toBeGreaterThan(0);
  });

  describe('nomes longos', () => {
    const long = 'X'.repeat(100);

    function assertFits(selector: string): void {
      const el = query(selector);
      expect(el.scrollWidth).withContext(selector).toBeLessThanOrEqual(el.clientWidth);
    }

    function setWidth(width: string): void {
      fixture.nativeElement.style.display = 'block';
      fixture.nativeElement.style.width = width;
    }

    for (const width of ['360px', '1200px']) {
      it(`não deve deixar o nome estourar os cartões em ${width}`, () => {
        setWidth(width);
        load([goal({ name: long }), goal({ id: 'f', name: long, completedAt: '2026-10-15' })]);
        notice.flush([asset({})]);

        assertFits('[data-goal]');
        assertFits('[data-completed]');
        const card = query('[data-notice]').getBoundingClientRect();
        const select = query('[data-notice] select').getBoundingClientRect();
        expect(select.right).toBeLessThanOrEqual(card.right);
      });
    }

    it('não deve deixar o nome estourar os diálogos', () => {
      load([goal({ name: long, id: 'p' })]);
      for (const [label, dialog] of [
        [`Concluir ${long}`, '[data-complete-dialog]'],
        [`Excluir ${long}`, '[data-delete-dialog]'],
        [`Escolher investimentos de ${long}`, '[data-picker-dialog]'],
      ]) {
        button(label).click();
        if (dialog === '[data-picker-dialog]') {
          http.expectOne('/api/assets').flush([asset({ goalStatus: 'LINKED', goalId: 'p' })]);
        }
        assertFits(dialog);
        query<HTMLDialogElement>(dialog).close();
      }
      notice.flush([]);
    });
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

    // depois de uma gravação o aviso recarrega junto: o primeiro pedido é o dele
    function reload(goals: Goal[], noticeAssets: Asset[] = []): void {
      load(goals);
      let taken = false;
      const [first] = http.match((r) => r.url === '/api/assets' && !taken && (taken = true));
      first.flush(noticeAssets);
      fixture.detectChanges();
    }

    beforeEach(() => {
      load([paint, videogame]);
      notice.flush([]);
    });

    // o reset global de input já zerou a caixa: marcada ou não, ela não aparecia
    it('deve mostrar as caixas de seleção', () => {
      open();

      expect(checkbox('aqui').offsetWidth).toBeGreaterThan(0);
    });

    it('deve listar todos os ativos com seus dados e a caixinha atual', () => {
      open();

      expect(picker().matches(':modal')).toBeTrue();
      expect(row('aqui')).toContain('CDB A');
      expect(row('aqui')).toContain('BANCO FICTICIO');
      expect(row('aqui')).toContain('10/03/2026');
      expect(row('aqui')).toContain('1.000,00');
      expect(row('aqui')).toContain('nesta caixinha');
      expect(row('outra')).toContain('em Videogame');
      expect(row('novo')).toContain('1.234,50');
      expect(row('novo')).toContain('sem caixinha');
      expect(row('manual')).toContain('não é de caixinha');
      expect(all.map((a) => checkbox(a.id).checked)).toEqual([true, false, false, false]);
    });

    it('deve nomear cada checkbox com os dados do ativo', () => {
      open();

      expect(checkbox('outra').labels![0].textContent).toContain('CDB B');
      expect(checkbox('outra').labels![0].textContent).toContain('em Videogame');
    });

    it('deve dizer com quanto a caixinha fica conforme as escolhas', () => {
      open();
      const total = () => query('[data-total]').textContent!.replace(/\s+/g, ' ').trim();
      expect(query('[data-total]').getAttribute('role')).toBe('status');
      expect(total()).toBe('Com estas escolhas, a caixinha fica com R$ 1.000,00.');
      checkbox('novo').click();
      expect(total()).toContain('R$ 2.234,50');
      checkbox('aqui').click();
      expect(total()).toContain('R$ 1.234,50');
      checkbox('novo').click();
      expect(total()).toContain('R$ 0,00');
    });

    it('deve avisar dentro da janela que não salvou e que a lista mostra como está', () => {
      open();
      checkbox('novo').click();
      save().click();
      expectLink().flush({}, { status: 500, statusText: 'Erro' });
      reload([paint, videogame]);
      flushAssets();

      expect(query('[data-picker-dialog] [role="alert"]').textContent).toContain(
        'Não foi possível salvar',
      );
      picker().close();
      open();
      expect(query('[data-picker-dialog] [role="alert"]')).toBeNull();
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
      reload([
        {
          ...paint,
          savedAmount: 2234.5,
          remainingAmount: 1765.5,
          monthlyAmount: 294.25,
          targetDate: '2999-06-30',
        },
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
      reload([paint, videogame]);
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
      reload([paint, videogame]);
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

      reload([paint, videogame]);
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

      reload([paint, videogame]);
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
          reload([paint, videogame]);
          // a lista nova pode ter sido lida antes da gravação: busca outra vez
          flushAssets([here, elsewhere, { ...fresh, goalStatus: 'LINKED', goalId: 'p' }, manual]);
          expect(row('novo')).toContain('em Pintar');
        } else {
          old.flush({}, { status: 500, statusText: 'Erro' });
          reload([paint, videogame]);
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
      reload([paint, videogame]);
      flushAssets();

      expect(save().getAttribute('aria-disabled')).toBe('true');
      save().click();
      http.expectNone('/api/assets/goal');
      current.flush(null);
      reload([paint, videogame]);
    });

    it('deve dizer que está em outra caixinha quando ela não está na lista da tela', () => {
      open('Pintar', [asset({ id: 'x', goalStatus: 'LINKED', goalId: 'desconhecida' })]);

      expect(row('x')).toContain('em outra caixinha');
      expect(row('x')).not.toContain('sem caixinha');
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
      reload([paint, videogame]);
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

  describe('aviso de investimentos novos', () => {
    const first = asset({ id: 'n1', name: 'CDB NOVO A', currentValue: 1234.5 });
    const second = asset({ id: 'n2', name: 'CDB NOVO B', institution: null, purchaseDate: null });
    const third = asset({ id: 'n3', name: 'CDB NOVO C' });
    const linked = asset({ id: 'l', name: 'CDB LIGADO', goalStatus: 'LINKED', goalId: 'p' });
    const dismissed = asset({ id: 'd', name: 'CDB FORA', goalStatus: 'DISMISSED' });

    function flushAssets(assets: Asset[]): void {
      http.expectOne('/api/assets').flush(assets);
      fixture.detectChanges();
    }

    function start(assets: Asset[] = [first, second], goals: Goal[] = [paint, videogame]): void {
      load(goals);
      notice.flush(assets);
      fixture.detectChanges();
    }

    function reload(assets: Asset[], goals: Goal[] = [paint, videogame]): void {
      load(goals);
      flushAssets(assets);
    }

    function rows(): string[] {
      fixture.detectChanges();
      const items = fixture.nativeElement.querySelectorAll('[data-pending]');
      return [...(items as NodeListOf<HTMLElement>)].map((el) => el.dataset['pending']!);
    }

    function select(id: string): HTMLSelectElement {
      return query<HTMLSelectElement>(`[data-pending="${id}"] select`);
    }

    function confirm(id: string): HTMLButtonElement {
      return query<HTMLButtonElement>(`[data-pending="${id}"] [data-confirm]`);
    }

    function notGoal(id: string): HTMLButtonElement {
      return query<HTMLButtonElement>(`[data-pending="${id}"] [data-not-goal]`);
    }

    function choose(id: string, value: string): void {
      const el = select(id);
      el.value = value;
      el.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    }

    function status(): HTMLElement {
      return query('app-pending-assets [role="status"]');
    }

    function announced(): string {
      return status().textContent!.trim();
    }

    function dismissAll(): HTMLButtonElement {
      return query<HTMLButtonElement>('[data-dismiss-all]');
    }

    function dismissDialog(): HTMLDialogElement {
      return query<HTMLDialogElement>('[data-dismiss-dialog]');
    }

    function confirmDismiss(): void {
      query<HTMLButtonElement>('[data-confirm-dismiss]').click();
    }

    function expectLink() {
      return http.expectOne('/api/assets/goal');
    }

    it('não deve aparecer sem ativo pendente', () => {
      start([linked, dismissed]);

      expect(query('[data-notice]')).toBeNull();
      expect(announced()).toBe('');
    });

    it('deve contar no singular e no plural em uma região anunciada', () => {
      // a região já existe antes da resposta, senão o leitor de tela não anuncia
      const region = status();
      expect(region.getAttribute('aria-live')).toBe('polite');
      start([first, linked, dismissed]);

      expect(status()).toBe(region);
      expect(announced()).toBe('1 investimento sem caixinha');
      button('Editar Pintar').click();
      formDialog().close();
      notGoal('n1').click();
      expectLink().flush(null);
      reload([first, second]);
      expect(announced()).toBe('2 investimentos sem caixinha');
      expect(query('[data-notice] h2').textContent!.trim()).toBe('2 investimentos sem caixinha');
    });

    it('deve mostrar os dados de cada item, sem os que não existem', () => {
      start();
      const row = (id: string) =>
        query(`[data-pending="${id}"] p`).textContent!.replace(/\s+/g, ' ').trim();

      expect(rows()).toEqual(['n1', 'n2']);
      expect(query('[data-pending="n1"]').textContent).toContain('CDB NOVO A');
      expect(query('[data-pending="n1"]').textContent).toContain('1.234,50');
      expect(row('n1')).toBe('R$ 1.234,50 · BANCO FICTICIO · compra em 10/03/2026');
      expect(row('n2')).toBe('R$ 1.000,00');
    });

    it('deve nomear e descrever cada escolha, mesmo com nomes iguais', () => {
      start();

      expect(select('n1').getAttribute('aria-label')).toBe('Caixinha de CDB NOVO A');
      expect(confirm('n1').getAttribute('aria-label')).toBe('Confirmar CDB NOVO A');
      for (const el of [select('n1'), confirm('n1')]) {
        const description = document.getElementById(el.getAttribute('aria-describedby')!)!;
        expect(description.textContent).toContain('BANCO FICTICIO');
        expect(description.textContent).toContain('1.234,50');
      }
    });

    it('deve oferecer as caixinhas ativas na ordem da tela', () => {
      start([first], [paint, untargeted, goal({ id: 'x', completedAt: '2026-10-15' })]);

      const options = [...select('n1').options].map((o) => o.textContent!.trim());
      expect(options).toEqual(['Escolha a caixinha', 'Reserva', 'Pintar']);
      expect(select('n1').value).toBe('');
    });

    it('não deve gravar ao mudar o select, só ao confirmar', () => {
      start();
      choose('n1', 'p');
      choose('n1', 'c');
      http.expectNone('/api/assets/goal');
      expect(confirm('n1').getAttribute('aria-disabled')).toBe('false');

      confirm('n1').click();
      const req = expectLink();
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ assetIds: ['n1'], goalId: 'c' });
      req.flush(null);
      reload([second]);
    });

    it('deve pedir a escolha no próprio item quando confirma sem escolher', () => {
      start();
      confirm('n1').click();
      fixture.detectChanges();

      http.expectNone('/api/assets/goal');
      expect(query('[data-pending="n1"] .ledger-error').textContent).toContain(
        'Escolha uma caixinha',
      );
      expect(select('n1').getAttribute('aria-invalid')).toBe('true');
      expect(select('n2').getAttribute('aria-invalid')).toBeNull();
      expect(document.activeElement).toBe(select('n1'));
      choose('n1', 'p');
      expect(query('[data-pending="n1"] .ledger-error')).toBeNull();
    });

    it('deve atualizar o saldo da caixinha e tirar o item ao escolher', () => {
      start();
      choose('n1', 'p');
      confirm('n1').click();
      expectLink().flush(null);
      reload(
        [{ ...first, goalStatus: 'LINKED', goalId: 'p' }, second],
        [{ ...paint, savedAmount: 2734.5 }, videogame],
      );

      expect(rows()).toEqual(['n2']);
      expect(cards()[0]).toContain('2.734,50');
      expect(announced()).toBe('1 investimento sem caixinha');
    });

    it('deve tirar o item com Não é de caixinha sem mudar saldo', () => {
      start();
      const before = cards();
      notGoal('n1').click();
      const req = expectLink();
      expect(req.request.body).toEqual({ assetIds: ['n1'], goalId: null });
      req.flush(null);
      reload([{ ...first, goalStatus: 'DISMISSED' }, second]);

      expect(rows()).toEqual(['n2']);
      expect(cards()).toEqual(before);
    });

    it('deve sumir e ainda anunciar quando o último pendente sai', () => {
      start([first]);
      notGoal('n1').click();
      expectLink().flush(null);
      reload([{ ...first, goalStatus: 'DISMISSED' }]);

      expect(query('[data-notice]')).toBeNull();
      expect(announced()).toBe('Nenhum investimento novo sem caixinha');
    });

    it('deve gravar uma escolha por vez, até a lista nova chegar', () => {
      start();
      choose('n1', 'p');
      choose('n2', 'c');
      confirm('n1').click();
      const req = expectLink();
      confirm('n1').click();
      confirm('n2').click();
      dismissAll().click();
      http.expectNone('/api/assets/goal');
      expect(dismissDialog().open).toBeFalse();

      req.flush(null);
      load([paint, videogame]);
      // gravou, mas a lista na tela ainda é a velha
      confirm('n1').click();
      http.expectNone('/api/assets/goal');
      flushAssets([second]);

      expect(select('n2').value).toBe('c');
      confirm('n2').click();
      expectLink().flush(null);
      reload([]);
    });

    it('deve manter o item e a escolha quando a gravação falha', () => {
      start();
      choose('n1', 'p');
      confirm('n1').click();
      expectLink().flush({}, { status: 500, statusText: 'Erro' });

      expect(rows()).toEqual(['n1', 'n2']);
      reload([first, second]);
      expect(rows()).toEqual(['n1', 'n2']);
      expect(select('n1').value).toBe('p');
      expect(confirm('n1').getAttribute('aria-disabled')).toBe('false');
    });

    it('deve avisar a falha de carga sem derrubar a tela e permitir tentar de novo', () => {
      load([paint]);
      notice.flush({}, { status: 500, statusText: 'Erro' });

      expect(text()).toContain('Não foi possível verificar se há investimentos sem caixinha');
      expect(announced()).toBe('');
      expect(cards().length).toBe(1);
      const retry = query<HTMLButtonElement>('[data-retry-notice]');
      retry.focus();
      retry.click();
      flushAssets([first]);

      expect(text()).not.toContain('Não foi possível verificar');
      expect(rows()).toEqual(['n1']);
      expect(document.activeElement).toBe(select('n1'));
    });

    it('não deve dizer que não há pendentes quando a recarga falha', () => {
      start([first]);
      choose('n1', 'p');
      confirm('n1').click();
      expectLink().flush(null);
      load([paint, videogame]);
      http.expectOne('/api/assets').flush({}, { status: 500, statusText: 'Erro' });

      expect(text()).toContain('Não foi possível verificar se há investimentos sem caixinha');
      expect(announced()).toBe('');
      expect(query('[data-pending]')).toBeNull();
    });

    it('deve cancelar a carga anterior para a resposta velha não trazer o item de volta', () => {
      load([paint, videogame]);
      button('Excluir Pintar').click();
      query<HTMLButtonElement>('[data-confirm-delete]').click();
      http.expectOne('/api/goals/p').flush(null);

      expect(notice.cancelled).toBeTrue();
      reload([first], [videogame]);
      expect(rows()).toEqual(['n1']);
    });

    it('não deve enviar uma caixinha que foi excluída depois de escolhida', () => {
      start([first]);
      choose('n1', 'p');
      button('Excluir Pintar').click();
      query<HTMLButtonElement>('[data-confirm-delete]').click();
      http.expectOne('/api/goals/p').flush(null);
      reload([first], [videogame]);

      expect(select('n1').value).toBe('');
      confirm('n1').click();
      http.expectNone('/api/assets/goal');
    });

    it('deve dispensar todos só depois de confirmar', async () => {
      start([first, second, linked]);
      dismissAll().click();

      expect(dismissDialog().matches(':modal')).toBeTrue();
      expect(dismissDialog().textContent).toContain('2 investimentos');
      http.expectNone('/api/assets/goal');
      query<HTMLButtonElement>('[data-cancel-dismiss]').click();
      expect(dismissDialog().open).toBeFalse();
      http.expectNone('/api/assets/goal');

      await new Promise((resolve) => setTimeout(resolve));
      dismissAll().click();
      confirmDismiss();
      const req = expectLink();
      expect(req.request.body).toEqual({ assetIds: ['n1', 'n2'], goalId: null });
      expect(dismissDialog().open).toBeFalse();
      req.flush(null);
      reload([linked]);

      expect(query('[data-notice]')).toBeNull();
    });

    it('não deve oferecer dispensar todos quando há um só', () => {
      start([first]);

      expect(dismissAll()).toBeNull();
      expect(notGoal('n1')).not.toBeNull();
    });

    it('não deve anunciar pendentes enquanto as caixinhas não carregaram', () => {
      const goalsRequest = http.expectOne('/api/goals');
      notice.flush([first]);

      expect(announced()).toBe('');
      goalsRequest.flush([]);
      expect(announced()).toBe('1 investimento sem caixinha');
    });

    it('deve dispensar só os itens que a pessoa viu ao pedir', () => {
      load([paint, videogame]);
      notice.flush([first, second]);
      button('Excluir Pintar').click();
      query<HTMLButtonElement>('[data-confirm-delete]').click();
      const remove = http.expectOne('/api/goals/p');
      query<HTMLDialogElement>('[data-delete-dialog]').close();
      dismissAll().click();
      // a exclusão termina com a confirmação aberta e traz um item a mais; o n2 saiu
      remove.flush(null);
      reload([first, third], [videogame]);
      confirmDismiss();

      const req = expectLink();
      expect(req.request.body).toEqual({ assetIds: ['n1'], goalId: null });
      req.flush(null);
      reload([third], [videogame]);
    });

    it('deve permitir dispensar sem nenhuma caixinha criada', () => {
      start([first, second, third], []);
      expect(query('[data-pending] select')).toBeNull();
      expect(query('[data-pending] [data-confirm]')).toBeNull();
      notGoal('n1').click();
      expectLink().flush(null);
      reload([second, third], []);
      dismissAll().click();
      confirmDismiss();
      expectLink().flush(null);
      reload([], []);

      expect(query('[data-notice]')).toBeNull();
    });

    it('deve atualizar quando o seletor de investimentos muda as ligações', () => {
      start([first]);
      button('Escolher investimentos de Pintar').click();
      flushAssets([first]);
      query<HTMLInputElement>('[data-asset="n1"] input').click();
      query<HTMLButtonElement>('[data-save-assets]').click();
      expectLink().flush(null);
      reload([{ ...first, goalStatus: 'LINKED', goalId: 'p' }]);

      expect(query('[data-notice]')).toBeNull();
    });

    async function chooseWithFocus(id: string, after: Asset[]): Promise<void> {
      notGoal(id).focus();
      notGoal(id).click();
      // desabilitar o botão focado jogaria o foco no body
      fixture.detectChanges();
      expect(document.activeElement).toBe(notGoal(id));
      expectLink().flush(null);
      reload(after);
      await fixture.whenStable();
    }

    it('deve levar o foco ao próximo item quando o escolhido some', async () => {
      start([first, second, third]);
      await chooseWithFocus('n2', [first, third]);

      expect(document.activeElement).toBe(select('n3'));
    });

    it('deve levar o foco ao anterior quando some o último da lista', async () => {
      start([first, second]);
      await chooseWithFocus('n2', [first]);

      expect(document.activeElement).toBe(select('n1'));
    });

    it('deve levar o foco para Nova caixinha e anunciar quando o aviso some', async () => {
      start([first]);
      await chooseWithFocus('n1', []);

      expect(document.activeElement).toBe(query('[data-new]'));
      expect(announced()).toBe('Nenhum investimento novo sem caixinha');
    });

    it('deve levar o foco a Tentar de novo quando a recarga falha depois de gravar', async () => {
      start([first]);
      notGoal('n1').focus();
      notGoal('n1').click();
      expectLink().flush(null);
      load([paint, videogame]);
      http.expectOne('/api/assets').flush({}, { status: 500, statusText: 'Erro' });
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement).toBe(query('[data-retry-notice]'));
    });

    for (const outcome of ['não chegou', 'falhou']) {
      it(`não deve oferecer escolhas enquanto a lista de caixinhas ${outcome}`, () => {
        const goalsRequest = http.expectOne('/api/goals');
        if (outcome === 'falhou') goalsRequest.flush({}, { status: 500, statusText: 'Erro' });
        notice.flush([first, second]);

        expect(query('[data-pending]')).toBeNull();
        expect(dismissAll()).toBeNull();
        if (outcome === 'não chegou') goalsRequest.flush([]);
        else query<HTMLButtonElement>('[data-retry]').click();
        if (outcome === 'falhou') load([]);

        // lista vazia de verdade: dá para dispensar
        expect(notGoal('n1')).not.toBeNull();
        expect(dismissAll()).not.toBeNull();
      });
    }

    it('não deve deixar Dispensar agir enquanto a lista recarrega', () => {
      load([paint, videogame]);
      notice.flush([first, second]);
      button('Excluir Pintar').click();
      query<HTMLButtonElement>('[data-confirm-delete]').click();
      const remove = http.expectOne('/api/goals/p');
      query<HTMLDialogElement>('[data-delete-dialog]').close();
      dismissAll().click();
      remove.flush(null);
      const confirmButton = query<HTMLButtonElement>('[data-confirm-dismiss]');
      confirmButton.focus();
      confirmButton.click();

      expect(dismissDialog().open).toBeTrue();
      expect(confirmButton.getAttribute('aria-disabled')).toBe('true');
      expect(document.activeElement).toBe(confirmButton);
      http.expectNone('/api/assets/goal');

      reload([first, second], [videogame]);
      expect(confirmButton.getAttribute('aria-disabled')).toBe('false');
      confirmDismiss();
      expectLink().flush(null);
      reload([], [videogame]);
    });

    it('deve levar o foco para Nova caixinha depois de dispensar todos', async () => {
      start();
      dismissAll().focus();
      dismissAll().click();
      confirmDismiss();
      expectLink().flush(null);
      reload([]);
      await fixture.whenStable();

      expect(document.activeElement).toBe(query('[data-new]'));
    });

    it('não deve puxar o foco de quem já saiu do aviso', async () => {
      start();
      notGoal('n1').click();
      const elsewhere = query<HTMLButtonElement>('[data-new]');
      elsewhere.focus();
      expectLink().flush(null);
      reload([second]);
      await fixture.whenStable();

      expect(document.activeElement).toBe(elsewhere);
    });
  });

  describe('livre para guardar no mês', () => {
    // valores que não fecham a conta: a tela mostra o que o backend mandou, sem recalcular
    const month = {
      year: 2026,
      month: 12,
      leftover: 1600,
      saved: 700,
      pendingExpenses: 500,
      available: 999.99,
    };

    function availability() {
      return http.expectOne('/api/goals/availability');
    }

    function monthCard(): HTMLElement {
      return query('[data-availability]');
    }

    function cardText(): string {
      return monthCard().textContent!.replace(/\s+/g, ' ').trim();
    }

    function value(name: string): HTMLElement {
      return query(`[data-availability] [data-value="${name}"]`);
    }

    function start(assets: Asset[] = []): void {
      load([paint]);
      notice.flush(assets);
      availability().flush(month);
      fixture.detectChanges();
    }

    it('deve mostrar o mês e o valor do backend, sem recalcular', () => {
      start();

      expect(query('[data-availability] h2').textContent!.trim()).toBe(
        'Livre para guardar em dezembro',
      );
      expect(value('available').textContent).toContain('999,99');
    });

    for (const [overrides, sentence] of [
      [
        {},
        'Do que entrou, sobraram R$ 1.600,00, mas ainda há R$ 500,00 em contas a pagar. Já foram guardados R$ 700,00 neste mês.',
      ],
      [
        { pendingExpenses: 0, saved: 0 },
        'Do que entrou, sobraram R$ 1.600,00. Nada foi guardado neste mês.',
      ],
      [
        { leftover: 0, saved: 0 },
        'Do que entrou, não sobrou nada, e ainda há R$ 500,00 em contas a pagar. Nada foi guardado neste mês.',
      ],
      [
        { leftover: -20, saved: 0, pendingExpenses: 0 },
        'Saíram R$ 20,00 a mais do que entrou. Nada foi guardado neste mês.',
      ],
    ] as const) {
      it(`deve explicar a conta em frase: ${sentence}`, () => {
        load([paint]);
        notice.flush([]);
        availability().flush({ ...month, ...overrides });

        expect(query('[data-explanation]').textContent!.replace(/\s+/g, ' ').trim()).toBe(sentence);
      });
    }

    it('deve manter o valor negativo à vista, com sinal e sem vermelho', () => {
      load([paint]);
      notice.flush([]);
      availability().flush({ ...month, available: -100 });

      expect(value('available').textContent).toMatch(/^\s*-R\$\s100,00/);
      expect(getComputedStyle(value('available')).color).toBe(getComputedStyle(query('h1')).color);
    });

    it('deve levar às contas a pagar do mês do cálculo, e não do mês escolhido antes', () => {
      const monthYear = TestBed.inject(MonthYearService);
      monthYear.setMonthYear(3, 2020);
      start();
      const link = query<HTMLAnchorElement>('[data-explanation] a');
      expect(link.getAttribute('href')).toBe('/transactions?type=DESPESA&status=PENDENTE');

      link.addEventListener('click', (event) => event.preventDefault());
      link.click();
      expect(monthYear.selected()).toEqual({ month: 12, year: 2026 });
    });

    it('não deve derrubar a tela quando falha e deve permitir tentar de novo', async () => {
      load([paint]);
      notice.flush([]);
      availability().flush({}, { status: 500, statusText: 'Erro' });

      expect(cardText()).toContain('Não foi possível calcular o que está livre no mês');
      expect(cards().length).toBe(1);
      const retry = query<HTMLButtonElement>('[data-retry-availability]');
      retry.focus();
      retry.click();
      availability().flush(month);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(value('available').textContent).toContain('999,99');
      // o botão sumiu: o foco fica no cartão
      expect(monthCard().contains(document.activeElement)).toBeTrue();
    });

    function reloaded(): void {
      availability().flush({ ...month, available: 123.45 });
      expect(value('available').textContent).toContain('123,45');
    }

    const fresh = asset({ id: 'n1' });

    for (const outcome of ['sucesso', 'erro']) {
      it(`deve atualizar depois de escolher no aviso, com ${outcome}`, () => {
        start([fresh]);
        query<HTMLButtonElement>('[data-pending="n1"] [data-not-goal]').click();
        const link = http.expectOne('/api/assets/goal');
        if (outcome === 'sucesso') link.flush(null);
        else link.flush({}, { status: 500, statusText: 'Erro' });

        reloaded();
        load([paint]);
        http.expectOne('/api/assets').flush([]);
      });
    }

    it('deve atualizar depois de dispensar todos', () => {
      start([fresh, asset({ id: 'n2' })]);
      query<HTMLButtonElement>('[data-dismiss-all]').click();
      query<HTMLButtonElement>('[data-confirm-dismiss]').click();
      http.expectOne('/api/assets/goal').flush(null);

      reloaded();
      load([paint]);
      http.expectOne('/api/assets').flush([]);
    });

    it('deve atualizar depois de trocar os investimentos de uma caixinha', () => {
      start();
      button('Escolher investimentos de Pintar').click();
      http.expectOne('/api/assets').flush([fresh]);
      query<HTMLInputElement>('[data-asset="n1"] input').click();
      query<HTMLButtonElement>('[data-save-assets]').click();
      http.expectOne('/api/assets/goal').flush(null);

      reloaded();
      load([paint]);
      http.expectOne('/api/assets').flush([]);
    });

    it('deve atualizar depois de excluir uma caixinha', () => {
      start();
      button('Excluir Pintar').click();
      query<HTMLButtonElement>('[data-confirm-delete]').click();
      http.expectOne('/api/goals/p').flush(null);

      reloaded();
      load([]);
      http.expectOne('/api/assets').flush([]);
    });

    it('não deve deixar a resposta atrasada sobrescrever a nova', () => {
      load([paint]);
      notice.flush([]);
      const stale = availability();
      button('Excluir Pintar').click();
      query<HTMLButtonElement>('[data-confirm-delete]').click();
      http.expectOne('/api/goals/p').flush(null);

      expect(stale.cancelled).toBeTrue();
      reloaded();
      load([]);
      http.expectOne('/api/assets').flush([]);
    });

    it('não deve manter os números velhos quando a recarga falha', () => {
      start();
      button('Excluir Pintar').click();
      query<HTMLButtonElement>('[data-confirm-delete]').click();
      http.expectOne('/api/goals/p').flush(null);
      availability().flush({}, { status: 500, statusText: 'Erro' });

      expect(cardText()).not.toContain('999,99');
      expect(query('[data-retry-availability]')).not.toBeNull();
      load([]);
      http.expectOne('/api/assets').flush([]);
    });
  });

  describe('concluir caixinha', () => {
    const done = goal({ id: 'p', name: 'Pintar', completedAt: '2026-12-29' });
    const older = goal({
      id: 'v',
      name: 'Viagem',
      targetAmount: null,
      completedAt: '2026-10-15',
    });

    function start(goals: Goal[] = [paint, videogame]): void {
      load(goals);
      notice.flush([]);
      http.expectOne('/api/goals/availability');
      fixture.detectChanges();
    }

    function dialog(): HTMLDialogElement {
      return query<HTMLDialogElement>('[data-complete-dialog]');
    }

    function confirmButton(): HTMLButtonElement {
      return query<HTMLButtonElement>('[data-confirm-complete]');
    }

    function expectComplete() {
      return http.expectOne('/api/goals/p/complete');
    }

    function completed(): string[] {
      fixture.detectChanges();
      const items = fixture.nativeElement.querySelectorAll('[data-completed]');
      return [...(items as NodeListOf<HTMLElement>)].map((el) =>
        el.textContent!.replace(/\s+/g, ' ').trim(),
      );
    }

    function reload(goals: Goal[], assets: Asset[] = []): void {
      load(goals);
      http.expectOne('/api/assets').flush(assets);
      http.expectOne('/api/goals/availability');
      fixture.detectChanges();
    }

    it('deve pedir confirmação explicando o que acontece', () => {
      start();
      button('Concluir Pintar').click();

      expect(dialog().matches(':modal')).toBeTrue();
      const message = dialog().textContent!.replace(/\s+/g, ' ');
      expect(message).toContain('Concluir “Pintar”?');
      expect(message).toContain('O dinheiro reservado é liberado');
      expect(message).toContain('voltam a ficar sem caixinha e reaparecem no aviso');
      expect(message).toContain('Nenhuma despesa é lançada');
      query<HTMLButtonElement>('[data-cancel-complete]').click();
      expect(dialog().open).toBeFalse();
      http.expectNone('/api/goals/p/complete');
    });

    it('deve mover para Concluídas, devolver os investimentos ao aviso e levar o foco', async () => {
      start();
      expect(text()).not.toContain('Concluídas');
      button('Concluir Pintar').focus();
      button('Concluir Pintar').click();
      confirmButton().click();
      const req = expectComplete();
      expect(req.request.method).toBe('POST');
      req.flush(done);
      reload([videogame, done, older], [asset({ id: 'livre' })]);
      await fixture.whenStable();

      expect(dialog().open).toBeFalse();
      expect(cards().length).toBe(1);
      expect(text()).toContain('Concluídas');
      expect(completed()[0]).toContain('Pintar');
      expect(completed()[0]).toContain('4.000,00');
      expect(completed()[0]).toContain('29/12/2026');
      expect(completed()[1]).toContain('15/10/2026');
      expect(completed()[1]).not.toContain('R$');
      expect(query('[data-pending="livre"]')).not.toBeNull();
      expect(document.activeElement).toBe(query('[data-completed="p"]'));
    });

    it('não deve oferecer editar, ordenar nem escolher investimentos nas concluídas', () => {
      start([videogame, done]);

      const labels = [...query('[data-completed]').querySelectorAll('button')].map((b) =>
        b.getAttribute('aria-label'),
      );
      expect(labels).toEqual(['Excluir Pintar']);
    });

    it('não deve enviar concluídas na ordem nem oferecê-las no aviso', () => {
      load([paint, videogame, older]);
      notice.flush([asset({ id: 'n1' })]);
      const options = [...query<HTMLSelectElement>('[data-pending="n1"] select').options];
      expect(options.map((o) => o.value)).toEqual(['', 'p', 'c']);

      button('Descer Pintar').click();
      const req = http.expectOne('/api/goals/order');
      expect(req.request.body).toEqual({ goalIds: ['c', 'p'] });
      req.flush(null);
      load([videogame, paint, older]);
      expect(completed().length).toBe(1);
    });

    it('deve manter o estado vazio das ativas quando só há concluídas', () => {
      start([done]);

      expect(text()).toContain('Nenhuma caixinha ativa');
      expect(text()).not.toContain('Nenhuma caixinha ainda');
      expect(completed().length).toBe(1);
      query<HTMLButtonElement>('[data-create-first]').click();
      expect(formDialog().open).toBeTrue();
    });

    it('deve mandar uma vez só com clique duplo, sem perder o foco', () => {
      start();
      button('Concluir Pintar').click();
      confirmButton().focus();
      confirmButton().click();
      fixture.detectChanges();
      expect(confirmButton().getAttribute('aria-disabled')).toBe('true');
      expect(document.activeElement).toBe(confirmButton());
      confirmButton().click();

      expectComplete().flush(done);
      reload([videogame, done]);
    });

    it('deve manter a caixinha ativa e o foco quando falha', async () => {
      start();
      button('Concluir Pintar').focus();
      button('Concluir Pintar').click();
      confirmButton().click();
      expectComplete().flush({}, { status: 500, statusText: 'Erro' });
      reload([paint, videogame]);
      await fixture.whenStable();

      expect(dialog().open).toBeFalse();
      expect(cards().length).toBe(2);
      expect(completed()).toEqual([]);
      expect(document.activeElement).toBe(menu('Pintar'));
      button('Concluir Pintar').click();
      expect(confirmButton().getAttribute('aria-disabled')).toBe('false');
    });

    it('não deve puxar o foco de quem foi para outro lugar enquanto concluía', async () => {
      start();
      button('Concluir Pintar').click();
      confirmButton().click();
      expectComplete().flush(done);
      const elsewhere = menu('Videogame');
      elsewhere.focus();
      reload([videogame, done]);
      await fixture.whenStable();

      expect(document.activeElement).toBe(elsewhere);
    });

    it('deve levar o foco para Nova caixinha quando falha e o cartão sumiu', async () => {
      start();
      button('Concluir Pintar').focus();
      button('Concluir Pintar').click();
      confirmButton().click();
      expectComplete().flush({}, { status: 404, statusText: 'Not Found' });
      reload([videogame]);
      await fixture.whenStable();

      expect(document.activeElement).toBe(query('[data-new]'));
    });

    it('não deve fechar a confirmação de outra caixinha quando a resposta antiga chega', async () => {
      start();
      button('Concluir Pintar').click();
      confirmButton().click();
      const req = expectComplete();
      dialog().close();
      await new Promise((resolve) => dialog().addEventListener('close', resolve, { once: true }));
      button('Concluir Videogame').click();

      req.flush(done);
      reload([videogame, done]);

      expect(dialog().open).toBeTrue();
      expect(dialog().textContent).toContain('Concluir “Videogame”?');
    });

    it('deve excluir uma concluída sem falar de investimentos', () => {
      start([videogame, done]);
      button('Excluir Pintar').click();
      const message = query('[data-delete-dialog]').textContent!;
      expect(message).toContain('sai do histórico');
      expect(message).not.toContain('investimentos');
      query<HTMLButtonElement>('[data-confirm-delete]').click();
      http.expectOne('/api/goals/p').flush(null);
      reload([videogame]);

      expect(text()).not.toContain('Concluídas');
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
    http.expectOne('/api/assets').flush([]);

    expect(dialog.open).toBeFalse();
    expect(document.activeElement).toBe(query('[data-new]'));
  });
});
