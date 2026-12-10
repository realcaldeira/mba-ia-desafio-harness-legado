const MODULOS_PROCESS = new Set(['process', 'node:process'])
const OBJETOS_GLOBAIS = new Set(['globalThis', 'global', 'window', 'self'])
const EMBRULHOS_TS = new Set(['TSNonNullExpression', 'TSAsExpression', 'TSSatisfiesExpression', 'TSTypeAssertion'])

function textoFixo(no) {
  if (!no) return null
  if (no.type === 'Literal' && typeof no.value === 'string') return no.value
  if (no.type === 'TemplateLiteral' && no.expressions.length === 0) return no.quasis[0].value.cooked
  return null
}

function nomeDaChave(chave, calculada) {
  if (!chave) return null
  if (!calculada && chave.type === 'Identifier') return chave.name
  return textoFixo(chave)
}

function nomeDaPropriedade(membro) {
  return nomeDaChave(membro.property, membro.computed)
}

function usoPermitido(no) {
  const pai = no.parent
  if (!pai) return false
  if (EMBRULHOS_TS.has(pai.type) && pai.expression === no) return usoPermitido(pai)
  if (pai.type === 'MemberExpression' && pai.object === no) {
    const nome = nomeDaPropriedade(pai)
    return nome !== null && nome !== 'env'
  }
  return false
}

function nomeDoModulo(no) {
  return no && no.type === 'Literal' && typeof no.value === 'string' ? no.value : null
}

const processEnv = {
  meta: {
    type: 'problem',
    docs: { description: 'process.env só pode ser lido em api/src/config/ (G5)' },
    schema: [],
    messages: { g5: 'process.env só pode ser acessado em api/src/config/ (G5)' },
  },
  create(context) {
    const sourceCode = context.sourceCode
    const reportar = (no) => context.report({ node: no, messageId: 'g5' })
    const conferir = (no) => {
      if (!usoPermitido(no)) reportar(no)
    }
    const conferirVariavel = (variavel) => {
      for (const ref of variavel.references) {
        if (ref.isRead()) conferir(ref.identifier)
      }
    }

    return {
      'Program:exit'(programa) {
        const escopoGlobal = sourceCode.getScope(programa)
        const refs = escopoGlobal.through.filter((ref) => ref.identifier.name === 'process')
        const declarada = escopoGlobal.set.get('process')
        if (declarada) refs.push(...declarada.references)
        for (const ref of refs) conferir(ref.identifier)
      },
      MemberExpression(no) {
        if (
          nomeDaPropriedade(no) === 'process' &&
          no.object.type === 'Identifier' &&
          OBJETOS_GLOBAIS.has(no.object.name)
        ) {
          conferir(no)
        }
      },
      'ObjectPattern > Property'(no) {
        if (nomeDaChave(no.key, no.computed) === 'process') reportar(no)
      },
      ImportDeclaration(no) {
        if (!MODULOS_PROCESS.has(nomeDoModulo(no.source))) return
        for (const spec of no.specifiers) {
          if (spec.type === 'ImportSpecifier') {
            const importado = nomeDaChave(spec.imported, false)
            if (importado === 'env') {
              reportar(spec)
              continue
            }
            if (importado !== 'default') continue
          }
          for (const variavel of sourceCode.getDeclaredVariables(spec)) conferirVariavel(variavel)
        }
      },
      TSImportEqualsDeclaration(no) {
        const ref = no.moduleReference
        if (ref.type === 'TSExternalModuleReference' && MODULOS_PROCESS.has(nomeDoModulo(ref.expression))) {
          for (const variavel of sourceCode.getDeclaredVariables(no)) conferirVariavel(variavel)
        }
      },
      'ExportNamedDeclaration, ExportAllDeclaration'(no) {
        if (!no.source || !MODULOS_PROCESS.has(nomeDoModulo(no.source))) return
        if (no.type === 'ExportAllDeclaration') {
          reportar(no)
          return
        }
        for (const spec of no.specifiers) {
          const local = nomeDaChave(spec.local, false)
          if (local === 'env' || local === 'default') reportar(spec)
        }
      },
      ImportExpression(no) {
        if (MODULOS_PROCESS.has(nomeDoModulo(no.source))) reportar(no)
      },
      CallExpression(no) {
        if (no.callee.type !== 'Identifier' || no.callee.name !== 'require') return
        if (!MODULOS_PROCESS.has(nomeDoModulo(no.arguments[0]))) return
        const pai = no.parent
        if (pai.type === 'VariableDeclarator' && pai.init === no && pai.id.type === 'Identifier') {
          for (const variavel of sourceCode.getDeclaredVariables(pai)) conferirVariavel(variavel)
        } else {
          conferir(no)
        }
      },
    }
  },
}

const importMetaEnv = {
  meta: {
    type: 'problem',
    docs: { description: 'import.meta.env só pode ser lido em web/src/config/ (G5)' },
    schema: [],
    messages: { g5: 'import.meta.env só pode ser acessado em web/src/config/ (G5)' },
  },
  create(context) {
    return {
      MetaProperty(no) {
        if (no.meta.name !== 'import' || no.property.name !== 'meta') return
        if (!usoPermitido(no)) context.report({ node: no, messageId: 'g5' })
      },
    }
  },
}

export default {
  meta: { name: 'balcao-g5' },
  rules: {
    'process-env': processEnv,
    'import-meta-env': importMetaEnv,
  },
}
