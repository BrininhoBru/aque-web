import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { form, FormField, required, min, validate } from '@angular/forms/signals';
import { RecurringService, RecurringPayload } from '../../core/services/recurring.service';
import { CategoryService } from '../../core/services/category.service';
import { ToastService } from '../../shared/services/toast.service';
import { RecurringTransaction, Category } from '../../core/models';
import { CurrencyInputComponent } from '../../shared/components/currency-input/currency-input.component';

type FilterActive = 'TODOS' | 'ATIVOS' | 'INATIVOS';
type SortColumn = 'description' | 'category' | 'type' | 'defaultAmount';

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
    case 'type':
      return a.type.localeCompare(b.type);
    case 'defaultAmount':
      return a.defaultAmount - b.defaultAmount;
  }
}

@Component({
  selector: 'app-recurring',
  standalone: true,
  imports: [CommonModule, FormField, CurrencyInputComponent],
  templateUrl: './recurring.component.html',
  styles: [
    `
      /* ── Card layout ─────────────────────────────────────────── */
      .rc-card {
        padding: 0.875rem 1rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
      }
      .rc-card-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.5rem;
      }
      .rc-card-desc {
        display: flex;
        align-items: center;
        gap: 0.375rem;
        flex: 1;
        min-width: 0;
      }
      .rc-card-icon {
        color: var(--color-ledger-ink-lt);
        flex-shrink: 0;
      }
      .rc-card-title {
        font-size: 15px;
        font-weight: 500;
        color: var(--color-ledger-ink);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .rc-card-mid {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-top: 0.5rem;
        border-top: 1px solid var(--color-ledger-border-lt);
      }
      .rc-card-category {
        font-size: 13px;
        color: var(--color-ledger-ink-md);
      }
      .rc-card-amount {
        font-family: var(--font-mono);
        font-size: 14px;
        font-weight: 500;
      }
      .rc-card-actions {
        display: flex;
        gap: 4px;
        justify-content: flex-end;
      }
    `,
  ],
})
export class RecurringComponent implements OnInit {
  private readonly recurringService = inject(RecurringService);
  private readonly categoryService = inject(CategoryService);
  private readonly toast = inject(ToastService);

  readonly recurrings = signal<RecurringTransaction[]>([]);
  readonly categories = signal<Category[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly showForm = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly confirmDeactivateId = signal<string | null>(null);
  readonly filterActive = signal<FilterActive>('ATIVOS');
  readonly searchText = signal<string>('');
  readonly sortColumn = signal<SortColumn | null>(null);
  readonly sortDirection = signal<'asc' | 'desc'>('asc');

  private readonly model = signal<RecurringPayload>({
    description: '',
    categoryId: '',
    type: 'DESPESA',
    defaultAmount: 0,
    dueDay: null,
  });

  readonly recurringForm = form(this.model, (f) => {
    required(f.description, { message: 'Descrição obrigatória' });
    required(f.categoryId, { message: 'Categoria obrigatória' });
    required(f.defaultAmount, { message: 'Valor obrigatório' });
    min(f.defaultAmount, 0.01, { message: 'Valor deve ser positivo' });
    validate(f.dueDay, ({ value }) => {
      const v = value();
      return v != null && (v < 1 || v > 31)
        ? { kind: 'range', message: 'Dia do vencimento deve ser entre 1 e 31' }
        : undefined;
    });
  });

  readonly formValid = computed(
    () =>
      this.recurringForm.description().valid() &&
      this.recurringForm.categoryId().valid() &&
      this.recurringForm.defaultAmount().valid() &&
      this.recurringForm.dueDay().valid(),
  );

  readonly filtered = computed(() => {
    const f = this.filterActive();
    const search = this.searchText().trim().toLowerCase();

    let list = this.recurrings().filter((r) => {
      const activeOk = f === 'TODOS' || (f === 'ATIVOS' ? r.active : !r.active);
      const searchOk = !search || r.description.toLowerCase().includes(search);
      return activeOk && searchOk;
    });

    const column = this.sortColumn();
    if (column) {
      const dir = this.sortDirection() === 'asc' ? 1 : -1;
      list = [...list].sort((a, b) => dir * compareByColumn(a, b, column));
    }

    return list;
  });

  readonly categoriesByType = computed(() => {
    const type = this.recurringForm.type().value();
    return this.categories().filter((c) => c.type === type);
  });

  ngOnInit(): void {
    this.load();
    this.loadCategories();
  }

  load(): void {
    this.loading.set(true);
    this.recurringService.getAll().subscribe({
      next: (data) => {
        this.recurrings.set(data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  loadCategories(): void {
    this.categoryService.getAll().subscribe({
      next: (data) => this.categories.set(data),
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

  setType(type: string): void {
    this.recurringForm.type().value.set(type as 'RECEITA' | 'DESPESA');
    this.recurringForm.categoryId().value.set('');
  }

  openCreate(): void {
    this.editingId.set(null);
    this.model.set({
      description: '',
      categoryId: '',
      type: 'DESPESA',
      defaultAmount: 0,
      dueDay: null,
    });
    this.showForm.set(true);
  }

  openEdit(r: RecurringTransaction): void {
    this.editingId.set(r.id);
    this.model.set({
      description: r.description,
      categoryId: r.category.id,
      type: r.type,
      defaultAmount: r.defaultAmount,
      dueDay: r.dueDay ?? null,
    });
    this.showForm.set(true);
  }

  closeForm(): void {
    this.showForm.set(false);
    this.editingId.set(null);
  }

  save(): void {
    if (!this.formValid() || this.saving()) return;
    this.saving.set(true);

    const payload = this.model();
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
      error: () => this.saving.set(false),
    });
  }

  askDeactivate(id: string): void {
    this.confirmDeactivateId.set(id);
  }
  cancelDeactivate(): void {
    this.confirmDeactivateId.set(null);
  }

  confirmDeactivate(): void {
    const id = this.confirmDeactivateId();
    if (!id) return;

    this.recurringService.deactivate(id).subscribe({
      next: () => {
        this.toast.success('Recorrente desativado. Lançamentos já gerados não foram afetados.');
        this.confirmDeactivateId.set(null);
        this.load();
      },
      error: () => this.confirmDeactivateId.set(null),
    });
  }
}
