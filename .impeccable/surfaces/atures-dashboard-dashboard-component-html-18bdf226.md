---
version: 1
slug: "atures-dashboard-dashboard-component-html-18bdf226"
primary_target: "src/app/features/dashboard/dashboard.component.html"
related_targets: []
---

# Dashboard e estrutura do app

- **Mode:** operate. **Audience:** qualquer pessoa da casa, sem familiaridade com finanças; no computador, às vezes duas pessoas na mesma tela.
- **Job:** saber quanto falta pagar, quais contas e quanto cabe a cada um, e marcar contas como pagas.
- **Constraints:** WCAG 2.1 AA, claro e escuro, pt-BR, sem mudança de rota ou backend. Escopo e decisões em docs/specs/91-visual-redesign.md.

## Direction contract

- **THESIS:** A tela responde uma pergunta em frase comum, "ainda falta pagar", e só depois detalha. Recusa a grade de indicadores iguais.
- **OWN-WORLD:** Papel areia claro, tinta marrom, barra ocre, botões marrons, cantos suaves e quase nenhuma linha. No escuro, marrom profundo com areia clara. Vermelho só em conta vencida.
- **STORY:** A pessoa vê o que falta, reconhece as contas vencidas, marca as pagas, confere quanto cabe a cada um e quanto deve sobrar.
- **FIRST VIEWPORT:** Menu claro à esquerda; coluna larga com o valor que falta em Literata grande, a barra do que já foi pago e a lista de contas com "Marcar como paga"; coluna de 400px com divisão e sobra.
- **FORM:** Areia, 1ª opção da rodada "safer" pedida pelo dono do produto (sem sorteio atribuído). seed:db18000068416f20. Esboço: .impeccable/mocks/decision/areia.html.
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
