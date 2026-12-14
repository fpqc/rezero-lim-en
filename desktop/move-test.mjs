// Only for disposable QA profiles on a test machine.
import { _electron } from '../viewer/node_modules/playwright-core/index.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import storage from './storage.cjs'

const log = (...args)=>fs.writeSync(2,new Date().toISOString()+' '+args.join(' ')+'\n')
const profile = path.resolve('.release/playtest')
const parent = path.resolve(process.argv[3])
const original = path.resolve(process.env.TEST_PACKS)
const target = path.join(parent,storage.folder)
const partial = process.argv[4]==='legacy'
const browser=process.argv[4]==='browser'
const source=path.resolve('.release/browser')
const upgrade=process.argv[4]==='upgrade'
const files = partial ? ['downloads/rezelos.7z.001'] :
  ['japanese-v1.2.zip','hd-v1/movie-hd/index.json']
const check = (root,present)=>{
  for (const file of files) assert.equal(fs.existsSync(path.join(root,file)),present,path.join(root,file))
}
if(browser) {
  assert.ok(fs.existsSync(path.join(source,'viewer/public/data/index.json')))
  assert.notEqual(path.parse(source).root,path.parse(target).root)
} else if (upgrade) {
  assert.ok(fs.existsSync(path.join(original,'japanese-v1.2/data/index.json')))
  assert.ok(fs.existsSync(path.join(original,files[1])))
  assert.notEqual(path.parse(original).root,path.parse(target).root)
} else check(original,true)
check(target,false)
fs.mkdirSync(parent,{recursive:true})
const app = await _electron.launch({executablePath:path.resolve(process.argv[2]),
  args:['--user-data-dir='+profile],timeout:120000})
try {
  const page = await app.firstWindow()
  if (partial || browser) {
    await page.waitForSelector('h1')
    assert.equal(await page.evaluate(async()=> (await window.setup.request('status')).directory),original)
  } else {
    await page.waitForFunction(()=>window.viewer?.shell?.screen==='home',null,{timeout:120000})
    if(upgrade) assert.equal(await page.evaluate(()=>window.viewer.shell.saves.auto.section),1)
    await page.evaluate(()=>localStorage.setItem('move-check','before'))
  }
  const opened = partial || browser ? page.waitForEvent('load').then(()=>page) : app.waitForEvent('window')
  await app.evaluate(({Menu,dialog},paths)=>{
    dialog.showOpenDialog=async()=>({filePaths:[paths.shift()]})
    dialog.showMessageBox=async()=>({response:1})
    Menu.getApplicationMenu().items.find(i=>i.label==='File').submenu.items.find(i=>i.label.startsWith('Move Game Data')).click()
  },browser?[source,parent]:[parent])
  const setup = await opened
  await setup.getByRole('heading',{name:'Move Game Data'}).waitFor()
  assert.ok((await setup.locator('#location').textContent()).includes(original))
  log('Moving from',browser?source:original,'to',target)
  await setup.click(browser?'[data-action=browser]':'[data-action=move]')
  const end = Date.now()+2400000
  let last = ''
  while(!setup.isClosed()) {
    if (Date.now()>end) throw Error('Move timed out')
    await wait(1000)
    if (setup.isClosed()) break
    const state = await setup.evaluate(()=>{
      const button=document.querySelector('[data-action=move]')
      return button && [button.hidden,button.disabled,document.querySelector('[role=status]').textContent]
    }).catch(()=>null)
    if (!state) continue
    const [hidden,busy,label]=state
    if (hidden && partial) break
    if (!busy && label) throw Error(label)
    if (label!==last) { log(label); last=label }
  }
  check(target,true)
  check(original,false)
  if(upgrade) assert.ok(!fs.existsSync(path.join(original,'japanese-v1.2/data/index.json')))
  assert.equal(storage.readLocation(profile,null),target)
  if(browser) {
    assert.ok(!fs.existsSync(path.join(source,'viewer/public/data/index.json')))
    assert.ok(!fs.existsSync(path.join(source,'viewer/public/movie-hd/index.json')))
  } else if (partial) {
    assert.equal(fs.readFileSync(path.join(target,files[0]),'utf8'),'partial')
    assert.equal(await page.evaluate(async()=> (await window.setup.request('status')).directory),target)
  } else {
    assert.equal(await page.evaluate(()=>localStorage.getItem('move-check')),'before')
    for (const key of ['data/index.json','movie-hd/index.json']) {
      assert.ok(await page.evaluate(async key=>(await fetch('/'+key)).ok,key))
    }
  }
  log('Move verified')
} finally {
  const child = app.process()
  const timer = setTimeout(()=>child.kill(),30000)
  try { await app.close() } finally { clearTimeout(timer) }
}
