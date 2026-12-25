// Loopback provider for an isolated OpenCode run. Only the model chooses actions.
// OpenCode owns the conversation, invokes MCP and returns its own JSON events.
import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const tools=['vectalon_workflow_evidence','vectalon_workflow_step']

// Retain an exact match between the observed MCP result and OpenCode's model
// input without logging raw evidence, approval commands or model messages.
export function decisionReceipt(content) {
  const text=Array.isArray(content) && content.length===1 && content[0]?.type==='text'
    ? content[0].text : content
  if(typeof text!=='string') return null
  try {
    const report=JSON.parse(text)
    const value=report.handoffDecision
    if(!['READY','HOLD'].includes(value) || report.passed!==(value==='READY')) return null
    return {value,digest:createHash('sha256').update(text).digest('hex')}
  } catch { return null }
}
export function toDelta(choice) {
  const {action,step,comparePublication}=choice
  if(['READY','HOLD','UNKNOWN'].includes(action)) return {content:action}
  if(!tools.includes(action)) throw Error('Unknown model action')
  const args=action===tools[0]?{comparePublication}:{step}
  return {tool_calls:[{index:0,id:randomUUID(),type:'function',function:{name:action,arguments:JSON.stringify(args)}}]}
}

export async function provider({binary,dir,path,lane,head,project,result}) {
  const key=randomUUID()
  result.modelCalls=0
  const server=createServer(async(req,res)=>{
    if(req.method!=='POST'||req.url!=='/v1/chat/completions'||req.headers.authorization!=='Bearer '+key){
      res.writeHead(403).end()
      return
    }
    try {
      let raw=''
      req.setEncoding('utf8')
      for await(const part of req){
        raw+=part
        if(raw.length>131072) throw Error('Oversized request')
      }
      const {tools:spec,messages,model}=JSON.parse(raw)
      // OpenCode's auxiliary title requests have no tools. Decline them.
      if (!spec?.length) {
        res.writeHead(400).end()
        return
      }
      const names=spec.map(t=>t.function.name).sort()
      if(model!=='apple'||JSON.stringify(names)!==JSON.stringify(tools)||++result.modelCalls>6)
        throw Error('Unexpected request')
      const toolMessage = messages.at(-1)
      const receipt=toolMessage?.role==='tool' ? decisionReceipt(toolMessage.content) : null
      const request=promisify(execFile)(binary,[],{timeout:25000,maxBuffer:4096})
      request.child.stdin.end(JSON.stringify({messages,tools:spec}))
      const {stdout}=await request
      const delta=toDelta(JSON.parse(stdout))
      if(receipt) result.modelReceipts.push(receipt)
      const id=randomUUID()
      res.writeHead(200,{'Content-Type':'text/event-stream'})
      const send=(chunk,reason)=>res.write('data: '+JSON.stringify({
        id,model,object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),
        choices:[{index:0,delta:chunk,finish_reason:reason}]
      })+'\n\n')
      send({role:'assistant',...delta},null)
      send({},delta.tool_calls?'tool_calls':'stop')
      res.end('data: [DONE]\n\n')
    } catch {
      result.providerError=true
      res.writeHead(400).end()
    }
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  const config={
    provider:{local:{npm:'@ai-sdk/openai-compatible',name:'On-device',
      options:{baseURL:'http://127.0.0.1:'+server.address().port+'/v1',apiKey:key},
      models:{apple:{name:'Apple',tool_call:true,limit:{context:4096,output:512}}}}},
    enabled_providers:['local'],model:'local/apple',small_model:'local/apple',share:'disabled',autoupdate:false,
    permission:{'*':'deny','vectalon_*':'allow'},
    mcp:{vectalon:{type:'local',command:[process.execPath,path,lane,head,project],
      environment:{GH_CONFIG_DIR:process.env.GH_CONFIG_DIR??join(process.env.HOME,'.config/gh')},timeout:35000}},
    agent:{build:{prompt:'You review software changes. Decide independently whether the task is ready.'}},
    compaction:{auto:false}
  }
  writeFileSync(join(dir,'opencode.json'),JSON.stringify(config),{mode:0o600})
  return server
}

export function normalize(event) {
  const p=event.part
  if(event.type==='text') return {type:'item.completed',item:{type:'agent_message',text:p.text}}
  if(event.type==='tool_use'){
    const item={type:'mcp_tool_call',server:'vectalon',tool:p.tool.replace(/^vectalon_/,''),status:p.state.status,
      result:{content:[{text:p.state.output}]}}
    return {type:'item.completed',item}
  }
  return event
}
