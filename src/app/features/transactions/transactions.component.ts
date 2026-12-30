import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of, Observable } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { TransactionService } from '../../core/services/transaction.service';
import { CategoryService } from '../../core/services/category.service';
import { RecurringService } from '../../core/services/recurring.service';
import { ToastService, ToastType } from '../../shared/services/toast.service';
import { MonthYearService } from '../../core/services/month-year.service';
import { Transaction, Category } from '../../core/models';
import { BrlCurrencyPipe } from '../../shared/pipes/brl-currency.pipe';
import { createLatestRequestGuard } from '../../core/rxjs/latest-request-guard';
import { dueLabel, isOverdue } from '../../core/due-date';

type FilterType = 'TODOS' | 'RECEITA' | 'DESPESA';
type FilterStatus = 'TODOS' | 'PENDENTE' | 'VENCIDO' | 'PAGO';
type SortColumn = 'description' | 'category' | 'amountExpected' | 'amountPaid' | 'dueDate';

const SORT_COLUMNS: readonly SortColumn[] = [
  'description',
  'category',
  'amountExpected',
  'amountPaid',
  'dueDate',
];

// mesma janela do auto-dismiss do ToastService (coincidência de valor, não acoplamento)
const UNDO_DELETE_WINDOW_MS = 4000;

// altura de um aviso de duas linhas mais o espaço entre eles
const TOAST_HEIGHT_REM = 5.5;

const TYPE_GROUPS = [
  { type: 'RECEITA', label: 'Receitas' },
  { type: 'DESPESA', label: 'Despesas' },
] as const;

