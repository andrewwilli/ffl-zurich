// Independent fictional season. No access to the commissioner's question pack.
import {writeFileSync, mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

export function rehearsal(){
  const names=['Alpine Audibles','Tram Route Nine','The Fondue Blitz','Lake Effect','Clockwork QB',
    'Red Zone Rösti','Snow Day Saints','The Bye Week','Zurich Zeros','Overtime Owls']
  const teams=names.map((name,i)=>({id:i+1,art:i+1,name,pf:0,pa:0,run:''}))
  const weeks=[]
  const order=teams.map(t=>t.id)
  for(let w=1;w<=14;w++){
    const row={}
    for(const {id} of teams){
      const pts=9000+(id*1547+w*922+id*w*71)%6500
      row[id]=[order[9-order.indexOf(id)],pts,500+id*71,2300+w*30,pts+900+w*73]
    }
    for(const t of teams){
      const [opp,pts]=row[t.id],against=row[opp][1]
      t.pf+=pts;t.pa+=against;t.run+=pts>against?'W':'L'
    }
    if(w>=9)weeks.push(row)
    order.splice(1,0,order.pop())
  }
  const stories=[
    ['packed skis for a road game','The slopes were open. So was the opposing receiver.'],
    ['took a tram to the wrong stadium','Right number. Wrong direction.'],
    ['paid a signing bonus in cheese','A contract with a very short shelf life.'],
    ['practised punts from a paddleboard','Excellent hang time. Terrible landing.'],
    ['set an alarm for the two-minute warning','The snooze button cost a timeout.'],
    ['called a timeout to flip a potato pancake','Perfectly crisp. The coverage was burnt.'],
    ['asked to reschedule an indoor game because of snow','The roof declined to comment.'],
    ['celebrated a win against an empty lineup','That victory parade had one spectator.'],
    ['framed a scoreless first quarter','An instant classic for lovers of symmetry.'],
    ['brought a pillow to extra time','That is one way to put a game to bed.']
  ]
  const questions=[2,7,0,5,8,4,9,1,6,3].map((i,j)=>{
    const key=(2*j+1)%3,options=[names[(i+4)%10],names[(i+7)%10]]
    options.splice(key,0,names[i])
    return {kind:'detective',prompt:'Which team '+stories[i][0]+'?',team:i+1,key,options,art:i+1,
      story:names[i]+' '+stories[i][0]+'.',joke:stories[i][1]}
  })
  const players=['Max Flurry','Sid Lake','Finn Alpine','Sam Cable','Ari Peak','Jo Sprint','Kit Snow','Pat Pass','Ash Hill','Kai Blitz']
  for(let i=0;i<5;i++){
    const options=players.slice(i*2,i*2+2),key=[1,0,0,1,0][i]
    questions.push({kind:'gm',art:i+1,options,key,prompt:'Week '+(i+4)+'. One flex spot. Who scored more?',
      story:options[key]+' scored '+(17+i)+' points. '+options[1-key]+' managed '+(3+i)+'.',joke:'The bench would like a word.'})
  }
  for(let i=0;i<5;i++){
    const key=[13,27,8,1,44][i]
    questions.push({kind:'bid',key,art:6+i,prompt:'What did '+names[i+5]+' bid for '+players[i]+'?',
      story:'The winning bid was $'+key+'.',joke:'Free agency has a funny way of costing money.'})
  }
  questions.push({kind:'tie',key:18.75,art:11,prompt:'How many seconds did the mascot need to sprint 40 yards?',
    story:'The clock stopped at 18.75 seconds.',joke:'The costume had a very high drag coefficient.'})
  const awards=['Best general manager','Funniest team name','Luckiest win','Boldest bid','Most loyal fan',
    'Best negotiator','Toughest schedule','Best bench','Crowd favourite','Wildest trade'].map(a=>[a,'Choose a fictional team or skip this award.'])
  return {season:2026,leagueId:'rehearsal',title:'Rehearsal · Fictional league',lastWeek:15,teams,weeks,awards,questions,
    bracket:[{round:2,left:1,right:4},{round:2,left:2,right:3}]}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  mkdirSync('editions',{recursive:true})
  writeFileSync('editions/rehearsal-2026.json',JSON.stringify(rehearsal()),{flag:'wx',mode:0o600})
}
