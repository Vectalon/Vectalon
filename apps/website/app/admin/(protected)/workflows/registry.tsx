'use client'

import { useEffect,useState } from 'react'
import { operatorMutationHeaders } from '../../../../lib/operator-client'
import { prepareDraft } from '../../../../lib/workflow-draft'
import type { Action,WorkflowEvent } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/workflow-registry'
import { refreshHistory,checkRevocation,workflowTokens,retryRefresh,revokeWorkflowRead,grantWorkflowRead,getVersion,listHistory,listWorkflows,saveTransition } from './actions'
import { WorkflowPreview } from './preview'

type Version=NonNullable<Awaited<ReturnType<typeof getVersion>>>
type Preview=Version['preview']
const labels={draft:'Draft',submit:'In review',changes:'Changes requested',approve:'Approved',publish:'Published'}
const controls:Record<Action,Action[]>={draft:['submit'],submit:['approve','changes'],changes:[],approve:['publish','changes'],publish:[]}
const verbs={draft:'Save new version',submit:'Submit for review',changes:'Request changes',approve:'Approve version',publish:'Publish version'}
const button='rounded-lg border border-slate-600 px-3 py-2 text-sm font-medium hover:border-white disabled:opacity-40'
const primary=button+' bg-white text-slate-950'
const panel='space-y-4 rounded-xl border border-slate-700 bg-slate-900/60 p-5'
const template={
  organization:{version:1,revision:1,organizationId:1,sourceRepositoryId:2,ownerId:3,allowOwnerAuthor:false,
    ciPath:'.github/workflows/ci.yml',workflow:{version:1,name:'change',steps:[
      {phase:'requirements',instruction:'Agree on acceptance criteria.'},
      {phase:'implementation',instruction:'Implement the change and its tests.'},
      {phase:'approval',instruction:'Wait for the designated owner to approve this revision.'},
      {phase:'verification',instruction:'Check the exact CI results.'},
      {phase:'handoff',instruction:'Summarize evidence for the reviewer.'}]}},
  assignment:{version:1,organizationId:1,sourceRepositoryId:2,repositoryId:4,minimumRevision:1,base:'main',workflowId:5,jobs:['verify']}
}
function download(text:string,name:string) {
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url
  link.download=name+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function Steps({value,previous}:{value:Preview;previous?:Preview}) {
  const prior=previous?.steps??[]
  return <div className="space-y-3">
    <p className="text-xs text-slate-400">Repository {value.repository} · {value.base} · Policy r{value.revision} · CI {value.workflowId}</p>
    <ol className="divide-y divide-slate-700">{value.steps.map((step,i)=><li key={i} className="py-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-mono text-slate-400">{i+1}</span>
        <strong className="capitalize">{step.phase}</strong>
        <span className="text-xs text-slate-400">{step.local?'Repository':'Organization'}</span>
        {previous && JSON.stringify(step)!==JSON.stringify(prior[i]) && <span className="text-xs text-amber-300">Changed at this position</span>}
      </div>
      <p className="mt-1 break-words text-sm leading-6 text-slate-300">{step.instruction}</p>
      {step.checks?.map(check=><code key={check} className="mr-2 inline-block break-all rounded bg-slate-800 px-2 py-1 text-xs">{check}</code>)}
    </li>)}</ol>
    {prior.length>value.steps.length && <p className="text-amber-300">{prior.length-value.steps.length} fewer steps than the current publication.</p>}
    <details><summary className="cursor-pointer text-sm">Workflow and policy digests</summary>
      <p className="break-all py-2 font-mono text-xs">Workflow {value.workflowDigest}</p>
      <p className="break-all font-mono text-xs">Policy {value.policyDigest}</p>
    </details>
  </div>
}

export function WorkflowRegistry() {
  const [index,setIndex]=useState<WorkflowEvent[]>([])
  const [events,setEvents]=useState<WorkflowEvent[]>([])
  const [more,setMore]=useState(false)
  const [selected,setSelected]=useState<Version|null>(null)
  const [published,setPublished]=useState<Version|null>(null)
  const [tab,setTab]=useState<'history'|'edit'|'import'>('history')
  const [raw,setRaw]=useState('')
  const [checked,setChecked]=useState<Awaited<ReturnType<typeof prepareDraft>>|null>(null)
  const [reason,setReason]=useState('')
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(true)
  const [ready,setReady]=useState(false)
  const latest=events[0]
  const editable=!latest || !['submit','approve'].includes(latest.action)
  const unavailable='Registry unavailable. Check your platform access and reload.'
  async function load(repo?:string) {
    const rows=await listWorkflows()
    if (!rows) throw Error(unavailable)
    setIndex(rows)
    const id=repo??rows[0]?.repository
    if (id) {
      const page=await listHistory(id)
      if (!page?.events.length) throw Error(unavailable)
      const [version,release]=await Promise.all([getVersion(id,page.events[0].version),getVersion(id)])
      if (!version || version.digest!==page.events[0].digest) throw Error(unavailable)
      setSelected(version)
      setEvents(page.events)
      setPublished(release)
      setMore(page.more)
    }
    setReady(true)
    setReason('')
  }
  useEffect(()=>{load().catch(()=>setMessage(unavailable)).finally(()=>setBusy(false))},[])
  async function perform(task:()=>Promise<void>) {
    if (busy) return
    setBusy(true)
    setMessage('')
    try { await task() } catch { setMessage(unavailable) } finally { setBusy(false) }
  }
  function edit(source:string) {
    setTab('edit')
    setReason('')
    setChecked(null)
    setRaw(source)
    setMessage('')
  }
  const target=checked && index.find(row=>row.repository===String(checked.preview.repository))
  async function change(action:Action) {
    await perform(async()=>{
      const draft=action==='draft'?checked:null
      if (action==='draft' && !draft) return
      const repo=draft?String(draft.preview.repository):latest.repository
      const expected=draft?target?.id??'0':latest.id
      const digest=draft?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(draft.configuration))),
        b=>b.toString(16).padStart(2,'0')).join(''):selected!.digest
      const result=await saveTransition({repo,expected,action,digest,reason,configuration:draft?.configuration},
        operatorMutationHeaders()['x-vectalon-csrf']??'')
      if (result!=='ok' && !result.startsWith('published-')) {
        setMessage(result==='conflict'?'Another version or decision arrived. Reload before continuing.':
          result==='reauth-required'||result==='unauthorized'?'Sign in again to confirm this action.':
          result==='invalid'?'Check the version state, reason and configuration.':'Action unconfirmed. Reload the audit trail before retrying.')
        return
      }
      setReady(false)
      await load(repo)
      setTab('history')
      setRaw('')
      setChecked(null)
      setMessage(action==='publish'?'Published. '+refreshMessage(result.slice(10)):'Recorded in version history.')
    })
  }
  function decisions(options:Action[]) {
    if (!options.length) return null
    return <div className="space-y-3 border-t border-slate-700 pt-4">
      <label className="block text-sm">Reason for the audit trail
        <textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} rows={2}
          placeholder="Describe the change or review decision" className="mt-2 block w-full rounded-lg border border-slate-600 bg-slate-950 p-3"/>
      </label>
      <p className="text-xs text-slate-400">Changes require a sign-in within the last five minutes. Platform operators may review their own drafts.</p>
      <div className="flex flex-wrap gap-2">{options.map((action,i)=><button key={action}
        disabled={!ready||busy||reason.trim().length<3} className={i===0?primary:button} onClick={()=>change(action)}>{verbs[action]}</button>)}</div>
    </div>
  }
  return <section className="space-y-5 text-slate-100">
    <div><h1 className="text-2xl font-semibold">Workflow releases</h1>
      <p className="mt-1 text-sm leading-6 text-slate-400">Version repository guidance, review changes and publish an MCP download. GitHub enforcement uses separate signed policies.</p></div>
    <fieldset disabled={busy} className="min-w-0 space-y-5">
      <div className="flex flex-wrap gap-2">
        <button className={tab==='history'?primary:button} onClick={()=>{setTab('history');setReason('');setMessage('')}}>Versions</button>
        <button className={tab==='edit'?primary:button} onClick={()=>raw?setTab('edit'):edit(JSON.stringify(template,null,2))}>Draft editor</button>
        <button className={tab==='import'?primary:button} onClick={()=>{setTab('import');setMessage('')}}>Preview files</button>
        <button className={button} onClick={()=>perform(()=>load(latest?.repository))}>Refresh</button>
      </div>
      {tab==='import' && <WorkflowPreview onImport={edit}/>}
      {tab==='edit' && <div className={panel}>
        <h2 className="font-semibold">New immutable version</h2>
        <p className="text-sm text-slate-300">Replace sample IDs with the intended GitHub IDs. Save sends both unsigned documents to the private registry. Never include keys, credentials or source code.</p>
        <label className="block text-sm">Organization and assignment JSON
          <textarea className="mt-2 block w-full rounded-lg border border-slate-600 bg-slate-950 p-3 font-mono text-xs leading-5"
            rows={16} spellCheck={false} value={raw} onChange={e=>{setRaw(e.target.value);setChecked(null);setReason('')}}/>
        </label>
        <button className={button} onClick={()=>perform(async()=>{
          try {setChecked(await prepareDraft(raw))} catch(e) {setMessage(e instanceof Error?e.message:'Invalid draft.')}
        })}>Validate and preview</button>
        {checked && <><Steps value={checked.preview} previous={published?.preview.repository===checked.preview.repository?published.preview:undefined}/>
          {target && ['submit','approve'].includes(target.action)?<p>Finish the current review or request changes before saving a new version.</p>:
            <><p className="text-sm">Save as v{(target?.version??0)+1} for repository {checked.preview.repository}</p>{decisions(['draft'])}</>}</>}
      </div>}
      {tab==='history' && ready && !latest && <div className={panel}>
        <h2 className="font-semibold">No saved versions yet</h2><p>Start in the draft editor or preview your existing organization and assignment files.</p>
      </div>}
      {tab==='history' && latest && selected && <>
        <label className="block text-sm">Repository
          <select className="ml-3 rounded bg-slate-800 p-2" value={latest.repository} onChange={e=>{const repo=e.target.value;void perform(()=>load(repo))}}>
            {index.map(row=><option key={row.repository} value={row.repository}>{row.repository} · v{row.version} · {labels[row.action]}</option>)}
          </select>
        </label>
        {published && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-700 bg-emerald-950/40 p-4">
          <strong>Published · {published.preview.name} v{published.version}</strong>
          <RefreshRuns repo={String(published.preview.repository)} key={published.preview.repository+"/"+published.version}/>
          <AgentSetup key={published.preview.repository+"-"+published.version+"-"+published.digest} release={published}/>
          <button className={button} onClick={()=>download(JSON.stringify(published.preview.config),'workflow')}>Download workflow.json</button>
        </div>}
        <article className={panel}>
          <h2 className="text-lg font-semibold">{selected.preview.name} v{selected.version} · {labels[events.find(e=>e.version===selected.version)!.action]}</h2>
          <Steps value={selected.preview} previous={selected.version===latest.version?published?.preview:undefined}/>
          <details><summary className="cursor-pointer text-sm">Inspect exact configuration</summary>
            <pre className="mt-2 max-h-80 overflow-auto rounded bg-slate-950 p-3 text-xs">{JSON.stringify(JSON.parse(selected.configuration),null,2)}</pre>
            <p className="mt-2 break-all font-mono text-xs">Version SHA-256 {selected.digest}</p>
          </details>
          <div className="flex flex-wrap gap-3">
            {editable && <button className={button} onClick={()=>edit(JSON.stringify(JSON.parse(selected.configuration),null,2))}>Copy to new version</button>}
            <button className={button} onClick={()=>download(selected.configuration,'configuration-v'+selected.version)}>Export configuration</button>
          </div>
          {selected.version===latest.version && decisions(controls[latest.action])}
        </article>
        <div className={panel}><h2 className="font-semibold">Audit trail</h2>
          <ol className="divide-y divide-slate-700">{events.map(event=><li key={event.id} className="py-3 text-sm">
            <button className="font-semibold underline underline-offset-4" onClick={()=>perform(async()=>{
              const row=await getVersion(event.repository,event.version)
              if (!row || row.digest!==event.digest) throw Error()
              setSelected(row);setReason('')
            })}>v{event.version} · {labels[event.action]}</button>
            <span className="ml-2 text-slate-400">@{event.login} · GitHub {event.subject}</span>
            <p className="mt-1 whitespace-pre-wrap break-words">{event.reason}</p>
            <p className="mt-1 text-xs text-slate-400">{new Date(event.at).toISOString()} · #{event.id} · {event.digest.slice(0,12)}</p>
          </li>)}</ol>
          {more && <button className={button} onClick={()=>perform(async()=>{
            const page=await listHistory(latest.repository,events[events.length-1].id)
            if (!page) throw Error()
            setEvents([...events,...page.events]);setMore(page.more)
          })}>Earlier events</button>}
        </div>
      </>}
    </fieldset>
    <p role="status" className="sticky bottom-3 rounded-lg bg-slate-900 text-sm text-amber-200">{busy?'Working…':message}</p>
  </section>
}

