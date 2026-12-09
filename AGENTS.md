# AGENTS.md

Porta de entrada do repositório **Balcão**. Leia antes de editar código.

## Comandos principais

- Subir ambiente isolado (Postgres, migrations, seed, API, worker, front e hook Git): `npm run up`
- Derrubar apenas esta cópia: `npm run down`
- Rodar todos os gates (G1–G12): `npm run gates`
- Testes unitários da API (`api/`): `npm test`
- Validar gates com violações plantadas: `bash kit-gates/verificar.sh . "npm run gates"`

## Contas da seed (`AI_MODE=fake` por padrão)

- Admin: `admin@balcao.dev` / `Admin@123`
- Atendente: `agente@balcao.dev` / `Agente@123`
- Cliente: `cliente@balcao.dev` / `Cliente@123`

## Regras de camada e invariantes

- **G1 / G2**: zero erro de tipo (`tsc`) e zero erro/warning de lint (`eslint`, sem `any` ou não usados) em `api/src/` e `web/src/`.
- **G3**: testes unitários em `api/src/**/*.test.ts` devem passar.
- **G4**: `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/`.
- **G5**: `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/`.
- **G6**: `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (inclusive `import type`).
- **G7**: `openai` só é importado em `api/src/integrations/`.
- **G8**: `web/` não importa arquivos de `api/` (inclusive `import type`).
- **G9**: sem imports circulares em `api/src/` e `web/src/`.
- **G10**: sem arquivo, export (valor ou tipo) ou dependência sem uso em `api/` e `web/`.
- **G11**: proibido comentário de supressão (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) em `api/src/` e `web/src/`.
- **G12**: proibidos endereços/portas locais fixos e `/tmp/balcao` fora de `*/src/config/` e `*.test.ts`.
- Hook `.githooks/pre-commit` (ativado por `npm run up`) bloqueia commits com falha em G1 ou G2.

## Pastas e entradas fixas

Não renomear nem mover: `api/src/main.ts`, `api/src/config/`, `api/src/domain/`, `api/src/http/`, `api/src/services/`, `api/src/repositories/`, `api/src/integrations/`, `api/src/jobs/triage-worker.ts`, `web/src/`, `web/src/main.tsx` e `api/src/**/*.test.ts`.

## Onde está o detalhe

- Setup para humanos, isolamento de worktrees e decisões: `README.md`
- Arquitetura detalhada e especificação dos gates G1–G12: `docs/arquitetura-e-gates.md`
- Registro de incidentes e evolução do harness: `docs/incidentes.md`
