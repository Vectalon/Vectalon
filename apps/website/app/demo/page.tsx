import Link from 'next/link'
import { WorkflowPreview } from '../../components/WorkflowPreview'
import { WorkflowBuilder } from '../../components/WorkflowBuilder'

export const metadata = { title: 'Configure a workflow — Vectalon' }

export default function Configure() {
  return (
    <section className="studio editor">
      <h1>Workflow builder</h1>
      <p>Choose a template, arrange the steps and edit what your agent sees. For managed repositories, <a className="text-brand underline" href="#enforce">choose enforced checks</a>.</p>
      <WorkflowBuilder />
      <p>Save your reviewed file as <code>.vectalon/workflow.json</code> and <Link className="text-brand underline" href="/docs">connect your MCP client</Link>. Your agent may share instructions with its model provider. Leave out secrets and private code.</p>
      <WorkflowPreview />
      <p><Link href="/docs#enforce" className="text-brand underline">Follow the seven setup steps</Link> to activate strict handoff and GitHub merge protection.</p>
    </section>
  )
}
