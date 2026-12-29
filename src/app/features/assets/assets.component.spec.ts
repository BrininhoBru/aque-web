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
import { ThemeService } from '../../core/services/theme.service';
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
  let component: AssetsComponent;
  let fixture: ComponentFixture<AssetsComponent>;
  let http: HttpTestingController;

  function text(): string {
    fixture.detectChanges();
    // normaliza espaços: o Intl formata BRL com espaço não separável e o template quebra linhas
    return (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
  }

  function query<T extends HTMLElement>(selector: string): T | null {
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(selector) as T | null;
  }

  function syncButton(): HTMLButtonElement {
    return query<HTMLButtonElement>('[data-sync-button]')!;
  }

  function flushInitialLoad(
    assets: Asset[] = [],
    connections: PluggyConnectionStatus[] = [],
  ): void {
    http.expectOne('/api/assets').flush(assets);
    http.expectOne('/api/assets/net-worth').flush({ totalValue: 0 });
    http.expectOne('/api/assets/connections').flush(connections);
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
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('/api/persons').flush([]);
  });

  afterEach(() => {
    http.verify();
    // o effect do ThemeService grava o tema no localStorage e no <html>; não deixa vazar
    localStorage.removeItem('aque_theme');
    document.documentElement.classList.remove('dark');
  });

  describe('formulário e composição', () => {
    beforeEach(() => flushInitialLoad());

    it('deve repintar o gráfico de alocação quando o tema muda', () => {
      const theme = TestBed.inject(ThemeService);
      theme.dark.set(false);
      const light = component.allocationChartOptions();

      theme.dark.set(true);
      const dark = component.allocationChartOptions();

      expect(dark.colors).not.toEqual(light.colors);
      expect(dark.chart.foreColor).not.toEqual(light.chart.foreColor);
      expect(dark.tooltip.theme).toBe('dark');
    });

    it('deve marcar inválido quando o nome é só espaços em branco', () => {
      component.assetForm.name().value.set('   ');
      expect(component.assetForm.name().valid()).toBeFalse();
    });

    it('deve manter válido quando o nome é real e o valor não é negativo', () => {
      component.assetForm.name().value.set('ATIVO FICTICIO');
      component.assetForm.currentValue().value.set(314.48);
      expect(component.formValid()).toBeTrue();
    });

    it('deve marcar inválido quando o valor atual é negativo', () => {
      component.assetForm.name().value.set('ATIVO FICTICIO');
      component.assetForm.currentValue().value.set(-1);
      expect(component.formValid()).toBeFalse();
    });

    it('deve agrupar o patrimônio por tipo quando há ativos de tipos diferentes', () => {
      const assets: Asset[] = [
        asset({ id: '1', type: 'ACAO', currentValue: 100 }),
        asset({ id: '2', type: 'FUNDO', currentValue: 50 }),
        asset({ id: '3', type: 'ACAO', currentValue: 250 }),
      ];
      component.assets.set(assets);

      const allocation = component.allocationByType();
      expect(allocation.length).toBe(2);
      expect(allocation.find((a) => a.type === 'ACAO')?.total).toBe(350);
      expect(allocation.find((a) => a.type === 'ACAO')?.share).toBe(87.5);
      expect(allocation.find((a) => a.type === 'FUNDO')?.items).toEqual([assets[1]]);
    });

    it('deve agrupar por instituição do maior pro menor e mandar ativo sem instituição pra Manual', () => {
      component.assets.set([
        asset({ id: '1', institution: 'Banco A', currentValue: 100 }),
        asset({ id: '2', institution: null, currentValue: 50 }),
        asset({ id: '3', institution: 'Banco B', currentValue: 400 }),
        asset({ id: '4', institution: 'Banco A', currentValue: 100 }),
      ]);

      expect(component.allocationByInstitution()).toEqual([
        { institution: 'Banco B', total: 400, share: 100 },
        { institution: 'Banco A', total: 200, share: 50 },
        { institution: 'Manual', total: 50, share: 12.5 },
      ]);
    });

    it('deve mostrar o percentual de cada tipo na legenda do gráfico', () => {
      component.assets.set([
        asset({ id: '1', type: 'ACAO', currentValue: 75 }),
        asset({ id: '2', type: 'FUNDO', currentValue: 25 }),
      ]);
      const formatter = component.allocationChartOptions().legend.formatter!;
      expect(formatter('Ação', { seriesIndex: 0 })).toBe('Ação · 75%');
      expect(formatter('Fundo', { seriesIndex: 1 })).toBe('Fundo · 25%');
    });

    it('não deve repetir o total no centro do gráfico já que ele está no destaque', () => {
      expect(component.allocationChartOptions().plotOptions.pie?.donut?.labels?.show).toBeFalse();
    });

    it('deve oferecer o tipo Conta no formulário quando o modal abre', () => {
      component.openCreate();
      expect(text()).toContain('Conta');
    });

    it('deve rotular CONTA como Conta no gráfico de composição quando há ativo do tipo', () => {
      component.assets.set([asset({ type: 'CONTA' })]);
      expect(component.allocationChartOptions().labels).toEqual(['Conta']);
    });

    it('deve mostrar o grupo Conta com subtotal na lista quando há ativo do tipo', () => {
      component.assets.set([asset({ type: 'CONTA', currentValue: 42 })]);
      const group = query('[data-asset-group]')!;
      const content = group.textContent!.replace(/\s+/g, ' ');
      expect(content).toContain('Conta');
      expect(content).toContain('R$ 42,00');
    });

    it('não deve ter alternância Dashboard/Relatório quando há ativos', () => {
      component.assets.set([asset({})]);
      const content = text();
      expect(content).not.toContain('Dashboard');
      expect(content).not.toContain('Relatório');
    });

    it('deve resumir quantidade de ativos e instituições abaixo do total quando há ativos', () => {
      component.assets.set([
        asset({ id: '1', institution: 'Banco A' }),
        asset({ id: '2', institution: 'Banco B' }),
        asset({ id: '3', institution: null }),
      ]);
      expect(text()).toContain('3 ativos em 3 instituições');
    });

    it('não deve mencionar a B3 quando não há ativos', () => {
      const content = text();
      expect(content).not.toContain('B3');
      expect(content).toContain('Cadastre ativos manualmente ou sincronize com a Pluggy.');
    });

    it('não deve ter input de arquivo quando a tela renderiza', () => {
      fixture.detectChanges();
      const inputs = Array.from(
        fixture.nativeElement.querySelectorAll('input'),
      ) as HTMLInputElement[];
      expect(inputs.some((input) => input.type === 'file')).toBeFalse();
    });
  });

  describe('sincronização', () => {
    let toast: ToastService;

    beforeEach(() => {
      flushInitialLoad();
      toast = TestBed.inject(ToastService);
    });

    const allSuccess: AssetSyncResult = {
      syncedAt: '2026-01-31T07:00:05',
      connections: [
        connectionResult({ institution: 'Banco Ficticio', imported: 3, totalValue: 1000 }),
        connectionResult({ institution: 'Outro Banco', imported: 1, totalValue: 234.56 }),
      ],
    };

    const result: AssetSyncResult = {
      syncedAt: '2026-01-31T07:00:05',
      connections: [
        connectionResult({
          institution: 'Banco Ficticio',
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
          error: 'USER_AUTHORIZATION_EXPIRED',
        }),
        connectionResult({
          institution: 'Outra Ficticia',
          status: 'FAILED',
          error: 'ALGUM_CODIGO_NOVO',
        }),
      ],
    };

    function clickSyncAndFlush(body: AssetSyncResult = result): void {
      syncButton().click();
      http.expectOne('/api/assets/sync').flush(body);
      flushInitialLoad();
      fixture.detectChanges();
    }

    function openDetails(body: AssetSyncResult = result): string {
      clickSyncAndFlush(body);
      const last = toast.toasts().at(-1)!;
      last.action!.onClick();
      return text();
    }

    it('deve chamar POST /api/assets/sync quando clica em Sincronizar', () => {
      const button = syncButton();
      expect(button.textContent?.trim()).toBe('Sincronizar');

      button.click();

      const req = http.expectOne('/api/assets/sync');
      expect(req.request.method).toBe('POST');
      req.flush(result);
      flushInitialLoad();
    });

    it('deve mostrar Sincronizando... e desabilitar o botão quando a requisição está em andamento', () => {
      syncButton().click();

      const button = syncButton();
      expect(button.textContent?.trim()).toBe('Sincronizando...');
      expect(button.disabled).toBeTrue();

      http.expectOne('/api/assets/sync').flush(result);
      flushInitialLoad();
      expect(syncButton().disabled).toBeFalse();
    });

    it('deve recarregar ativos, patrimônio total e conexões quando o sync retorna 200', () => {
      syncButton().click();
      http.expectOne('/api/assets/sync').flush(result);

      // expectOne falha se alguma das três recargas não acontecer
      http.expectOne('/api/assets').flush([asset({ id: 'novo' })]);
      http.expectOne('/api/assets/net-worth').flush({ totalValue: 100 });
      http.expectOne('/api/assets/connections').flush([connectionStatus({})]);

      expect(component.assets().length).toBe(1);
      expect(component.netWorth()).toBe(100);
      expect(component.connections()?.length).toBe(1);
    });

    it('não deve mostrar o resultado no corpo da página quando o sync retorna 200', () => {
      clickSyncAndFlush();
      expect(component.syncResult()).toEqual(result);
      expect(text()).not.toContain('Banco Ficticio: 3 ativo(s)');
    });

    it('deve mostrar toast de sucesso com instituições e total quando todas as conexões funcionam', () => {
      spyOn(toast, 'actionable').and.callThrough();
      clickSyncAndFlush(allSuccess);

      const [message, type, action, options] = (toast.actionable as jasmine.Spy).calls.mostRecent()
        .args;
      expect(message.replace(/\s+/g, ' ')).toBe('Sincronizado · 2 instituições · R$ 1.234,56');
      expect(type).toBe('success');
      expect(action.label).toBe('Ver detalhes');
      expect(options?.sticky).toBeFalsy();
    });

    it('deve mostrar aviso fixo nomeando as instituições que falharam quando alguma conexão falha', () => {
      spyOn(toast, 'actionable').and.callThrough();
      clickSyncAndFlush();

      const [message, type, action, options] = (toast.actionable as jasmine.Spy).calls.mostRecent()
        .args;
      expect(message).toBe('Sincronização com falha em Corretora Ficticia, Outra Ficticia');
      expect(type).toBe('warning');
      expect(action.label).toBe('Ver detalhes');
      expect(options).toEqual({ sticky: true });
    });

    it('deve abrir o painel com instituição, quantidade e total quando clica em Ver detalhes', () => {
      expect(openDetails()).toContain('Banco Ficticio: 3 ativo(s) · R$ 1.234,56');
    });

    it('deve listar cada ignorado com o rótulo do motivo no painel de detalhes', () => {
      const content = openDetails();
      expect(content).toContain('Fundo Resgatado X — resgatado');
      expect(content).toContain('Conta Zerada Y — saldo zerado');
      expect(content).toContain('CDB Antigo Z — valor desatualizado há mais de 30 dias');
      expect(content).toContain('Cartao W — cartão de crédito');
    });

    it('deve mostrar o rótulo do erro no painel quando a conexão falhou com código conhecido', () => {
      expect(openDetails()).toContain(
        'Corretora Ficticia: falhou — autorização do banco expirou — renove no Pluggy Passport',
      );
    });

    it('deve mostrar o código cru no painel quando a conexão falhou com código desconhecido', () => {
      expect(openDetails()).toContain('Outra Ficticia: falhou — ALGUM_CODIGO_NOVO');
    });

    it('deve pintar a linha de cor de erro no painel quando a conexão falhou', () => {
      openDetails();
      const failed = Array.from(
        fixture.nativeElement.querySelectorAll('li') as NodeListOf<HTMLElement>,
      ).find((li) => li.textContent?.includes('Corretora Ficticia: falhou'))!;
      expect(failed.getAttribute('style')).toContain('--color-ledger-negative');
    });

    it('deve fechar o painel quando clica em fechar', () => {
      openDetails();
      query<HTMLButtonElement>('[aria-label="Fechar detalhes da sincronização"]')!.click();
      expect(text()).not.toContain('Banco Ficticio: 3 ativo(s)');
    });

    it('deve abrir o painel como dialog modal quando clica em Ver detalhes', () => {
      openDetails();
      const dialog = query<HTMLDialogElement>('dialog[data-sync-details]')!;
      expect(dialog.open).toBeTrue();
      expect(dialog.matches(':modal')).toBeTrue();
    });

    it('deve fechar o painel e devolver o foco ao Sincronizar quando o dialog fecha (Escape nativo)', async () => {
      openDetails();
      const dialog = query<HTMLDialogElement>('dialog[data-sync-details]')!;

      // o evento close vem numa task própria, sem ordem garantida em relação a timers
      const closed = new Promise((resolve) =>
        dialog.addEventListener('close', resolve, { once: true }),
      );
      dialog.close(); // o Escape nativo dispara o mesmo evento close
      await closed;

      expect(component.showSyncDetails()).toBeFalse();
      expect(text()).not.toContain('Banco Ficticio: 3 ativo(s)');
      expect(document.activeElement).toBe(syncButton());
    });

    it('não deve acumular avisos fixos quando sincroniza de novo depois de uma falha', () => {
      clickSyncAndFlush();
      clickSyncAndFlush();
      expect(toast.toasts().length).toBe(1);
    });

    it('não deve abrir o painel sozinho quando um toast antigo é clicado durante uma nova sync', () => {
      clickSyncAndFlush();
      const staleAction = toast.toasts().at(-1)!.action!;

      syncButton().click();
      staleAction.onClick();
      http.expectOne('/api/assets/sync').flush(allSuccess);
      flushInitialLoad();

      expect(component.showSyncDetails()).toBeFalse();
      expect(query('dialog[data-sync-details]')?.hasAttribute('open')).toBeFalse();
    });

    it('deve mostrar toast com o message do backend e nenhum resultado quando o sync retorna 409', () => {
      spyOn(toast, 'error');
      spyOn(toast, 'actionable');

      syncButton().click();
      http.expectOne('/api/assets/sync').flush(
        {
          status: 409,
          message: 'Sincronização já em andamento',
          timestamp: '2026-01-31T07:00:05',
        },
        { status: 409, statusText: 'Conflict' },
      );

      expect(toast.error).toHaveBeenCalledOnceWith('Sincronização já em andamento');
      expect(toast.actionable).not.toHaveBeenCalled();
      expect(component.syncResult()).toBeNull();
      expect(syncButton().disabled).toBeFalse();
    });

    it('deve fechar o painel anterior quando um novo sync começa', () => {
      openDetails();

      syncButton().click();
      expect(text()).not.toContain('Banco Ficticio: 3 ativo(s)');
      http
        .expectOne('/api/assets/sync')
        .flush(
          { status: 409, message: 'Sincronização já em andamento' },
          { status: 409, statusText: 'Conflict' },
        );

      expect(component.syncResult()).toBeNull();
    });
  });

  describe('estado das conexões', () => {
    function openConnections(): string {
      query<HTMLButtonElement>('[data-connections-button]')!.click();
      return text();
    }

    afterEach(() => jasmine.clock().uninstall());

    it('deve fechar o status das conexões com Escape e devolver o foco ao botão', () => {
      flushInitialLoad([], [connectionStatus({})]);
      const button = query<HTMLButtonElement>('[data-connections-button]')!;
      button.click();
      fixture.detectChanges();

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      expect(component.showConnections()).toBeFalse();
      expect(document.activeElement).toBe(button);
    });

    it('deve expor o status das conexões como disclosure, não como dialog', () => {
      flushInitialLoad([], [connectionStatus({})]);
      const button = query<HTMLButtonElement>('[data-connections-button]')!;
      button.click();
      const panel = query<HTMLElement>(`#${button.getAttribute('aria-controls')}`);
      expect(panel).not.toBeNull();
      expect(panel!.getAttribute('role')).not.toBe('dialog');
    });

    it('não deve mostrar o status das conexões quando elas ainda não chegaram', () => {
      expect(query('[data-connections-button]')).toBeNull();
      expect(text()).not.toContain('Pluggy não configurada');
      flushInitialLoad();
    });

    it('não deve mostrar Pluggy não configurada quando o GET de conexões falha', () => {
      spyOn(console, 'error'); // o errorInterceptor loga 5xx; silencia no relatório do teste
      http.expectOne('/api/assets').flush([]);
      http.expectOne('/api/assets/net-worth').flush({ totalValue: 0 });
      http
        .expectOne('/api/assets/connections')
        .flush(
          { status: 500, message: 'Erro interno' },
          { status: 500, statusText: 'Server Error' },
        );

      expect(component.connections()).toBeNull();
      expect(text()).not.toContain('Pluggy não configurada');
    });

    it('deve mostrar Atualizado há N h a partir da sincronização mais recente', () => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date('2026-01-31T09:30:00'));
      flushInitialLoad(
        [],
        [
          connectionStatus({ lastSuccessAt: '2026-01-31T07:00:05' }),
          connectionStatus({ institution: 'Outro', lastSuccessAt: '2026-01-30T07:00:05' }),
        ],
      );
      expect(text()).toContain('Atualizado há 2 h');
    });

    it('deve mostrar Atualizado há N min quando sincronizou há menos de uma hora', () => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date('2026-01-31T07:20:00'));
      flushInitialLoad([], [connectionStatus({ lastSuccessAt: '2026-01-31T07:00:05' })]);
      expect(text()).toContain('Atualizado há 19 min');
    });

    it('deve mostrar Atualizado em dd/MM quando sincronizou há mais de um dia', () => {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date('2026-02-03T07:20:00'));
      flushInitialLoad([], [connectionStatus({ lastSuccessAt: '2026-01-31T07:00:05' })]);
      expect(text()).toContain('Atualizado em 31/01');
    });

    it('deve mostrar Nunca sincronizado quando nenhuma conexão sincronizou', () => {
      flushInitialLoad([], [connectionStatus({})]);
      expect(text()).toContain('Nunca sincronizado');
    });

    it('deve listar atualizado dd/MM HH:mm no popover quando a conexão já sincronizou', () => {
      flushInitialLoad([], [connectionStatus({ lastSuccessAt: '2026-01-31T07:00:05' })]);
      expect(openConnections()).toContain('Banco Ficticio · atualizado 31/01 07:00');
    });

    it('deve listar nunca sincronizado no popover quando a conexão nunca sincronizou', () => {
      flushInitialLoad([], [connectionStatus({})]);
      expect(openConnections()).toContain('Banco Ficticio · nunca sincronizado');
    });

    it('deve mostrar o rótulo do erro no popover quando a conexão tem lastError', () => {
      flushInitialLoad(
        [],
        [
          connectionStatus({
            lastAttemptAt: '2026-01-31T07:00:05',
            lastError: 'CLIENT_SECRET_EXPIRED',
          }),
        ],
      );
      expect(openConnections()).toContain('chave da Pluggy expirou — gere outra no Passport');
    });

    it('deve marcar o botão Sincronizar com indicador de erro quando alguma conexão tem lastError', () => {
      flushInitialLoad([], [connectionStatus({ lastError: 'PLUGGY_UNAVAILABLE' })]);
      expect(query('[data-sync-button] [data-error-dot]')).not.toBeNull();
    });

    it('não deve marcar o botão Sincronizar quando nenhuma conexão tem erro', () => {
      flushInitialLoad([], [connectionStatus({ lastSuccessAt: '2026-01-31T07:00:05' })]);
      expect(query('[data-sync-button] [data-error-dot]')).toBeNull();
    });

    it('deve mostrar Pluggy não configurada quando a lista de conexões é vazia', () => {
      flushInitialLoad([], []);
      expect(text()).toContain('Pluggy não configurada');
      expect(syncButton()).toBeTruthy();
    });
  });

  describe('tabela de ativos', () => {
    const manual = asset({ id: 'm1', name: 'Manual Ficticio', source: 'MANUAL' });
    const pluggy = asset({
      id: 'p1',
      name: 'Pluggy Ficticio',
      source: 'PLUGGY',
      institution: 'Banco Ficticio',
      purchaseDate: '2025-03-15',
    });

    function row(name: string): HTMLElement {
      fixture.detectChanges();
      return (
        Array.from(fixture.nativeElement.querySelectorAll('[data-asset-row]')) as HTMLElement[]
      ).find((r) => r.textContent?.includes(name))!;
    }

    function rowButtons(name: string): string[] {
      return Array.from(row(name).querySelectorAll('button')).map(
        (b) => b.getAttribute('title') ?? '',
      );
    }

    beforeEach(() => flushInitialLoad([manual, pluggy]));

    it('não deve ter Editar/Excluir quando o ativo vem da Pluggy', () => {
      expect(rowButtons('Pluggy Ficticio')).toEqual([]);
    });

    it('deve ter Editar/Excluir quando o ativo é manual', () => {
      expect(rowButtons('Manual Ficticio')).toEqual(['Editar', 'Excluir']);
    });

    it('deve marcar o ativo manual com o selo manual', () => {
      expect(row('Manual Ficticio').textContent).toContain('manual');
      expect(row('Pluggy Ficticio').textContent).not.toContain('manual');
    });

    it('deve exibir a instituição quando preenchida', () => {
      expect(
        row('Pluggy Ficticio').querySelector('[data-col="institution"]')?.textContent?.trim(),
      ).toBe('Banco Ficticio');
    });

    it('deve exibir — em instituição quando é nula', () => {
      expect(
        row('Manual Ficticio').querySelector('[data-col="institution"]')?.textContent?.trim(),
      ).toBe('—');
    });
  });
});
