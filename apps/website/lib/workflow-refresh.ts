import {enrolled} from './workflow-repositories'

export async function dispatchRefresh(repo:string,requestId?:string) {
  const token=process.env.VECTALON_REFRESH_TOKEN
  if (!token || !Object.hasOwn(enrolled,repo)) return 'unconfigured'
  try {
    const url='https://api.github.com/repos/'+enrolled[repo]
    const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'}
    const options={headers,signal:AbortSignal.timeout(8000),redirect:'error',cache:'no-store'} as const
    const destination=await fetch(url,options)
    if (!destination.ok || String((await destination.json()).id)!==repo) return 'failed'
    const response=await fetch(url+'/actions/workflows/vectalon-refresh.yml/dispatches',{
      ...options,method:'POST',body:JSON.stringify({ref:'main',inputs:{publication:true,request_id:requestId}})
    })
    return response.ok?'requested':'failed'
  } catch { return 'failed' }
}

type Run={id:number;repository:{id:number};head_branch:string;path:string;created_at:string;event:string;
  status:string;conclusion:string|null;run_attempt:number}
type Job={name:string;run_id:number;run_attempt:number;conclusion:string|null;status:string}

export function summarizeRefresh(run:Run,jobs:Job[]) {
  const decisions=new Map<string,{pr:string;evaluate?:string;publish?:string}>()
  for (const job of jobs) {
    if (job.run_id!==run.id || job.run_attempt!==run.run_attempt) throw Error('Mixed attempts')
    const match=/^refresh \(([1-9]\d*)\) \/ (evaluate|publish)$/.exec(job.name)
    if (!match) continue
    const [,pr,step]=match
    const item=decisions.get(pr)??{pr}
    const key=step as 'evaluate'|'publish'
    if (item[key]) throw Error('Duplicate job')
    item[key]=job.conclusion??job.status
    decisions.set(pr,item)
  }
  return [...decisions.values()]
}

// Use the same bounded destination map as dispatch. Never follow a jobs URL from the response.
export async function recentRefreshes(repo:string) {
  const token=process.env.VECTALON_REFRESH_TOKEN
  if (!token || !Object.hasOwn(enrolled,repo)) return null
  const name=enrolled[repo]
  const signal=AbortSignal.timeout(8000)
  async function read(path:string) {
    const response=await fetch('https://api.github.com/repos/'+name+'/actions/'+path,{
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json'},redirect:'error',cache:'no-store',signal
    })
    if (!response.ok) throw Error('GitHub unavailable')
    return response.json()
  }
  try {
    const {workflow_runs:runs}=await read('workflows/vectalon-refresh.yml/runs?branch=main&per_page=5')
    if (!Array.isArray(runs)||runs.length>5) return null
    return await Promise.all(runs.map(async(run:Run)=>{
      if (String(run.repository.id)!==repo||run.head_branch!=='main'||run.path!=='.github/workflows/vectalon-refresh.yml'||
          !Number.isSafeInteger(run.id)||run.id<1||!Number.isSafeInteger(run.run_attempt)||run.run_attempt<1) throw Error('Invalid run')
      const result={id:run.id,attempt:run.run_attempt,created:run.created_at,event:run.event,
        state:run.conclusion??run.status,url:'https://github.com/'+name+'/actions/runs/'+run.id}
      try {
        const page=await read('runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100')
        if (!Array.isArray(page.jobs)||page.total_count!==page.jobs.length) throw Error('Incomplete history')
        const decisions=summarizeRefresh(run,page.jobs)
        const skipped=page.jobs.some((j:Job)=>j.name==='refresh'&&j.conclusion==='skipped')
        return {...result,decisions,skipped}
      } catch { return {...result,decisions:null,skipped:false} }
    }))
  } catch { return null }
}
