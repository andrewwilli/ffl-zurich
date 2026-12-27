import {apply, present, Invalid} from './engine.mjs'

async function readJSON(req) {
  const reader=req.body?.getReader()
  if(!reader)return null
  const chunks=[]
  let size=0
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    size+=value.byteLength
    if(size>2048){await reader.cancel();throw new RangeError()}
    chunks.push(value)
  }
  return JSON.parse(await new Blob(chunks).text())
}

export function gameHandler(origin, transact){
  const headers = {
    'Access-Control-Allow-Origin':origin,
    'Access-Control-Allow-Headers':'content-type',
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Max-Age':'600',
    'Cache-Control':'private, no-store',
    'Content-Type':'application/json',
  }
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers})
  const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest(
    'SHA-256',new TextEncoder().encode(s)
  ))).map(b=>b.toString(16).padStart(2,'0')).join('')
  const denied=()=>reply({error:'Open a valid personal invitation for this game.'},401)
  return async req=>{
    if(req.headers.has('origin')&&req.headers.get('origin')!==origin)return reply({error:'Origin not allowed'},403)
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
    if(req.method!=='POST')return reply({error:'POST required'},405)
    let body
    try{body=await readJSON(req)}
    catch(e){return e instanceof RangeError?reply({error:'Request too large'},413):reply({error:'Invalid request.'},400)}
    const {edition,token,action}=body||{}
    if(typeof edition!=='string'||!(/^[a-z0-9-]{3,48}$/).test(edition)||
      typeof token!=='string'||!(/^[a-f0-9]{48}$/).test(token)||typeof action?.type!=='string')return denied()
    try{
      const view=await transact(edition,await digest(token),({state,pack,manager,deadline})=>{
        const end=new Date(deadline).getTime()
        const now=Date.now()
        const changed=apply(state,pack,manager,action,end,now)
        return {changed,view:present(state,pack,manager,end,now)}
      })
      return view?reply(view):denied()
    }catch(e){
      if(e instanceof Invalid)return reply({error:e.message},409)
      return reply({error:'The league could not be loaded. Try again in a moment.'},503)
    }
  }
}
