import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe, NgTemplateOutlet, formatDate } from '@angular/common';
import { form, FormField, required, min, validate } from '@angular/forms/signals';
import { Subscription } from 'rxjs';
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
import { BrlCurrencyPipe } from '../../shared/pipes/brl-currency.pipe';
import { CurrencyInputComponent } from '../../shared/components/currency-input/currency-input.component';

const IGNORED_REASON_LABELS: Record<IgnoredReason, string> = {
  WITHDRAWN: 'resgatado',
  ZERO_BALANCE: 'saldo zerado',
  STALE: 'valor desatualizado há mais de 30 dias',
  CREDIT_ACCOUNT: 'cartão de crédito',
};

// códigos que o backend repassa da Pluggy (ou gera); código fora da lista aparece cru
const SYNC_ERROR_LABELS: Record<string, string> = {
  USER_AUTHORIZATION_EXPIRED: 'A autorização do banco expirou. Renove no Pluggy Passport.',
  CLIENT_SECRET_EXPIRED: 'A chave da Pluggy expirou. Gere outra no Pluggy Passport.',
  PERSON_NOT_FOUND: 'A pessoa configurada para este banco não existe.',
  PLUGGY_UNAVAILABLE: 'A Pluggy está fora do ar. Tente de novo mais tarde.',
};

const TYPE_LABELS: Record<AssetType, string> = {
  RENDA_FIXA: 'Renda fixa',
  ACAO: 'Ação',
  FUNDO: 'Fundo',
  CRIPTO: 'Cripto',
  IMOVEL: 'Imóvel',
  OUTRO: 'Outro',
  CONTA: 'Conta',
};

const MANUAL_LABEL = 'Cadastrado à mão';
const UNKNOWN_BANK_LABEL = 'Banco não informado';
const MIN_NAME_LENGTH = 2;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

interface AssetModel {
  name: string;
  type: AssetType | '';
  currentValue: number | null;
  /** vazio = da casa */
  personId: string;
}

interface Group {
  key: string;
  items: Asset[];
  total: number;
  share: number;
}

const EMPTY_MODEL: AssetModel = { name: '', type: '', currentValue: null, personId: '' };

function sumValues(assets: Asset[]): number {
  return assets.reduce((sum, a) => sum + a.currentValue, 0);
}

function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

