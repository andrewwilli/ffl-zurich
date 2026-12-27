// Run against a self-contained fictional edition, outside the published directory.
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'fflz-mobile-'))
try{
  const page=join(dir,'test.html')
  const html=readFileSync('preview/FFL-Zurich-rehearsal-2026.html','utf8')
  writeFileSync(page,`<!doctype html><title>pending</title>
  <iframe width="390" height="844"></iframe>
  <script>
  const frame=document.querySelector('iframe')
  frame.onload=async()=>{
    const doc=frame.contentDocument
    const wait=()=>new Promise(r=>setTimeout(r,60))
    const checkWidth=step=>{
      const {clientWidth,scrollWidth}=doc.documentElement
      if(doc.defaultView.innerWidth!==390||scrollWidth>clientWidth){
        const wide=[...doc.querySelectorAll('body *')].find(el=>el.getBoundingClientRect().right>clientWidth+1)
        throw Error(step+' viewport '+doc.defaultView.innerWidth+' content '+scrollWidth+'/'+clientWidth+' '+wide?.className)
      }
    }
    const click=async action=>{
      const btn=doc.querySelector('[data-act="'+action+'"]')
      if(!btn||btn.disabled)throw Error('missing '+action)
      btn.click()
      await wait()
      checkWidth(action)
    }
    try{
      await doc.fonts.ready
      checkWidth('landing')
      await click('enter')
      await click('play')
      await click('pick:0')
      await click('lock')
      if(!doc.body.innerText.toLowerCase().includes('the receipts'))throw Error('reveal')
      await click('lobby')
      if(!doc.body.innerText.toLowerCase().includes('0 of 10 finished'))throw Error('lobby')
      document.title='fflz-mobile-ok'
    }catch(e){document.title='failed '+e.message}
  }
  frame.srcdoc=${JSON.stringify(html).replaceAll('<','\\u003c')}
  </script>`)
  const result=execFileSync('google-chrome',['--headless','--hide-scrollbars','--disable-gpu','--disable-background-networking',
    '--no-first-run','--user-data-dir='+join(dir,'profile'),'--virtual-time-budget=8000',
    '--dump-dom',pathToFileURL(page).href],{encoding:'utf8',timeout:30000,maxBuffer:32*1024*1024,stdio:['ignore','pipe','ignore']})
  assert.equal(result.match(/<title>([^<]+)<\/title>/)?.[1],'fflz-mobile-ok')
  console.log('390px Chrome check passed for entry, question, reveal and lobby')
}finally{rmSync(dir,{recursive:true,force:true})}
