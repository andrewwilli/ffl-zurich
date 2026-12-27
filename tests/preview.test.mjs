import {readFileSync,existsSync} from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
import test from 'node:test'

const path='preview/FFL-Zurich-semis-2026.html'
// Execute the actual bundled scripts against a small DOM harness, including page reload.
test('standalone UI from first click to results, re-entry, rival, share and reset',{skip:!existsSync(path)},async()=>{
 const html=readFileSync(path,'utf8')
 assert(!html.includes('src="app.js"'))
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(r=>r[1])
 assert.equal(scripts.length,2)
 const store=new Map()
 function open(){
  const handlers={},ids={}
  let downloads=0
  const app={setAttribute(){},removeAttribute(){},addEventListener(k,v){handlers[k]=v},querySelector(){return {}}}
  const document={
    getElementById(id){if(id==='app')return app;return ids[id]??={}},
    fonts:{ready:Promise.resolve()},body:{append(){}},
    createElement(name){
      if(name==='canvas')return {getContext:()=>({fillRect(){},fillText(){},lineTo(){},beginPath(){},fill(){},drawImage(){},measureText(s){return {width:s.length*22}}}),toBlob:cb=>cb(new Blob(['png']))}
      if(name==='a')return {click(){downloads++},remove(){}}
    }}
  const runtime={scrollTo(){},Blob,URL,navigator:{},Image:class{decode(){return Promise.resolve()}},location:{pathname:'/preview'},document,
    localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    setTimeout(){},clearTimeout(){},addEventListener(){},confirm:()=>true}
  runtime.window=runtime
  vm.createContext(runtime)
  for(const s of scripts) vm.runInContext(s,runtime)
  const shows=s=>assert(app.innerHTML.includes(s),'Missing '+s)
  const click=async act=>{
    shows('data-act="'+act+'"')
    handlers.click({target:{closest:()=>({dataset:{act}})}})
    await new Promise(r=>setImmediate(r))
    assert(!ids.toast?.textContent||/Challenge|Refresh|League updated|saved/.test(ids.toast.textContent),ids.toast?.textContent)
  }
  const input=(id,value,ev='input')=>handlers[ev]({target:{id,value,valueAsNumber:Number(value)}})
  return {shows,click,app,input,downloads:()=>downloads,field:document.getElementById}
 }
 let ui=open()
 const act=x=>ui.click(x)
 const enter=async id=>{ui.field('localTeam').value=id;await act('enter');await act('play')}
 const play=async start=>{
  for(let n=start;n<21;n++){
    if(n<15)await act('pick:0')
    else if(n<20){ui.input('bid',11);await act('plus')}
    else ui.input('seconds',20)
    await act('lock');ui.shows('The receipts')
    await act('react:😂');await act('next')
  }
 }
 await enter(7);await act('pick:1');await act('lock')
 await act('home');await act('book');ui.shows('The answer book')
 assert.equal(ui.app.innerHTML.match(/<details>/g).length,1)
 await act('play');ui.shows('1 of 21')
 ui=open();await enter(7);ui.shows('1 of 21');await play(1)
 await act('vote:1');await act('review');await act('finish');await act('tab:replay')
 ui.shows('The answer book')
 await act('tab:whatif')
 for(const s of ['swap','best','k','star','all'])ui.input('scenario',s,'change')
 await act('tab:score');await act('roast:7');await act('save');assert.equal(ui.downloads(),2)
 ui.field('rival').value=2
 await act('challenge');await act('leave');await enter(2);await play(0)
 await act('review');await act('finish');await act('accept:7')
 await act('closePractice');ui.shows('The league reveal')
 await act('home');await act('reset');ui.shows('Enter the game')
})
