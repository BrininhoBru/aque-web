# Patrimônio: trocar o import da B3 pela sincronização com a Pluggy

- **Issue:** #68 — https://github.com/BrininhoBru/aque-web/issues/68
- **Status:** Implemented
- **Repo:** BrininhoBru/aque-web
- **Par no backend:** BrininhoBru/aque-backend#49 — `docs/specs/49-pluggy-sync.md` (mesma seção
  "Contrato de API"). Os dois PRs são publicados juntos.
- **Revisto depois:** a UI descrita aqui (bloco de resultado com ✕, estado das conexões fixo no
  cabeçalho, modos Dashboard/Relatório) foi substituída na branch `feat/patrimonio-redesign`:
  uma visão só, o resultado da sincronização vira toast ("Ver detalhes" abre um painel lateral;
  falha fica fixa até fechar) e o estado das conexões vai pra um popover "Atualizado há…". O
  contrato de API e as regras de sincronização seguem valendo.

## Problema

A tela de Patrimônio (`features/assets/`) sobe o `.xlsx` de "Posição" da B3 e mostra a
reconciliação do import (erros, linhas de rodapé, divergência por aba, ativos ausentes). O
backend está trocando esse import por uma sincronização com a Pluggy (Open Finance), que traz
posições que a B3 não tem e não depende de upload manual. Quando o backend mudar,
`POST /api/assets/import` deixa de existir e o `Asset` muda de formato — a tela quebra se não
acompanhar.

## Escopo

**Dentro:**
- Remover o upload da B3, o bloco de resultado do import e tudo que só ele usa
- Botão "Sincronizar agora" + bloco de resultado por conexão
- Estado de cada conexão (última atualização, erro) no cabeçalho
- Campos novos do `Asset` na tabela; tipo novo `CONTA`
- Ativo vindo da Pluggy fica só-leitura (sem editar/excluir)

**Fora:**
- Qualquer mudança no `aque-backend` (spec própria)
- Histórico/evolução, reserva de emergência, metas, custo fixo, divisão de renda fixa
- Agrupar lotes do mesmo papel numa linha (uma linha por posição, como vem da API)
- Tela de cadastro de conexões/itemIds (ficam em variável de ambiente no backend)
- Redesenho da tela além do descrito; mudar o dashboard principal

**Nunca:**
- Dado real (valores, nomes de ativos da carteira, itemId) em código, spec de teste, commit,
  issue, PR ou screenshot do PR. O repositório é público — screenshot só com dados fictícios.
- Divergir da seção "Contrato de API". Se algo dela parecer errado ou faltar, pare e reporte.

## Contrato de API

> Esta seção é idêntica na spec do `aque-web`. Qualquer divergência é bug de spec — pare e
> reporte, não "ajuste" de um lado só.

Todas as rotas abaixo exigem JWT (como o resto de `/assets`; sem token → 403). Prefixo `/api` vem do
context-path. Datas `YYYY-MM-DD`; data-hora ISO-8601 local (`2026-01-31T07:00:05`), como o
resto da API. Valores monetários são números JSON.

### `Asset` (resposta de `GET /assets`, `POST /assets`, `PUT /assets/{id}`)

```json
{
  "id": "uuid",
  "name": "string",
  "type": "RENDA_FIXA | ACAO | FUNDO | CRIPTO | IMOVEL | OUTRO | CONTA",
  "currentValue": 1234.56,
  "source": "MANUAL | PLUGGY",
  "institution": "string | null",
  "subtype": "string | null",
  "quantity": 10.5,
  "purchaseDate": "2026-01-31 | null",
  "valueDate": "2026-01-31 | null",
  "person": { "id": "uuid", "name": "string" } | null
}
```

- `externalCode` **deixa de existir**.
- `quantity` pode ser `null`. Em ativo `MANUAL`: `institution`, `subtype`, `quantity`,
  `purchaseDate` e `valueDate` são `null`.
- `pluggy_item_id` é interno e **não** é exposto.

### `AssetRequest` (corpo de `POST /assets` e `PUT /assets/{id}`) — inalterado

```json
{ "name": "string", "type": "<AssetType, inclui CONTA>", "currentValue": 0, "personId": "uuid | null" }
```

Cria/edita sempre `source=MANUAL`.

### `PUT /assets/{id}` e `DELETE /assets/{id}` em ativo `PLUGGY`

`409` com o corpo de erro padrão (`{ "status": 409, "message": "...", "timestamp": "..." }`):
- PUT: `"Ativo sincronizado pela Pluggy não pode ser editado"`
- DELETE: `"Ativo sincronizado pela Pluggy não pode ser excluído"`

