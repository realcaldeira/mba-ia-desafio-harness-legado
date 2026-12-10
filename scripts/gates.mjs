import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runCustomRules } from './gates/check-custom-rules.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '..')

function parseOnlyArg() {
  const onlyArg = process.argv.find((arg) => arg.startsWith('--only='))
  if (!onlyArg) return null
  return new Set(
    onlyArg
      .slice('--only='.length)
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
  )
}

const ONLY = parseOnlyArg()
function shouldRun(rule) {
  return !ONLY || ONLY.has(rule)
}

function toRel(filePath) {
  const abs = path.isAbsolute(filePath) ? filePath : path.resolve(REPO_ROOT, filePath)
  return path.relative(REPO_ROOT, abs).split(path.sep).join('/')
}

function runCmd(cmd, args, cwd = REPO_ROOT) {
  return spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  })
}

function localBin(name) {
  return path.join(REPO_ROOT, 'node_modules', '.bin', name)
}

function checkG1() {
  const violations = []
  const targets = [
    { project: 'api/tsconfig.json', bin: path.join(REPO_ROOT, 'api', 'node_modules', '.bin', 'tsc') },
    { project: 'web/tsconfig.json', bin: path.join(REPO_ROOT, 'web', 'node_modules', '.bin', 'tsc') },
  ]
  for (const { project, bin } of targets) {
    const tscBin = fs.existsSync(bin) ? bin : localBin('tsc')
    const res = runCmd(tscBin, ['-p', project, '--noEmit', '--pretty', 'false'])
    const output = `${res.stdout || ''}\n${res.stderr || ''}`
    let matched = false
    for (const line of output.split(/\r?\n/)) {
      const m = line.match(/^([^\s(].*?\.(?:ts|tsx))\((\d+),(\d+)\):\s*error\s+TS\d+:/)
      if (m) {
        matched = true
        violations.push({ rule: 'G1', target: toRel(m[1]) })
      }
    }
    if (res.status !== 0 && !matched) {
      violations.push({ rule: 'G1', target: project })
    }
  }
  return violations
}

function checkG2() {
  const violations = []
  const res = runCmd(localBin('eslint'), [
    '--config',
    'eslint.config.mjs',
    '--no-inline-config',
    '--max-warnings',
    '0',
    '--format',
    'json',
    'api',
    'web',
  ])

  const raw = (res.stdout || '').trim()
  if (raw) {
    try {
      const results = JSON.parse(raw)
      for (const item of results) {
        if (item.errorCount > 0 || item.warningCount > 0) {
          violations.push({ rule: 'G2', target: toRel(item.filePath) })
        }
      }
      if (res.status !== 0 && violations.length === 0) {
        violations.push({ rule: 'G2', target: 'eslint.config.mjs' })
      }
      return violations
    } catch {
      // fallback below
    }
  }

  if (res.status !== 0) {
    violations.push({ rule: 'G2', target: 'eslint.config.mjs' })
  }
  return violations
}

function checkG3() {
  const violations = []
  const tmpFile = path.join(os.tmpdir(), `balcao-vitest-${process.pid}-${Date.now()}.json`)
  const vitestBin = path.join(REPO_ROOT, 'api', 'node_modules', '.bin', 'vitest')
  const res = runCmd(
    vitestBin,
    ['run', '--reporter=json', `--outputFile=${tmpFile}`],
    path.join(REPO_ROOT, 'api'),
  )

  let parsed = null
  if (fs.existsSync(tmpFile)) {
    try {
      parsed = JSON.parse(fs.readFileSync(tmpFile, 'utf8'))
    } catch {
      parsed = null
    } finally {
      fs.rmSync(tmpFile, { force: true })
    }
  }

  if (parsed && Array.isArray(parsed.testResults)) {
    for (const suite of parsed.testResults) {
      if (suite.status !== 'passed') {
        violations.push({ rule: 'G3', target: toRel(suite.name) })
      }
    }
  }

  if (res.status !== 0 && violations.length === 0) {
    violations.push({ rule: 'G3', target: 'api/vitest.config.mts' })
  }

  return violations
}

function checkG5() {
  const violations = []
  const res = runCmd(localBin('eslint'), [
    '--config',
    'eslint.env.config.mjs',
    '--no-inline-config',
    '--format',
    'json',
    'api/src',
    'web/src',
  ])

  const raw = (res.stdout || '').trim()
  if (raw) {
    try {
      const results = JSON.parse(raw)
      for (const item of results) {
        if (item.errorCount > 0 || item.warningCount > 0) {
          violations.push({ rule: 'G5', target: toRel(item.filePath) })
        }
      }
      if (res.status !== 0 && violations.length === 0) {
        violations.push({ rule: 'G5', target: 'eslint.env.config.mjs' })
      }
      return violations
    } catch {
      // fallback
    }
  }

  if (res.status !== 0) {
    violations.push({ rule: 'G5', target: 'eslint.env.config.mjs' })
  }
  return violations
}

const SENTINELAS_DEPCRUISER = [
  { rule: 'G4', pacote: '@prisma/client', de: /^api\/src\/repositories\//, para: /(^|\/)@prisma\/client(\/|$)/ },
  { rule: 'G6', pacote: 'express', de: /^api\/src\/http\//, para: /(^|\/)node_modules\/(@types\/)?express(\/|$)/ },
  { rule: 'G7', pacote: 'openai', de: /^api\/src\/integrations\//, para: /(^|\/)node_modules\/openai(\/|$)/ },
]

function checkSentinelas(modules) {
  const violations = []
  for (const s of SENTINELAS_DEPCRUISER) {
    if (!shouldRun(s.rule)) continue
    const visto = modules.some(
      (m) => s.de.test(m.source) && (m.dependencies || []).some((d) => s.para.test(d.resolved || '')),
    )
    if (!visto) {
      console.error(
        `Aviso: o dependency-cruiser não viu nenhum import de ${s.pacote}; a configuração está cegando a ${s.rule}.`,
      )
      violations.push({ rule: s.rule, target: `.dependency-cruiser.cjs ${s.pacote}` })
    }
  }
  return violations
}

function checkDepCruiser() {
  const violations = []
  const res = runCmd(localBin('depcruise'), [
    '--config',
    '.dependency-cruiser.cjs',
    '--output-type',
    'json',
    'api/src',
    'web',
  ])

  const raw = (res.stdout || '').trim()
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      const list = parsed?.summary?.violations || []
      for (const v of list) {
        const ruleName = v?.rule?.name
        if (!ruleName || !shouldRun(ruleName)) continue
        if (v.from) {
          violations.push({ rule: ruleName, target: toRel(v.from) })
        }
        if (ruleName === 'G9' && Array.isArray(v.cycle)) {
          for (const node of v.cycle) {
            if (node.name) {
              violations.push({ rule: 'G9', target: toRel(node.name) })
            }
          }
        }
      }
      if (res.status !== 0 && violations.length === 0 && list.length > 0) {
        violations.push({ rule: 'G9', target: '.dependency-cruiser.cjs' })
      }
      violations.push(...checkSentinelas(parsed.modules || []))
      return violations
    } catch {
      // fallback
    }
  }

  if (res.status !== 0) {
    violations.push({ rule: 'G4', target: '.dependency-cruiser.cjs' })
  }
  return violations
}

const G10_DEPENDENCY_KEYS = ['dependencies', 'devDependencies', 'optionalPeerDependencies', 'unlisted']
const G10_FILE_KEYS = [
  'files',
  'exports',
  'nsExports',
  'types',
  'nsTypes',
  'enumMembers',
  'namespaceMembers',
  'classMembers',
  'duplicates',
]

function hasItems(value) {
  if (Array.isArray(value)) return value.length > 0
  if (value && typeof value === 'object') return Object.keys(value).length > 0
  return false
}

function checkG10() {
  const violations = []
  const res = runCmd(localBin('knip'), ['--reporter', 'json'])
  const raw = (res.stdout || '').trim()

  if (raw) {
    try {
      const report = JSON.parse(raw)
      for (const unusedFile of report.files || []) {
        const rel = toRel(unusedFile)
        if (rel.startsWith('api/') || rel.startsWith('web/')) {
          violations.push({ rule: 'G10', target: rel })
        }
      }
      for (const issue of report.issues || []) {
        const fileRel = toRel(issue.file)
        if (!fileRel.startsWith('api/') && !fileRel.startsWith('web/')) continue

        for (const key of G10_DEPENDENCY_KEYS) {
          for (const dep of issue[key] || []) {
            violations.push({ rule: 'G10', target: `${fileRel} ${dep.name}` })
          }
        }
        if (G10_FILE_KEYS.some((key) => hasItems(issue[key]))) {
          violations.push({ rule: 'G10', target: fileRel })
        }
      }
      if (res.status !== 0 && violations.length === 0) {
        violations.push({ rule: 'G10', target: 'knip.json' })
      }
      return violations
    } catch {
      // fallback
    }
  }

  if (res.status !== 0) {
    violations.push({ rule: 'G10', target: 'knip.json' })
  }
  return violations
}

const allViolations = []

if (shouldRun('G1')) allViolations.push(...checkG1())
if (shouldRun('G2')) allViolations.push(...checkG2())
if (shouldRun('G3')) allViolations.push(...checkG3())
if (shouldRun('G4') || shouldRun('G6') || shouldRun('G7') || shouldRun('G8') || shouldRun('G9')) {
  allViolations.push(...checkDepCruiser())
}
if (shouldRun('G5')) allViolations.push(...checkG5())
if (shouldRun('G10')) allViolations.push(...checkG10())
if (shouldRun('G11') || shouldRun('G12')) {
  for (const v of runCustomRules(REPO_ROOT)) {
    if (shouldRun(v.rule)) allViolations.push(v)
  }
}

const seen = new Set()
const uniqueViolations = []
for (const v of allViolations) {
  const key = `${v.rule} ${v.target}`
  if (!seen.has(key)) {
    seen.add(key)
    uniqueViolations.push(key)
  }
}

if (uniqueViolations.length > 0) {
  console.log('Violações encontradas:')
  for (const line of uniqueViolations) {
    console.log(line)
  }
  process.exit(1)
}

console.log(ONLY ? `Gates aprovados: ${[...ONLY].join(', ')}` : 'Todos os gates passaram (G1..G12).')
