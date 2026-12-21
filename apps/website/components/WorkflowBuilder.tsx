'use client'

import { useEffect, useState } from 'react'
import example from '../../../tools/mcp/example.json'

const presets = {
  Angular: 'Component tests, Production build',
  JavaScript: 'Unit tests, Lint',
  TypeScript: 'Type check, Integration tests',
  Swift: 'Swift tests, Build',
  Ruby: 'Ruby tests, Style checks',
  Custom: 'Project tests',
}

function MinimumDownload({ name, phases, checks }: { name: string; phases: string[]; checks: string[] }) {
  const [revision, setRevision] = useState('1')
  const [fingerprint, setFingerprint] = useState({ text: '', digest: '' })
  const number = Number(revision)
  const valid = Number.isInteger(number) && number > 0 && number <= 2147483647
  const text = JSON.stringify({
    version: 1, revision: number, workflow: name, requiredPhases: phases, requiredChecks: checks,
  }, null, 2) + '\n'

  useEffect(() => {
    if (!valid || !globalThis.crypto?.subtle) return
    let active = true
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(bytes => {
      const digest = Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('')
      if (active) setFingerprint({ text, digest })
    }).catch(() => { if (active) setFingerprint({ text, digest: '' }) })
    return () => { active = false }
  }, [text, valid])

  return (
    <details className="mt-5">
      <summary>Draft a team minimum</summary>
      <p className="mt-3 text-sm">Require the phases above in order and keep all selected check labels. Instruction text stays out of the minimum. A team owner must review the draft and distribute the fingerprint separately.</p>
      <label>Policy revision
        <input type="number" min={1} max={2147483647} value={revision} onChange={event => setRevision(event.target.value)} />
      </label>
      {valid ? (
        <>
          <pre>{text}</pre>
          <a className="text-brand underline" download="minimum.json" href={'data:application/json;charset=utf-8,' + encodeURIComponent(text)}>Download minimum.json</a>
          <p className="mt-3 text-sm">SHA-256 fingerprint</p>
          <code className="block break-all text-xs">{fingerprint.text === text && fingerprint.digest || 'Verify the downloaded file locally.'}</code>
          <a className="mt-3 block text-brand underline" href="/docs#minimum">Configure a trusted minimum</a>
        </>
      ) : <p role="alert">Choose an integer between 1 and 2147483647.</p>}
    </details>
  )
}

const defaults = Object.fromEntries([
  ...example.steps.map(step => [step.phase, step.instruction]),
  ['design', 'Explain design tradeoffs and compatibility risks.'],
  ['documentation', 'Update usage examples and document limitations.'],
  ['handoff', 'Summarize the change, outstanding risks and follow-up owners.'],
])
const templates = {
  feature: example.steps.map(step => step.phase),
  fix: ['requirements', 'plan', 'implementation', 'verification', 'review'],
  docs: ['requirements', 'documentation', 'verification', 'review'],
  review: ['requirements', 'verification', 'review', 'handoff'],
}
type Template = keyof typeof templates
const overrides: Record<Template, Record<string, string>> = {
  feature: {},
  fix: {
    requirements: 'Capture the failing behavior, expected result and minimal reproduction.',
    implementation: 'Add a regression test that fails before the fix. Make the smallest correction.',
  },
  docs: {
    requirements: 'Identify the reader and the question this edit should answer.',
    verification: 'Check links and examples against the current release.',
  },
  review: {
    requirements: 'Read the acceptance criteria and identify the revision to review.',
    verification: 'Collect independent check results. Flag missing and stale evidence.',
    review: 'Report correctness risks with file references. Do not edit the repository.',
  },
}

function draft(template: Template) {
  return {
    name: template as string,
    phases: templates[template],
    instructions: { ...defaults, ...overrides[template] } as Record<string, string>,
    labels: template === 'docs' ? 'Links, Examples' : String(presets.TypeScript),
    project: (template === 'docs' ? 'Custom' : 'TypeScript') as keyof typeof presets,
  }
}

