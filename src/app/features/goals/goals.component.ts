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
import { DatePipe, formatDate } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { form, FormField, validate } from '@angular/forms/signals';
import { GoalService } from '../../core/services/goal.service';
import { ToastService } from '../../shared/services/toast.service';
import { Goal } from '../../core/models';
import { createLatestRequestGuard } from '../../core/rxjs/latest-request-guard';
import { BrlCurrencyPipe } from '../../shared/pipes/brl-currency.pipe';
import { CurrencyInputComponent } from '../../shared/components/currency-input/currency-input.component';
import { RowMenuComponent } from '../../shared/components/row-menu/row-menu.component';
import { AssetPickerComponent } from './asset-picker/asset-picker.component';
import { PendingAssetsComponent } from './pending-assets/pending-assets.component';
import { MonthlyAvailabilityComponent } from './monthly-availability/monthly-availability.component';

interface GoalModel {
  name: string;
  targetAmount: number | null;
  targetDate: string;
}

const EMPTY_MODEL: GoalModel = { name: '', targetAmount: null, targetDate: '' };

function formatDay(isoDate: string): string {
  return formatDate(isoDate, 'dd/MM/yyyy', 'en-US');
}

// em centavos: 57 / 100 * 100 daria 56,999… e o floor tiraria um ponto
function progressPercent(goal: Goal, targetAmount: number): number {
  const saved = Math.round(goal.savedAmount * 100);
  return Math.min(100, Math.floor((saved * 100) / Math.round(targetAmount * 100)));
}

