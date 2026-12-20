// Trusted operator entry point only. Never expose Git or Actions write access via MCP.
import { createPublicKey } from 'node:crypto'
import { execFile } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { decode } from './organization.mjs'

const exec = promisify(execFile)
const {central,publicKey} = JSON.parse(readFileSync(new URL('managed-launcher.json',import.meta.url)))
const key = createPublicKey({key:Buffer.from(publicKey,'base64'),format:'der',type:'spki'})
const file = '.github/vectalon-policy.json'
const targets = ['Vectalon/core','Vectalon/admin']
const env = {...process.env,GH_HOST:'github.com',GH_PROMPT_DISABLED:'1'}
async function run(bin,...args) {
  return (await exec(bin,args,{env,timeout:60000})).stdout.trim()
}

export async function refreshBoth(dispatch) {
  const attempts = await Promise.allSettled(targets.map(async repo=>{
    const url = await dispatch(repo)
    const prefix = 'https://github.com/'+repo+'/actions/runs/'
    if (!url.startsWith(prefix) || !/^[1-9][0-9]*$/.test(url.slice(prefix.length))) {
      throw Error('Missing or mismatched dispatch receipt')
    }
    return url
  }))
  return attempts.map((attempt,i)=>attempt.status==='fulfilled'
    ? {repo:targets[i],accepted:true,run:attempt.value}
    : {repo:targets[i],accepted:false})
}

export async function publish(mode, command=run, trustedKey=key) {
  const startedAt=new Date().toISOString()
  if (!['--push','--refresh','--check'].includes(mode)) throw Error('Invalid mode')
  const git = (...args)=>command('git',...args)
  const api = async path=>JSON.parse(await command('gh','api','repos/'+central+(path ? '/'+path : '')))
  const ref = async ()=>(await api('git/ref/heads/main')).object.sha
  const base = await ref()
  if (!/^[a-f0-9]{40}$/.test(base)) throw Error('Invalid base')
  const current = decode('organization',await api('contents/'+file+'?ref='+base),trustedKey)
  const source = await api('')
  if (current.sourceRepositoryId!==source.id || current.organizationId!==source.owner.id ||
      source.full_name!==central) throw Error('Wrong organization')
  let revision = current.revision
  let head = base
  if (mode==='--push') {
    const candidate = await git('rev-parse','HEAD')
    if (!/^[a-f0-9]{40}$/.test(candidate) ||
        await git('rev-list','--parents','-1',candidate)!==candidate+' '+base ||
        await git('diff','--name-only',base,candidate)!==file ||
        !(await git('ls-tree',candidate,'--',file)).startsWith('100644 blob '))
      throw Error('Expected a single policy-only commit directly on main')
    const content = Buffer.from(await git('show',candidate+':'+file)).toString('base64')
    const next = decode('organization',{type:'file',encoding:'base64',content},trustedKey)
    const phases=next.workflow.steps.map(step=>step.phase)
    if (phases.filter(p=>p==='approval').length!==1 || phases.filter(p=>p==='verification').length!==1 ||
        phases.indexOf('approval')>=phases.indexOf('verification') || phases.at(-1)!=='handoff')
      throw Error('Invalid governance steps')
    if (next.revision!==revision+1 || next.sourceRepositoryId!==source.id ||
        next.organizationId!==source.owner.id) throw Error('Invalid policy transition')
    await git('push','git@github.com:'+central+'.git',candidate+':refs/heads/main')
    head=candidate
    revision=next.revision
  }
  if (await ref()!==head) throw Error('Central main changed. Verify it before retrying refresh.')
  const results=mode==='--check' ? [] : await refreshBoth(repo=>
    command('gh','workflow','run','vectalon-refresh.yml','--repo',repo,'--ref','main'))
  return {mode,startedAt,finishedAt:new Date().toISOString(),head,revision,results}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length!==3) throw Error()
    const result=await publish(process.argv[2])
    console.log(JSON.stringify(result))
    if (result.results.some(row=>!row.accepted)) process.exitCode=2
  } catch {
    console.error('Publication or refresh unconfirmed. Check central main and Actions before retrying with --refresh.')
    process.exitCode=2
  }
}
