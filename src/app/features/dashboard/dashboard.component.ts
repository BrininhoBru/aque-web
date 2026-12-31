import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  NgApexchartsModule,
  ApexAxisChartSeries,
  ApexChart,
  ApexLegend,
  ApexTooltip,
  ApexDataLabels,
  ApexXAxis,
  ApexYAxis,
  ApexStroke,
  ApexGrid,
  ApexMarkers,
} from 'ng-apexcharts';
import { DashboardService } from '../../core/services/dashboard.service';
import { MonthYear, MonthYearService } from '../../core/services/month-year.service';
import { MonthYearPipe } from '../../shared/pipes/month-year.pipe';
import { BrlCurrencyPipe } from '../../shared/pipes/brl-currency.pipe';
import {
  CategoryTotal,
  DashboardSummary,
  MonthEvolution,
  SplitResult,
  Transaction,
} from '../../core/models';
import { TransactionService } from '../../core/services/transaction.service';
import { createLatestRequestGuard } from '../../core/rxjs/latest-request-guard';
import { chartTheme } from '../../shared/chart-theme';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../shared/services/toast.service';
import { dueLabel, isOverdue } from '../../core/due-date';

export type LineChartOptions = {
  series: ApexAxisChartSeries;
  chart: ApexChart;
  xaxis: ApexXAxis;
  yaxis: ApexYAxis;
  stroke: ApexStroke;
  legend: ApexLegend;
  tooltip: ApexTooltip;
  dataLabels: ApexDataLabels;
  grid: ApexGrid;
  markers: ApexMarkers;
  colors: string[];
};

type CategoryFilter = 'DESPESA' | 'RECEITA';
type LineFilter = 'EXPECTED' | 'PAID';

const VISIBLE_BILLS = 6;
const FAILED = 'failed';

// 0,1 + 0,2 passa de 0,3 em ponto flutuante, e um saldo zero viraria "Deve faltar"
function toCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

