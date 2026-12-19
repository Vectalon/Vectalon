import { SharedHead } from './organization.mjs'

// Advisory comparison only. Never derive an approval from a commit status.
async function latest(scope, read) {
  const rows = await read(scope.repo+'/commits/'+scope.revision+'/statuses?per_page=100')
  if (!Array.isArray(rows) || rows.length > 100) throw Error('Invalid status history')
  const row = rows.find(item=>item.context==='Vectalon / workflow')
  if (!row) {
    if (rows.length===100) throw Error('Incomplete status history')
    return null
  }
  const prefix = 'https://github.com/'+scope.repo+'/actions/runs/'
  if (row.creator?.login!=='github-actions[bot]' || !Number.isSafeInteger(row.id) || row.id<1 ||
      !['success','failure','error','pending'].includes(row.state) ||
      !row.target_url?.startsWith(prefix) || !/^[1-9][0-9]*$/.test(row.target_url.slice(prefix.length))) {
    throw Error('Unrecognized publication')
  }
  return {id:row.id,state:row.state,run:row.target_url}
}

export async function compareStatus(scope, control, read) {
  const before = await latest(scope,read)
  let decision
  try {
    decision = await control.evaluate()
  } catch (error) {
    if (!(error instanceof SharedHead)) throw error
    decision = {passed:false,reason:'shared-head'}
  }
  const published = await latest(scope,read)
  if (JSON.stringify(before)!==JSON.stringify(published)) throw Error('Publication changed during evaluation')
  let comparison
  if (!published) comparison='missing'
  else if (published.state==='success') comparison=decision.passed ? 'both-pass' : 'published-pass-live-block'
  else if (published.state==='failure') comparison=decision.passed ? 'published-failure-live-pass' : 'both-block'
  else comparison=published.state
  return {repo:scope.repo,number:scope.number,revision:scope.revision,decision,published,
    comparison,passed:comparison==='both-pass'}
}
