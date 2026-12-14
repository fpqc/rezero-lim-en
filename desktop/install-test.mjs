import { _electron } from '../viewer/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'

const log = (...args) => fs.writeSync(2,new Date().toISOString()+' '+args.join(' ')+'\n')
const profile = path.resolve('.release/playtest')
assert.ok(!fs.existsSync(profile),'Use a fresh profile')
log('Starting first launch')
const app = await _electron.launch({
  executablePath:path.resolve(process.argv[2]),
  args:['--user-data-dir='+profile,'--use-angle=swiftshader'],
  timeout:60000
})
async function download(page,heading) {
  await page.getByRole('heading',{name:heading,exact:true}).waitFor()
  log(heading)
  page.on('console',m=>log(m.text().slice(0,200)))
  await page.evaluate(()=>{
    let last
    window.setup.onProgress((label,pct)=>{
      const key = label.split(' (')[0] + ' ' + Math.floor(pct*4)
      if (key!==last) console.log(label,Math.round(pct*100)+'%')
      last = key
    })
  })
  await page.click('.primary')
  // Poll from Node. The installer's strict CSP blocks waitForFunction's eval.
  const deadline = Date.now()+900000
  while (!page.isClosed()) {
    if (Date.now()>deadline) throw Error('Install timed out: '+heading)
    await new Promise(resolve=>setTimeout(resolve,500))
    if (page.isClosed()) return
    const failure = await page.evaluate(()=>!document.querySelector('.primary').disabled &&
      document.querySelector('[role=status]').textContent).catch(e=>{
      if (!page.isClosed()) throw e
    })
    if (failure) throw Error(failure)
  }
}
try {
  assert.ok(await app.evaluate(({app})=>app.isPackaged))
  await download(await app.firstWindow(),'Install game files')
  const game = await app.firstWindow()
  game.on('pageerror',e=>log(e))
  await game.waitForFunction(()=>window.viewer?.shell?.screen==='home',null,{timeout:60000})
  log('Home reached after installation')
  await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:0})})
  const popup = app.waitForEvent('window')
  await game.evaluate(()=>window.RezelosDesktop.packs())
  await download(await popup,'HD movie pack')
  for (const file of ['japanese-v1.2/data/index.json','hd-v1/movie-hd/index.json'])
    assert.ok(fs.existsSync(path.join(profile,'packs',file)),file)
  log('Both installations complete')
} catch (error) {
  log('Setup failed',error.stack)
  throw error
} finally {
  // During installation the first close cancels extraction and keeps setup open.
  const timer = setTimeout(()=>app.process().kill(),10000)
  try { await app.close() } finally { clearTimeout(timer) }
}
