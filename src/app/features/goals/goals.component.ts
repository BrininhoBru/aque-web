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
import { CommonModule, formatDate } from '@angular/common';
import { form, FormField, min, required } from '@angular/forms/signals';
import { GoalService } from '../../core/services/goal.service';
import { ToastService } from '../../shared/services/toast.service';
import { Goal } from '../../core/models';
import { notBlank } from '../../shared/validators/not-blank.validator';
import { BrlCurrencyPipe } from '../../shared/pipes/brl-currency.pipe';
import { CurrencyInputComponent } from '../../shared/components/currency-input/currency-input.component';

interface GoalModel {
  name: string;
  targetAmount: number | null;
  targetDate: string;
}

const EMPTY_MODEL: GoalModel = { name: '', targetAmount: null, targetDate: '' };

@Component({
  selector: 'app-goals',
  standalone: true,
  imports: [CommonModule, FormField, BrlCurrencyPipe, CurrencyInputComponent],
  templateUrl: './goals.component.html',
  styles: [
    `
      dialog {
        margin: auto;
        width: min(24rem, calc(100% - 2rem));
        padding: 0;
        color: var(--color-ledger-ink);
      }
      dialog::backdrop {
        background: rgba(44, 36, 22, 0.5);
        backdrop-filter: blur(4px);
      }
      /* aria-disabled em vez de disabled: o foco não se perde ao chegar na ponta */
      button[aria-disabled='true'] {
        opacity: 0.4;
        cursor: not-allowed;
      }
    `,
  ],
})
export class GoalsComponent implements OnInit {
  private readonly goalService = inject(GoalService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly formDialog = viewChild.required<ElementRef<HTMLDialogElement>>('formDialog');
  private readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');
  private readonly newButton = viewChild.required<ElementRef<HTMLButtonElement>>('newButton');

  // null = ainda não carregou ou o GET falhou; só [] de verdade mostra a tela vazia
  private readonly _goals = signal<Goal[] | null>(null);
  readonly goals = this._goals.asReadonly();
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly deleting = signal<Goal | null>(null);

  private readonly activeGoals = computed(() =>
    (this._goals() ?? []).filter((g) => !g.completedAt),
  );
  private readonly untargeted = computed(() =>
    this.activeGoals().filter((g) => g.targetAmount === null),
  );
  private readonly targeted = computed(() =>
    this.activeGoals().filter((g) => g.targetAmount !== null),
  );

  // sem valor alvo vêm primeiro e não têm prioridade numerada; subir e descer ficam no grupo
  readonly cards = computed(() => {
    const today = formatDate(new Date(), 'yyyy-MM-dd', 'en-US');
    return [this.untargeted(), this.targeted()].flatMap((group) =>
      group.map((goal, index) => ({
        goal,
        priority: goal.targetAmount === null ? null : index + 1,
        isFirst: index === 0,
        isLast: index === group.length - 1,
        isOverdue: !!goal.targetDate && goal.targetDate < today && goal.remainingAmount !== 0,
      })),
    );
  });

  private readonly model = signal<GoalModel>(EMPTY_MODEL);

  readonly goalForm = form(this.model, (f) => {
    required(f.name, { message: 'Nome obrigatório' });
    notBlank(f.name, { message: 'Nome não pode ser só espaços' });
    min(f.targetAmount, 0.01, { message: 'O valor alvo deve ser maior que zero' });
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    // spinner só na primeira carga: recarregar não pode desmontar a lista e derrubar o foco
    this.loading.set(this._goals() === null);
    this.goalService.getAll().subscribe({
      next: (data) => {
        this._goals.set(data);
        this.loading.set(false);
      },
      // errorInterceptor já avisa; o handler evita que o RxJS relance o erro
      error: () => this.loading.set(false),
    });
  }

  openForm(goal?: Goal): void {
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
    this.formDialog().nativeElement.showModal();
  }

  closeForm(): void {
    this.formDialog().nativeElement.close();
  }

  save(): void {
    if (this.goalForm().invalid() || this.saving()) return;
    this.saving.set(true);

    const { name, targetAmount, targetDate } = this.model();
    const payload = { name: name.trim(), targetAmount, targetDate: targetDate || null };
    const id = this.editingId();
    const request$ = id ? this.goalService.update(id, payload) : this.goalService.create(payload);

    request$.subscribe({
      next: () => {
        this.toast.success(id ? 'Caixinha atualizada!' : 'Caixinha criada!');
        this.closeForm();
        this.saving.set(false);
        this.load();
      },
      error: () => this.saving.set(false),
    });
  }

  move(goal: Goal, offset: -1 | 1, button: EventTarget | null): void {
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
        const completed = (this._goals() ?? []).filter((g) => g.completedAt);
        this._goals.set([...groups.flat(), ...completed]);
        // mover o cartão no DOM tira o foco do botão
        afterNextRender(() => (button as HTMLElement).focus(), { injector: this.injector });
        done();
      },
      // 400/404: a lista mudou em outro lugar, então busca de novo
      error: done,
    });
  }

  askDelete(goal: Goal): void {
    this.deleting.set(goal);
    this.deleteDialog().nativeElement.showModal();
  }

  closeDelete(): void {
    this.deleteDialog().nativeElement.close();
  }

  confirmDelete(): void {
    const goal = this.deleting();
    if (!goal || this.saving()) return;
    this.saving.set(true);

    const done = () => {
      this.closeDelete();
      this.saving.set(false);
      this.load();
    };
    this.goalService.delete(goal.id).subscribe({
      next: () => {
        this.toast.success('Caixinha excluída.');
        done();
        // o botão que abriu o diálogo some com o cartão
        this.newButton().nativeElement.focus();
      },
      error: done,
    });
  }
}