@Component({
  selector: 'app-goals',
  standalone: true,
  imports: [
    DatePipe,
    FormField,
    BrlCurrencyPipe,
    CurrencyInputComponent,
    RowMenuComponent,
    AssetPickerComponent,
    PendingAssetsComponent,
    MonthlyAvailabilityComponent,
  ],
  templateUrl: './goals.component.html',
  styleUrl: './goals.component.css',
})
export class GoalsComponent implements OnInit {
  private readonly goalService = inject(GoalService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly brl = new BrlCurrencyPipe();
  private readonly formDialog = viewChild.required<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly completeDialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('completeDialog');
  private readonly nameInput = viewChild.required<ElementRef<HTMLInputElement>>('nameInput');
  private readonly newButton = viewChild.required<ElementRef<HTMLButtonElement>>('newButton');

  private readonly pendingAssets = viewChild.required(PendingAssetsComponent);
  private readonly availability = viewChild.required(MonthlyAvailabilityComponent);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private loadSubscription?: Subscription;
  // cada abertura do formulário é uma sessão: resposta de sessão antiga não mexe na atual
  private readonly formSession = createLatestRequestGuard();
  private formSessionId = 0;

  // null = ainda não carregou ou o GET falhou; só [] de verdade mostra a tela vazia
  private readonly _goals = signal<Goal[] | null>(null);
  readonly goals = this._goals.asReadonly();
  readonly loading = signal(false);
  /** a última busca falhou: com lista na tela, ela pode estar velha */
  protected readonly loadFailed = signal(false);
  readonly saving = signal(false);
  // dentro da janela: o aviso comum fica atrás dela, desfocado e fora do alcance
  readonly saveError = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly deleting = signal<Goal | null>(null);
  readonly deleteError = signal(false);
  readonly completing = signal<Goal | null>(null);

  private readonly activeGoals = computed(() =>
    (this._goals() ?? []).filter((g) => !g.completedAt),
  );
  private readonly untargeted = computed(() =>
    this.activeGoals().filter((g) => g.targetAmount === null),
  );
  private readonly targeted = computed(() =>
    this.activeGoals().filter((g) => g.targetAmount !== null),
  );

  // o backend já manda da mais recente para a mais antiga
  readonly completedGoals = computed(() => (this._goals() ?? []).filter((g) => g.completedAt));

  // na ordem da tela, para o select do aviso
  readonly choosableGoals = computed(() =>
    this._goals() === null ? null : [...this.untargeted(), ...this.targeted()],
  );

  // sem valor alvo vêm primeiro; subir e descer ficam no grupo
  readonly cards = computed(() => {
    const today = formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
    return [this.untargeted(), this.targeted()].flatMap((group) =>
      group.map((goal, index) => ({
        goal,
        isFirst: index === 0,
        isLast: index === group.length - 1,
        percent: goal.targetAmount === null ? null : progressPercent(goal, goal.targetAmount),
        isReached: goal.remainingAmount === 0,
        sentence: this.sentenceOf(goal, today),
        overdueSentence:
          !!goal.targetDate && goal.targetDate < today && goal.remainingAmount !== 0
            ? `O prazo venceu em ${formatDay(goal.targetDate)}.`
            : '',
      })),
    );
  });

  private readonly model = signal<GoalModel>(EMPTY_MODEL);

  readonly goalForm = form(this.model, (f) => {
    validate(f.name, ({ value }) =>
      value().trim() ? undefined : { kind: 'blank', message: 'Nome obrigatório' },
    );
  });

  private sentenceOf(goal: Goal, today: string): string {
    const { targetAmount, targetDate, savedAmount, remainingAmount, monthlyAmount } = goal;
    if (targetAmount === null) {
      return targetDate && targetDate >= today
        ? `Sem valor alvo. A data é ${formatDay(targetDate)}.`
        : 'Sem valor alvo.';
    }
    if (remainingAmount === 0) {
      return savedAmount > targetAmount
        ? `Valor alcançado, com ${this.brl.transform(savedAmount - targetAmount)} a mais.`
        : 'Valor alcançado.';
    }
    const missing = `${progressPercent(goal, targetAmount)}%. Faltam ${this.brl.transform(remainingAmount)}.`;
    return monthlyAmount !== null && targetDate
      ? `${missing} Guardando ${this.brl.transform(monthlyAmount)} por mês, chega lá até ${formatDay(targetDate)}.`
      : missing;
  }

  readonly hasNameError = computed(
    () => this.goalForm.name().touched() && this.goalForm.name().invalid(),
  );

  ngOnInit(): void {
    this.load();
  }

  load(afterLoad?: () => void): void {
    // spinner só na primeira carga: recarregar não pode desmontar a lista e derrubar o foco
    this.loading.set(this._goals() === null);
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.goalService.getAll().subscribe({
      next: (data) => {
        this._goals.set(data);
        this.loadFailed.set(false);
        this.loading.set(false);
        if (afterLoad) afterNextRender(afterLoad, { injector: this.injector });
      },
      // errorInterceptor já avisa; o handler evita que o RxJS relance o erro
      error: () => {
        this.loading.set(false);
        this.loadFailed.set(true);
      },
    });
  }

  /** quando as ligações mudam: caixinhas, aviso e cartão do mês */
  reload(afterLoad?: () => void): void {
    this.load(afterLoad);
    this.pendingAssets().load();
    this.availability().load();
  }

  focusNewButton(): void {
    this.newButton().nativeElement.focus();
  }

  openForm(goal?: Goal): void {
    this.formSessionId = this.formSession.next();
    this.editingId.set(goal?.id ?? null);
    this.goalForm().reset(
      goal
        ? {
            name: goal.name,
            targetAmount: goal.targetAmount,
            targetDate: goal.targetDate ?? '',
          }
        : EMPTY_MODEL,
    );
    this.saveError.set(false);
    this.formDialog().nativeElement.showModal();
  }

  closeForm(): void {
    this.formDialog().nativeElement.close();
  }

  save(): void {
    if (this.saving()) return;
    if (this.goalForm().invalid()) {
      this.goalForm.name().markAsTouched();
      afterNextRender(() => this.nameInput().nativeElement.focus(), { injector: this.injector });
      return;
    }
    this.saving.set(true);
    this.saveError.set(false);

    const { name, targetAmount, targetDate } = this.model();
    // 0,00 é o que sobra ao apagar o valor pela máscara: também é "sem valor alvo"
    const payload = {
      name: name.trim(),
      targetAmount: targetAmount || null,
      targetDate: targetDate || null,
    };
    const id = this.editingId();
    const session = this.formSessionId;
    const request$ = id ? this.goalService.update(id, payload) : this.goalService.create(payload);

    request$.subscribe({
      next: () => {
        this.toast.success(id ? 'Caixinha atualizada!' : 'Caixinha criada!');
        this.saving.set(false);
        if (this.formSession.isCurrent(session)) this.closeForm();
        // o cartão pode mudar de lugar (ou o botão de criar sumir) e levar o foco junto
        this.load(() => this.focusIfLost(`[data-goal="${id}"] [data-row-focus]`));
      },
      error: ({ status }: HttpErrorResponse) => {
        this.saving.set(false);
        if (this.formSession.isCurrent(session)) this.saveError.set(true);
        // excluída ou concluída em outro aparelho; o formulário fica com o que foi digitado
        if (id && (status === 404 || status === 409)) this.reload();
      },
    });
  }

  // o diálogo devolve o foco a quem o abriu, que pode ter saído da lista nesse meio tempo
  restoreFocus(): void {
    if (this.isFocusLost()) {
      // no Safari o clique não foca o botão, e a página não deve rolar ao topo por isso
      this.newButton().nativeElement.focus({ preventScroll: true });
    }
  }

  // sem para onde voltar, o foco fica no body ou preso no diálogo já fechado
  private isFocusLost(): boolean {
    const active = document.activeElement;
    return active === document.body || !!active?.closest('dialog:not([open])');
  }

  // quem já focou outra coisa fica onde está
  private focusIfLost(selector: string): void {
    if (!this.isFocusLost()) return;
    const target = this.host.nativeElement.querySelector<HTMLElement>(selector);
    (target ?? this.newButton().nativeElement).focus();
  }

  move(goal: Goal, offset: -1 | 1): void {
    const groups = [[...this.untargeted()], [...this.targeted()]];
    const group = groups.find((g) => g.includes(goal))!;
    const from = group.indexOf(goal);
    const to = from + offset;
    if (to < 0 || to >= group.length || this.saving()) return;
    [group[from], group[to]] = [group[to], group[from]];
    this.saving.set(true);

    const done = () => {
      this.saving.set(false);
      this.load();
    };
    this.goalService.reorder(groups.flat().map((g) => g.id)).subscribe({
      next: () => {
        this._goals.set([...groups.flat(), ...this.completedGoals()]);
        // mover a linha no DOM tira o foco do menu dela
        afterNextRender(() => this.focusIfLost(`[data-goal="${goal.id}"] [data-row-focus]`), {
          injector: this.injector,
        });
        done();
      },
      // 400/404: a lista mudou em outro lugar, então busca de novo
      error: done,
    });
  }

  askComplete(goal: Goal): void {
    this.completing.set(goal);
    this.completeDialog().nativeElement.showModal();
  }

  closeComplete(): void {
    this.completeDialog().nativeElement.close();
  }

  confirmComplete(): void {
    const goal = this.completing();
    if (!goal || this.saving()) return;
    this.saving.set(true);

    const done = () => {
      // cancelada e reaberta para outra caixinha: a confirmação nova fica
      if (this.completing() === goal) this.closeComplete();
      this.saving.set(false);
      // o cartão muda de seção, ou some, e leva o foco junto
      this.reload(() => this.focusIfLost(`[data-completed="${goal.id}"]`));
    };
    this.goalService.complete(goal.id).subscribe({
      next: () => {
        this.toast.success('Caixinha concluída!');
        done();
      },
      error: done,
    });
  }

  askDelete(goal: Goal): void {
    this.deleting.set(goal);
    this.deleteError.set(false);
    this.deleteDialog().nativeElement.showModal();
  }

  closeDelete(): void {
    this.deleteDialog().nativeElement.close();
  }

  confirmDelete(): void {
    const goal = this.deleting();
    if (!goal || this.saving()) return;
    this.saving.set(true);
    this.deleteError.set(false);

    const done = () => {
      // cancelada e reaberta para outra caixinha: a confirmação nova fica
      if (this.deleting() === goal) this.closeDelete();
      this.saving.set(false);
      // os ativos da caixinha excluída voltam ao aviso; o botão que abriu o diálogo some com o cartão
      this.reload(() => this.focusIfLost(`[data-goal="${goal.id}"] [data-row-focus]`));
    };
    this.goalService.delete(goal.id).subscribe({
      next: () => {
        this.toast.success('Caixinha excluída.');
        done();
      },
      error: () => {
        this.saving.set(false);
        if (this.deleting() === goal) this.deleteError.set(true);
        else this.toast.error(`Não foi possível excluir “${goal.name}”. Tente de novo.`);
      },
    });
  }
}