function refreshMessage(status:string|null) {
  if (status==='requested') return 'GitHub accepted the refresh request. Check Actions for the outcome.'
  if (status==='unconfigured') return 'Immediate refresh is unavailable. Check repository enrollment and VECTALON_REFRESH_TOKEN.'
  return 'Refresh unconfirmed. Check GitHub Actions and retry.'
}

function AgentSetup({release}:{release:Version}) {
  const [grant,setGrant]=useState<Awaited<ReturnType<typeof grantWorkflowRead>>>()
  const repo=String(release.preview.repository)
  const [tokens,setTokens]=useState<Awaited<ReturnType<typeof workflowTokens>>>()
  const [label,setLabel]=useState('')
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const csrf=()=>operatorMutationHeaders()['x-vectalon-csrf']??''
  async function update(action:'issue'|'refresh'|'revoke'|'probe',id='') {
    setBusy(true)
    setMessage('')
    try {
      if (action==='probe') {
        const result=await checkRevocation(repo,release.version,csrf())
        if (!result) setMessage('Check unavailable. Confirm the production release and sign in again.')
        else setMessage([
          result.verified?'Revocation verified.':'Revocation check incomplete.',
          'Feed responses '+(result.statuses.join(' → ')||'unavailable')+'.',
          result.remaining.length?'Cleanup unconfirmed for '+result.remaining.join(', ')+'. Review the token list.':'',
          result.refresh?refreshMessage(result.refresh):'No dispatch confirmed.',
          result.requestId?'Request ID '+result.requestId:''
        ].join(' '))
      } else if (action==='issue') {
        const issued=await grantWorkflowRead(repo,release.version,label.trim(),csrf())
        setGrant(issued)
        if (issued) setLabel('')
      } else if (action==='revoke') {
        const status=await revokeWorkflowRead(repo,release.version,id,csrf())
        if (grant?.id===id) setGrant(undefined)
        setMessage(status?'Revoked. '+refreshMessage(status):'Revocation unconfirmed. Sign in again and reload.')
      } else setMessage(refreshMessage(await retryRefresh(repo,csrf())))
      setTokens(await workflowTokens(repo,release.version))
    } catch { setMessage('Action unconfirmed. Reload the token list before retrying.') }
    finally { setBusy(false) }
  }
  return <details className="w-full min-w-0 text-sm" onToggle={event=>{if (!event.currentTarget.open) setGrant(undefined); else void workflowTokens(repo,release.version).then(setTokens).catch(()=>setTokens(null))}}>
    <summary className="cursor-pointer">Connect an MCP agent</summary>
    <p className="my-2">Store the read token in VECTALON_WORKFLOW_TOKEN in the trusted launcher. It expires after seven days or when superseded. Keep it out of prompts and project files.</p>
    <code className="break-all">node /absolute/path/tools/mcp/server.mjs --published {repo}</code>
    <p className="my-2">For signed enforcement append <code>--pr OWNER/REPO NUMBER HEAD_SHA</code> and supply VECTALON_GITHUB_TOKEN. Both signed documents must match this release.</p>
    <p className="my-2">Enrolled GitHub gates use short-lived job credentials. Issue a token here for your MCP launcher.</p>
    <label className="block">Token name
      <input className="block my-2 rounded bg-slate-900 px-3 py-2" maxLength={80} placeholder="Agent name" value={label} onChange={e=>setLabel(e.target.value)}/>
    </label>
    <button disabled={busy||!label.trim()} className={button} type="button" onClick={()=>update('issue')}>Issue token</button>
    <button disabled={busy} className={button} type="button" onClick={()=>update('refresh')}>Refresh GitHub statuses</button>
    <div className="mt-3">
      <p>Test two disposable five-minute tokens against the live feed. This records both grants, revokes them and requests a GitHub refresh.</p>
      <button disabled={busy} className={button} type="button" onClick={()=>update('probe')}>Verify live revocation</button>
    </div>
    {grant===null && <p role="alert">Sign in again and reload the latest release.</p>}
    {grant && <label className="block my-3">Copy now. Closing this panel hides the token.
      <textarea spellCheck={false} className="w-full bg-transparent" aria-label="Read token" readOnly onFocus={e=>e.target.select()} value={grant.token}/>
    </label>}
    <p role="status">{message}</p>
    {tokens===null && <p role="alert">Token history unavailable.</p>}
    {tokens?.map(item=><div className="border-t border-emerald-700 py-2 break-words" key={item.id}>
      <strong>{item.label}</strong> · {item.id.slice(0,8)} · issued by {item.issuer} · expires {item.expires}
      {item.revoker?' · Revoked by '+item.revoker:item.expired?' · Expired':
        <button className={button} type="button" disabled={busy} onClick={()=>{
          if (window.confirm('Revoke '+item.label+' ('+item.id.slice(0,8)+')?')) void update('revoke',item.id)
        }}>Revoke</button>}
    </div>)}
  </details>
}

