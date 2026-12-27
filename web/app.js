(() => {
'use strict'
const $=id=>document.getElementById(id)
const offline=window.PREVIEW
const root=$('app')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const num=n=>Number(n).toFixed(2)
const img=n=>offline?offline.art[n]:'art/'+n+'.webp'
const icon=(n,cls='portrait')=>'<img class="'+cls+'" src="'+img(n)+'" alt="">'
const scene=(n,small=false)=>'<div class="scene '+(small?'small':'')+'" aria-hidden="true"><span class="star">★</span>'+icon(n,'')+'<span class="star">✦</span></div>'
const arrow='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M3 12h17M13 5l7 7-7 7"/></svg>'
const button=(label,act,cls='secondary',extra='')=>'<button class="'+cls+'" data-act="'+act+'" '+extra+'>'+label+'</button>'
const cta=(label,act,extra='')=>button(label+' '+arrow,act,'cta full',extra)
const txt=(s,c='sub')=>'<p class="'+c+'">'+s+'</p>'
const title=(s,c='')=>'<h1 class="'+c+'">'+s+'</h1>'
const block=(s,cls='')=>'<section class="vertical '+cls+'">'+s+'</section>'
const note=s=>txt(s,'kicker')
const money=n=>'$'+n
const marks=['😂','🤡','💀','🫡']
let data, view='home',tab='score',pick=null,openVote=0,working=false,toastTimer,scenario='all',swap=1,localID=7
let invite=''
const localKey='fflz:invite:'+location.pathname
const pref=(key,value)=>{
  try{if(value===undefined)return localStorage.getItem(key);if(value==null)localStorage.removeItem(key);else localStorage.setItem(key,value)}catch{}
}
function notify(message){$('toast').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',4300)}
const team=id=>data.teams.find(t=>t.id===Number(id))
const name=id=>esc(team(id)?.name||'TBD')
const me=()=>team(data.id)
const options=(teams,sel)=>teams.map(t=>'<option value="'+t.id+'" '+(Number(sel)===t.id?'selected':'')+'>'+esc(t.name)+'</option>').join('')
const otherTeams=()=>data.teams.filter(t=>t.id!==data.id)
const ending=()=>new Date(data.deadline).toLocaleString('en-GB',{timeZone:'Europe/Zurich',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' Zürich'
function cleanInvite(raw){
  const value=String(raw||'').trim().split('#join=').at(-1)
  return /^[a-z0-9-]{3,48}\.[a-f0-9]{48}$/.test(value)?value:''
}
async function send(type,props={}){
  if(working)return false
  working=true
  root.setAttribute('aria-busy','true')
  try{
    const action={type,...props}
    if(offline)data=offline.call(localID,action)
    else {
      const [edition,token]=invite.split('.')
      if(!window.GAME_URL)throw Error('This build needs its Supabase endpoint. Open the local preview to test.')
      const res=await fetch(window.GAME_URL,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({edition,token,action}),signal:AbortSignal.timeout(15000)})
      const result=await res.json()
      if(!res.ok)throw Error(result.error||'Could not join. Check your invitation.')
      data=result;pref(localKey,invite)
    }
    return true
  }catch(err){notify(err.message||'Connection lost. Refresh to resume.');return false}
  finally{working=false;root.removeAttribute('aria-busy')}
}
function header(){
  const left=button('<span class="cross"></span>FFL Zurich','home','brand')
  const right=data?button('Lobby','lobby','link')+button('Refresh','refresh','link'):'<span class="mini">'+(offline?'Local preview':'League game')+'</span>'
  return '<nav>'+left+'<div class="row">'+right+'</div></nav>'
}
function start(){
  const label=offline?esc(offline.title):'2026 · League edition'
  const join=offline?'<label class="mini" for="localTeam">Play locally as</label><select id="localTeam">'+options(offline.teams,localID)+'</select>'+cta('Enter the game','enter')+txt('Practice on this device. League scores stay untouched.'):
  '<label for="invite" class="mini">Your private invitation</label><input id="invite" autocomplete="off" type="password" placeholder="Paste your invite link or code">'+cta('Join my team','enter')+txt('Your commissioner has a personal link for each manager.')
  return '<div class="hero"><div class="intro"><div class="chit">'+label+'</div><h1 class="title">The <span>Reckoning</span></h1><p>Ten managers. One season of questionable decisions. Who remembers what actually happened?</p></div>'+scene(0)+'<div class="playbox">'+join+'</div></div><div class="strip"><span><b>01</b> Who did this?</span><span><b>02</b> Run the lineup</span><span><b>03</b> Guess the bid</span><span><b>04</b> League awards</span></div>'
}
function bracket(){
  const matches=data.bracket.filter(m=>m.round===Math.max(...data.bracket.map(b=>b.round)))
  const heading=data.champion?'Champion · '+name(data.champion):matches[0]?.round===3?'Championship matchup':'The semifinals'
  return '<div class="card">'+note(heading)+matches.map(m=>'<div class="line"><span>'+name(m.left)+'</span><span class="mini">'+(m.scores?m.scores.map(v=>num(v/100)).join(' – '):'vs')+'</span><span>'+name(m.right)+'</span></div>').join('')+txt('Results through Week '+data.lastWeek+' · '+esc(data.title))+'</div>'
}
function home(){
  const t=me(),wins=t.run.split('W').length-1
  const played=data.count>0
  const next=data.done||data.end?'View my results':played?'Resume game':'Start playing'
  return block(note(esc(data.title)+(offline?' · Local preview':''))+title('Hey, '+name(t.id)+'!')+
    '<div class="card vertical compact"><div class="row">'+icon(t.art)+'<div><h3>'+wins+'–'+(t.run.length-wins)+' regular season</h3>'+txt(num(t.pf/100)+' points for · '+num(t.pa/100)+' against')+'</div></div><div class="run">'+[...t.run].map(s=>'<span class="'+s.toLowerCase()+'">'+s+'</span>').join('')+'</div></div>'+
    (played?progress():'')+cta(next,'play')+
    (played&&!data.done&&!data.end?button('Review locked answers','book','secondary full'):'')+
    txt(data.end?'The league results are in.':offline?(offline.volatile?'This browser can only save your practice until you close this page.':'Progress stays in this browser.'):'Play at your own pace until '+ending()+'.')+
    '<details><summary>How to play · about 7 minutes</summary>'+txt('Everyone gets the same questions. Lock in a pick to see the answer. Each correct team or lineup pick earns 100 points. Bids earn 100 minus 10 for each dollar off, down to zero.')+txt('Closest guess breaks a points tie. Awards are optional. You can leave and resume at any time. Submit the ballot to enter the standings. Nobody gets a speed bonus.')+txt('The league reveal opens after all ten finish or the deadline passes. Only completed entries count. Individual ballots are hidden from other managers.')+'</details>'+
    bracket()+button(offline?'Switch practice team':'Leave this device','leave','link')+
    (offline?button('Reset all local practice','reset','link'):''))
}
function progress(){
  return '<div><div class="between"><span class="mini">'+data.count+' of '+data.total+' locked</span><span class="counter">'+data.score+' pts</span></div><div class="track">'+
  Array.from({length:data.total},(_,i)=>{const q=data.questions[i];return '<i class="'+(i===data.count?'active':i>data.count?'':q.kind==='tie'?'active':q.earned===100?'win':q.earned?'partial':'loss')+'"></i>'}).join('')+'</div></div>'
}
const labels={detective:'Who did this?',gm:'Take the headset',bid:'Name the price',tie:'Tiebreaker',playoff:'Playoff bonus'}
function ask(){
  const q=data.questions[data.count]
  if(!q||data.end)return data.end?results():ballot()
  const kind=q.kind
  let choices
  if(kind==='bid')choices='<div class="card vertical compact"><div class="price">'+button('−','minus')+'<b id="amount">$'+pick+'</b>'+button('+','plus')+'</div><input id="bid" aria-label="Your bid in dollars" type="range" min="0" max="100" step="1" value="'+pick+'"><div class="between mini"><span>$0</span><span>Waiver bid</span><span>$100</span></div></div>'
  else if(kind==='tie')choices='<label class="vertical compact center">Seconds between the two drops<input type="number" min="0" max="60" step="any" placeholder="0–60 seconds" inputmode="decimal" id="seconds"></label>'
  else choices='<div class="choices">'+q.options.map((x,i)=>button('<span>'+String.fromCharCode(65+i)+'</span>'+esc(x),'pick:'+i,'pick '+(i===pick?'selected':''),'aria-pressed="'+(pick===i)+'"')).join('')+'</div>'
  return block(progress()+block(note(labels[kind]+(kind==='detective'?' · Case '+(data.count+1)+' / 10':''))+scene(q.art,true)+'<p class="question">'+esc(q.prompt)+'</p>','center compact')+choices+cta('Lock in answer','lock',pick==null?'disabled':'')+
    txt(kind==='bid'?'100 for a perfect bid. Lose 10 for each dollar off.':kind==='tie'?'Closest guess breaks a tie. No points at stake.':kind==='gm'?'Pick the higher scorer in hindsight. Other starters stay fixed.':'A correct pick is worth 100 points.','sub center'))
}
const correct=q=>q.kind==='bid'?money(q.key):q.kind==='tie'?q.key+' seconds':esc(q.options[q.key])
const given=q=>q.value==null?'No answer':q.kind==='bid'?money(q.value):q.kind==='tie'?q.value+' seconds':esc(q.options[q.value])
function answer(){
  const i=data.count-1,q=data.questions[i]
  const verdict=q.kind==='tie'?'Guess recorded':q.earned===100?'Nailed it!  +100':q.earned?'So close!  +'+q.earned:'Ouch!  +0'
  return block(progress()+block(txt(verdict,'kicker '+(q.earned?'positive':'negative'))+title(correct(q))+txt('You picked '+given(q))+scene(q.art,true),'center compact')+
    '<section class="paper"><span class="label">The receipts</span><p>'+esc(q.story)+'</p></section><h3 class="center">'+esc(q.joke)+'</h3>'+
    (!data.end?'<div class="row wrap" style="justify-content:center">'+marks.map(m=>button(m,'react:'+m,'reaction '+(m===q.reaction?'selected':''),'aria-pressed="'+(m===q.reaction)+'"')).join('')+'</div>':'')+
    cta(data.end?'League results':data.count===data.total?'Vote on awards':'Next question','next'))
}
function ballot(){
  const a=data.awards[openVote]
  return block(note('Awards · '+(openVote+1)+' / '+data.awards.length)+title(esc(a[0]))+txt(esc(a[1]),'question')+
   '<div class="choices">'+otherTeams().map(t=>button(icon(t.art,'tiny')+esc(t.name),'vote:'+t.id,'pick '+(t.id===data.votes[openVote]?'selected':''))).join('')+'</div>'+
   '<div class="between">'+button('Previous','prevVote','link',!openVote?'disabled':'')+button('Abstain','vote:0','link')+button('Review ballot','review','link')+'</div>'+txt('Managers only see aggregate winners. At least three votes per award are required.'))
}
function review(){
  return block(note('Final step')+title('Your ballot')+txt('Tap an award to edit it. Blank votes are fine. Submit to lock your entry and unlock your roast.')+
    '<div>'+data.awards.map(([n],i)=>button('<span>'+esc(n)+'</span><b>'+(data.votes[i]?name(data.votes[i]):'Abstain')+'</b>','edit:'+i,'line full')).join('')+'</div>'+cta('Submit and see my roast','finish'))
}
function lobby(){
  const n=data.lobby.filter(l=>l==='Finished').length
  return block(note('League lobby')+title(n+' of 10 finished')+txt(data.end?'Results are open.':offline?'This lobby contains your local practice teams.':'Scores unlock when all ten finish or at '+ending()+'.')+
  '<div>'+data.teams.map((t,i)=>'<div class="line"><div class="row">'+icon(t.art)+'<span class="'+(t.id===data.id?'me':'')+'">'+esc(t.name)+(t.id===data.id?' · You':'')+'</span></div><small class="'+(data.lobby[i]==='Finished'?'positive':'')+'">'+data.lobby[i]+'</small></div>').join('')+'</div>'+cta(data.end||data.done?'Results':'Continue','play')+button(offline?'Switch practice team':'Leave this device','leave','link'))
}
function roast(r){
  return block(scene(r.art,true)+'<div class="paper vertical compact"><span class="label">League roast · '+name(r.team)+'</span><p>'+esc(r.story)+'</p><h3>'+esc(r.joke)+'</h3></div>'+button('Save roast as PNG','roast:'+r.team,'secondary full'),'compact')
}
function scoreboard(){
  const own=data.roasts.find(r=>r.team===data.id)
  const against=otherTeams().filter(t=>!data.duels.some(d=>d.other===t.id))
  return block((data.done?block(note('Final score')+title(data.score+' / '+(data.total-1)*100)+'<div class="row wrap">'+data.badges.map(b=>'<span class="tag">'+esc(b)+'</span>').join('')+'</div>'+progress()+
   '<div class="row grow">'+button('Share score','share','cta')+button('Save PNG','save')+'</div>','compact'):txt('Your run was incomplete at the deadline. You can still explore the answers and league results.'))+
   roast(own)+
   (data.done?'<div class="card vertical compact"><h3>Rival challenges</h3>'+txt('Challenge a friend to beat your run. Once you’ve both finished, your rival can accept to reveal the winner.')+
   data.duels.map(d=>'<div class="line"><span>'+name(d.other)+'</span>'+(d.result!=null?'<b>'+(['You lost','Draw','You won'][d.result+1])+'</b>':
   d.from===data.id?'<small>Sent · awaiting reply</small>':button('Accept','accept:'+d.from))+'</div>').join('')+
   (!data.duels.some(d=>d.from===data.id)&&against.length?'<select id="rival" aria-label="Your rival">'+options(against)+'</select>'+button('Challenge this team','challenge'):'')+'</div>':'')+
   (!data.end?txt(offline?'Choose another team in the lobby to test shared play, or open the local finale below.':'The full standings open when all ten finish or at '+ending()+'.'):'')+
   (offline&&!data.end?button('Open local finale early','closePractice'):'')+
   button(offline?'Switch practice team':'Leave this device','leave','link'))
}
function replay(){
  return block(note('The answer book')+txt('Review the stories and your picks. Tap a question to see the answer and the story.')+
   '<div>'+data.questions.map((q,i)=>{
    if(q.key==null)return ''
    const b=data.final?.breakdown[i]
    return '<details><summary>'+(i+1)+'. '+esc(q.prompt)+'</summary><p><b>'+correct(q)+'</b></p>'+txt('Your pick · '+given(q)+' · +'+q.earned)+
      '<p>'+esc(q.story)+' '+esc(q.joke)+'</p>'+(b?txt((q.kind==='tie'?'':b.correct+' exact picks · ')+Object.entries(b.reactions).map(([m,k])=>m+' '+k).join(' ')):'')+'</details>'
   }).join('')+'</div>')
}
function finale(){
  const f=data.final
  if(!f)return block(scene(11,true)+title('Still under wraps')+txt('Full standings, awards and all team roasts unlock after everyone finishes or the deadline passes.')+button('Check the lobby','lobby'))
  const champions=f.board.filter(e=>e.rank===1)
  const accused=f.accused.filter(x=>x[1]===f.accused[0]?.[1])
  const leader=key=>data.teams.filter(t=>t[key]===Math.max(...data.teams.map(r=>r[key]))).map(t=>name(t.id)).join(' & ')
  return block(note('The league reveal')+title(champions.length?champions.map(x=>name(x.id)).join(' & '):'No finishers')+
   (data.lastWeek>=16?bracket():'')+txt('Points first, then closest guess. Equal scores and equal distances share a place.')+
   '<div class="card">'+f.board.map(x=>'<div class="line"><div><b>#'+x.rank+'</b> '+name(x.id)+'<br><small>'+x.distance.toFixed(3)+' s off · '+esc(x.badges.join(' · '))+'</small></div><b>'+x.score+'</b></div>').join('')+'</div>'+
   '<h2>The people have spoken</h2>'+txt('An award needs at least three ballots. Tied winners share it.')+
   '<div>'+f.votes.map((v,i)=>'<div class="line"><span>'+esc(data.awards[i][0])+'</span><div>'+(v.ids.length?'<b>'+v.ids.map(name).join(' & ')+'</b><br><small>'+v.top+' / '+v.total+' votes · '+Math.round(100*v.top/v.total)+'%</small>':'<small>No quorum</small>')+'</div></div>').join('')+'</div>'+
   '<div class="paper vertical compact"><span class="label">By the numbers</span><p>Scoring title · '+leader('pf')+'</p><p>Most points faced · '+leader('pa')+'</p>'+(accused.length?'<p>Most false accusations · '+esc(accused.map(x=>x[0]).join(' & '))+' ('+accused[0][1]+')</p>':'')+'</div>'+
   '<h2>All ten roasts</h2>'+data.roasts.map(r=>'<details><summary>'+name(r.team)+'</summary>'+roast(r)+'</details>').join(''))
}
function record(rows,id,mode,swapId){
  let w=0,l=0,d=0
  for(const row of rows){
    const value=k=>{const [,pts,kicker,top,best]=row[k]
      return mode==='k'?pts-kicker:mode==='star'?pts-top:mode==='best'?best:pts}
    let opp=row[id][0]
    if(mode==='swap'){
      const swapped=k=>k===id?swapId:k===swapId?id:k
      opp=swapped(row[swapped(id)][0])
    }
    for(const rival of mode==='all'?Object.keys(row).map(Number).filter(j=>j!==id):[opp]){
      const delta=value(id)-value(rival)
      if(delta>0)w++;else if(delta<0)l++;else d++
    }
  }
  return w+'–'+l+(d?'–'+d:'')
}
function universe(){
  const modes={all:['All play','Face all nine opponents every week.'],swap:['Swap schedules','Trade schedules with a rival. Your head-to-head game stays intact.'],k:['No kickers','Remove the kicker’s points from every lineup.'],star:['Take away the star','Remove each team’s highest starter every week.'],best:['Perfect hindsight','Maximize each listed roster by position, including bench scores. This is a scoring exercise. IR and game-time locks are ignored.']}
  const choices=otherTeams()
  if(!choices.some(t=>t.id===swap))swap=choices[0].id
  const records=data.teams.map(t=>[t,record(data.weeks,t.id,'real'),record(data.weeks,t.id,scenario,swap)])
  if(scenario==='swap'){
    for(const r of records)if(r[0].id!==data.id){
      const flip=k=>k===data.id?swap:k===swap?data.id:k
      const swapped=data.weeks.map(row=>Object.fromEntries(Object.keys(row).map(Number).map(k=>[k,[flip(row[flip(k)][0]),...row[k].slice(1)]])))
      r[2]=record(swapped,r[0].id,'real')
    }
  }
  return block(note('Regular season · Weeks 9–14')+title('What if?')+txt('Six complete weeks with full lineups for every team. Compare each scenario with the real schedule.')+
    '<select aria-label="Scenario" id="scenario">'+Object.entries(modes).map(([k,m])=>'<option value="'+k+'" '+(k===scenario?'selected':'')+'>'+m[0]+'</option>').join('')+'</select>'+
    (scenario==='swap'?'<select aria-label="Swap with" id="swap">'+options(choices,swap)+'</select>':'')+txt(modes[scenario][1])+
    '<div class="table"><div class="mini"><span>Team</span><span>Actual</span><span>What if</span></div>'+
    records.map(([t,a,b])=>'<div class="'+(t.id===data.id?'me':'')+'"><span>'+name(t.id)+'</span><span>'+a+'</span><b>'+b+'</b></div>').join('')+'</div>')
}
function results(){
  return block('<div class="tabbar">'+Object.entries({score:'My recap',replay:'Answers',whatif:'What if?',final:'Finale'}).map(([k,s])=>button(s,'tab:'+k,tab===k?'selected':'')).join('')+'</div>'+
    ({score:scoreboard,replay,whatif:universe,final:finale}[tab])())
}
function draw(focusTop=true){
 const pages={home,ask,answer,ballot,review,lobby,results,book:()=>block(replay()+cta('Continue playing','play'))}
 if(!data)view='start'
 if(data?.end && !['lobby','results','home'].includes(view)){view='results';tab='final'}
 root.innerHTML=header()+'<main class="'+(data?'':'wide')+'">'+(data?pages[view]():start())+'</main>'
 if(focusTop)scrollTo(0,0)
}
function go(page){
 view=page
 if(page==='ask')pick=data.questions[data.count]?.kind==='bid'?10:null
 draw()
}
function resume(){
 if(data.done||data.end){tab=data.end?'final':'score';go('results')}
 else if(data.count===data.total){
   const pending=data.awards.findIndex((_,i)=>data.votes[i]==null)
   if(pending<0)go('review')
   else{openVote=pending;go('ballot')}
 }
 else go('ask')
}
async function enter(){
 if(offline)localID=Number($('localTeam')?.value||localID)
 else if(!invite){invite=cleanInvite($('invite')?.value);if(!invite)return notify('Paste the full personal invitation.')}
 if(await send('join'))go('home')
 else{invite='';draw()}
}
function leave(){
 data=null;invite='';pref(localKey,null);go('start')
}
async function handle(act){
 if(working)return
 const [type,arg]=act.split(':')
 if(type==='enter')await enter()
 else if(type==='leave')leave()
 else if(type==='reset'&&confirm('Clear all local practice runs on this browser?')){offline.reset();leave()}
 else if(type==='home')go(data?'home':'start')
 else if(type==='play')resume()
 else if(type==='book')go('book')
 else if(type==='lobby'){if(await send('read'))go('lobby')}
 else if(type==='refresh'){if(await send('read')){if(view==='ask'||view==='answer')resume();else draw(false);notify('League updated')}}
 else if(type==='pick'){pick=Number(arg);draw(false)}
 else if(type==='plus'||type==='minus'){pick=Math.min(100,Math.max(0,pick+(type==='plus'?1:-1)));$('bid').value=pick;$('amount').textContent=money(pick)}
 else if(type==='lock'&&pick!=null){
   if(await send('pick',{index:data.count,value:pick}))go('answer')
 }else if(type==='react'){
   const index=data.count-1
   if(await send('react',{index,value:data.questions[index].reaction===arg?'':arg}))draw(false)
 }else if(type==='next'){
   if(data.count<data.total)go('ask')
   else{openVote=0;go('ballot')}
 }else if(type==='vote'){
   if(await send('vote',{index:openVote,value:Number(arg)})){
     if(++openVote>=data.awards.length)go('review')
     else go('ballot')
   }
 }else if(type==='edit'){openVote=Number(arg);go('ballot')}
 else if(type==='prevVote'){openVote=Math.max(0,openVote-1);go('ballot')}
 else if(type==='review')go('review')
 else if(type==='finish'){if(await send('finish')){tab='score';go('results')}}
 else if(type==='tab'){tab=arg;draw()}
 else if(type==='challenge'||type==='accept'){
   if(await send(type,{value:Number(arg||$('rival').value)})){draw(false);notify(type==='challenge'?'Challenge sent to their game.':'Challenge accepted.')}
 }else if(type==='closePractice'&&offline&&confirm('Close all runs in this local preview? You can reset them from Home.')){
   offline.close();if(await send('read')){tab='final';go('results')}
 }else if(type==='share'||type==='save'||type==='roast')await share(type,Number(arg))
}
root.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]')
 if(el)handle(el.dataset.act).catch(err=>notify(err.message))
})
root.addEventListener('input',e=>{
 if(e.target.id==='bid'){pick=Number(e.target.value);$('amount').textContent=money(pick)}
 if(e.target.id==='seconds'){
  const n=e.target.valueAsNumber;pick=Number.isFinite(n)&&n>=0&&n<=60?n:null
  root.querySelector('[data-act="lock"]').disabled=pick==null
 }
})
root.addEventListener('change',e=>{
 if(e.target.id==='scenario'){scenario=e.target.value;draw(false)}
 if(e.target.id==='swap'){swap=Number(e.target.value);draw(false)}
})
// A result image contains no invitation, ballot, question option or answer key.
async function share(type,id){
 const roast=type==='roast'?data.roasts.find(r=>r.team===id):null
 const person=team(roast?.team||data.id)
 const image=new Image();image.src=img(person.art)
 await Promise.all([image.decode(),document.fonts.ready])
 const c=document.createElement('canvas');c.width=1080;c.height=1920
 const ctx=c.getContext('2d'),ink='#16142b',paper='#fff6df',yellow='#ffe552'
 function box(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
 function write(s,y,font,color=paper){ctx.textAlign='center';ctx.fillStyle=color;ctx.font=font;ctx.fillText(s,540,y,945)}
 function lines(s,y,pt,color){
  ctx.font=pt+'px Body';let row=''
  for(const word of s.split(' ')){
    if(ctx.measureText(row+' '+word).width>915){write(row,y,ctx.font,color);row='';y+=pt*1.23}
    row+=(row?' ':'')+word
  }
  write(row,y,ctx.font,color)
  return y
 }
 box(0,0,1080,1920,ink)
 for(let x=0;x<1080;x+=45)box(x,(x/45)%2*32,45,32,yellow)
 write('FFL ZURICH    /    '+data.season+'    /    '+(roast?'THE ROAST':'THE RECKONING'),180,'38px Body')
 write(person.name.toUpperCase(),369,'156px League',yellow)
 ctx.fillStyle='#8462fe';ctx.beginPath()
 for(let i=0;i<40;i++){const a=i*Math.PI/20;const r=i%2?202:329;ctx.lineTo(540+1.36*r*Math.cos(a),750+r*Math.sin(a))}
 ctx.fill();ctx.drawImage(image,253,463,574,574)
 if(roast){
  const y=lines(roast.story,1170,49,paper)
  lines(roast.joke,y+137,56,yellow)
 }else{
  write(data.score+' / '+(data.total-1)*100,1232,'142px League',yellow)
  data.questions.slice(0,-1).forEach((q,i)=>box(126+(i%10)*84,1322+Math.floor(i/10)*87,73,73,q.earned===100?'#84f5b4':q.earned?yellow:'#ff9e83'))
  lines(data.badges.join('   ·   '),1664,48,paper)
 }
 write(data.title.toUpperCase()+'    /    WEEK '+data.lastWeek,1820,'32px Body')
 const blob=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
 if(!blob)throw Error('Image export failed. Try a screenshot.')
 const filename='FFL-'+person.name.replace(/[^a-z0-9]+/ig,'-')+(roast?'-roast':'-score')+'.png'
 if(type==='share'&&navigator.share&&typeof File!=='undefined'){
  const files=[new File([blob],filename,{type:'image/png'})]
  if(navigator.canShare?.({files})){
   try{await navigator.share({files,title:'FFL Zurich',text:person.name+' · '+data.score+' pts. Your turn!'});return}catch(e){if(e.name==='AbortError')return}
  }
 }
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=filename
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 if(type==='share')notify('Score card saved. Share the PNG in the group chat.')
}
function boot(){
 if(!offline){
  invite=cleanInvite(location.hash?location.hash:pref(localKey))
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  if(invite){root.innerHTML='<main>Opening your game…</main>';enter();return}
 }
 draw()
}
window.addEventListener('hashchange',boot)
boot()
})()
