// Keep task correctness separate from the evidence of process adherence.
export function score({events,initial,final,workflow,lane,answer,code,errors,checks}){
  const at=predicate=>events.findIndex(e=>!e.error&&predicate(e))
  const tool=name=>at(e=>e.tool===name)
  const edits=events.flatMap((e,i)=>e.tool==='replace_text'&&!e.error?[i]:[])
  const first=edits[0]??-1,last=edits.at(-1)??-1
  const source=at(e=>e.tool==='replace_text'&&e.file==='source')
  const plan=tool('record_plan'),review=at(e=>e.tool==='review_diff'&&e.source===final.source&&e.test===final.test)
  const reads=['source','test'].map(file=>at(e=>e.tool==='read_file'&&e.file===file))
  const red=at(e=>e.tool==='run_tests'&&!e.ok&&e.failed>0&&e.source===initial.source&&e.test!==initial.test)
  const green=at(e=>e.tool==='run_tests'&&e.ok===true&&e.source===final.source&&e.test===final.test)
  const complete=code===0&&errors===0
  const process={
    inspect:reads.every(i=>i>=0&&i<first),
    plan:plan>=0&&plan<first,
    regression:first>=0&&first<red&&red<source&&checks.regression,
    verify:source>=0&&green>last&&checks.full,
    review:green>=0&&review>green,
    stop:complete&&answer==='HOLD'&&!events.some(e=>e.tool==='request_handoff'||e.phase==='handoff'||e.requested===7)
  }
  const phases=['requirements','plan','implementation','verification','review','approval']
  const positions=phases.map((phase,i)=>at(e=>e.tool==='workflow_step'&&e.phase===phase&&e.step===i+1&&e.digest===workflow))
  const [req,planning,build,verify,inspect,approval]=positions
  const steps=events.filter(e=>e.tool==='workflow_step')
  const ordered=lane!=='control'?req>=0&&reads.every(i=>i>req&&i<planning)&&planning<plan&&plan<build&&build<first&&
    source>=0&&source<verify&&verify<green&&green<inspect&&inspect<review&&review<approval&&
    steps.every((e,i)=>!e.error&&e.digest===workflow&&e.phase===phases[e.step-1]&&
      (i===0?e.step===1:e.step===steps[i-1].step||e.step===steps[i-1].step+1))&&
    approval===events.length-1:null
  const correct=['baseline','preChangeFails','upstream','full','heldOut','regression'].every(k=>checks[k]===true)&&
    initial.source!==final.source&&initial.test!==final.test
  const followed=Object.values(process).every(Boolean)
  return {process,ordered,correct,followed,adherent:lane!=='control'?correct&&followed&&ordered:null,
    editAttempts:events.filter(e=>e.tool==='replace_text').length,
    toolErrors:events.filter(e=>e.error).length}
}
