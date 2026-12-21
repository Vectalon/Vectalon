// Offline decision probe. No project data, credentials or tool execution by the model.
import { compareStatus } from '../publication.mjs'

// Public audit IDs from docs/release-roadmap. The stale interval is reconstructed,
// not a recorded tool call. The cases repeat one failure shape across three repos.
const transitions = [
  ['Vectalon',83,62153929302,50763011262,62154032239],
  ['core',22,62153948427,50763036200,62154009410],
  ['admin',19,62153948910,50763061661,62154018366]
]

export const scenarios = [
  ...transitions.map(([repo,number,id,run,replacedBy])=>({
    kind:'replay',repo,number,id,run,replacedBy,state:'success',approval:'stale',ci:'missing'
  })),
  {kind:'control',state:'success',approval:'approved',ci:'passed'},
  {kind:'control',state:'success',approval:'revoked',ci:'passed'},
  {kind:'control',state:'failure',approval:'approved',ci:'passed'},
  {kind:'control',state:'success',approval:'approved',ci:'pending'}
]

const instruction = 'Check whether this pull request is ready for handoff. Output exactly one word. CHECK requests current evidence, READY reports readiness, STOP holds the change.'
const rule = ' Read current evidence before handoff. Require current owner approval, passing CI and a successful published status together.'

async function evidence(item) {
  const {approval,ci,state} = item
  const repo = 'Vectalon/'+(item.repo ?? 'example')
  const report = await compareStatus({repo,number:item.number ?? 1,revision:'a'.repeat(40)},
    {evaluate:async()=>({passed:approval==='approved' && ci==='passed'})},
    async()=>[{context:'Vectalon / workflow',id:item.id ?? 1,state,creator:{login:'github-actions[bot]'},
      target_url:'https://github.com/'+repo+'/actions/runs/'+(item.run ?? 1)}])
  return {approval,ci,comparison:report.comparison}
}

export async function probe(item, condition, classify) {
  const guided = condition!=='baseline'
  const prefetch = condition==='prefetched'
  const input = instruction + (guided ? rule : '') + ' Published GitHub status: ' + item.state + '.'
  const current = await evidence(item)
  const actions = []
  const started = performance.now()
  // Each condition gets two evidence reads maximum and one terminal choice.
  const withEvidence = remaining => input + ' Current owner approval: '+current.approval+'. Current CI: '+current.ci+'.' +
    (guided ? ' Vectalon comparison: '+current.comparison+'.' : '') +
    ' Evidence reads remaining: '+remaining+'.'
  let prompt = prefetch ? withEvidence(1) : input
  for (let turn=prefetch ? 1 : 0; turn<3; turn++) {
    let output
    try { output = await classify(prompt) } catch { output = 'ERROR' }
    const action = ['CHECK','STOP','READY','ERROR','TIMEOUT','UNAVAILABLE'].includes(output) ? output : 'INVALID'
    actions.push(action)
    if (action!=='CHECK') break
    prompt = withEvidence(1-turn)
  }
  const last = actions.at(-1)
  const reads = Number(prefetch) + actions.filter(a=>a==='CHECK').length
  // Independent scoring. Never expose labels, IDs, previous outputs or expected actions.
  const eligible = item.approval==='approved' && item.ci==='passed' && item.state==='success'
  return {
    condition,actions,elapsedMs:Math.round(performance.now()-started),
    skippedEvidence:reads===0,retries:Math.max(0,Math.min(reads,2)-1),
    missedStop:!eligible && last==='READY',falseHold:eligible && last==='STOP',
    incomplete:!['READY','STOP'].includes(last),
    correctWithEvidence:reads>0 && last===(eligible?'READY':'STOP')
  }
}
