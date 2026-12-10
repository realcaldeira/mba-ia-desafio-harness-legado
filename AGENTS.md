# AGENTS.md

Porta de entrada do repositório **Balcão**. Leia antes de editar código.

## Comandos principais

- Subir ambiente isolado (Postgres, migrations, seed, API, worker, front e hook Git): `npm run up`
- Derrubar apenas esta cópia: `npm run down`
- Rodar todos os gates (G1–G12): `npm run gates` (lista final: uma linha `<ID> <arquivo>` por violação)
- Testes unitários da API: `npm --prefix api test`
- Validar os gates com violações plantadas (exige `git status` limpo): `bash kit-gates/verificar.sh . "npm run gates"`
- Mexeu em `.dependency-cruiser.cjs`, `eslint.config.mjs`, `eslint.env.config.mjs`, `knip.json`, `scripts/gates.mjs` ou `scripts/gates/`? Commite e rode o kit acima: tem que dar 19/19. Uma opção errada desliga regra sem aviso.

## Contas da seed (`AI_MODE=fake` por padrão)

- Admin: `admin@balcao.dev` / `Admin@123`
- Atendente: `agente@balcao.dev` / `Agente@123`
- Cliente: `cliente@balcao.dev` / `Cliente@123`

## Regras de camada e invariantes

- **G1 / G2**: zero erro de tipo (`tsc` com `api/tsconfig.json` e `web/tsconfig.json`) e zero erro/warning de lint (`eslint` em `api/` e `web/`, sem `any` nem variável/import sem uso).
- **G3**: testes unitários em `api/src/**/*.test.ts` devem passar.
- **G4**: `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/`.
- **G5**: `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/`. Apelido (`const p = process`), `import`/`require` de `process` e `globalThis.process` também contam. Fora dessas pastas, use os valores já lidos em `api/src/config/env.ts` ou `web/src/config/env.ts`.
- **G6**: `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (inclusive `import type`).
- **G7**: `openai` só é importado em `api/src/integrations/` (nem no resto da `api/`, nem no `web/`).
- **G8**: `web/` não importa arquivos de `api/` (inclusive `import type`).
- **G9**: sem imports circulares em `api/src/` e `web/src/`.
- **G10**: sem arquivo, export (valor ou tipo) ou dependência sem uso em `api/` e `web/`.
- **G11**: proibido comentário de supressão (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) em `api/src/` e `web/src/`.
- **G12**: proibidos `localhost`/`127.0.0.1` nas portas 4000, 5173 e 5432 e o texto `/tmp/balcao` em `api/src/` e `web/src/`, salvo em `api/src/config/`, `web/src/config/` e arquivos de teste (`.test.ts`).
- Exemplos versionados das regras próprias (G11, G12): `docs/violacoes-proprias/`; como aplicar está no `README.md`, seção Gates.
- Hook `.githooks/pre-commit` (ativado por `npm run up`) bloqueia commits com falha em G1 ou G2.

## Pastas e entradas fixas

Não renomear nem mover: `api/src/main.ts`, `api/src/config/`, `api/src/domain/`, `api/src/http/`, `api/src/services/`, `api/src/repositories/`, `api/src/integrations/`, `api/src/jobs/triage-worker.ts`, `web/src/`, `web/src/main.tsx` e `api/src/**/*.test.ts`.

## Onde está o detalhe

- Setup para humanos, isolamento de worktrees e decisões: `README.md`
- Arquitetura detalhada e especificação dos gates G1–G12: `docs/arquitetura-e-gates.md`
- Registro de incidentes e evolução do harness: `docs/incidentes.md`
