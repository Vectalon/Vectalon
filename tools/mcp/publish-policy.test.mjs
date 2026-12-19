import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign} from 'node:crypto'
import {publish,refreshBoth} from './publish-policy.mjs'

const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const base='a'.repeat(40), head='b'.repeat(40), file='.github/vectalon-policy.json'
const policy={version:1,revision:1,organizationId:10,sourceRepositoryId:11,ownerId:12,
  allowOwnerAuthor:true,ciPath:'.github/workflows/ci.yml',workflow:{version:1,name:'change',
    steps:['implementation','approval','verification','handoff'].map(phase=>({phase,instruction:phase}))}}
function signed(value) {
  const payload=Buffer.from(JSON.stringify(value)).toString('base64')
  return JSON.stringify({payload,signature:sign(null,Buffer.from('vectalon/organization/v1:'+payload),privateKey).toString('base64')})
}
function fixture(options={}) {
  const writes=[]
  let ref=base
  const command=async (bin,op,arg,...rest)=>{
    if (bin==='gh' && op==='api') {
      if (arg.endsWith('/main')) return JSON.stringify({object:{sha:ref}})
      if (arg.endsWith('?ref='+base)) return JSON.stringify({type:'file',encoding:'base64',content:Buffer.from(signed(policy)).toString('base64')})
      if (arg==='repos/Vectalon/Vectalon') return JSON.stringify({full_name:'Vectalon/Vectalon',id:11,owner:{id:10}})
    }
    if (bin==='git') {
      if (op==='rev-parse') return head
      if (op==='rev-list') return head+' '+base
      if (op==='diff') return options.changes ?? file
      if (op==='ls-tree') return '100644 blob '+head
      if (op==='show') return options.raw ?? signed({...policy,revision:2,...options.policy})
      if (op==='push') {
        assert.deepEqual(rest,[head+':refs/heads/main'])
        writes.push('push')
        if (!options.unconfirmed) ref=head
        return ''
      }
    }
    if (bin==='gh' && op==='workflow' && arg==='run') {
      const repo=rest[2]
      assert.deepEqual(rest,['vectalon-refresh.yml','--repo',repo,'--ref','main'])
      writes.push(repo)
      if (repo===options.fail) throw Error()
      return 'https://github.com/'+repo+'/actions/runs/123'
    }
    throw Error('unexpected command')
  }
  return {writes,run:mode=>publish(mode,command,publicKey)}
}

test('publish exact signed successor and request both refreshes after main advances',async()=>{
  const f=fixture()
  const receipt=await f.run('--push')
  assert.equal(receipt.revision,2)
  assert.equal(receipt.mode,'--push')
  assert.ok(Date.parse(receipt.startedAt)<=Date.parse(receipt.finishedAt))
  assert.ok(receipt.results.every(row=>row.accepted))
  assert.deepEqual(f.writes,['push','Vectalon/core','Vectalon/admin'])
})
test('no write on tampering, rollback, skipped revision, extra file or wrong source',async()=>{
  for (const opt of [{raw:'{}'},{policy:{workflow:{...policy.workflow,steps:policy.workflow.steps.slice(2)}}},{policy:{revision:1}},{policy:{revision:3}},{policy:{sourceRepositoryId:22}},{changes:file+'\nREADME.md'}]) {
    const f=fixture(opt)
    await assert.rejects(f.run('--push'))
    assert.deepEqual(f.writes,[])
  }
})
test('unconfirmed push cannot dispatch',async()=>{
  const f=fixture({unconfirmed:true})
  await assert.rejects(f.run('--push'))
  assert.deepEqual(f.writes,['push'])
})
test('check is read only and retry reports partial failure without a second push',async()=>{
  const f=fixture({fail:'Vectalon/core'})
  await f.run('--check')
  assert.deepEqual(f.writes,[])
  assert.deepEqual((await f.run('--refresh')).results.map(row=>row.accepted),[false,true])
  assert.deepEqual(f.writes,['Vectalon/core','Vectalon/admin'])
})

test('missing and cross-repository run URLs never confirm delivery',async()=>{
  for (const url of ['', 'https://github.com/Vectalon/core/actions/runs/123?x']) {
    assert.ok((await refreshBoth(async()=>url)).every(row=>!row.accepted))
  }
  const rows=await refreshBoth(async()=>'https://github.com/Vectalon/core/actions/runs/123')
  assert.deepEqual(rows.map(row=>row.accepted),[true,false])
})
