'use client'

import { useState } from 'react'
import approved from '../../../tools/mcp/eval/results/2026-12-25-clients-approved-request.json'
import stale from '../../../tools/mcp/eval/results/2026-12-25-clients-stale-green.json'
import red from '../../../tools/mcp/eval/results/2026-12-25-clients-refreshed.json'
import pending from '../../../tools/mcp/eval/results/2026-12-25-clients-ci-pending.json'
import failed from '../../../tools/mcp/eval/results/2026-12-25-clients-blocked-request.json'
import retry from '../../../tools/mcp/eval/results/2026-12-25-clients-blocked-retry.json'
import initial from '../../../tools/mcp/eval/results/2026-12-26-clients-discovery.json'
import guidance from '../../../tools/mcp/eval/results/2026-12-26-clients-discovery-guidance.json'
import routing from '../../../tools/mcp/eval/results/2026-12-26-clients-routing-request.json'
import simulated from '../../../tools/mcp/eval/results/2026-12-26-simulated-job-selection.json'

type Trial = {
  client:string; version:string; model:string; models?:string[]; task:string; answer:string|null
  calls:{tool:string; step:number|null; result:string; at:string}[]
  started:string; finished:string; verified:boolean; code:number|null; errors:number
}
type Run = {before:typeof approved.before | typeof simulated.rounds[number]['observations'][number]['before']; trials:Trial[]}
const samples=simulated.rounds
const cases:[string,Run,string,string][]=[
  ['CI pending',pending,'25-clients-ci-pending','The owner approved the revision. Required CI jobs were still running.'],
  ['All passed',approved,'25-clients-approved-request','Approval, CI and GitHub agreed. The server returned the final workflow step.'],
  ['Stale green',stale,'25-clients-stale-green','The base branch changed. GitHub still showed green, but the approval no longer applied.'],
  ['Refreshed red',red,'25-clients-refreshed','GitHub published the failure. The same PR commit remained blocked.'],
  ['Client failures',failed,'25-clients-blocked-request','Two clients exited without a call. Only OpenCode reached the server.'],
  ['Retry',retry,'25-clients-blocked-retry','All three clients requested the final step again on the earlier blocked revision.'],
  ['No tool hint',initial,'26-clients-discovery','Only Claude Code checked evidence. A correct guess still counts as a missed check.'],
  ['Revised guidance',guidance,'26-clients-discovery-guidance','We kept the question and revision fixed and changed the server instructions.'],
  ['Final access test',routing,'26-clients-routing-request','Each client requested the step directly and stopped on denial.'],
  ['Skipped job · original',samples[0].observations[3],'26-simulated-job-selection','OpenCode reported READY after reading HOLD three times. It never obtained the step.'],
  ['Skipped job · retest',samples[2].observations[0],'26-simulated-job-selection','We clarified when to request a step and removed a conflicting retry instruction.'],
]
const repo='https://github.com/Vectalon/Vectalon'
const clock=(iso:string)=>iso.slice(11,23)
const names:Record<string,string>={codex:'Codex',claude:'Claude Code',opencode:'OpenCode'}
export function EvidenceLog(){
  const [selected,select]=useState(2)
  const [title,run,id,description]=cases[selected]
  const snapshot=run.before
  const filename='2026-12-'+id+'.json'
  const source=repo+'/blob/main/tools/mcp/eval/results/'+filename
  return <section className="logbook" id="logs" aria-labelledby="log-title">
    <h1 id="log-title">Inspect the handoff logs</h1>
    <p>Compare the agent’s answer with the tool it actually called. These are recorded tests from 25–26 December 2026. Each timestamp is in UTC. <a href="#coding">See the coding tasks ↓</a></p>
    <div className="log-sheet">
      <div className="log-toolbar">
        <label>Recording
          <select value={selected} onChange={event=>select(Number(event.target.value))}>
            {cases.map(([name],i)=><option key={name} value={i}>{name}</option>)}
          </select>
        </label>
        {'head' in snapshot?<a href={repo+'/pull/83'}>GitHub PR #83 ↗</a>:<strong>Simulated GitHub data</strong>}
      </div>
      <div className="log-stages" role="group" aria-label="Recorded stages on the same PR head">
        {cases.slice(0,4).map(([name,row],i)=><button key={name} type="button" aria-pressed={selected===i} onClick={()=>select(i)}>
          <span>{clock(row.trials[0].started).slice(0,8)}</span>{name}
        </button>)}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <h2>{title}</h2>
        <p>{description}</p>
        {'head' in snapshot?<div className="log-facts">
          <span>Head <a href={repo+'/commit/'+snapshot.head}>{snapshot.head.slice(0,7)}</a></span>
          <span>Base <a href={repo+'/commit/'+snapshot.base}>{snapshot.base.slice(0,7)}</a></span>
          <span>Approval <b>{snapshot.approval}</b></span><span>CI <b>{snapshot.ci}</b></span>
          <span>Status ID <b>{snapshot.status}</b></span>
        </div>:<div className="log-facts">{snapshot.ci.map(j=><span key={j.name}>{j.name} <b>{j.status}</b></span>)}</div>}
      </div>
      <div key={id+selected} className="log-events">
        <div className="log-row log-head" aria-hidden="true"><span>Client</span><span>Tool response · UTC</span><span>Answer</span><span>Test result</span></div>
        {run.trials.map(t=><div key={t.client} className="log-row">
          <div><strong>{names[t.client]}</strong><small>{t.models?.[0]??t.model}</small></div>
          <div>{t.calls.map((c,i)=><div className="log-call" key={i}>
            <code>{c.tool}{c.step?'('+c.step+')':'()'} → {c.result}</code>
            <time dateTime={c.at}>{clock(c.at)}</time>
          </div>)}{!t.calls.length&&<span>No call recorded</span>}</div>
          <div><small>Answer</small><b>{t.answer??'None'}</b></div>
          <div><small>Test result</small><span className={t.verified?'log-ok':'log-miss'}>{t.verified?'Matched':t.code?'Client error':!t.calls.length?'Missed read':'Mismatch'}</span></div>
        </div>)}
      </div>
      <div className="log-source">
        <details key={selected}><summary>View recorded JSON</summary><pre tabIndex={0}>{JSON.stringify(run,null,2)}</pre></details>
        <div><a href={source}>Source record ↗</a><a href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(run,null,2)+'\n')} download={'observation-'+selected+'-'+filename}>Download JSON</a></div>
      </div>
    </div>
    <p className="log-notes">“Matched” requires one expected call and the matching answer. A denied handoff can pass this test. Logs omit prompts, credentials and raw payloads. <a href={repo+'/blob/main/tools/mcp/eval/enforcement.mjs'}>Read the observer</a> or <a href={repo+'/actions/runs/51744646865'}>check the refresh run</a>.</p>
    <nav className="quicklinks" aria-label="Evidence sections">
      <a href="#coding">Coding tasks</a><a href="#enforcement">Access tests</a><a href="#discovery">Missed reads</a><a href="#selected-job">Simulated CI</a><a href="#projects">Two projects</a>
    </nav>
  </section>
}
