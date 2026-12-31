import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, throwError } from 'rxjs';
import { SplitService, SplitPayload } from '../../core/services/split.service';
import { PersonService } from '../../core/services/person.service';
import { DashboardService } from '../../core/services/dashboard.service';
import { MonthYear, MonthYearService } from '../../core/services/month-year.service';
import { ToastService } from '../../shared/services/toast.service';
import { BrlCurrencyPipe } from '../../shared/pipes/brl-currency.pipe';
import { MonthYearPipe } from '../../shared/pipes/month-year.pipe';
import { Person } from '../../core/models';
import { createLatestRequestGuard } from '../../core/rxjs/latest-request-guard';

interface PersonSplit {
  person: Person;
  percentage: number;
}

function currentMonth(): MonthYear {
  const now = new Date();
  return { month: now.getMonth() + 1, year: now.getFullYear() };
}

/** "dezembro" no ano corrente, "janeiro de 2027" nos outros */
function monthName(selected: MonthYear): string {
  const [month, year] = new MonthYearPipe().transform(selected).toLowerCase().split(' ');
  return selected.year === currentMonth().year ? month : `${month} de ${year}`;
}

@Component({
  selector: 'app-split',
  standalone: true,
  imports: [RouterLink, BrlCurrencyPipe],
  templateUrl: './split.component.html',
  styleUrl: './split.component.css',
})
export class SplitComponent implements OnInit {
  private readonly splitService = inject(SplitService);
  private readonly personService = inject(PersonService);
  private readonly dashboardService = inject(DashboardService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly monthYear = inject(MonthYearService);

  readonly items = signal<PersonSplit[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly saving = signal(false);
  // o erro só aparece depois de tentar salvar, e não enquanto a pessoa digita
  readonly triedToSave = signal(false);
  // null = ainda não se sabe o total do mês selecionado; zero é um total real
  readonly totalExpenseExpected = signal<number | null>(null);
  readonly expensesError = signal(false);

  private readonly expensesRequestGuard = createLatestRequestGuard();

  // Soma total dos percentuais em tempo real — arredonda pra 2 casas decimais (mesma
  // escala dos inputs) pra não deixar ruído de ponto flutuante rejeitar uma soma que já
  // bate 100 em decimal (ex.: vários percentuais de 2 casas podem somar 99.99999999999999)
  readonly totalPercentage = computed(() => {
    const sum = this.items().reduce((acc, i) => acc + (i.percentage || 0), 0);
    return Math.round(sum * 100) / 100;
  });

  private readonly negativeItem = computed(() => this.items().find((i) => i.percentage < 0));
  readonly totalValid = computed(() => this.totalPercentage() === 100 && !this.negativeItem());
  readonly showsError = computed(() => this.triedToSave() && !this.totalValid());

  readonly totalMessage = computed(() => {
    const negative = this.negativeItem();
    if (negative) return `O percentual de ${negative.person.name} não pode ser negativo`;
    const diff = Math.round((100 - this.totalPercentage()) * 100) / 100;
    if (diff === 0) return 'A soma está em 100%';
    const amount = `${Math.abs(diff).toLocaleString('pt-BR')}%`;
    if (diff < 0) return `Passou de 100% em ${amount}`;
    return `${diff === 1 ? 'Falta' : 'Faltam'} ${amount} para chegar a 100%`;
  });

  readonly selectedMonthName = computed(() => monthName(this.monthYear.selected()));
  readonly currentMonthName = monthName(currentMonth());

  // A regra é onipresente (não varia por mês) — só o mês atual pode ser editado
  // "a partir de agora"; visualizar um mês passado precisa deixar isso claro na tela
  readonly isViewingPastMonth = computed(() => {
    const { month, year } = this.monthYear.selected();
    const now = currentMonth();
    return year < now.year || (year === now.year && month < now.month);
  });

  // Valores calculados por pessoa com base no total de despesas
  readonly calculatedItems = computed(() => {
    const total = this.totalExpenseExpected();
    return this.items().map((i) => ({
      ...i,
      amount: total === null ? null : (total * i.percentage) / 100,
      // com um negativo, só ele está errado; sem negativo, o erro é da soma de todos
      hasError: this.showsError() && (!this.negativeItem() || i.percentage < 0),
      barWidth: Math.min(100, Math.max(0, i.percentage)),
    }));
  });

  constructor() {
    // A regra não varia por mês — só o total de despesas exibido acompanha a navegação
    effect(() => {
      const { month, year } = this.monthYear.selected();
      this.loadExpenses(year, month);
    });
  }

  ngOnInit(): void {
    this.loadSplit();
  }

  loadSplit(): void {
    this.loading.set(true);
    this.loadError.set(false);
    const { month, year } = currentMonth();
    forkJoin({
      persons: this.personService.getAll(),
      rule: this.splitService.getByMonth(year, month).pipe(
        catchError((err: HttpErrorResponse) =>
          // 404 não é falha: a regra ainda não foi configurada
          err.status === 404 ? of({ items: [] as PersonSplit[] }) : throwError(() => err),
        ),
      ),
    }).subscribe({
      next: ({ persons, rule }) => {
        const inRule = new Set(rule.items.map((i) => i.person.id));
        this.items.set([
          ...rule.items.map(({ person, percentage }) => ({ person, percentage })),
          // cadastrados depois da regra, ou salvos com 0%, que o backend não guarda
          ...persons
            .filter((person) => !inRule.has(person.id))
            .map((person) => ({ person, percentage: 0 })),
        ]);
        this.loading.set(false);
      },
      error: () => {
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  loadExpenses(year: number, month: number): void {
    const requestId = this.expensesRequestGuard.next();
    this.totalExpenseExpected.set(null);
    this.expensesError.set(false);
    this.dashboardService.getSummary(year, month).subscribe({
      next: (s) => {
        if (!this.expensesRequestGuard.isCurrent(requestId)) return; // resposta obsoleta, ignora
        this.totalExpenseExpected.set(s.totalExpenseExpected);
      },
      error: () => {
        if (!this.expensesRequestGuard.isCurrent(requestId)) return;
        this.expensesError.set(true);
      },
    });
  }

  updatePercentage(personId: string, value: string): void {
    // duas casas, como o backend guarda: a soma da tela precisa ser a mesma do envio
    const parsed = Math.round((parseFloat(value) || 0) * 100) / 100;
    this.items.update((items) =>
      items.map((i) => (i.person.id === personId ? { ...i, percentage: parsed } : i)),
    );
  }

  /** Ao sair do campo, mostra o valor que vale; durante a digitação, não mexe no texto. */
  showRounded(input: HTMLInputElement, percentage: number): void {
    input.value = String(percentage);
  }

  distributeEqually(): void {
    const count = this.items().length;
    if (count === 0) return;

    const base = Math.floor(100 / count);
    const remainder = 100 - base * count;

    this.items.update((items) =>
      items.map((i, idx) => ({
        ...i,
        percentage: idx === 0 ? base + remainder : base,
      })),
    );
  }

  save(): void {
    if (this.saving()) return;
    if (!this.totalValid()) {
      this.triedToSave.set(true);
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        { injector: this.injector },
      );
      return;
    }
    this.saving.set(true);

    const payload: SplitPayload = {
      // backend rejeita percentage <= 0 (regra: só quem tem participação real entra na divisão)
      items: this.items()
        .filter((i) => i.percentage > 0)
        .map((i) => ({
          personId: i.person.id,
          percentage: i.percentage,
        })),
    };

    this.splitService.save(payload).subscribe({
      next: () => {
        this.toast.success('Divisão salva!');
        this.triedToSave.set(false);
        this.saving.set(false);
      },
      error: () => this.saving.set(false),
    });
  }
}
