export const metadata = { title: 'Policy center — Vectalon' }

const policies = [
  ['/legal/terms.html', 'Terms of service', 'Software access, licensing, acceptable use and responsibilities.'],
  ['/legal/privacy.html', 'Privacy policy', 'Data processing, optional diagnostics and your privacy rights.'],
  ['/legal/refunds.html', 'Cancellation and refunds', 'Manage renewals and request a refund.'],
  ['https://github.com/Vectalon/Vectalon/blob/main/LICENSE', 'Source license', 'Review the usage grant and commercial limits for the current source.'],
]

export default function Legal() {
  return (
    <div className="guide mx-auto max-w-3xl px-5 py-16">
      <h1>Policy center</h1>
      <p className="mt-5">The workflow preview runs locally without a Vectalon account or checkout. The builder creates files in your browser. Your MCP client may send instructions and revision identifiers to its model provider. Billing and trial provisions below apply only to separately offered services.</p>
      <div className="directory my-8">
        {policies.map(([href, title, detail]) => (
          <a key={href} href={href}><strong>{title}</strong><span>{detail}</span></a>
        ))}
      </div>
      <h2 className="text-2xl font-bold">Questions or grievances</h2>
      <p className="mt-3">Contact Vectalon at <a className="underline" href="mailto:vectalon@gmail.com">vectalon@gmail.com</a>. Include the issue and the outcome you want. Leave out credentials, payment details and private code.</p>
    </div>
  )
}