const MONTH_LABELS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [NgTemplateOutlet, RouterLink, BrlCurrencyPipe, MonthYearPipe, NgApexchartsModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent {
  readonly isOverdue = isOverdue;
  private readonly dashboardService = inject(DashboardService);
  private readonly transactionService = inject(TransactionService);
  private readonly toast = inject(ToastService);
  private readonly brl = new BrlCurrencyPipe();
  private readonly theme = inject(ThemeService);
  readonly monthYear = inject(MonthYearService);

  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly summary = signal<DashboardSummary | null>(null);
  readonly byCategory = signal<CategoryTotal[]>([]);
  readonly evolution = signal<MonthEvolution[]>([]);
  readonly split = signal<SplitResult | null>(null);
  readonly splitError = signal(false);
  readonly byCategoryError = signal(false);
  readonly evolutionError = signal(false);
  readonly transactions = signal<Transaction[]>([]);
  readonly allPendingExpenses = signal<Transaction[]>([]);
  readonly otherOverdueError = signal(false);
  readonly payingId = signal<string | null>(null);
  readonly categoryFilter = signal<CategoryFilter>('DESPESA');
  readonly lineFilter = signal<LineFilter>('EXPECTED');

  // pago mais pendente, e não o previsto: a conta paga por outro valor já mudou o mês, e só
  // assim "Sai no mês" bate com o que falta e o que já foi pago, no cartão ao lado
  readonly closing = computed(() => {
    const month = this.summary();
    if (!month) return null;
    const income = toCents(month.totalIncomePaid + month.totalIncomePending);
    const expense = toCents(month.totalExpensePaid + month.totalExpensePending);
    return {
      income,
      expense,
      balance: toCents(income - expense),
      aboveExpected: toCents(expense - month.totalExpenseExpected),
    };
  });

  private readonly pageTitle = viewChild.required<ElementRef<HTMLElement>>('pageTitle');
  private readonly billsTitle = viewChild<ElementRef<HTMLElement>>('billsTitle');

  readonly pendingBills = computed(() =>
    this.transactions()
      .filter((t) => t.type === 'DESPESA' && t.status === 'PENDENTE')
      // sem vencimento vai para o fim; as vencidas ficam na frente por serem as mais antigas
      .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')),
  );
  readonly visibleBills = computed(() => this.pendingBills().slice(0, VISIBLE_BILLS));

  readonly overdueBills = computed(() => this.pendingBills().filter((t) => isOverdue(t)));

  // o totalOverdue* do backend mistura todos os meses e não diz quais são
  readonly otherOverdueMonths = computed(() => {
    const months = new Map<string, { period: MonthYear; count: number; amount: number }>();
    for (const t of this.allPendingExpenses()) {
      const period = { month: t.referenceMonth, year: t.referenceYear };
      const isSelected =
        period.month === this.monthYear.month() && period.year === this.monthYear.year();
      if (isSelected || !isOverdue(t)) continue;

      const key = `${period.year}-${String(period.month).padStart(2, '0')}`;
      const total = months.get(key) ?? { period, count: 0, amount: 0 };
      total.count += 1;
      total.amount += t.amountExpected;
      months.set(key, total);
    }
    return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([, total]) => total);
  });

  readonly pendingSentence = computed(() => {
    const count = this.pendingBills().length;
    const overdue = this.overdueBills().length;
    if (count === 1) return overdue ? 'É 1 conta, e já venceu.' : 'É 1 conta.';
    if (!overdue) return `São ${count} contas.`;
    if (overdue === count) return `São ${count} contas, e todas já venceram.`;
    return `São ${count} contas, e ${overdue} já ${overdue === 1 ? 'venceu' : 'venceram'}.`;
  });

  readonly categoryBars = computed(() => {
    const totals = this.byCategory()
      .filter((c) => c.category.type === this.categoryFilter())
      .sort((a, b) => b.totalExpected - a.totalExpected);
    const total = totals.reduce((sum, c) => sum + c.totalExpected, 0) || 1;
    return totals.map((c) => ({ ...c, share: (c.totalExpected / total) * 100 }));
  });

  // Opções do gráfico de linha
  readonly lineChartOptions = computed<LineChartOptions>(() => {
    const theme = chartTheme(this.theme.dark());
    const evo = this.evolution();
    const isPaid = this.lineFilter() === 'PAID';

    const incomeData = evo.map((e) => (isPaid ? e.totalIncomePaid : e.totalIncomeExpected));
    const expenseData = evo.map((e) => (isPaid ? e.totalExpensePaid : e.totalExpenseExpected));

    return {
      series: [
        { name: 'Receitas', data: incomeData },
        { name: 'Despesas', data: expenseData },
      ],
      chart: {
        type: 'line',
        height: 280,
        background: 'transparent',
        foreColor: theme.foreColor,
        fontFamily: 'Figtree, sans-serif',
        toolbar: { show: false },
        // roda em JavaScript, fora do alcance da regra de movimento reduzido do CSS
        animations: {
          enabled: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          speed: 400,
        },
      },
      colors: theme.evolution,
      stroke: {
        // reta: a curva inventaria valores entre um mês e outro
        curve: 'straight',
        width: 2.5,
        dashArray: [0, 5],
      },
      markers: {
        size: 4,
        strokeWidth: 0,
        hover: { size: 6 },
      },
      xaxis: {
        categories: MONTH_LABELS,
        labels: {
          style: { colors: theme.foreColor, fontSize: '13px' },
        },
        axisBorder: { show: false },
        axisTicks: { show: false },
        crosshairs: { show: true },
      },
      yaxis: {
        // do zero: com a base cortada, um gasto alto pareceria quase nada
        min: 0,
        tickAmount: 4,
        labels: {
          style: { colors: theme.foreColor, fontSize: '13px' },
          formatter: (val: number) =>
            'R$ ' +
            val.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
        },
      },
      grid: {
        borderColor: theme.gridBorder,
        strokeDashArray: 4,
        xaxis: { lines: { show: false } },
        yaxis: { lines: { show: true } },
      },
      dataLabels: { enabled: false },
      legend: {
        position: 'top',
        fontSize: '14px',
        fontFamily: 'Figtree, sans-serif',
        labels: { colors: theme.foreColor },
        markers: { size: 6 },
      },
      tooltip: {
        theme: theme.tooltipTheme,
        x: { show: true },
        y: {
          formatter: (val: number) =>
            'R$ ' + val.toLocaleString('pt-BR', { minimumFractionDigits: 2 }),
        },
      },
    };
  });

  private readonly requestGuard = createLatestRequestGuard();
  private readonly undo = signal<{ toastId: number; bill: Transaction } | null>(null);
  // some junto com o aviso, também quando ele é fechado no ×
  readonly undoableBill = computed(() => {
    const undo = this.undo();
    return undo && this.toast.toasts().some((t) => t.id === undo.toastId) ? undo.bill : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.dismissUndo());
    effect(() => {
      const { month, year } = this.monthYear.selected();
      this.load(year, month);
    });
  }

  // silent: recarrega sem trocar a tela pelo esqueleto, para a lista não sumir a cada conta paga
  load(year: number, month: number, { silent = false } = {}): void {
    const requestId = this.requestGuard.next();
    if (!silent) this.loading.set(true);
    this.loadError.set(false);

    forkJoin({
      summary: this.dashboardService.getSummary(year, month),
      // nenhum dos dois impede de ver o que falta pagar
      byCategory: this.dashboardService.getByCategory(year, month).pipe(catchError(() => of(null))),
      evolution: this.dashboardService.getEvolution(year).pipe(catchError(() => of(null))),
      transactions: this.transactionService.getAll({ year, month }),
      // sem mês: é de onde saem as vencidas dos outros meses
      // falhar aqui só afeta o aviso, não o mês
      allPending: this.transactionService
        .getAll({ type: 'DESPESA', status: 'PENDENTE' })
        .pipe(catchError(() => of(null))),
      // trata o próprio erro em vez de deixar derrubar o forkJoin inteiro — um mês sem
      // split configurado (404) não pode invalidar summary/byCategory/evolution
      split: this.dashboardService
        .getSplit(year, month)
        .pipe(catchError((error: HttpErrorResponse) => of(error.status === 404 ? null : FAILED))),
    }).subscribe({
      next: (data) => {
        if (!this.requestGuard.isCurrent(requestId)) return; // resposta obsoleta, ignora
        this.summary.set(data.summary);
        this.byCategory.set(data.byCategory ?? []);
        this.byCategoryError.set(data.byCategory === null);
        this.evolution.set(data.evolution ?? []);
        this.evolutionError.set(data.evolution === null);
        this.transactions.set(data.transactions);
        this.allPendingExpenses.set(data.allPending ?? []);
        this.otherOverdueError.set(data.allPending === null);
        const isSplitFailed = data.split === FAILED;
        this.split.set(isSplitFailed ? null : (data.split as SplitResult | null));
        // só aqui, depois da proteção: a falha atrasada de outro mês não pode marcar o atual
        this.splitError.set(isSplitFailed);
        this.loading.set(false);
      },
      error: () => {
        if (!this.requestGuard.isCurrent(requestId)) return;
        this.summary.set(null);
        this.byCategory.set([]);
        this.evolution.set([]);
        this.transactions.set([]);
        this.allPendingExpenses.set([]);
        this.split.set(null);
        this.loadError.set(true);
        this.loading.set(false);
      },
    });
  }

  dueLabel(bill: Transaction): string {
    return dueLabel(bill, this.monthYear.selected());
  }

  markAsPaid(bill: Transaction): void {
    if (this.payingId()) return;
    this.payingId.set(bill.id);

    this.transactionService.updatePayment(bill.id, bill.amountExpected).subscribe({
      next: () => {
        this.payingId.set(null);
        this.offerUndo(bill);
        // a linha vai sumir com o botão focado; sem isso o foco do teclado volta ao topo
        this.focusHeading(this.pendingBills().length === 1);
        this.reload();
      },
      // o errorInterceptor já mostra o erro; aqui só libera o botão
      error: () => this.payingId.set(null),
    });
  }

  // fica até ser fechado: 4s não bastam para quem usa teclado ou lê devagar. Só o último
  // pagamento oferece desfazer, para os avisos não se empilharem
  private offerUndo(bill: Transaction): void {
    this.dismissUndo();
    const toastId = this.toast.actionable(
      `${bill.description}: lançamento marcado como pago, ${this.brl.transform(bill.amountExpected)}.`,
      'success',
      { label: 'Desfazer', onClick: () => this.undoPayment(bill) },
      { sticky: true },
    );
    this.undo.set({ toastId, bill });
  }

  private dismissUndo(): void {
    const undo = this.undo();
    if (undo) this.toast.dismiss(undo.toastId);
    this.undo.set(null);
  }

  private focusHeading(isListGone = false): void {
    const target = (!isListGone && this.billsTitle()) || this.pageTitle();
    target.nativeElement.focus({ preventScroll: true });
  }

  undoPayment(bill: Transaction): void {
    this.focusHeading();
    this.dismissUndo();
    this.transactionService.updatePayment(bill.id, null).subscribe({
      next: () => this.reload(),
      error: () => {}, // o errorInterceptor já mostra o erro
    });
  }

  // o botão some quando der certo, e o foco do teclado sumiria com ele
  retry(): void {
    this.focusHeading(true);
    this.load(this.monthYear.year(), this.monthYear.month(), { silent: !this.loadError() });
  }

  private reload(): void {
    this.load(this.monthYear.year(), this.monthYear.month(), { silent: true });
  }

  setCategoryFilter(f: string): void {
    this.categoryFilter.set(f as CategoryFilter);
  }

  setLineFilter(f: string): void {
    this.lineFilter.set(f as LineFilter);
  }
}
