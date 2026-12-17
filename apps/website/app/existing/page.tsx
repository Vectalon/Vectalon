import Link from 'next/link'

export default function ExistingProducts() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-16">
      <h1>Existing products</h1>
      <p className="my-6">React Native customers can still access their package, documentation, billing and prior results. These workflows and benchmarks apply only to the original SDK.</p>
      <Link className="text-brand underline" href="/docs">Looking for the project-independent MCP preview?</Link>
      <div className="directory">
        {[
          ['/sdk/react-native', 'React Native package'], ['/docs/legacy', 'SDK documentation'],
          ['/pricing', 'Plans and billing'], ['/trial', 'Trial'], ['/demo/legacy', 'Feature demo'],
          ['/agents', 'Command catalog'], ['/reports', 'Sample reports'], ['/benchmarks', 'Benchmarks'],
          ['/outcomes', 'Outcomes'], ['/changelog', 'Release notes'],
        ].map(([href, name]) => <Link key={href} href={href}><strong>{name}</strong></Link>)}
      </div>
    </div>
  )
}
