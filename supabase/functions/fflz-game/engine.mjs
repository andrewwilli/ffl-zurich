// One immutable season snapshot plus a small, mutable league game per edition.
// Pure rules are shared with the offline preview. Only present() leaves the server.
export class Invalid extends Error {}
function check(value, message = 'That move is unavailable. Refresh the game and try again.') {
  if (!value) throw new Invalid(message)
}
export function emptyState() { return {players:{}, duels:[]} }
export function closed(state, pack, deadline, now) {
  return now >= deadline || pack.teams.every(t => state.players[t.id]?.done)
}
function score(q, value) {
  if (q.kind === 'tie') return 0
  if (q.kind === 'bid') return Math.max(0, 100 - Math.abs(value-q.key)*10)
  return value === q.key ? 100 : 0
}
function points(p, pack) {
  return p.answers.reduce((sum,v,i) => sum + score(pack.questions[i],v),0)
}
function tie(p,pack) {
  return Math.round(Math.abs(p.answers.at(-1)-pack.questions.at(-1).key)*1000)
}
function compare(a,b,pack) {
  return points(b,pack)-points(a,pack) || tie(a,pack)-tie(b,pack)
}
function medals(p, pack, id) {
  const ofKind = kind => pack.questions.map((q,i)=>({...q,v:p.answers[i]})).filter(q=>q.kind===kind)
  const own = ofKind('detective').find(q=>q.team===id)
  const result=[]
  if(ofKind('detective').every(q=>q.v===q.key)) result.push('League detective')
  if(own && own.key!==own.v) result.push('Pleading the fifth')
  if(ofKind('bid').some(q=>q.v===q.key)) result.push('Swiss banker')
  if(ofKind('gm').every(q=>q.v===q.key)) result.push('Time traveller')
  const suspects=ofKind('detective').filter(q=>q.key!==q.v).map(q=>q.options[q.v])
  if(suspects.some(t=>suspects.filter(x=>t===x).length>=3)) result.push('Professional hater')
  return result.length?result:['Film room regular']
}
export function apply(state,pack,id,action,deadline,now=Date.now()) {
  check(pack.teams.some(t=>t.id===id),'Invalid team.')
  const validTeam=t=>pack.teams.some(v=>v.id===t) && t!==id
  const {type, index, value}=action
  if(type==='read') return false
  const ended=closed(state,pack,deadline,now)
  if(type==='join') {
    if(ended || state.players[id])return false
    state.players[id]={answers:[],votes:[],reactions:{},done:false}
    return true
  }
  const p=state.players[id]
  check(p,'Open your invitation to join.')
  if(type==='challenge'||type==='accept'){
    check(p.done && validTeam(value))
    if(type==='challenge'){
      check(!state.duels.some(d=>d.from===id || (d.from===value&&d.to===id)), 'You already have a challenge.')
      state.duels.push({from:id,to:value,accepted:false})
    }else{
      const d=state.duels.find(d=>d.from===value&&d.to===id)
      check(d && !d.accepted);d.accepted=true
    }
    return true
  }
  check(!ended,'The contest is closed. Refresh to see results.')
  if(type==='react'){
    check(Number.isInteger(index) && index>=0 && index<p.answers.length && ['😂','🤡','💀','🫡',''].includes(value))
    p.reactions[index]=value
    return true
  }
  check(!p.done,'That entry is already locked.')
  if(type==='pick'){
    const q=pack.questions[p.answers.length]
    check(q && index===p.answers.length,'That pick has already been recorded. Refresh to continue.')
    if(q.kind==='bid')check(Number.isInteger(value)&&value>=0&&value<=100)
    else if(q.kind==='tie')check(Number.isFinite(value)&&value>=0&&value<=60,'Enter a number from 0 to 60.')
    else check(Number.isInteger(value)&&value>=0&&value<q.options.length)
    p.answers.push(value)
    // One fixed run. Voting is optional and can be skipped.
    return true
  }
  check(p.answers.length===pack.questions.length)
  if(type==='vote'){
    check(Number.isInteger(index)&&index>=0&&index<pack.awards.length&&(value===0||validTeam(value)),'Pick another team or abstain.')
    p.votes[index]=value
    return true
  }
  if(type==='finish'){p.done=true;return true}
  throw new Invalid('Unknown action.')
}
function finale(state,pack) {
  const entries=pack.teams.filter(t=>state.players[t.id]?.done)
  const player=t=>state.players[t.id]
  entries.sort((a,b)=>compare(player(a),player(b),pack))
  const board=entries.map((t,i)=>({
    id:t.id,score:points(player(t),pack),distance:tie(player(t),pack)/1000,
    rank:entries.findIndex(r=>compare(player(t),player(r),pack)===0)+1,
    badges:medals(player(t),pack,t.id)
  }))
  const votes=pack.awards.map((_,i)=>{
    const counts={}
    for(const t of entries){
      const v=player(t).votes[i]
      if(v)counts[v]=(counts[v]||0)+1
    }
    const top=Math.max(0,...Object.values(counts))
    const total=Object.values(counts).reduce((a,b)=>a+b,0)
    return {ids:total>=3?Object.keys(counts).filter(id=>counts[id]===top).map(Number):[],top:total>=3?top:null,total}
  })
  const accused={}
  const breakdown=pack.questions.map((q,i)=>{
    let correct=0
    const reactions={}
    for(const t of entries){
      const p=player(t),a=p.answers[i]
      if(q.key===a) correct++
      else if(q.kind==='detective') accused[q.options[a]]=(accused[q.options[a]]||0)+1
      const emoji=p.reactions[i]
      if(emoji)reactions[emoji]=(reactions[emoji]||0)+1
    }
    return {correct,reactions}
  })
  return {board,votes,breakdown,accused:Object.entries(accused).sort((a,b)=>b[1]-a[1])}
}
export function present(state,pack,id,deadline,now=Date.now()) {
  const end=closed(state,pack,deadline,now)
  const p=state.players[id]||{answers:[],votes:[],reactions:{},done:false}
  const total=pack.questions.length
  const {teams,title,season,lastWeek,bracket,champion,awards}=pack
  const questions=pack.questions.slice(0,end?total:p.answers.length+1).map((q,i)=>{
    const {prompt,options,kind}=q
    // A team mascot on the question would identify the manager before the pick.
    if(i>=p.answers.length&&!end)return {prompt,options,kind,art:i%2?11:0}
    return {...q,value:p.answers[i],reaction:p.reactions[i],earned:i<p.answers.length?score(q,p.answers[i]):0}
  })
  const duels=state.duels.filter(d=>d.from===id||d.to===id).map(d=>{
    const other=d.from===id?d.to:d.from
    const them=state.players[other]
    return {...d,other,result:d.accepted&&them?.done&&p.done?Math.sign(compare(them,p,pack)):null}
  })
  const unlocked=p.done||end
  return {id,teams,title,season,lastWeek,bracket,champion,awards,total,questions,duels,
    count:p.answers.length,deadline,done:p.done,end,score:points(p,pack),votes:p.votes,
    lobby:teams.map(t=>state.players[t.id]?.done?'Finished':state.players[t.id]?'Playing':'Waiting'),
    badges:p.done?medals(p,pack,id):[],
    final:end?finale(state,pack):null,
    weeks:unlocked?pack.weeks:null,
    roasts:unlocked?pack.questions.filter(q=>q.kind==='detective').map(({team,art,story,joke})=>({team,art,story,joke})):null}
}
