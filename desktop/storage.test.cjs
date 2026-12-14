const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const pack=require('./pack.cjs')
const {handler}=require('./protocol.cjs')
const {oldFiles,reclaim}=require('./storage.cjs')
const {lists,installed,convert} = require('./assets.cjs')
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
  assert.equal(active.base.loose,oldFiles(f.profile))
  assert.ok(active.hd && active.base.entries)
  assert.equal((await pack.bytes(installed(f.target).base,'data/index.json',lists.base.get('data/index.json'))).toString(),'ok')
  assert.ok(!fs.existsSync(f.base))
  for(const file of [f.hd,f.partial]) {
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

test('space, missing, changed and interrupted sources never replace a working install',async t=>{
  const f=fixture(t)
  f.add(f.base)
  const run=()=>convert(f.current,f.report,f.signal)
  const stat=t.mock.method(fs.promises,'statfs',async()=>({bsize:4096,bavail:0}))
  await assert.rejects(run(),/free/)
  stat.mock.restore()
  lists.base.set('test.ogg',{size:2,sha:digest})
  try {
    await assert.rejects(run(),/test.ogg/)
    const media=path.join(f.current,'japanese-v1.2/test.ogg')
    f.add(media,'xx')
    await assert.rejects(run(),/test.ogg/)
    f.add(media)
    f.add(path.join(f.current,'installing',pack.filename),'truncated')
    assert.equal(typeof installed(f.current).base,'string')
    const roots=await run()
    const serve=handler(f.app,roots)
    const response=await serve(new Request('lim://game/test.ogg',{headers:{Range:'bytes=1-'}}))
    assert.equal(response.status,206)
    assert.equal(await response.text(),'k')
    assert.equal(await (await serve(new Request('lim://game/data/index.json'))).text(),'ok')
    const fd=fs.openSync(roots.base.file,'r+')
    fs.writeSync(fd,Buffer.from('x'),0,1,roots.base.entries.get('test.ogg').offset)
    fs.closeSync(fd)
    await assert.rejects(reclaim(roots.base,roots.base.loose,f.report,f.signal),/test.ogg/)
    assert.ok(fs.existsSync(media) && fs.existsSync(f.base))
    fs.truncateSync(roots.base.file,30)
    assert.equal(typeof installed(f.current).base,'string')
  } finally {lists.base.delete('test.ogg')}
})

test('reject unknown or duplicate archive entries before activation',async t=>{
  const f=fixture(t)
  const source=[['data/index.json',[Buffer.from('ok')]]]
  for(const entry of [source[0],['../outside',[]]]) {
    const file=path.join(f.profile,entry===source[0]?'duplicate':'unknown')
    await assert.rejects(pack.write(file,lists.base,[...source,entry],f.report,f.signal),/duplicate/)
  }
})

test('browser move packs only the base, moves HD and leaves unlisted files',async t=>{
  const f=fixture(t)
  const browser=path.join(f.app,'viewer/public')
  const data=path.join(browser,'data/index.json'), hd=path.join(browser,'movie-hd/index.json')
  const other=path.join(browser,'movie-hd/mine.txt')
  for(const file of [data,hd,other]) f.add(file)
  await moveData({...f,browser})
  const roots=installed(f.target)
  assert.equal(roots.base.entries.size,1)
  assert.ok(!roots.base.entries.has('movie-hd/index.json'))
  assert.ok(!fs.existsSync(data) && fs.existsSync(other) && !fs.existsSync(hd))
  assert.equal(fs.readFileSync(path.join(roots.hd,'movie-hd/index.json'),'utf8'),'ok')
})
