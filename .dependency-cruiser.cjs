/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'G4',
      severity: 'error',
      comment: 'api/src/http/ não pode importar @prisma/client nem api/src/repositories/',
      from: { path: '^api/src/http/' },
      to: {
        path: '(^api/src/repositories/|(^|/)@prisma/client(/|$)|(^|/)\\.prisma/client(/|$))',
      },
    },
    {
      name: 'G6',
      severity: 'error',
      comment: 'api/src/services/ não pode importar express, multer nem api/src/http/ (inclusive type-only)',
      from: { path: '^api/src/services/' },
      to: {
        path: '(^api/src/http/|(^|/)node_modules/(@types/)?(express|multer)(/|$)|^(@types/)?(express|multer)(/|$))',
      },
    },
    {
      name: 'G7',
      severity: 'error',
      comment: 'openai só pode ser importado em api/src/integrations/ (vale para api/ e web/)',
      from: {
        path: '^(api|web)/',
        pathNot: '^api/src/integrations/',
      },
      to: {
        path: '((^|/)node_modules/openai(/|$)|^openai(/|$))',
      },
    },
    {
      name: 'G8',
      severity: 'error',
      comment: 'web/ não pode importar arquivos de api/ (inclusive type-only)',
      from: { path: '^web/' },
      to: { path: '^api/' },
    },
    {
      name: 'G9',
      severity: 'error',
      comment: 'Proibido import circular em api/src/ e web/src/',
      from: { path: '^(api|web)/src/' },
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['types', 'import', 'require', 'node', 'default'],
      mainFields: ['types', 'typings', 'module', 'main'],
    },
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
}
