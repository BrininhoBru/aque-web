# Convenções do Projeto

> Este arquivo é a fonte da verdade para qualquer dev ou IA trabalhando neste repositório.
> Mantenha abaixo de 200 linhas — detalhes específicos ficam em `.claude/rules/` e `.claude/docs/`.

## Estrutura do repositório

SPA Angular puro — sem backend neste repo (o `aque-backend`, Spring Boot, é um repo irmão).

- `src/app/core/` — services de acesso a dados (um por recurso do backend), auth (`AuthService`,
  `authGuard`, `authInterceptor`), modelos/enums compartilhados
- `src/app/features/` — um diretório por rota (dashboard, transactions, categories, persons,
  recurring, split, assets, goals, login), standalone components
- `src/app/layout/` — chrome autenticado (`AppShellComponent`, sidebar, header)
- `src/app/shared/` — componentes/pipes/services genéricos e sem conhecimento de domínio
- `.claude/rules/` — convenções detalhadas por área (carregadas sob demanda)
- `.claude/docs/` — referência mais profunda de arquitetura, stack, testes, integrações e débitos
  técnicos (`ARCHITECTURE.md`, `STACK.md`, `TESTING.md`, `CONVENTIONS.md`, `CONCERNS.md`, etc.)
- `.claude/skills/` — fluxos reutilizáveis (`commit-msg`, `/gerar-pr`, `/security-review`)
- `.claude/agents/` — subagentes especializados (`code-reviewer`, `debugger`)
- `.agents/skills/angular-developer/` — referência de padrões Angular consumida por agentes de IA

## Comandos

- Instalar deps: `npm install`
- Dev server: `npm start` (proxy `/api` → `aque-backend` em `localhost:8080`, ver `proxy.conf.json`)
- Build: `npm run build`
- Testes: `npm test` (Karma + Jasmine, headless Chrome)
- Rodar um spec específico: `npx ng test --include='**/auth.service.spec.ts'`
- Typecheck (app + specs): `npm run typecheck`
- Checar formatação: `npm run format:check` (corrigir: `npx prettier --write "src/**/*.{ts,html}"`)

Não há `npm run lint` — não há ESLint configurado neste projeto; estilo é garantido só por
Prettier (config embutida no `package.json`, versão fixa) + TypeScript strict.

## Stack

- **Frontend**: Angular 21 (standalone components, Signals, Signal Forms), TypeScript 5.9 strict,
  RxJS, Tailwind CSS v4 (PostCSS), ApexCharts/`ng-apexcharts`
- **Testes**: Karma + Jasmine (`karma-coverage` instalado, sem threshold obrigatório)
- **CI/CD**: GitHub Actions (`.github/workflows/ci.yml`) em todo PR e push pra `main`/`dev`:
  `quality` (typecheck + prettier) ‖ `test` (Karma headless) → `build` da imagem Docker
  (`linux/amd64`; publicada no GHCR só no push na `main`, com a tag do SHA completo e o artefato
  `image-digest`) → `report` (comentário fixo no PR).
  Dependabot semanal (npm, actions, docker) mirando `dev`
- **Deploy**: Nginx servindo o build estático num homelab x86 atrás do Traefik, via Docker
  Compose. Automático por pull: o container `aque-deployer` do homelab vê a `main` nova, baixa o
  `image-digest` do run e implanta `<sha>@<digest>` em ~1 min, com rollback se o healthcheck falhar.
  Compose, scripts e runbook (logs, rollback manual) ficam em `aque-backend/deploy/README.md`. O
  web é implantado independente do backend: mudança de contrato precisa funcionar com a versão
  anterior do outro lado

## Regras gerais

- Nunca commitar direto na `main` ou na `dev` — sempre via PR. PR mira `dev`; `main` só
  se move via PR de release de `dev` pra `main`
- Todo PR precisa passar o CI (typecheck, prettier, testes, build da imagem) antes do merge —
  gaps restantes (ESLint, pre-commit, semantic-release) em `.claude/rules/standards.md`
- Mensagens de commit no padrão Conventional Commits (`feat:`, `fix:`, `chore:`...)
- Identificadores de código em inglês; comentários, testes e mensagens de commit em português —
  ver `.claude/rules/standards.md`
- Regras detalhadas de estilo, testes e segurança estão em `.claude/rules/` e carregam
  automaticamente conforme os arquivos que você tocar

## Fluxos comuns

- Revisão de segurança de um diff: `/security-review`
- Gerar descrição de PR a partir do git diff: `/gerar-pr`
- Gerar mensagem de commit (Conventional Commits, em português, com prefixo de ticket da branch
  quando houver): skill `commit-msg` — ativa automaticamente ao pedir para "fazer commit" ou
  "gerar mensagem de commit"
- Para revisão de código isolada (sem editar nada), delegue ao subagente `code-reviewer`
