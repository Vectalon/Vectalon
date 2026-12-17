import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const server = fileURLToPath(new URL('./server.mjs', import.meta.url))
const data = name => readFileSync(new URL(name, import.meta.url))
const payload = result => JSON.parse(result.content[0].text)

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'vectalon-bookmark-'))
  t.after(() => rmSync(home, {recursive:true, force:true}))
  const root = join(home, 'repo')
  const git = (...args) => execFileSync('git', args, { cwd:home, encoding:'utf8', env:{PATH:process.env.PATH,HOME:home} })
  git('init','-q',root)
  const commit = () => git('-C',root,'-c','user.name=Test','-c','user.email=test@example.invalid','commit','--allow-empty','-qm','sample')
  commit()
  const file = join(root,'workflow.json')
  writeFileSync(file,data('example.json'))
  const minimum = join(home,'minimum.json')
  writeFileSync(minimum,data('minimum.example.json'))
  async function connect(task = 'issue-1', managed = false) {
    const pin = createHash('sha256').update(readFileSync(minimum)).digest('hex')
    const args = [server,file,...(managed ? ['--minimum',minimum,pin] : []),'--run',root,task]
    const client = new Client({name:'progress-test',version:'1'})
    t.after(() => client.close())
    await client.connect(new StdioClientTransport({command:process.execPath,args,env:{HOME:home}}))
    return {
      client,
      read: (args = {}) => client.callTool({ name:'workflow_step', arguments:args }),
      move: ({id,cursor}) => client.callTool({ name:'workflow_advance',arguments:{run:id,from:cursor} }),
    }
  }
  return { home, file, minimum, connect, commit }
}

test('resume is explicit, sequential, revision-specific and never verified', async t => {
  const { connect, commit } = fixture(t)
  const a = await connect()
  const first = payload(await a.read())
  assert.equal(first.step, 1)
  assert.equal(payload(await a.read({step:5})).progress.cursor, 1)
  assert.ok((await a.move({...first.progress,cursor:4})).isError)
  const second = payload(await a.move(first.progress))
  assert.equal(second.step,2)
  assert.equal(second.evidence,'unverified')
  await a.client.close()
  const restarted = await connect()
  assert.deepEqual(payload(await restarted.read()),second)
  assert.equal(payload(await (await connect('another')).read()).step,1)
  commit()
  assert.ok((await restarted.move(second.progress)).isError)
  assert.ok((await restarted.read()).isError)
  const next = await connect()
  const fresh = payload(await next.read())
  assert.notEqual(fresh.progress.revision, first.progress.revision)
  assert.equal(fresh.step,1)
  assert.ok((await next.move(first.progress)).isError)
})

test('policy and workflow changes invalidate bookmarks while preserving the original run', async t => {
  const {connect, minimum, file} = fixture(t)
  const a = await connect('task',true)
  const second = payload(await a.move(payload(await a.read()).progress))
  writeFileSync(minimum,JSON.stringify({...JSON.parse(data('minimum.example.json')), revision:2}))
  assert.ok((await a.read()).isError)
  const b = await connect('task',true)
  assert.equal(payload(await b.read()).step,1)
  writeFileSync(file,Buffer.concat([data('example.json'),Buffer.from('\n')]))
  assert.ok((await b.read()).isError)
  assert.equal(payload(await (await connect('task',true)).read()).step,1)
  writeFileSync(file,data('example.json'))
  writeFileSync(minimum,data('minimum.example.json'))
  assert.deepEqual(payload(await (await connect('task',true)).read()),second)
  assert.equal(payload(await (await connect('task')).read()).step,1)
})

test('two clients cannot double-advance, skip positions, or claim completion', async t => {
  const {connect,home} = fixture(t)
  const [a,b] = await Promise.all([connect(),connect()])
  const first = payload(await a.read())
  const results = await Promise.all([a.move(first.progress),b.move(first.progress)])
  assert.equal(results.filter(r => r.isError).length,1)
  let current = payload(await b.read())
  assert.equal(current.step,2)
  while (current.next) {
    current = payload(await a.move(current.progress))
    assert.equal(current.evidence,'unverified')
  }
  assert.equal(current.step,6)
  assert.ok((await a.move(current.progress)).isError)
  const file = join(home,'.vectalon-runs',first.progress.id,'2')
  assert.match(readFileSync(file,'utf8'),/^[a-f0-9]{64}$/)
  writeFileSync(file,'bad state')
  assert.ok((await a.read()).isError)
})

test('state links are refused without reading their target', async t => {
  const {connect,home,file} = fixture(t)
  const a = await connect()
  const {progress} = payload(await a.read())
  symlinkSync(file,join(home,'.vectalon-runs',progress.id,'2'))
  const response = await a.read()
  assert.ok(response.isError)
  assert.doesNotMatch(response.content[0].text,/requirements|workflow.json/)
})
