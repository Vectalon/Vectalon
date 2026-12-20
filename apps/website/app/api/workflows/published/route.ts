import { verifyJob } from '../../../../lib/workflow-identity'
import { operatorChallengeSecret } from '../../../../lib/operator-host'
import { operatorDatabase } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/database'
import { activeGrant,readVersion } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/workflow-registry'
import { prepareDraft } from '../../../../lib/workflow-draft'
import { verifyFeed } from '../../../../lib/workflow-feed'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store',Vary:'Authorization'}
export async function GET(request:Request) {
  try {
    const header=request.headers.get('authorization')??''
    const job=header.startsWith('GitHubActions ')
    const grant=job?null:verifyFeed(operatorChallengeSecret(),header)
    const repo=job?await verifyJob(header):grant?.repo
    if (!repo) return new Response(null,{status:401,headers})
    const row=await readVersion(operatorDatabase(),repo)
    if (!row?.published || (grant && (row.version!==grant.version || row.digest!==grant.digest ||
        !await activeGrant(operatorDatabase(),grant))))
      return new Response(null,{status:403,headers})
    const {preview}=await prepareDraft(row.configuration)
    if (String(preview.repository)!==repo) throw Error('Invalid release')
    const {revision,policyDigest,workflowDigest,config}=preview
    return Response.json({repository:repo,version:row.version,revision,policyDigest,workflowDigest,config},{headers})
  } catch { return new Response(null,{status:503,headers}) }
}
