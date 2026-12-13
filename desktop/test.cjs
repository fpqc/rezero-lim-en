const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {rangeFor,handler} = require('./protocol.cjs')
const {keys,parse,storage} = require('./saves.cjs')
const {lists,download,verify,install,installed} = require('./assets.cjs')

function scratch(t) {
  const dir = path.resolve(__dirname,'../.release')
  fs.mkdirSync(dir,{recursive:true})
  const tmp = fs.mkdtempSync(path.join(dir,'unit-'))
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}))
  return tmp
}
test('pinned inventories contain only safe relative names',()=>{
  assert.equal(lists.base.size,55526)
  assert.equal(lists.hd.size,154)
  for (const list of Object.values(lists)) for (const [key,info] of list) {
    assert.doesNotMatch(key,/[:\\]|(^|\/)\.\.?(\/|$)|^\//)
    assert.match(info.sha,/^[a-f0-9]{64}$/)
    assert.ok(Number.isSafeInteger(info.size))
  }
})
test('media ranges',()=>{
  assert.deepEqual(rangeFor('bytes=2-',10),{start:2,end:9})
  assert.deepEqual(rangeFor('bytes=-3',10),{start:7,end:9})
  assert.deepEqual(rangeFor('bytes=0-99',10),{start:0,end:9})
  for(const bad of ['bytes=-','bytes=10-','bytes=3-1','bytes=-0','bytes=0-1,4-5']) assert.equal(rangeFor(bad,10),null)
})
test('protocol refuses foreign hosts, traversal and unlisted files', async t=>{
  const dir = scratch(t)
  fs.writeFileSync(path.join(dir,'secret'),'private')
  const serve = handler(dir,{base:dir})
  for (const url of ['lim://other/index.html','lim://game/assets/..%2fsecret','lim://game/secret','lim://game/%5Csecret']) {
    assert.ok((await serve(new Request(url))).status >= 400)
  }
})
test('resume, restart, reject malformed range and corrupt archive',async t=>{
  const dir = scratch(t)
  const file = path.join(dir,'test.zip')
  fs.writeFileSync(file,'abc')
  const reply = (status,range) => t.mock.method(global,'fetch',async (_,opts)=>{
    assert.equal(opts.headers.Range,'bytes=3-')
    return new Response(status===200?'abcdef':'def',{status,headers:{'Content-Range':range}})
  })
  const run = ()=>download(file,'https://example.invalid/',6,()=>{})
  reply(206,'bytes 2-4/6')
  await assert.rejects(run)
  t.mock.restoreAll()
  for (const code of [206,200]) {
    fs.writeFileSync(file,'abc')
    reply(code,'bytes 3-5/6')
    await run()
    assert.equal(fs.readFileSync(file,'utf8'),'abcdef')
    t.mock.restoreAll()
  }
  await assert.rejects(verify(file,6,'0'.repeat(64)),/SHA-256/)
  const fake = path.join(dir,'rezelos.7z.001')
  fs.writeFileSync(fake,'bad')
  await assert.rejects(install(dir,'missing','archive',fake,()=>{}),/Wrong size/)
  assert.deepEqual(installed(dir),{})
})
test('backup transfer preserves four fields and rolls back quota errors',t=>{
  const values = {
    'rezelos.saves':JSON.stringify({auto:{section:1,line:2,points:[0,0,0,0]}}),
    'rezelos.progress':'{"cleared":{},"seen":{}}',
    'rezelos.settings':'{"movieQuality":"hd"}','rezelos.language':'ja'
  }
  const data = new Map(Object.entries(values))
  const descriptor = Object.getOwnPropertyDescriptor(global,'localStorage')
  Object.defineProperty(global,'localStorage',{configurable:true,value:{
    getItem:k=>data.get(k),removeItem:k=>data.delete(k),
    setItem:(k,v)=>{if(v==='overflow') throw Error('Quota');data.set(k,v)}
  }})
  t.after(()=>{if(descriptor)Object.defineProperty(global,'localStorage',descriptor);else delete global.localStorage})
  assert.deepEqual(parse(storage(keys)),values)
  assert.throws(()=>storage(keys,{...values,'rezelos.settings':'overflow'}))
  assert.deepEqual(Object.fromEntries(data),values)
  for (const raw of ['[]','{"auto":{}}','{"__proto__":{}}']) {
    assert.throws(()=>parse(JSON.stringify({format:'rezelos-1',values:{'rezelos.saves':raw}})))
  }
})
