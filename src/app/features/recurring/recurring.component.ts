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
import { NgTemplateOutlet } from '@angular/common';
import { form, FormField, required, min, validate } from '@angular/forms/signals';
import { RecurringService, RecurringPayload } from '../../core/services/recurring.service';
import { CategoryService } from '../../core/services/category.service';
import { ToastService } from '../../shared/services/toast.service';
import { RecurringTransaction, Category } from '../../core/models';
import { BrlCurrencyPipe } from '../../shared/pipes/brl-currency.pipe';
import { CurrencyInputComponent } from '../../shared/components/currency-input/currency-input.component';

type FilterActive = 'TODOS' | 'ATIVOS' | 'INATIVOS';
type SortColumn = 'description' | 'category' | 'dueDay' | 'defaultAmount';

interface RecurringModel extends Omit<RecurringPayload, 'defaultAmount'> {
  defaultAmount: number | null;
}

const EMPTY_MODEL: RecurringModel = {
  description: '',
  categoryId: '',
  type: 'DESPESA',
  defaultAmount: null,
  dueDay: null,
};

function compareByColumn(
  a: RecurringTransaction,
  b: RecurringTransaction,
  column: SortColumn,
): number {
  switch (column) {
    case 'description':
      return a.description.localeCompare(b.description);
    case 'category':
      return a.category.name.localeCompare(b.category.name);
    case 'dueDay':
      return (a.dueDay ?? 0) - (b.dueDay ?? 0);
    case 'defaultAmount':
      return a.defaultAmount - b.defaultAmount;
  }
}

