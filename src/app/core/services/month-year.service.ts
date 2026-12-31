import { Injectable, signal, computed } from '@angular/core';

export interface MonthYear {
  month: number; // 1-12
  year: number;
}

const STORAGE_KEY = 'aque_month';

function currentMonth(): MonthYear {
  const now = new Date();
  return { month: now.getMonth() + 1, year: now.getFullYear() };
}

function storedMonth(): MonthYear | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(sessionStorage.getItem(STORAGE_KEY) ?? '');
  return match && { year: Number(match[1]), month: Number(match[2]) };
}

@Injectable({ providedIn: 'root' })
export class MonthYearService {
  private readonly _selected = signal<MonthYear>(storedMonth() ?? currentMonth());

  readonly selected = this._selected.asReadonly();
  readonly month = computed(() => this._selected().month);
  readonly year = computed(() => this._selected().year);

  nextMonth(): void {
    const { month, year } = this._selected();
    if (month === 12) {
      this.setMonthYear(1, year + 1);
    } else {
      this.setMonthYear(month + 1, year);
    }
  }

  previousMonth(): void {
    const { month, year } = this._selected();
    if (month === 1) {
      this.setMonthYear(12, year - 1);
    } else {
      this.setMonthYear(month - 1, year);
    }
  }

  setMonthYear(month: number, year: number): void {
    this._selected.set({ month, year });
    const current = currentMonth();
    // guardado, o mês atual viraria um mês passado numa aba esquecida aberta
    if (month === current.month && year === current.year) sessionStorage.removeItem(STORAGE_KEY);
    else sessionStorage.setItem(STORAGE_KEY, `${year}-${String(month).padStart(2, '0')}`);
  }
}
