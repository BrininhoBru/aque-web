import { Transaction } from './models';
import { MonthYear } from './services/month-year.service';
import { toIsoDate } from '../shared/iso-date';

export function isOverdue(t: Transaction): boolean {
  return t.status === 'PENDENTE' && !!t.dueDate && t.dueDate < toIsoDate(new Date());
}

/** Vencimento em frase comum; a data completa só aparece quando cai fora do mês aberto. */
export function dueLabel(t: Transaction, selected: MonthYear): string {
  if (!t.dueDate) return 'Sem vencimento';

  const [year, month, day] = t.dueDate.split('-').map(Number);
  const isSelectedMonth = year === selected.year && month === selected.month;
  const fullDate = t.dueDate.split('-').reverse().join('/');
  if (t.status === 'PAGO') return isSelectedMonth ? `Dia ${day}` : fullDate;

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (t.dueDate === toIsoDate(new Date())) return 'Vence hoje';
  if (t.dueDate === toIsoDate(tomorrow)) return 'Vence amanhã';
  return `${isOverdue(t) ? 'Venceu' : 'Vence'} ${isSelectedMonth ? `dia ${day}` : `em ${fullDate}`}`;
}
