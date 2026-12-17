'use client'

import { useState } from 'react'
import example from '../../../tools/mcp/example.json'

const presets = {
  Angular: 'Component tests, Production build',
  JavaScript: 'Unit tests, Lint',
  TypeScript: 'Type check, Integration tests',
  Swift: 'Swift tests, Build',
  Ruby: 'Ruby tests, Style checks',
  Custom: 'Project tests',
}

export function WorkflowBuilder({ compact = false }: { compact?: boolean }) {
  const [project, setProject] = useState<keyof typeof presets>('TypeScript')
  const [labels, setLabels] = useState<string>(presets.TypeScript)
  const [approval, setApproval] = useState(true)
  const [instructions, setInstructions] = useState(example.steps.map(step => step.instruction))
  const checks = [...new Set(labels.split(',').map(label => label.trim()).filter(Boolean))]
  const steps = example.steps.map((step, i) => ({
    ...step, instruction: instructions[i].trim(), ...(step.phase === 'verification' ? { checks } : {}),
  })).filter(step => approval || step.phase !== 'approval')
  const valid = steps.every(step => step.instruction) && checks.length > 0 && checks.length <= 12 && checks.every(label => label.length <= 120)
  const json = JSON.stringify({ version: 1, name: 'feature', steps }, null, 2)

  return (
    <div className="proof builder">
      <div className="record">
        <div className="revision"><strong>Feature workflow</strong><code>{steps.length} steps</code></div>
        <label>Project example
          <select value={project} onChange={event => {
            const key = event.target.value as keyof typeof presets
            setProject(key)
            setLabels(presets[key])
          }}>
            {Object.keys(presets).map(name => <option key={name}>{name}</option>)}
          </select>
        </label>
        <label>Check labels, separated by commas
          <input value={labels} onChange={event => setLabels(event.target.value)} />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={approval} onChange={event => setApproval(event.target.checked)} />
          Request plan approval before editing
        </label>
        {compact ? (
          <p className="my-5 text-sm leading-7">{steps.map(step => step.phase).join(' → ')}</p>
        ) : (
          example.steps.map((step, i) => step.phase === 'approval' && !approval ? null : (
            <label key={step.phase}>{step.phase}
              <textarea rows={2} maxLength={500} value={instructions[i]} onChange={event =>
                setInstructions(instructions.map((value, j) => j === i ? event.target.value : value))
              } />
            </label>
          ))
        )}
        {valid ? (
          <a className="btn-primary mt-4" download="workflow.json" href={'data:application/json;charset=utf-8,' + encodeURIComponent(json)}>Download workflow.json</a>
        ) : (
          <p role="alert">Fill in each instruction and provide 1–12 check labels of up to 120 characters each.</p>
        )}
        {!compact && <details className="mt-5"><summary>Inspect JSON</summary><pre>{json}</pre></details>}
      </div>
    </div>
  )
}
