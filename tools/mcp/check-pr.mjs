// Trusted CI/terminal entry point. Never load a checkout or configuration from the PR.
import { readFileSync } from 'node:fs'
import { get } from './github.mjs'
import { gateDiagnostic, managed, target } from './organization.mjs'

const {central, publicKey} = JSON.parse(readFileSync(new URL('./managed-launcher.json',import.meta.url)))
const [repo, number] = process.argv.slice(2)
try {
  target([central, publicKey, repo, number, '0'.repeat(40)])
  const pr = await get(repo+'/pulls/'+number)
  const scope = target([central,publicKey,repo,number,pr.head.sha])
  const report = await (await managed(scope)).evaluate()
  console.log(JSON.stringify(report,null,2))
  if (!report.passed) process.exitCode = 1
} catch (error) {
  console.error(gateDiagnostic(error, 'Managed check unavailable. Verify repository, head, approval policy and GitHub access. No pass recorded.'))
  process.exitCode = 2
}
