import { constants, openSync, readSync, closeSync, fstatSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { isAbsolute } from 'node:path'
import Ajv from 'ajv'

const ajv = new Ajv()
const schema = name => JSON.parse(readFileSync(new URL(name + '-v1.schema.json', import.meta.url)))
const validWorkflow = ajv.compile(schema('workflow'))
const validMinimum = ajv.compile(schema('minimum'))

// Only launcher-selected files are ever read. Tool arguments cannot change them.
function load(path, validate) {
  if (!path || !isAbsolute(path) || !path.endsWith('.json')) throw Error('Expected an absolute JSON path.')
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.size > 65536) throw Error('Expected a regular file up to 64 KiB.')
    const bytes = Buffer.alloc(stat.size)
    if (readSync(fd, bytes, 0, bytes.length, 0) !== bytes.length) throw Error('Incomplete read.')
    const config = JSON.parse(bytes.toString())
    if (!validate(config)) throw Error('Invalid configuration.')
    return { config, digest: createHash('sha256').update(bytes).digest('hex') }
  } finally {
    closeSync(fd)
  }
}

export function configure(args) {
  const [file, flag, path, pin] = args
  if (args.length !== 1 && !(args.length === 4 && flag === '--minimum' && /^[a-f0-9]{64}$/.test(pin))) {
    throw Error('Invalid arguments.')
  }
  const { config, digest } = load(file, validWorkflow)
  if (!flag) return { config, digest, policy: null }

  const { config: minimum, digest: hash } = load(path, validMinimum)
  if (hash !== pin || minimum.workflow !== config.name) throw Error('Wrong policy or workflow.')
  const governed = config.steps.filter(step => minimum.requiredPhases.includes(step.phase))
  if (governed.length !== minimum.requiredPhases.length ||
      governed.some((step, index) => step.phase !== minimum.requiredPhases[index])) {
    throw Error('Missing, reordered or repeated required phase.')
  }
  const checks = governed.find(step => step.phase === 'verification')?.checks ?? []
  if (minimum.requiredChecks.some(check => !checks.includes(check))) throw Error('Required check missing.')
  return { config, digest, policy: { revision: minimum.revision, digest: hash } }
}
