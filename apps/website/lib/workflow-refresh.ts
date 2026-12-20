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
