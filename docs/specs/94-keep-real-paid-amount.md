Issue: https://github.com/BrininhoBru/aque-web/issues/94

# Keep the real paid amount when unmarking a payment

## Problem Statement

Quando clico no status de uma conta paga, ela volta a pendente e o valor que paguei é apagado. Se foi
sem querer e clico de novo, o app grava o valor previsto no lugar do real. Numa conta prevista em
R$ 100,00 e paga por R$ 112,00, dois cliques apagam R$ 12,00 da história do mês, sem aviso. "Marcar como
pendente" em massa faz o mesmo com todas as contas selecionadas.

## Solution

Ao desmarcar um pagamento, o aviso oferece "Desfazer". Clicar devolve a conta a paga, com o valor real de
antes. Na ação em massa, um único "Desfazer" devolve todas as contas, cada uma com o próprio valor.

## User Stories

1. Como pessoa da casa, quero desfazer quando desmarco um pagamento sem querer, para não perder o valor real.
2. Como pessoa da casa, quero que a conta volte com o valor que eu tinha pago, e não com o previsto.
3. Como pessoa da casa, quero desfazer a marcação em massa como pendente de uma vez, para não corrigir conta por conta.
4. Como pessoa da casa, quero que cada conta da ação em massa volte com o próprio valor.
5. Como pessoa da casa, quero que uma conta que já estava pendente continue pendente ao desfazer.
6. Como pessoa da casa, quero que o aviso diga o que aconteceu e em quantas contas.
7. Como pessoa da casa, quero ser avisado se desfazer falhar em alguma conta, para conferir.
8. Como pessoa da casa, quero que marcar uma conta pendente como paga continue com um clique.
9. Como pessoa da casa, quero o mesmo "Desfazer" no celular, onde o status também é clicável.
10. Como pessoa da casa, quero que os totais acompanhem o valor restaurado.

## Implementation Decisions

- Antes de desmarcar, a tela guarda o valor pago. "Desfazer" envia esse valor pela mesma operação de
  pagamento que já existe na API.
- O "Desfazer" aparece só ao sair de pago para pendente. Marcar como pago não perde informação.
- Na ação em massa para pendente, só entram contas que estão pagas. O "Desfazer" vale para as que foram
  alteradas com sucesso.
- O aviso usa a variante com ação que já existe e o prazo padrão de 4 segundos.
- Nenhuma mudança de contrato, de banco ou no backend.

## Testing Decisions

- Um bom teste verifica o valor enviado ao servidor depois de "Desfazer", não como ele foi guardado.
- **Ponto de teste:** o componente de Lançamentos com HTTP simulado, como nos testes atuais de alternar
  pagamento e de ação em lote; nenhum ponto novo.
- Casos: conta paga acima do previsto, desmarcada e desfeita; ação em massa com valores diferentes;
  seleção que mistura pagas e pendentes; falha parcial ao desmarcar; falha ao desfazer; marcar como
  pago não oferece "Desfazer".

## Out of Scope

- Informar o valor pago direto na linha.
- Pedir confirmação antes de desmarcar.
- Guardar histórico de pagamentos no servidor.
- Recuperar valores já perdidos antes desta correção.

## Further Notes

Depois dos 4 segundos o valor real continua perdido, como hoje. Aumentar o prazo de todos os avisos com
"Desfazer" fica para o redesign. Mexe na mesma ação em massa da issue #93; fazer as duas em sequência.