function RefreshRuns({repo}:{repo:string}) {
  const [rows,setRows]=useState<Awaited<ReturnType<typeof refreshHistory>>>()
  const [loading,setLoading]=useState(false)
  async function reload() {
    setLoading(true)
    try { setRows(await refreshHistory(repo)) }
    catch { setRows(null) }
    finally { setLoading(false) }
  }
  return <details className="w-full text-sm" onToggle={event=>{if(event.currentTarget.open)void reload()}}>
    <summary className="cursor-pointer">GitHub refresh history</summary>
    <p className="my-2">Latest five main runs. A successful publish job can post a failing PR status. Follow the run link to check the decision.</p>
    <button type="button" className={button} disabled={loading} onClick={reload}>{loading?'Checking GitHub…':'Reload history'}</button>
    {rows===null && <p role="alert">History unavailable. Check Actions access or sign in again.</p>}
    {rows?.length===0 && <p>No refresh runs found.</p>}
    {rows?.map(row=><article key={row.id} className="mt-3 border-t border-emerald-800 pt-2">
      <a className="underline" href={row.url} target="_blank" rel="noopener noreferrer">Run {row.id} · attempt {row.attempt}</a>
      <p>{row.created} · {row.event} · {row.state}</p>
      {row.decisions===null?<p>Job history incomplete.</p>:row.decisions.length===0?
        <p>{row.skipped?'Refresh skipped.':'No PR evaluation reported.'}</p>:
        row.decisions.map(item=><p key={item.pr}>PR #{item.pr} · evaluation {item.evaluate??'unknown'} · publication {item.publish??'unreported'}</p>)}
    </article>)}
  </details>
}
