import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, writeFileSync, readFileSync, rmSync,statSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {gameHandler} from '../supabase/functions/fflz-game/handler.mjs'
import {gameStore,databaseOptions} from '../supabase/functions/fflz-game/store.mjs'
import {rehearsal} from '../scripts/rehearsal.mjs'
import {emptyState} from '../supabase/functions/fflz-game/engine.mjs'

const origin='https://example.org'
const pack={title:"A manager's quiz",teams:Array.from({length:10},(_,i)=>({id:i+1,name:'Name '+i})),awards:[['MVP']],questions:[
 {kind:'detective',team:1,key:0,options:['A','B'],story:'hidden story',art:4},{kind:'tie',key:19}
]}
const hash=t=>createHash('sha256').update(t).digest('hex')
const token='1'.repeat(48)
const request=(action,code=token,site=origin)=>new Request('https://game.example.org',{
 method:'POST',headers:{Origin:site},body:JSON.stringify({edition:'test',token:code,action})
})

test('private launch files keep original invites and contain ten unique codes with matching hashes',t=>{
 const cwd=mkdtempSync(join(tmpdir(),'fflz-test-'))
 t.after(()=>rmSync(cwd,{recursive:true,force:true}))
 writeFileSync(join(cwd,'test.json'),JSON.stringify(pack))
 const launch=()=>spawnSync(process.execPath,[resolve('scripts/launch.mjs'),'test.json',origin+'/ffl-zurich/'],{cwd})
 assert.equal(launch().status,0)
 const path=join(cwd,'.private/test/invites.txt')
 const links=readFileSync(path,'utf8')
 const sql=readFileSync(join(cwd,'.private/test/launch.sql'),'utf8')
 assert(sql.startsWith('insert into fflz.editions '))
 assert(sql.includes("manager''s quiz"))
 assert.equal(statSync(path).mode&0o077,0)
 const keys=links.split('\n').filter(s=>s.startsWith(origin+'/ffl-zurich/#join=test.')).map(s=>s.split('.').at(-1))
 assert.equal(new Set(keys).size,10)
 keys.forEach((s,i)=>{
   assert.match(s,/^[0-9a-f]{48}$/)
   assert(!sql.includes(s))
   assert(sql.includes('"'+hash(s)+'":'+(i+1)))
 })
 assert.notEqual(launch().status,0)
 assert.equal(readFileSync(path,'utf8'),links)
})

test('game login uses the dedicated password on direct and pooled endpoints',()=>{
 const env=new Map([['SUPABASE_DB_URL','postgres://postgres:admin@db.example.org:5432/postgres']])
 assert.throws(()=>databaseOptions(env))
 env.set('FFLZ_DB_PASSWORD','fixture')
 const direct=databaseOptions(env)
 assert.equal(direct.username,'fflz_game')
 assert.equal(direct.password,'fixture')
 assert(!JSON.stringify(direct).includes('admin'))
 env.set('SUPABASE_DB_URL','postgresql://postgres.abcdefghijklmnopqrst:admin@host.example.org:6543/postgres')
 const pooled=databaseOptions(env)
 assert.equal(pooled.username,'fflz_game.abcdefghijklmnopqrst')
 assert.equal(pooled.prepare,false)
 assert.equal(pooled.port,6543)
 assert.equal(pooled.ssl,true)
 assert(!JSON.stringify(pooled).includes('admin'))
})

test('service handles preflight, malformed invites, wrong codes and restricted origins',async()=>{
 let reads=0
 const handler=gameHandler(origin,async()=>{reads++;return null})
 const pre=await handler(new Request('https://game.example.org',{method:'OPTIONS'}))
 assert.equal(pre.headers.get('Access-Control-Allow-Origin'),origin)
 assert.equal(pre.status,204)
 assert.equal((await handler(request({type:'join'},'malformed'))).status,401)
 assert.equal((await handler(request({type:'join'},token,'https://other.example.org'))).status,403)
 assert.equal((await handler(request({type:'join',large:'a'.repeat(2200)}))).status,413)
 assert.equal(reads,0)
 assert.equal((await handler(request({type:'join'}))).status,401)
 assert.equal(reads,1)
 const broken=gameHandler(origin,async()=>{throw Error('database secret')})
 const response=await broken(request({type:'join'}))
 assert.equal(response.status,503)
 assert(!(await response.text()).includes('database secret'))
})

