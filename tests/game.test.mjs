import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {apply,present,emptyState} from '../supabase/functions/fflz-game/engine.mjs'
import {updateSeason, recapSQL} from '../scripts/season.mjs'

// A fabricated fixture keeps real answers out of version control.
const teams=Array.from({length:10},(_,i)=>({id:i+1,name:'Team '+(i+1)}))
const pack={leagueId:'123',season:2026,teams,awards:[['An award']],questions:[
 {kind:'detective',prompt:'who?',team:1,key:1,options:['A','B','C'],story:'secret story'},
 {kind:'gm',prompt:'who scores more?',key:0,options:['X','Y']},
 {kind:'bid',prompt:'guess',key:12},
 {kind:'tie',prompt:'when?',key:24.123}
]}
const session=()=>{
 const state=emptyState(),run=(id,type,fields={},time=0)=>apply(state,pack,id,{type,...fields},10,time)
 const view=(id,time=0)=>present(state,pack,id,10,time)
 const play=(id,tie=24)=>{run(id,'join');[1,0,15,tie].forEach((value,index)=>run(id,'pick',{value,index}))}
 return {state,run,view,play}
}
test('unknown invite, answer hiding, stale submissions, resume',()=>{
 const {run,view}=session()
 assert.throws(()=>run(0,'join'))
 run(1,'join')
 const first=view(1)
 assert(!JSON.stringify(first).includes('secret story'))
 assert(!('key' in first.questions[0]))
 assert.equal(first.questions.length,1)
 assert.throws(()=>run(1,'pick',{index:0,value:3}))
 assert.throws(()=>run(1,'pick',{index:2,value:0}))
 assert.throws(()=>run(1,'finish'))
 run(1,'pick',{index:0,value:1})
 run(1,'react',{index:0,value:'😂'})
 assert.throws(()=>run(1,'pick',{index:0,value:0}))
 assert.equal(run(1,'join'),false)
 const next=view(1)
 assert.equal(next.count,1)
 assert.equal(next.questions[0].story,'secret story')
 assert.equal(next.questions[0].reaction,'😂')
 assert(!('key' in next.questions[1]))
 assert.equal(view(2).final,null)
 assert.equal(view(2).roasts,null)
})
test('accepted asynchronous challenges, score, tiebreak and locked entries',()=>{
 const {run,view,play}=session()
 play(1);run(1,'finish')
 assert.equal(view(1).score,270)
 assert.throws(()=>run(1,'challenge',{value:1}))
 run(1,'challenge',{value:2})
 assert.throws(()=>run(1,'challenge',{value:3}))
 assert.equal(view(2).duels[0].result,null)
 play(2,24.12);run(2,'finish')
 assert.throws(()=>run(2,'challenge',{value:1}))
 run(2,'accept',{value:1})
 assert.equal(view(1).duels[0].result,-1)
 assert.equal(view(2).duels[0].result,1)
 assert.equal(view(1).final,null)
 assert.equal(view(1,10).final.board[0].id,2)
 assert.throws(()=>run(1,'finish'))
})
test('ballots hidden, self-vote blocked, at least 3 votes required, unlock with 10 players',()=>{
 const {run,view,play}=session()
 for(let i=1;i<=10;i++){
  play(i)
  assert.throws(()=>run(i,'vote',{index:0,value:i}))
  run(i,'vote',{index:0,value:i===1?2:1})
  run(i,'finish')
  assert.throws(()=>run(i,'vote',{index:0,value:0}))
  if(i<10)assert.equal(view(i).final,null)
  if(i===2)assert.equal(view(1,10).final.votes[0].top,null)
 }
 const got=view(4)
 assert.deepEqual(got.final.votes[0],{ids:[1],top:9,total:10})
 assert.equal(got.final.board.length,10)
 assert(got.final.board.every(x=>x.rank===1&&!('votes' in x)))
})
test('deadline blocks unfinished people and ignores their votes',()=>{
 const {play,view,run}=session()
 play(1);run(1,'vote',{index:0,value:2})
 assert.throws(()=>run(1,'finish',{},10))
 assert.equal(view(1,10).final.board.length,0)
 assert.equal(view(1,10).final.votes[0].total,0)
 assert(view(2,10).end)
})
test('no live results, validate both transitions, keep snapshots isolated',()=>{
 const league={league_id:'123',season:'2026',settings:{playoff_week_start:15,playoff_round_type:0,last_scored_leg:15}}
 const bracket=[{r:2,t1:1,t2:2,w:1,l:2},{r:2,t1:3,t2:4,w:3,l:4},{r:3,p:1,t1:1,t2:3}]
 const match=(matchup_id,roster_id,points)=>({matchup_id,roster_id,points})
 const games={16:[match(1,1,150),match(1,2,133),match(2,3,144),match(2,4,138)],17:[match(1,1,145),match(1,3,155)]}
 const update=stage=>updateSeason(pack,stage,league,bracket,games)
 assert.throws(()=>update('finalists'))
 league.settings.last_scored_leg=16
 const next=update('finalists')
 assert.equal(next.questions.length,6)
 assert.equal(next.champion,undefined)
 const sql=recapSQL(next)
 assert(sql.includes("e.id = 'semis-2026'"))
 assert(sql.includes("is distinct from 'true'"))
 assert(!/questions|access_hashes|set state/i.test(sql))
 assert.throws(()=>recapSQL(next,"bad/id"))
 assert.throws(()=>update('champion'))
 league.settings.last_scored_leg=17
 assert.throws(()=>update('champion'))
 Object.assign(bracket[2],{w:3,l:1})
 const last=update('champion')
 assert.equal(last.champion,3)
 assert.equal(last.questions.at(-1).kind,'tie')
 assert.equal(last.questions.length,7)
 assert.equal(pack.questions.length,4)
 bracket[2].t2=4
 assert.throws(()=>update('champion'))
})
test('actual edition is complete and supports ten independent runs',{skip:!existsSync('editions/semis-2026.json')},()=>{
 const season=JSON.parse(readFileSync('editions/semis-2026.json','utf8'))
 const s=emptyState()
 assert.equal(season.questions.length,21)
 assert.equal(season.weeks.length,6)
 for(const w of season.weeks){
  for(const t of season.teams){
   const [opp,pts,,top,best]=w[t.id]
   assert.equal(w[opp][0],t.id)
   assert(best>=pts&&pts>=top)
  }
 }
 for(const {id} of season.teams){
  const act=(type,x)=>apply(s,season,id,{type,...x},1,0)
  act('join')
  season.questions.forEach((q,index)=>{
    const v=present(s,season,id,1,0)
    assert.equal(v.count,index)
    assert(!('key' in v.questions[index]))
    assert(!season.teams.some(t=>t.art===v.questions[index].art))
    act('pick',{index,value:q.key})
  })
  act('finish')
 }
 const v=present(s,season,1,1,0)
 assert.equal(v.final.board.length,10)
 assert.equal(v.score,2000)
 assert.equal(v.roasts.length,10)
})
