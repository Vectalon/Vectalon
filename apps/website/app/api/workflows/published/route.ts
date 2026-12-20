import { operatorChallengeSecret } from '../../../../lib/operator-host'
import { operatorDatabase } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/database'
import { activeGrant,readVersion } from '../../../../lib/admin-lifecycle/generated/operator/control-plane/workflow-registry'
import { prepareDraft } from '../../../../lib/workflow-draft'
import { verifyFeed } from '../../../../lib/workflow-feed'

export const dynamic='force-dynamic'
const headers={'Cache-Control':'private, no-store',Vary:'Authorization'}
export async function GET(request:Request) {
  try {
    const grant=verifyFeed(operatorChallengeSecret(),request.headers.get('authorization'))
    if (!grant) return new Response(null,{status:401,headers})
    const row=await readVersion(operatorDatabase(),grant.repo)
    if (!row?.published || row.version!==grant.version || row.digest!==grant.digest ||
        !await activeGrant(operatorDatabase(),grant))
      return new Response(null,{status:403,headers})
    const {preview}=await prepareDraft(row.configuration)
    if (String(preview.repository)!==grant.repo) throw Error('Invalid release')
    const {revision,policyDigest,workflowDigest,config}=preview
    return Response.json({repository:grant.repo,version:row.version,revision,policyDigest,workflowDigest,config},{headers})
  } catch { return new Response(null,{status:503,headers}) }
}