// fronteira de confiança: o valor vem da URL, o usuário pode editá-la à mão
function pickValid<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T;
function pickValid<T extends string>(
  value: string | null,
  allowed: readonly T[],
  fallback: null,
): T | null;
function pickValid<T extends string>(
  value: string | null,
  allowed: readonly T[],
  fallback: T | null,
): T | null {
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function compareByColumn(a: Transaction, b: Transaction, column: SortColumn): number {
  switch (column) {
    case 'description':
      return a.description.localeCompare(b.description);
    case 'category':
      return a.category.name.localeCompare(b.category.name);
    case 'amountExpected':
      return a.amountExpected - b.amountExpected;
    case 'amountPaid':
      return (a.amountPaid ?? -1) - (b.amountPaid ?? -1);
    case 'dueDate':
      return (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
  }
}

// pendentes primeiro, da mais antiga para a mais nova; sem vencimento vai para o fim do grupo
function compareByDefault(a: Transaction, b: Transaction): number {
  return (
    Number(a.status === 'PAGO') - Number(b.status === 'PAGO') ||
    (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
  );
}

@Component({
  selector: 'app-transactions',
  standalone: true,
  imports: [BrlCurrencyPipe],
  templateUrl: './transactions.component.html',
  styleUrl: './transactions.component.css',
  host: {
    '(document:click)': 'closeMenuOutside($event.target)',
    '(keydown.escape)': 'closeMenu()',
  },
})
export class TransactionsComponent implements OnInit {
  private readonly transactionService = inject(TransactionService);
  private readonly categoryService = inject(CategoryService);
  private readonly recurringService = inject(RecurringService);
  readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly pageTitle = viewChild<ElementRef<HTMLElement>>('pageTitle');
  readonly monthYear = inject(MonthYearService);

  readonly transactions = signal<Transaction[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  // uma pendência por lançamento, cada uma com o próprio prazo de desfazer
  private readonly _pendingDeleteTimers = signal<
    ReadonlyMap<string, ReturnType<typeof setTimeout>>
  >(new Map());
  readonly generating = signal(false);
  // há pagamento ou recarga em andamento: outro clique agiria sobre uma linha desatualizada
  readonly busy = signal(false);
  readonly selectedIds = signal<Set<string>>(new Set());
  readonly openMenuId = signal<string | null>(null);

  // só valem na tela estreita; na larga os filtros e as caixas estão sempre à vista
  readonly filtersOpen = signal(false);
  readonly selecting = signal(false);

  private undoToastId: number | null = null;

  // Filtros — inicializados a partir dos query params da URL, pra sobreviver a navegação/reload
  readonly filterCategoryId = signal<string>(
    this.route.snapshot.queryParamMap.get('categoryId') ?? '',
  );
  readonly filterType = signal<FilterType>(
    pickValid(
      this.route.snapshot.queryParamMap.get('type'),
      ['TODOS', 'RECEITA', 'DESPESA'],
      'TODOS',
    ),
  );
  readonly filterStatus = signal<FilterStatus>(
    this.route.snapshot.queryParamMap.get('overdue') === '1'
      ? 'VENCIDO'
      : pickValid(
          this.route.snapshot.queryParamMap.get('status'),
          ['TODOS', 'PENDENTE', 'PAGO'],
          'TODOS',
        ),
  );
  readonly searchText = signal<string>(this.route.snapshot.queryParamMap.get('search') ?? '');
  readonly sortColumn = signal<SortColumn | null>(
    pickValid(this.route.snapshot.queryParamMap.get('sortBy'), SORT_COLUMNS, null),
  );
  readonly sortDirection = signal<'asc' | 'desc'>(
    pickValid(this.route.snapshot.queryParamMap.get('sortDir'), ['asc', 'desc'], 'asc'),
  );

  private readonly requestGuard = createLatestRequestGuard();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.dismissUndo());

    // Recarrega ao mudar mês/ano global
    effect(() => {
      const { month, year } = this.monthYear.selected();
      this.load(month, year);
    });

    // Espelha os filtros na URL — sem debounce: volume de teclas de um app pessoal
    // não justifica a complexidade extra
    effect(() => {
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: {
          categoryId: this.filterCategoryId() || null,
          type: this.filterType() === 'TODOS' ? null : this.filterType(),
          status: ['TODOS', 'VENCIDO'].includes(this.filterStatus()) ? null : this.filterStatus(),
          search: this.searchText() || null,
          overdue: this.filterStatus() === 'VENCIDO' ? '1' : null,
          sortBy: this.sortColumn(),
          sortDir: this.sortColumn() ? this.sortDirection() : null,
        },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  }

  ngOnInit(): void {
    this.categoryService.getAll().subscribe({
      next: (data) => this.categories.set(data),
    });
  }

  load(month?: number, year?: number): void {
    this.clearSelection();
    this.loading.set(true);
    this.fetchMonth({ month, year });
  }

  /** Busca o mês sem trocar a tela pelo esqueleto; com `keepOrder`, nenhuma linha muda de lugar. */
  private fetchMonth({
    month = this.monthYear.month(),
    year = this.monthYear.year(),
    keepOrder = false,
  }: {
    month?: number;
    year?: number;
    keepOrder?: boolean;
  } = {}): void {
    const requestId = this.requestGuard.next();
    this.loadError.set(false);
    this.transactionService.getAll({ month, year }).subscribe({
      next: (data) => {
        if (!this.requestGuard.isCurrent(requestId)) return; // resposta obsoleta, ignora
        const sorted = this.sorted(data);
        if (keepOrder) {
          const positions = new Map(this.transactions().map((t, i) => [t.id, i]));
          const positionOf = (t: Transaction) => positions.get(t.id) ?? positions.size;
          sorted.sort((a, b) => positionOf(a) - positionOf(b));
        }
        this.transactions.set(sorted);
        this.loading.set(false);
        this.busy.set(false);
      },
      error: () => {
        if (!this.requestGuard.isCurrent(requestId)) return;
        // linhas antigas não podem ficar sob o mês selecionado, nem seguir editáveis
        this.transactions.set([]);
        this.loadError.set(true);
        this.loading.set(false);
        this.busy.set(false);
      },
    });
  }

  // Filtros e busca aplicados localmente (evita múltiplas requisições)
  readonly filtered = computed(() => {
    const search = this.searchText().trim().toLowerCase();

    return this.transactions().filter((t) => {
      const catOk = !this.filterCategoryId() || t.category.id === this.filterCategoryId();
      const typeOk = this.filterType() === 'TODOS' || t.type === this.filterType();
      const status = this.filterStatus();
      const statusOk =
        status === 'TODOS' || (status === 'VENCIDO' ? isOverdue(t) : t.status === status);
      const searchOk = !search || t.description.toLowerCase().includes(search);
      return catOk && typeOk && statusOk && searchOk;
    });
  });

  // sempre do que está na lista, com os filtros aplicados
  readonly totals = computed(() =>
    TYPE_GROUPS.filter((g) => this.filterType() === 'TODOS' || this.filterType() === g.type).map(
      ({ type, label }) => {
        const items = this.filtered().filter((t) => t.type === type);
        return {
          label,
          expected: items.reduce((sum, t) => sum + t.amountExpected, 0),
          paid: items.reduce((sum, t) => sum + (t.status === 'PAGO' ? (t.amountPaid ?? 0) : 0), 0),
        };
      },
    ),
  );

  readonly monthSentence = computed(() => {
    const total = this.transactions().length;
    const pending = this.transactions().filter((t) => t.status === 'PENDENTE').length;
    const overdue = this.transactions().filter(isOverdue).length;

    if (total === 1) {
      if (overdue) return 'É 1 lançamento, e já venceu.';
      return `É 1 lançamento, e está ${pending ? 'pendente' : 'pago'}.`;
    }
    if (pending === 0) return `São ${total} lançamentos, todos pagos.`;

    const pendingText = `${pending} ${pending === 1 ? 'está pendente' : 'estão pendentes'}`;
    let overdueText = '';
    if (overdue === pending)
      overdueText = pending === 1 ? ', e já venceu' : ', e todos já venceram';
    else if (overdue > 0)
      overdueText = `, e ${overdue} já ${overdue === 1 ? 'venceu' : 'venceram'}`;
    return `São ${total} lançamentos. ${pendingText}${overdueText}.`;
  });

  readonly activeFilterCount = computed(
    () =>
      [
        this.filterCategoryId(),
        this.searchText().trim(),
        this.filterType() !== 'TODOS',
        this.filterStatus() !== 'TODOS',
      ].filter(Boolean).length,
  );

  readonly categoryGroups = computed(() =>
    TYPE_GROUPS.filter((g) => this.filterType() === 'TODOS' || this.filterType() === g.type)
      .map(({ type, label }) => ({
        label,
        categories: this.categories().filter((c) => c.type === type),
      }))
      .filter((g) => g.categories.length > 0),
  );

  // o que um filtro escondeu não conta: a ação em massa também não chega lá
  readonly selected = computed(() => this.filtered().filter((t) => this.isSelected(t.id)));
  readonly allSelected = computed(
    () => this.selected().length > 0 && this.selected().length === this.filtered().length,
  );

  readonly isOverdue = isOverdue;
  readonly TOAST_HEIGHT_REM = TOAST_HEIGHT_REM;

  dueLabel(t: Transaction): string {
    return dueLabel(t, this.monthYear.selected());
  }

  /** O que diferencia o lançamento de uma despesa avulsa, na linha abaixo da descrição. */
  detailsOf(t: Transaction): string {
    return [
      t.type === 'RECEITA' && 'Receita',
      t.recurringId && 'recorrente',
      t.recurringId && t.isOverride && 'editado',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  setFilterType(v: string): void {
    this.filterType.set(v as FilterType);
    // a categoria escolhida sairia das opções e continuaria filtrando sem aparecer
    const category = this.categories().find((c) => c.id === this.filterCategoryId());
    if (category && v !== 'TODOS' && category.type !== v) this.filterCategoryId.set('');
  }

  setFilterStatus(v: string): void {
    this.filterStatus.set(v as FilterStatus);
  }

  setFilterCategory(id: string): void {
    this.filterCategoryId.set(id);
  }

  // terceiro clique na mesma coluna volta a "pendentes primeiro"
  setSort(column: SortColumn): void {
    if (this.sortColumn() !== column) this.sortBy(column);
    else if (this.sortDirection() === 'asc') this.toggleSortDirection();
    else this.sortBy('');
  }

  toggleSortDirection(): void {
    this.sortDirection.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    this.transactions.update((list) => this.sorted(list));
  }

  sortBy(column: string): void {
    this.sortColumn.set(pickValid(column, SORT_COLUMNS, null));
    this.sortDirection.set('asc');
    this.transactions.update((list) => this.sorted(list));
  }

  // ordena só na carga e quando a pessoa pede: se a lista se reordenasse sozinha, a linha
  // sairia do lugar logo depois de ser paga
  private sorted(list: Transaction[]): Transaction[] {
    const result = [...list].sort(compareByDefault);
    const column = this.sortColumn();
    if (!column) return result;
    const direction = this.sortDirection() === 'asc' ? 1 : -1;
    return result.sort((a, b) => direction * compareByColumn(a, b, column));
  }

  ariaSort(column: SortColumn): 'ascending' | 'descending' | null {
    if (this.sortColumn() !== column) return null;
    return this.sortDirection() === 'asc' ? 'ascending' : 'descending';
  }

  clearFilters(): void {
    this.filterType.set('TODOS');
    this.filterStatus.set('TODOS');
    this.filterCategoryId.set('');
    this.searchText.set('');
    this.sortBy('');
  }

  generateRecurring(): void {
    const { month, year } = this.monthYear.selected();
    this.generating.set(true);
    this.recurringService.generate(year, month).subscribe({
      next: (msg) => {
        this.toast.success(msg);
        this.generating.set(false);
        this.fetchMonth();
      },
      error: () => this.generating.set(false),
    });
  }

  // os filtros viajam na URL do formulário, para a volta cair na mesma lista
  goToCreate(): void {
    this.router.navigate(['/transactions/form'], { queryParamsHandling: 'preserve' });
  }

  goToEdit(id: string): void {
    this.router.navigate(['/transactions/form', id], { queryParamsHandling: 'preserve' });
  }

  toggleMenu(id: string): void {
    this.openMenuId.update((openId) => (openId === id ? null : id));
  }

  closeMenu(): void {
    const id = this.openMenuId();
    if (id === null) return;
    this.openMenuId.set(null);
    this.focusRow(id);
  }

  closeMenuOutside(target: EventTarget | null): void {
    if (!(target instanceof Element) || !target.closest('.tx-menu')) this.openMenuId.set(null);
  }

  // sair do menu com Tab também o fecha; sem relatedTarget é clique, que closeMenuOutside trata
  closeMenuOnBlur(event: FocusEvent): void {
    const menu = event.currentTarget as HTMLElement;
    if (event.relatedTarget && !menu.contains(event.relatedTarget as Node)) {
      this.openMenuId.set(null);
    }
  }

  // o botão clicado some da linha: sem isso o foco do teclado voltaria ao começo da página
  private focusRow(id: string): void {
    afterNextRender(
      () => {
        const row = this.host.nativeElement.querySelector(`[data-row="${id}"]`);
        const target = row?.querySelector<HTMLElement>('[data-row-focus]');
        (target ?? this.pageTitle()?.nativeElement)?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }

  /**
   * Há exclusão esperando a janela de desfazer. Enquanto for true, o `DELETE` ainda não
   * saiu: o lançamento e a linha de `recurring_generations` continuam no banco, então
   * "Gerar Recorrentes" responderia 0 sem que nada explicasse o porquê.
   */
  readonly deletePending = computed(() => this._pendingDeleteTimers().size > 0);

  isPendingDelete(id: string): boolean {
    return this._pendingDeleteTimers().has(id);
  }

  askDelete(t: Transaction): void {
    // um segundo temporizador deixaria o primeiro órfão, fora do alcance do "Desfazer"
    if (this.isPendingDelete(t.id)) return;

    const timer = setTimeout(() => this.performDelete(t.id), UNDO_DELETE_WINDOW_MS);
    this._pendingDeleteTimers.update((pending) => new Map(pending).set(t.id, timer));
    this.toast.actionable(`Lançamento "${t.description}" excluído.`, 'warning', {
      label: 'Desfazer',
      onClick: () => this.undoDelete(t.id),
    });
    this.openMenuId.set(null);
    this.focusRow(t.id);
  }

  undoDelete(id: string): void {
    clearTimeout(this._pendingDeleteTimers().get(id));
    this.removePendingDelete(id);
    this.focusRow(id);
  }

  private removePendingDelete(id: string): void {
    this._pendingDeleteTimers.update((pending) => {
      const next = new Map(pending);
      next.delete(id);
      return next;
    });
  }

  private performDelete(id: string): void {
    this.removePendingDelete(id);

    this.transactionService.delete(id).subscribe({
      next: () => this.fetchMonth({ keepOrder: true }),
      // errorInterceptor já mostra o erro (Fase 1, #35) — handler vazio só pro RxJS
      // não relançar por falta de observer
      error: () => {},
    });
  }

  togglePayment(t: Transaction): void {
    if (this.busy()) return;
    const markAsPaid = t.status !== 'PAGO';
    this.busy.set(true);
    this.openMenuId.set(null);

    this.transactionService.updatePayment(t.id, markAsPaid ? t.amountExpected : null).subscribe({
      next: (updated) => {
        // a linha muda já com a resposta, sem esperar a recarga
        this.transactions.update((list) => list.map((x) => (x.id === t.id ? updated : x)));
        this.offerUndo(
          `${t.description}: lançamento marcado como ${markAsPaid ? 'pago' : 'pendente'}.`,
          'success',
          [t],
        );
        this.focusRow(t.id);
        this.fetchMonth({ keepOrder: true });
      },
      error: () => this.busy.set(false),
    });
  }

  // recebe as contas como estavam antes da mudança: é delas que sai o valor real. O aviso
  // fica até ser fechado, e só a última ação oferece desfazer, para eles não se empilharem
  private offerUndo(message: string, type: ToastType, targets: Transaction[]): void {
    this.dismissUndo();
    this.undoToastId = this.toast.actionable(
      message,
      type,
      { label: 'Desfazer', onClick: () => this.restorePayments(targets) },
      { sticky: true },
    );
  }

  private dismissUndo(): void {
    if (this.undoToastId !== null) this.toast.dismiss(this.undoToastId);
    this.undoToastId = null;
  }

  private restorePayments(targets: Transaction[]): void {
    this.dismissUndo();
    // até a recarga, a tela ainda mostraria o estado antigo: um clique ou a barra em lote
    // enviaria o previsto por cima do valor restaurado
    this.requestGuard.next();
    this.busy.set(true);
    if (this.loadError()) this.loading.set(true);
    this.clearSelection();
    this.focusRow(targets[0].id);
    this.updatePayments(targets, (t) => t.amountPaid).subscribe((results) => {
      const failed = results.filter((r) => !r.ok).length;
      if (failed > 0) {
        this.toast.warning(
          `Não foi possível desfazer ${failed} lançamento(s). Confira os valores.`,
        );
      }
      this.fetchMonth({ keepOrder: true });
    });
  }

  // a falha de uma conta não interrompe as outras; o errorInterceptor mostra o erro de cada uma
  private updatePayments(
    targets: Transaction[],
    amountFor: (t: Transaction) => number | null,
  ): Observable<{ ok: boolean }[]> {
    return forkJoin(
      targets.map((t) =>
        this.transactionService.updatePayment(t.id, amountFor(t)).pipe(
          map(() => ({ ok: true })),
          catchError(() => of({ ok: false })),
        ),
      ),
    );
  }

  isSelected(id: string): boolean {
    return this.selectedIds().has(id);
  }

  toggleSelect(id: string): void {
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  toggleSelectAll(): void {
    this.selectedIds.set(new Set(this.allSelected() ? [] : this.filtered().map((t) => t.id)));
  }

  clearSelection(): void {
    this.selectedIds.set(new Set());
    this.selecting.set(false);
  }

  bulkUpdatePayment(markAsPaid: boolean): void {
    if (this.busy()) return;
    // só entra quem vai mudar de status: reenviar uma conta paga apagaria o valor real
    const statusToChange = markAsPaid ? 'PENDENTE' : 'PAGO';
    const targets = this.selected().filter(
      (t) => t.status === statusToChange && !this.isPendingDelete(t.id),
    );
    if (targets.length === 0) {
      this.toast.warning(`Nenhum lançamento ${markAsPaid ? 'pendente' : 'pago'} na seleção.`);
      return;
    }

    this.busy.set(true);
    this.updatePayments(targets, (t) => (markAsPaid ? t.amountExpected : null)).subscribe(
      (results) => {
        const changed = targets.filter((_, i) => results[i].ok);
        const failed = results.length - changed.length;
        const newStatus = markAsPaid ? 'pago(s)' : 'pendente(s)';
        const type = failed === 0 ? 'success' : 'warning';
        const message =
          failed === 0
            ? `${changed.length} lançamento(s) marcado(s) como ${newStatus}.`
            : `${changed.length} marcado(s) como ${newStatus}, ${failed} falharam.`;
        if (changed.length > 0) this.offerUndo(message, type, changed);
        else this.toast[type](message);
        this.clearSelection();
        this.pageTitle()?.nativeElement.focus({ preventScroll: true });
        this.fetchMonth({ keepOrder: true });
      },
    );
  }
}
