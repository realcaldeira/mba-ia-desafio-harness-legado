# Registro de Incidentes

Registro real de falhas encontradas durante a construção e validação do harness e das mudanças aplicadas para evitar que se repitam.

## Incidente 1 — Rejeição de schema no `dependency-cruiser` e perda de arquivos sem uso no parser JSON do `knip`

- **O que aconteceu**: Na primeira execução de `npm run gates` contra o legado, `dependency-cruiser` abortou com `data/options/enhancedResolveOptions must NOT have additional properties` (devido à opção `modules` colocada dentro de `enhancedResolveOptions`) e `scripts/gates.mjs` não reportou o arquivo morto `api/src/utils/legacy-sla.ts` porque lia `report.files` enquanto o formato JSON do Knip 6 (6.54.0, a versão travada no `package-lock.json`) entrega arquivos sem uso dentro de `issue.files` em `report.issues`.
- **Mudança no harness**: Removida a chave inválida `modules` de `enhancedResolveOptions` em `.dependency-cruiser.cjs` e atualizado `checkG10()` em `scripts/gates.mjs` para coletar `issue.files` dentro de `report.issues`, garantindo que arquivos sem uso e violações arquiteturais (G4–G9) sejam sempre reportados.
- **Commit**: `e0715cb`

## Incidente 2 — Falsos positivos e alertas de configuração no `knip.json`

- **O que aconteceu**: Ao rodar o Knip no repositório, o escopo inicial incluía `blackbox/**`, arquivos de configuração da raiz e a entrada `prisma/**/*.ts` em `api`, gerando falsos positivos de arquivos sem uso na raiz e alertas de configuração (`Configuration hints`) no workspace `api`.
- **Mudança no harness**: Refinado o arquivo `knip.json` para declarar explicitamente o escopo da raiz (`scripts/**/*.mjs`, `eslint.env.config.mjs`) e deixar o workspace `api` usar a inferência padrão do seu `tsconfig.json` e dos plugins do Knip, eliminando ruído sem excluir nenhum arquivo de `api/src/` ou `web/src/`.
- **Commit**: `3f9adc6`

## Incidente 3 — Regra G11 não barrava `// eslint-disable-next-line` com espaço após `//`

- **O que aconteceu**: Ao testar os exemplos das regras próprias (`docs/violacoes-proprias/G11-supressao`), o arquivo com `// eslint-disable-next-line @typescript-eslint/no-unused-vars` foi acusado apenas pela G10 (arquivo sem uso) e passou pela G11 porque o regex inicial exigia `\b` imediatamente após `\/\/`, falhando quando havia espaço entre `//` e a diretiva.
- **Mudança no harness**: Alterada a verificação da regra G11 em `scripts/gates/check-custom-rules.mjs` para extrair todos os comentários de linha (`//...`) e bloco (`/*...*/`) antes de testar a presença dos tokens de supressão, passando a capturar qualquer variante com ou sem espaços e texto adicional no comentário.
- **Commit**: `544732e`

## Incidente 4 — `exclude` de `node_modules` no `dependency-cruiser` desligou G4, G6 e G7 sem aviso

- **O que aconteceu**: Ao trocar a varredura do `dependency-cruiser` de `web/src` para `web` em `scripts/gates.mjs` (para a G8 olhar também `web/vite.config.ts`), o agente acrescentou `options.exclude: { path: '(^|/)node_modules(/|$)' }` em `.dependency-cruiser.cjs`. O `exclude` não só deixa de varrer essas pastas: ele tira os módulos do grafo também como destino. Os imports de `@prisma/client` em `api/src/http/`, de `express`/`multer` em `api/src/services/` e de `openai` fora de `api/src/integrations/` sumiram do grafo. `npm run gates` continuou passando na `main`, mas `bash kit-gates/verificar.sh . "npm run gates"` caiu para 16/19 (`G04-a`, `G06-a` e `G07` saíram "sem o ID", acusados só pela G10).
- **Mudança no harness**: Removido o `exclude` (o `doNotFollow` já impede a varredura do `node_modules`). `scripts/gates.mjs` ganhou sentinelas (`checkSentinelas`): a cada rodada, confere se o grafo mostra os imports que o código já faz de `@prisma/client` (em `repositories/`), `express` (em `http/`) e `openai` (em `integrations/`); se algum sumir, o gate falha com `G4 .dependency-cruiser.cjs @prisma/client`, `G6 .dependency-cruiser.cjs express` ou `G7 .dependency-cruiser.cjs openai`. O `AGENTS.md` passou a exigir o kit em 19/19 depois de qualquer mudança em configuração de gate.
- **Commit**: `HASH_DA_CORRECAO`

## Incidente 5 — G5 só reconhecia a escrita direta de `process.env` e a G7 não olhava o front

- **O que aconteceu**: A G5 em `eslint.env.config.mjs` era uma lista de seletores para `process.env`, `process['env']`, `const { env } = process` e `import.meta.env`. Plantando violações diferentes das do `kit-gates/`, passaram sem G5: `globalThis.process.env`, `globalThis['process'].env`, `import { env } from 'node:process'`, `import processo from 'node:process'`, `import * as proc from 'process'`, `const p = process; p.env` e, no front, `const meta = import.meta; meta.env`. A G7 tinha `from: '^api/src/'`, então `import OpenAI from 'openai'` em `web/src/` saía só como G1 e G10.
- **Mudança no harness**: Novo plugin `scripts/gates/eslint-plugin-g5.mjs` (regras `g5/process-env` e `g5/import-meta-env`), carregado por `eslint.env.config.mjs`. Ele usa o escopo do ESLint e só aceita `process.<nome fixo diferente de env>` e `import.meta.<nome fixo diferente de env>`: apelido, argumento, desestruturação, chave calculada, `require`, `import`/`export` do módulo `process` e `globalThis['process']` contam como G5. A G7 em `.dependency-cruiser.cjs` passou a valer para `api/` e `web/` (`from: '^(api|web)/'`, só `api/src/integrations/` liberado).
- **Commit**: `HASH_DA_CORRECAO`

## Incidente 6 — Primeira subida de uma worktree falhava às vezes com "Postgres não ficou pronto a tempo"

- **O que aconteceu**: `scripts/up.sh` esperava o banco com `pg_isready` pelo socket Unix de dentro do container. Num volume novo, a imagem do Postgres sobe um servidor temporário só no socket para criar o banco, derruba e sobe o definitivo. A espera terminava no servidor temporário e a checagem seguinte caía no intervalo da reinicialização. A primeira subida da segunda worktree falhou assim e passou na segunda tentativa; isolado, o erro apareceu em 4 de 10 subidas com a máquina carregada.
- **Mudança no harness**: As checagens de `scripts/up.sh` passaram a usar TCP (`pg_isready -h 127.0.0.1`), que o servidor temporário não abre, numa função `pg_pronto` com espera de até 60 segundos.
- **Commit**: `HASH_DA_CORRECAO`
