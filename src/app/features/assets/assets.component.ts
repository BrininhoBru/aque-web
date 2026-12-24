import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule, formatDate } from '@angular/common';
import { form, FormField, required, minLength, min } from '@angular/forms/signals';
import {
  NgApexchartsModule,
  ApexNonAxisChartSeries,
  ApexChart,
  ApexLegend,
  ApexTooltip,
  ApexDataLabels,
  ApexPlotOptions,
} from 'ng-apexcharts';
import { AssetService } from '../../core/services/asset.service';
import { PersonService } from '../../core/services/person.service';
import { ToastService } from '../../shared/services/toast.service';
import {
  Asset,
  AssetSyncResult,
  AssetType,
  IgnoredReason,
  Person,
  PluggyConnectionStatus,
} from '../../core/models';
import { notBlank } from '../../shared/validators/not-blank.validator';
import { BrlCurrencyPipe } from '../../shared/pipes/brl-currency.pipe';
import { CurrencyInputComponent } from '../../shared/components/currency-input/currency-input.component';
import { chartTheme } from '../../shared/chart-theme';
import { ThemeService } from '../../core/services/theme.service';

interface AllocationChartOptions {
  series: ApexNonAxisChartSeries;
  chart: ApexChart;
  labels: string[];
  legend: ApexLegend;
  tooltip: ApexTooltip;
  dataLabels: ApexDataLabels;
  plotOptions: ApexPlotOptions;
  colors: string[];
}

const IGNORED_REASON_LABELS: Record<IgnoredReason, string> = {
  WITHDRAWN: 'resgatado',
  ZERO_BALANCE: 'saldo zerado',
  STALE: 'valor desatualizado há mais de 30 dias',
  CREDIT_ACCOUNT: 'cartão de crédito',
};

// códigos que o backend repassa da Pluggy (ou gera); código fora da lista aparece cru
const SYNC_ERROR_LABELS: Record<string, string> = {
  USER_AUTHORIZATION_EXPIRED: 'autorização do banco expirou — renove no Pluggy Passport',
  CLIENT_SECRET_EXPIRED: 'chave da Pluggy expirou — gere outra no Passport',
  PERSON_NOT_FOUND: 'pessoa configurada não existe',
  PLUGGY_UNAVAILABLE: 'Pluggy indisponível',
};

const MANUAL_INSTITUTION = 'Manual';
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

interface AssetModel {
  name: string;
  type: AssetType;
  currentValue: number;
  personId: string | null;
}

@Component({
  selector: 'app-assets',
  standalone: true,
  imports: [CommonModule, FormField, BrlCurrencyPipe, NgApexchartsModule, CurrencyInputComponent],
  templateUrl: './assets.component.html',
  styles: [
    `
      dialog.sync-details {
        margin: 0 0 0 auto;
        width: min(400px, 100%);
        height: 100%;
        max-height: 100%;
        padding: 0;
        border: 0;
        background: var(--color-ledger-card);
        color: var(--color-ledger-ink);
        box-shadow: var(--shadow-ledger-elevated);
      }
      dialog.sync-details::backdrop {
        background: rgba(44, 36, 22, 0.4);
      }
    `,
  ],
})
export class AssetsComponent implements OnInit {
  private readonly assetService = inject(AssetService);
  private readonly theme = inject(ThemeService);
  private readonly personService = inject(PersonService);
  private readonly toast = inject(ToastService);
  private readonly brl = new BrlCurrencyPipe();
  private readonly syncDetailsDialog =
    viewChild<ElementRef<HTMLDialogElement>>('syncDetailsDialog');
  private readonly syncButton = viewChild<ElementRef<HTMLButtonElement>>('syncButton');
  private readonly connectionsButton =
    viewChild<ElementRef<HTMLButtonElement>>('connectionsButton');
  // toast da última sync: some quando outra começa, pra não acumular nem ficar desatualizado
  private syncToastId: number | null = null;

  constructor() {
    afterRenderEffect(() => {
      const dialog = this.syncDetailsDialog()?.nativeElement;
      if (!dialog) return;
      const shouldBeOpen = this.showSyncDetails() && !!this.syncResult();
      if (shouldBeOpen && !dialog.open) dialog.showModal();
      if (!shouldBeOpen && dialog.open) dialog.close();
    });
  }

  @HostListener('document:keydown.escape')
  closeConnectionsOnEscape(): void {
    if (!this.showConnections()) return;
    this.showConnections.set(false);
    this.connectionsButton()?.nativeElement.focus();
  }

  readonly assets = signal<Asset[]>([]);
  readonly persons = signal<Person[]>([]);
  readonly netWorth = signal(0);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly syncing = signal(false);
  readonly showForm = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly confirmDeleteId = signal<string | null>(null);
  readonly syncResult = signal<AssetSyncResult | null>(null);
  readonly showSyncDetails = signal(false);
  readonly showConnections = signal(false);
  // null = ainda não carregou ou o GET falhou; só [] de verdade significa "não configurada"
  readonly connections = signal<PluggyConnectionStatus[] | null>(null);

