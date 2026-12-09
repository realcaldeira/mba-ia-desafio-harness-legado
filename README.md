# Balcão

Central de chamados para abertura, triagem automática em segundo plano, atendimento e acompanhamento de estatísticas.

- `api/`: API em Express + Prisma e worker de triagem.
- `web/`: front-end em React + Vite.
- `blackbox/`: testes caixa-preta da API.
- `scripts/`: automação de subida, descida e gates.

## Como rodar

### Pré-requisitos

- Node.js 22+ (LTS) e npm
- Docker com `docker compose`
- Git

### Comandos

| Ação | Comando |
|---|---|
| Subir ambiente completo da cópia atual | `npm run up` |
| Derrubar apenas a cópia atual | `npm run down` |
| Rodar todos os gates (G1–G12) | `npm run gates` |

Ao rodar `npm run up` em um clone limpo ou worktree, o script instala dependências com `npm ci`, ativa o hook `.githooks/pre-commit`, sobe um Postgres exclusivo em container, aplica migrations e seed idempotente, inicia API, worker e front e informa na saída:

- `API`: endereço HTTP da API desta cópia (ex.: `http://localhost:<porta>`)
- `Front`: endereço HTTP do Vite desta cópia (ex.: `http://localhost:<porta>`)
- `Banco`: string de conexão PostgreSQL exclusiva da cópia
- `Anexos`: diretório local exclusivo onde os anexos desta cópia são salvos

Rodar `npm run up` novamente com a cópia já no ar não duplica dados nem falha. Por padrão, a triagem roda em modo fake (`AI_MODE=fake`), sem necessidade de chave da OpenAI.

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | `admin@balcao.dev` | `Admin@123` |
| atendente | `agente@balcao.dev` | `Agente@123` |
| cliente | `cliente@balcao.dev` | `Cliente@123` |

## Gates

O comando `npm run gates` executa todas as verificações sem interromper na primeira falha e termina com uma linha por violação (`<ID> <arquivo>`, incluindo o nome da dependência quando aplicável). O hook `.githooks/pre-commit` roda G1 e G2 antes de cada commit.

| Regra | Invariante | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | TypeScript (`tsc --noEmit`) |
| G2 | Zero erro/warning de lint (inclui variáveis/imports sem uso e `any`) | ESLint (`eslint.config.mjs`) |
| G3 | Testes unitários da API (`api/src/**/*.test.ts`) passam | Vitest |
| G4 | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | `dependency-cruiser` |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint AST (`eslint.env.config.mjs`) |
| G6 | `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (inclui `import type`) | `dependency-cruiser` |
| G7 | `openai` importado apenas em `api/src/integrations/` | `dependency-cruiser` |
| G8 | `web/` não importa arquivos de `api/` (inclui `import type`) | `dependency-cruiser` |
| G9 | Sem imports circulares em `api/src/` e `web/src/` | `dependency-cruiser` |
| G10 | Sem arquivo, export (valor ou tipo) ou dependência sem uso em `api/` e `web/` | Knip |
| G11 *(própria)* | Proibido comentário de supressão (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) em `api/src/` e `web/src/` | `scripts/gates/check-custom-rules.mjs` |
| G12 *(própria)* | Proibidos endereços/portas fixos locais (`localhost`/`127.0.0.1` nas portas `4000`, `5173`, `5432`) e `/tmp/balcao` fora de `*/src/config/` e `*.test.ts` | `scripts/gates/check-custom-rules.mjs` |

### Motivação e teste das regras próprias

- **G11 (`eslint-disable` / `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck`)**: impede que alterações futuras escondam erros de tipo ou lint com comentários de supressão em vez de corrigir o código.
- **G12 (endereços, portas fixas e `/tmp/balcao` hardcoded)**: evita que o código volte a assumir uma única cópia na máquina, quebrando a execução paralela de worktrees.

Para aplicar e testar os exemplos versionados (com `git status` limpo):

```bash
# Testar G11
cp docs/violacoes-proprias/G11-supressao/arquivos/api/src/services/exemplo-supressao.ts.modelo api/src/services/exemplo-supressao.ts
npm run gates   # deve falhar listando G11 api/src/services/exemplo-supressao.ts
rm -f api/src/services/exemplo-supressao.ts

# Testar G12
cp docs/violacoes-proprias/G12-endereco-fixo/arquivos/web/src/exemplo-url-fixa.ts.modelo web/src/exemplo-url-fixa.ts
npm run gates   # deve falhar listando G12 web/src/exemplo-url-fixa.ts
rm -f web/src/exemplo-url-fixa.ts
```

Também é possível rodar a suíte oficial de validação dos gates com `bash kit-gates/verificar.sh . "npm run gates"`.

## Decisões

- **Isolamento entre cópias**: `scripts/lib/env-utils.mjs` calcula um identificador determinístico por caminho canônico da worktree (`balcao_<hash>`), aloca três portas livres distintas para Postgres, API e Vite, define `UPLOAD_DIR` dentro de `.balcao/uploads/` e sobe o Postgres em um projeto Docker Compose exclusivo (`COMPOSE_PROJECT=balcao_<hash>`). Cada processo (`api`, `worker`, `vite`) roda em um *process group* próprio registrado em `.balcao/runtime.json`, permitindo que `npm run down` encerre apenas a cópia atual.
- **Correção das violações existentes**:
  - **G2 / G10**: removidos todos os `any` explícitos, variáveis não usadas, dependências mortas (`lodash`, `axios`), código morto (`api/src/utils/legacy-sla.ts`, `calculateSlaDeadline`, `formatCurrency`) e exports internos desnecessários.
  - **G4 / G6 / G7**: criado `AppError` em `api/src/domain/errors.ts`, `UploadedFile` em `api/src/domain/ticket.ts`, `health-repository.ts`, `health-service.ts`, `stats-service.ts` e `getStats()` no `ticket-repository.ts`; movida a sugestão de resposta para `TicketService` usando `ai-client.ts`; `createApp` e `create*Router` recebem serviços por injeção montados em `api/src/main.ts`.
  - **G5 / G12**: centralizadas as variáveis de ambiente em `api/src/config/env.ts` (com Zod e `CORS_ORIGINS` dinâmico) e `web/src/config/env.ts`.
  - **G8**: criados tipos de domínio próprios no front em `web/src/domain/ticket.ts`, eliminando imports de `api/`.
  - **G9**: movido `formatTicketRef` para `api/src/domain/ticket.ts`, quebrando o ciclo entre `ticket-service.ts` e `notification-service.ts`.
  - **Seed idempotente**: `api/prisma/seed.ts` passou a usar `upsert` para usuários e verificação prévia para os chamados iniciais.
- **Documentação**: `AGENTS.md` foi criado na raiz com no máximo 60 linhas como índice enxuto (comandos reais, contas da seed, regras de camada e links para `README.md`, `docs/arquitetura-e-gates.md` e `docs/incidentes.md`). O `CLAUDE.md` antigo, que continha caminhos e comandos inexistentes, foi substituído por um ponteiro direto para `AGENTS.md`.

## Registro de incidentes

Consulte [`docs/incidentes.md`](docs/incidentes.md).
