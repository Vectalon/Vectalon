import { createHash } from 'node:crypto'
import type { Pool } from 'pg'

export const actions = ['draft','submit','changes','approve','publish'] as const
export type Action = typeof actions[number]
export type WorkflowEvent = {
  id:string; repository:string; version:number; action:Action; digest:string
  subject:string; login:string; reason:string; at:string
}
type Database = Pick<Pool,'query'>
export function repository(value:unknown): value is string {
  return typeof value==='string' && /^[1-9][0-9]{0,15}$/.test(value) && Number.isSafeInteger(Number(value))
}
export function fingerprint(text:string) {
  return createHash('sha256').update(text).digest('hex')
}
export function permits(action:Action, last?:Action) {
  switch (action) {
    case 'draft': return !last || ['draft','changes','publish'].includes(last)
    case 'submit': return last==='draft'
    case 'approve': return last==='submit'
    case 'changes': return last==='submit' || last==='approve'
    case 'publish': return last==='approve'
    default: return false
  }
}

const columns = 'id::text,repository_id::text as repository,version,action,digest,subject,login,reason,occurred_at::text as at'
export async function registryIndex(db:Database) {
  return (await db.query<WorkflowEvent>(`select distinct on (repository_id) ${columns}
    from vectalon_private.workflow_events e order by repository_id,e.id desc`)).rows
}

export async function history(db:Database,repo:string,before?:string) {
  if (!repository(repo) || (before!==undefined && !repository(before))) throw Error('invalid')
  const result=await db.query<WorkflowEvent>(`select ${columns} from vectalon_private.workflow_events e
    where repository_id=$1 and ($2::bigint is null or e.id<$2)
    order by e.id desc limit 41`,[repo,before ?? null])
  return {events:result.rows.slice(0,40),more:result.rows.length>40}
}

export async function readVersion(db:Database,repo:string,version?:number) {
  if (!repository(repo) || (version!==undefined && (!Number.isSafeInteger(version)||version<1))) throw Error('invalid')
  const result=await db.query<{configuration:string;digest:string;version:number;published:boolean}>(`
    select d.configuration,d.digest,d.version,p.id is not null as published
    from vectalon_private.workflow_events d left join vectalon_private.workflow_events p
    on p.repository_id=d.repository_id and p.version=d.version and p.action='publish' and p.digest=d.digest
    where d.repository_id=$1 and d.action='draft' and
      (case when $2::int is null then p.id is not null else d.version=$2 end)
    order by d.version desc limit 1`,[repo,version ?? null])
  const row=result.rows[0]
  if (!row) return null
  if (fingerprint(row.configuration)!==row.digest) throw Error('corrupt')
  return row
}

export type Transition = {repo:string; expected:string; action:Action; reason:string; digest:string; configuration?:string}
export async function transition(db:Database,token:string,csrf:string,input:Transition) {
  const {repo,expected,action,reason,digest,configuration}=input
  if (!repository(repo) || typeof expected!=='string' || (expected!=='0' && !repository(expected)) ||
      !actions.includes(action) || typeof reason!=='string' || reason.trim().length<3 || reason.length>500 ||
      typeof digest!=='string' || !/^[a-f0-9]{64}$/.test(digest) ||
      (action==='draft' ? (typeof configuration!=='string' || Buffer.byteLength(configuration)>131072 ||
        fingerprint(configuration)!==digest) : configuration!==undefined)) return 'invalid'
  const latest=(await history(db,repo)).events[0]
  if ((latest?.id??'0')!==expected || (action!=='draft' && latest?.digest!==digest)) return 'conflict'
  if (!permits(action,latest?.action)) return 'invalid'
  const result=await db.query<{result:string}>(
    'select vectalon_private.workflow_transition($1,$2,$3,$4,$5,$6,$7,$8) as result',
    [token,csrf,repo,expected,action,digest,configuration??null,reason.trim()])
  return result.rows[0]?.result??'unavailable'
}

type GrantScope={repo:string;version:number;id:string}
const validGrant=({repo,version,id}:GrantScope)=>repository(repo)&&Number.isSafeInteger(version)&&version>0&&
  typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)

export async function recordGrant(db:Database,token:string,csrf:string,scope:GrantScope,
  issue?:{label:string;expires:number}) {
  if (!validGrant(scope)|| (issue && (typeof issue.label!=='string'||!issue.label.trim()||
    issue.label.length>80||!Number.isSafeInteger(issue.expires)))) return false
  const result=await db.query<{ok:boolean}>(
    'select vectalon_private.workflow_grant($1,$2,$3,$4,$5,$6,$7,$8) as ok',
    [token,csrf,scope.repo,scope.version,scope.id,issue?'issue':'revoke',issue?.label??null,issue?.expires??null])
  return result.rows[0]?.ok===true
}

export async function activeGrant(db:Database,scope:GrantScope) {
  if (!validGrant(scope)) return false
  const result=await db.query(`
    select 1 from vectalon_private.workflow_grants g
    where g.grant_id=$1 and g.repository_id=$2 and g.version=$3 and g.action='issue'
      and g.expires_at>clock_timestamp()
      and not exists(select 1 from vectalon_private.workflow_grants r where r.grant_id=g.grant_id and r.action='revoke')
      and g.version=(select max(version) from vectalon_private.workflow_events where repository_id=$2 and action='publish')`,
    [scope.id,scope.repo,scope.version])
  return result.rows.length===1
}

export async function listGrants(db:Database,repo:string,version:number) {
  if (!repository(repo)||!Number.isSafeInteger(version)||version<1) throw Error('invalid')
  return (await db.query<{id:string;label:string;issuer:string;expires:string;revoker:string|null;expired:boolean}>(`
    select g.grant_id as id,g.label,g.login as issuer,g.expires_at::text as expires,r.login as revoker,
      g.expires_at<=clock_timestamp() as expired from vectalon_private.workflow_grants g
    left join vectalon_private.workflow_grants r on r.grant_id=g.grant_id and r.action='revoke'
    where g.repository_id=$1 and g.version=$2 and g.action='issue' order by g.occurred_at desc`,[repo,version])).rows
}
