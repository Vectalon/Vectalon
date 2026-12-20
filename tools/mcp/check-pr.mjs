import { published, jobIdentity } from './published.mjs'
// Trusted CI/terminal entry point. Never load a checkout or configuration from the PR.
import { readFileSync } from 'node:fs'
import { compareStatus } from './publication.mjs'
import { get } from './github.mjs'
import { gateDiagnostic, managed, target } from './organization.mjs'

const {central, publicKey} = JSON.parse(readFileSync(new URL('./managed-launcher.json',import.meta.url)))
const [repo, number, option, ...extra] = process.argv.slice(2)
try {
  if (extra.length || (option!==undefined && option!=='--status')) throw Error('Invalid arguments')
  target([central, publicKey, repo, number, '0'.repeat(40)])
  const pr = await get(repo+'/pulls/'+number)
  const scope = target([central,publicKey,repo,number,pr.head.sha])
  const control = await managed(scope)
  const required=process.env.VECTALON_REQUIRE_PUBLISHED ?? ''
  if (!['','false','true'].includes(required)) throw Error('Invalid release requirement')
  const job=process.env.GITHUB_ACTIONS==='true'
  const release = job || required==='true'
    ? await published(String(control.repositoryId),control,fetch,job?jobIdentity:undefined) : null
  const report = option==='--status' ? await compareStatus(scope,control,get) : await control.evaluate()
  if (release) {
    await release.refresh()
    report.publishedVersion=release.policy.version
    report.registryAuth=job?'github-oidc':'operator-grant'
  }
  console.log(JSON.stringify(report,null,2))
  if (!report.passed) process.exitCode = 1
} catch (error) {
  console.error(gateDiagnostic(error, 'Managed check unavailable. Verify repository, head, approval policy and GitHub access. No pass recorded.'))
  process.exitCode = 2
}
