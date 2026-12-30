import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  signal,
  computed,
  OnInit,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { form, FormField, required, min, validate } from '@angular/forms/signals';
import { TransactionService, TransactionPayload } from '../../../core/services/transaction.service';
import { CategoryService } from '../../../core/services/category.service';
import { ToastService } from '../../../shared/services/toast.service';
import { MonthYearService } from '../../../core/services/month-year.service';
import { Category } from '../../../core/models';
import { CurrencyInputComponent } from '../../../shared/components/currency-input/currency-input.component';

const MIN_TRANSACTION_YEAR = 2000;
const MAX_TRANSACTION_YEAR = new Date().getFullYear() + 10;

const PERIOD_FORMAT = /^(\d{4})-(0[1-9]|1[0-2])$/;

function toPeriod(month: number, year: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

interface TransactionModel {
  description: string;
  categoryId: string;
  type: 'RECEITA' | 'DESPESA';
  /** AAAA-MM, o formato do campo de mês do navegador */
  referencePeriod: string;
  amountExpected: number | null;
  amountPaid: number | null;
  dueDate: string | null;
}

@Component({
  selector: 'app-transaction-form',
  standalone: true,
  imports: [NgTemplateOutlet, FormField, CurrencyInputComponent],
  templateUrl: './transaction-form.component.html',
  styleUrl: './transaction-form.component.css',
})
export class TransactionFormComponent implements OnInit {
  private readonly transactionService = inject(TransactionService);
  private readonly categoryService = inject(CategoryService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly monthYear = inject(MonthYearService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly editingId = signal<string | null>(null);
  readonly loading = signal(false);
  // sem os dados, o formulário vazio salvaria por cima do lançamento
  readonly loadError = signal(false);
  readonly saving = signal(false);
  readonly categories = signal<Category[]>([]);

  readonly categoriesByType = computed(() =>
    this.categories().filter((c) => c.type === this.transactionForm.type().value()),
  );

  private readonly model = signal<TransactionModel>({
    description: '',
    categoryId: '',
    type: 'DESPESA',
    referencePeriod: toPeriod(this.monthYear.month(), this.monthYear.year()),
    amountExpected: null,
    amountPaid: null,
    dueDate: null,
  });

  readonly transactionForm = form(this.model, (f) => {
    required(f.description, { message: 'Descrição obrigatória' });
    validate(f.description, ({ value }) =>
      value() && !value().trim() ? { kind: 'blank', message: 'Descrição obrigatória' } : undefined,
    );
    required(f.categoryId, { message: 'Categoria obrigatória' });
    required(f.referencePeriod, { message: 'Mês de referência obrigatório' });
    validate(f.referencePeriod, ({ value }) => {
      if (!value()) return undefined;
      const match = PERIOD_FORMAT.exec(value());
      // navegador sem campo de mês mostra um de texto comum: a mensagem ensina o formato
      if (!match) return { kind: 'period', message: 'Escreva o ano e o mês, como 2026-03' };
      const year = Number(match[1]);
      return year < MIN_TRANSACTION_YEAR || year > MAX_TRANSACTION_YEAR
        ? {
            kind: 'year',
            message: `O ano deve ficar entre ${MIN_TRANSACTION_YEAR} e ${MAX_TRANSACTION_YEAR}`,
          }
        : undefined;
    });
    required(f.amountExpected, { message: 'Valor previsto obrigatório' });
    min(f.amountExpected, 0.01, { message: 'Valor previsto deve ser positivo' });
    validate(f.amountPaid, ({ value }) => {
      const v = value();
      return v != null && v <= 0
        ? { kind: 'positive', message: 'Valor pago deve ser maior que zero' }
        : undefined;
    });
  });

  private readonly fields = [
    this.transactionForm.description,
    this.transactionForm.amountExpected,
    this.transactionForm.categoryId,
    this.transactionForm.referencePeriod,
    this.transactionForm.amountPaid,
  ];

  readonly formValid = computed(() => this.fields.every((field) => field().valid()));

  ngOnInit(): void {
    this.categoryService.getAll().subscribe({
      next: (data) => this.categories.set(data),
      // errorInterceptor já loga/avisa o erro; precisa de um handler aqui só pra evitar
      // que o RxJS relance a HttpErrorResponse por falta de observer de erro.
      error: () => {},
    });

    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.editingId.set(id);
      this.loadTransaction(id);
    }
  }

  loadTransaction(id: string): void {
    this.loading.set(true);
    this.loadError.set(false);
    // Busca via listagem filtrando por id (API não tem GET /transactions/:id na spec)
    this.transactionService.getAll().subscribe({
      next: (data) => {
        const t = data.find((x) => x.id === id);
        if (t) {
          this.model.set({
            description: t.description,
            categoryId: t.category.id,
            type: t.type,
            referencePeriod: toPeriod(t.referenceMonth, t.referenceYear),
            amountExpected: t.amountExpected,
            amountPaid: t.amountPaid,
            dueDate: t.dueDate,
          });
        } else {
          this.toast.error('Lançamento não encontrado.');
          this.goBack();
        }
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  hasError(field: { touched(): boolean; invalid(): boolean }): boolean {
    return field.touched() && field.invalid();
  }

  setType(type: string): void {
    // clicar no tipo já escolhido não pode apagar a categoria
    if (type === this.transactionForm.type().value()) return;
    this.transactionForm.type().value.set(type as 'RECEITA' | 'DESPESA');
    this.transactionForm.categoryId().value.set('');
  }

  save(): void {
    if (this.saving()) return;
    if (!this.formValid()) {
      this.showErrors();
      return;
    }
    this.saving.set(true);

    const data = this.model();
    const [referenceYear, referenceMonth] = data.referencePeriod.split('-').map(Number);
    const payload: TransactionPayload = {
      description: data.description,
      categoryId: data.categoryId,
      type: data.type,
      referenceMonth,
      referenceYear,
      amountExpected: data.amountExpected!, // obrigatório: formValid já garantiu
      amountPaid: data.amountPaid,
      dueDate: data.dueDate || null,
    };

    const id = this.editingId();
    const request$ = id
      ? this.transactionService.update(id, payload)
      : this.transactionService.create(payload);

    request$.subscribe({
      next: () => {
        this.toast.success(id ? 'Lançamento atualizado!' : 'Lançamento criado!');
        this.goBack();
      },
      error: () => {
        this.saving.set(false);
      },
    });
  }

  private showErrors(): void {
    this.fields.forEach((field) => field().markAsTouched());
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }

  // os filtros da lista vieram na URL e voltam com ela
  goBack(): void {
    this.router.navigate(['/transactions'], { queryParamsHandling: 'preserve' });
  }
}