  readonly assetTypes: { value: AssetType; label: string }[] = [
    { value: 'RENDA_FIXA', label: 'Renda Fixa' },
    { value: 'ACAO', label: 'Ação' },
    { value: 'FUNDO', label: 'Fundo' },
    { value: 'CRIPTO', label: 'Cripto' },
    { value: 'IMOVEL', label: 'Imóvel' },
    { value: 'OUTRO', label: 'Outro' },
    { value: 'CONTA', label: 'Conta' },
  ];

  // Model signal — fonte de verdade do formulário
  private readonly model = signal<AssetModel>({
    name: '',
    type: 'ACAO',
    currentValue: 0,
    personId: null,
  });

  // Field tree com validações
  readonly assetForm = form(this.model, (f) => {
    required(f.name, { message: 'Nome obrigatório' });
    minLength(f.name, 2, { message: 'Mínimo 2 caracteres' });
    notBlank(f.name, { message: 'Nome não pode ser só espaços' });
    required(f.currentValue, { message: 'Valor atual obrigatório' });
    min(f.currentValue, 0, { message: 'Valor atual não pode ser negativo' });
  });

  // Validade geral do form
  readonly formValid = computed(
    () => this.assetForm.name().valid() && this.assetForm.currentValue().valid(),
  );

  readonly allocationByType = computed(() => {
    const grandTotal = this.assets().reduce((sum, a) => sum + a.currentValue, 0);
    const groups = new Map<AssetType, Asset[]>();
    for (const asset of this.assets()) {
      const group = groups.get(asset.type) ?? [];
      group.push(asset);
      groups.set(asset.type, group);
    }
    return this.assetTypes
      .filter((t) => groups.has(t.value))
      .map((t) => {
        const items = groups.get(t.value)!;
        const total = items.reduce((sum, a) => sum + a.currentValue, 0);
        return {
          type: t.value,
          label: t.label,
          items,
          total,
          share: this.percentOf(total, grandTotal),
        };
      });
  });

  // share = % do maior grupo, que vira a largura da barra
  readonly allocationByInstitution = computed(() => {
    const totals = new Map<string, number>();
    for (const asset of this.assets()) {
      const key = asset.institution ?? MANUAL_INSTITUTION;
      totals.set(key, (totals.get(key) ?? 0) + asset.currentValue);
    }
    const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    const largest = sorted[0]?.[1] ?? 0;
    return sorted.map(([institution, total]) => ({
      institution,
      total,
      share: this.percentOf(total, largest),
    }));
  });

  readonly hasConnectionError = computed(() => !!this.connections()?.some((c) => c.lastError));

  readonly lastUpdatedLabel = computed(() => {
    const connections = this.connections();
    if (!connections) return null;
    if (connections.length === 0) return 'Pluggy não configurada';
    const latest = Math.max(
      ...connections.map((c) => (c.lastSuccessAt ? new Date(c.lastSuccessAt).getTime() : 0)),
    );
    if (!latest) return 'Nunca sincronizado';
    // ponytail: relativo ao carregamento da tela; não reavalia com o passar do tempo
    const elapsed = Date.now() - latest;
    if (elapsed < MINUTE_MS) return 'Atualizado agora';
    if (elapsed < HOUR_MS) return `Atualizado há ${Math.floor(elapsed / MINUTE_MS)} min`;
    if (elapsed < DAY_MS) return `Atualizado há ${Math.floor(elapsed / HOUR_MS)} h`;
    return `Atualizado em ${formatDate(latest, 'dd/MM', 'en-US')}`;
  });

  readonly allocationChartOptions = computed<AllocationChartOptions>(() => {
    const theme = chartTheme(this.theme.dark());
    const items = this.allocationByType();

    return {
      series: items.map((i) => i.total),
      labels: items.map((i) => i.label),
      chart: {
        type: 'donut',
        height: 220,
        background: 'transparent',
        foreColor: theme.foreColor,
        fontFamily: 'system-ui, sans-serif',
        toolbar: { show: false },
        animations: { enabled: true, speed: 400 },
      },
      colors: theme.series,
      plotOptions: {
        pie: {
          donut: {
            size: '65%',
            // o total já é o destaque da tela; repetir no centro só disputa atenção
            labels: { show: false },
          },
        },
      },
      dataLabels: { enabled: false },
      legend: {
        position: 'bottom',
        formatter: (name: string, opts: { seriesIndex: number }) =>
          `${name} · ${Math.round(items[opts.seriesIndex]?.share ?? 0)}%`,
        fontSize: '12px',
        fontFamily: 'system-ui, sans-serif',
        labels: { colors: theme.foreColor },
        markers: { size: 6 },
        itemMargin: { horizontal: 8, vertical: 4 },
      },
      tooltip: {
        theme: theme.tooltipTheme,
        y: {
          formatter: (val: number) =>
            'R$ ' + val.toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
        },
      },
    };
  });

  ngOnInit(): void {
    this.load();
    this.loadNetWorth();
    this.loadConnections();
    this.personService.getAll().subscribe({
      next: (data) => this.persons.set(data),
      // errorInterceptor já loga/avisa o erro; precisa de um handler aqui só pra evitar
      // que o RxJS relance a HttpErrorResponse por falta de observer de erro.
      error: () => {},
    });
  }

