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
          <svg
            class="shrink-0"
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path [attr.d]="toastIcon(toast.type)" />
          </svg>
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
            class="text-current p-1 -m-1 cursor-pointer"
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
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
      success: 'M5 13l4 4L19 7',
      error: 'M12 7v6M12 17v.01M12 3a9 9 0 100 18 9 9 0 000-18z',
      warning: 'M12 9v5M12 17v.01M12 3L2 20h20L12 3z',
    };
    return map[type] ?? map['success'];
  }
}
