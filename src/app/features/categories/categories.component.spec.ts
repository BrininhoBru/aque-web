import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Category } from '../../core/models';
import { errorInterceptor } from '../../core/http/error.interceptor';
import { ToastService } from '../../shared/services/toast.service';
import { CategoriesComponent } from './categories.component';

function category(partial: Partial<Category>): Category {
  return { id: '1', name: 'Academia', type: 'DESPESA', predefined: false, ...partial };
}

describe('CategoriesComponent', () => {
  let fixture: ComponentFixture<CategoriesComponent>;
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

  function flushList(items: Category[]): void {
    http.expectOne('/api/categories').flush(items);
    fixture.detectChanges();
  }

  function fail(url: string, status: number, message = 'Erro interno do servidor'): void {
    http.expectOne(url).flush({ status, message }, { status, statusText: 'Erro' });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CategoriesComponent],
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CategoriesComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('deve avisar quando a lista não carrega e permitir tentar de novo', () => {
    spyOn(console, 'error');
    fail('/api/categories', 500);
    expect(clean(query('[role="alert"]'))).toContain('não carregaram');
    button('Tentar de novo').click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(query('h1'));
    flushList([category({ id: '1', name: 'Academia' })]);
    expect(query('[role="alert"]')).toBeNull();
  });

  it('deve manter a lista e avisar quando só a recarga falha', () => {
    spyOn(console, 'error');
    flushList([category({ id: '1', name: 'Academia' })]);
    button('Editar: Academia').click();
    button('Salvar alterações').click();
    http.expectOne((r) => r.method === 'PUT').flush({});
    fail('/api/categories', 500);
    expect(clean(query('[role="alert"]'))).toContain('Não foi possível atualizar a lista');
    expect(button('Editar: Academia')).toBeDefined();
  });

  it('deve separar por tipo, com as da casa primeiro e as prontas em uma linha', () => {
    flushList([
      category({ id: '1', name: 'Saúde', predefined: true }),
      category({ id: '2', name: 'Moradia', predefined: true }),
      category({ id: '3', name: 'Pets' }),
      category({ id: '4', name: 'Academia' }),
      category({ id: '5', name: 'Salário', type: 'RECEITA', predefined: true }),
    ]);
    expect(texts('h2').slice(0, 2)).toEqual(['Despesas', 'Receitas']);
    expect(texts('[data-type="DESPESA"] .item-name')).toEqual(['Academia', 'Pets']);
    expect(texts('[data-type="DESPESA"] [data-predefined]')).toEqual(['Moradia, Saúde']);
    expect(texts('[data-type="RECEITA"] .item-name')).toEqual([]);
    expect(texts('[data-type="RECEITA"] [data-predefined]')).toEqual(['Salário']);
    expect(button('Editar: Moradia')).toBeUndefined();
    expect(button('Excluir: Moradia')).toBeUndefined();
  });

  describe('formulário', () => {
    beforeEach(() => flushList([category({ id: '1', name: 'Academia' })]));

    it('deve exigir o nome, sem contar espaços, e levar o foco ao campo', async () => {
      button('Nova Categoria').click();
      expect(texts('[data-form-dialog] .ledger-error')).toEqual([]);
      type('#category-name', '   ');
      button('Criar categoria').click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(texts('[data-form-dialog] .ledger-error')).toEqual(['Nome obrigatório']);
      expect(document.activeElement).toBe(query('#category-name'));
      type('#category-name', ' A ');
      expect(texts('[data-form-dialog] .ledger-error')).toEqual(['Mínimo 2 caracteres']);
      http.expectNone('/api/categories');
    });

    it('deve limitar o nome a 100 caracteres, que é o que o banco aceita', () => {
      button('Nova Categoria').click();
      type('#category-name', 'a'.repeat(101));
      button('Criar categoria').click();
      expect(texts('[data-form-dialog] .ledger-error')).toEqual(['Máximo 100 caracteres']);
      http.expectNone('/api/categories');
    });

    it('deve enviar uma vez só e não fechar com Esc enquanto salva', () => {
      button('Nova Categoria').click();
      type('#category-name', 'Exemplo');
      button('Criar categoria').click();
      button('Salvando...').click();
      const cancel = new Event('cancel', { cancelable: true });
      query('[data-form-dialog]').dispatchEvent(cancel);
      expect(cancel.defaultPrevented).toBeTrue();
      http.expectOne('/api/categories').flush({});
      http.expectOne('/api/categories').flush([]);
    });

    it('deve criar com o tipo escolhido e o nome sem espaços nas pontas', () => {
      button('Nova Categoria').click();
      expect(button('Despesa').getAttribute('aria-pressed')).toBe('true');
      button('Receita').click();
      expect(button('Receita').getAttribute('aria-pressed')).toBe('true');
      type('#category-name', ' Aluguel recebido ');
      button('Criar categoria').click();
      const req = http.expectOne('/api/categories');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ name: 'Aluguel recebido', type: 'RECEITA' });
      req.flush({});
      flushList([]);
      expect(query<HTMLDialogElement>('[data-form-dialog]').open).toBeFalse();
    });

    it('não deve perder o foco quando a categoria muda de cartão', async () => {
      const opener = button('Editar: Academia');
      opener.focus();
      opener.click();
      expect(query<HTMLInputElement>('#category-name').value).toBe('Academia');
      button('Receita').click();
      button('Salvar alterações').click();
      const req = http.expectOne('/api/categories/1');
      expect(req.request.body).toEqual({ name: 'Academia', type: 'RECEITA' });
      req.flush({});
      await fixture.whenStable();
      flushList([category({ id: '1', name: 'Academia', type: 'RECEITA' })]);
      await fixture.whenStable();
      expect(document.activeElement).toBe(button('Editar: Academia'));
    });

    it('deve manter o digitado e avisar dentro da janela quando salvar falha', () => {
      spyOn(console, 'error');
      button('Nova Categoria').click();
      type('#category-name', 'Pets');
      button('Criar categoria').click();
      fail('/api/categories', 500);
      expect(clean(query('[data-form-dialog] [role="alert"]'))).toContain(
        'Não foi possível salvar',
      );
      expect(query<HTMLInputElement>('#category-name').value).toBe('Pets');
    });
  });

  describe('exclusão', () => {
    beforeEach(() => flushList([category({ id: '1', name: 'Academia' })]));

    it('deve excluir só depois de confirmar e levar o foco ao título', async () => {
      button('Excluir: Academia').click();
      expect(clean(query('[data-delete-dialog]'))).toContain('Excluir “Academia”?');
      http.expectNone('/api/categories/1');
      button('Excluir').click();
      const req = http.expectOne('/api/categories/1');
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
      flushList([]);
      await fixture.whenStable();
      expect(query<HTMLDialogElement>('[data-delete-dialog]').open).toBeFalse();
      expect(document.activeElement).toBe(query('h1'));
    });

    it('deve explicar na janela que categoria em uso não pode ser excluída, sem outro aviso', () => {
      spyOn(console, 'error');
      button('Excluir: Academia').click();
      button('Excluir').click();
      // o backend responde 500 quando a categoria está em uso
      fail('/api/categories/1', 500);
      expect(clean(query('[data-delete-dialog] [role="alert"]'))).toBe(
        'Não foi possível excluir. Uma categoria já usada em lançamentos ou recorrentes não pode ser excluída.',
      );
      expect(TestBed.inject(ToastService).toasts()).toEqual([]);

      button('Cancelar').click();
      button('Excluir: Academia').click();
      expect(query('[data-delete-dialog] [role="alert"]')).toBeNull();
    });

    it('não deve culpar o uso quando a falha é outra', () => {
      button('Excluir: Academia').click();
      button('Excluir').click();
      fail('/api/categories/1', 409);
      expect(clean(query('[data-delete-dialog] [role="alert"]'))).toBe(
        'Não foi possível excluir. Tente de novo.',
      );
    });
  });
});
