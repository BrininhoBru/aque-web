import { Component, inject } from '@angular/core';

import { ToastService, Toast } from '../../services/toast.service';

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [],
  template: `
    <div class="fixed bottom-6 right-6 z-50 flex flex-col gap-2 pointer-events-none">
      @for (toast of toastService.toasts(); track toast.id) {
        <div
          class="pointer-events-auto flex items-center gap-3 px-4 py-3 min-w-72 max-w-sm animate-slide-in"
          [class]="toastClass(toast)"
          [attr.role]="toast.type === 'success' ? 'status' : 'alert'"
          style="border-radius: var(--radius-ledger-lg); box-shadow: var(--shadow-ledger-elevated)"
        >
          <span class="text-lg" aria-hidden="true">{{ toastIcon(toast.type) }}</span>
          <p class="text-sm font-medium flex-1">{{ toast.message }}</p>
          @if (toast.action) {
            <button
              (click)="runAction(toast)"
              class="toast-action text-current font-semibold text-sm underline underline-offset-2 hover:opacity-80 transition-opacity"
            >
              {{ toast.action.label }}
            </button>
          }
          <button
            aria-label="Fechar aviso"
            (click)="toastService.dismiss(toast.id)"
            class="text-current opacity-50 hover:opacity-100 transition-opacity text-lg leading-none"
          >
            ×
          </button>
        </div>
      }
    </div>

    <style>
      @keyframes slide-in {
        from {
          transform: translateX(100%);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }
      .animate-slide-in {
        animation: slide-in 0.25s ease;
      }
    </style>
  `,
})
export class ToastComponent {
  readonly toastService = inject(ToastService);

  toastClass(toast: Toast): string {
    // mesmos tokens semânticos dos badges do ledger: seguem o tema claro/escuro sozinhos
    const base = 'border ';
    const map: Record<string, string> = {
      success:
        base +
        'bg-[var(--color-ledger-positive-bg)] border-[var(--color-ledger-positive-bd)] text-[var(--color-ledger-positive)]',
      error:
        base +
        'bg-[var(--color-ledger-negative-bg)] border-[var(--color-ledger-negative-bd)] text-[var(--color-ledger-negative)]',
      warning:
        base +
        'bg-[var(--color-ledger-pending-bg)] border-[var(--color-ledger-pending-bd)] text-[var(--color-ledger-pending)]',
    };
    return map[toast.type] ?? map['success'];
  }

  runAction(toast: Toast): void {
    toast.action?.onClick();
    this.toastService.dismiss(toast.id);
  }

  toastIcon(type: string): string {
    const map: Record<string, string> = {
      success: '✓',
      error: '✕',
      warning: '⚠',
    };
    return map[type] ?? '•';
  }
}
