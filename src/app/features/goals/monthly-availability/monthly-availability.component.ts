import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { MonthYearService } from '../../../core/services/month-year.service';
import { GoalService } from '../../../core/services/goal.service';
import { GoalAvailability } from '../../../core/models';
import { BrlCurrencyPipe } from '../../../shared/pipes/brl-currency.pipe';
import { MonthYearPipe } from '../../../shared/pipes/month-year.pipe';

@Component({
  selector: 'app-monthly-availability',
  standalone: true,
  imports: [RouterLink, BrlCurrencyPipe],
  templateUrl: './monthly-availability.component.html',
  styles: `
    :host {
      display: block;
    }
    [data-retry-availability] {
      margin-top: 0.75rem;
    }
  `,
})
export class MonthlyAvailabilityComponent implements OnInit {
  private readonly goalService = inject(GoalService);
  private readonly injector = inject(Injector);
  protected readonly monthYear = inject(MonthYearService);
  private readonly brl = new BrlCurrencyPipe();
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');
  private loadSubscription?: Subscription;

  readonly data = signal<GoalAvailability | null>(null);
  readonly failed = signal(false);

  protected readonly monthName = computed(() => {
    const data = this.data();
    // o cálculo é sempre o do mês atual: o ano não ajuda
    return data ? new MonthYearPipe().transform(data).toLowerCase().split(' ')[0] : '';
  });

  // termina aberta quando há contas a pagar: o link completa a frase
  protected readonly leftoverText = computed(() => {
    const data = this.data();
    if (!data) return '';
    const { leftover, pendingExpenses } = data;
    let text = 'Do que entrou, não sobrou nada';
    if (leftover > 0) text = `Do que entrou, sobraram ${this.brl.transform(leftover)}`;
    if (leftover < 0) text = `Saíram ${this.brl.transform(-leftover)} a mais do que entrou`;
    if (pendingExpenses <= 0) return `${text}.`;
    return `${text}, ${leftover > 0 ? 'mas' : 'e'} ainda há`;
  });

  protected readonly savedText = computed(() => {
    const saved = this.data()?.saved ?? 0;
    return saved > 0
      ? `Já foram guardados ${this.brl.transform(saved)} neste mês.`
      : 'Nada foi guardado neste mês.';
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.goalService.getAvailability().subscribe({
      next: (data) => this.show(data),
      // errorInterceptor já avisa; número velho não fica na tela
      error: () => this.show(null),
    });
  }

  private show(data: GoalAvailability | null): void {
    const card = this.card().nativeElement;
    const active = document.activeElement;
    this.data.set(data);
    this.failed.set(data === null);

    if (!card.contains(active)) return;
    // "Tentar de novo" some quando dá certo: o foco fica no cartão
    afterNextRender(
      () => {
        if (!active!.isConnected) card.focus();
      },
      { injector: this.injector },
    );
  }
}
