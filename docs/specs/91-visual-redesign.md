# Redesign completo do visual com a skill impeccable

- **Issue:** #91 — https://github.com/BrininhoBru/aque-web/issues/91
- **Status:** Implementada; falta só o PR que renomeia `ledger-*`
- **Repo:** BrininhoBru/aque-web
- **Branch de integração:** `feat/visual-redesign`, a partir de `dev`

## Problema

O visual atual, chamado de "Ledger" no código (fundo creme, serifada Crimson Pro, tons terrosos),
vai ser substituído em todas as telas. O `PRODUCT.md` deixa isso em aberto: só o nome Aque é
compromisso de marca. O mesmo documento exige WCAG 2.1 AA, e nenhuma tela foi auditada até hoje.

## Regra de trabalho: usar a skill `impeccable`

**Toda etapa que decide, constrói ou revisa design usa a skill `impeccable`, com o comando indicado
na seção Etapas.** Quem executar uma etapa, dev ou IA:

- invoca a skill antes de editar qualquer `.html`, `.css` ou estilo de componente. Não redesenha "à
  mão" nem com outra skill de design;
- segue o `PRODUCT.md` e, depois da etapa 3, o `DESIGN.md`;
- não usa `bolder`, `quieter`, `colorize`, `typeset`, `layout` nem `polish` nas telas que ainda estão
  no Ledger: esses comandos preservam o visual existente;
- tem a skill instalada localmente: por enquanto ela e os agentes `impeccable-*` **não são
  versionados** e não entram em nenhum commit;
- não roda `/impeccable document` antes da etapa 3: o `DESIGN.md` nasce da primeira tela pronta.

O que **não** usa a skill: subir o ambiente, testes, commits (`commit-msg`) e PRs (`/gerar-pr`).

## Escopo

**Dentro:**
- Estrutura do app (sidebar, header, paleta de comandos, toast) e todas as telas: login, Dashboard,
  Lançamentos e formulário, Recorrentes, Categorias, Pessoas, Divisão, Patrimônio e Metas
- Modos claro e escuro
- Tokens em `src/styles.css` e o par deles em `src/app/shared/chart-theme.ts`
- Troca dos `style="..."` dos templates tocados por classes ou tokens
- Ícone do app e `src/index.html`: `lang="pt-BR"` e título "Aque" no lugar de "AqueWeb"

**Fora:**
- Funcionalidade nova, mudança de rota ou de contrato com o `aque-backend`, exceto o que está em
  "Direção aprovada"
- Mudar textos factuais ou termos do produto (previsto, pago, caixinha) sem aprovação
- Tradução, multi-tenancy e landing page
- A atualização de dependências do PR #75 (Angular 22, ApexCharts 8, TypeScript 7), que está com o
  CI falhando. Ela não entra na branch do redesign nem é mesclada no meio de uma etapa
- Biblioteca de componentes de terceiros

## Direção aprovada: Areia

Escolhida e aprovada pelo dono do produto em 2026-12-30, depois de três rodadas. As duas primeiras
foram recusadas: o pedido foi um visual limpo e amigável, perto do atual, que qualquer pessoa entenda.

- **Visual:** evolução do Ledger. Tons de areia mais claros, poucos quadros, cantos suaves e letra
  maior, em claro e escuro. Literata em títulos e números grandes, Figtree no resto, as duas
  servidas pelo próprio app. Vermelho só para conta vencida, sempre com texto.
- **Ordem do Dashboard:** quanto falta pagar, contas para pagar, quanto cabe a cada um e quanto deve
  sobrar; abaixo, categorias em barras (no lugar da rosca) e evolução do ano.
- **Exceção de função:** o Dashboard ganha a lista de contas pendentes do mês com "Marcar como paga",
  usando os endpoints que já existem. O valor registrado é o previsto, como em Lançamentos.
- **Exceção de textos, só no Dashboard:** "Entra no mês", "Sai no mês", "Deve sobrar" e "Quanto cabe
  a cada um". As outras telas mantêm previsto e pago.
- **Atrasadas:** `totalOverdue*` do backend soma todos os meses. O topo conta só as do mês aberto, e as
  de outros meses aparecem em um aviso separado.

## Etapas

### 0. Preparação

Sem a skill. Branch, issue, esta spec e o app rodando com dados fictícios. O repositório é público:
captura de tela, comparação e PR usam só esses dados.

### 1. Crítica do que existe (sem mudar código)

```text
/impeccable critique dashboard
/impeccable critique transactions
```

Separa problema de uso de problema visual. Recusar as correções oferecidas no fim; os achados viram
entrada da etapa 2.

### 2. Escolha da direção (sem código)

```text
/impeccable shape redesign completo do aque, substituindo o visual Ledger. Primeira superfície: estrutura do app + Dashboard. Preservar funções, textos, rotas e modos claro e escuro.
```

A skill faz perguntas, abre a página com as direções e para num resumo. **A escolha da direção é do
dono do produto**; nenhum código de interface é escrito antes dela. Critério da escolha: dá para
fechar o mês nesta tela?