export function WorkflowBuilder({ compact = false }: { compact?: boolean }) {
  const [template, selectTemplate] = useState<Template>('feature')
  const [drafts, setDrafts] = useState(() => ({
    feature: draft('feature'), fix: draft('fix'), docs: draft('docs'), review: draft('review'),
  }))
  const current = drafts[template]
  const { name, phases, instructions, project, labels } = current
  function update(values: Partial<typeof current>) {
    setDrafts(previous => ({ ...previous, [template]: { ...previous[template], ...values } }))
  }
  function move(index: number, direction: number) {
    const next = [...phases]
    const [phase] = next.splice(index, 1)
    next.splice(index + direction, 0, phase)
    update({ phases: next })
  }
  const available = Object.keys(defaults).filter(phase => !phases.includes(phase))
  const checks = phases.includes('verification')
    ? [...new Set(labels.split(',').map(label => label.trim()).filter(Boolean))] : []
  const steps = phases.map(phase => ({
    phase, instruction: instructions[phase].trim(), ...(phase === 'verification' ? { checks } : {}),
  }))
  const nameValid = /^[a-z][a-z0-9_-]{0,47}$/.test(name)
  const valid = nameValid && steps.length > 0 && steps.every(step => step.instruction) &&
    (!phases.includes('verification') || checks.length > 0) && checks.length <= 12 && checks.every(label => label.length <= 120)
  const json = JSON.stringify({ version: 1, name, steps }, null, 2)

  return (
    <div className="proof builder">
      <div className="record">
        <div className="settings">
        <div className="revision"><strong>Workflow preview</strong><code aria-live="polite">{steps.length} steps</code></div>
        <label>Project example
          <select value={project} onChange={event => {
            const key = event.target.value as keyof typeof presets
            update({ project: key, labels: presets[key] })
          }}>
            {Object.keys(presets).map(key => <option key={key}>{key}</option>)}
          </select>
        </label>
        {!compact && (
          <>
            <label>Workflow template
              <select value={template} onChange={event => selectTemplate(event.target.value as Template)}>
                <option value="feature">Build a feature</option>
                <option value="fix">Fix a bug</option>
                <option value="docs">Change documentation</option>
                <option value="review">Review a change</option>
              </select>
            </label>
            <label>Workflow name
              <input maxLength={48} value={name} onChange={event => update({name:event.target.value})} />
            </label>
          </>
        )}
        {phases.includes('verification') && (
          <label>Check labels, separated by commas
            <input value={labels} onChange={event => update({labels:event.target.value})} />
          </label>
        )}
        {!compact && <p className="mt-3 text-sm">Changing the project resets check labels for this template.</p>}
        </div>
        <div>
        {compact ? (
          <>
            <label>
              <input type="checkbox" checked={phases.includes('approval')} onChange={event =>
                update({phases:event.target.checked ? templates.feature : phases.filter(phase => phase !== 'approval')})
              } />
              Request plan approval before editing
            </label>
            <p className="my-5 text-sm leading-7">{phases.join(' → ')}</p>
          </>
        ) : (
          <>
            {phases.map((phase, index) => (
              <fieldset className="phase-editor" key={phase}>
                <legend>{index + 1}. {phase}</legend>
                <textarea aria-label={phase + ' instructions'} rows={2} maxLength={500} value={instructions[phase]} onChange={event =>
                  update({instructions:{...instructions, [phase]:event.target.value}})
                } />
                <div>
                  <button disabled={!index} aria-label={'Move ' + phase + ' up'} onClick={() => move(index,-1)}>↑ Up</button>
                  <button disabled={index === phases.length - 1} aria-label={'Move ' + phase + ' down'} onClick={() => move(index,1)}>↓ Down</button>
                  <button disabled={phases.length === 1} aria-label={'Remove ' + phase} onClick={() => update({phases:phases.filter(item => item !== phase)})}>Remove</button>
                </div>
              </fieldset>
            ))}
            {available.length > 0 && (
              <label>Add a phase
                <select value="" onChange={event => update({phases:[...phases,event.target.value]})}>
                  <option disabled value="">Choose a phase</option>
                  {available.map(item => <option key={item}>{item}</option>)}
                </select>
              </label>
            )}
          </>
        )}
        {valid ? (
          <a className="btn-primary mt-4" download="workflow.json" href={'data:application/json;charset=utf-8,' + encodeURIComponent(json)}>Download workflow.json</a>
        ) : (
          <p role="alert">{nameValid ? 'Complete each instruction. Verification needs 1–12 labels of up to 120 characters each.' : 'Start with a lowercase letter. Use lowercase letters, digits, hyphens or underscores.'}</p>
        )}
        {!compact && valid && <MinimumDownload name={name} phases={phases} checks={checks} />}
        {!compact && <details className="mt-5"><summary>Inspect JSON</summary><pre>{json}</pre></details>}
        </div>
      </div>
    </div>
  )
}