  load(): void {
    this.loading.set(true);
    this.assetService.getAll().subscribe({
      next: (data) => {
        this.assets.set(data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  loadNetWorth(): void {
    this.assetService.getNetWorth().subscribe({
      next: (summary) => this.netWorth.set(summary.totalValue),
      error: () => {},
    });
  }

  loadConnections(): void {
    this.assetService.getConnections().subscribe({
      next: (data) => this.connections.set(data),
      // errorInterceptor já loga/avisa o erro; precisa de um handler aqui só pra evitar
      // que o RxJS relance a HttpErrorResponse por falta de observer de erro.
      error: () => {},
    });
  }

  typeLabel(type: AssetType): string {
    return this.assetTypes.find((t) => t.value === type)?.label ?? type;
  }

  openCreate(): void {
    this.editingId.set(null);
    this.model.set({ name: '', type: 'ACAO', currentValue: 0, personId: null });
    this.showForm.set(true);
  }

  openEdit(asset: Asset): void {
    this.editingId.set(asset.id);
    this.model.set({
      name: asset.name,
      type: asset.type,
      currentValue: asset.currentValue,
      personId: asset.person?.id ?? null,
    });
    this.showForm.set(true);
  }

  closeForm(): void {
    this.showForm.set(false);
    this.editingId.set(null);
  }

  setType(type: AssetType): void {
    this.assetForm.type().value.set(type);
  }

  setPerson(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.assetForm.personId().value.set(value || null);
  }

  save(): void {
    if (!this.formValid() || this.saving()) return;
    this.saving.set(true);

    const { name, type, currentValue, personId } = this.model();
    const id = this.editingId();
    const payload = { name, type, currentValue, personId };

    const request$ = id ? this.assetService.update(id, payload) : this.assetService.create(payload);

    request$.subscribe({
      next: () => {
        this.toast.success(id ? 'Ativo atualizado!' : 'Ativo criado!');
        this.closeForm();
        this.load();
        this.loadNetWorth();
        this.saving.set(false);
      },
      error: () => this.saving.set(false),
    });
  }

  askDelete(id: string): void {
    this.confirmDeleteId.set(id);
  }
  cancelDelete(): void {
    this.confirmDeleteId.set(null);
  }

  confirmDelete(): void {
    const id = this.confirmDeleteId();
    if (!id) return;
    this.assetService.delete(id).subscribe({
      next: () => {
        this.toast.success('Ativo excluído.');
        this.confirmDeleteId.set(null);
        this.load();
        this.loadNetWorth();
      },
      error: () => this.confirmDeleteId.set(null),
    });
  }

  sync(): void {
    if (this.syncing()) return;
    this.syncing.set(true);
    if (this.syncToastId !== null) this.toast.dismiss(this.syncToastId);
    this.syncToastId = null;
    this.syncResult.set(null);
    this.showSyncDetails.set(false);
    this.showConnections.set(false);

    this.assetService.sync().subscribe({
      next: (result) => {
        this.syncResult.set(result);
        this.notifySyncResult(result);
        this.load();
        this.loadNetWorth();
        this.loadConnections();
        this.syncing.set(false);
      },
      // errorInterceptor já mostra o toast com o message do backend (os 409 vêm prontos)
      error: () => this.syncing.set(false),
    });
  }

  openSyncDetails(): void {
    // toast antigo clicado no meio de outra sync: não há resultado pra mostrar
    if (!this.syncResult()) return;
    this.showConnections.set(false);
    this.showSyncDetails.set(true);
  }

  // o botão "Ver detalhes" do toast já sumiu quando o painel fecha; o foco volta pro Sincronizar
  onSyncDetailsClosed(): void {
    this.showSyncDetails.set(false);
    this.syncButton()?.nativeElement.focus();
  }

  // o resultado da sync é secundário: vira toast, e o detalhe fica no painel lateral
  private notifySyncResult(result: AssetSyncResult): void {
    const action = { label: 'Ver detalhes', onClick: () => this.openSyncDetails() };
    const failed = result.connections.filter((c) => c.status === 'FAILED');
    if (failed.length > 0) {
      const names = failed.map((c) => c.institution).join(', ');
      this.syncToastId = this.toast.actionable(
        `Sincronização com falha em ${names}`,
        'warning',
        action,
        {
          sticky: true,
        },
      );
      return;
    }
    const total = result.connections.reduce((sum, c) => sum + c.totalValue, 0);
    const count = result.connections.length;
    const label = count === 1 ? 'instituição' : 'instituições';
    this.syncToastId = this.toast.actionable(
      `Sincronizado · ${count} ${label} · ${this.brl.transform(total)}`,
      'success',
      action,
    );
  }

  private percentOf(value: number, whole: number): number {
    return whole > 0 ? (value / whole) * 100 : 0;
  }

  ignoredReasonLabel(reason: IgnoredReason): string {
    return IGNORED_REASON_LABELS[reason];
  }

  syncErrorLabel(code: string | null): string {
    return code ? (SYNC_ERROR_LABELS[code] ?? code) : '';
  }
}
