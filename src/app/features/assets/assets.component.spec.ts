import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AssetsComponent } from './assets.component';
import {
  Asset,
  AssetSyncResult,
  ConnectionSyncResult,
  PluggyConnectionStatus,
} from '../../core/models';
import { ToastService } from '../../shared/services/toast.service';
import { errorInterceptor } from '../../core/http/error.interceptor';

function asset(overrides: Partial<Asset>): Asset {
  return {
    id: 'id-1',
    name: 'ATIVO FICTICIO',
    type: 'ACAO',
    currentValue: 100,
    source: 'MANUAL',
    institution: null,
    subtype: null,
    quantity: null,
    purchaseDate: null,
    valueDate: null,
    person: null,
    goalStatus: 'DISMISSED',
    goalId: null,
    ...overrides,
  };
}

function connectionResult(overrides: Partial<ConnectionSyncResult>): ConnectionSyncResult {
  return {
    institution: 'Banco Ficticio',
    status: 'SUCCESS',
    imported: 0,
    totalValue: 0,
    ignored: [],
    error: null,
    ...overrides,
  };
}

function connectionStatus(overrides: Partial<PluggyConnectionStatus>): PluggyConnectionStatus {
  return {
    institution: 'Banco Ficticio',
    lastAttemptAt: null,
    lastSuccessAt: null,
    lastError: null,
    ...overrides,
  };
}

