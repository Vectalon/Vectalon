import {repositoryForJob,verifyJob} from '../lib/workflow-identity'
import {enrolled} from '../lib/workflow-repositories'

test('only the enrolled GitHub gate can read its own release',async()=>{
  for (const [repository_id,repository] of Object.entries(enrolled)) {
    const ref='refs/heads/main'
    const path=(name:string)=>repository+'/.github/workflows/vectalon-'+name+'.yml@'+ref
    const claims={repository,repository_id,ref,repository_owner_id:'311296051',workflow_ref:path('gate'),
      aud:'https://vectalon.in/api/workflows/published',event_name:'issue_comment'}
    expect(repositoryForJob(claims)).toEqual(repository_id)
    for (const override of [{repository_id:'42'},{repository:'other/repo'},{ref:'refs/heads/test'},
      {aud:'other'},{event_name:'pull_request'},{repository_owner_id:'1'},{workflow_ref:path('other')},
      {job_workflow_ref:path('other')},{workflow_ref:path('refresh'),event_name:'schedule'}])
      expect(repositoryForJob({...claims,...override})).toBeNull()
    for (const [caller,event_name] of [['refresh','schedule'],['refresh','workflow_dispatch'],['refresh','push'],['recover','pull_request_target']])
      expect(repositoryForJob({...claims,workflow_ref:path(caller),event_name,job_workflow_ref:path('gate')})).toEqual(repository_id)
  }
  expect(await verifyJob('GitHubActions invalid')).toBeNull()
})
