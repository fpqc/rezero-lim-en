// The signing key and feed are part of the native package, never the viewer.
const fs = require('node:fs')
const path = require('node:path')
const {verify,createHash} = require('node:crypto')
const {gunzipSync} = require('node:zlib')
const channel = 'hotfix-v106'
const feed = 'https://raw.githubusercontent.com/fpqc/rezero-lim-en/refs/heads/' + channel + '/'
const publicKey = fs.readFileSync(path.join(__dirname,'hotfix.pem'))
const limit = 8 * 1024 * 1024
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const allowed = /^(?:index\.html|assets\/[a-zA-Z0-9_-]+\.(?:js|css)|locale-en\/(?:(?:meta|story)\/)?[a-zA-Z0-9_-]+\.json|(?:game-captions-en|asset-packs)\.json)$/

function parse(bytes,key=publicKey) {
  const end = bytes.indexOf(10)
  const body = bytes.subarray(end+1)
  if (bytes.length > 65536 || end < 1 ||
      !verify('sha256',body,key,Buffer.from(bytes.toString('ascii',0,end),'base64'))) throw Error('Invalid signature')
  const m = JSON.parse(body)
  if (m.channel !== channel || !Number.isSafeInteger(m.revision) || m.revision < 1 ||
      m.revision > 2147483647 || !Array.isArray(m.files) || m.files.length > 256) throw Error('Invalid revision')
  const seen = new Set()
  let total = 0
  for (const [name,sha,size] of m.files) {
    if (!allowed.test(name) || seen.has(name) || !/^[a-f0-9]{64}$/.test(sha) ||
        !Number.isSafeInteger(size) || size < 1 || size > limit || (total+=size)>64*1024*1024)
      throw Error('Invalid viewer file')
    seen.add(name)
  }
  if (!seen.has('index.html')) throw Error('Missing viewer entry')
  return m
}

async function download(name,max) {
  const response = await fetch(feed+name,{redirect:'error',signal:AbortSignal.timeout(20000)})
  if (!response.ok) throw Error('Hotfix HTTP '+response.status)
  const parts = []
  let size = 0
  for await (const part of response.body) {
    if ((size+=part.length)>max) throw Error('Oversize download')
    parts.push(part)
  }
  return Buffer.concat(parts)
}

function create(profile,web,request=download,key=publicKey) {
  const dir = path.join(profile,channel)
  const file = name => path.join(dir,name)
  const read = name => {
    try { return parse(fs.readFileSync(file(name)),key) } catch { return null }
  }
  const save = (name,bytes) => {
    fs.mkdirSync(dir,{recursive:true})
    fs.writeFileSync(file('incoming'),bytes)
    fs.renameSync(file('incoming'),file(name))
  }
  const valid = (data,sha,size) => data.length===size && hash(data)===sha
  function local([name,sha,size]) {
    try {
      const bytes = fs.readFileSync(file(sha))
      if (valid(bytes,sha,size)) return bytes
    } catch {}
    try {
      if (valid(fs.readFileSync(path.join(web,name)),sha,size)) return null // use packaged copy
    } catch {}
    return undefined
  }
  let high = 0, trial = false, checked = false, repair = false
  let current = new Map()
  function start() {
    // A trial left over from a previous process never reached home. Skip it
    // and remember its number so it cannot be offered again.
    const active = read('active'), pending = read('pending')
    high = Math.max(active?.revision || 0,read('trial')?.revision || 0)
    for (const m of [pending,active]) {
      if (!m || (m===pending && m.revision<=high)) continue
      try {
        const overlay = new Map()
        for (const row of m.files) {
          const bytes = local(row)
          if (bytes===undefined) throw Error('Missing or corrupt '+row[0])
          if (bytes) overlay.set(row[0],bytes)
        }
        if (m===pending) {
          fs.renameSync(file('pending'),file('trial'))
          trial = true
          high = m.revision
        }
        console.info(channel,'revision',m.revision)
        current = overlay
        return overlay
      } catch (e) {
        if (m===active && high===m.revision) repair = true
        console.warn('Skipping hotfix:',e.message)
      }
    }
    return new Map()
  }
  async function ready() {
    if (checked) return
    checked = true
    try {
      if (trial) {
        fs.renameSync(file('trial'),file('active'))
        const keep = new Set(read('active').files.map(row=>row[1]))
        for (const name of fs.readdirSync(dir)) {
          if (/^[a-f0-9]{64}$/.test(name) && !keep.has(name)) fs.unlinkSync(file(name))
        }
      }
      const bytes = await request('manifest.bin',65536)
      const m = parse(bytes,key)
      if (m.revision<high || (m.revision===high && !repair)) return
      // Fresh installs may already bundle the update. Rollbacks can remove overrides.
      let changed = false
      const remaining = new Set(current.keys())
      for (const row of m.files) {
        const [name,sha,size] = row
        const cached = local(row)
        if (remaining.delete(name) ? !valid(current.get(name),sha,size) : cached!==null) changed = true
        if (cached!==undefined) continue
        const data = gunzipSync(await request(sha+'.gz',limit+65536),{maxOutputLength:size})
        if (!valid(data,sha,size)) throw Error('Corrupt download')
        save(sha,data)
      }
      if (m.revision>high) save('pending',bytes)
      console.info(channel,'staged',m.revision)
      return changed || remaining.size>0
    } catch (e) { console.warn('Hotfix check skipped:',e.message) }
  }
  return {start,ready}
}
module.exports = {create,parse,channel,hash,allowed}
