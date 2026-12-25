'use client'

import { useState } from 'react'

const choices = [
  'Lint', 'Type check', 'Unit tests', 'Integration tests', 'API compatibility',
  'Accessibility', 'Security scan', 'Migration dry run', 'Production build', 'End-to-end tests',
  'Documentation checks', 'Custom check',
]

export function RequiredJobs() {
  const [selected, setSelected] = useState<string[]>([])
  return <fieldset className="required-jobs">
    <legend>Additional steps to enforce</legend>
    <p>Each selected step requires a successful GitHub Actions job. Match its name exactly in the assigned workflow. Existing requirements stay in place.</p>
    <div className="job-options">
      {choices.map(name=><label key={name}>
        <input type="checkbox" checked={selected.includes(name)} onChange={event=>{
          setSelected(event.target.checked ? [...selected,name] : selected.filter(item=>item!==name))
        }} />
        {name}
      </label>)}
    </div>
    {selected.map(name=><label key={name} className="job-name">
      {name} · GitHub job name
      <input name="requiredJob" required maxLength={100} defaultValue={name==='Custom check'?'':name} />
    </label>)}
    <p role="status">{selected.length} added. The combined limit is 12 distinct jobs.</p>
  </fieldset>
}
