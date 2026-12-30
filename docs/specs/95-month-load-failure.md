Issue: https://github.com/BrininhoBru/aque-web/issues/95

# Do not show stale or false numbers when a month fails to load

## Problem Statement

Quando troco de mês e a carga falha, o título muda para o mês novo, mas os números continuam sendo os do
mês anterior. Em Lançamentos é pior: as linhas do outro mês ficam na tela com editar, pagar e excluir
funcionando. O único sinal é um aviso que some em 4 segundos. Se a falha é na primeira carga, o Dashboard
fica vazio e Lançamentos diz que não há nada com os filtros selecionados. Na Divisão, a falha vira
"R$ 0,00" de despesas, como se fosse verdade.

## Solution

Se o mês não carregou, a tela diz isso no lugar do conteúdo e oferece "Tentar de novo". Nenhum número de
outro mês, e nenhum zero inventado, aparece sob o mês selecionado.

## User Stories

1. Como pessoa da casa, quero ver que o mês não carregou, para não decidir com números errados.
2. Como pessoa da casa, quero que os números do mês anterior sumam quando a troca falha.
3. Como pessoa da casa, quero que as linhas de outro mês sumam, para não pagar nem excluir a conta errada.
4. Como pessoa da casa, quero tentar de novo sem recarregar a página, para não perder o mês escolhido.
5. Como pessoa da casa, quero que a mensagem fique na tela até resolver, para não depender de um aviso rápido.
6. Como pessoa da casa, quero ir para outro mês mesmo depois de uma falha.
7. Como pessoa da casa, quero que "nenhum lançamento" apareça só quando o mês está mesmo vazio.
8. Como pessoa da casa, quero que a Divisão não mostre R$ 0,00 quando não conseguiu buscar o total.
9. Como pessoa da casa, quero continuar ajustando os percentuais da Divisão mesmo sem o total do mês.
10. Como pessoa da casa, quero que um mês sem regra de divisão continue mostrando o resto do Dashboard.
11. Como pessoa da casa, quero que meus filtros continuem ativos depois de tentar de novo.
12. Como pessoa que usa leitor de tela, quero que a falha seja anunciada.
13. Como pessoa da casa, quero que a resposta atrasada de um mês antigo não substitua o erro nem os dados do mês atual.

## Implementation Decisions

- Dashboard e Lançamentos ganham um estado de erro de carga, ao lado de carregando e carregado. Ele
  substitui o conteúdo e é anunciado a leitores de tela.
- Quando a carga atual falha, os dados anteriores são descartados. Vale também para a recarga depois de
  uma ação no mesmo mês, porque as linhas antigas podem não refletir o que acabou de ser feito.
- "Tentar de novo" repete a carga do mês selecionado.
- Na Divisão, o total desconhecido aparece como indisponível, com "Tentar de novo"; os valores por
  pessoa dependem dele e também ficam indisponíveis. Os percentuais seguem editáveis e podem ser salvos.
- Mês sem regra de divisão continua sendo um caso normal do Dashboard, e não uma falha da página.
- A proteção contra respostas fora de ordem continua como está.
- O aviso global de erro continua aparecendo; a tela não dispara um segundo.
- Visual mínimo, com os estilos atuais de estado vazio.

## Testing Decisions

- Um bom teste troca o mês, faz a chamada falhar e verifica o que aparece na tela.
- **Pontos de teste:** os componentes de Dashboard, Lançamentos e Divisão com HTTP simulado. São três
  porque cada tela faz a própria carga; os três já têm testes assim, inclusive o de falha no Dashboard.
- Casos por tela: falha na primeira carga; falha ao trocar de mês; tentar de novo com sucesso; resposta
  antiga chegando depois da falha. No Dashboard, também: regra de divisão ausente não vira erro.

## Out of Scope

- Metas e Patrimônio, que não dependem do mês selecionado no cabeçalho.
- Tratar uma falha da divisão diferente de "sem regra configurada" no Dashboard (redesign).
- Guardar o mês na URL, funcionar offline ou tentar de novo automaticamente.
- Evitar que a lista volte ao topo depois de cada ação (redesign).

## Further Notes

O redesign (#91) vai refazer a aparência do estado de erro. O que precisa sobreviver é o comportamento, e
os testes desta spec garantem isso.

