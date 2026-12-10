<p align="center">
  <img src="docs/images/banner-balcao.jpg" alt="Balcão — Central de Chamados & Harness de Engenharia para Legado" width="100%" />
</p>

<h1 align="center">Balcão — Central de Chamados &amp; Harness de Engenharia</h1>

<p align="center">
  <strong>Central de chamados com triagem automática em segundo plano, isolada por worktree em um comando e blindada por 12 gates arquiteturais (G1–G12).</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-22%2B%20LTS-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 22+" />
  <img src="https://img.shields.io/badge/Express%20%2B%20Prisma-API%20%2B%20Worker-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Express + Prisma" />
  <img src="https://img.shields.io/badge/React%20%2B%20Vite-Front--end-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React + Vite" />
  <img src="https://img.shields.io/badge/PostgreSQL-16%20Isolado-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Quality%20Gates-G1%E2%80%93G12%20(19%2F19)-22C55E?style=flat-square" alt="Quality Gates G1-G12" />
  <img src="https://img.shields.io/badge/Multi--Worktree-Paralelo-F97316?style=flat-square" alt="Multi-Worktree" />
</p>

<p align="center">
  <a href="#visão-geral-e-estrutura">Estrutura</a> •
  <a href="#arquitetura-em-camadas-e-gates-g1g12">Arquitetura &amp; Gates</a> •
  <a href="#isolamento-multi-worktree">Multi-Worktree</a> •
  <a href="#como-rodar">Como rodar</a> •
  <a href="#contas-da-seed">Contas da seed</a> •
  <a href="#fluxo-de-chamados-e-evolução-do-harness">Fluxo &amp; Incidentes</a> •
  <a href="#decisões">Decisões</a>
</p>

---

## Visão geral e estrutura

O **Balcão** é uma central de chamados para abertura, triagem automática em segundo plano, atendimento e acompanhamento de estatísticas — reestruturada com um **harness de engenharia** que permite subir múltiplas cópias isoladas em paralelo e impede desvios arquiteturais, código morto, tipagem fraca ou supressões silenciosas.

| Diretório | Papel |
|---|---|
| [`api/`](api/) | API em Express + Prisma e worker separado de triagem (`api/src/jobs/triage-worker.ts`). |
| [`web/`](web/) | Front-end em React + Vite desacoplado da API (`web/src/domain/ticket.ts`). |
| [`blackbox/`](blackbox/) | Testes caixa-preta da API (comportamento funcional preservado). |
| [`scripts/`](scripts/) | Automação de subida (`up.sh`), descida (`down.sh`), isolamento por worktree e runner dos gates (`gates.mjs`). |
| [`docs/`](docs/) | Arquitetura e especificação dos gates ([`arquitetura-e-gates.md`](docs/arquitetura-e-gates.md)), registro de incidentes ([`incidentes.md`](docs/incidentes.md)) e violações das regras próprias ([`violacoes-proprias/`](docs/violacoes-proprias/)). |

> [!TIP]
> Para referência enxuta de entrada rápida (≤ 60 linhas), consulte [`AGENTS.md`](AGENTS.md) na raiz do repositório.

---

## Arquitetura em camadas e gates (G1–G12)

Todas as fronteiras entre camadas da API e do front-end são verificadas automaticamente por `npm run gates`, com **19/19 violações barradas** no `kit-gates/` e **sentinelas anti-cegueira** ativas a cada execução:

<p align="center">
  <img src="docs/images/arquitetura-camadas-gates.svg" alt="Arquitetura em camadas do Balcão e barreiras dos gates G1 a G12" width="100%" />
</p>

---

## Isolamento multi-worktree

Cada clone ou worktree ganha um identificador determinístico (`balcao_<hash>`), três portas livres próprias, Postgres exclusivo em Docker Compose, diretório de uploads local e *process groups* registrados em `.balcao/runtime.json`:

<p align="center">
  <img src="docs/images/isolamento-worktrees.svg" alt="Isolamento paralelo entre worktrees com npm run up e npm run down" width="100%" />
</p>

---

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

- **`API`**: endereço HTTP da API desta cópia (ex.: `http://localhost:<porta>`)
- **`Front`**: endereço HTTP do Vite desta cópia (ex.: `http://localhost:<porta>`)
- **`Banco`**: string de conexão PostgreSQL exclusiva da cópia
- **`Anexos`**: diretório local exclusivo onde os anexos desta cópia são salvos

> [!NOTE]
> Rodar `npm run up` novamente com a cópia já no ar não duplica dados nem falha. Por padrão, a triagem roda em modo fake (`AI_MODE=fake`), sem necessidade de chave da OpenAI.

