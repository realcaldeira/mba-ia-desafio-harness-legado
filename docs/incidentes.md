# Registro de Incidentes

Registro real de falhas encontradas durante a construção e validação do harness e das mudanças aplicadas para evitar que se repitam.

## Incidente 1 — Rejeição de schema no `dependency-cruiser` e perda de arquivos sem uso no parser JSON do `knip`

- **O que aconteceu**: Na primeira execução de `npm run gates` contra o legado, `dependency-cruiser` abortou com `data/options/enhancedResolveOptions must NOT have additional properties` (devido à opção `modules` colocada dentro de `enhancedResolveOptions`) e `scripts/gates.mjs` não reportou o arquivo morto `api/src/utils/legacy-sla.ts` porque lia `report.files` enquanto o formato JSON do Knip v5 entrega arquivos sem uso dentro de `issue.files` em `report.issues`.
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
