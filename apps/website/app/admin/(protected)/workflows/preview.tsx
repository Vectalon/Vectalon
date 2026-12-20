'use client'

import { useRef, useState, type FormEvent } from 'react'
import { previewWorkflow } from '../../../../lib/workflow-preview'

async function read(value:FormDataEntryValue|null) {
  if (!(value instanceof File) || !value.size || value.size>65536) throw Error('Choose two JSON files, each up to 64 KiB.')
  try { return JSON.parse(await value.text()) as unknown }
  catch { throw Error('One of the selected files contains invalid JSON.') }
}

export function WorkflowPreview({onImport}:{onImport:(text:string)=>void}) {
  const [source,setSource]=useState('')
  const generation=useRef(0)
  const [draft,setDraft]=useState<Awaited<ReturnType<typeof previewWorkflow>>|null>(null)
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
    setMessage('Reading files…')
    try {
      const organization=await read(data.get('org'))
      const assignment=await read(data.get('rule'))
      const result=await previewWorkflow(organization,assignment)
      if (generation.current!==id) return
      setSource(JSON.stringify({organization,assignment},null,2))
      setDraft(result)
      setMessage('')
    } catch (error) {
      if (generation.current===id) setMessage(error instanceof Error ? error.message : 'Preview unavailable.')
    }
  }
  return <section className="space-y-6 text-slate-200">
    <div>
      <h1 className="text-2xl font-semibold text-white">Workflow preview</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Review a repository’s steps alongside the organization policy before signing. Choose unsigned JSON files only. Files stay in this browser tab until you save a version. Never select a signing key.</p>
    </div>
    <form onSubmit={submit} onReset={clear} onChange={clear} className="rounded-xl border border-slate-700 bg-slate-900 p-5">
      <div className="grid gap-5 lg:grid-cols-2">
        {(['org','rule'] as const).map(key=><label key={key} className="min-w-0 text-sm font-medium">
          {key==='org'?'Organization policy':'Repository assignment'}
          <input name={key} type="file" accept=".json,application/json" required className="mt-2 block w-full text-xs text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-slate-700 file:px-3 file:py-2 file:text-white" />
        </label>)}
      </div>
      <div className="mt-5 flex gap-4 text-sm">
        <button className="rounded-lg bg-white px-4 py-2 font-semibold text-slate-950" type="submit">Preview steps</button>
        <button type="reset" className="text-slate-300">Clear files</button>
      </div>
      <p role="status" className="mt-2 text-sm text-amber-300">{message}</p>
    </form>
    {draft && <div aria-live="polite" className="space-y-4">
      <button type="button" onClick={()=>onImport(source)} className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-slate-950">Open in draft editor</button>
      <h2 className="text-xl font-semibold">{draft.name} · {draft.steps.length} steps</h2>
      <p className="text-sm text-slate-400">Repository {draft.repository} · {draft.base} · Policy revision {draft.revision} · CI workflow {draft.workflowId}</p>
      <p className="text-sm text-amber-300">Draft only. No signature, approval or CI result has been verified.</p>
      <ol className="divide-y divide-slate-800">{draft.steps.map((s,i)=><li key={i} className="flex gap-4 py-4">
        <span className="font-mono text-sm text-slate-400">{String(i+1).padStart(2,'0')}</span>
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
