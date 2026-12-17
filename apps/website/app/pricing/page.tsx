import Link from 'next/link'

export const metadata = { title: 'Pricing and licensing — Vectalon' }

export default function PricingPage() {
  return (
    <article className="guide mx-auto max-w-3xl px-5 py-16">
      <h1>Try the workflow locally</h1>
      <p>Build a workflow in your browser, download it and connect your agent. You can evaluate the preview without an account, payment card or hosted subscription.</p>
      <Link className="btn-primary" href="/demo">Configure a workflow</Link>
      <h2>What can I use without paying?</h2>
      <p>The current <a href="https://github.com/Vectalon/Vectalon/blob/main/LICENSE">Business Source License</a> allows personal, educational and evaluation use. Its additional grant also permits commercial use by teams of up to three developers.</p>
      <h2>What if we have a larger team?</h2>
      <p>Commercial use by teams of more than three developers requires a paid license. Hosting the software as a service for others requires an enterprise license. Contact us to discuss your use before deploying it.</p>
      <a href="mailto:vectalon@gmail.com?subject=Workflow%20licensing">Discuss licensing with Vectalon</a>
      <h2>What else could cost money?</h2>
      <p>Your coding agent, model provider and CI services may charge separately. The local MCP server supplies instructions and does not include model credits or hosted CI.</p>
    </article>
  )
}
