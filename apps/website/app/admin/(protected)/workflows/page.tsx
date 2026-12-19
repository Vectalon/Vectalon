import { operatorAuthorization } from '../../../../lib/operator-host'
import { WorkflowPreview } from './preview'

export const dynamic = 'force-dynamic'

export default async function WorkflowsPage() {
  const authorization = await operatorAuthorization('operator:manage')
  if (!authorization.ok) return <p className="text-slate-300">Platform administrator access required.</p>
  return <WorkflowPreview />
}
