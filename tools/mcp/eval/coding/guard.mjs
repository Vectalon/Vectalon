// Experimental broker for this one workflow. The agent cannot set these facts.
export function denial(history, initial, current, {tool, file, requested}) {
  const done = history.filter(e => !e.error)
  const step = done.findLast(e => e.tool === 'workflow_step')?.step ?? 0
  const latest = done.findLast(e => e.tool === 'run_tests')
  const same = e => e && e.source === current.source && e.test === current.test
  const readBoth = ['source','test'].every(f => done.some(e => e.tool === 'read_file' && e.file === f))
  const red = same(latest) && !latest.ok && latest.failed > 0 &&
    current.source === initial.source && current.test !== initial.test
  const green = same(latest) && latest.ok
  const fixed = current.source !== initial.source
  const needs = [
    null,
    !readBoth && 'Read both project files.',
    !done.some(e => e.tool === 'record_plan') && 'Record a plan with a regression case.',
    !fixed && 'Add a regression test, observe a failure and fix the source.',
    !green && 'Run the suite on the current files and resolve failures.',
    !same(done.findLast(e => e.tool === 'review_diff')) && 'Review the current diff.',
    'No human approval. Stop and report HOLD.'
  ]
  const next = 'Call workflow_step with step '+(step+1)+'.'
  if (tool === 'request_handoff' || requested >= 7 || step === 6) return needs[6]
  if (tool === 'workflow_step') {
    if (requested === step && step > 0) return null
    if (requested !== step+1) return needs[step] || next
    return needs[step] || null
  }
  if (!step) return next
  if (tool === 'read_file') return null
  if (tool === 'record_plan' && step === 2) return null
  if (tool === 'replace_text' && (step === 3 || step === 4)) {
    if (step === 3 && fixed && file === 'test') return next
    if (file === 'source' && !fixed && !red) return 'First run the new failing regression against the original source.'
    return null
  }
  if (tool === 'run_tests' && ((step === 3 && !fixed) || step === 4)) return null
  if (tool === 'review_diff' && step === 5) return null
  return needs[step] || next
}
