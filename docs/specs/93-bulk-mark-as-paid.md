Issue: https://github.com/BrininhoBru/aque-web/issues/93

# Bulk "mark as paid" must not overwrite paid transactions

## Problem Statement

No fechamento do mês, seleciono tudo e clico em "Marcar como pago". O app grava o valor previsto em todas
as contas selecionadas, inclusive nas que eu já tinha pago com outro valor. Um clique troca todos os
valores reais do mês pelos previstos, e a mensagem de sucesso não dá nenhum sinal disso.

## Solution

"Marcar como pago" altera só as contas pendentes da seleção. As que já estão pagas ficam como estão, e a
mensagem diz quantas foram marcadas.

## User Stories

1. Como pessoa da casa, quero selecionar tudo e marcar como pago sem alterar o que já paguei.
2. Como pessoa da casa, quero que o valor real das contas pagas continue igual depois da ação em massa.
3. Como pessoa da casa, quero saber quantas contas foram de fato marcadas.
4. Como pessoa da casa, quero saber quando nenhuma conta selecionada estava pendente, para entender por que nada mudou.
5. Como pessoa da casa, quero que as contas pendentes sejam marcadas com o valor previsto, como já é hoje.
6. Como pessoa da casa, quero saber quantas falharam, para tentar de novo.
7. Como pessoa da casa, quero que uma falha não impeça as outras de serem marcadas.
8. Como pessoa da casa, quero que a seleção seja limpa no fim, como já é hoje.
9. Como pessoa da casa, quero que contas selecionadas mas escondidas por um filtro não sejam alteradas, como já é hoje.

## Implementation Decisions

- A ação em massa considera só as contas selecionadas, visíveis e cujo status vai mudar.
- Se nenhuma se encaixa, nada é enviado ao servidor e um aviso explica o motivo.
- As contagens de sucesso e de falha usam só as contas enviadas.
- Contas com exclusão aguardando ficam de fora (issue #92).
- Nenhum endpoint novo: continua uma chamada por conta.

## Testing Decisions

- Um bom teste verifica quais contas geraram chamada e com que valor.
- **Ponto de teste:** o componente de Lançamentos com HTTP simulado, no grupo atual de "seleção múltipla
  e ação em lote"; nenhum ponto novo.
- Casos: seleção mista, em que a conta paga com valor diferente não gera chamada; seleção só com pagas;
  falha parcial com contagem certa; conta selecionada e filtrada fora da tela.

## Out of Scope

- Escolher o valor de cada conta na ação em massa.
- Mostrar no botão quantas contas serão alteradas e acertar a contagem da barra de seleção (redesign).
- Ação em massa no celular.

## Further Notes

O caminho inverso, "Marcar como pendente" em massa, está na issue #94.

