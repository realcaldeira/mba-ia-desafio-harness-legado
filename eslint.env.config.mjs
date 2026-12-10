import tseslint from 'typescript-eslint'
import g5 from './scripts/gates/eslint-plugin-g5.mjs'

const ARQUIVOS = '{ts,tsx,mts,cts,js,jsx,mjs,cjs}'
const MSG_API = 'process.env só pode ser acessado em api/src/config/ (G5)'
const MSG_WEB = 'import.meta.env só pode ser acessado em web/src/config/ (G5)'

const seletores = (mensagem, lista) => lista.map((selector) => ({ selector, message: mensagem }))

export default tseslint.config(
  {
    files: [`api/src/**/*.${ARQUIVOS}`],
    ignores: ['api/src/config/**'],
    languageOptions: {
      parser: tseslint.parser,
    },
    plugins: { g5 },
    rules: {
      'g5/process-env': 'error',
      'no-restricted-syntax': [
        'error',
        ...seletores(MSG_API, [
          "MemberExpression[object.name='process'][property.name='env']",
          "MemberExpression[object.name='process'][property.value='env']",
          "VariableDeclarator[init.name='process'] ObjectPattern Property[key.name='env']",
          "MemberExpression[object.property.name='process'][property.name='env']",
          "MemberExpression[object.property.name='process'][property.value='env']",
          "MemberExpression[object.property.value='process'][property.name='env']",
          "MemberExpression[object.property.value='process'][property.value='env']",
          "ImportDeclaration[source.value=/^(node:)?process$/] ImportSpecifier[imported.name='env']",
          'ImportDeclaration[source.value=/^(node:)?process$/] > :matches(ImportDefaultSpecifier, ImportNamespaceSpecifier)',
          "VariableDeclarator[init.name='process']",
        ]),
      ],
    },
  },
  {
    files: [`web/src/**/*.${ARQUIVOS}`],
    ignores: ['web/src/config/**'],
    languageOptions: {
      parser: tseslint.parser,
    },
    plugins: { g5 },
    rules: {
      'g5/import-meta-env': 'error',
      'no-restricted-syntax': [
        'error',
        ...seletores(MSG_WEB, [
          "MemberExpression[object.type='MetaProperty'][property.name='env']",
          "MemberExpression[object.type='MetaProperty'][property.value='env']",
          "VariableDeclarator[init.type='MetaProperty'] ObjectPattern Property[key.name='env']",
          "VariableDeclarator[init.type='MetaProperty']",
        ]),
      ],
    },
  },
)
