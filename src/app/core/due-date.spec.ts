import { dueLabel, isOverdue } from './due-date';
import { Transaction } from './models';

describe('vencimento', () => {
  const june = { month: 6, year: 2026 };
  const bill = (dueDate: string | null, status = 'PENDENTE') =>
    ({ dueDate, status }) as unknown as Transaction;

  beforeEach(() =>
    jasmine
      .clock()
      .install()
      .mockDate(new Date(2026, 5, 15, 12)),
  );
  afterEach(() => jasmine.clock().uninstall());

  it('descreve o vencimento de uma conta pendente', () => {
    const labels = [null, '2026-06-10', '2026-06-15', '2026-06-16', '2026-06-20', '2026-05-10'];
    expect(labels.map((dueDate) => dueLabel(bill(dueDate), june))).toEqual([
      'Sem vencimento',
      'Venceu dia 10',
      'Vence hoje',
      'Vence amanhã',
      'Vence dia 20',
      'Venceu em 10/05/2026',
    ]);
  });

  it('não diz que uma conta paga venceu', () => {
    expect(dueLabel(bill('2026-06-10', 'PAGO'), june)).toBe('Dia 10');
    expect(dueLabel(bill('2026-05-10', 'PAGO'), june)).toBe('10/05/2026');
    expect(isOverdue(bill('2026-06-10', 'PAGO'))).toBeFalse();
  });
});