// Emulate the single-row transaction and verify parameter binding in the store.
function fixture(edition){
 const row={id:'test',pack:edition,state:emptyState(),revision:0,deadline:new Date(Date.now()+3600000)}
 const managers=new Map(edition.teams.map(t=>[hash(t.id.toString(16).repeat(48)),t.id]))
 let queue=Promise.resolve()
 const sql={begin(run){
   const result=queue.then(async()=>{
     let invite
     const tx=async (parts,...params)=>{
       const query=parts.join('_')
       if(query.includes('set_config')){
         assert.match(query,/fflz.invite_hash.*true/)
         invite=params[0]
         return []
       }
       if(query.includes('from fflz.editions')){
         assert.match(query,/for update/i)
         assert.deepEqual(params,[invite,'test',invite])
         return managers.has(invite)?[{...structuredClone(row),manager:managers.get(invite)}]:[]
       }
       assert.match(query,/update fflz.editions set state=/)
       assert.deepEqual(params.slice(1),[row.id,row.revision])
       row.state=params[0]
       return [{revision:++row.revision}]
     }
     tx.json=value=>structuredClone(value)
     return run(tx)
   })
   queue=result.catch(()=>{})
   return result
 }}
 return {handler:gameHandler(origin,gameStore(sql)),row}
}

test('simultaneous submissions preserve both managers and reject duplicate picks',async()=>{
 const {handler,row}=fixture(pack)
 const [joined,other]=await Promise.all([handler(request({type:'join'})),handler(request({type:'join'},'2'.repeat(48)))])
 assert.equal(joined.status,200)
 assert.match(joined.headers.get('cache-control'),/no-store/)
 const body=await joined.text()
 assert(!/hidden story|access_hashes|players/.test(body))
 assert.equal(other.status,200)
 const lobby=await (await handler(request({type:'read'}))).json()
 assert.deepEqual(lobby.lobby.slice(0,2),['Playing','Playing'])
 const pick={type:'pick',index:0,value:0}
 const responses=await Promise.all([handler(request(pick)),handler(request(pick))])
 const [first,duplicate]=responses.sort((a,b)=>a.status-b.status)
 assert.equal(first.status,200)
 const result=await first.json()
 assert.equal(result.questions[0].story,'hidden story')
 assert(!('key' in result.questions[1]))
 assert.equal(duplicate.status,409)
 assert.equal(row.state.players[1].answers.length,1)
 assert.equal(row.revision,3)
})

test('ten fictional managers finish, resume, vote, react and duel through the handler',async()=>{
 const demo=rehearsal(),{handler}=fixture(demo)
 const send=async(id,type,props={})=>{
   const res=await handler(request({type,...props},id.toString(16).repeat(48)))
   assert.equal(res.status,200)
   const v=await res.json()
   assert(!('access_hashes' in v || 'players' in v || 'pack' in v))
   return v
 }
 for(const {id} of demo.teams){
   let v=await send(id,'join')
   for(const [index,q] of demo.questions.entries()){
     assert.equal(v.count,index)
     assert(!('key' in v.questions[index]))
     await send(id,'pick',{index,value:q.key})
     v=await send(id,'react',{index,value:'😂'})
     if(index===3)v=await send(id,'join')
   }
   for(const index of demo.awards.keys())await send(id,'vote',{index,value:id===1?2:1})
   v=await send(id,'finish')
   if(id===1)await send(1,'challenge',{value:2})
   if(id===2)assert.equal((await send(2,'accept',{value:1})).duels[0].result,0)
   if(id!==10)assert.equal(v.final,null)
 }
 const final=await send(1,'read')
 assert.equal(final.final.board.length,10)
 assert.equal(final.final.votes[0].top,9)
 assert.equal(final.final.breakdown[0].reactions['😂'],10)
 assert.equal(final.score,2000)
})
