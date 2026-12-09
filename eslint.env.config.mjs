import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    files: ['api/src/**/*.{ts,tsx}'],
    ignores: ['api/src/config/**'],
    languageOptions: {
      parser: tseslint.parser,
    },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='process'][property.name='env']",
          message: 'process.env só pode ser acessado em api/src/config/ (G5)',
        },
        {
          selector: "MemberExpression[object.name='process'][property.value='env']",
          message: 'process.env só pode ser acessado em api/src/config/ (G5)',
        },
        {
          selector: "VariableDeclarator[init.name='process'] ObjectPattern Property[key.name='env']",
          message: 'process.env só pode ser acessado em api/src/config/ (G5)',
        },
      ],
    },
  },
  {
    files: ['web/src/**/*.{ts,tsx}'],
    ignores: ['web/src/config/**'],
    languageOptions: {
      parser: tseslint.parser,
    },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
          message: 'import.meta.env só pode ser acessado em web/src/config/ (G5)',
        },
        {
          selector: "MemberExpression[object.type='MetaProperty'][property.value='env']",
          message: 'import.meta.env só pode ser acessado em web/src/config/ (G5)',
        },
        {
          selector: "VariableDeclarator[init.type='MetaProperty'] ObjectPattern Property[key.name='env']",
          message: 'import.meta.env só pode ser acessado em web/src/config/ (G5)',
        },
      ],
    },
  },
)
