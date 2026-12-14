import { _electron } from '../viewer/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
import assets from './assets.cjs'

const log = (...args) => fs.writeSync(2,new Date().toISOString()+' '+args.join(' ')+'\n')
const profile = path.resolve('.release/playtest')
assert.ok(!fs.existsSync(profile),'Use a fresh profile')
const graphics = process.platform==='linux'?['--use-angle=swiftshader']:[]
const installerOnly = process.env.TEST_INSTALLER_ONLY==='true'
if (!installerOnly && process.env.RUNNER_OS==='macOS' && process.env.RUNNER_ARCH==='X64') {
  // Hosted Intel VMs may have no Metal device. Check before downloading 4.65 GB.
  for (const angle of ['gl','swiftshader-webgl']) {
    const args = ['--use-gl=angle','--use-angle='+angle]
    if (angle==='swiftshader-webgl') args.push('--enable-unsafe-swiftshader')
    const probe = await _electron.launch({
      executablePath:path.resolve(process.argv[2]),
      args:[...args,'--user-data-dir='+profile+'-probe-'+angle],timeout:60000
    })
    try {
      const page = await probe.firstWindow()
      const ok = await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl'))
      log('WebGL probe',angle,ok)
      if (ok) {
        graphics.push(...args)
        break
      }
    } finally { await probe.close() }
  }
  assert.ok(graphics.length,'No WebGL available on hosted Intel VM')
  fs.appendFileSync(process.env.GITHUB_ENV,'PLAYTEST_GRAPHICS='+graphics.join(' ')+'\n')
}
log('Starting first launch')
const app = await _electron.launch({
  executablePath:path.resolve(process.argv[2]),
  args:['--user-data-dir='+profile,...graphics],
  timeout:240000
})
app.context().setDefaultTimeout(180000)
// Rosetta hosts can run the published ARM64 helper directly. Intel hosts cannot.
const intel = process.env.RUNNER_ARCH!=='ARM64' && process.platform==='darwin' && process.arch==='x64' && process.env.TEST_REBUILD!=='true'
async function download(page,heading,kind) {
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
  if (intel) {
    log('Published Intel extractor is ARM64. Testing Copy from existing game folder.')
    const dir = path.resolve('.release/import')
    let last
    const roots = await assets.install(dir,path.resolve('desktop/generated/tools/7zz'),kind,null,(label,pct)=>{
      const key = label.split(' (')[0] + ' ' + Math.floor(pct*4)
      if (key!==last) log(label,Math.round(pct*100)+'%')
      last = key
    },new AbortController().signal)
    await app.evaluate(({dialog},folder)=>{
      dialog.showOpenDialog=async()=>({filePaths:[folder]})
    },roots[kind])
    await page.click('[data-action=folder]')
  } else await page.click('.primary')
  // Poll from Node. The installer's strict CSP blocks waitForFunction's eval.
  const deadline = Date.now()+900000
  let retries = 0
  while (!page.isClosed()) {
    if (Date.now()>deadline) throw Error('Install timed out: '+heading)
    await new Promise(resolve=>setTimeout(resolve,500))
    if (page.isClosed()) return
    const failure = await page.evaluate(()=>!document.querySelector('.primary').disabled &&
      document.querySelector('[role=status]').textContent).catch(e=>{
      if (!page.isClosed()) throw e
    })
    if (failure) {
      if (intel || !/^(terminated|fetch failed|Incomplete download)/i.test(failure) || retries++>=2)
        throw Error(failure)
      log('Resuming after network error',failure)
      await page.click('.primary')
    }
  }
}
try {
  assert.ok(await app.evaluate(({app})=>app.isPackaged))
  const setup = await app.firstWindow({timeout:180000})
  const data = process.env.TEST_PACKS || path.join(profile,'packs')
  if (process.env.TEST_PACKS) {
    await setup.waitForSelector('h1')
    assert.equal(await setup.evaluate(async()=> (await window.setup.request('status')).directory),data)
  }
  log('WebGL available',await setup.evaluate(()=>!!document.createElement('canvas').getContext('webgl')))
  await download(setup,'Install game files','base')
  const game = await app.firstWindow()
  game.on('pageerror',e=>log(e))
  game.on('console',m=>log(m.text().slice(0,240)))
  if (installerOnly) {
    await game.waitForURL('lim://game/')
    await game.waitForFunction(()=>!!window.RezelosDesktop?.packs)
    log('Game window opened. Testing installation only, without requiring WebGL.')
  } else {
    await game.waitForFunction(()=>window.viewer?.shell?.screen==='home',null,{timeout:240000})
    log('Home reached after installation')
  }
  await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:0})})
  const popup = app.waitForEvent('window',{timeout:180000})
  await game.evaluate(()=>window.RezelosDesktop.packs())
  await download(await popup,'HD movie pack','hd')
  for (const file of [process.env.TEST_REBUILD==='true'?'japanese-v1.2.zip':'japanese-v1.2/data/index.json','hd-v1/movie-hd/index.json'])
    assert.ok(fs.existsSync(path.join(data,file)),file)
  log('Both installations complete')
} catch (error) {
  log('Setup failed',error.stack)
  throw error
} finally {
  // During installation the first close cancels extraction and keeps setup open.
  const timer = setTimeout(()=>app.process().kill(),10000)
  try { await app.close() } finally { clearTimeout(timer) }
}
