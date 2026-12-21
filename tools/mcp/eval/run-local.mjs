import { createHash } from 'node:crypto'
import { execFileSync,spawnSync } from 'node:child_process'
import { mkdtempSync,readFileSync,rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { probe,scenarios } from './decision.mjs'

const dir=mkdtempSync(join(tmpdir(),'vectalon-decision-'))
const binary=join(dir,'classify')
const file=name=>fileURLToPath(new URL(name,import.meta.url))
function classify(prompt) {
  const result=spawnSync(binary,[],{input:prompt+'\n',encoding:'utf8',timeout:30000,maxBuffer:4096})
  if (result.error?.code==='ETIMEDOUT') return 'TIMEOUT'
  if (result.status===2) return 'UNAVAILABLE'
  return result.status===0 ? result.stdout.trim() : 'ERROR'
}
try {
  execFileSync('swiftc',['-parse-as-library',file('LocalDecision.swift'),'-o',binary])
  const sources=['LocalDecision.swift','decision.mjs','run-local.mjs','../publication.mjs']
  const digest=createHash('sha256')
  for(const source of sources) digest.update(readFileSync(file(source)))
  const metadata={model:'Apple SystemLanguageModel.default',sampling:'greedy',maxResponseTokens:16,
    osBuild:execFileSync('sw_vers',['-buildVersion'],{encoding:'utf8'}).trim(),
    swift:execFileSync('swiftc',['--version'],{encoding:'utf8'}).split('\n')[0],
    node:process.version,sha256:digest.digest('hex'),cases:scenarios.length}
  console.log(JSON.stringify(metadata))
  for (const [index,item] of scenarios.entries()) {
    const conditions=['baseline','guided','prefetched']
    for(let offset=0;offset<conditions.length;offset++) {
      const condition=conditions[(index+offset)%conditions.length]
      const result=await probe(item,condition,classify)
      console.log(JSON.stringify({item,...result}))
      if(result.incomplete) process.exitCode=1
    }
  }
} finally {
  rmSync(dir,{recursive:true,force:true})
}
