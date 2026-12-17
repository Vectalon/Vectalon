import { createHash, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { linkSync, lstatSync, mkdirSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { configure } from './config.mjs'

const hash = data => createHash('sha256').update(JSON.stringify(data)).digest('hex')

function head(root) {
  // Fixed read-only query. Never inherit GIT_DIR, GIT_WORK_TREE or repository overrides.
  const result = execFileSync('git', ['--no-replace-objects', 'rev-parse', '--show-toplevel', '--verify', 'HEAD^{commit}'], {
    cwd: root, encoding: 'utf8', timeout: 3000, maxBuffer: 8192,
    env: { PATH: process.env.PATH, HOME: homedir(), GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' },
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trimEnd().split('\n')
  if (result.length !== 2 || realpathSync(result[0]) !== root || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(result[1])) {
    throw Error('Expected Git root with a commit.')
  }
  return result[1]
}

function privateDirectory(path) {
  try {
    mkdirSync(path, { mode: 0o700 })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
  const stat = lstatSync(path)
  if (!stat.isDirectory() || (process.getuid && (stat.uid !== process.getuid() || (stat.mode & 0o077)))) {
    throw Error('Unsafe progress directory.')
  }
}

export function session(argv, managedWorkflow) {
  const index = argv.indexOf('--run')
  const args = index < 0 ? argv : argv.slice(0, index)
  const workflow = managedWorkflow ?? configure(args)
  if (index < 0) return workflow
  const [repo, task] = argv.slice(index + 1)
  if (argv.length !== index + 3 || !isAbsolute(repo) || !/^[a-zA-Z0-9_-]{1,64}$/.test(task)) {
    throw Error('Invalid run arguments.')
  }
  const root = realpathSync(repo)
  const revision = head(root)
  const identity = current => hash([1, root, task, revision, current.digest, current.policy])
  const id = identity(workflow)
  const parent = join(homedir(), '.vectalon-runs')
  const dir = join(parent, id)
  const count = workflow.config.steps.length
  privateDirectory(parent)
  privateDirectory(dir)

  function guard() {
    if (head(root) !== revision || identity(managedWorkflow ?? configure(args)) !== id) throw Error('Session changed.')
    privateDirectory(parent)
    privateDirectory(dir)
  }

  function status() {
    guard()
    let cursor = 1
    for (let i = 2; i <= count; i++) {
      const path = join(dir, String(i))
      let info
      try {
        info = lstatSync(path)
      } catch (error) {
        if (error.code === 'ENOENT') continue
        throw error
      }
      const expected = hash([id, i])
      if (cursor !== i - 1 || !info.isFile() || info.size !== expected.length || readFileSync(path, 'utf8') !== expected) {
        throw Error('Invalid bookmark.')
      }
      cursor = i
    }
    return { id, revision, cursor }
  }

  function advance(run, from) {
    if (run !== id || from >= count || status().cursor !== from) throw Error('Stale position.')
    const position = from + 1
    // Publish a fully written marker without replacing a concurrent writer's result.
    const temp = join(dir, randomUUID())
    writeFileSync(temp, hash([id, position]), { flag: 'wx', mode: 0o600, flush: true })
    try {
      guard()
      linkSync(temp, join(dir, String(position)))
    } finally {
      unlinkSync(temp)
    }
    return status()
  }
  return { ...workflow, progress: { status, advance } }
}
