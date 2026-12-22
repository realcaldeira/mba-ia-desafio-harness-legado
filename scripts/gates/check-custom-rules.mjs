import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const SUPPRESSION_TOKEN_REGEX = /(?:eslint-disable(?:-next-line|-line)?|@ts-ignore|@ts-expect-error|@ts-nocheck)\b/
const FIXED_ADDR_REGEX = /(?:https?:\/\/)?(?:localhost|127\.0\.0\.1):(?:4000|5173|5432)\b|\/tmp\/balcao\b/

function walkTsFiles(dir, results = []) {
  if (!fs.existsSync(dir)) return results
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walkTsFiles(full, results)
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full)
    }
  }
  return results
}

// Percorre a árvore, e não os tokens do scanner: sozinho, o scanner se perde depois
// de um template string com `${}` e deixa de ver os comentários seguintes.
function hasSuppressionComment(content, filePath) {
  const kind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, kind)

  function visit(node) {
    if (node.kind === ts.SyntaxKind.JsxText) return false
    const children = node.getChildren(sourceFile)
    if (children.length > 0) return children.some(visit)
    const start = node.getFullStart()
    const comments = [
      ...(ts.getTrailingCommentRanges(content, start) ?? []),
      ...(ts.getLeadingCommentRanges(content, start) ?? []),
    ]
    return comments.some(({ pos, end }) => SUPPRESSION_TOKEN_REGEX.test(content.slice(pos, end)))
  }

  return visit(sourceFile)
}

export function runCustomRules(repoRoot) {
  const violations = []
  const targets = [path.join(repoRoot, 'api', 'src'), path.join(repoRoot, 'web', 'src')]

  for (const dir of targets) {
    for (const file of walkTsFiles(dir)) {
      const rel = path.relative(repoRoot, file).split(path.sep).join('/')
      const content = fs.readFileSync(file, 'utf8')

      if (hasSuppressionComment(content, rel)) {
        violations.push({ rule: 'G11', target: rel })
      }

      const isConfig = rel.startsWith('api/src/config/') || rel.startsWith('web/src/config/')
      const isUnitTest = rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')
      if (!isConfig && !isUnitTest && FIXED_ADDR_REGEX.test(content)) {
        violations.push({ rule: 'G12', target: rel })
      }
    }
  }

  return violations
}