@Component({
  selector: 'app-recurring',
  standalone: true,
  imports: [NgTemplateOutlet, FormField, BrlCurrencyPipe, CurrencyInputComponent],
  templateUrl: './recurring.component.html',
  styleUrl: './recurring.component.css',
})
export class RecurringComponent implements OnInit {
  private readonly recurringService = inject(RecurringService);
  private readonly categoryService = inject(CategoryService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly brl = new BrlCurrencyPipe();

  private readonly pageTitle = viewChild.required<ElementRef<HTMLElement>>('pageTitle');
  private readonly formDialog = viewChild<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly deactivateDialog = viewChild<ElementRef<HTMLDialogElement>>('deactivateDialog');

  readonly recurrings = signal<RecurringTransaction[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  // dentro da janela: o aviso comum fica atrás dela, desfocado e fora do alcance
  readonly saveError = signal(false);
  readonly showForm = signal(false);
  readonly editing = signal<RecurringTransaction | null>(null);
  readonly editingId = computed(() => this.editing()?.id ?? null);
  readonly deactivating = signal<RecurringTransaction | null>(null);
  readonly filterActive = signal<FilterActive>('ATIVOS');
  readonly searchText = signal<string>('');
  readonly sortColumn = signal<SortColumn>('dueDay');
  readonly sortDirection = signal<'asc' | 'desc'>('asc');

  private readonly model = signal<RecurringModel>({ ...EMPTY_MODEL });

  readonly recurringForm = form(this.model, (f) => {
    required(f.description, { message: 'Descrição obrigatória' });
    validate(f.description, ({ value }) =>
      value() && !value().trim() ? { kind: 'blank', message: 'Descrição obrigatória' } : undefined,
    );
    required(f.categoryId, { message: 'Categoria obrigatória' });
    required(f.defaultAmount, { message: 'Valor obrigatório' });
    min(f.defaultAmount, 0.01, { message: 'Valor deve ser positivo' });
    validate(f.dueDay, ({ value }) => {
      const v = value();
      return v != null && (!Number.isInteger(v) || v < 1 || v > 31)
        ? { kind: 'range', message: 'Dia do vencimento deve ser entre 1 e 31' }
        : undefined;
    });
  });

  private readonly fields = [
    this.recurringForm.description,
    this.recurringForm.defaultAmount,
    this.recurringForm.dueDay,
    this.recurringForm.categoryId,
  ];

  readonly formValid = computed(() => this.fields.every((field) => field().valid()));

  readonly filtered = computed(() => {
    const active = this.filterActive();
    const search = this.searchText().trim().toLowerCase();
    const column = this.sortColumn();
    const direction = this.sortDirection() === 'asc' ? 1 : -1;

    return this.recurrings()
      .filter(
        (r) =>
          (active === 'TODOS' || r.active === (active === 'ATIVOS')) &&
          (!search || r.description.toLowerCase().includes(search)),
      )
      .sort(
        (a, b) =>
          // sem dia definido fica no fim nas duas direções
          (column === 'dueDay' ? Number(a.dueDay === null) - Number(b.dueDay === null) : 0) ||
          direction * compareByColumn(a, b, column) ||
          a.description.localeCompare(b.description),
      );
  });

  readonly isFiltering = computed(
    () => this.searchText().trim() !== '' || this.filterActive() !== 'ATIVOS',
  );

  readonly monthlySentence = computed(() => {
    const total = (type: RecurringTransaction['type']) =>
      this.recurrings()
        .filter((r) => r.active && r.type === type)
        .reduce((sum, r) => sum + r.defaultAmount, 0);
    const income = total('RECEITA');
    const expense = total('DESPESA');
    const parts = [
      income > 0 ? `entram ${this.brl.transform(income)}` : '',
      expense > 0 ? `saem ${this.brl.transform(expense)}` : '',
    ].filter(Boolean);
    return parts.length > 0 ? `Todo mês ${parts.join(' e ')}.` : 'Nenhum recorrente ativo.';
  });

  readonly categoriesByType = computed(() => {
    const type = this.recurringForm.type().value();
    return this.categories().filter((c) => c.type === type);
  });

  constructor() {
    afterRenderEffect(() => {
      if (this.showForm()) this.openDialog(this.formDialog());
      if (this.deactivating()) this.openDialog(this.deactivateDialog());
    });
  }

  private openDialog(dialog?: ElementRef<HTMLDialogElement>): void {
    if (dialog && !dialog.nativeElement.open) dialog.nativeElement.showModal();
  }

  ngOnInit(): void {
    this.loading.set(true);
    this.load();
    this.loadCategories();
  }

  /** Só a primeira carga e a nova tentativa mostram o carregamento; depois de uma ação, não. */
  load(afterLoad?: () => void): void {
    this.recurringService.getAll().subscribe({
      next: (data) => {
        this.recurrings.set(data);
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
    this.loading.set(true);
    this.load();
  }

  loadCategories(): void {
    this.categoryService.getAll().subscribe({
      next: (data) => this.categories.set(data),
      // errorInterceptor já avisa; abrir o formulário tenta de novo
      error: () => {},
    });
  }

  setFilter(f: string): void {
    this.filterActive.set(f as FilterActive);
  }

  setSort(column: SortColumn): void {
    if (this.sortColumn() === column) {
      this.sortDirection.update((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      this.sortColumn.set(column);
      this.sortDirection.set('asc');
    }
  }

  ariaSort(column: SortColumn): 'ascending' | 'descending' | null {
    if (this.sortColumn() !== column) return null;
    return this.sortDirection() === 'asc' ? 'ascending' : 'descending';
  }

  dueLabel(r: RecurringTransaction): string {
    return r.dueDay === null ? 'Sem dia definido' : `Todo dia ${r.dueDay}`;
  }

  detailsOf(r: RecurringTransaction): string {
    return [r.type === 'RECEITA' ? 'Receita' : '', r.active ? '' : 'inativo']
      .filter(Boolean)
      .join(' · ');
  }

  hasError(field: { touched(): boolean; invalid(): boolean }): boolean {
    return field.touched() && field.invalid();
  }

  setType(type: string): void {
    // clicar no tipo já escolhido não pode apagar a categoria
    if (type === this.recurringForm.type().value()) return;
    this.recurringForm.type().value.set(type as 'RECEITA' | 'DESPESA');
    this.recurringForm.categoryId().value.set('');
  }

  openCreate(): void {
    this.openForm(null, { ...EMPTY_MODEL });
  }

  openEdit(r: RecurringTransaction): void {
    this.openForm(r, {
      description: r.description,
      categoryId: r.category.id,
      type: r.type,
      defaultAmount: r.defaultAmount,
      dueDay: r.dueDay ?? null,
    });
  }

  private openForm(editing: RecurringTransaction | null, model: RecurringModel): void {
    if (this.categories().length === 0) this.loadCategories();
    this.editing.set(editing);
    this.model.set(model);
    // sem isto, os erros da vez anterior já apareceriam na abertura
    this.recurringForm().reset();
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

  closeDeactivate(): void {
    this.deactivateDialog()?.nativeElement.close();
    this.deactivating.set(null);
  }

  save(): void {
    if (this.saving()) return;
    if (!this.formValid()) {
      this.showErrors();
      return;
    }
    this.saving.set(true);
    this.saveError.set(false);

    // obrigatório: formValid já garantiu o valor
    const payload = this.model() as RecurringPayload;
    const id = this.editingId();

    const request$ = id
      ? this.recurringService.update(id, payload)
      : this.recurringService.create(payload);

    request$.subscribe({
      next: () => {
        this.toast.success(id ? 'Recorrente atualizado!' : 'Recorrente criado!');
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

  confirmDeactivate(): void {
    const recurring = this.deactivating();
    if (!recurring || this.saving()) return;
    this.saving.set(true);

    this.recurringService.deactivate(recurring.id).subscribe({
      next: () => {
        this.toast.success('Recorrente desativado. Lançamentos já gerados não foram afetados.');
        this.saving.set(false);
        this.closeDeactivate();
        // o botão que abriu a confirmação some junto com a linha ou com a opção
        this.load(() => this.pageTitle().nativeElement.focus());
      },
      error: () => {
        this.saving.set(false);
        this.closeDeactivate();
      },
    });
  }
}
