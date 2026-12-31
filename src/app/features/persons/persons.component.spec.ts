import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Person } from '../../core/models';
import { errorInterceptor } from '../../core/http/error.interceptor';
import { ToastService } from '../../shared/services/toast.service';
import { PersonsComponent } from './persons.component';

describe('PersonsComponent', () => {
  let fixture: ComponentFixture<PersonsComponent>;
  let http: HttpTestingController;

  function clean(el: Element): string {
    return (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim();
  }

  function query<T extends HTMLElement>(selector: string): T {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(selector) as T;
  }

  function texts(selector: string): string[] {
    fixture.detectChanges();
    return [...(fixture.nativeElement as HTMLElement).querySelectorAll(selector)].map(clean);
  }

  function button(label: string): HTMLButtonElement {
    fixture.detectChanges();
    return [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ].find((b) => (b.getAttribute('aria-label') ?? b.textContent!.trim()) === label)!;
  }

  function type(selector: string, value: string): void {
    const input = query<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function flushList(items: Person[]): void {
    http.expectOne('/api/persons').flush(items);
    fixture.detectChanges();
  }

  function fail(url: string, status: number, message = 'Erro interno do servidor'): void {
    http.expectOne(url).flush({ status, message }, { status, statusText: 'Erro' });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PersonsComponent],
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PersonsComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('deve avisar quando a lista não carrega e permitir tentar de novo', () => {
    spyOn(console, 'error');
    fail('/api/persons', 500);
    expect(clean(query('[role="alert"]'))).toContain('não carregaram');
    button('Tentar de novo').click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(query('h1'));
    flushList([{ id: '1', name: 'Ana Exemplo' }]);
    expect(query('[role="alert"]')).toBeNull();
  });

  it('deve manter a lista e avisar quando só a recarga falha', () => {
    spyOn(console, 'error');
    flushList([{ id: '1', name: 'Ana Exemplo' }]);
    button('Editar: Ana Exemplo').click();
    button('Salvar alterações').click();
    http.expectOne((r) => r.method === 'PUT').flush({});
    fail('/api/persons', 500);
    expect(clean(query('[role="alert"]'))).toContain('Não foi possível atualizar a lista');
    expect(button('Editar: Ana Exemplo')).toBeDefined();
  });

  it('deve listar por nome e levar à Divisão', () => {
    flushList([
      { id: '2', name: 'Caio Modelo' },
      { id: '1', name: 'Ana Exemplo' },
    ]);
    expect(texts('.item-name')).toEqual(['Ana Exemplo', 'Caio Modelo']);
    expect(query('a[href="/split"]')).not.toBeNull();
  });

  it('deve explicar o que fazer quando não há ninguém', () => {
    flushList([]);
    expect(clean(query('.ledger-empty'))).toContain('Nenhuma pessoa cadastrada');
    expect(query('a[href="/split"]')).toBeNull();
  });

  describe('formulário', () => {
    beforeEach(() => flushList([{ id: '1', name: 'Ana Exemplo' }]));

    it('deve exigir o nome, sem contar espaços, e levar o foco ao campo', async () => {
      button('Nova Pessoa').click();
      expect(texts('[data-form-dialog] .ledger-error')).toEqual([]);
      type('#person-name', '   ');
      button('Criar pessoa').click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(texts('[data-form-dialog] .ledger-error')).toEqual(['Nome obrigatório']);
      expect(document.activeElement).toBe(query('#person-name'));
      type('#person-name', ' A ');
      expect(texts('[data-form-dialog] .ledger-error')).toEqual(['Mínimo 2 caracteres']);
      http.expectNone('/api/persons');
    });

    it('deve limitar o nome a 100 caracteres, que é o que o banco aceita', () => {
      button('Nova Pessoa').click();
      type('#person-name', 'a'.repeat(101));
      button('Criar pessoa').click();
      expect(texts('[data-form-dialog] .ledger-error')).toEqual(['Máximo 100 caracteres']);
      http.expectNone('/api/persons');
    });

    it('deve enviar uma vez só e não fechar com Esc enquanto salva', () => {
      button('Nova Pessoa').click();
      type('#person-name', 'Exemplo');
      button('Criar pessoa').click();
      button('Salvando...').click();
      const cancel = new Event('cancel', { cancelable: true });
      query('[data-form-dialog]').dispatchEvent(cancel);
      expect(cancel.defaultPrevented).toBeTrue();
      http.expectOne('/api/persons').flush({});
      http.expectOne('/api/persons').flush([]);
    });

    it('deve editar a partir do nome atual e devolver o foco ao botão', async () => {
      const opener = button('Editar: Ana Exemplo');
      opener.focus();
      opener.click();
      expect(query<HTMLInputElement>('#person-name').value).toBe('Ana Exemplo');
      type('#person-name', ' Ana Teste ');
      button('Salvar alterações').click();
      const req = http.expectOne('/api/persons/1');
      expect(req.request.body).toEqual({ name: 'Ana Teste' });
      req.flush({});
      await fixture.whenStable();
      flushList([{ id: '1', name: 'Ana Teste' }]);
      await fixture.whenStable();
      expect(document.activeElement).toBe(button('Editar: Ana Teste'));
    });

    it('não deve perder o foco quando o novo nome muda a ordem da lista', async () => {
      button('Editar: Ana Exemplo').click();
      button('Salvar alterações').click();
      http.expectOne('/api/persons/1').flush({});
      flushList([
        { id: '1', name: 'Ana Exemplo' },
        { id: '2', name: 'Caio Modelo' },
      ]);

      const opener = button('Editar: Caio Modelo');
      opener.focus();
      opener.click();
      type('#person-name', 'Abel Modelo');
      button('Salvar alterações').click();
      http.expectOne('/api/persons/2').flush({});
      await fixture.whenStable();
      flushList([
        { id: '1', name: 'Ana Exemplo' },
        { id: '2', name: 'Abel Modelo' },
      ]);
      await fixture.whenStable();
      expect(texts('.item-name')).toEqual(['Abel Modelo', 'Ana Exemplo']);
      expect(document.activeElement).toBe(button('Editar: Abel Modelo'));
    });

    it('deve dizer na janela que o nome já existe, sem outro aviso', () => {
      button('Nova Pessoa').click();
      type('#person-name', 'Ana Exemplo');
      button('Criar pessoa').click();
      fail('/api/persons', 400, 'Já existe uma pessoa com esse nome');
      expect(clean(query('[data-form-dialog] [role="alert"]'))).toBe(
        'Já existe uma pessoa com esse nome.',
      );
      expect(TestBed.inject(ToastService).toasts()).toEqual([]);
    });
  });

  describe('exclusão', () => {
    beforeEach(() => flushList([{ id: '1', name: 'Ana Exemplo' }]));

    it('deve excluir só depois de confirmar e levar o foco ao título', async () => {
      button('Excluir: Ana Exemplo').click();
      http.expectNone('/api/persons/1');
      button('Excluir').click();
      http.expectOne('/api/persons/1').flush(null);
      flushList([]);
      await fixture.whenStable();
      expect(query<HTMLDialogElement>('[data-delete-dialog]').open).toBeFalse();
      expect(document.activeElement).toBe(query('h1'));
    });

    for (const [status, message, expected] of [
      [
        400,
        'Pessoa vinculada a uma regra de divisão e não pode ser excluída',
        'Não dá para excluir: Ana Exemplo está em uma divisão, deste ou de outro mês.',
      ],
      [
        400,
        'Pessoa vinculada a um ativo e não pode ser excluída',
        'Não dá para excluir: Ana Exemplo tem um ativo em Patrimônio.',
      ],
      [400, 'Outro motivo', 'Outro motivo.'],
      [500, 'Erro interno do servidor', 'Não foi possível excluir. Tente de novo.'],
    ] as const) {
      it(`deve explicar na janela a recusa: ${message}`, () => {
        spyOn(console, 'error');
        button('Excluir: Ana Exemplo').click();
        button('Excluir').click();
        fail('/api/persons/1', status, message);
        expect(clean(query('[data-delete-dialog] [role="alert"]'))).toBe(expected);
        expect(TestBed.inject(ToastService).toasts().length).toBe(status === 400 ? 0 : 1);
      });
    }
  });
});