### `POST /assets/sync` → `200`

```json
{
  "syncedAt": "2026-01-31T07:00:05",
  "connections": [
    {
      "institution": "string",
      "status": "SUCCESS | FAILED",
      "imported": 6,
      "totalValue": 1234.56,
      "ignored": [
        { "name": "string", "reason": "WITHDRAWN | ZERO_BALANCE | STALE | CREDIT_ACCOUNT" }
      ],
      "error": "string | null"
    }
  ]
}
```

- Uma entrada por conexão configurada, na ordem da configuração.
- `status=FAILED` ⇒ `imported=0`, `totalValue=0`, `ignored=[]`, `error` = código curto
  (o `code` devolvido pela Pluggy, ex. `USER_AUTHORIZATION_EXPIRED`, `CLIENT_SECRET_EXPIRED`;
  ou `PERSON_NOT_FOUND`, `PLUGGY_UNAVAILABLE` para falha de rede/5xx/resposta inválida).
- `status=SUCCESS` ⇒ `error=null`; `totalValue` = soma de `currentValue` gravados naquela
  conexão.
- Erros:
  - `409` `"Integração com a Pluggy não configurada"` — sem client id, secret ou conexões.
  - `409` `"Sincronização já em andamento"` — outra sincronização (job ou manual) rodando.

### `GET /assets/connections` → `200`

```json
[
  {
    "institution": "string",
    "lastAttemptAt": "2026-01-31T07:00:05 | null",
    "lastSuccessAt": "2026-01-31T07:00:05 | null",
    "lastError": "string | null"
  }
]
```

- Uma entrada por conexão **configurada** (mesma ordem do sync); conexão nunca sincronizada
  vem com os três campos `null`. Sem configuração → `[]` (não é erro).
- `lastError` é limpo (`null`) quando a tentativa seguinte dá certo.

### Removido

- `POST /assets/import` (multipart) — deixa de existir (404).

## Abordagem

Ler antes: `CLAUDE.md`, `.claude/rules/` e `.agents/skills/angular-developer/` deste repo.
Standalone components, Signals, Signal Forms, classes `.ledger-*`/`.btn-*` existentes —
sem lib nova.

### `core/models/index.ts`

- `AssetType` ganha `'CONTA'`. Novo `AssetSource = 'MANUAL' | 'PLUGGY'`.
- `Asset` segue o contrato: remove `externalCode`; adiciona `source`, `institution`,
  `subtype`, `quantity`, `purchaseDate`, `valueDate` (tipos e nulabilidade do contrato).
- Remove `AssetImportError`, `AssetImportSheetSummary`, `AssetImportResult`.
- Novos: `IgnoredReason`, `IgnoredPosition`, `ConnectionSyncResult` (`status: 'SUCCESS' |
  'FAILED'`), `AssetSyncResult`, `PluggyConnectionStatus` — nomes de campo exatamente os do
  contrato.

### `core/services/asset.service.ts`

- Remove `importXlsx`.
- `sync(): Observable<AssetSyncResult>` → `POST /api/assets/sync` (sem corpo).
- `getConnections(): Observable<PluggyConnectionStatus[]>` → `GET /api/assets/connections`.

### `features/assets/assets.component.ts` / `.html`

Remover (tudo que só o import usa):
- `importing`, `importResult`, `RECONCILIATION_ROW`, `realErrors`, `reconciliationWarnings`,
  `missingAssets`, `divergingSheets`, `informationalErrors`, `onFileSelected`,
  `dismissImportResult`, o trecho de `delete` que mexe em `importResult.missing`.
