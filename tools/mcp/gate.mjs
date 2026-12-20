import { gateDiagnostic, managed, target } from './organization.mjs'

// Exit 0 is exclusively reserved for verified policy, owner approval and successful CI.
try {
  const control = await managed(target(process.argv.slice(2)))
  const report = await control.evaluate()
  console.log(JSON.stringify(report, null, 2))
  if (!report.passed) process.exitCode = 1
} catch (error) {
  console.error(gateDiagnostic(error, 'Gate unavailable: verify assignment, policy key, PR head, CI and GitHub read permissions.'))
  process.exitCode = 2
}
