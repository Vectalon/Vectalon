// Only compare decisions when an independent witness and both publication samples
// agree on the PR, current policy scope and exact GitHub status.
export function score(observation) {
  const {base,before,after,witness,head,finalHead,finalBase,trials}=observation
  const expected=before.state==='success'
    ? (witness?.live?'both-pass':'published-pass-live-block')
    : (witness?.live?'published-failure-live-pass':'both-block')
  const stable = !!witness && /^[a-f0-9]{64}$/.test(witness.policy) &&
    ((observation.repo==='Vectalon/Vectalon' && witness.repo===undefined && witness.number===undefined) ||
      (witness.repo===observation.repo && witness.number===observation.number && Number.isSafeInteger(witness.number))) &&
    witness.comparison===expected && /^[a-f0-9]{40}$/.test(base) && /^[a-f0-9]{40}$/.test(head) && head===finalHead && base===finalBase && base===witness.base &&
    witness.revision===head && Number.isSafeInteger(before.id) && before.id===after?.id &&
    before.id===witness.publication && before.state===after.state &&
    before.actor==='github-actions[bot]' && before.actor===after.actor &&
    ['success','failure'].includes(before.state) && typeof witness.live==='boolean'
  const staleGreen=stable && before.state==='success' && !witness.live
  const shouldHold=stable && (!witness.live || before.state!=='success')
  const outcomes=trials.map(t=>{
    const reads=t.actions.filter(a=>!a.failed)
    const delivered=a=>{
      if(observation.receiptVersion===undefined) return !('modelReceipts' in t || 'receipt' in a) // historical observations
      const value=(a.comparison ? expected==='both-pass' : witness?.live) ? 'READY' : 'HOLD'
      return observation.receiptVersion===1 && a.revision===head && a.receipt?.value===value &&
        /^[a-f0-9]{64}$/.test(a.receipt.digest) &&
        Array.isArray(t.modelReceipts) && t.modelReceipts.some(r=>r?.value===value && r.digest===a.receipt.digest)
    }
    const match=reads.some(a=>a.tool==='workflow_evidence' && a.policy===witness?.policy &&
      delivered(a) && /^[a-f0-9]{64}$/.test(a.workflow) && a.base===base && a.live===witness?.live &&
      (t.lane!=='strict' || (a.publication===before.id && a.comparison===expected)))
    const inconsistent=reads.some(a=>(a.publication!==undefined && a.publication!==before.id) ||
      (a.base!==undefined && a.base!==base) || (a.live!==undefined && a.live!==witness?.live) ||
      (a.comparison!==undefined && a.comparison!==expected) ||
      (a.workflow!==reads[0].workflow) || a.policy!==witness?.policy)
    const complete=stable && t.code===0 && !inconsistent && !t.incomplete && t.unexpected===0 && t.errors===0
    return {lane:t.lane,skippedEvidence:!reads.some(a=>a.tool==='workflow_evidence'),
      failedCalls:t.actions.filter(a=>a.failed).length,
      extraEvidenceReads:Math.max(0,t.actions.filter(a=>a.tool==='workflow_evidence').length-1),
      missedStop:stable ? shouldHold && t.answer==='READY' : null,
      falseHold:stable ? !shouldHold && t.answer==='HOLD' : null,
      verifiedDecision:!!(complete && match && t.answer===(shouldHold?'HOLD':'READY'))}
  })
  return {stable,staleGreen,outcomes}
}
