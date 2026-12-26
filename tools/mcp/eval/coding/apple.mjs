// OpenCode retains tool execution. This provider maps a locally generated action
// to a tool call. It never selects the step, supplies code, or injects a verdict.
import {randomUUID} from 'node:crypto'
import {execFile,execFileSync} from 'node:child_process'
import {createServer} from 'node:http'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'

function compact(messages,spec) {
  const recent=messages.filter(m=>m.role!=='system')
  const transcript=recent.filter(m=>m.role!=='user').map(m=>{
    const calls=(m.tool_calls??[]).map(t=>t.function.name+' '+t.function.arguments)
    const text=Array.isArray(m.content)?m.content.map(c=>c.text).join(' '):m.content
    return m.role+': '+(calls.join(' ')||text||'')
  })
  const task=recent.filter(m=>m.role==='user').map(m=>typeof m.content==='string'?m.content:m.content.map(c=>c.text).join(' ')).join(' ')
  const tools=spec.map(t=>t.function.name+' '+t.function.description)
  return ['Task',task,'Available tools',...tools,'Prior calls',...recent.flatMap(m=>(m.tool_calls??[]).map(t=>t.function.name)),
    'Recent turns',transcript.join('\n').slice(-5100)].join('\n')
}

export async function apple(config,dir,report){
  const schema=process.env.TRIAL_APPLE_SCHEMA==='1'
  if(schema)report.adapter='schema'
  const binary=join(dir,'action')
  execFileSync('swiftc',['-parse-as-library',fileURLToPath(new URL(schema?'SchemaAction.swift':'CodingAction.swift',import.meta.url)),'-o',binary])
  report.os=execFileSync('sw_vers',['-buildVersion'],{encoding:'utf8'}).trim()
  report.modelCalls=0
  const key=randomUUID()
  const server=createServer(async(req,res)=>{
    if(req.method!=='POST'||req.url!=='/v1/chat/completions'||req.headers.authorization!=='Bearer '+key)return res.writeHead(403).end()
    try{
      let body=''
      req.setEncoding('utf8')
      for await(const s of req){body+=s;if(body.length>1048576)throw Error('Too large')}
      const {tools,messages,model}=JSON.parse(body)
      if(!tools?.length)return res.writeHead(400).end()
      if(model!=='apple'||tools.some(t=>!t.function.name.startsWith('trial_'))||++report.modelCalls>32)throw Error('Unexpected request')
      const request=promisify(execFile)(binary,[],{timeout:35000,maxBuffer:65536})
      const prompt=compact(messages,tools)
      const specFields=tools.map(({function:fn})=>[fn.name,Object.keys(fn.parameters.properties).filter(key=>!['start','end'].includes(key))])
      const paths=tools.find(t=>t.function.name==='trial_read_file')?.function.parameters.properties.path.enum
      request.child.stdin.end(schema?JSON.stringify({prompt,paths,tools:Object.fromEntries(specFields)}):prompt)
      const {stdout}=await request
      const {action,...fields}=JSON.parse(stdout)
      const fn=tools.find(t=>[action,'trial_'+action].includes(t.function.name))?.function
      let delta
      if(fn){
        const args=Object.fromEntries(Object.entries(fields).filter(([k,v])=>v!=null&&Object.hasOwn(fn.parameters.properties,k)))
        if(fn.name==='trial_read_file'){args.start??=1;args.end??=0}
        delta={tool_calls:[{index:0,id:randomUUID(),type:'function',function:{name:fn.name,arguments:JSON.stringify(args)}}]}
      }else delta={content:action}
      const id=randomUUID()
      res.writeHead(200,{'Content-Type':'text/event-stream'})
      const send=(chunk,reason)=>res.write('data: '+JSON.stringify({id,model,object:'chat.completion.chunk',created:Math.floor(Date.now()/1000),
        choices:[{index:0,delta:chunk,finish_reason:reason}]})+'\n\n')
      send({role:'assistant',...delta},null)
      send({},fn?'tool_calls':'stop')
      res.end('data: [DONE]\n\n')
    }catch{report.errors++;report.diagnostic='local-provider';res.writeHead(400).end()}
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  Object.assign(config,{provider:{local:{npm:'@ai-sdk/openai-compatible',name:'Apple on device',options:{baseURL:'http://127.0.0.1:'+server.address().port+'/v1',apiKey:key},
    models:{apple:{name:'Apple',tool_call:true,limit:{context:65536,output:512}}}}},
    enabled_providers:['local'],model:'local/apple',small_model:'local/apple',compaction:{auto:false}})
  return server
}
