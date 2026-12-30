---
name: Aque
description: "Finanças da casa em papel areia: uma resposta clara primeiro, os detalhes depois."
colors:
  ledger-page: "#F6F1E7"
  ledger-surface: "#F1EADC"
  ledger-card: "#FFFCF6"
  ledger-input: "#FFFEFB"
  ledger-stripe: "#F2EBDD"
  ledger-ink: "#2C2416"
  ledger-ink-md: "#5C4F38"
  ledger-ink-lt: "#6A5C45"
  ledger-ink-inv: "#FFFCF6"
  ledger-positive: "#2C6B3D"
  ledger-positive-bg: "#EAF4EE"
  ledger-positive-bd: "#A8D4B4"
  ledger-negative: "#9A3324"
  ledger-negative-bg: "#F8EBE6"
  ledger-negative-bd: "#DDB3A8"
  ledger-pending: "#73551A"
  ledger-pending-bg: "#F6EED9"
  ledger-pending-bd: "#D4BC7E"
  ledger-border-lt: "#E8DFCE"
  ledger-border-md: "#DDD2BD"
  ledger-border-st: "#94856A"
  ledger-accent: "#4A3E2A"
  ledger-accent-hv: "#2C2416"
  ledger-side-bg: "#F6F1E7"
  ledger-side-text: "#6A5C45"
  ledger-side-active: "#2C2416"
  ledger-side-on: "#E9DFCC"
  ledger-bar: "#8A6A35"
  ledger-bar-track: "#EBE2D1"
  ledger-page-dark: "#1C1810"
  ledger-surface-dark: "#231E15"
  ledger-card-dark: "#28221A"
  ledger-input-dark: "#211C14"
  ledger-stripe-dark: "#312A1F"
  ledger-ink-dark: "#F0E9DA"
  ledger-ink-md-dark: "#CFC3A9"
  ledger-ink-lt-dark: "#BBAE94"
  ledger-ink-inv-dark: "#2C2416"
  ledger-positive-dark: "#7CC98F"
  ledger-positive-bg-dark: "#1E2F22"
  ledger-positive-bd-dark: "#3D5C46"
  ledger-negative-dark: "#F0A08A"
  ledger-negative-bg-dark: "#38251F"
  ledger-negative-bd-dark: "#6B473C"
  ledger-pending-dark: "#DDBE68"
  ledger-pending-bg-dark: "#332C1A"
  ledger-pending-bd-dark: "#5C4E2E"
  ledger-border-lt-dark: "#3A3326"
  ledger-border-md-dark: "#494131"
  ledger-border-st-dark: "#857A62"
  ledger-accent-dark: "#DCCBA6"
  ledger-accent-hv-dark: "#F0E9DA"
  ledger-side-bg-dark: "#1C1810"
  ledger-side-text-dark: "#BBAE94"
  ledger-side-active-dark: "#F0E9DA"
  ledger-side-on-dark: "#3A3225"
  ledger-bar-dark: "#D3B77F"
  ledger-bar-track-dark: "#3D3527"
typography:
  display:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "clamp(2.5rem, 1.75rem + 3vw, 3.75rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "28px"
    fontWeight: 600
    lineHeight: 1.2
  title:
    fontFamily: "Literata, Georgia, serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: 1.3
  lead:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.5
  support:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  detail:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  ledger-sm: "6px"
  ledger-md: "9px"
  ledger-lg: "14px"
  pill: "999px"
spacing:
  column-gap: "1.25rem"
  section-gap: "1.5rem"
  card-y: "1.5rem"
  card-x: "1.75rem"
  card-narrow: "1.25rem"
  page-x: "2rem"
