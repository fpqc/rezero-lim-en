const fs = require('node:fs')
const fsp = fs.promises
const path = require('node:path')
const {randomUUID,createHash} = require('node:crypto')
const {install,installed,lists,downloads} = require('./assets.cjs')
const pack = require('./pack.cjs')
const folder = 'ReZERO LIM Data'
const config = profile => path.join(profile,'game-data.json')

function readLocation(profile,localInstall) {
  const legacy = path.join(profile,'packs')
  try {
    const {directory} = JSON.parse(fs.readFileSync(config(profile),'utf8'))
    if (typeof directory!=='string' || !path.isAbsolute(directory) || ![folder,'packs'].includes(path.basename(directory)))
      throw Error('Invalid game data path in '+config(profile))
    return directory
  } catch (e) {
    if (e.code!=='ENOENT') throw e
  }
  // Includes older installs with only partial downloads.
  return localInstall && !fs.existsSync(legacy) ? path.join(localInstall,folder) : legacy
}

function oldFiles(profile) {
  try {
    const {loose}=JSON.parse(fs.readFileSync(config(profile),'utf8'))
    if (typeof loose==='string' && path.isAbsolute(loose) && fs.existsSync(path.join(loose,'data/index.json'))) return loose
  } catch {}
}
async function remember(profile,directory,loose=oldFiles(profile)) {
  const file = config(profile)
  const tmp = file+'.'+randomUUID()
  try {
    await fsp.writeFile(tmp,JSON.stringify({directory,loose}),{flag:'wx',flush:true})
    await fsp.rename(tmp,file)
  } finally { await fsp.unlink(tmp).catch(()=>{}) }
}

function inside(parent,child) {
  const rel = path.relative(parent,child)
  return !path.isAbsolute(rel) && rel!=='..' && !rel.startsWith('..'+path.sep)
}

async function destination(current,parent,application) {
  const target = path.join(await fsp.realpath(parent),folder)
  const source = fs.existsSync(current) ? await fsp.realpath(current) : current
  if (inside(source,target) || inside(target,source)) throw Error('Choose a folder outside the current game data.')
  const program = application && await fsp.realpath(application)
  if (program && inside(program,target) && path.relative(program,target)!==folder)
    throw Error('Choose the main installation folder or a location outside the app.')
  if (fs.existsSync(target)) throw Error('The destination already exists. Choose a different folder.')
  return target
}

async function hash(file) {
  const sum = createHash('sha256')
  for await (const chunk of fs.createReadStream(file)) sum.update(chunk)
  return sum.digest('hex')
}

// Only unlink inventoried files, never unrelated content or paths through links.
async function cleanTree(root,inventory,progress,prefix='') {
  if ((await fsp.lstat(root)).isSymbolicLink()) return
  const files = []
  for (const child of await fsp.readdir(root,{withFileTypes:true})) {
    const key = prefix+child.name
    const file = path.join(root,child.name)
    if (child.isDirectory()) await cleanTree(file,inventory,progress,key+'/')
    else if (child.isFile() && inventory.has(key)) files.push(file)
  }
  for (let i=0;i<files.length;i+=24) {
    const results = await Promise.allSettled(files.slice(i,i+24).map(file=>fsp.unlink(file)))
    progress(results.length)
    const failed = results.find(r=>r.status==='rejected')
    if (failed) throw failed.reason
  }
  await fsp.rmdir(root).catch(e=>{if(e.code!=='ENOTEMPTY') throw e})
}

async function reclaim(index,root,report,signal) {
  await pack.verify(index,lists.base,report,signal)
  const keys=[...lists.base.keys()].filter(k=>k!=='data/index.json')
  keys.push('data/index.json')
  const real=await fsp.realpath(root)
  let retained=0
  for (let i=0;i<keys.length;i+=12) {
    signal.throwIfAborted()
    const batch=keys.slice(i,i+12)
    const results=await Promise.allSettled(batch.map(async key=>{
      const file=path.join(real,key)
      try {
        if (await fsp.realpath(file)!==file || (await fsp.lstat(file)).isSymbolicLink() ||
          await hash(file)!==lists.base.get(key).sha) {retained++; return}
        await fsp.unlink(file)
      } catch(e) {if(e.code!=='ENOENT') throw e}
    }))
    const failed=results.find(r=>r.status==='rejected')
    if(failed) throw failed.reason
    report('Removing verified loose files',(i+batch.length)/keys.length)
  }
  return retained
}

async function moveData({profile,current,target,report,signal,activate,browser}) {
  const roots = installed(current)
  if (browser && roots.base) throw Error('Game files are already installed.')
  const loose=browser || (typeof roots.base==='string'?roots.base:roots.base?.loose || oldFiles(profile))
  const cache = path.join(current,'downloads')
  const partials = downloads.filter(name=>fs.existsSync(path.join(cache,name)))
  // Exclusive creation makes rollback safe even if the picker raced another app.
  await fsp.mkdir(target)
  let next
  try {
    if (browser) await install(target,null,'folder',browser,report,signal)
    for (const root of Object.values(roots)) {
      if(typeof root==='string') await install(target,null,'folder',root,report,signal)
      else {
        await pack.space(target,lists.base)
        report('Copying game pack',0)
        const to=path.join(target,pack.filename)
        await require('node:stream/promises').pipeline(fs.createReadStream(root.file),fs.createWriteStream(to,{flags:'wx'}),{signal})
        await pack.verify(pack.open(to,lists.base),lists.base,report,signal)
      }
    }
    if (partials.length) await fsp.mkdir(path.join(target,'downloads'),{recursive:true})
    for (const name of partials) {
      signal.throwIfAborted()
      report('Moving partial download '+name,0)
      const from = path.join(cache,name), to = path.join(target,'downloads',name)
      await fsp.copyFile(from,to,fs.constants.COPYFILE_EXCL)
      if (await hash(from)!==await hash(to)) throw Error('Download copy failed verification.')
    }
    next = installed(target)
    for (const group of Object.keys(roots)) if (!next[group]) throw Error('Incomplete copy.')
    signal.throwIfAborted()
    if (loose && next.base) next.base.loose=loose
    await remember(profile,target,loose)
  } catch (e) {
    await fsp.rm(target,{recursive:true,force:true})
    throw e
  }
  activate(next)
  let done = 0
  const total = (roots.hd?lists.hd.size:0)+partials.length
  const progress = n=>report('Removing verified originals',total ? (done+=n)/total : 1)
  progress(0)
  try {
    if (fs.existsSync(current) && !(await fsp.lstat(current)).isSymbolicLink()) {
      if(roots.base?.file) await fsp.unlink(roots.base.file)
      if(roots.hd) await cleanTree(roots.hd,lists.hd,progress)
      if (fs.existsSync(cache)) await cleanTree(cache,new Set(partials),progress)
      if(loose) return 'Loose files kept for older versions. After reopening the game, choose File → Reclaim Space to remove them.'
      await fsp.rmdir(current)
    }
  } catch (e) {
    if (e.code!=='ENOENT') return 'Some original files remain at '+current
  }
  return fs.existsSync(current) ? 'Some original files remain at '+current : ''
}
module.exports = {oldFiles,reclaim,readLocation,remember,destination,moveData,folder}
