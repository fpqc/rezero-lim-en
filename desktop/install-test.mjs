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
  const closed = page.waitForEvent('close',{timeout:900000})
  await page.click('.primary')
  await Promise.race([closed, page.waitForFunction(()=>{
    const text = document.querySelector('[role=status]').textContent
    return !document.querySelector('.primary').disabled && text
  },null,{timeout:900000}).then(async handle=>{throw Error(await handle.jsonValue())})
    .catch(e=>{if (!page.isClosed()) throw e})])
  await closed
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
} finally { await app.close() }
