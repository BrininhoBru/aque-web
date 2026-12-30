import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { GoalService } from '../../../core/services/goal.service';
import { GoalAvailability } from '../../../core/models';
import { BrlCurrencyPipe } from '../../../shared/pipes/brl-currency.pipe';
import { MonthYearPipe } from '../../../shared/pipes/month-year.pipe';

@Component({
  selector: 'app-monthly-availability',
  standalone: true,
  imports: [BrlCurrencyPipe, MonthYearPipe],
  templateUrl: './monthly-availability.component.html',
})
export class MonthlyAvailabilityComponent implements OnInit {
  private readonly goalService = inject(GoalService);
  private readonly injector = inject(Injector);
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('card');
  private loadSubscription?: Subscription;

  readonly data = signal<GoalAvailability | null>(null);
  readonly failed = signal(false);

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
