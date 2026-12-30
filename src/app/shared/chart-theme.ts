/**
 * Paleta dos gráficos por tema.
 *
 * Os valores são literais de propósito: o ApexCharts escreve essas cores em atributos do
 * SVG e em estilos inline, onde `var(--color-ledger-*)` não resolve. Ler do DOM com
 * `getComputedStyle` traria a paleta do CSS como fonte única, mas amarraria o `computed`
 * que chama isso à ordem em que o `effect` do `ThemeService` troca a classe no `<html>`.
 *
 * **Par a manter em dia:** os tokens `--color-ledger-*` em `src/styles.css` (bloco `@theme`
 * para o claro, bloco `.dark` para o escuro). Mudou lá, muda aqui.
 */
export interface ChartTheme {
  /** cor de rótulos, legenda e eixos */
  foreColor: string;
  /** cor das linhas de grade do gráfico de evolução */
  gridBorder: string;
  tooltipTheme: 'light' | 'dark';
  /** entradas e saídas do Dashboard; no escuro os tons são próximos, e quem separa é o tracejado */
  evolution: [string, string];
  /** cores das séries, na ordem: receita, despesa, depois as demais categorias */
  series: string[];
}

const LIGHT: ChartTheme = {
  foreColor: '#6A5C45', // --color-ledger-ink-lt
  gridBorder: '#E8DFCE', // --color-ledger-border-lt
  tooltipTheme: 'light',
  evolution: ['#2C2416', '#8A6A35'], // --color-ledger-ink, --color-ledger-bar
  series: [
    '#2C6B3D', // --color-ledger-positive (receita)
    '#9A3324', // --color-ledger-negative (despesa)
    '#73551A',
    '#3D5A7A',
    '#5C3D5C',
    '#2A6B5C',
    '#7A4A1E',
    '#3D4A6B',
  ],
};

// as semânticas seguem o que o .dark já define no styles.css; as demais foram clareadas
// na mesma medida, porque as do tema claro perdem contraste sobre --color-ledger-page
// escuro (#1C1810)
const DARK: ChartTheme = {
  foreColor: '#BBAE94', // --color-ledger-ink-lt (.dark)
  gridBorder: '#3A3326', // --color-ledger-border-lt (.dark)
  tooltipTheme: 'dark',
  evolution: ['#F0E9DA', '#D3B77F'], // --color-ledger-ink, --color-ledger-bar (.dark)
  series: [
    '#7CC98F', // --color-ledger-positive (.dark) (receita)
    '#F0A08A', // --color-ledger-negative (.dark) (despesa)
    '#DDBE68',
    '#7FA3CC',
    '#B08AB0',
    '#5FB8A6',
    '#CC9A5F',
    '#8A9BC4',
  ],
};

export function chartTheme(dark: boolean): ChartTheme {
  return dark ? DARK : LIGHT;
}