@Component({
  selector: 'app-assets',
  standalone: true,
  imports: [DatePipe, NgTemplateOutlet, FormField, BrlCurrencyPipe, CurrencyInputComponent],
  templateUrl: './assets.component.html',
  styleUrl: './assets.component.css',
})
export class AssetsComponent implements OnInit {
  private readonly assetService = inject(AssetService);
  private readonly personService = inject(PersonService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly brl = new BrlCurrencyPipe();

  private readonly pageTitle = viewChild.required<ElementRef<HTMLElement>>('pageTitle');
  private readonly formDialog = viewChild<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly deleteDialog = viewChild<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly syncDialog = viewChild<ElementRef<HTMLDialogElement>>('syncDialog');
  private readonly syncButton = viewChild<ElementRef<HTMLButtonElement>>('syncButton');

  private loadRequest?: Subscription;
  // aviso da última atualização: some quando outra começa, pra não acumular nem ficar velho
  private syncToastId: number | null = null;

  readonly assets = signal<Asset[]>([]);
  readonly persons = signal<Person[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  // dentro da janela: o aviso comum fica atrás dela, desfocado e fora do alcance
  readonly saveError = signal(false);
  readonly deleteError = signal(false);
  readonly syncing = signal(false);
  readonly showForm = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly deleting = signal<Asset | null>(null);
  readonly syncResult = signal<AssetSyncResult | null>(null);
  readonly showSyncDetails = signal(false);
  // vazio também quando ainda não carregou ou falhou: nos três casos não há banco a mostrar
  readonly connections = signal<PluggyConnectionStatus[]>([]);
  private readonly connectionsFailed = signal(false);
  /** Sem nenhum ativo de banco, a casa pode nem usar a Pluggy: a falha não interessa a ela. */
  readonly showConnectionsFailure = computed(
    () =>
      this.connectionsFailed() &&
      this.connections().length === 0 &&
      (this.assets() ?? []).some((a) => a.source === 'PLUGGY'),
  );

  readonly assetTypes = Object.entries(TYPE_LABELS);

  private readonly model = signal<AssetModel>({ ...EMPTY_MODEL });

  readonly assetForm = form(this.model, (f) => {
    validate(f.name, ({ value }) => {
      const length = value().trim().length;
      if (length === 0) return { kind: 'blank', message: 'Nome obrigatório' };
      return length < MIN_NAME_LENGTH
        ? { kind: 'short', message: `Mínimo ${MIN_NAME_LENGTH} caracteres` }
        : undefined;
    });
    required(f.type, { message: 'Tipo obrigatório' });
    required(f.currentValue, { message: 'Valor atual obrigatório' });
    min(f.currentValue, 0, { message: 'Valor atual não pode ser negativo' });
  });

  private readonly fields = [this.assetForm.name, this.assetForm.type, this.assetForm.currentValue];

  readonly total = computed(() => sumValues(this.assets()));

  readonly summary = computed(() => {
    const assets = this.assets();
    const fromBanks = assets.filter((a) => a.source === 'PLUGGY');
    const manualCount = assets.length - fromBanks.length;
    const bankCount = new Set(fromBanks.map((a) => a.institution)).size;
    const banks = `em ${countLabel(bankCount, 'instituição', 'instituições')}`;
    const manual = manualCount === 1 ? 'cadastrado à mão' : 'cadastrados à mão';
    const start = `${assets.length === 1 ? 'É' : 'São'} ${countLabel(assets.length, 'ativo', 'ativos')}`;

    if (manualCount === 0) return `${start}, ${banks}.`;
    if (fromBanks.length === 0) return `${start}, ${manual}.`;
    return `${start}: ${fromBanks.length} ${banks} e ${manualCount} ${manual}.`;
  });

  readonly byType = computed(() => this.groupBy((a) => TYPE_LABELS[a.type]));

  // o prefixo separa o que é cadastrado à mão de um banco que tenha o mesmo nome
  readonly byPlace = computed(() =>
    this.groupBy((a) => `${a.source}:${this.placeOf(a)}`).map((group) => ({
      ...group,
      name: this.placeOf(group.items[0]),
    })),
  );

  constructor() {
    afterRenderEffect(() => {
      if (this.showForm()) this.openDialog(this.formDialog());
      if (this.deleting()) this.openDialog(this.deleteDialog());
      if (this.showSyncDetails()) this.openDialog(this.syncDialog());
    });
  }

  private openDialog(dialog?: ElementRef<HTMLDialogElement>): void {
    if (dialog && !dialog.nativeElement.open) dialog.nativeElement.showModal();
  }

  ngOnInit(): void {
    this.load();
    this.loadConnections();
    this.loadPersons();
  }

  /** Só a primeira carga e a nova tentativa mostram o carregamento; depois de uma ação, não. */
  load(afterLoad?: () => void): void {
    this.loadRequest?.unsubscribe();
    this.loadRequest = this.assetService.getAll().subscribe({
      next: (data) => {
        this.assets.set(data);
        this.loadError.set(false);
        this.loading.set(false);
        if (afterLoad) afterNextRender(afterLoad, { injector: this.injector });
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  retry(): void {
    this.loadError.set(false);
    this.loading.set(this.assets().length === 0);
    this.pageTitle().nativeElement.focus();
    this.load();
  }

  loadConnections(afterLoad?: () => void): void {
    this.assetService.getConnections().subscribe({
      next: (data) => {
        this.connections.set(data);
        this.connectionsFailed.set(false);
        if (afterLoad) afterNextRender(afterLoad, { injector: this.injector });
      },
      error: () => this.connectionsFailed.set(true),
    });
  }

  retryConnections(): void {
    // o botão de tentar some quando dá certo: o foco segue para o que entrou no lugar
    this.loadConnections(() => this.syncButton()?.nativeElement.focus());
  }

  private loadPersons(): void {
    this.personService.getAll().subscribe({
      next: (data) => this.persons.set(data),
      // errorInterceptor já avisa; abrir o formulário tenta de novo
      error: () => {},
    });
  }

  private groupBy(keyOf: (asset: Asset) => string): Group[] {
    const groups = new Map<string, Asset[]>();
    for (const asset of this.assets()) {
      const key = keyOf(asset);
      groups.set(key, [...(groups.get(key) ?? []), asset]);
    }
    const total = this.total();
    return [...groups]
      .map(([key, items]) => {
        const groupTotal = sumValues(items);
        return {
          key,
          items: items.sort((a, b) => b.currentValue - a.currentValue),
          total: groupTotal,
          share: total > 0 ? (groupTotal / total) * 100 : 0,
        };
      })
      .sort((a, b) => b.total - a.total);
  }

  private placeOf(asset: Asset): string {
    return asset.source === 'MANUAL' ? MANUAL_LABEL : (asset.institution ?? UNKNOWN_BANK_LABEL);
  }

  originOf(asset: Asset): string {
    return [this.placeOf(asset), asset.person?.name].filter(Boolean).join(' · ');
  }

  shareLabel(share: number): string {
    // arredondar diria que não há nada em um grupo com valor, ou que só ele existe
    if (share > 0 && share < 1) return 'menos de 1% do total';
    if (share > 99 && share < 100) return 'mais de 99% do total';
    return `${Math.round(share)}% do total`;
  }

  updatedLabel(connection: PluggyConnectionStatus): string {
    if (!connection.lastSuccessAt) return 'Ainda não foi atualizado';
    const latest = new Date(connection.lastSuccessAt).getTime();
    // ponytail: relativo ao carregamento da tela; não reavalia com o passar do tempo
    const elapsed = Date.now() - latest;
    if (elapsed < MINUTE_MS) return 'Atualizado agora';
    if (elapsed < HOUR_MS) return `Atualizado há ${Math.floor(elapsed / MINUTE_MS)} min`;
    if (elapsed < DAY_MS) return `Atualizado há ${Math.floor(elapsed / HOUR_MS)} h`;
    return `Atualizado em ${formatDate(latest, 'dd/MM', 'en-US')}`;
  }

  importedLabel(count: number): string {
    return countLabel(count, 'ativo', 'ativos');
  }

  ignoredReasonLabel(reason: IgnoredReason): string {
    return IGNORED_REASON_LABELS[reason];
  }

  syncErrorLabel(code: string | null): string {
    if (!code) return 'Não foi possível atualizar.';
    return SYNC_ERROR_LABELS[code] ?? `Não foi possível atualizar (${code}).`;
  }

  hasError(field: { touched(): boolean; invalid(): boolean }): boolean {
    return field.touched() && field.invalid();
  }

  openCreate(): void {
    this.openForm(null, { ...EMPTY_MODEL });
  }

  openEdit(asset: Asset): void {
    this.openForm(asset.id, {
      name: asset.name,
      type: asset.type,
      currentValue: asset.currentValue,
      personId: asset.person?.id ?? '',
    });
  }

  private openForm(id: string | null, model: AssetModel): void {
    if (this.persons().length === 0) this.loadPersons();
    this.editingId.set(id);
    this.model.set(model);
    // sem isto, os erros da vez anterior já apareceriam na abertura
    this.assetForm().reset();
    this.saveError.set(false);
    this.showForm.set(true);
  }

  // método, e não expressão no template: o Angular cancela o evento que devolve false, e o
  // Esc nunca fecharia a janela
  keepOpenWhileSaving(event: Event): void {
    if (this.saving()) event.preventDefault();
  }

  // fechar devolve o foco ao botão que abriu a janela
  closeForm(): void {
    this.formDialog()?.nativeElement.close();
    this.showForm.set(false);
  }

  closeDelete(): void {
    this.deleteDialog()?.nativeElement.close();
    this.deleteError.set(false);
    this.deleting.set(null);
  }

  save(): void {
    if (this.saving()) return;
    if (!this.fields.every((field) => field().valid())) {
      this.showErrors();
      return;
    }
    this.saving.set(true);
    this.saveError.set(false);

    const { name, type, currentValue, personId } = this.model();
    // a validação acima já garantiu o tipo e o valor
    const payload = {
      name: name.trim(),
      type: type as AssetType,
      currentValue: currentValue as number,
      personId: personId || null,
    };
    const id = this.editingId();
    const request$ = id ? this.assetService.update(id, payload) : this.assetService.create(payload);

    request$.subscribe({
      next: () => {
        this.toast.success(id ? 'Ativo atualizado!' : 'Ativo criado!');
        this.closeForm();
        this.load();
        this.saving.set(false);
      },
      error: () => {
        this.saving.set(false);
        this.saveError.set(true);
      },
    });
  }

  private showErrors(): void {
    this.fields.forEach((field) => field().markAsTouched());
    afterNextRender(
      () =>
        this.formDialog()
          ?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      { injector: this.injector },
    );
  }

  confirmDelete(): void {
    const asset = this.deleting();
    if (!asset || this.saving()) return;
    this.saving.set(true);
    this.deleteError.set(false);

    this.assetService.delete(asset.id).subscribe({
      next: () => {
        this.toast.success('Ativo excluído.');
        this.saving.set(false);
        this.closeDelete();
        // o botão que abriu a confirmação some junto com a linha
        this.load(() => this.pageTitle().nativeElement.focus());
      },
      error: () => {
        this.saving.set(false);
        this.deleteError.set(true);
      },
    });
  }

  sync(): void {
    if (this.syncing()) return;
    this.syncing.set(true);
    if (this.syncToastId !== null) this.toast.dismiss(this.syncToastId);
    this.syncToastId = null;
    this.syncResult.set(null);

    this.assetService.sync().subscribe({
      next: (result) => {
        this.syncResult.set(result);
        this.notifySyncResult(result);
        this.load();
        this.loadConnections();
        this.syncing.set(false);
      },
      // errorInterceptor já mostra o toast com o message do backend (os 409 vêm prontos)
      error: () => this.syncing.set(false),
    });
  }

  openSyncDetails(): void {
    // aviso antigo clicado no meio de outra atualização: não há resultado pra mostrar
    if (this.syncResult()) this.showSyncDetails.set(true);
  }

  // o "Ver detalhes" do aviso já sumiu quando a janela fecha
  closeSyncDetails(): void {
    const dialog = this.syncDialog()?.nativeElement;
    dialog?.close();
    this.showSyncDetails.set(false);
    // o navegador devolve o foco a quem abriu, menos ao aviso, que já sumiu da página: aí o
    // foco cai no body ou fica no botão escondido da janela
    const focused = document.activeElement;
    if (focused === document.body || dialog?.contains(focused)) {
      this.syncButton()?.nativeElement.focus();
    }
  }

  private notifySyncResult(result: AssetSyncResult): void {
    const action = { label: 'Ver detalhes', onClick: () => this.openSyncDetails() };
    const failed = result.connections.filter((c) => c.status === 'FAILED');
    if (failed.length > 0) {
      const names = failed.map((c) => c.institution).join(', ');
      this.syncToastId = this.toast.actionable(
        `Não foi possível atualizar ${names}.`,
        'warning',
        action,
        { sticky: true },
      );
      return;
    }
    const total = result.connections.reduce((sum, c) => sum + c.totalValue, 0);
    const banks = countLabel(result.connections.length, 'instituição', 'instituições');
    this.syncToastId = this.toast.actionable(
      `Valores atualizados: ${this.brl.transform(total)} em ${banks}.`,
      'success',
      action,
    );
  }
}
