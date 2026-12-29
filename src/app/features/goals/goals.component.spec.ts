import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GoalsComponent } from './goals.component';
import { Goal } from '../../core/models';
import { errorInterceptor } from '../../core/http/error.interceptor';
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
    expect(query('[role="progressbar"]')).toBeNull();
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