components:
  button-primary:
    backgroundColor: "{colors.ledger-accent}"
    textColor: "{colors.ledger-ink-inv}"
    typography: "{typography.button}"
    rounded: "{rounded.ledger-md}"
    padding: "0.5rem 1rem"
  button-primary-hover:
    backgroundColor: "{colors.ledger-accent-hv}"
  button-secondary:
    backgroundColor: "{colors.ledger-card}"
    textColor: "{colors.ledger-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.ledger-md}"
    padding: "0.5rem 1rem"
  button-secondary-hover:
    backgroundColor: "{colors.ledger-surface}"
  toggle-on:
    backgroundColor: "{colors.ledger-side-on}"
    textColor: "{colors.ledger-ink}"
    rounded: "{rounded.ledger-md}"
    padding: "0.5rem 1rem"
  button-round:
    backgroundColor: "{colors.ledger-bar-track}"
    textColor: "{colors.ledger-ink}"
    rounded: "{rounded.pill}"
    size: "40px"
  card:
    backgroundColor: "{colors.ledger-card}"
    textColor: "{colors.ledger-ink}"
    rounded: "{rounded.ledger-lg}"
    padding: "1.5rem 1.75rem"
  input:
    backgroundColor: "{colors.ledger-input}"
    textColor: "{colors.ledger-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.ledger-md}"
    padding: "0.5rem 0.75rem"
  nav-link:
    textColor: "{colors.ledger-side-text}"
    rounded: "{rounded.ledger-md}"
    padding: "0.625rem 0.875rem"
  nav-link-active:
    backgroundColor: "{colors.ledger-side-on}"
    textColor: "{colors.ledger-side-active}"
  share-bar:
    backgroundColor: "{colors.ledger-bar-track}"
    rounded: "{rounded.pill}"
    height: "10px"
  share-bar-fill:
    backgroundColor: "{colors.ledger-bar}"
  notice-overdue:
    backgroundColor: "{colors.ledger-negative-bg}"
    textColor: "{colors.ledger-negative}"
    rounded: "{rounded.ledger-lg}"
    padding: "0.875rem 1.75rem"
  toast-success:
    backgroundColor: "{colors.ledger-positive-bg}"
    textColor: "{colors.ledger-positive}"
    rounded: "{rounded.ledger-lg}"
    padding: "12px 16px"
---

# Design System: Aque

## Overview

**Creative North Star: "Papel Areia"**

O Aque parece uma folha de papel areia sobre a mesa da casa: fundo claro e quente, tinta marrom, uma barra ocre para mostrar quanto já foi. A tela responde uma pergunta em frase comum ("Ainda falta pagar") e só depois detalha. Quem não tem familiaridade com finanças precisa entender sem legenda nem treino.

A hierarquia vem do tamanho da letra, do peso e da ordem na página, não de cor nem de efeito. Os cartões são planos, com uma linha fina e cantos suaves. No escuro, o papel vira marrom profundo e a tinta vira areia clara; a composição é a mesma.

**Escopo deste documento.** Todas as telas do app já seguem este documento. Os nomes `ledger-*` ficam de propósito até o fim do redesign: "ledger" é só o prefixo, não o visual.

**Key Characteristics:**
- Uma resposta em linguagem simples antes de qualquer detalhe.
- Areia, marrom e ocre; vermelho só para o que venceu ou deu errado.
- Literata em títulos e no valor principal; Figtree em todo o resto.
- Cartões planos, sem sombra, com borda de 1px e raio de 14px.
- Barras de proporção no lugar de rosca ou pizza.
- Claro e escuro com a mesma composição.

## Colors

Tons de areia e marrom de baixa saturação, com um ocre para proporção e três pares semânticos discretos. O frontmatter traz os valores claros e, com o sufixo `-dark`, os do bloco `.dark`. No código o nome é o mesmo nos dois temas: use sempre `var(--color-ledger-*)`.

