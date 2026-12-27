import {readFileSync, writeFileSync, mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

// Always build from the fixed regular-season edition so playoff questions do not compound.
export function updateSeason(base, stage, league, bracket, games) {
  if(!['finalists','champion'].includes(stage))throw Error('Use finalists or champion.')
  const week=stage==='champion'?17:16
  const teams=base.teams.map(t=>t.id)
  if(league.league_id!==base.leagueId||league.season!==String(base.season)||league.settings.playoff_week_start!==15||league.settings.playoff_round_type!==0)
    throw Error('League or playoff format changed. Check the season before publishing.')
  if(!(Number(league.settings.last_scored_leg)>=week))throw Error('Sleeper has not finalized Week '+week+'. Keep using the previous edition.')
  const next=structuredClone(base)
  next.lastWeek=week
  next.title=stage==='champion'?'Championship recap':'Finalists edition'
  const byRound=round=>bracket.filter(m=>m.r===round&&(round===2?!m.p:m.p===1))
  const semis=byRound(2),final=byRound(3)[0]
  if(semis.length!==2||new Set(semis.flatMap(m=>[m.t1,m.t2])).size!==4||!final||byRound(3).length!==1)
    throw Error('Incomplete championship bracket.')
  const readGame=(m,w)=>{
    const a=games[w]?.find(x=>x.roster_id===m.t1)
    const b=games[w]?.find(x=>x.roster_id===m.t2)
    if(!teams.includes(m.t1)||!teams.includes(m.t2)||!a?.matchup_id||a.matchup_id!==b?.matchup_id||
       ![m.t1,m.t2].includes(m.w)||![m.t1,m.t2].includes(m.l)||m.l===m.w)
      throw Error('Unsettled bracket or unmatched matchup in Week '+w)
    const scores=[a,b].map(x=>{
      const points=x.custom_points??x.points
      if(!Number.isFinite(points))throw Error('Missing score.')
      return Math.round(points*100)
    })
    if(scores[0]!==scores[1]&&m.w!==(scores[0]>scores[1]?m.t1:m.t2))throw Error('Bracket and scores disagree.')
    return {round:m.r,left:m.t1,right:m.t2,winner:m.w,scores}
  }
  const results=semis.map(m=>readGame(m,16))
  if(final.t1===final.t2||![final.t1,final.t2].every(id=>results.some(m=>m.winner===id)))
    throw Error('Finalists are not confirmed in the championship bracket.')
  if(week===17){
    results.push(readGame(final,17))
    next.champion=final.w
  }
  const name=id=>base.teams.find(t=>t.id===id).name
  const bonus=results.map((m,i)=>{
    const margin=Math.abs(m.scores[0]-m.scores[1])
    const offset=[134,278,424][i]
    const vals=[margin+offset,margin,Math.abs(margin-offset-41)]
    if(new Set(vals).size!==3)throw Error('Ambiguous margin. Check this bonus question.')
    const choices=[vals[(i+1)%3],vals[(i+2)%3],vals[i]]
    const fmt=v=>(v/100).toFixed(2)
    return {kind:'playoff',art:i===2?11:7,prompt:name(m.left)+' vs '+name(m.right)+'. What was the final margin in Week '+(i===2?17:16)+'?',
      key:choices.indexOf(margin),options:choices.map(fmt),
      story:name(m.left)+' '+fmt(m.scores[0])+' · '+name(m.right)+' '+fmt(m.scores[1])+'.',
      joke:name(m.winner)+(i===2?' won it all.':' punched a ticket to the final.')}
  })
  next.questions.splice(-1,0,...bonus)
  next.bracket=results
  if(week===16)next.bracket.push({round:3,left:final.t1,right:final.t2})
  return next
}

// The commissioner can update the bracket in place once all ten have submitted.
// This touches only display metadata and never rewrites a pick, ballot or invitation.
export function recapSQL(pack, id='semis-2026'){
  if(!/^[a-z0-9-]{3,48}$/.test(id)||!/^\d+$/.test(pack.leagueId)||![16,17].includes(pack.lastWeek))throw Error('Invalid edition')
  const {title,lastWeek,bracket,champion}=pack
  const patch=JSON.stringify({title,lastWeek,bracket,champion}).replaceAll("'","''")
  if(patch.includes('$'))throw Error('Unexpected bracket data.')
  return `do $recap$
begin
  update fflz.editions as e
  set pack = e.pack || '${patch}'::jsonb,
      revision = e.revision + 1
  where e.id = '${id}'
    and e.pack->>'leagueId' = '${pack.leagueId}'
    and (e.pack->>'lastWeek')::int < ${lastWeek}
    and jsonb_array_length(e.pack->'teams') = 10
    and not exists (
      select 1 from jsonb_array_elements(e.pack->'teams') as t(team)
      where e.state #>> array['players', t.team->>'id', 'done'] is distinct from 'true'
    );
  if not found then
    raise exception 'Check edition and week. All ten teams must finish before the bracket update.';
  end if;
end;
$recap$;
`
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const stage=process.argv[2]
  if(!['finalists','champion'].includes(stage))throw Error('Choose finalists or champion.')
  const pack=JSON.parse(readFileSync('editions/semis-2026.json','utf8'))
  const get=async route=>{
    const res=await fetch('https://api.sleeper.app/v1/league/'+pack.leagueId+route,{signal:AbortSignal.timeout(15000)})
    if(!res.ok)throw Error('Sleeper failed to return '+route+' ('+res.status+')')
    return res.json()
  }
  const league=await get('')
  const bracket=await get('/winners_bracket')
  const games={16:await get('/matchups/16')}
  if(stage==='champion')games[17]=await get('/matchups/17')
  const updated=updateSeason(pack,stage,league,bracket,games)
  const id=process.argv[3]||'semis-2026'
  const sql=recapSQL(updated,id)
  const target='editions/'+stage+'-'+pack.season+'.json'
  writeFileSync(target,JSON.stringify(updated,null,2)+'\n',{flag:'wx'})
  mkdirSync('.private',{recursive:true,mode:0o700})
  const path='.private/'+id+'-show-'+stage+'.sql'
  writeFileSync(path,sql,{flag:'wx',mode:0o600})
  console.log('Run '+path+' in the FFL Zurich database for a bracket update after everyone finishes. The separate replay is in '+target+'.')
}