- No HTML: `<input type="file">`, botão "Importar posição B3", o bloco inteiro de resultado do
  import, e a menção à B3 no estado vazio (novo texto: "Cadastre ativos manualmente ou
  sincronize com a Pluggy.").

Adicionar:
- **Botão "Sincronizar agora"** no lugar do "Importar posição B3" (`btn-primary`). Signal
  `syncing`; enquanto true o botão mostra "Sincronizando..." e fica desabilitado.
  Sucesso (200) → guarda `syncResult`, recarrega ativos, patrimônio total e conexões.
  Erro HTTP → o componente não cria toast próprio: o `errorInterceptor` global já mostra o
  toast com o `message` do corpo (os 409 do contrato já vêm prontos em português) ou, sem
  `message`, o texto padrão dele; o componente só reabilita o botão.
- **Bloco de resultado** (reaproveitar o layout de cartão do bloco de import removido; um
  dismiss "✕" pro conjunto): uma linha por conexão —
  - `SUCCESS`: `"<institution>: <imported> ativo(s) · <totalValue | brlCurrency>"`; se houver
    `ignored`, lista `"<name> — <rótulo do motivo>"`.
  - `FAILED`: `"<institution>: falhou — <rótulo do erro>"` com a cor de erro existente
    (`--color-ledger-negative`).
- **Estado das conexões** no cabeçalho (abaixo do subtítulo), carregado em `ngOnInit` via
  `getConnections()`: uma entrada por conexão —
  `"<institution> · atualizado <lastSuccessAt dd/MM HH:mm>"` ou `"<institution> · nunca
  sincronizado"`; se `lastError` não for nulo, acrescenta o rótulo do erro em cor de erro.
  Lista vazia → texto `"Pluggy não configurada"` (o botão continua visível; o backend
  responde 409 com a explicação).
- **Rótulos** — constantes nomeadas no componente (não strings soltas no template):
  - Motivo: `WITHDRAWN` "resgatado", `ZERO_BALANCE` "saldo zerado", `STALE` "valor
    desatualizado há mais de 30 dias", `CREDIT_ACCOUNT` "cartão de crédito".
  - Erro: `USER_AUTHORIZATION_EXPIRED` "autorização do banco expirou — renove no Pluggy
    Passport", `CLIENT_SECRET_EXPIRED` "chave da Pluggy expirou — gere outra no Passport",
    `PERSON_NOT_FOUND` "pessoa configurada não existe", `PLUGGY_UNAVAILABLE` "Pluggy
    indisponível"; qualquer outro código → o próprio código.
- **Tipo `CONTA`** com rótulo "Conta" em `assetTypes` (aparece no formulário, no gráfico de
  composição e no relatório — `allocationByType` só agrupa tipos que estão em `assetTypes`).
- **Tabela** (modos Dashboard e Relatório): coluna "Instituição" (`institution ?? '—'`) e
  coluna "Compra" (`purchaseDate` em `dd/MM/yyyy` ou `'—'`). Ajustar o
  `grid-template-columns` correspondente.
- **Só-leitura:** em ativo `source === 'PLUGGY'` os botões Editar e Excluir não são
  renderizados (nos dois modos). Ativo `MANUAL` continua editável/excluível como hoje.

### Testes (TDD — Karma + Jasmine, `HttpTestingController`, nomes `'deve ... quando ...'`)

`asset.service.spec.ts` e `assets.component.spec.ts`, com dados fictícios. O backend não
precisa estar pronto: os testes simulam as respostas do contrato.

## Critério de aceite

Remoção da B3
- [x] 1. Não existe mais `importXlsx`, `AssetImport*`, `externalCode`, `RECONCILIATION_ROW`
  nem `input[type=file]` em `src/`; a tela não menciona "B3".

Serviço
- [x] 2. `sync()` faz `POST /api/assets/sync` sem corpo; `getConnections()` faz
  `GET /api/assets/connections` (testado com `HttpTestingController`).

Sincronização na tela
- [x] 3. Clicar "Sincronizar agora" chama `sync()`; durante a requisição o botão mostra
  "Sincronizando..." e fica desabilitado.
- [x] 4. Após 200: recarrega ativos, patrimônio total e conexões, e mostra o bloco de
  resultado.
- [x] 5. Conexão `SUCCESS` mostra instituição, quantidade e total; cada ignorado aparece com o
  rótulo do motivo.
- [x] 6. Conexão `FAILED` mostra o rótulo do erro; código desconhecido aparece cru.
- [x] 7. Erro em `POST /assets/sync` (409 ou outro) mostra exatamente um toast, o do
  `errorInterceptor` global, com o `message` do backend (ou o texto padrão do interceptor
  quando não há `message`), e nenhum bloco de resultado; o botão volta a ficar habilitado.
- [x] 8. O "✕" fecha o bloco de resultado.

Estado das conexões
- [x] 9. Cada conexão aparece com "atualizado dd/MM HH:mm" ou "nunca sincronizado";
  `lastError` aparece com o rótulo do erro.
- [x] 10. Lista vazia mostra "Pluggy não configurada".

Ativos
- [x] 11. Ativo `PLUGGY` não tem botões Editar/Excluir (Dashboard e Relatório); ativo
  `MANUAL` tem.
- [x] 12. Colunas "Instituição" e "Compra" exibem os valores ou "—".
- [x] 13. `CONTA` aparece como "Conta" no formulário, no gráfico de composição e no relatório.

Geral
- [x] 14. Todos os testes passam (`ng test` sem watch) e o build compila (`ng build`).
- [x] 15. PR com screenshot da tela usando dados fictícios.
