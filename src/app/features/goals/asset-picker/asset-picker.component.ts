import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Subscription, concat } from 'rxjs';
import { AssetService } from '../../../core/services/asset.service';
import { ToastService } from '../../../shared/services/toast.service';
import { Asset, Goal } from '../../../core/models';
import { createLatestRequestGuard } from '../../../core/rxjs/latest-request-guard';
import { BrlCurrencyPipe } from '../../../shared/pipes/brl-currency.pipe';

@Component({
  selector: 'app-asset-picker',
  standalone: true,
  imports: [DatePipe, BrlCurrencyPipe],
  templateUrl: './asset-picker.component.html',
  styleUrl: './asset-picker.component.css',
})
export class AssetPickerComponent {
  private readonly assetService = inject(AssetService);
  private readonly toast = inject(ToastService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly closeButton = viewChild.required<ElementRef<HTMLButtonElement>>('closeButton');

  readonly goals = input.required<Goal[]>();
  /** as ligações podem ter mudado, mesmo quando a gravação falha no meio */
  readonly changed = output<void>();

  readonly goal = signal<Goal | null>(null);
  // null = carregando ou falhou; só [] de verdade é lista vazia
  readonly assets = signal<Asset[] | null>(null);
  readonly failed = signal(false);
  readonly saving = signal(false);
  // dentro da janela: o aviso comum fica atrás dela, desfocado e fora do alcance
  readonly saveError = signal(false);

  // só o que a pessoa mexeu: recarregar a lista não apaga as escolhas pendentes
  private readonly changes = new Map<string, boolean>();
  private loadSubscription?: Subscription;
  // cada abertura é uma sessão: resposta de sessão antiga não mexe na atual
  private readonly session = createLatestRequestGuard();
  private sessionId = 0;

  open(goal: Goal): void {
    this.sessionId = this.session.next();
    this.goal.set(goal);
    this.assets.set(null);
    this.saving.set(false);
    this.saveError.set(false);
    this.changes.clear();
    this.dialog().nativeElement.showModal();
    this.load();
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  // os ids dos ativos mudam a cada sincronização: a lista nunca é reaproveitada
  load(): void {
    this.failed.set(false);
    this.loadSubscription?.unsubscribe();
    this.loadSubscription = this.assetService.getAll().subscribe({
      next: (assets) => this.assets.set(assets),
      // errorInterceptor já avisa
      error: () => {
        this.assets.set(null);
        this.failed.set(true);
      },
    });
  }

  currentGoal(asset: Asset): string {
    if (asset.goalStatus === 'DISMISSED') return 'não é de caixinha';
    if (asset.goalStatus === 'PENDING') return 'sem caixinha';
    if (asset.goalId === this.goal()?.id) return 'nesta caixinha';
    const goal = this.goals().find((g) => g.id === asset.goalId);
    return goal ? `em ${goal.name}` : 'em outra caixinha';
  }

  isChecked(asset: Asset): boolean {
    return this.changes.get(asset.id) ?? asset.goalId === this.goal()?.id;
  }

  chosenTotal(): number {
    return (this.assets() ?? [])
      .filter((a) => this.isChecked(a))
      .reduce((sum, a) => sum + a.currentValue, 0);
  }

  toggle(asset: Asset, checked: boolean): void {
    this.changes.set(asset.id, checked);
  }

  // a lista que falhou em gravar está velha: não dá para salvar em cima dela
  private discardList(): void {
    // as linhas somem: o foco que estiver nelas vai antes para Cancelar
    const list = this.dialog().nativeElement.querySelector('fieldset');
    if (list?.contains(document.activeElement)) this.closeButton().nativeElement.focus();
    this.assets.set(null);
  }

  save(): void {
    const goalId = this.goal()?.id;
    const assets = this.assets();
    if (!goalId || !assets || this.saving()) return;

    const link = assets.filter((a) => this.isChecked(a) && a.goalId !== goalId);
    const unlink = assets.filter((a) => !this.isChecked(a) && a.goalId === goalId);
    const requests = [
      { assets: link, goalId },
      { assets: unlink, goalId: null },
    ]
      .filter((r) => r.assets.length > 0)
      .map((r) =>
        this.assetService.setGoal(
          r.assets.map((a) => a.id),
          r.goalId,
        ),
      );
    if (requests.length === 0) {
      this.close();
      return;
    }

    this.saving.set(true);
    this.saveError.set(false);
    const session = this.sessionId;
    const done = (succeeded: boolean) => {
      this.changed.emit();
      const isCurrent = this.session.isCurrent(session);
      if (isCurrent) this.saving.set(false);
      if (succeeded && isCurrent) {
        this.close();
      } else if (this.dialog().nativeElement.open) {
        // falhou: vale o que o backend tem. Sessão antiga: a lista atual pode ter ficado velha
        if (isCurrent) {
          this.changes.clear();
          this.saveError.set(true);
          this.discardList();
        }
        this.load();
      }
    };
    // em sequência: se uma falha, o interceptor avisa uma vez só
    concat(...requests).subscribe({
      complete: () => {
        this.toast.success('Investimentos atualizados!');
        done(true);
      },
      error: () => done(false),
    });
  }
}
