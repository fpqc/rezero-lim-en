const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {lists,installed} = require('./assets.cjs')
const {readLocation,remember,moveData,destination,folder} = require('./storage.cjs')

// Tiny stand-ins exercise the production installer, including hash checks.
const digest = createHash('sha256').update('ok').digest('hex')
lists.base = new Map([['data/index.json',{size:2,sha:digest}]])
lists.hd = new Map([['movie-hd/index.json',{size:2,sha:digest}]])

function fixture(t) {
  const tmp = path.resolve(__dirname,'../.release')
  fs.mkdirSync(tmp,{recursive:true})
  const root = fs.mkdtempSync(path.join(tmp,'storage-test-'))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  const directory = name=>fs.mkdirSync(path.join(root,name),{recursive:true})
  const profile = directory('profile')
  const app = directory('app')
  const current = path.join(profile,'packs')
  const target = path.join(directory('new drive'),folder)
  const controller = new AbortController()
  const add = (file,value='ok')=>{
    fs.mkdirSync(path.dirname(file),{recursive:true})
    fs.writeFileSync(file,value)
  }
  const base = path.join(current,'japanese-v1.2/data/index.json')
  const hd = path.join(current,'hd-v1/movie-hd/index.json')
  const partial = path.join(current,'downloads/rezelos.7z.001')
  return {app,profile,current,target,base,hd,partial,add,controller,
    signal:controller.signal,report:()=>{},activate:()=>{}}
}

test('fresh per-user uses install folder, legacy and explicit choices survive upgrades',async t=>{
  const {profile,app,current,target,partial,add}=fixture(t)
  assert.equal(readLocation(profile,null),current)
  assert.equal(readLocation(profile,app),path.join(app,folder))
  add(partial)
  assert.equal(readLocation(profile,app),current)
  await remember(profile,target)
  assert.equal(readLocation(profile,app),target)
  assert.equal(readLocation(profile,null),target)
})

test('verified base, HD and partial transfer leaves unrelated data and saves alone',async t=>{
  const f=fixture(t)
  for(const file of [f.base,f.hd,f.partial]) f.add(file)
  const save = path.join(f.profile,'save')
  const other = path.join(f.current,'japanese-v1.2/notes.txt')
  f.add(save)
  f.add(other)
  let active
  const warning=await moveData({...f,activate:roots=>{
    assert.ok(fs.existsSync(f.base))
    assert.equal(readLocation(f.profile,null),f.target)
    active=roots
  }})
  assert.match(warning,/remain/)
  assert.deepEqual(active,installed(f.target))
  assert.ok(active.hd && active.base)
  for(const file of [f.base,f.hd,f.partial]) {
    assert.equal(fs.existsSync(file),false)
    assert.equal(fs.readFileSync(file.replace(f.current,f.target),'utf8'),'ok')
  }
  assert.ok(fs.existsSync(save) && fs.existsSync(other))
})

test('hash failures and cancellation keep the original location and remove partial copies',async t=>{
  const f=fixture(t)
  f.add(f.base)
  f.add(f.hd,'no')
  await assert.rejects(moveData(f),/SHA-256/)
  assert.equal(fs.existsSync(f.target),false)
  f.add(f.hd)
  await assert.rejects(moveData({...f,report:()=>f.controller.abort()}),{name:'AbortError'})
  assert.equal(readLocation(f.profile,null),f.current)
  assert.ok(fs.existsSync(f.base) && fs.existsSync(f.hd) && !fs.existsSync(f.target))
})

test('reject nested, conflicting and program-resource destinations',async t=>{
  const f=fixture(t)
  f.add(f.base)
  await assert.rejects(destination(f.current,f.current,f.app),/outside/)
  fs.mkdirSync(path.join(f.app,'resources'))
  await assert.rejects(destination(f.current,path.join(f.app,'resources'),f.app),/installation/)
  fs.mkdirSync(f.target)
  await assert.rejects(destination(f.current,path.dirname(f.target),f.app),/already/)
  await assert.rejects(moveData(f),/EEXIST/)
  assert.ok(fs.existsSync(f.base))
})

test('move before installation sets the destination for future downloads',async t=>{
  const f=fixture(t)
  assert.equal(await moveData(f),'')
  assert.equal(readLocation(f.profile,f.app),f.target)
})
