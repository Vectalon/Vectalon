'use client'

import { useEffect, useState } from 'react'
import { GitBranch, SlidersHorizontal, ClipboardText, Code, GitMerge, Play, Pause, ListChecks, UserCircleCheck, CheckCircle, Check, CircleDashed, ArrowRight } from '@phosphor-icons/react'
import { WorkflowBuilder } from './WorkflowBuilder'
import { ReviewExample } from './ReviewExample'

const stages = [
  { name: 'Issue', Icon: CircleDashed, detail: 'Allow customers to export invoices as CSV. Keep the current filters and column order.' },
  { name: 'Plan', Icon: ClipboardText, detail: 'Identify the invoice fields, define the CSV format and plan a test for filtered exports.' },
  { name: 'Implement', Icon: Code, detail: 'The agent adds the export action and a regression test for filtered invoices.' },
  { name: 'CI checks', Icon: ListChecks, detail: 'CI runs the export tests on the proposed commit. The agent cannot certify its own work.' },
  { name: 'Approval', Icon: UserCircleCheck, detail: 'A reviewer checks the diff against the request and approves this revision.' },
  { name: 'Merge', Icon: GitMerge, detail: 'Both gates passed for this commit. A maintainer can merge the pull request on GitHub.' },
]
const views = ['Workflow', 'Builder', 'Evidence']
const icons = [GitBranch, SlidersHorizontal, CheckCircle]

function Run() {
  const [step, setStep] = useState(2)
  const [playing, play] = useState(false)
  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => {
      if (step === stages.length - 2) play(false)
      setStep(step + 1)
    }, 2400)
    return () => clearTimeout(timer)
  }, [step, playing])

  return <>
    <div className="canvas">
      <svg aria-hidden viewBox="0 0 1000 300" preserveAspectRatio="none">
        <path d="M100 150H470 M470 150H552Q570 150 570 132V93Q570 75 588 75H722Q792 75 792 93V132Q792 150 810 150H900 M470 150H552Q570 150 570 168V207Q570 225 588 225H770Q792 225 792 207V168Q792 150 810 150H900"/>
      </svg>
      {stages.map(({name, Icon}, i) => (
        <button key={name} aria-pressed={step === i} onClick={() => { play(false); setStep(i) }}>
          <Icon size={26} weight="duotone" aria-hidden/>
          {name}
          {step > i && <span aria-label="Completed"><Check size={12} weight="bold"/></span>}
        </button>
      ))}
    </div>
    <div className="step">
      <button className="play" aria-label={playing ? 'Pause example' : 'Play example from start'} onClick={() => { if (!playing) setStep(0); play(!playing) }}>
        {playing ? <Pause weight="fill"/> : <Play weight="fill"/>}
      </button>
      <div aria-live="polite"><strong>{step+1} / 6 · {stages[step].name}</strong><p>{stages[step].detail}</p></div>
      <button aria-label="Next step" onClick={() => {play(false); setStep((step+1)%stages.length)}}><ArrowRight size={20}/></button>
    </div>
  </>
}

export function WorkflowStudio() {
  const [view, select] = useState(0)
  return <section id="workflow" className="workbench" aria-label="Explore Vectalon">
    <div className="viewbar">
      {views.map((label,i) => {
        const Icon = icons[i]
        return <button key={label} aria-pressed={view===i} onClick={()=>select(i)}><Icon size={19}/>{label}</button>
      })}
      <span>{['Example run · CSV export','Local draft','Sample pull requests'][view]}</span>
    </div>
    {view===0 && <Run/>}
    <div hidden={view!==1}><WorkflowBuilder compact/><a className="expand" href="/demo">Open full builder with a fresh template</a></div>
    <div hidden={view!==2}><ReviewExample/></div>
  </section>
}
