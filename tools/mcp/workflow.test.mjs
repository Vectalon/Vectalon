import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, symlinkSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const server = fileURLToPath(new URL('./server.mjs', import.meta.url))
const example = JSON.parse(readFileSync(new URL('./example.json', import.meta.url)))
function fixture(t, value) {
  const dir = mkdtempSync(join(tmpdir(), 'vectalon-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'workflow.json')
  writeFileSync(path, JSON.stringify(value))
  return path
}

for (const label of ['Angular', 'JavaScript', 'TypeScript', 'Swift', 'Ruby']) {
  test('stdio guidance fixture for ' + label, async t => {
    const config = structuredClone(example)
    config.steps[4].checks = [label + ' checks']
    const path = fixture(t, config)
    const client = new Client({ name: 'preview-test', version: '1' })
    t.after(() => client.close())
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [server, path] }))
    assert.deepEqual((await client.listTools()).tools.map(x => x.name), ['workflow_step'])
    const call = args => client.callTool({ name: 'workflow_step', arguments: args })
    for (let i = 0; i < config.steps.length; i++) {
      const data = JSON.parse((await call(i ? { step: i + 1 } : {})).content[0].text)
      assert.equal(data.phase, config.steps[i].phase)
      assert.deepEqual(data.checks, config.steps[i].checks)
      assert.equal(data.next, i === config.steps.length - 1 ? null : i + 2)
      assert.equal(data.evidence, 'unverified')
    }
    for (const args of [{ step: 0 }, { step: 7 }, { step: 1.5 }, { approved: true }, { path }]) {
      assert.equal((await call(args)).isError, true)
    }
  })
}
test('rejects unsupported configs and links without echoing content', t => {
  const good = fixture(t, example)
  const link = good + '.link.json'
  symlinkSync(good, link)
  for (const path of [link, 'relative.json', fixture(t, { ...example, version: 2 }),
    fixture(t, { ...example, steps: [] }), fixture(t, { ...example, secret: 'private-value' }),
    fixture(t, { ...example, steps: [{phase:'review',instruction:' ',command:'private-value'}] })]) {
    const result = spawnSync(process.execPath, [server, path], { encoding:'utf8', timeout:5000 })
    assert.equal(result.status, 1)
    assert.doesNotMatch(result.stderr, /private-value/)
  }
})
