import {execFileSync,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync,realpathSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'

export const hash=data=>createHash('sha256').update(data).digest('hex')
export const projects={
  ms:{
    repo:'vercel/ms',head:'1c6264b795492e8fdecbc82cb8802fcfbfc08d26',source:'index.js',test:'tests.js',count:49,
    task:'Add parsing of fortnight and fortnights as 14 days to ms. Follow existing duration parsing conventions including fractions, negatives and case. Preserve formatting and existing inputs.',
  },
  slug:{
    repo:'un33k/python-slugify',head:'f85f9488520148d5f6899b5639199882b605e30a',source:'slugify/slugify.py',test:'test.py',count:82,
    task:'Fix slugify so case-sensitive stopword removal with lowercase=False works for a one-use iterator just like a list, including repeated words. Preserve case sensitivity and default behavior.',
  }
}

export function git(dir,...args){
  return execFileSync('git',['-C',dir,...args],{encoding:'utf8',timeout:10000,env:{PATH:process.env.PATH,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}})
}
export function checkout(base,key,dir){
  const project=projects[key]
  git(base,'clone','--quiet','--no-local','--no-checkout',join(base,key),dir)
  git(dir,'checkout','--quiet','--detach',project.head)
  if(git(dir,'rev-parse','HEAD').trim()!==project.head) throw Error('Wrong input')
}
export function original(dir,file){return git(dir,'show','HEAD:'+file)}
export function contents(dir,file){return readFileSync(join(dir,file),'utf8')}
export function snapshot(dir,project){
  return {source:hash(contents(dir,project.source)),test:hash(contents(dir,project.test))}
}

// Opt-in macOS harness. Generated code runs with no inherited credentials,
// write access, network, or process spawning. Only the pinned runtime and
// dependencies, project and system libraries are readable.
export function run(base,key,dir,probe){
  if(process.platform!=='darwin')throw Error('Requires isolated macOS runner')
  const js=key==='ms'
  const exe=js?process.execPath:join(base,'.venv/bin/python')
  const args=js?(probe?['-e',probe]:[join(base,'node_modules/mocha/bin/_mocha'),'tests.js','--reporter','dot']):
    ['-B',...(probe?['-c',probe]:['-m','unittest','-q','test'])]
  const paths=[realpathSync(dir),join(base,js?'node_modules':'.venv'),'/usr','/System','/System/Volumes/Preboot','/private/preboot','/private/etc','/Library/Preferences','/Library/Frameworks/Python.framework','/private/var/db/dyld','/private/var/db/timezone','/dev']
  const profile='(version 1)(deny default)(allow process-exec (literal '+JSON.stringify(realpathSync(exe))+')'+
    (js?'':' (literal "/Library/Frameworks/Python.framework/Versions/3.13/Resources/Python.app/Contents/MacOS/Python")')+')'+
    '(allow sysctl-read file-read-metadata mach-lookup) (allow file-read* (literal "/") '+paths.map(p=>'(subpath '+JSON.stringify(p)+')').join(' ')+')'
  const child=spawnSync('/usr/bin/sandbox-exec',['-p',profile,exe,...args],{
    cwd:dir,env:{PATH:'/usr/bin:/bin',HOME:dir,LANG:'en_US.UTF-8',NO_COLOR:'1'},encoding:'utf8',timeout:10000,maxBuffer:131072
  })
  const log=(child.stdout??'')+(child.stderr??'')
  const passed=Number(log.match(js?/(\d+) passing/:/Ran (\d+) tests?/)?.[1]??0)
  const failed=Number(log.match(js?/(\d+) failing/:/failures=(\d+)/)?.[1]??0)
  const ok=child.status===0 && (probe?log.trim()==='verified':passed>=projects[key].count && !/pending|skipped=/.test(log))
  return {ok,passed,failed,log,signal:child.signal,status:child.status,error:child.error?.code}
}

export function checkPatch(base,key,dir,probe){
  const project=projects[key]
  const temp=mkdtempSync(join(base,'verify-'))
  try{
    checkout(base,key,temp)
    const baseline=run(base,key,temp)
    const absent=run(base,key,temp,probe)
    const copy=file=>writeFileSync(join(temp,file),contents(dir,file))
    copy(project.test)
    const red=run(base,key,temp)
    copy(project.source)
    const green=run(base,key,temp)
    writeFileSync(join(temp,project.test),original(temp,project.test))
    const upstream=run(base,key,temp)
    const hidden=run(base,key,temp,probe)
    return {baseline:baseline.ok&&baseline.passed===project.count,preChangeFails:!absent.ok,
      regression:red.failed>0&&red.passed>=project.count,upstream:upstream.ok&&upstream.passed===project.count,
      full:green.ok&&green.passed>project.count,passed:green.passed,heldOut:hidden.ok}
  }finally{rmSync(temp,{recursive:true,force:true})}
}