describe('AssetsComponent', () => {
  let fixture: ComponentFixture<AssetsComponent>;
  let http: HttpTestingController;

  const ana = { id: 'p-1', name: 'Pessoa Ficticia' };

  function clean(el: Element): string {
    // innerText separa os blocos como na tela; o Intl formata BRL com espaço não separável
    return (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim();
  }

  function text(): string {
    fixture.detectChanges();
    return clean(fixture.nativeElement);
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
    const input = query<HTMLInputElement | HTMLSelectElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function closed(dialog: HTMLDialogElement): Promise<unknown> {
    return new Promise((resolve) => dialog.addEventListener('close', resolve, { once: true }));
  }

  function flushAssets(assets: Asset[] = []): void {
    http.expectOne('/api/assets').flush(assets);
    fixture.detectChanges();
  }

  function load(assets: Asset[] = [], connections: PluggyConnectionStatus[] = []): void {
    http.expectOne('/api/assets/connections').flush(connections);
    flushAssets(assets);
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AssetsComponent],
      // errorInterceptor como no app.config: é ele que mostra o toast de erro HTTP
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AssetsComponent);
    http = TestBed.inject(HttpTestingController);
    // no documento: showModal e foco só funcionam em elemento conectado
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    http.expectOne('/api/persons').flush([ana]);
  });

  afterEach(() => {
    http.verify();
    fixture.nativeElement.remove();
    jasmine.clock().uninstall();
  });

  describe('carga', () => {
    beforeEach(() => http.expectOne('/api/assets/connections').flush([]));

    it('deve mostrar o carregamento até a lista chegar', () => {
      expect(query('[aria-label="Carregando o patrimônio"]')).not.toBeNull();
      expect(text()).not.toContain('Nenhum ativo cadastrado');
      flushAssets();
      expect(query('[aria-label="Carregando o patrimônio"]')).toBeNull();
    });

    it('deve separar falha de patrimônio vazio e permitir tentar de novo', () => {
      spyOn(console, 'error');
      http.expectOne('/api/assets').flush({}, { status: 500, statusText: 'Erro' });

      expect(clean(query('[role="alert"]'))).toContain('O patrimônio não carregou');
      expect(text()).not.toContain('Nenhum ativo cadastrado');
      expect(text()).not.toContain('R$ 0,00');

      button('Tentar de novo').click();
      flushAssets([asset({})]);
      expect(query('[role="alert"]')).toBeNull();
      expect(text()).toContain('ATIVO FICTICIO');
    });

    it('deve explicar o primeiro passo quando não há ativos', () => {
      flushAssets();
      expect(text()).toContain('Nenhum ativo cadastrado');
      expect(text()).not.toContain('A casa tem hoje');
    });

    it('deve avisar que os valores podem estar velhos quando a recarga falha', () => {
      spyOn(console, 'error');
      flushAssets([asset({})]);
      button('Excluir: ATIVO FICTICIO').click();
      button('Excluir').click();
      http.expectOne('/api/assets/id-1').flush(null);
      http.expectOne('/api/assets').flush({}, { status: 500, statusText: 'Erro' });

      expect(clean(query('[role="alert"]'))).toContain('desatualizados');
      expect(text()).toContain('A casa tem hoje');
      button('Tentar de novo').click();
      flushAssets();
      expect(query('[role="alert"]')).toBeNull();
    });
  });

  describe('resposta e composição', () => {
    it('deve abrir com a soma dos ativos', () => {
      load([
        asset({ id: '1', currentValue: 100.1 }),
        asset({ id: '2', type: 'FUNDO', currentValue: 200.2 }),
      ]);
      expect(clean(query('[data-answer]'))).toContain('A casa tem hoje R$ 300,30');
    });

    const bank = asset({ source: 'PLUGGY', institution: 'Banco A' });
    const broker = asset({ source: 'PLUGGY', institution: 'Banco B' });
    const manual = asset({});
    for (const [assets, sentence] of [
      [[manual], 'É 1 ativo, cadastrado à mão.'],
      [[manual, manual], 'São 2 ativos, cadastrados à mão.'],
      [[bank], 'É 1 ativo, em 1 instituição.'],
      [[bank, broker], 'São 2 ativos, em 2 instituições.'],
      [[bank, bank, manual], 'São 3 ativos: 2 em 1 instituição e 1 cadastrado à mão.'],
      [[bank, broker, manual, manual], 'São 4 ativos: 2 em 2 instituições e 2 cadastrados à mão.'],
    ] as const) {
      it(`deve resumir em frase: ${sentence}`, () => {
        load(assets.map((a, i) => ({ ...a, id: `${i}` })));
        expect(clean(query('[data-answer]'))).toContain(sentence);
      });
    }

    it('deve agrupar por tipo, do maior para o menor, com a parte do total', () => {
      load([
        asset({ id: '1', type: 'RENDA_FIXA', currentValue: 200 }),
        asset({ id: '2', type: 'IMOVEL', currentValue: 700 }),
        asset({ id: '3', type: 'RENDA_FIXA', currentValue: 100 }),
      ]);

      expect(texts('[data-asset-group] > header')).toEqual([
        'Imóvel 70% do total R$ 700,00',
        'Renda fixa 30% do total R$ 300,00',
      ]);
      expect(query('[data-asset-group] .share-bar > span').style.width).toBe('70%');
    });

    it('deve ordenar os ativos do grupo do maior para o menor', () => {
      load([
        asset({ id: '1', name: 'MENOR', currentValue: 1 }),
        asset({ id: '2', name: 'MAIOR', currentValue: 2 }),
      ]);
      expect(texts('[data-asset-row] .asset-name')).toEqual(['MAIOR', 'MENOR']);
    });

    it('não deve arredondar para 0% um grupo que tem valor', () => {
      load([
        asset({ id: '1', type: 'IMOVEL', currentValue: 100000 }),
        asset({ id: '2', type: 'CONTA', currentValue: 10 }),
      ]);
      expect(texts('[data-asset-group] > header')).toEqual([
        'Imóvel mais de 99% do total R$ 100.000,00',
        'Conta menos de 1% do total R$ 10,00',
      ]);
    });

    it('deve mostrar a parte de cada instituição no total, e não na maior delas', () => {
      load([
        asset({ id: '1', source: 'PLUGGY', institution: 'Banco A', currentValue: 100 }),
        asset({ id: '2', currentValue: 300 }),
        asset({ id: '3', source: 'PLUGGY', institution: 'Banco B', currentValue: 600 }),
      ]);

      expect(texts('[data-institution]')).toEqual([
        'Banco B R$ 600,00 60% do total',
        'Cadastrado à mão R$ 300,00 30% do total',
        'Banco A R$ 100,00 10% do total',
      ]);
      expect(query('[data-institution] .share-bar > span').style.width).toBe('60%');
    });

    it('não deve juntar um banco chamado como o que foi cadastrado à mão', () => {
      load([
        asset({ id: '1', source: 'PLUGGY', institution: 'Cadastrado à mão', currentValue: 1 }),
        asset({ id: '2', currentValue: 1 }),
      ]);
      expect(texts('[data-institution]').length).toBe(2);
    });

    it('não deve dividir por zero quando nada tem valor', () => {
      load([asset({ currentValue: 0 })]);
      expect(texts('[data-asset-group] > header')).toEqual(['Ação 0% do total R$ 0,00']);
    });
  });

  describe('linha do ativo', () => {
    it('deve dizer onde está e de quem é', () => {
      load([
        asset({ id: '1', name: 'A', currentValue: 4, person: ana }),
        asset({ id: '2', name: 'B', currentValue: 3 }),
        asset({
          id: '3',
          name: 'C',
          currentValue: 2,
          source: 'PLUGGY',
          institution: 'Banco A',
          person: ana,
        }),
        asset({ id: '4', name: 'D', currentValue: 1, source: 'PLUGGY' }),
      ]);
      expect(texts('[data-asset-row] .asset-origin')).toEqual([
        'Cadastrado à mão · Pessoa Ficticia',
        'Cadastrado à mão',
        'Banco A · Pessoa Ficticia',
        'Banco não informado',
      ]);
    });

    it('deve oferecer Editar e Excluir só no que foi cadastrado à mão', () => {
      load([
        asset({ id: '1', name: 'MANUAL' }),
        asset({ id: '2', name: 'DO BANCO', source: 'PLUGGY', institution: 'Banco A' }),
      ]);
      expect(button('Editar: MANUAL').textContent!.trim()).toBe('Editar');
      expect(button('Excluir: MANUAL').textContent!.trim()).toBe('Excluir');
      expect(button('Editar: DO BANCO')).toBeUndefined();
      expect(button('Excluir: DO BANCO')).toBeUndefined();
    });
  });

  describe('formulário', () => {
    function dialog(): HTMLDialogElement {
      return query<HTMLDialogElement>('[data-form-dialog]');
    }

    function fillNew(): void {
      type('#asset-name', '  Terreno  ');
      type('#asset-type', 'IMOVEL');
      type('#asset-value', '8500000');
    }

    beforeEach(() => load([asset({ id: '1', name: 'COFRE', person: ana })]));

    it('deve criar com os dados limpos, da casa quando ninguém é escolhido', async () => {
      const opener = button('Novo Ativo');
      opener.focus();
      opener.click();
      expect(dialog().matches(':modal')).toBeTrue();
      expect(query<HTMLSelectElement>('#asset-person').selectedOptions[0].text).toBe('Da casa');
      fillNew();
      button('Criar ativo').click();

      const req = http.expectOne('/api/assets');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        name: 'Terreno',
        type: 'IMOVEL',
        currentValue: 85000,
        personId: null,
      });
      req.flush(asset({}));
      flushAssets([asset({})]);
      await fixture.whenStable();

      expect(dialog().open).toBeFalse();
      expect(document.activeElement).toBe(opener);
    });

    it('deve apontar cada campo que falta e levar o foco ao primeiro, sem enviar', async () => {
      button('Novo Ativo').click();
      expect(texts('[data-form-dialog] .ledger-error')).toEqual([]);
      button('Criar ativo').click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(texts('[data-form-dialog] .ledger-error')).toEqual([
        'Nome obrigatório',
        'Tipo obrigatório',
        'Valor atual obrigatório',
      ]);
      expect(document.activeElement).toBe(query('#asset-name'));
      http.expectNone('/api/assets');
    });

    it('deve recusar nome só com espaços e nome curto demais', () => {
      button('Novo Ativo').click();
      fillNew();
      type('#asset-name', '    ');
      button('Criar ativo').click();
      expect(texts('[data-form-dialog] .ledger-error')).toEqual(['Nome obrigatório']);
      type('#asset-name', ' A ');
      expect(texts('[data-form-dialog] .ledger-error')).toEqual(['Mínimo 2 caracteres']);
      http.expectNone('/api/assets');
    });

    it('deve aceitar valor zero', () => {
      button('Novo Ativo').click();
      fillNew();
      type('#asset-value', '000');
      button('Criar ativo').click();
      const req = http.expectOne('/api/assets');
      expect(req.request.body.currentValue).toBe(0);
      req.flush(asset({}));
      flushAssets();
    });

    it('deve editar a partir dos dados atuais', () => {
      button('Editar: COFRE').click();
      expect(query<HTMLInputElement>('#asset-name').value).toBe('COFRE');
      expect(query<HTMLSelectElement>('#asset-type').value).toBe('ACAO');
      expect(query<HTMLSelectElement>('#asset-person').value).toBe('p-1');
      type('#asset-person', '');
      button('Salvar alterações').click();

      const req = http.expectOne('/api/assets/1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body.personId).toBeNull();
      req.flush(asset({}));
      flushAssets();
    });

    it('deve manter o digitado e avisar dentro da janela quando salvar falha', () => {
      spyOn(console, 'error');
      button('Novo Ativo').click();
      fillNew();
      button('Criar ativo').click();
      http.expectOne('/api/assets').flush({}, { status: 500, statusText: 'Erro' });

      expect(dialog().open).toBeTrue();
      expect(clean(query('[data-form-dialog] [role="alert"]'))).toContain(
        'Não foi possível salvar',
      );
      expect(query<HTMLSelectElement>('#asset-type').value).toBe('IMOVEL');
      expect(button('Criar ativo').getAttribute('aria-disabled')).toBe('false');
    });

    it('deve enviar uma vez só e não fechar com Esc enquanto salva', () => {
      button('Novo Ativo').click();
      fillNew();
      button('Criar ativo').click();
      button('Salvando...').click();
      const cancel = new Event('cancel', { cancelable: true });
      dialog().dispatchEvent(cancel);
      expect(cancel.defaultPrevented).toBeTrue();

      http.expectOne('/api/assets').flush(asset({}));
      flushAssets();
    });

    it('deve deixar o Esc fechar e abrir de novo sem os erros de antes', async () => {
      button('Novo Ativo').click();
      button('Criar ativo').click();
      const cancel = new Event('cancel', { cancelable: true });
      dialog().dispatchEvent(cancel);
      expect(cancel.defaultPrevented).toBeFalse();
      const wasClosed = closed(dialog());
      dialog().close();
      await wasClosed;

      button('Novo Ativo').click();
      expect(dialog().open).toBeTrue();
      expect(texts('[data-form-dialog] .ledger-error')).toEqual([]);
    });
  });

  describe('exclusão', () => {
    beforeEach(() => load([asset({ id: '1', name: 'COFRE' })]));

    it('deve excluir só depois de confirmar e levar o foco ao título', async () => {
      button('Excluir: COFRE').click();
      const dialog = query<HTMLDialogElement>('[data-delete-dialog]');
      expect(dialog.matches(':modal')).toBeTrue();
      expect(clean(dialog)).toContain('Excluir “COFRE”?');
      expect(clean(dialog)).toContain('Não dá para desfazer');
      http.expectNone('/api/assets/1');

      button('Excluir').click();
      button('Excluindo...').click();
      const req = http.expectOne('/api/assets/1');
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
      flushAssets();
      await fixture.whenStable();

      expect(dialog.open).toBeFalse();
      expect(document.activeElement).toBe(query('h1'));
    });

    it('deve continuar na janela e dizer que não excluiu quando falha', () => {
      spyOn(console, 'error');
      button('Excluir: COFRE').click();
      button('Excluir').click();
      http.expectOne('/api/assets/1').flush({}, { status: 500, statusText: 'Erro' });

      expect(query<HTMLDialogElement>('[data-delete-dialog]').open).toBeTrue();
      expect(clean(query('[data-delete-dialog] [role="alert"]'))).toBe(
        'Não foi possível excluir. Tente de novo.',
      );
      expect(button('Excluir').getAttribute('aria-disabled')).toBe('false');
      expect(texts('[data-asset-row]').length).toBe(1);

      query('[data-delete-dialog] .btn-secondary').click();
      button('Excluir: COFRE').click();
      expect(query('[data-delete-dialog] [role="alert"]')).toBeNull();
    });
  });

  describe('bancos conectados', () => {
    it('não deve aparecer sem conexão configurada', () => {
      load([asset({})], []);
      expect(query('[data-banks]')).toBeNull();
      expect(text()).not.toContain('Pluggy');
    });

    it('deve avisar a falha e tentar de novo quando há ativo vindo de banco', () => {
      spyOn(console, 'error');
      const fail = () =>
        http
          .expectOne('/api/assets/connections')
          .flush({}, { status: 500, statusText: 'Server Error' });
      flushAssets([asset({ source: 'PLUGGY', institution: 'Banco Ficticio' })]);
      fail();
      fixture.detectChanges();
      expect(clean(query('[data-banks]')!)).toContain(
        'Não foi possível verificar os bancos conectados.',
      );

      button('Tentar de novo').click();
      fail();
      fixture.detectChanges();
      expect(button('Tentar de novo')).toBeDefined();

      button('Tentar de novo').click();
      http.expectOne('/api/assets/connections').flush([connectionStatus({})]);
      fixture.detectChanges();
      expect(clean(query('[data-banks]')!)).not.toContain('Não foi possível verificar');
      TestBed.tick();
      expect(document.activeElement).toBe(button('Atualizar valores'));
    });

    it('não deve aparecer sem ativo de banco enquanto as conexões não chegam nem quando falham', () => {
      spyOn(console, 'error');
      flushAssets([asset({})]);
      expect(query('[data-banks]')).toBeNull();
      http
        .expectOne('/api/assets/connections')
        .flush({}, { status: 500, statusText: 'Server Error' });
      expect(query('[data-banks]')).toBeNull();
    });

    it('deve aparecer mesmo sem nenhum ativo, para buscar os primeiros', () => {
      load([], [connectionStatus({})]);
      expect(button('Atualizar valores')).toBeDefined();
      expect(text()).toContain('Nenhum ativo cadastrado');
    });

    for (const [now, last, label] of [
      ['2026-01-31T07:00:30', '2026-01-31T07:00:05', 'Atualizado agora'],
      ['2026-01-31T07:20:00', '2026-01-31T07:00:05', 'Atualizado há 19 min'],
      ['2026-01-31T09:30:00', '2026-01-31T07:00:05', 'Atualizado há 2 h'],
      ['2026-02-03T07:20:00', '2026-01-31T07:00:05', 'Atualizado em 31/01'],
      ['2026-02-03T07:20:00', null, 'Ainda não foi atualizado'],
    ] as const) {
      it(`deve mostrar em cada banco: ${label}`, () => {
        jasmine.clock().install();
        jasmine.clock().mockDate(new Date(now));
        load([], [connectionStatus({ lastSuccessAt: last })]);
        expect(texts('[data-bank]')).toEqual([`Banco Ficticio ${label}`]);
      });
    }

    it('deve mostrar o erro do banco em palavras, junto de quando atualizou', () => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date('2026-02-03T07:20:00'));
      load(
        [],
        [
          connectionStatus({
            lastSuccessAt: '2026-01-31T07:00:05',
            lastError: 'USER_AUTHORIZATION_EXPIRED',
          }),
          connectionStatus({ institution: 'Outro', lastError: 'CODIGO_NOVO' }),
        ],
      );
      expect(texts('[data-bank]')).toEqual([
        'Banco Ficticio Atualizado em 31/01 A autorização do banco expirou. Renove no Pluggy Passport.',
        'Outro Ainda não foi atualizado Não foi possível atualizar (CODIGO_NOVO).',
      ]);
    });
  });

  describe('atualizar valores', () => {
    let toast: ToastService;

    const allSuccess: AssetSyncResult = {
      syncedAt: '2026-01-31T07:00:05',
      connections: [
        connectionResult({ imported: 3, totalValue: 1000 }),
        connectionResult({ institution: 'Outro Banco', imported: 1, totalValue: 234.56 }),
      ],
    };

    const partial: AssetSyncResult = {
      syncedAt: '2026-01-31T07:00:05',
      connections: [
        connectionResult({
          imported: 3,
          totalValue: 1234.56,
          ignored: [
            { name: 'Fundo Resgatado X', reason: 'WITHDRAWN' },
            { name: 'Conta Zerada Y', reason: 'ZERO_BALANCE' },
            { name: 'CDB Antigo Z', reason: 'STALE' },
            { name: 'Cartao W', reason: 'CREDIT_ACCOUNT' },
          ],
        }),
        connectionResult({
          institution: 'Corretora Ficticia',
          status: 'FAILED',
          error: 'CLIENT_SECRET_EXPIRED',
        }),
        connectionResult({ institution: 'Outra', status: 'FAILED', error: 'CODIGO_NOVO' }),
      ],
    };

    function details(): HTMLDialogElement {
      return query<HTMLDialogElement>('[data-sync-details]');
    }

    function sync(result: AssetSyncResult): void {
      button('Atualizar valores').click();
      http.expectOne('/api/assets/sync').flush(result);
      load([asset({})], [connectionStatus({})]);
    }

    beforeEach(() => {
      load([], [connectionStatus({})]);
      toast = TestBed.inject(ToastService);
    });

    it('deve enviar uma vez só, manter o foco e recarregar ativos e conexões', () => {
      button('Atualizar valores').focus();
      button('Atualizar valores').click();
      const busy = button('Atualizando...');
      expect(busy.getAttribute('aria-disabled')).toBe('true');
      expect(document.activeElement).toBe(busy);
      busy.click();

      const req = http.expectOne('/api/assets/sync');
      expect(req.request.method).toBe('POST');
      req.flush(allSuccess);
      load([asset({})], [connectionStatus({})]);
      expect(texts('[data-asset-row]').length).toBe(1);
      expect(button('Atualizar valores').getAttribute('aria-disabled')).toBe('false');
    });

    it('deve avisar em frase quando tudo deu certo', () => {
      sync(allSuccess);
      const last = toast.toasts().at(-1)!;
      expect(last.type).toBe('success');
      expect(last.message.replace(/\s+/g, ' ')).toBe(
        'Valores atualizados: R$ 1.234,56 em 2 instituições.',
      );
      expect(details().open).toBeFalse();
    });

    it('deve nomear quem falhou em um aviso que não some sozinho', () => {
      const actionable = spyOn(toast, 'actionable').and.callThrough();
      sync(partial);
      const [message, kind, action, options] = actionable.calls.mostRecent().args;
      expect(message).toBe('Não foi possível atualizar Corretora Ficticia, Outra.');
      expect(kind).toBe('warning');
      expect(action.label).toBe('Ver detalhes');
      expect(options).toEqual({ sticky: true });
    });

    it('deve explicar nos detalhes o que veio, o que ficou de fora e o que falhou', () => {
      sync(partial);
      toast.toasts().at(-1)!.action!.onClick();
      fixture.detectChanges();

      expect(details().matches(':modal')).toBeTrue();
      const content = clean(details());
      expect(content).toContain('Banco Ficticio 3 ativos, R$ 1.234,56');
      expect(content).toContain('Fundo Resgatado X: resgatado');
      expect(content).toContain('Conta Zerada Y: saldo zerado');
      expect(content).toContain('CDB Antigo Z: valor desatualizado há mais de 30 dias');
      expect(content).toContain('Cartao W: cartão de crédito');
      expect(content).toContain('A chave da Pluggy expirou. Gere outra no Pluggy Passport.');
      expect(content).toContain('Não foi possível atualizar (CODIGO_NOVO).');
    });

    it('deve manter os detalhes ao alcance depois que o aviso some', () => {
      expect(button('Ver a última atualização')).toBeUndefined();
      sync(allSuccess);
      button('Ver a última atualização').click();
      fixture.detectChanges();
      expect(details().open).toBeTrue();
    });

    it('deve devolver o foco a Atualizar valores quando os detalhes fecham', async () => {
      sync(partial);
      toast.toasts().at(-1)!.action!.onClick();
      fixture.detectChanges();
      const wasClosed = closed(details());
      button('Fechar').click();
      await wasClosed;
      fixture.detectChanges();

      expect(document.activeElement).toBe(button('Atualizar valores'));
    });

    it('deve devolver o foco a Ver a última atualização quando os detalhes abriram por ela', async () => {
      sync(allSuccess);
      const opener = button('Ver a última atualização');
      opener.focus();
      opener.click();
      fixture.detectChanges();
      const wasClosed = closed(details());
      button('Fechar').click();
      await wasClosed;
      fixture.detectChanges();

      expect(document.activeElement).toBe(opener);
    });

    it('não deve acumular avisos nem abrir detalhes velhos durante uma nova atualização', () => {
      sync(partial);
      const stale = toast.toasts().at(-1)!.action!;
      button('Atualizar valores').click();
      stale.onClick();
      expect(details().open).toBeFalse();
      http.expectOne('/api/assets/sync').flush(allSuccess);
      load([], [connectionStatus({})]);

      expect(details().open).toBeFalse();
      expect(toast.toasts().length).toBe(1);
    });

    it('deve mostrar a mensagem do backend quando já há uma atualização em andamento', () => {
      button('Atualizar valores').click();
      http
        .expectOne('/api/assets/sync')
        .flush(
          { status: 409, message: 'Sincronização já em andamento' },
          { status: 409, statusText: 'Conflict' },
        );

      expect(toast.toasts().map((t) => t.message)).toEqual(['Sincronização já em andamento']);
      expect(button('Atualizar valores').getAttribute('aria-disabled')).toBe('false');
    });
  });
});
