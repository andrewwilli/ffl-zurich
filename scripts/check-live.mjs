// No real invitations or database credentials in CI. A commissioner can provision a
// disposable, entirely fictional test row for one commit and remove it after this job.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
const origin='https://andrewwilli.github.io'
const endpoint=readFileSync('web/config.js','utf8').match(/https:\/\/[a-z0-9]{20}\.supabase\.co\/functions\/v1\/fflz-game/)?.[0]
assert(endpoint)
const pre=await fetch(endpoint,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'},signal:AbortSignal.timeout(20000)})
assert(pre.ok)
assert.equal(pre.headers.get('access-control-allow-origin'),origin)
const sha=process.env.GITHUB_SHA
assert.match(sha,/^[0-9a-f]{40}$/)
const edition='check-'+sha
const send=async (action,token)=>fetch(endpoint,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
  body:JSON.stringify({edition,token,action}),signal:AbortSignal.timeout(20000)})
const denied=await send({type:'read'},'0'.repeat(48))
assert.equal(denied.status,401)
assert.match((await denied.json()).error,/personal invitation/)
console.log('Live CORS and database-backed invitation rejection passed')
const id=createHash('sha256').update(edition).digest('hex').slice(0,48)
const join=await send({type:'join'},id)
if(join.status===401){
  console.log('No temporary test row for this commit. Skipping live write test.')
}else{
  assert.equal(join.status,200)
  const first=await join.json()
  assert.equal(first.title,'Rehearsal · Fictional league')
  assert.equal(first.count,0)
  assert(!('key' in first.questions[0]))
  const action={type:'pick',index:0,value:0}
  const saved=await send(action,id)
  assert.equal(saved.status,200)
  const resume=await (await send({type:'read'},id)).json()
  assert.equal(resume.count,1)
  assert.equal(resume.questions[0].value,0)
  assert(!('key' in resume.questions[1]))
  assert.equal((await send(action,id)).status,409)
  console.log('Live disposable edition passed join, lock, resume, hidden answer and duplicate pick checks')
}
