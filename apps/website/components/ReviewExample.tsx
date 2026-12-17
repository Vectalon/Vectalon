'use client'

import { useState } from 'react'

const examples = [
  {
    label: 'API change', title: 'Add a profile display name', sha: 'a3b709e',
    rows: [
      ['Acceptance criteria', 'Older mobile clients can still read every profile.'],
      ['Decision', 'Keep name and add an optional displayName field.'],
      ['Compatibility tests', 'Passed on a3b709e · 12 tests'],
      ['API owner review', 'Approval required before merge.'],
    ],
    status: 'Waiting for review',
  },
  {
    label: 'Docs fix', title: 'Correct the setup guide', sha: '05ce193',
    rows: [
      ['Acceptance criteria', 'The setup link opens the install guide.'],
      ['Decision', 'Edit the README only. No runtime changes.'],
      ['Link check', 'Passed on 05ce193 · 8 links'],
      ['Maintainer review', 'Approved on 05ce193.'],
    ],
    status: 'Ready for a merge decision',
  },
  {
    label: 'New commit', title: 'Revise the profile response', sha: 'c76ae19',
    rows: [
      ['Acceptance criteria', 'Older mobile clients can still read every profile.'],
      ['Decision', 'Return a fallback when displayName is missing.'],
      ['Compatibility tests', 'Stale · last run was on a3b709e.'],
      ['API owner review', 'Review the revised response after CI runs.'],
    ],
    status: 'Checks need a rerun',
  },
]

export function ReviewExample() {
  const [index, select] = useState(0)
  const example = examples[index]
  return (
    <div className="proof">
      <div className="choices" role="group" aria-label="Example pull request">
        {examples.map(({ label }, i) => (
          <button key={label} aria-pressed={i === index} onClick={() => select(i)}>{label}</button>
        ))}
      </div>
      <div className="record" aria-live="polite">
        <div className="revision"><span>Sample pull request</span><code>{example.sha}</code></div>
        <h2>{example.title}</h2>
        <ol>
          {example.rows.map(([title, detail], i) => (
            <li key={title}>
              <span aria-hidden="true" className={index !== 1 && (i === 3 || (index === 2 && i === 2)) ? 'pending' : ''}>
                {i < 2 ? i + 1 : index !== 1 && (i === 3 || index === 2) ? '!' : '✓'}
              </span>
              <strong>{title}</strong><p>{detail}</p>
            </li>
          ))}
        </ol>
        <div className="verdict">{example.status}</div>
      </div>
    </div>
  )
}
