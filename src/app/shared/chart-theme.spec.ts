import { chartTheme } from './chart-theme';

describe('chartTheme', () => {
  it('deve usar cores diferentes de texto, grade e tooltip em cada tema', () => {
    const claro = chartTheme(false);
    const escuro = chartTheme(true);

    expect(escuro.foreColor).not.toEqual(claro.foreColor);
    expect(escuro.gridBorder).not.toEqual(claro.gridBorder);
    expect(claro.tooltipTheme).toBe('light');
    expect(escuro.tooltipTheme).toBe('dark');
  });

  it('deve trocar as cores da evolução entre os temas e manter entradas e saídas distintas', () => {
    expect(chartTheme(true).evolution).not.toEqual(chartTheme(false).evolution);
    for (const dark of [false, true]) {
      const [income, expense] = chartTheme(dark).evolution;
      expect(income).not.toEqual(expense);
    }
  });

  it('deve devolver apenas cores literais, não custom properties', () => {
    // o ApexCharts escreve esses valores em atributos do SVG, onde var(--x) não resolve
    const todas = [
      ...chartTheme(true).evolution,
      ...chartTheme(false).evolution,
      chartTheme(true).foreColor,
      chartTheme(true).gridBorder,
    ];
    for (const cor of todas) {
      expect(cor).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
});
