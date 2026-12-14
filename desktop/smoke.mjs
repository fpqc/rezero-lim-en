import { _electron, chromium } from '../viewer/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import path from 'node:path'
import fs from 'node:fs'
const log = (...args) => fs.writeSync(2,new Date().toISOString()+' '+args.join(' ')+'\n')
const exe = process.argv[2]
const profile = path.resolve('.release',process.argv[3] || 'desktop-test')
assert.ok(profile.startsWith(path.resolve('.release') + path.sep))
const data = process.env.TEST_PACKS || path.join(profile,'packs')
const clean = !fs.existsSync(path.join(data,'japanese-v1.2.zip')) && !fs.existsSync(path.join(data,'japanese-v1.2/data/index.json'))
if (process.env.TEST_PACKS) assert.ok(!clean,'Expected installed game data at '+data)
async function tap(page,name) {
  await page.waitForFunction(key=>window.viewer.app.stage.getChildByName(key,true)?.worldVisible,name)
  await page.waitForTimeout(500)
  const point = await page.evaluate(key=>{
    const {app}=window.viewer
    const {x,y}=app.stage.getChildByName(key,true).getGlobalPosition()
    const rect=app.view.getBoundingClientRect()
    return [rect.left+x*rect.width/app.screen.width,rect.top+y*rect.height/app.screen.height]
  },name)
  await page.mouse.click(...point)
}
async function music(page, expected) {
  await page.waitForFunction(name => {
    const {bgmName,bgm} = window.viewer.stage
    return bgmName===name && !bgm.paused && !bgm.muted && bgm.currentTime>0.3
  },expected)
  const peak = await page.evaluate(async () => {
    const audio = window.viewer.stage.bgm
    const ctx = new AudioContext()
    const stream = audio.captureStream()
    try {
      const meter = ctx.createAnalyser()
      ctx.createMediaStreamSource(stream).connect(meter)
      const samples = new Float32Array(meter.fftSize)
      let peak = 0
      for (let i=0;i<12;i++) {
        await new Promise(resolve=>setTimeout(resolve,80))
        meter.getFloatTimeDomainData(samples)
        peak=Math.max(peak,...samples)
      }
      return peak
    } finally {
      stream.getTracks().forEach(t=>t.stop())
      await ctx.close()
    }
  })
  assert.ok(peak>0.001,'Silent music: '+expected)
  log('Music',expected,'peak',peak)
}
log('Starting Electron',profile)
const app = await _electron.launch({
  executablePath:exe ? path.resolve(exe) : undefined,
  args:[...(!exe ? ['desktop'] : []),'--user-data-dir='+profile,
    ...(process.env.GITHUB_ACTIONS && process.platform==='linux' ? ['--use-angle=swiftshader'] : []),
    ...(process.env.PLAYTEST_GRAPHICS?.split(' ') || [])],
  timeout:240000
})
let closed = false
app.once('close',()=>{closed=true})
try {
  const page = await app.firstWindow({timeout:180000})
  page.on('pageerror', e=>log('Page error',e))
  page.on('console', m=>{if(m.type()==='error')log(m.text().slice(0,250))})
  page.setDefaultTimeout(process.env.GITHUB_ACTIONS ? 180000 : 45000)
  await page.waitForLoadState()
  log('Loaded',page.url())
  assert.equal(await page.evaluate(()=>typeof require),'undefined')
  if (clean) {
    assert.equal(await page.locator('h1').innerText(),'Install game files')
    assert.equal(await page.evaluate(async()=> (await window.setup.request('status')).hd),false)
    log('First launch passed')
    const volume = path.resolve('.release/rezelos.7z.001')
    if (fs.existsSync(volume)) {
      await app.evaluate(({dialog},volume)=>{
        dialog.showOpenDialog=async()=>({filePaths:[volume]})
      },volume)
      await page.click('[data-action=archive]')
      await page.getByRole('status').filter({hasText:/^Checking/}).waitFor()
      await page.click('#cancel')
      await page.getByRole('status').filter({hasText:'cancelled'}).waitFor()
      assert.ok(!fs.existsSync(path.join(profile,'packs/japanese-v1.2')))
      log('Cancellation passed')
    }
  } else {
    await page.waitForFunction(()=>window.viewer?.shell?.screen==='home')
    log('Home ready')
    await music(page,'bgm_sim_home')
    const failures = []
    for (const src of ['/movie/adv_movie_01004a.webm','/movie-hd/adv_movie_01004a.mp4']) {
      if (src.includes('hd') && !fs.existsSync(path.join(data,'hd-v1'))) continue
      try {
        const result = await page.evaluate(async src=>{
          const res = await fetch(src,{headers:{Range:'bytes=20-39'}})
          const video = document.createElement('video')
          video.muted = true
          document.body.append(video)
          video.src = src
          await Promise.race([video.play(),new Promise((_,reject)=>setTimeout(()=>reject(Error('play timeout')),60000))])
          await new Promise((resolve,reject)=>{
            video.onseeked=resolve
            video.onerror=()=>reject(Error(video.error.message))
            setTimeout(()=>reject(Error('seek timeout '+[src,video.currentTime,video.readyState,video.webkitDecodedFrameCount])),60000)
            video.currentTime=video.duration/2
          })
          video.pause()
          video.remove()
          return [res.status,(await res.arrayBuffer()).byteLength,video.videoWidth,video.currentTime]
        },src)
        log(src,...result)
        assert.deepEqual(result.slice(0,2),[206,20])
        assert.ok(result[2]>0 && result[3]>0)
      } catch (e) {
        failures.push(e)
        log(src,e.message)
        await page.evaluate(()=>document.querySelectorAll('body > video').forEach(v=>{v.pause(); v.remove()}))
      }
    }
    await page.evaluate(async()=>{
      const {shell,player}=window.viewer
      await shell.startStory(shell.story.find(s=>s.id===1),1)
      player.textOption=2
    })
    const scenario = 'data/scenario/ch000_s1.json'
    const patches = JSON.parse(fs.readFileSync('viewer/public/locale-en/story/0.json'))[scenario]
    const expected = patches[0].msg_text[1]
    await page.waitForFunction(text=>window.viewer.player.panels.system.find('txt_tell').text.full===text,expected)
    log('Story',await page.evaluate(()=>window.viewer.player.panels.system.find('txt_tell').text.full))
    await music(page,'bgm_adv_fuon02_cd2_14')
    const lines = await page.evaluate(async key=>(await fetch('/'+key)).json(),scenario)
    const reply = patches[lines.findIndex(line=>line.scenario_id===17)].branch_list[1]
    await page.evaluate(async()=>{
      const {shell,player}=window.viewer
      await shell.startStory(shell.story.find(s=>s.id===1),17)
      player.textOption=2
    })
    await page.waitForFunction(label=>{
      const p=window.viewer.player
      return p.pendingChoice && p.choose.find('root_subaru_r').find('txt_tell').text.full===label
    },reply.msg_quote_subject[1])
    for (let i=0;i<12;i++) {
      await page.keyboard.press('2')
      await page.waitForTimeout(300)
      if (await page.evaluate(()=>window.viewer.history.some(h=>h.id===18))) break
    }
    await page.waitForFunction(()=>window.viewer.history.some(h=>h.id===18))
    assert.equal(await page.evaluate(()=>window.viewer.history.find(h=>h.id===17).choice.pick),1)
    await page.keyboard.press('l')
    await page.waitForFunction(text=>window.viewer.backlog.isOpen &&
      window.viewer.backlog.entries.some(e=>e.text===text),reply.msg_quote[1])
    await page.keyboard.press('l')
    log('Choice 2 reached line 18 and appeared in English backlog')
    await page.evaluate(()=>window.viewer.shell.autosave())
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage['rezelos.saves']).auto.section),1)
    await page.reload()
    await page.waitForFunction(()=>window.viewer?.shell?.screen==='home')
    assert.equal(await page.evaluate(()=>window.viewer.shell.saves.auto.section),1)
    log('Autosave survived reload')
    if (process.env.BROWSER_PATH) {
      const browser = await chromium.launch({executablePath:process.env.BROWSER_PATH})
      const file = path.join(profile,'browser-backup.json')
      try {
        const old = await browser.newPage()
        await old.route('http://127.0.0.1:5180/export-saves.html',route =>
          route.fulfill({path:'desktop/export-saves.html',contentType:'text/html'}))
        await old.goto('http://127.0.0.1:5180/export-saves.html')
        const values = await page.evaluate(()=>({...localStorage}))
        values['rezelos.language']='ja'
        values['rezelos.settings']='{"movieQuality":"original"}'
        await old.evaluate(data=>Object.assign(localStorage,data),values)
        await old.reload()
        const download = old.waitForEvent('download')
        await old.click('button')
        await (await download).saveAs(file)
      } finally { await browser.close() }
      const reload = page.waitForEvent('load')
      await app.evaluate(({Menu,dialog},file)=>{
        dialog.showOpenDialog=async()=>({filePaths:[file]})
        dialog.showMessageBox=async()=>({response:1})
        dialog.showErrorBox=(_title,msg)=>{throw Error(msg)}
        return Menu.getApplicationMenu().items.find(i=>i.label==='Game').submenu.items.find(i=>i.label.startsWith('Import')).click()
      },file)
      await reload
      await page.waitForFunction(()=>window.viewer?.shell?.screen==='home')
      assert.equal(await page.evaluate(()=>localStorage['rezelos.language']),'ja')
      assert.equal(await page.evaluate(()=>window.viewer.shell.saves.auto.section),1)
      assert.ok(fs.readdirSync(profile).some(name=>name.startsWith('before-import-')))
      await page.evaluate(()=>localStorage.setItem('rezelos.language','en'))
      await page.reload()
      log('Browser export, desktop import and backup passed')
    }
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setFullScreen(true))
    for (let i=0;i<50;i++) {
      if (await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen())) break
      await page.waitForTimeout(200)
    }
    assert.ok(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen()))
    log('Fullscreen passed')
    if (process.env.TEST_REBUILD==='true' || await page.evaluate(()=>!!window.RezelosDesktop.exitGame)) {
      await tap(page,'exit-game')
      await tap(page,'cancel-exit')
      await page.waitForFunction(()=>!window.viewer.app.stage.getChildByName('cancel-exit',true))
      assert.equal(await page.evaluate(()=>window.viewer.shell.screen),'home')
      log('Exit cancelled, still home')
      await tap(page,'exit-game')
      const child = app.process()
      // The window can close before Chromium acknowledges the final mouse-up.
      await Promise.all([
        app.waitForEvent('close',{timeout:120000}),
        tap(page,'confirm-exit').catch(error=>{
          if (!error.message.startsWith('mouse.click: Target page, context or browser has been closed')) throw error
        })
      ])
      if (child.exitCode===null && !child.signalCode) await new Promise(resolve=>child.once('exit',resolve))
      assert.equal(child.exitCode,0)
      log('Exit Game closed Electron')
    }
    if (failures.length) throw new AggregateError(failures,'Movie checks failed')
  }
} finally { if (!closed) await app.close() }
