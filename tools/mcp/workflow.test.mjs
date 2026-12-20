import { createHash } from 'node:crypto'
import { configure } from './config.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, symlinkSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex')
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

test('managed stdio returns the pinned policy and workflow identities', async t => {
  const path = fixture(t, example)
  const minimum = fileURLToPath(new URL('./minimum.example.json', import.meta.url))
  const pin = hash(minimum)
  const client = new Client({ name: 'policy-test', version: '1' })
  t.after(() => client.close())
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [server, path, '--minimum', minimum, pin] }))
  const step = async () => JSON.parse((await client.callTool({name:'workflow_step', arguments:{step:5}})).content[0].text)
  const result = await step()
  assert.deepEqual(result.policy, {revision:1, digest:pin})
  assert.equal(result.workflowDigest, hash(path))
  assert.equal(result.evidence, 'unverified')
  writeFileSync(path, '{}')
  assert.deepEqual(await step(), result)
})

test('rejects weakening, reordering and pin errors before serving any step', t => {
  const minimum = JSON.parse(readFileSync(new URL('./minimum.example.json', import.meta.url)))
  function load(workflow, rules = minimum) {
    const path = fixture(t, rules)
    return configure([fixture(t, workflow), '--minimum', path, hash(path)])
  }
  assert.ok(load(example).policy)
  assert.throws(() => load({...example, name:'other'}))
  const steps = example.steps
  for (const changed of [
    steps.filter(s => s.phase !== 'approval'),
    [...steps, steps[2]],
    steps.toReversed(),
    steps.map(s => s.checks ? {...s, checks:['PROJECT TESTS']} : s),
  ]) assert.throws(() => load({...example, steps:changed}))
  for (const change of [
    {revision:0}, {version:2}, {requiredPhases:['review']},
    {requiredPhases:['verification','verification']}, {extra:true},
  ]) assert.throws(() => load(example, {...minimum,...change}))
  const path = fixture(t, minimum)
  const flow = fixture(t, example)
  for (const args of [['--minimum'], ['--minimum',path], ['--minimum',path,'a'.repeat(64)], ['--other',path,hash(path)]]) {
    assert.throws(() => configure([flow,...args]))
  }
  assert.equal(configure([flow]).policy, null)
  const failed = spawnSync(process.execPath,[server,flow,'--minimum',path,'b'.repeat(64)],{encoding:'utf8'})
  assert.equal(failed.status, 1)
  assert.equal(failed.stdout, '')
  assert.ok(!failed.stderr.includes(path))
})

test('published stdio guidance requires no workflow file and stops on revocation',async t=>{
  const row={repository:'9',version:3,revision:2,config:example,policyDigest:'b'.repeat(64),
    workflowDigest:createHash('sha256').update(JSON.stringify(example)).digest('hex')}
  const stub='let calls=0;globalThis.fetch=async()=>++calls<=2?Response.json('+JSON.stringify(row)+'):new Response(null,{status:403})'
  const client=new Client({name:'feed',version:'1'})
  t.after(()=>client.close())
  await client.connect(new StdioClientTransport({command:process.execPath,
    args:['--import','data:text/javascript,'+encodeURIComponent(stub),server,'--published','9'],
    env:{VECTALON_WORKFLOW_TOKEN:'fixture'}}))
  const call=()=>client.callTool({name:'workflow_step',arguments:{}})
  const data=JSON.parse((await call()).content[0].text)
  assert.equal(data.policy.version,3)
  assert.equal(data.evidence,'unverified')
  assert.equal((await call()).isError,true)
})
