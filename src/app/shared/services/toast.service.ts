import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'warning';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
  action?: ToastAction;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private _toasts = signal<Toast[]>([]);
  readonly toasts = this._toasts.asReadonly();
  private nextId = 0;

  success(message: string): void {
    this.add(message, 'success');
  }

  error(message: string): void {
    this.add(message, 'error');
  }

  warning(message: string): void {
    this.add(message, 'warning');
  }

  // sticky: o toast só sai quando o usuário fecha — pra falha que ele precisa ver
  actionable(
    message: string,
    type: ToastType,
    action: ToastAction,
    options: { sticky?: boolean } = {},
  ): number {
    return this.add(message, type, action, options.sticky);
  }

  dismiss(id: number): void {
    this._toasts.update((t) => t.filter((toast) => toast.id !== id));
  }

  private add(message: string, type: ToastType, action?: ToastAction, sticky = false): number {
    const id = this.nextId++;
    this._toasts.update((t) => [...t, { id, message, type, action }]);
    if (!sticky) setTimeout(() => this.dismiss(id), 4000);
    return id;
  }
}
