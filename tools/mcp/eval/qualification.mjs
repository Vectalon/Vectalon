// Only designated test PRs. Private repositories may use the local adapter
// and its two read-only MCP subprocesses, never the hosted Codex runner.
export function qualification(mode, project='public') {
  if(project==='public') return {repo:'Vectalon/Vectalon',number:83}
  if(['opencode','managed','strict'].includes(mode)) {
    if(project==='core') return {repo:'Vectalon/core',number:22}
    if(project==='admin') return {repo:'Vectalon/admin',number:19}
  }
  throw Error('Unknown qualification or unsupported client')
}