---

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| **admin** | `admin@balcao.dev` | `Admin@123` |
| **atendente** | `agente@balcao.dev` | `Agente@123` |
| **cliente** | `cliente@balcao.dev` | `Cliente@123` |

---

## Gates

O comando `npm run gates` executa todas as verificações sem interromper na primeira falha e termina com uma linha por violação (`<ID> <arquivo>`, incluindo o nome da dependência quando aplicável, ex.: `G10 web/package.json dayjs`). Sai com código `1` se qualquer regra falhar. O hook `.githooks/pre-commit` roda G1 e G2 antes de cada commit (`node scripts/gates.mjs --only=G1,G2`); dá para rodar só algumas regras com `--only`, ex.: `node scripts/gates.mjs --only=G5,G7`.

| Regra | Invariante | Ferramenta |
|---|---|---|
| **G1** | Zero erro de tipo em `api/` e `web/` | TypeScript (`tsc --noEmit` com `api/tsconfig.json` e `web/tsconfig.json`) |
| **G2** | Zero erro/warning de lint em `api/` e `web/` (inclui variáveis/imports sem uso e `any`) | ESLint (`eslint.config.mjs`, `--no-inline-config --max-warnings 0`) |
| **G3** | Testes unitários da API (`api/src/**/*.test.ts`) passam | Vitest |
| **G4** | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | `dependency-cruiser` |
| **G5** | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` (inclui apelido, `import`/`require` de `process` e `globalThis.process`) | ESLint (`eslint.env.config.mjs`: seletores de AST + plugin `scripts/gates/eslint-plugin-g5.mjs`, que usa o escopo) |
| **G6** | `api/src/services/` não importa `express`, `multer` nem `api/src/http/` (inclui `import type`) | `dependency-cruiser` |
| **G7** | `openai` importado apenas em `api/src/integrations/` (vale para `api/` e `web/`) | `dependency-cruiser` |
| **G8** | `web/` não importa arquivos de `api/` (inclui `import type`) | `dependency-cruiser` |
| **G9** | Sem imports circulares em `api/src/` e `web/src/` | `dependency-cruiser` |
| **G10** | Sem arquivo, export (valor ou tipo) ou dependência sem uso em `api/` e `web/` | Knip |
| **G11** *(própria)* | Proibido comentário de supressão (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`) em `api/src/` e `web/src/` | `scripts/gates/check-custom-rules.mjs` |
| **G12** *(própria)* | Proibidos endereços/portas fixos locais (`localhost`/`127.0.0.1` nas portas `4000`, `5173`, `5432`) e `/tmp/balcao` fora de `*/src/config/` e `*.test.ts` | `scripts/gates/check-custom-rules.mjs` |

### Motivação e teste das regras próprias

- **G11 (`eslint-disable` / `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck`)**: impede que alterações futuras escondam erros de tipo ou lint com comentários de supressão em vez de corrigir o código.
- **G12 (endereços, portas fixas e `/tmp/balcao` hardcoded)**: evita que o código volte a assumir uma única cópia na máquina, quebrando a execução paralela de worktrees.

Os exemplos de violação ficam em `docs/violacoes-proprias/`, no mesmo formato do `kit-gates/` (um `manifesto` e o arquivo `.modelo`, que nenhuma ferramenta analisa enquanto tiver essa extensão). Para aplicar, copie o `.modelo` para o caminho indicado sem a extensão, rode os gates e apague a cópia:

```bash
# Testar G11
cp docs/violacoes-proprias/G11-supressao/arquivos/api/src/services/exemplo-supressao.ts.modelo api/src/services/exemplo-supressao.ts
npm run gates   # sai com 1 e lista G11 api/src/services/exemplo-supressao.ts
rm -f api/src/services/exemplo-supressao.ts

# Testar G12
cp docs/violacoes-proprias/G12-endereco-fixo/arquivos/web/src/exemplo-url-fixa.ts.modelo web/src/exemplo-url-fixa.ts
npm run gates   # sai com 1 e lista G12 web/src/exemplo-url-fixa.ts
rm -f web/src/exemplo-url-fixa.ts
```

Nas duas rodadas a lista também traz `G10` para o mesmo arquivo, porque o exemplo não é importado por ninguém; isso mostra que o comando roda todas as verificações antes de sair.

### Validar os próprios gates

- **Kit do repositório base:** `bash kit-gates/verificar.sh . "npm run gates"` (exige `git status` limpo). O resultado esperado é **19/19 barradas**; rode de novo sempre que mexer em `.dependency-cruiser.cjs`, `eslint*.mjs`, `knip.json` ou `scripts/gates*`.
- **Sentinelas:** a cada rodada, `scripts/gates.mjs` confere se o grafo do `dependency-cruiser` enxerga os imports que o código já faz de `@prisma/client` (em `repositories/`), `express` (em `http/`) e `openai` (em `integrations/`). Se alguma opção da configuração cegar G4, G6 ou G7, o gate falha com `G4 .dependency-cruiser.cjs @prisma/client`, `G6 .dependency-cruiser.cjs express` ou `G7 .dependency-cruiser.cjs openai` (ver incidente 4).

