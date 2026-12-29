import {
  Component,
  ElementRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { AssetService } from '../../core/services/asset.service';
import { ToastService } from '../../shared/services/toast.service';
import { Asset, Goal } from '../../core/models';
import { BrlCurrencyPipe } from '../../shared/pipes/brl-currency.pipe';

const NOT_A_GOAL = 'none';

@Component({
  selector: 'app-pending-assets',
  standalone: true,
  imports: [CommonModule, BrlCurrencyPipe],
  templateUrl: './pending-assets.component.html',
  styleUrl: './goals.component.css',
})
export class PendingAssetsComponent implements OnInit {
  private readonly assetService = inject(AssetService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** null = a lista de caixinhas ainda não carregou ou falhou */
  readonly goals = input.required<Goal[] | null>();
  /** as ligações podem ter mudado, mesmo quando a gravação falha; quem ouve recarrega tudo */
  readonly changed = output<void>();
  /** o que estava focado sumiu e não sobrou nada no aviso para receber o foco */
  readonly focusLost = output<void>();

  readonly notGoal = NOT_A_GOAL;
  // null = carregando ou falhou: não dá para afirmar que não há pendentes
  private readonly pending = signal<Asset[] | null>(null);
  readonly assets = computed(() => this.pending() ?? []);
  readonly failed = signal(false);
  private readonly writing = signal(false);
  private readonly reloading = signal(false);
  // uma gravação por vez, e só sobre a lista que já reflete a anterior
  readonly busy = computed(() => this.writing() || this.reloading());
  readonly dismissing = signal<string[]>([]);

  private hadPending = false;
  private readonly choices = new Map<string, string>();
  private loadSubscription?: Subscription;

  readonly announcement = computed(() => {
    const assets = this.pending();
    // sem as caixinhas o aviso ainda não aparece: anunciá-lo seria falar do que não está na tela
    if (assets === null || this.goals() === null) return '';
    if (assets.length === 1) return '1 investimento novo sem caixinha';
    if (assets.length > 1) return `${assets.length} investimentos novos sem caixinha`;
    return this.hadPending ? 'Nenhum investimento novo sem caixinha' : '';
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.reloading.set(true);
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.assetService.getAll().subscribe({
      next: (assets) => this.show(assets.filter((a) => a.goalStatus === 'PENDING')),
      // errorInterceptor já avisa
      error: () => this.show(null),
    });
  }

  // caixinha excluída depois de escolhida volta a "Escolher..."
  choice(asset: Asset): string {
    const chosen = this.choices.get(asset.id) ?? '';
    const exists = chosen === NOT_A_GOAL || !!this.goals()?.some((g) => g.id === chosen);
    return exists ? chosen : '';
  }

  // as setas do teclado disparam change no select: gravar fica para o botão
  choose(asset: Asset, value: string): void {
    this.choices.set(asset.id, value);
  }

  confirm(asset: Asset): void {
    const chosen = this.choice(asset);
    if (!chosen || this.busy()) return;
    this.link([asset.id], chosen === NOT_A_GOAL ? null : chosen);
  }

  askDismissAll(): void {
    if (this.busy()) return;
    this.dismissing.set(this.assets().map((a) => a.id));
    this.dialog().nativeElement.showModal();
  }

  closeDialog(): void {
    this.dialog().nativeElement.close();
  }

  dismissAll(): void {
    if (this.busy() || this.failed()) return;
    this.closeDialog();
    // só o que a pessoa viu ao pedir, menos o que deixou de estar pendente nesse meio tempo
    const ids = this.dismissing().filter((id) => this.assets().some((a) => a.id === id));
    if (ids.length === 0) return;
    this.link(ids, null);
  }

  private link(assetIds: string[], goalId: string | null): void {
    this.writing.set(true);
    const done = () => {
      this.writing.set(false);
      this.changed.emit();
    };
    this.assetService.setGoal(assetIds, goalId).subscribe({
      next: () => {
        this.toast.success('Investimentos atualizados!');
        done();
      },
      error: done,
    });
  }

  private show(assets: Asset[] | null): void {
    const host = this.host.nativeElement;
    const active = document.activeElement;
    const hadFocus = host.contains(active);
    const rows = Array.from(host.querySelectorAll('[data-pending]'));
    const index = Math.max(
      rows.findIndex((row) => row.contains(active)),
      0,
    );

    if (assets?.length) this.hadPending = true;
    this.pending.set(assets);
    this.failed.set(assets === null);
    this.reloading.set(false);

    if (!hadFocus) return;
    // o que estava focado pode ter sumido: próximo item, tentar de novo ou quem contém o aviso
    afterNextRender(
      () => {
        if (active!.isConnected) return;
        const selects = host.querySelectorAll('select');
        const target =
          selects[Math.min(index, selects.length - 1)] ??
          host.querySelector<HTMLElement>('[data-retry-notice]');
        if (target) target.focus();
        else this.focusLost.emit();
      },
      { injector: this.injector },
    );
  }
}
