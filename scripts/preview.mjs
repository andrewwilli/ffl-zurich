import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {basename} from 'node:path'
const read=path=>readFileSync(path,'utf8')
const source=process.argv[2]||'editions/semis-2026.json'
const id=basename(source,'.json')
const pack=JSON.parse(read(source))
const engine=read('supabase/functions/fflz-game/engine.mjs').replace(/^export /gm,'')
const dataURL=(path,kind)=>'data:'+kind+';base64,'+readFileSync(path).toString('base64')
const art=Array.from({length:12},(_,i)=>dataURL('web/art/'+i+'.webp','image/webp'))
const css=read('web/style.css').replace(/url\((fonts\/\w+.ttf)\)/g,(_,path)=>'url('+dataURL('web/'+path,'font/ttf')+')')
const offline=`
window.PREVIEW=(()=>{
 ${engine}
 const pack=${JSON.stringify(pack).replaceAll('<','\\u003c')}
 const art=${JSON.stringify(art)}
 const key='fflz-offline:'+ ${JSON.stringify(id)}
 let state=emptyState(), deadline=Date.now()+365*86400000, volatile=false
 function load(){
   if(volatile)return
   try{const prev=JSON.parse(localStorage.getItem(key));if(prev){state=prev.state;deadline=prev.deadline}}
   catch{volatile=true}
 }
 function save(){
   try{localStorage.setItem(key,JSON.stringify({state,deadline}))}
   catch{volatile=true}
 }
 return {teams:pack.teams,title:pack.title,art,
  get volatile(){return volatile},
  call(id,action){load();if(apply(state,pack,id,action,deadline))save()
    return JSON.parse(JSON.stringify(present(state,pack,id,deadline)))},
  reset(){state=emptyState();deadline=Date.now()+365*86400000;save()},
  close(){load();deadline=1;save()}
 }
})()
`
const html=read('web/index.html')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
 .replace('art/0.webp',()=>art[0])
 .replace('<script src="config.js"></script>',()=>'<script>'+offline+'</script>')
 .replace('<script src="app.js"></script>',()=>'<script>'+read('web/app.js')+'</script>')
mkdirSync('preview',{recursive:true})
const out='preview/FFL-Zurich-'+id+'.html'
writeFileSync(out,html)
console.log('Standalone practice game: '+out)
