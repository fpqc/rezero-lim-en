const pack = require('./pack.cjs')
const entries = require('./entries.cjs')
const fs = require('node:fs')
const fsp = fs.promises
const path = require('node:path')
const { createHash } = require('node:crypto')
const { gunzipSync } = require('node:zlib')
const { spawn } = require('node:child_process')
const { pipeline } = require('node:stream/promises')


// The updater verifies the overlay before handing it to the installer. The
// physical directory names below stay stable for existing installations.
const catalogName = 'asset-packs.json'
const bundled = JSON.parse(fs.readFileSync(path.join(__dirname,
  fs.existsSync(path.join(__dirname,'web',catalogName)) ? 'web' : '../viewer/public',catalogName)))
const digest = /^[a-f0-9]{64}$/
function validateCatalog({base,hd}) {
  const archive = ([name,size,sha]) => /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]+$/.test(name) &&
    Number.isSafeInteger(size) && size>0 && digest.test(sha)
  for (const group of [base,hd]) {
    if (!/^[a-zA-Z0-9_.-]+$/.test(group.id) || !/^https:\/\/[^\s?#]+\/$/.test(group.url))
      throw Error('Invalid asset source')
  }
  if (base.parts.length!==2 || !base.parts.every(archive) || !archive(base.full) ||
      !archive(hd.archive) || hd.files.length<2 || hd.files.length>4096)
    throw Error('Invalid asset archive')
  const files = new Map()
  for (const [name,size,sha] of hd.files) {
    if (!/^movie-hd\/(index\.json|adv_movie_[A-Za-z0-9_-]+\.mp4)$/.test(name) ||
        files.has(name) || !Number.isSafeInteger(size) || size<1 || !digest.test(sha))
      throw Error('Invalid movie inventory')
    files.set(name,{size,sha})
  }
  if (!files.has('movie-hd/index.json')) throw Error('Missing movie index')
  return files
}
let {base:{parts,url:baseURL,full},hd:{archive:movies,url:hdURL}} = bundled
const downloads = []
function configure(catalog=bundled) {
  const files=validateCatalog(catalog)
  const {base,hd}=catalog
  parts=base.parts
  baseURL=base.url
  full=base.full
  movies=hd.archive
  hdURL=hd.url
  lists.hd=files
  downloads.splice(0,downloads.length,...[...parts,movies].map(([name])=>name))
  return {id:hd.id, size:movies[1], digest:movies[2]}
}

function inventory(group) {
  const raw = gunzipSync(fs.readFileSync(path.join(__dirname, 'inventory', group + '.tsv.gz')))
  return new Map(raw.toString().trimEnd().split('\n').map(line => {
    const [size, sha, name] = line.split('\t')
    return [name, {size: Number(size), sha}]
  }))
}
const lists = {base: inventory('base')}
configure()
const names = {base: 'japanese-v1.2', hd: 'hd-v1'}
const entry = {base: 'data/index.json', hd: 'movie-hd/index.json'}

async function verify(file, size, sha, progress = () => {}) {
  if ((await fsp.stat(file)).size !== size) throw Error('Wrong size for ' + file)
  const hash = createHash('sha256')
  if (size < 1024 * 1024) hash.update(await fsp.readFile(file))
  else {
    let done = 0
    for await (const chunk of fs.createReadStream(file, {highWaterMark: 1024 * 1024})) {
      hash.update(chunk)
      progress((done += chunk.length) / size)
    }
  }
  if (hash.digest('hex') !== sha) throw Error('SHA-256 mismatch for ' + file)
}

async function checkFolder(root, group, report, signal, list=lists[group]) {
  const files = [...list]
  let done = 0
  for (let i = 0; i < files.length; i += 12) {
    signal?.throwIfAborted()
    await Promise.all(files.slice(i, i + 12).map(async ([name, {size, sha}]) => {
      await verify(path.join(root, name), size, sha)
      done++
    }))
    report('Checking ' + group + ' files (' + done + ' / ' + files.length + ')', done / files.length)
  }
}

async function download(file, url, size, report, signal) {
  let offset = (await fsp.stat(file).catch(() => null))?.size || 0
  if (offset === size) return
  if (offset > size) offset = 0
  const response = await fetch(url, {signal, headers: offset ? {Range: 'bytes=' + offset + '-'} : {}})
  if (response.status === 200) offset = 0
  else if (response.status !== 206 || response.headers.get('content-range') !==
      'bytes ' + offset + '-' + (size - 1) + '/' + size) {
    await response.body?.cancel()
    throw Error('Download failed (HTTP ' + response.status + '). Retry or choose local files.')
  }
  await pipeline(response.body, async function* (source) {
    let done = offset
    for await (const chunk of source) {
      if ((done += chunk.length) > size) throw Error('Unexpected download size')
      report('Downloading ' + path.basename(file), done / size)
      yield chunk
    }
    if (done !== size) throw Error('Incomplete download. Retry to resume.')
  }, fs.createWriteStream(file, {flags: offset ? 'a' : 'w'}), {signal})
}

function extract(binary, archive, stage, filter, report, signal) {
  return new Promise((resolve, reject) => {
    const args = ['x', archive, '-o' + stage, '-y', '-bsp1', '-bso0']
    if (filter) args.push(filter)
    signal?.throwIfAborted()
    const child = spawn(binary, args, {windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']})
    const cancel = () => child.kill()
    signal?.addEventListener('abort',cancel,{once:true})
    child.on('close',()=>signal?.removeEventListener('abort',cancel))
    let error = ''
    child.stdout.on('data', chunk => {
      const pct = /(\d+)%/.exec(chunk)
      if (pct) report('Extracting game files', Number(pct[1]) / 100)
    })
    child.stderr.on('data', chunk => { error = (error + chunk).slice(-500) })
    child.on('error', reject)
    child.on('close', code => code === 0 ? resolve() : reject(Error('Extraction failed. ' + error)))
  })
}

function detect(dir) {
  return [dir, path.join(dir, 'public'), path.join(dir, 'viewer/public')].find(root =>
    Object.values(entry).some(name => fs.existsSync(path.join(root, name))))
}

function needsUpdate(root) {
  if (!root) return false
  try {
    const data=fs.readFileSync(path.join(root,entry.hd))
    return createHash('sha256').update(data).digest('hex')!==lists.hd.get(entry.hd).sha ||
      (fs.existsSync(path.join(root,'.hd-sha256')) &&
       fs.readFileSync(path.join(root,'.hd-sha256'),'utf8')!==movies[2])
  } catch { return true }
}
function recover(dir) {
  const backup=path.join(dir,'hd-previous')
  const current=path.join(dir,names.hd)
  if (!fs.existsSync(current) && fs.existsSync(path.join(backup,entry.hd)))
    fs.renameSync(backup,current)
}
async function replaceHD(dir,temp) {
  const target=path.join(dir,names.hd), backup=path.join(dir,'hd-previous')
  const existing=fs.existsSync(target)
  if (existing) {
    // Only replace a managed pack. Never recursively remove personal files.
    for (const root of [target,backup]) {
      if (!fs.existsSync(root)) continue
      const names=await fsp.readdir(root)
      if (names.some(n=>n!=='movie-hd' && n!=='.hd-sha256') ||
          (await fsp.lstat(root)).isSymbolicLink() ||
          (await fsp.lstat(path.join(root,'movie-hd'))).isSymbolicLink() ||
          (await fsp.readdir(path.join(root,'movie-hd'),{withFileTypes:true}))
            .some(f=>!f.isFile() || !/^(index\.json|adv_movie_[A-Za-z0-9_-]+\.mp4)$/.test(f.name)))
        throw Error('Move unrelated files out of '+root+' before updating.')
    }
    await fsp.rm(backup,{recursive:true,force:true})
    await fsp.rename(target,backup)
  }
  try { await fsp.rename(temp,target) }
  catch (error) {
    if (existing) await fsp.rename(backup,target)
    throw error
  }
  if (existing) await fsp.rm(backup,{recursive:true,force:true}).catch(()=>{})
}
function installed(dir) {
  recover(dir)
  const roots = {}
  for (const group of Object.keys(names)) {
    const root = path.join(dir, names[group])
    if (fs.existsSync(path.join(root, entry[group]))) roots[group] = root
  }
  const file = path.join(dir,pack.filename)
  if (fs.existsSync(file)) {
    try {
      const index=pack.open(file,lists.base)
      index.loose=roots.base
      roots.base=index
    } catch(e) {
      if (!roots.base) throw e
    }
  }
  return roots
}

async function convert(dir,report,signal) {
  const source=installed(dir).base
  if(typeof source!=='string') throw Error('No loose base installation.')
  const stage=path.join(dir,'installing')
  await fsp.rm(stage,{recursive:true,force:true})
  await fsp.mkdir(stage)
  const temp=path.join(stage,pack.filename)
  try {
    await pack.write(temp,lists.base,entries.folder(source,lists.base),report,signal)
    await pack.verify(pack.open(temp,lists.base),lists.base,report,signal)
    signal.throwIfAborted()
    await fsp.rename(temp,path.join(dir,pack.filename))
  } finally {await fsp.rm(stage,{recursive:true,force:true})}
  return installed(dir)
}

// All content is copied into private storage. No live dependency on a removable drive.
async function install(dir, binary, kind, source, report, signal) {
  signal?.throwIfAborted()
  const current = installed(dir)
  const stage = path.join(dir, 'installing')
  const cache = path.join(dir, 'downloads')
  await fsp.mkdir(cache, {recursive: true})
  await fsp.rm(stage, {recursive: true, force: true})
  await fsp.mkdir(stage)
  const root = stage
  const pending=path.join(stage,pack.filename)
  let hdList=lists.hd
  let groups
  let archives = []
  if (kind === 'folder') {
    const from = detect(source)
    if (!from) throw Error('Choose a game folder containing viewer/public or the public folder itself.')
    groups = Object.keys(entry).filter(g => (!current[g] || (g==='hd' && needsUpdate(current.hd))) && fs.existsSync(path.join(from, entry[g])))
    if (groups.includes('hd') && !current.hd) {
      const index=createHash('sha256').update(await fsp.readFile(path.join(from,entry.hd))).digest('hex')
      for (const other of [inventory('hd'),validateCatalog(bundled)]) {
        if (other.get(entry.hd).sha===index && index!==lists.hd.get(entry.hd).sha) hdList=other
      }
    }
    const created = new Set()
    for (const g of groups) {
      if (g==='base') {
        await pack.write(pending,lists.base,entries.folder(from,lists.base),report,signal)
        continue
      }
      let done = 0
      const files = [...hdList.keys()]
      for (let i=0;i<files.length;i+=12) {
        signal?.throwIfAborted()
        const batch = files.slice(i,i+12)
        for (const name of batch) {
          const parent = path.dirname(path.join(stage,name))
          if (created.has(parent)) continue
          await fsp.mkdir(parent, {recursive:true})
          created.add(parent)
        }
        // Drain in-flight writes before rollback on a full or disconnected drive.
        const copies = await Promise.allSettled(batch.map(name=>
          fsp.copyFile(path.join(from,name),path.join(stage,name))))
        const failed = copies.find(c=>c.status==='rejected')
        if (failed) throw failed.reason
        report('Copying ' + g + ' files', (done+=batch.length) / files.length)
      }
    }
  } else {
    if (!source) archives = kind === 'hd' ? [movies] : parts
    else if (path.basename(source) === parts[0][0]) archives = parts
    else archives = [(await fsp.stat(source)).size === full[1] ? full : movies]
    groups = archives === parts ? ['base'] : archives[0] === full ? ['base','hd'] : ['hd']
    if (archives[0]===full) hdList=inventory('hd')
    groups = groups.filter(g => !current[g] || (g==='hd' && hdList===lists.hd && needsUpdate(current.hd)))
    if (!current.base && !groups.includes('base')) throw Error('Install the Japanese game first.')
    if (!groups.length) throw Error('This pack is already installed.')
    const archive = source || path.join(cache, archives[0][0])
    for (const [name, size, sha] of archives) {
      const file = archives.length === 1 ? archive : path.join(path.dirname(archive), name)
      if (!source) await download(file, (kind === 'hd' ? hdURL : baseURL) + name, size, report, signal)
      report('Checking ' + name, 0)
      try { await verify(file, size, sha, pct => {
        signal?.throwIfAborted()
        report('Checking ' + name, pct)
      }) }
      catch (e) {
        if (!source && !signal?.aborted) await fsp.unlink(file)
        throw e
      }
    }
    if (groups.includes('base')) {
      report('Opening game files',0)
      await pack.write(pending,lists.base,entries.archive(binary,archive,archives===parts,lists.base,signal),report,signal)
    }
    if (groups.includes('hd')) await extract(binary,archive,stage,'movie-hd/*',report,signal)
  }
  if (!groups.length || (!current.base && !groups.includes('base'))) throw Error('Required files missing.')
  if (groups.includes('hd')) await checkFolder(root,'hd',report,signal,hdList)
  signal?.throwIfAborted()
  if (groups.includes('base')) await fsp.rename(pending,path.join(dir,pack.filename))
  if (groups.includes('hd')) {
    const temp = path.join(dir, 'hd-installing')
    await fsp.rm(temp, {recursive:true, force:true})
    await fsp.mkdir(temp)
    await fsp.rename(path.join(root, 'movie-hd'), path.join(temp, 'movie-hd'))
    if (hdList===lists.hd) await fsp.writeFile(path.join(temp,'.hd-sha256'),movies[2])
    signal?.throwIfAborted()
    await replaceHD(dir,temp)
  }
  await fsp.rm(stage, {recursive:true, force:true})
  if (!source) for (const [name] of archives) await fsp.unlink(path.join(cache, name))
  return installed(dir)
}
module.exports = {parts,baseURL,hdURL,movies,convert,install,installed,detect,lists,verify,download,
  downloads,configure,validateCatalog,needsUpdate,replaceHD}
