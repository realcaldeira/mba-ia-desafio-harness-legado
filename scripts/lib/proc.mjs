import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function killGroup(pid, signal) {
  try {
    process.kill(-pid, signal)
    return true
  } catch (err) {
    if (err && err.code === 'ESRCH') {
      try {
        process.kill(pid, signal)
        return true
      } catch {
        return false
      }
    }
    return false
  }
}

function startProcess(cwd, logFile, command, ...args) {
  fs.mkdirSync(path.dirname(logFile), { recursive: true })
  const outFd = fs.openSync(logFile, 'a')
  const child = spawn(command, args, {
    cwd,
    env: process.env,
    detached: true,
    stdio: ['ignore', outFd, outFd],
  })
  child.unref()
  fs.closeSync(outFd)
  process.stdout.write(String(child.pid))
}

async function stopProcess(pidValue) {
  const pid = Number(pidValue)
  if (!isAlive(pid)) return
  killGroup(pid, 'SIGTERM')
  const deadline = Date.now() + 4000
  while (Date.now() < deadline) {
    if (!isAlive(pid)) return
    await new Promise((r) => setTimeout(r, 100))
  }
  if (isAlive(pid)) {
    killGroup(pid, 'SIGKILL')
  }
}

const [, , action, ...rest] = process.argv

if (action === 'start') {
  const [cwd, logFile, cmd, ...args] = rest
  startProcess(cwd, logFile, cmd, ...args)
} else if (action === 'stop') {
  await stopProcess(rest[0])
} else if (action === 'alive') {
  process.exit(isAlive(Number(rest[0])) ? 0 : 1)
} else {
  console.error(`Ação desconhecida: ${action}`)
  process.exit(1)
}
