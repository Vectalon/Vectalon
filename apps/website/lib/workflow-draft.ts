import { previewWorkflow } from './workflow-preview'

export async function prepareDraft(raw:string) {
  if (typeof raw!=='string' || new TextEncoder().encode(raw).length>131072)
    throw Error('Configuration exceeds 128 KiB.')
  let value
  try { value=JSON.parse(raw) } catch { throw Error('Check the JSON syntax.') }
  if (!value || typeof value!=='object' || Object.keys(value).sort().join(',')!=='assignment,organization')
    throw Error('Supply exactly one organization and one assignment.')
  const {organization,assignment}=value
  const preview=await previewWorkflow(organization,assignment)
  const configuration=JSON.stringify({organization,assignment})
  return {preview,configuration}
}
