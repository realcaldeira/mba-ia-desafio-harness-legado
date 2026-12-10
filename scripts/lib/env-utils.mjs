import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'

function canBind(port, host) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.unref()
    server.on('error', (err) => {
      if (err && (err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL')) {
        resolve(true)
        return
      }
      resolve(false)
    })
    server.listen({ port, host, exclusive: true }, () => {
      const addr = server.address()
      const boundPort = typeof addr === 'object' && addr ? addr.port : port
      server.close(() => resolve(boundPort))
    })
  })
}

async function isPortFree(port) {
  if (!Number.isInteger(port) || port <= 0) return false
  const v4 = await canBind(port, '127.0.0.1')
  if (v4 === false) return false
  const v6 = await canBind(port, '::1')
  return v6 !== false
}

async function allocatePort(avoid = new Set()) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = await canBind(0, '127.0.0.1')
    if (typeof candidate === 'number' && candidate > 0 && !avoid.has(candidate)) {
      if (await isPortFree(candidate)) {
        avoid.add(candidate)
        return candidate
      }
    }
  }
  throw new Error('Não foi possível alocar uma porta livre')
}

export function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function isPostgresRunning(composeProject, repoRoot) {
  const res = spawnSync('docker', ['compose', '-p', composeProject, 'ps', '-q', '--status', 'running', 'db'], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
  return res.status === 0 && (res.stdout || '').trim().length > 0
}

function getInstanceMeta(repoRoot) {
  const realRoot = fs.realpathSync(repoRoot)
  const hash = crypto.createHash('sha256').update(realRoot).digest('hex').slice(0, 8)
  const instanceId = `balcao_${hash}`
  const stateDir = path.join(realRoot, '.balcao')
  const runtimeFile = path.join(stateDir, 'runtime.json')
  const uploadDir = path.join(stateDir, 'uploads')
  const logDir = path.join(stateDir, 'logs')
  return { realRoot, hash, instanceId, stateDir, runtimeFile, uploadDir, logDir }
}

async function prepare(repoRoot) {
  const meta = getInstanceMeta(repoRoot)
  fs.mkdirSync(meta.uploadDir, { recursive: true })
  fs.mkdirSync(meta.logDir, { recursive: true })

  let existing = {}
  if (fs.existsSync(meta.runtimeFile)) {
    try {
      existing = JSON.parse(fs.readFileSync(meta.runtimeFile, 'utf8'))
    } catch {
      existing = {}
    }
  }

  const avoid = new Set()
  const composeProject = existing.composeProject || meta.instanceId

  const pgRunning = isPostgresRunning(composeProject, meta.realRoot)
  const apiAlive = isPidAlive(existing.apiPid)
  const workerAlive = isPidAlive(existing.workerPid)
  const webAlive = isPidAlive(existing.webPid)

  let pgPort = existing.pgPort
  if (pgRunning && Number.isInteger(pgPort) && pgPort > 0) {
    avoid.add(pgPort)
  } else if (Number.isInteger(pgPort) && pgPort > 0 && (await isPortFree(pgPort))) {
    avoid.add(pgPort)
  } else {
    pgPort = await allocatePort(avoid)
  }

  let apiPort = existing.apiPort
  if (!apiAlive) {
    if (Number.isInteger(apiPort) && !avoid.has(apiPort) && (await isPortFree(apiPort))) {
      avoid.add(apiPort)
    } else {
      apiPort = await allocatePort(avoid)
    }
  } else {
    avoid.add(apiPort)
  }

  let webPort = existing.webPort
  if (!webAlive) {
    if (Number.isInteger(webPort) && !avoid.has(webPort) && (await isPortFree(webPort))) {
      avoid.add(webPort)
    } else {
      webPort = await allocatePort(avoid)
    }
  } else {
    avoid.add(webPort)
  }

  const pgPortChanged = Boolean(existing.pgPort && existing.pgPort !== pgPort)
  const apiPortChanged = Boolean(existing.apiPort && existing.apiPort !== apiPort)
  const webPortChanged = Boolean(existing.webPort && existing.webPort !== webPort)

  const restartApi = apiAlive && (pgPortChanged || webPortChanged)
  const restartWorker = workerAlive && pgPortChanged
  const restartWeb = webAlive && apiPortChanged

  const persisted = {
    repoRoot: meta.realRoot,
    instanceId: meta.instanceId,
    composeProject,
    dbName: existing.dbName || meta.instanceId,
    uploadDir: existing.uploadDir || meta.uploadDir,
    logDir: meta.logDir,
    pgPort,
    apiPort,
    webPort,
    apiPid: apiAlive ? existing.apiPid : 0,
    workerPid: workerAlive ? existing.workerPid : 0,
    webPid: webAlive ? existing.webPid : 0,
  }

  fs.writeFileSync(meta.runtimeFile, JSON.stringify(persisted, null, 2))
  process.stdout.write(JSON.stringify({ ...persisted, restartApi, restartWorker, restartWeb }))
}

function updatePids(repoRoot, apiPid, workerPid, webPid) {
  const meta = getInstanceMeta(repoRoot)
  const current = JSON.parse(fs.readFileSync(meta.runtimeFile, 'utf8'))
  current.apiPid = Number(apiPid)
  current.workerPid = Number(workerPid)
  current.webPid = Number(webPid)
  fs.writeFileSync(meta.runtimeFile, JSON.stringify(current, null, 2))
}

const [, , command, repoRoot, ...rest] = process.argv

if (command === 'prepare') {
  await prepare(repoRoot)
} else if (command === 'update-pids') {
  updatePids(repoRoot, rest[0], rest[1], rest[2])
} else {
  console.error(`Comando desconhecido: ${command}`)
  process.exit(1)
}