### 3. Primeira tela: estrutura do app + Dashboard

Na **mesma sessão** da etapa 2, para não perder a direção escolhida:

```text
/impeccable construa a direção escolhida na estrutura do app e no Dashboard
```

- O verificador da skill roda uma vez no fim (`impeccable detect`), sem instalar o gancho automático
  nas configurações do Claude Code.
- Os valores dos tokens mudam primeiro, mantendo os nomes `ledger-*`. As outras telas herdam a paleta
  e continuam usáveis enquanto não são refeitas.
- `chart-theme.ts` muda junto: os gráficos não leem os tokens do CSS.
- A revisão final da skill precisa terminar em `ship`, e ela gera o `DESIGN.md`.

### 4. Prova em Lançamentos

```text
/impeccable redesenhe Lançamentos e o formulário de lançamento seguindo o DESIGN.md
/impeccable extract componentes e tokens repetidos entre Dashboard e Lançamentos
```

É a tela mais densa (tabela, busca, filtros, ações em massa). Se o visual não funcionar aqui, ajustar
o `DESIGN.md` antes de seguir.

**Plano aprovado para esta etapa** (muda comportamento e textos, só no frontend):

- Lista única: tabela quando há largura, cartões quando não há. A coluna Tipo sai; "Receita" aparece
  embaixo da descrição.
- Ordem inicial: pendentes primeiro, por vencimento, depois os pagos. A linha não muda de lugar depois
  de uma ação. Ordenar funciona pelo teclado e no celular.
- "Venceu dia N" em vermelho, e Vencidos como opção de status, junto de Pendentes e Pagos.
- "Marcar como pago" é um botão, grava o previsto (como antes) e oferece "Desfazer", também em massa.
  Editar, Excluir e "Marcar como pendente" ficam no menu da linha.
- Totais de receitas e despesas, previsto e pago, com o escopo escrito quando há filtro.
- No celular, os filtros ficam atrás de um botão, há ações em massa e não há botão flutuante.
- Formulário com mês e ano num campo só, Salvar sempre ativo apontando o que falta, e volta à lista com
  os mesmos filtros.

### 5. Demais telas, um PR por grupo

```text
/impeccable redesenhe Recorrentes e Divisão seguindo o DESIGN.md
/impeccable redesenhe Patrimônio e Metas seguindo o DESIGN.md
/impeccable redesenhe Categorias, Pessoas e login seguindo o DESIGN.md
```

**Plano aprovado para Recorrentes e Divisão** (muda comportamento e textos, só no frontend):

- Recorrentes abre com quanto entra e quanto sai todo mês. A lista mostra o dia do vencimento e
  começa ordenada por ele. A coluna Tipo sai; "Receita" aparece embaixo da descrição.
- "Editar" e "Desativar" por extenso; cartões no celular, sem botão flutuante.
- O formulário continua numa janela, com Salvar sempre ativo e erro em cada campo. Clicar fora não
  fecha. A tela explica quando o recorrente começa a valer e que desativar não tem volta.
- Divisão lista todas as pessoas cadastradas; quem não está na regra entra com 0%.
- O aviso amarelo vira uma frase. Salvar fica sempre ativo, a tela diz quanto falta ou passa de
  100%, e percentual negativo é recusado. O total leva às despesas do mês.
- Falha de carga mostra erro com "Tentar de novo", e não uma lista vazia.
- **Fora:** reativar um recorrente. Exige mudança no backend e fica para uma spec própria.

**Plano aprovado para Patrimônio e Metas** (muda comportamento e textos, só no frontend). O esboço
aprovado junto fica em `.impeccable/mocks/assets-goals/`, fora do git:

- Patrimônio abre com "A casa tem hoje". A rosca sai: a lista fica agrupada por tipo, do maior para
  o menor, com a barra do total em cada grupo. "Onde está" mostra a parte de cada instituição no
  total, e o que foi cadastrado à mão deixa de contar como instituição.
- Cada ativo mostra de quem é. "Editar" e "Excluir" por extenso, só nos cadastrados à mão.
- "Bancos conectados" só aparece com conexão configurada; "Sincronizar" vira "Atualizar valores".
- Metas abre com o valor livre para guardar no mês e a conta em uma frase, sem vermelho no negativo.
- Cada caixinha diz em frase quanto falta e quanto guardar por mês. Fica à vista "Escolher
  investimentos" ou, com o valor alcançado, "Concluir"; o resto vai para "Mais ações".
- Ao escolher investimentos, a janela diz com quanto a caixinha vai ficar.
- Janelas e erros iguais aos de Recorrentes, com "Tentar de novo" quando não carregar.
- O seletor de mês some nas telas em que não muda nada: Patrimônio, Metas, Recorrentes, Categorias
  e Pessoas.
- **Fora:** histórico do patrimônio, que o backend não guarda, e filtro por pessoa.

**Plano aprovado para Categorias, Pessoas e login** (muda comportamento e textos, só no frontend). O
esboço aprovado junto fica em `.impeccable/mocks/categories-persons-login/`, fora do git:

- Categorias vira dois cartões, Despesas e Receitas, sem filtro nem etiquetas. As criadas pela casa vêm
  primeiro, com "Editar" e "Excluir" por extenso; as que já vêm no Aque ficam em uma linha de texto.
- Pessoas é uma lista simples, com link para Divisão.
- Exclusão recusada é explicada dentro da janela: categoria já usada, pessoa em uma divisão ou com ativo.
- Login sem ícone de marca, com o cursor em Usuário e um olho para mostrar a senha, que volta a ficar
  escondida ao enviar. A tela só culpa a senha quando a resposta é de credencial recusada.
- Janelas e erros iguais aos das outras telas, com "Tentar de novo" quando a lista não carregar.
- **Fora:** o backend responde erro interno ao excluir categoria em uso, e permite trocar o tipo de uma
  categoria já usada sem mudar os lançamentos antigos. Fica para uma spec própria.

Dizer em cada pedido se o layout deve ser mantido ou se a skill pode propor estruturas novas. Para
ajustar um elemento específico no navegador, usar `/impeccable live`.

### 6. Fechamento

```text
/impeccable audit
/impeccable harden
/impeccable polish
/impeccable critique dashboard
/impeccable critique transactions
```

Plano aprovado, em três grupos:

1. **Navegação e acessibilidade:** gaveta do menu prende o foco e fecha com Esc; título por tela; nome no
   campo de mês; medidas e pontos de quebra em `rem`, para quem aumenta a letra do navegador.
2. **Quando algo dá errado:** aviso ao abrir uma tela sem conexão; login explica a sessão vencida; falha
   ao excluir em Patrimônio e Metas aparece na janela; mês escolhido sobrevive a recarregar.
3. **Acabamento:** ícone da aba, alto contraste do sistema, licenças das fontes, sobra do exemplo do
   Angular, notas internas e primeiros passos no Dashboard vazio.

Conferência no Firefox e roteiro de escuta em `docs/screen-reader-script.md`. O Safari fica sem teste.

A segunda crítica compara com a da etapa 1. Resultado, antes das correções que ela pediu: Dashboard de 19
para 26 de 40, Lançamentos de 18 para 26. Depois, num PR separado e sem mudança visual, renomear os
tokens e classes `ledger-*` (cerca de 590 ocorrências em `src/app`).

## Abordagem

- **Ordem:** a direção é provada em duas telas antes de chegar às outras. Redesenhar tudo de uma vez
  foi descartado: a skill trabalha por superfície e o diff ficaria impossível de revisar.
- **Lançamento só no fim:** o redesign vai para produção de uma vez, depois da etapa 6. Como qualquer
  release leva tudo que está em `dev`, nada do redesign entra em `dev` antes disso.
- **PRs:** um por etapa ou grupo, mirando a branch de integração `feat/visual-redesign`. É a exceção de
  stack prevista nas convenções de Git. No fim, um PR único leva a branch para `dev`.
- **CI:** `.github/workflows/ci.yml` só roda em PR para `main` e `dev`. O primeiro PR do redesign
  acrescenta `feat/visual-redesign` em `pull_request.branches`; sem isso os PRs das etapas passariam
  sem nenhuma verificação. A linha sai no PR final.
- **Sincronia:** `dev` é mesclada na branch de integração antes de cada etapa, para que correções
  publicadas no meio do caminho não virem um conflito grande no final.
- **Testes:** comportamento não muda, então os testes existentes continuam valendo. Três specs citam
  tokens pelo nome (`assets`, `goals` e `toast`) e só mudam no PR de renomeação. Lógica nova de
  componente segue TDD.
- **Privacidade:** a escolha da direção acessa `impeccable.style`. Se a skill perguntar sobre
  compartilhar dados de uso, a decisão é do dono do produto.

## Critério de aceite

- [ ] Cada PR do redesign diz na descrição qual comando `/impeccable` foi usado (faltou no #102, #103 e
  #104; os comandos estão em Etapas)
- [x] A direção visual foi escolhida pelo dono do produto antes do primeiro código de interface
- [x] `DESIGN.md` existe na raiz e descreve o visual novo, não o Ledger
- [x] As 9 rotas de tela e o login usam o visual novo em claro e escuro
- [x] `src/styles.css` não importa mais a Crimson Pro nem os valores antigos da paleta Ledger
- [x] As cores de `chart-theme.ts` correspondem aos tokens nos dois temas
- [x] `/impeccable audit` final sem achado P0 ou P1 e com contraste AA nos dois temas
- [x] Todas as ações podem ser feitas só com o teclado, com foco visível
- [x] Nenhuma tela tem rolagem horizontal da página em 390 px e 1440 px de largura
- [x] Previsto, pago e pendente se distinguem sem depender só da cor
- [x] `npm run typecheck`, `npm run format:check`, `npm test` e `npm run build` passam em cada PR
- [x] Nenhuma captura de tela publicada contém dado real
- [x] Nenhum PR inclui `.claude/skills/impeccable/` nem `.claude/agents/impeccable-*`
- [x] Nada do redesign chega a `dev` antes de a etapa 6 terminar