### Primary
- **Marrom de Ação** (`ledger-accent`, #4A3E2A; escuro #DCCBA6): fundo do botão principal, contorno de foco, seleção de texto e checkbox. No escuro a relação se inverte: botão areia com texto marrom.
- **Marrom de Ação, hover** (`ledger-accent-hv`): só o hover do botão principal.

### Secondary
- **Ocre de Proporção** (`ledger-bar`, #8A6A35; escuro #D3B77F): preenchimento das barras e linha de despesas no gráfico de evolução.
- **Trilha** (`ledger-bar-track`, #EBE2D1; escuro #3D3527): o restante da barra e o fundo dos botões redondos do cabeçalho.

### Tertiary
- **Vermelho de Vencido** (`ledger-negative`, com `-bg` e `-bd`): conta vencida, aviso de vencidas em outros meses, toast de erro e erro de campo.
- **Verde de Confirmação** (`ledger-positive`, com `-bg` e `-bd`): na parte redesenhada, só o toast de sucesso.
- **Ocre de Atenção** (`ledger-pending`, com `-bg` e `-bd`): toast de atenção.

### Neutral
- **Areia** (`ledger-page`; menu em `ledger-side-bg`, mesmo valor): fundo da página e do menu, que formam uma superfície só.
- **Papel** (`ledger-card`) e **Papel de Campo** (`ledger-input`): fundo de cartões e de campos.
- **Areia Média** (`ledger-surface`, `ledger-stripe`): hover e faixas de apoio.
- **Areia Marcada** (`ledger-side-on`): item atual do menu e opção ligada nos alternadores.
- **Tinta** (`ledger-ink`), **Tinta Média** (`ledger-ink-md`) e **Tinta Leve** (`ledger-ink-lt`): texto principal, opção desligada e texto de apoio. A Tinta Leve mantém ao menos 5,4:1 sobre página, cartão e faixa, nos dois temas.
- **Linhas** (`ledger-border-lt`, `-md`, `-st`): divisória interna, borda de cartão e borda de campo, da mais fraca à mais forte. A de campo passa de 3:1 sobre o fundo; as outras duas são decorativas e não podem ser o único sinal de nada.

### Named Rules

**The Vermelho Vencido Rule.** Vermelho marca conta vencida ou aviso de erro. Despesa comum, saldo negativo e "Deve faltar" ficam em tinta; no Dashboard, o que falta ganha peso 700, não cor.

**The Cor com Palavra Rule.** Nenhuma informação depende só da cor. "Venceu dia 10" está escrito, e a barra tem o valor ou a frase ao lado. Sem a cor, a tela ainda precisa ser entendida.

**The Par de Gráfico Rule.** O ApexCharts não lê variáveis CSS. As cores de `src/app/shared/chart-theme.ts` repetem os tokens: mudou em um, muda no outro, nos dois temas.

## Typography

**Display Font:** Literata (reserva: Georgia, serif)
**Body Font:** Figtree (reserva: system-ui, sans-serif)

A Literata dá calor aos títulos e ao valor principal; o arquivo tem o eixo `opsz` (7 a 72), então o desenho fica mais contrastado no tamanho grande sem ajuste manual. A Figtree cuida da leitura e dos números. As duas são servidas pelo próprio app em `public/fonts`, sem Google Fonts. Pesos declarados: Literata 600 a 700, Figtree 400 a 700.

### Hierarchy
- **Display** (Literata 700, `clamp(2.5rem, 1.75rem + 3vw, 3.75rem)`, 1.15, -0.02em): a resposta principal, uma por tela. A classe é `.ledger-answer`, com `.ledger-lead` no rótulo e na frase, dentro de `.ledger-panel`. A letra encolhe com o cartão (`13cqi`) para um valor na casa dos milhões caber em uma linha.
- **Headline** (Literata 600, 28px, 1.2): título da página, `.ledger-h1`.
- **Title** (Literata 600, 20px, 1.3): título de cartão e de janela, `.ledger-h2`.
- **Total** (Figtree 600, 28px, 1.2): total que abre um cartão, como as despesas em Divisão. Mesmo tamanho do Headline.
- **Lead** (Figtree 400, 18px, 1.5): frase que acompanha a resposta. Valor de conta usa o mesmo tamanho em peso 600.
- **Body** (Figtree 400, 16px, 1.5): texto, linhas e botões (peso 500). Valores em linhas usam 600.
- **Support** (Figtree 400, 15px, 1.5): vencimento da conta (600 quando vencida) e, em peso 500, rótulo de campo.
- **Detail** (Figtree 400, 14px, 1.5): linha abaixo da descrição, cabeçalho de tabela, ajuda e erro de campo, toast.
- **Label** (Figtree 500, 13px, 1.4): eixos do gráfico. É o menor tamanho do sistema.

Os algarismos são tabulares em todo o app (`tabular-nums` no `body`). `--font-mono` aponta para a Figtree: é um nome herdado, não uma fonte monoespaçada.

### Named Rules

**The Uma Resposta Rule.** Cada tela tem no máximo um texto em Display, e ele responde à pergunta principal em linguagem comum: rótulo, valor e uma frase completa. Se dois números disputam o topo, um deles é detalhe.

**The Frase Comum Rule.** Rótulos usam caixa normal, como se fala: "Quanto cabe a cada um", "Se tudo for pago". Sem maiúsculas forçadas nem espaçamento largo entre letras.

## Layout

Menu fixo de 15rem à esquerda e conteúdo fluido, sem largura máxima. O cabeçalho tem 4.5rem de altura e o conteúdo, 2rem de margem lateral. Só a área de conteúdo rola.

No Dashboard, a coluna larga traz a resposta e as contas; a coluna de 25rem traz a divisão e a sobra. O espaço é de 1.25rem entre esses cartões e de 1.5rem entre as seções da página e os gráficos. Cartões têm 1.5rem por 1.75rem de respiro. Sem contas pendentes, a grade passa a uma coluna e os dois cartões laterais ficam lado a lado, para não sobrar um vazio.

A ordem é a da conversa da casa: quanto falta, quais contas, quanto cabe a cada um, quanto deve sobrar, e só então categorias e evolução do ano. "Se tudo for pago" soma pago e pendente, para bater com o cartão da resposta; a diferença para o previsto vem escrita. A divisão usa o previsto e diz isso.

Pontos de quebra, sempre em `rem` no código (1180px = 73.75rem): quem aumenta a letra do navegador passa para o arranjo estreito antes de os cartões se apertarem. Tamanho de letra também é `rem`. Quem lê a largura em TypeScript usa `matchMedia` com a mesma medida.
- **Até 1180px:** o Dashboard passa a uma coluna.
- **Até 1024px:** os gráficos ficam um embaixo do outro.
- **Até 767px:** o menu vira gaveta sobre a página, o conteúdo usa 1rem de margem e o cabeçalho pode quebrar linha.
- **Até 640px:** cartões usam 1.25rem de respiro e o botão da conta ocupa a linha inteira.
- **Listas** medem a própria coluna, com `@container`, porque o menu lateral muda a largura útil: até 60rem a tabela vira cartões em duas colunas, até 40rem, em uma. Em Lançamentos, até 40rem os filtros ficam atrás de um botão e até 34rem as ações do topo se reorganizam.
- **Até 479px:** o seletor de mês ganha uma linha própria.

**Telas de cadastro.** Divisão, Pessoas e os formulários de página usam uma coluna de 42.5rem, com o título dentro dela. Categorias usa dois cartões lado a lado, Despesas e Receitas, e uma coluna até 1024px.

O seletor de mês só aparece onde ele muda a tela: Dashboard, Lançamentos e Divisão. Patrimônio e Metas seguem a grade do Dashboard, com uma coluna até 1180px. Sem nada na coluna lateral, a principal ocupa tudo.

### Named Rules

**The Número que Leva à Lista Rule.** Um total tem perto dele um link para os lançamentos que o formam, já filtrados. "Sai no mês" abre as despesas; uma categoria abre só ela. O link fica no rótulo, sublinhado.

## Elevation & Depth

O sistema é plano. A profundidade vem do tom: papel sobre areia, com borda fina. Sombra só existe no que flutua sobre a página.

### Shadow Vocabulary
- **Cartão** (`box-shadow: none`): `--shadow-ledger-card` existe e vale `none`.
- **Flutuante** (`box-shadow: 0 2px 8px rgba(44, 36, 22, 0.12)`): toast, menu da linha e barra de ações em massa.
- **Gaveta** (`box-shadow: 4px 0 32px rgba(0, 0, 0, 0.25)`): menu aberto sobre a página em telas estreitas.

Diálogos e a paleta de comandos se separam da página por um fundo marrom a 50% com desfoque de 4px, sem sombra.

### Named Rules

**The Cartão Plano Rule.** Cartão não tem sombra, nem em repouso nem no hover. Se precisa se destacar, mude a ordem ou o tamanho do texto.

## Shapes

Cantos suaves em três medidas: 14px em cartões, avisos e toasts; 9px em botões, campos e itens do menu; 6px em etiquetas e esqueletos de carregamento. Barras e botões redondos do cabeçalho usam 999px.

Linhas têm 1px. Listas dentro de um cartão se separam por uma linha fina entre os itens, sem borda antes do primeiro e sem cartão dentro de cartão. Ícones aparecem no cabeçalho, nos toasts, na paleta de comandos e, em Lançamentos, no "Pago", na ordenação e em "Mais ações". No login, só o olho da senha. Sempre em SVG com `currentColor`.

## Components

### Buttons
Discretos e diretos: dizem a ação por extenso ("Marcar como paga").
- **Shape:** raio de 9px, respiro de 0.5rem por 1rem, texto de 16px em peso 500.
- **Primary** (`.btn-primary`): Marrom de Ação com texto invertido; escurece no hover (no tema escuro, clareia).
- **Secondary** (`.btn-secondary`): papel com borda; no hover a borda fica mais forte e o fundo vai para Areia Média. Usado em "Tentar de novo".
- **Alternador** (`.btn-toggle` com `aria-pressed`): opção ligada em Areia Marcada, tinta e peso 600; desligada, sem fundo e em Tinta Média.
- **Redondo** (`.btn-nav`): 40px, fundo Trilha, para menu, mês anterior e próximo e tema. "Hoje" usa a mesma forma com texto.
- **Focus:** contorno de 2px em Marrom de Ação com 2px de afastamento.
- **Disabled:** opacidade 0.4. Quando o foco não pode se perder, use `aria-disabled="true"` no lugar de `disabled` e ignore o clique no código.

- **Ghost** (`.btn-ghost`): sem fundo nem borda, para a ação menos importante de um grupo: "Mais ações" e "Cancelar seleção".

Não há botão vermelho. Excluir é um botão comum, com confirmação em janela ou, em Lançamentos, com "Desfazer": o vermelho continua só para vencido e erro.

### Links
`.ledger-link`: tinta normal, com sublinhado em cor de borda forte e afastado 0.2em; no hover o sublinhado assume a cor do texto. O link nunca depende só da cor.

### Tabela que vira cartões
Base em `.ledger-list`, com `container-type: inline-size` no host da tela; largura e respiro de coluna ficam em `@container (width > 60rem)`, para não vazarem para os cartões. Uma marcação só: `<table>` com os papéis ARIA escritos, porque em cartões o `display` muda e o navegador deixa de anunciá-la como tabela. Descrição em peso 600 e, abaixo, o que foge do comum ("Receita · recorrente · editado"). Valores à direita, sem quebrar. Ordenação por botão no cabeçalho, com `aria-sort`; nos cartões, por um seletor.
- **Ação principal na linha**, à vista; as outras em "Mais ações", que fecha com Esc, clique fora ou Tab. O menu é o componente `<app-row-menu>`, com os botões dentro. Com só duas ações, as duas ficam à vista: Editar em Secondary e a outra em Ghost.
- **Nada pula:** pagar, desfazer ou excluir recarrega sem esqueleto, a linha fica no lugar e o foco vai para as ações dela, ou para o título se ela saiu da lista.
- **Exclusão em espera:** descrição riscada e "Desfazer" no lugar das ações, sem esmaecer a linha.
- **Vazio por filtro** e **mês vazio** têm textos diferentes. Com filtro ativo, "Mostrando N de M" e "Limpar filtros" ficam acima da lista.

### Formulário
Um cartão de até 42.5rem, rótulo acima do campo, pares lado a lado até 640px. O botão de salvar fica sempre ativo: se falta algo, cada campo mostra a mensagem embaixo e o foco vai ao primeiro. Opcional se escreve no rótulo; obrigatório não leva asterisco. Erro usa borda e texto em vermelho, com `aria-invalid` e `aria-describedby`.

### Janela
`<dialog>` nativo com `.ledger-card .ledger-dialog`, para formulário curto (30rem; 24rem quando é quase só um nome, como em Pessoas e Categorias) ou confirmação (24rem). Prende o foco, abre no primeiro campo e o devolve a quem abriu. Fecha com Esc e com Cancelar; clicar fora não fecha, para não perder o que foi digitado, e nada fecha durante a gravação. Falha ao gravar aparece dentro da janela: o aviso comum fica atrás dela. A confirmação diz o nome do item e o que não tem volta, com o botão repetindo o verbo do título. Se a exclusão falha ou é recusada, a janela continua aberta e diz o motivo.

Se o conteúdo pode passar da altura da tela, o total e os botões ficam presos embaixo, sobre o fundo do cartão e com uma linha acima, como em "Escolher investimentos".

### Lista agrupada
Um cartão com um grupo por tipo, do maior para o menor: nome, parte do total por extenso ("69% do total"), valor e barra; abaixo, os itens com origem e dono em Detail. Editar e Excluir aparecem só no que a casa cadastrou à mão.

### Lista simples
`.item-row`, para cadastros que são só um nome (Pessoas, Categorias): nome em peso 600 à esquerda, Editar em Secondary e Excluir em Ghost à direita. Quando o nome não tem 8rem, os botões descem para a linha de baixo. O que vem pronto e não pode ser editado não vira linha: é um texto corrido sob "Já vêm no Aque". `.item-head` põe o título e a ação de criar no topo; até 640px, o botão ocupa a largura toda.

### Caixinha
Nome, "R$ X de R$ Y", barra e uma frase que diz quanto falta e quanto guardar por mês. Um botão à vista: "Escolher investimentos" ou, com o valor alcançado, "Concluir". O resto fica em "Mais ações". Só o prazo vencido vai em vermelho.

### Login
Só o nome Aque em Literata 700, "As contas da casa" e um cartão de 22.5rem. O cursor começa em Usuário. O olho de 44px dentro do campo mostra a senha, anuncia "Mostrar senha" ou "Ocultar senha", e a senha volta a ficar escondida ao enviar. "Usuário ou senha incorretos." só aparece quando a credencial foi recusada; qualquer outra falha fala da conexão.

### Percentuais
Nome e valor em reais à esquerda, campo com "%" à direita e a barra embaixo. Uma frase diz quanto falta ou passa de 100%; ela e os campos só ficam vermelhos depois de tentar salvar. Com um percentual negativo, só o campo dele fica vermelho.

### Cards / Containers
- **Corner Style:** 14px.
- **Background:** Papel sobre Areia, borda de 1px.
- **Shadow Strategy:** nenhuma; ver Elevation & Depth.
- **Internal Padding:** 1.5rem por 1.75rem; 1.25rem até 640px.
- **Cabeçalho:** título à esquerda e um link ou alternador à direita, quebrando linha quando não cabe. Sem faixa nem linha embaixo.

### Inputs / Fields
A base fica em `src/styles.css`. Lista de opções usa `.ledger-select`, com seta própria no lugar da nativa.
- **Style:** Papel de Campo, borda forte de 1px, raio de 9px, texto de 16px.
- **Focus:** borda em Marrom de Ação, halo de 3px e o contorno global de 2px.
- **Error:** borda vermelha e mensagem escrita de 14px abaixo do campo.
- **Caixa de seleção:** 20px, Papel de Campo com borda forte e raio de 5px; marcada, fundo em Marrom de Ação. No alto contraste volta a do sistema.
- **Mês no cabeçalho:** campo nativo `type="month"`, sem borda, em peso 600.

### Navigation
Menu só de texto, na mesma areia da página, com "Aque" em Literata 700 no topo. Item em Tinta Leve, peso 500; hover em Areia Média; tela atual em Areia Marcada, tinta e peso 600, com `aria-current="page"`. Em telas estreitas vira gaveta com fundo escurecido e um "Fechar" ao lado do nome: o foco entra no primeiro item, a página coberta fica `inert`, e Esc, "Fechar" ou o fundo devolvem o foco ao botão. Fechado, sai da ordem do teclado.

Cada tela tem título próprio na aba, "Metas · Aque". O ícone da aba é o A da Literata em Papel sobre Marrom de Ação. O mês escolhido volta ao recarregar, enquanto a aba existir. Onde o navegador não tem seletor de mês (Firefox, Safari no computador), o mês aparece por extenso e muda pelas setas.

### Barra de proporção
Mostra a parte de um total: pago sobre as despesas do mês, percentual de cada pessoa, categoria sobre a soma das categorias, tipo e instituição sobre o patrimônio, guardado sobre o valor alvo da caixinha. Nunca é escalada pelo maior item. Altura de 12px na resposta principal e 10px nas listas, com nome à esquerda e valor à direita, acima da barra. A classe é `.share-bar`. Todas usam o mesmo ocre; categorias não têm cor própria.

### Linha de conta
Nome em peso 600 com o vencimento escrito embaixo, valor em 18px e "Marcar como paga". As mais antigas vêm primeiro, no máximo 6, com link para todas. O vencimento fica vermelho e em 600 só depois da data; "Vence hoje" continua em Tinta Leve.

### Gráfico de evolução
Duas linhas retas, eixo a partir de zero, sem barra de ferramentas. Receitas em Tinta com traço cheio; Despesas em Ocre com traço interrompido (5). Pontos de 4px, grade horizontal tracejada, legenda no topo. As cores vêm de `chartTheme().evolution`.

### Aviso de vencidas em outros meses
Bloco em vermelho claro, sem borda, com a frase completa e um link sublinhado por mês. Só aparece quando existe algo vencido fora do mês aberto.

### Toast
Canto inferior direito, raio de 14px, ícone, mensagem de 14px, ação sublinhada e fechar. Cores do par semântico. Some em 4 segundos; o que oferece "Desfazer" fica até ser fechado, e um só por vez. Sucesso usa `role="status"`; erro e atenção usam `role="alert"`.

### Estados
- **Carregando:** esqueletos no formato da grade, só na primeira carga do mês. Depois de uma ação, a tela recarrega sem piscar.
- **Falha do mês:** cartão com "O mês não carregou", explicação e "Tentar de novo".
- **Falha parcial:** só a parte afetada avisa, em texto, com "Tentar de novo"; o resto continua, sem um segundo aviso. Nunca mostre zero no lugar de um dado que não carregou.
- **Sem conexão ao abrir uma tela:** toast, e a pessoa fica onde estava. Com o servidor no ar, a página recarrega na tela pedida.
- **Sessão vencida:** o login diz "Sua sessão terminou. Entre de novo."
- **Pagar com um clique** grava o valor previsto, e o aviso diz qual foi.
- **Vazio:** uma frase e, quando há o que fazer, o link para fazer.

### Movimento
Curto e funcional: 0.15s em hover, 0.25s na gaveta e na entrada do toast. Com `prefers-reduced-motion`, as animações e transições de CSS e a animação do gráfico são desligadas.

## Do's and Don'ts

### Do:
- **Do** abra a tela com uma resposta em frase comum e um único texto em Display.
- **Do** escreva o estado junto da cor: "Venceu dia 10", "Deve faltar".
- **Do** mostre barras como parte de um total, com o valor escrito ao lado.
- **Do** comece os gráficos em zero, com linhas retas, e diferencie as séries por luminosidade e tracejado.
- **Do** ligue cada total à lista filtrada que o explica.
- **Do** use `var(--color-ledger-*)` e confira a tela em claro e escuro.
- **Do** mantenha o contorno de foco de 2px visível e devolva o foco a um título quando o item focado sumir da lista.
- **Do** confira o alto contraste do sistema: barra, opção ligada e tela atual usam `Highlight`, porque os fundos somem.
- **Do** use só nomes e valores fictícios em exemplos e capturas: o repositório é público.

### Don't:
- **Don't** use vermelho para despesa comum ou saldo negativo; ele é de conta vencida e de erro.
- **Don't** monte uma grade de indicadores iguais no topo da tela.
- **Don't** coloque sombra em cartão nem cartão dentro de cartão.
- **Don't** use maiúsculas forçadas em rótulos, nem um rótulo pequeno acima do título.
- **Don't** coloque ícones no menu lateral.
- **Don't** use rosca, pizza ou linha curva: a curva inventa valores entre um mês e outro.
- **Don't** use texto menor que 13px.
- **Don't** renomeie os tokens `ledger-*` durante o redesign; isso é um PR separado, no fim.
