import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { AssetService } from './asset.service';
import { Asset, AssetSyncResult, NetWorthSummary, PluggyConnectionStatus } from '../models';

describe('AssetService', () => {
  let service: AssetService;
  let http: HttpTestingController;

  const asset: Asset = {
    id: '1',
    name: 'ATIVO FICTICIO',
    type: 'ACAO',
    currentValue: 314.48,
    source: 'MANUAL',
    institution: null,
    subtype: null,
    quantity: null,
    purchaseDate: null,
    valueDate: null,
    person: null,
    goalStatus: 'DISMISSED',
    goalId: null,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AssetService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AssetService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('deve criar o serviço', () => {
    expect(service).toBeTruthy();
  });

  describe('getAll()', () => {
    it('deve buscar todos os ativos sem filtro', () => {
      service.getAll().subscribe((res) => expect(res).toEqual([asset]));

      const req = http.expectOne('/api/assets');
      expect(req.request.method).toBe('GET');
      expect(req.request.params.has('personId')).toBeFalse();
      req.flush([asset]);
    });

    it('deve filtrar por personId quando informado', () => {
      service.getAll('p1').subscribe();

      const req = http.expectOne((r) => r.url === '/api/assets');
      expect(req.request.params.get('personId')).toBe('p1');
      req.flush([asset]);
    });
  });

  describe('getNetWorth()', () => {
    it('deve buscar o patrimônio total', () => {
      const summary: NetWorthSummary = { totalValue: 314.48 };
      service.getNetWorth().subscribe((res) => expect(res).toEqual(summary));

      const req = http.expectOne('/api/assets/net-worth');
      expect(req.request.method).toBe('GET');
      req.flush(summary);
    });
  });

  describe('create()', () => {
    it('deve enviar POST com os dados do ativo', () => {
      const payload = {
        name: 'VALE3',
        type: 'ACAO' as const,
        currentValue: 314.48,
        personId: null,
      };
      service.create(payload).subscribe((res) => expect(res).toEqual(asset));

      const req = http.expectOne('/api/assets');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual(payload);
      req.flush(asset);
    });
  });

  describe('update()', () => {
    it('deve enviar PUT pro id informado', () => {
      const payload = {
        name: 'VALE3 Atualizado',
        type: 'ACAO' as const,
        currentValue: 400,
        personId: null,
      };
      service.update('1', payload).subscribe();

      const req = http.expectOne('/api/assets/1');
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual(payload);
      req.flush(asset);
    });
  });

  describe('delete()', () => {
    it('deve enviar DELETE pro id informado', () => {
      service.delete('1').subscribe();

      const req = http.expectOne('/api/assets/1');
      expect(req.request.method).toBe('DELETE');
      req.flush(null);
    });
  });

  describe('sync()', () => {
    it('deve enviar POST sem corpo quando sincroniza com a Pluggy', () => {
      const result: AssetSyncResult = {
        syncedAt: '2026-01-31T07:00:05',
        connections: [
          {
            institution: 'Banco Ficticio',
            status: 'SUCCESS',
            imported: 2,
            totalValue: 100,
            ignored: [],
            error: null,
          },
        ],
      };
      service.sync().subscribe((res) => expect(res).toEqual(result));

      const req = http.expectOne('/api/assets/sync');
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toBeNull();
      req.flush(result);
    });

    it('deve propagar o erro quando o backend responde 409', () => {
      let failed = false;
      service.sync().subscribe({ error: () => (failed = true) });

      http
        .expectOne('/api/assets/sync')
        .flush(
          { status: 409, message: 'Sincronização já em andamento' },
          { status: 409, statusText: 'Conflict' },
        );
      expect(failed).toBeTrue();
    });
  });

  describe('getConnections()', () => {
    it('deve buscar o estado das conexões quando chamado', () => {
      const connections: PluggyConnectionStatus[] = [
        {
          institution: 'Banco Ficticio',
          lastAttemptAt: null,
          lastSuccessAt: null,
          lastError: null,
        },
      ];
      service.getConnections().subscribe((res) => expect(res).toEqual(connections));

      const req = http.expectOne('/api/assets/connections');
      expect(req.request.method).toBe('GET');
      req.flush(connections);
    });
  });
});
