import { Component, inject, computed, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MonthYearService } from '../../core/services/month-year.service';
import { AuthService } from '../../core/auth/auth.service';
import { LayoutService } from '../layout.service';
import { ThemeService } from '../../core/services/theme.service';

// nas outras telas o mês não muda nada, e o seletor sugeriria que muda
const MONTH_ROUTES = /^\/(dashboard|transactions(?!\/form)|split)\b/;

// Firefox e Safari no computador não têm o seletor e mostrariam "2026-12" num campo de texto
function supportsMonthInput(): boolean {
  const input = document.createElement('input');
  input.type = 'month';
  return input.type === 'month';
}

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [],
  templateUrl: './header.component.html',
  styles: [
    `
      :host {
        display: contents;
      }
      .header-month {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        /* item de flex que cresce e centraliza o próprio conteúdo. Era position absolute
         centrado na viewport, o que o tirava do fluxo e fazia ele pintar por cima do
         toggle de tema — invisível e inclicável (#57) */
        flex: 1;
      }
      .header-month-display {
        font-family: var(--font-sans);
        font-size: 1.0625rem;
        font-weight: 600;
        color: var(--color-ledger-ink);
        min-width: 0;
        text-align: center;
        background: transparent;
        border: 0;
        border-radius: var(--radius-ledger-md);
        padding: 8px;
      }
      input.header-month-display {
        cursor: pointer;
      }
      input.header-month-display:hover {
        background: var(--color-ledger-surface);
      }
      .btn-nav.btn-today {
        width: auto;
        padding: 0 14px;
        font-size: 0.9375rem;
        font-weight: 600;
      }
      .btn-nav {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 40px;
        height: 40px;
        flex-shrink: 0;
        border-radius: 999px;
        border: 0;
        background: var(--color-ledger-bar-track);
        color: var(--color-ledger-ink);
        cursor: pointer;
        transition: background 0.15s ease;
      }
      /* sem o mês, ou com ele em linha própria, nada mais empurra o tema para a direita */
      .header-theme {
        margin-left: auto;
      }
      .btn-nav:hover {
        background: var(--color-ledger-side-on);
      }
      .header-logout {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 8px 12px;
        border-radius: var(--radius-ledger-sm);
        font-size: 0.9375rem;
        font-weight: 500;
        color: var(--color-ledger-ink-lt);
        background: transparent;
        border: none;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .header-logout:hover {
        background: var(--color-ledger-stripe);
        color: var(--color-ledger-ink);
      }
      @media (max-width: 29.9375rem) {
        /* linha própria: com o botão Hoje, o mês não cabe ao lado dos outros */
        .header-month {
          order: 1;
          flex-basis: 100%;
        }
        .header-month-display {
          padding: 8px 0;
        }
      }
    `,
  ],
})
export class HeaderComponent {
  readonly monthYear = inject(MonthYearService);
  readonly auth = inject(AuthService);
  readonly layout = inject(LayoutService);
  readonly theme = inject(ThemeService);
  private readonly router = inject(Router);

  readonly usesMonth = computed(() =>
    MONTH_ROUTES.test(this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? ''),
  );

  readonly hasMonthPicker = signal(supportsMonthInput());

  readonly monthName = computed(() => {
    const { month, year } = this.monthYear.selected();
    return new Date(year, month - 1).toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    });
  });

  readonly monthValue = computed(() => {
    const { month, year } = this.monthYear.selected();
    return `${year}-${String(month).padStart(2, '0')}`;
  });

  readonly isCurrentMonth = computed(() => {
    const now = new Date();
    const { month, year } = this.monthYear.selected();
    return month === now.getMonth() + 1 && year === now.getFullYear();
  });

  onMonthChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (!value) return;
    const [year, month] = value.split('-').map(Number);
    this.monthYear.setMonthYear(month, year);
  }

  goToToday(): void {
    const now = new Date();
    this.monthYear.setMonthYear(now.getMonth() + 1, now.getFullYear());
  }
}
