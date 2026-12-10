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

function hasSuppressionComment(content, filePath) {
  const variant = filePath.endsWith('.tsx') ? ts.LanguageVariant.TSX : ts.LanguageVariant.Standard
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, variant, content)
  let token = scanner.scan()
  while (token !== ts.SyntaxKind.EndOfFileToken) {
    if (
      token === ts.SyntaxKind.SingleLineCommentTrivia ||
      token === ts.SyntaxKind.MultiLineCommentTrivia
    ) {
      if (SUPPRESSION_TOKEN_REGEX.test(scanner.getTokenText())) {
        return true
      }
    }
    token = scanner.scan()
  }
  return false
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
