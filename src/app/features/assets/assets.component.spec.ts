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

  function syncButton(): HTMLButtonElement {
    fixture.detectChanges();
    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    return buttons.find((b) => /Sincroniz/.test(b.textContent ?? ''))!;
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

  afterEach(() => http.verify());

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
        asset({ id: '3', type: 'ACAO', currentValue: 200 }),
      ];
      component.assets.set(assets);

      const allocation = component.allocationByType();
      expect(allocation.length).toBe(2);
      expect(allocation.find((a) => a.type === 'ACAO')?.total).toBe(300);
      expect(allocation.find((a) => a.type === 'FUNDO')?.items).toEqual([assets[1]]);
    });

    it('deve oferecer o tipo Conta no formulário quando o modal abre', () => {
      component.openCreate();
      expect(text()).toContain('Conta');
    });

    it('deve rotular CONTA como Conta no gráfico de composição quando há ativo do tipo', () => {
      component.assets.set([asset({ type: 'CONTA' })]);
      expect(component.allocationChartOptions().labels).toEqual(['Conta']);
    });

    it('deve agrupar CONTA como Conta no relatório quando há ativo do tipo', () => {
      component.assets.set([asset({ type: 'CONTA', currentValue: 42 })]);
      component.setViewMode('RELATORIO');
      expect(text()).toContain('Subtotal Conta');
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
    beforeEach(() => flushInitialLoad());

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

    it('deve chamar POST /api/assets/sync quando clica em Sincronizar agora', () => {
      const button = syncButton();
      expect(button.textContent?.trim()).toBe('Sincronizar agora');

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

    it('deve mostrar o bloco de resultado quando o sync retorna 200', () => {
      clickSyncAndFlush();
      expect(component.syncResult()).toEqual(result);
      expect(text()).toContain('Banco Ficticio: 3 ativo(s) · R$');
    });

    it('deve mostrar instituição, quantidade e total quando a conexão teve sucesso', () => {
      clickSyncAndFlush();
      expect(text()).toContain('Banco Ficticio: 3 ativo(s) · R$ 1.234,56');
    });

    it('deve listar cada ignorado com o rótulo do motivo quando a conexão teve sucesso', () => {
      clickSyncAndFlush();
      const content = text();
      expect(content).toContain('Fundo Resgatado X — resgatado');
      expect(content).toContain('Conta Zerada Y — saldo zerado');
      expect(content).toContain('CDB Antigo Z — valor desatualizado há mais de 30 dias');
      expect(content).toContain('Cartao W — cartão de crédito');
    });

    it('deve mostrar o rótulo do erro quando a conexão falhou com código conhecido', () => {
      clickSyncAndFlush();
      expect(text()).toContain(
        'Corretora Ficticia: falhou — autorização do banco expirou — renove no Pluggy Passport',
      );
    });

    it('deve mostrar o código cru quando a conexão falhou com código desconhecido', () => {
      clickSyncAndFlush();
      expect(text()).toContain('Outra Ficticia: falhou — ALGUM_CODIGO_NOVO');
    });

    it('deve pintar a linha de cor de erro quando a conexão falhou', () => {
      clickSyncAndFlush();
      const failed = Array.from(
        fixture.nativeElement.querySelectorAll('li') as NodeListOf<HTMLElement>,
      ).find((li) => li.textContent?.includes('Corretora Ficticia: falhou'))!;
      expect(failed.getAttribute('style')).toContain('--color-ledger-negative');
    });

    it('deve mostrar toast com o message do backend e nenhum bloco quando o sync retorna 409', () => {
      const toast = TestBed.inject(ToastService);
      spyOn(toast, 'error');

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
      expect(component.syncResult()).toBeNull();
      expect(text()).not.toContain('falhou');
      expect(syncButton().disabled).toBeFalse();
    });

    it('deve esconder o bloco anterior quando um novo sync falha com 409', () => {
      clickSyncAndFlush();

      syncButton().click();
      expect(text()).not.toContain('Banco Ficticio: 3 ativo(s)');
      http
        .expectOne('/api/assets/sync')
        .flush(
          { status: 409, message: 'Sincronização já em andamento' },
          { status: 409, statusText: 'Conflict' },
        );

      expect(component.syncResult()).toBeNull();
      expect(text()).not.toContain('Banco Ficticio: 3 ativo(s)');
    });

    it('deve fechar o bloco de resultado quando clica no ✕', () => {
      clickSyncAndFlush();
      const dismiss = (
        Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[]
      ).find((b) => b.getAttribute('aria-label') === 'Fechar resultado da sincronização')!;

      dismiss.click();

      expect(component.syncResult()).toBeNull();
      expect(text()).not.toContain('Banco Ficticio: 3 ativo(s)');
    });
  });

  describe('estado das conexões', () => {
    it('não deve mostrar Pluggy não configurada quando as conexões ainda não chegaram', () => {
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

    it('deve mostrar atualizado dd/MM HH:mm quando a conexão já sincronizou', () => {
      flushInitialLoad([], [connectionStatus({ lastSuccessAt: '2026-01-31T07:00:05' })]);
      expect(text()).toContain('Banco Ficticio · atualizado 31/01 07:00');
    });

    it('deve mostrar nunca sincronizado quando a conexão nunca sincronizou', () => {
      flushInitialLoad([], [connectionStatus({})]);
      expect(text()).toContain('Banco Ficticio · nunca sincronizado');
    });

    it('deve mostrar o rótulo do erro quando a conexão tem lastError', () => {
      flushInitialLoad(
        [],
        [
          connectionStatus({
            lastAttemptAt: '2026-01-31T07:00:05',
            lastError: 'CLIENT_SECRET_EXPIRED',
          }),
        ],
      );
      expect(text()).toContain('chave da Pluggy expirou — gere outra no Passport');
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

    function rowButtons(name: string): string[] {
      fixture.detectChanges();
      const row = (
        Array.from(fixture.nativeElement.querySelectorAll('[data-asset-row]')) as HTMLElement[]
      ).find((r) => r.textContent?.includes(name))!;
      return Array.from(row.querySelectorAll('button')).map((b) => b.getAttribute('title') ?? '');
    }

    beforeEach(() => flushInitialLoad([manual, pluggy]));

    it('não deve ter Editar/Excluir quando o ativo vem da Pluggy no Dashboard', () => {
      expect(rowButtons('Pluggy Ficticio')).toEqual([]);
    });

    it('deve ter Editar/Excluir quando o ativo é manual no Dashboard', () => {
      expect(rowButtons('Manual Ficticio')).toEqual(['Editar', 'Excluir']);
    });

    it('não deve ter Editar/Excluir quando o ativo vem da Pluggy no Relatório', () => {
      component.setViewMode('RELATORIO');
      expect(rowButtons('Pluggy Ficticio')).toEqual([]);
    });

    it('deve ter Editar/Excluir quando o ativo é manual no Relatório', () => {
      component.setViewMode('RELATORIO');
      expect(rowButtons('Manual Ficticio')).toEqual(['Editar', 'Excluir']);
    });

    for (const mode of ['DASHBOARD', 'RELATORIO'] as const) {
      it(`deve exibir instituição e data de compra quando preenchidas no modo ${mode}`, () => {
        component.setViewMode(mode);
        const content = text();
        expect(content).toContain('Instituição');
        expect(content).toContain('Compra');
        expect(content).toContain('Banco Ficticio');
        expect(content).toContain('15/03/2025');
      });

      it(`deve exibir — em instituição e compra quando são nulas no modo ${mode}`, () => {
        component.setViewMode(mode);
        fixture.detectChanges();
        const row = (
          Array.from(fixture.nativeElement.querySelectorAll('[data-asset-row]')) as HTMLElement[]
        ).find((r) => r.textContent?.includes('Manual Ficticio'))!;
        const cells = Array.from(row.querySelectorAll('[data-col]')) as HTMLElement[];
        const byCol = (col: string) =>
          cells.find((c) => c.dataset['col'] === col)?.textContent?.trim();
        expect(byCol('institution')).toBe('—');
        expect(byCol('purchaseDate')).toBe('—');
      });
    }
  });
});
