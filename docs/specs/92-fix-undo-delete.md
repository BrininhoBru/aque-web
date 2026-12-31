Issue: https://github.com/BrininhoBru/aque-web/issues/92

# Fix undo when two transactions are deleted in a row

## Problem Statement

Quando excluo um lançamento, tenho 4 segundos para desfazer. Se eu excluir outro dentro desse tempo, o
"Desfazer" deixa de ser confiável: clico no aviso do segundo e ele é excluído mesmo assim, ou clico no
aviso do primeiro e quem se salva é o segundo. Perco um lançamento que o app disse que eu podia
recuperar, e não há outra forma de trazê-lo de volta.

## Solution

Cada exclusão tem o próprio prazo e o próprio "Desfazer". Clicar no aviso de um lançamento salva
exatamente aquele, e não afeta os outros que também estejam aguardando.

## User Stories

1. Como pessoa da casa, quero que "Desfazer" recupere o lançamento citado naquele aviso, para confiar na ação.
2. Como pessoa da casa, quero excluir vários lançamentos em sequência, para limpar o mês sem esperar.
3. Como pessoa da casa, quero desfazer só o primeiro de dois, para que o segundo siga sendo excluído.
4. Como pessoa da casa, quero desfazer só o segundo de dois, mesmo que o prazo do primeiro já tenha acabado.
5. Como pessoa da casa, quero desfazer todos os que excluí em sequência, para corrigir um engano maior.
6. Como pessoa da casa, quero que o aviso diga qual lançamento foi excluído, para saber qual estou recuperando.
7. Como pessoa da casa, quero ver esmaecidas todas as linhas que aguardam exclusão, para saber o que vai sumir.
8. Como pessoa da casa, quero que as linhas aguardando exclusão não aceitem editar, pagar nem excluir, para não agir sobre algo que vai sumir.
9. Como pessoa da casa, quero que uma ação em massa ignore as linhas aguardando exclusão, pelo mesmo motivo.
10. Como pessoa da casa, quero que "Gerar Recorrentes" fique bloqueado enquanto houver qualquer exclusão aguardando, para o resultado fazer sentido.
11. Como pessoa da casa, quero que, se uma exclusão falhar no servidor, só ela volte ao normal, para as outras continuarem.
12. Como pessoa da casa, quero o mesmo comportamento na tabela e nos cartões do celular.

## Implementation Decisions

- A tela de Lançamentos passa a guardar um conjunto de exclusões pendentes, cada uma com o próprio
  temporizador. Hoje há um só temporizador e um só lançamento pendente para a tela toda.
- Desfazer recebe o lançamento a recuperar. O fim do prazo de um lançamento só mexe na pendência dele.
- O bloqueio de "Gerar Recorrentes" continua existindo e vale enquanto houver ao menos uma pendência.
- O aviso inclui a descrição do lançamento.
- O prazo continua em 4 segundos, e nenhuma chamada nova é criada na API.
- O serviço de avisos não muda.

## Testing Decisions

- Um bom teste aqui observa o que chega ao servidor e o que a pessoa vê, não os temporizadores internos.
- **Ponto de teste:** o componente de Lançamentos, com HTTP simulado e relógio controlado. É o mesmo dos
  testes atuais de "exclusão com desfazer"; nenhum ponto novo.
- Casos: desfazer o segundo depois do fim do prazo do primeiro; desfazer o primeiro com os dois
  pendentes; não desfazer nenhum; desfazer os dois; "Gerar Recorrentes" bloqueado até o último; falha
  no servidor em um deles.
- Os testes atuais que consultam o único lançamento pendente são adaptados, não removidos.

## Out of Scope

- Aumentar o prazo de 4 segundos ou mudar o visual do aviso (fica para o redesign, #91).
- Exclusão reversível no servidor.
- Exclusão em Recorrentes, Categorias e Pessoas, que usam confirmação.

## Further Notes

Limite que continua: recarregar ou fechar a página dentro do prazo cancela a exclusão, embora o aviso já
diga "excluído". O erro é para o lado seguro, porque nada se perde.

