'use client'

import { useRef, useState, type FormEvent } from 'react'
import { previewWorkflow, withRequiredJobs } from '../lib/workflow-preview'
import { RequiredJobs } from './RequiredJobs'

const examplePolicy = {
  version:1, revision:1, organizationId:101, sourceRepositoryId:102, ownerId:103,
  allowOwnerAuthor:false, ciPath:'.github/workflows/ci.yml',
  workflow:{version:1,name:'change',steps:[
    {phase:'requirements',instruction:'Define acceptance criteria and exclusions.'},
    {phase:'plan',instruction:'Describe the change, tests and rollback plan.'},
    {phase:'approval',instruction:'Request a decision from the designated owner.'},
    {phase:'implementation',instruction:'Implement the reviewed scope.'},
    {phase:'verification',instruction:'Check CI for the exact revision.'},
    {phase:'handoff',instruction:'Report the result and unresolved risks.'},
  ]},
}
const exampleRule = {version:1,organizationId:101,sourceRepositoryId:102,repositoryId:104,
  minimumRevision:1,base:'main',workflowId:105,jobs:['verify']}
const download = (data:unknown) => 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(data,null,2)+'\n')

async function read(value:FormDataEntryValue|null) {
  if (!(value instanceof File) || !value.size || value.size>65536) throw Error('Choose two JSON files, each up to 64 KiB.')
  try { return JSON.parse(await value.text()) as unknown }
  catch { throw Error('One of the selected files contains invalid JSON.') }
}

export function WorkflowPreview({onImport}:{onImport?:(text:string)=>void}) {
  const [reset,setReset]=useState(0)
  const generation=useRef(0)
  const [draft,setDraft]=useState<Awaited<ReturnType<typeof previewWorkflow>> & {
    organization:unknown; assignment:ReturnType<typeof withRequiredJobs>; sample:boolean
  } | null>(null)
  const [message,setMessage]=useState('')
  function clear() {
    generation.current++
    setDraft(null)
    setMessage('')
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    clear()
    const id=generation.current
    const data=new FormData(event.currentTarget)
    const sample=!onImport && (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='sample'
    setMessage('Reading files…')
    try {
      const organization=sample?examplePolicy:await read(data.get('org'))
      const assignment=withRequiredJobs(sample?exampleRule:await read(data.get('rule')), data.getAll('requiredJob').map(String))
      const result=await previewWorkflow(organization,assignment)
      if (generation.current!==id) return
      setDraft({...result,organization,assignment,sample})
      setMessage('')
    } catch (error) {
      if (generation.current===id) setMessage(error instanceof Error ? error.message : 'Preview unavailable.')
    }
  }
  return <section id="enforce" className={onImport?"space-y-6 text-slate-200":"space-y-6 gate-planner"}>
    <div>
      {onImport ? <h1 className="text-2xl font-semibold text-white">Workflow preview</h1> : <h2 className="text-2xl font-semibold">Enforce repository checks</h2>}
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Choose the steps that must pass before handoff. Load your unsigned organization policy and repository assignment to preview the result. Files stay in this tab during preview. Never select a signing key.</p>
    </div>
    <form onSubmit={submit} onReset={()=>{clear();setReset(n=>n+1)}} onChange={clear} className="rounded-xl border border-slate-700 bg-slate-900 p-5">
      <RequiredJobs key={reset} />
      <div className="grid gap-5 lg:grid-cols-2">
        {(['org','rule'] as const).map(key=><label key={key} className="min-w-0 text-sm font-medium">
          {key==='org'?'Organization policy':'Repository assignment'}
          <input name={key} type="file" accept=".json,application/json" required className="mt-2 block w-full text-xs text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-slate-700 file:px-3 file:py-2 file:text-white" />
        </label>)}
      </div>
      <div className="mt-5 flex flex-wrap gap-4 text-sm">
        <button className="rounded-lg bg-white px-4 py-2 font-semibold text-slate-950" type="submit">Preview steps</button>
        {!onImport && <button type="submit" value="sample" formNoValidate className="rounded-lg px-4 py-2 font-semibold">Try example files</button>}
        <button type="reset" className="text-slate-300">Reset</button>
      </div>
      <p role="status" className="mt-2 text-sm text-amber-300">{message}</p>
    </form>
    {draft && <div aria-live="polite" className="space-y-4">
      {onImport && <button type="button" onClick={()=>onImport(JSON.stringify({organization:draft.organization,assignment:draft.assignment},null,2))} className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-950">Open in draft editor</button>}
      {draft.sample && <p><strong>Example only.</strong> Replace the example IDs, workflow path and job names with your project’s values before review.</p>}
      <div className="flex flex-wrap gap-4">
        {draft.sample && <a className="btn-primary" download="organization.example.json" href={download(draft.organization)}>Download example policy</a>}
        <a className="btn-primary" download={draft.sample?'assignment.example.json':'assignment.json'} href={download(draft.assignment)}>Download {draft.sample?'example':'unsigned'} assignment</a>
      </div>
      <h2 className="text-xl font-semibold">{draft.name} · {draft.steps.length} steps</h2>
      <p className="text-sm text-slate-400">Repository {draft.repository} · {draft.base} · Policy revision {draft.revision} · CI workflow {draft.workflowId}</p>
      <p className="text-sm text-amber-300">Draft only. Review, sign and deploy this assignment before the new checks take effect. Job existence and CI results have not been verified.</p>
      <ol className="divide-y divide-slate-800">{draft.steps.map((s,i)=><li key={i} className="flex gap-4 py-4">
        <span className="shrink-0 font-mono text-sm text-slate-400">{String(i+1).padStart(2,'0')}</span>
        <div className="min-w-0 break-words">
          <h3 className="font-semibold capitalize">{s.phase} <span className="ml-2 text-xs font-normal text-slate-400">{s.local?'Repository':'Organization'}</span></h3>
          <p className="mt-1 text-sm text-slate-300">{s.instruction}</p>
          {s.checks?.map(check=><code key={check} className="mr-2 mt-2 inline-block rounded bg-slate-800 px-2 py-1 text-xs">{check}</code>)}
        </div>
      </li>)}</ol>
      <details><summary className="cursor-pointer text-sm">Compare with the managed launcher</summary>
        <dl className="mt-3 break-all text-xs"><dt>Workflow digest</dt><dd className="mb-3 font-mono">{draft.workflowDigest}</dd><dt>Policy digest</dt><dd className="font-mono">{draft.policyDigest}</dd></dl>
      </details>
    </div>}
  </section>
}
