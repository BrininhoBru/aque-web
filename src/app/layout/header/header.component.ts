import { Component, inject, computed } from '@angular/core';
import { MonthYearService } from '../../core/services/month-year.service';
import { AuthService } from '../../core/auth/auth.service';
import { LayoutService } from '../layout.service';
import { ThemeService } from '../../core/services/theme.service';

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
        cursor: pointer;
      }
      .header-month-display:hover {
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
      @media (max-width: 479px) {
        /* linha própria: com o botão Hoje, o mês não cabe ao lado dos outros */
        .header-month {
          order: 1;
          flex-basis: 100%;
        }
        .header-month-display {
          padding: 8px 0;
        }
        .header-theme {
          margin-left: auto;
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