---

## Fluxo de chamados e evolução do harness

O diagrama abaixo resume o fluxo ponta a ponta da aplicação e os **6 incidentes reais** encontrados durante a construção do harness que viraram blindagens permanentes:

<p align="center">
  <img src="docs/images/ciclo-chamados-e-incidentes.svg" alt="Fluxo funcional da central de chamados e 6 incidentes que evoluíram o harness" width="100%" />
</p>

Consulte os detalhes completos em [`docs/incidentes.md`](docs/incidentes.md) e [`docs/arquitetura-e-gates.md`](docs/arquitetura-e-gates.md).

---

## Decisões

- **Isolamento entre cópias:** `scripts/lib/env-utils.mjs` calcula um identificador determinístico por caminho canônico da worktree (`balcao_<hash>`), aloca três portas livres distintas para Postgres, API e Vite, define `UPLOAD_DIR` dentro de `.balcao/uploads/` e sobe o Postgres em um projeto Docker Compose exclusivo (`COMPOSE_PROJECT=balcao_<hash>`). Cada processo (`api`, `worker`, `vite`) roda em um *process group* próprio registrado em `.balcao/runtime.json`, permitindo que `npm run down` encerre apenas a cópia atual. Numa segunda subida, as portas e os processos que ainda estão no ar são reaproveitados; se uma porta precisou mudar, só os processos que dependem dela são reiniciados.
- **Subida confiável:** `scripts/up.sh` gera `api/.env` e `web/.env.local` a cada subida, instala dependências com `npm ci` quando falta `node_modules` ou o `package-lock.json` mudou e espera o Postgres por TCP (`pg_isready -h 127.0.0.1`), porque num volume novo a imagem sobe antes um servidor temporário só no socket (ver incidente 6).
- **Correção das violações existentes:**
  - **G2 / G10:** removidos todos os `any` explícitos, variáveis não usadas, dependências mortas (`lodash`, `axios`), código morto (`api/src/utils/legacy-sla.ts`, `calculateSlaDeadline`, `formatCurrency`) e exports internos desnecessários.
  - **G4 / G6 / G7:** criado `AppError` em `api/src/domain/errors.ts`, `UploadedFile` em `api/src/domain/ticket.ts`, `health-repository.ts`, `health-service.ts`, `stats-service.ts` e `getStats()` no `ticket-repository.ts`; movida a sugestão de resposta para `TicketService` usando `ai-client.ts`; `createApp` e `create*Router` recebem serviços por injeção montados em `api/src/main.ts`.
  - **G5 / G12:** centralizadas as variáveis de ambiente em `api/src/config/env.ts` (com Zod e `CORS_ORIGINS` dinâmico) e `web/src/config/env.ts`; o resto do código recebe os valores já lidos.
  - **G8:** criados tipos de domínio próprios no front em `web/src/domain/ticket.ts`, eliminando imports de `api/`.
  - **G9:** movido `formatTicketRef` para `api/src/domain/ticket.ts`, quebrando o ciclo entre `ticket-service.ts` e `notification-service.ts`.
  - **Seed idempotente:** `api/prisma/seed.ts` passou a usar `upsert` para usuários e verificação prévia para os chamados iniciais.
- **Gates que não cegam em silêncio:** as regras foram testadas com o `kit-gates/` e com violações escritas de outros jeitos (apelidos, `import type`, `require`, import dinâmico, reexportação, `.tsx`, arquivos de teste, dependência nova em `package.json`). Isso levou ao plugin da G5, à G7 valendo também para o `web/` e às sentinelas do `dependency-cruiser` (incidentes 4 e 5).
- **Documentação:** `AGENTS.md` foi criado na raiz com no máximo 60 linhas como índice enxuto (comandos reais, contas da seed, regras de camada e links para `README.md`, `docs/arquitetura-e-gates.md` e `docs/incidentes.md`). O arquivo de instruções antigo, que continha caminhos e comandos inexistentes, foi substituído por um ponteiro direto para `AGENTS.md`. O registro de incidentes alimenta o `AGENTS.md`: depois do incidente 4, por exemplo, ele passou a mandar rodar o kit até 19/19 depois de qualquer mudança em configuração de gate.

## Registro de incidentes

Consulte [`docs/incidentes.md`](docs/incidentes.md).
