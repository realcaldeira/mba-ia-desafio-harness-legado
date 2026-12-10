# Arquitetura e Gates

## Camadas da API (`api/src/`)

- `config/`: leitura e validação de variáveis de ambiente via Zod (`env.ts`). Único ponto autorizado a ler `process.env`.
- `domain/`: tipos puros, constantes de domínio, utilitários puros (`formatTicketRef`) e erro de aplicação (`AppError`). Sem dependência de Express ou Prisma.
- `repositories/`: acesso ao banco via Prisma (`prisma.ts`, `user-repository.ts`, `ticket-repository.ts`, `reply-repository.ts`, `attachment-repository.ts`, `health-repository.ts`).
- `integrations/`: cliente de classificação e sugestão de resposta (`ai-client.ts`, modo `fake` padrão e modo `openai`). Único ponto autorizado a importar `openai`.
- `services/`: regras de negócio puras (`auth-service.ts`, `ticket-service.ts`, `attachment-service.ts`, `notification-service.ts`, `stats-service.ts`, `health-service.ts`). Recebem repositórios por injeção e lançam `AppError`.
- `http/`: app Express, middlewares, mapeamento de `AppError` para status HTTP e roteadores por recurso (`createApp` e `create*Router`). Recebem services por injeção a partir de `api/src/main.ts`.
- `jobs/triage-worker.ts`: processo separado para triagem periódica de chamados pendentes.

## Camadas do Front (`web/src/`)

- `config/`: leitura de `import.meta.env.VITE_API_URL` (`env.ts`).
- `domain/`: tipos de domínio do front (`ticket.ts`), desacoplados do código da `api/`.
- `api/`, `components/`, `pages/`, `utils/`: consumo da API e interface React + Vite.

## Especificação dos Gates (`npm run gates`)

O comando `npm run gates` executa `scripts/gates.mjs`, roda todas as verificações sem interromper na primeira falha e lista uma linha por violação (`<ID> <arquivo>` ou `G10 <workspace>/package.json <dependencia>`). Sai com código 1 se houver qualquer linha. `--only=G1,G2` roda só as regras pedidas (é o que o hook usa).

| ID | Regra | Ferramenta / Verificador |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc -p api/tsconfig.json --noEmit` e `tsc -p web/tsconfig.json --noEmit` |
| G2 | Lint sem erros/warnings em `api/` e `web/` (inclui não usados e `any` explícito) | ESLint (`eslint.config.mjs`, `--no-inline-config --max-warnings 0`) |
| G3 | Testes unitários (`api/src/**/*.test.ts`) passam | Vitest (`vitest run --reporter=json`) |
| G4 | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | `dependency-cruiser` (`.dependency-cruiser.cjs`) |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint (`eslint.env.config.mjs`): seletores de AST para a escrita direta e plugin `scripts/gates/eslint-plugin-g5.mjs`, que usa o escopo e só aceita `process.<nome>` / `import.meta.<nome>` com nome fixo diferente de `env` (apelido, argumento, desestruturação, chave calculada, `require`, `import`/`export` de `process` e `globalThis['process']` contam como violação). Única exclusão: as pastas `config/` |
| G6 | `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (inclui `import type`) | `dependency-cruiser` com `tsPreCompilationDeps: true` |
| G7 | `openai` importado apenas em `api/src/integrations/` (vale para `api/` e `web/`) | `dependency-cruiser` (`.dependency-cruiser.cjs`) |
| G8 | `web/` não importa arquivos de `api/` (inclui `import type`) | `dependency-cruiser` com `tsPreCompilationDeps: true` |
| G9 | Sem imports circulares em `api/src/` e `web/src/` | `dependency-cruiser` (`circular: true`) |
| G10 | Sem arquivos, exports (valor/tipo, inclusive membros de enum e de namespace) ou dependências sem uso | Knip (`knip.json`, saída JSON lida por `checkG10`) |
| G11 | Sem comentários de supressão (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) | Verificador próprio (`scripts/gates/check-custom-rules.mjs`) |
| G12 | Sem URLs/portas fixas locais nem `/tmp/balcao` fora de `*/src/config/` e `*.test.ts` | Verificador próprio (`scripts/gates/check-custom-rules.mjs`) |

## Como o harness confere a si mesmo

- O `dependency-cruiser` varre `api/src` e `web` sem `exclude`: o `exclude` tira os pacotes do grafo também como destino e desliga G4, G6 e G7 (incidente 4). O `doNotFollow: node_modules` basta para não entrar nas dependências.
- Sentinelas em `scripts/gates.mjs` (`checkSentinelas`): o grafo tem que mostrar os imports que o código já faz de `@prisma/client` em `api/src/repositories/`, de `express` em `api/src/http/` e de `openai` em `api/src/integrations/`. Se não mostrar, o gate falha com `G4 .dependency-cruiser.cjs @prisma/client`, `G6 .dependency-cruiser.cjs express` ou `G7 .dependency-cruiser.cjs openai`.
- Depois de qualquer mudança em `.dependency-cruiser.cjs`, `eslint*.mjs`, `knip.json` ou `scripts/gates*`, rode `bash kit-gates/verificar.sh . "npm run gates"` com o `git status` limpo e confira 19/19.

## Hook do Git

`scripts/up.sh` configura automaticamente `git config core.hooksPath .githooks`. O hook `.githooks/pre-commit` executa `node scripts/gates.mjs --only=G1,G2`, bloqueando qualquer commit com erro de tipo ou de lint.
