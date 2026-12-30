# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Usuário principal: quem hospeda a própria instância do aque para cuidar das finanças da casa. Não é
um usuário específico: a pessoa pode usar qualquer banco, ou nenhum conectado.

Cada instância atende uma casa, com um login único. As pessoas da casa entram na divisão de custos
e podem consultar as telas juntas.

Trabalho a fazer: fechar o mês (conferir previsto x pago, recorrentes e divisão) e decidir em
conjunto sobre gastos, divisão e metas.

## Product Purpose

O aque reúne o orçamento mensal da casa, a divisão de custos entre as pessoas, o patrimônio e as
metas. Existe para que a casa saiba o que falta pagar, quanto cabe a cada um e quanto sobra para
guardar, sem planilha e sem digitar saldos.

Dá certo quando o fechamento do mês é confiável e a casa consegue decidir olhando a mesma tela.

## Positioning

O orçamento conjunto da casa vem primeiro: previsto x pago, recorrentes, divisão por pessoa e metas
ligadas a investimentos reais no mesmo lugar. A condição que nunca se quebra é ser self-hosted: os
dados ficam na instância de quem usa, e o app funciona com qualquer banco ou sem conexão bancária.

## Operating Context

- **Fechamento no desktop:** sessões mais longas no computador, revisando o mês e conferindo valores.
- **Consulta em conjunto:** duas ou mais pessoas olhando a mesma tela para decidir.
- O uso rápido no celular não foi apontado como situação principal; o layout já é responsivo.
- O mês selecionado no cabeçalho é o contexto do orçamento.
- Depósitos, resgates e pagamentos acontecem no app do banco. O aque registra e mostra, não move
  dinheiro.

## Capabilities and Constraints

Telas: Dashboard, Lançamentos, Recorrentes, Categorias, Pessoas, Divisão, Patrimônio e Metas, além
do login. Há paleta de comandos para navegação e modos claro e escuro.

- Lançamentos têm valor previsto e valor pago; o status é `PENDENTE` ou `PAGO`.
- A divisão aplica um percentual por pessoa sobre as despesas previstas do mês.
- Ativos são cadastrados à mão ou sincronizados pela Pluggy (Open Finance), que é opcional. Ativos
  vindos da Pluggy são só-leitura.
- Metas são "caixinhas" da casa, sem dono. O saldo é a soma dos investimentos ligados a elas.
- Toda funcionalidade precisa funcionar sem a Pluggy, e nenhum banco recebe tratamento específico no
  código.
- Uma casa por instância; multi-tenancy está fora.
- Interface só em português do Brasil, valores em BRL, sem plano de tradução.
- SPA Angular que consome a API do `aque-backend`, repositório irmão.

## Brand Commitments

- O nome **Aque** é o único compromisso de marca.
- **Significado do nome:** aqüé (ou acué) significa dinheiro em Pajubá, a linguagem criada por travestis
  e pela comunidade LGBTQIA+ brasileira a partir de línguas africanas, sobretudo o iorubá. É contexto
  para criar a identidade, com respeito à origem: sem caricatura, sem símbolo religioso como enfeite.
- Ícone, paleta e tipografia atuais ("Ledger", no código) podem ser substituídos se um redesign for
  pedido. Refinamentos os preservam.

## Evidence on Hand

- Specs de produto e decisões em `docs/specs/`; termos e fluxos das metas em
  `docs/specs/83-metas-screen.md`.
- Não existem depoimentos, números de uso, estudos de caso nem material de imprensa. Não inventar.
- O repositório é público: valores, nomes de ativos e capturas de tela usam só dados fictícios.

## Product Principles

1. **A casa antes do indivíduo.** As telas respondem primeiro às perguntas do orçamento conjunto.
2. **O número precisa ser confiável.** Previsto, pago, pendente e sincronizado nunca se confundem.
3. **Funciona para qualquer instância.** Nada depende de um banco, da Pluggy ou da casa do autor.
4. **Os dados são de quem hospeda.** Nenhuma decisão de design enfraquece esse controle.
5. **Mostrar, não mover.** O app deixa claro que registrar algo não executa nada no banco.

## Accessibility & Inclusion

Qualquer pessoa da casa precisa entender a tela, mesmo sem familiaridade com sistemas financeiros:
visual limpo, amigável e com poucos detalhes, em modo claro e escuro.

Padrão exigido: WCAG 2.1 AA (contraste, teclado, foco visível e leitor de tela). Vale como requisito
para o trabalho futuro; a conformidade das telas atuais ainda não foi auditada.
