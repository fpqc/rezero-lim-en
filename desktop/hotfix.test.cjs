const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {generateKeyPairSync,sign} = require('node:crypto')
const {gzipSync} = require('node:zlib')
const {create,parse,channel,hash} = require('./hotfix.cjs')
const {build} = require('./sign-hotfix.cjs')
const {handler} = require('./protocol.cjs')

const {privateKey,publicKey} = generateKeyPairSync('rsa',{modulusLength:2048})
function fixture(t) {
  const root = path.resolve(__dirname,'../.release')
  fs.mkdirSync(root,{recursive:true})
  const dir = fs.mkdtempSync(path.join(root,'hotfix-test-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const web = path.join(dir,'web'), out = path.join(dir,'out')
  for (const sub of ['assets','locale-en']) fs.mkdirSync(path.join(web,sub),{recursive:true})
  for (const f of ['index.html','assets/main.js','locale-en/index.json','game-captions-en.json','asset-packs.json'])
    fs.writeFileSync(path.join(web,f),'original')
  const requests = []
  function publish(revision) {
    fs.writeFileSync(path.join(web,'index.html'),'page '+revision)
    build(revision,web,web,out,privateKey,publicKey)
    fs.writeFileSync(path.join(web,'index.html'),'original')
  }
  const request = async name=>{
    requests.push(name)
    return fs.readFileSync(path.join(out,name))
  }
  const start = (fetch=request)=>{
    const updater = create(dir,web,fetch,publicKey)
    const overlay = updater.start()
    return {overlay,ready:updater.ready,page:overlay.get('index.html')?.toString()}
  }
  return {publish,request,requests,start,web,out,dir}
}

test('only changed bytes, next launch, offline promotion, rollback and replay protection',async t=>{
  const {publish,start,requests,web,out} = fixture(t)
  publish(1)
  const initial = start()
  assert.equal(await initial.ready(),true)
  assert.equal(await initial.ready(),undefined)
  assert.equal(initial.overlay.size,0)
  assert.deepEqual(requests,['manifest.bin',hash('page 1')+'.gz'])
  const trial = start(async()=>{throw Error('offline')})
  const response = await handler(web,{},trial.overlay)(new Request('lim://game/'))
  assert.equal(await response.text(),'page 1')
  assert.equal(await trial.ready(),undefined)
  publish(2)
  const active = start()
  assert.equal(active.page,'page 1')
  await active.ready()
  assert.equal(start().page,'page 2') // simulate a crash before homeReady
  const restored = start()
  assert.equal(restored.page,'page 1')
  await restored.ready()
  assert.equal(start().page,'page 1')
  assert.throws(()=>publish(1),/higher revision/)
  publish(3)
  await start().ready()
  const newer = start()
  assert.equal(newer.page,'page 3')
  await newer.ready()
  assert.equal(start().page,'page 3')
  assert.ok(fs.existsSync(path.join(out,'manifest.bin')))
})

test('restart prompt skips bundled and unchanged snapshots, including a fresh install',async t=>{
  const {publish,start,web}=fixture(t)
  publish(1)
  fs.writeFileSync(path.join(web,'index.html'),'page 1')
  assert.equal(await start().ready(),false)
  assert.equal(await start().ready(),undefined)
  publish(2)
  assert.equal(await start().ready(),true)
  assert.equal(await start().ready(),undefined)
})

test('tampering, partial downloads and damaged local cache never reach the viewer',async t=>{
  const {publish,start,request,dir} = fixture(t)
  publish(1)
  const original = await request('manifest.bin')
  const bad = Buffer.from(original)
  bad[bad.length-3] ^= 1
  assert.throws(()=>parse(bad,publicKey),/signature/)
  for (const blob of [Buffer.from('incomplete'),gzipSync('page 2'),gzipSync('too much data')]) {
    assert.equal(await start(async name=>name==='manifest.bin'?original:blob).ready(),undefined)
    assert.equal(start().overlay.size,0)
  }
  await start().ready()
  fs.writeFileSync(path.join(dir,channel,hash('page 1')),'page X')
  const clean = start()
  assert.equal(clean.overlay.size,0)
  await clean.ready()
  assert.equal(start().page,'page 1')
})

test('even a signed manifest cannot overwrite native files or Japanese data',()=>{
  for (const name of ['../main.cjs','assets/../index.html','data/index.json','se/effect.ogg','setup/setup.js']) {
    const body = Buffer.from(JSON.stringify({channel,revision:1,files:['index.html',name].map(k=>[k,hash('x'),1])}))
    const bytes = Buffer.concat([Buffer.from(sign('sha256',body,privateKey).toString('base64')+'\n'),body])
    assert.throws(()=>parse(bytes,publicKey),/viewer file/)
  }
})

test('a signed catalog-only hotfix is staged and activated offline',async t=>{
  const {web,publish,start}=fixture(t)
  const file=path.join(web,'asset-packs.json')
  fs.writeFileSync(file,'new pack')
  publish(1)
  fs.writeFileSync(file,'original')
  const first=start()
  await first.ready()
  assert.equal(first.overlay.size,0)
  const trial=start(async()=>{throw Error('offline')})
  assert.equal(trial.overlay.get('asset-packs.json').toString(),'new pack')
  await trial.ready()
  assert.equal(start().overlay.get('asset-packs.json').toString(),'new pack')
})
