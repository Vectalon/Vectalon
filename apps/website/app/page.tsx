import Link from 'next/link'
import { ReviewExample } from '../components/ReviewExample'
import { PUBLIC_INSTALL_COMMAND } from '../lib/install-command'
import { PRODUCT_MANIFEST } from '../lib/product-manifest'

export default function Home() {
  return (
    <div className="studio">
      <section className="spread" id="pr-readiness">
        <div className="pitch">
          <h1>Different AI agents.<br />One engineering standard.</h1>
          <p>Give reviewers a clear path from the original issue to the merge decision. See what changed, which checks ran on this commit and whose approval is missing.</p>
          <div className="actions">
            <Link className="btn-primary" href="/docs">Set up React Native</Link>
            <Link href="#workflow">Explore the workflow</Link>
          </div>
          <aside><strong>Planned GitHub pilot</strong> · Try the sample pull requests. The advisory check is still in development.</aside>
        </div>
        <ReviewExample />
      </section>
      <section className="spread process" id="workflow">
        <div>
          <h2>What should a reviewer know?</h2>
          <p>In the proposed pilot, one organization sets the minimum standard for a React Native app and a TypeScript API. Each repository names its own checks and owners.</p>
        </div>
        <dl>
          <dt>What did we agree to build?</dt>
          <dd>Turn the issue into acceptance criteria. Link the plan and the reason for the chosen implementation to the diff.</dd>
          <dt>What actually ran?</dt>
          <dd>Match CI evidence to the commit under review. A typo might need a link check. A changed API needs compatibility tests. Keep skips and failures visible.</dd>
          <dt>Who can approve it?</dt>
          <dd>Agents can draft the change. The designated reviewer checks the evidence and decides whether to merge.</dd>
        </dl>
      </section>
      <section className="spread setup">
        <div>
          <Link href="/sdk/react-native">React Native / Expo · v{PRODUCT_MANIFEST.packages.reactNative.version}</Link>
          <h2>Start in your app today.</h2>
          <p>Run onboarding from your project root. Inspect local context and check project policies. Model workflows and repair tools are experimental and require opt-in.</p>
          <pre><code>{PUBLIC_INSTALL_COMMAND}</code></pre>
        </div>
        <div className="directory">
          {[
            ['/docs', 'Install and configure', 'Connect your coding agent to your project.'],
            ['/agents', 'Choose a command', 'Find checks for your React Native code.'],
            ['/reports', 'Inspect sample reports', 'Read findings from the demo app.'],
            ['/benchmarks', 'Evaluate the evidence', 'See what the benchmarks establish and where gaps remain.'],
          ].map(([href, title, detail]) => (
            <Link key={href} href={href}><strong>{title}</strong><span>{detail}</span></Link>
          ))}
        </div>
      </section>
    </div>
  )
}
