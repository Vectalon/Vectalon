// Exercise Codex's own MCP transport in an empty temporary home. No model turns.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const server = fileURLToPath(new URL('./server.mjs', import.meta.url))
const policyArgs = process.argv.slice(2)
const file = policyArgs[0] === '--fixture' ? policyArgs.splice(0, 2)[1] : fileURLToPath(new URL('./example.json', import.meta.url))
const bytes = readFileSync(file)
const example = JSON.parse(bytes)
const digest = createHash('sha256').update(bytes).digest('hex')
if (policyArgs.length && (policyArgs.length !== 3 || policyArgs[0] !== '--minimum')) {
  throw Error('Expected --minimum <absolute file> <digest>')
}
const home = mkdtempSync(join(tmpdir(), 'vectalon-client-'))
writeFileSync(join(home, 'config.toml'), [
  '[analytics]', 'enabled = false', '[mcp_servers.vectalon]',
  'command = ' + JSON.stringify(process.execPath),
  'args = ' + JSON.stringify([server, file, ...policyArgs]),
].join('\n'))

const child = spawn('codex', ['app-server'], {
  cwd: home, env: { PATH: process.env.PATH, HOME: home, CODEX_HOME: home },
  stdio: ['pipe', 'pipe', 'ignore']
})
const closed = new Promise(resolve => child.once('close', resolve))
const messages = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
const send = body => child.stdin.write(JSON.stringify(body) + '\n')
let id = 0
async function rpc(method, params) {
  send({ id: ++id, method, params })
  while (true) {
    const line = await messages.next()
    if (line.done) throw Error('Codex exited during ' + method)
    const msg = JSON.parse(line.value)
    if (msg.id !== id) continue
    if (msg.error) throw Error(method + ': ' + msg.error.message)
    return msg.result
  }
}
const timeout = setTimeout(() => child.kill(), 30000)
try {
  await rpc('initialize', { clientInfo: { name: 'vectalon_smoke', version: '1' }, capabilities: { experimentalApi: true } })
  send({method:'initialized'})
  const {thread} = await rpc('thread/start', { ephemeral:true, cwd:home, sandbox:'read-only' })
  const scoped = {threadId:thread.id, serverName:'vectalon'}
  const {data} = await rpc('mcpServerStatus/list', scoped)
  assert.ok(data[0]?.tools.workflow_step, 'Codex did not discover workflow_step')
  for (const [index, expected] of example.steps.entries()) {
    const result = await rpc('mcpServer/tool/call', {
      threadId:thread.id, server:'vectalon', tool:'workflow_step', arguments:{step:index+1}
    })
    const step = JSON.parse(result.content[0].text)
    assert.equal(step.phase, expected.phase)
    assert.equal(step.workflowDigest, digest)
    assert.deepEqual(step.checks, expected.checks)
    assert.equal(step.next, index + 1 < example.steps.length ? index + 2 : null)
    assert.equal(step.evidence, 'unverified')
    assert.equal(step.policy?.digest, policyArgs[2])
    console.log(step.step, step.phase, step.evidence, step.policy?.revision ?? 'unmanaged')
  }
} finally {
  clearTimeout(timeout)
  child.stdin.end()
  child.kill()
  await closed
  rmSync(home, {recursive:true, force:true, maxRetries:3})
}
