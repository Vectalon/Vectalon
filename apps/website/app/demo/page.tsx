import Link from 'next/link'
import { WorkflowBuilder } from '../../components/WorkflowBuilder'

export const metadata = { title: 'Configure a workflow — Vectalon' }

export default function Configure() {
  return (
    <section className="studio spread process">
      <div>
        <h1>Build your workflow</h1>
        <p>Choose a starting point and edit the instructions. Switching examples replaces the check labels. To reorder phases or add another review, edit the downloaded JSON.</p>
        <p>This editor works in your browser. Do not include secrets or private code. Your agent may send instructions to its model provider.</p>
        <p>Save the file as <code>.vectalon/workflow.json</code>, review it and <Link className="text-brand underline" href="/docs">connect your MCP client</Link>.</p>
      </div>
      <WorkflowBuilder />
    </section>
  )
}
