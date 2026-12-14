const pack = require('./pack.cjs')
const entries = require('./entries.cjs')
const fs = require('node:fs')
const fsp = fs.promises
const path = require('node:path')
const { createHash } = require('node:crypto')
const { gunzipSync } = require('node:zlib')
const { spawn } = require('node:child_process')
const { pipeline } = require('node:stream/promises')

const baseURL = 'https://github.com/Kumiko7/rezelos-port/releases/download/v1.2/'
const hdURL = 'https://github.com/fpqc/rezero-lim-en/releases/download/hd-v1/'
const parts = [
  ['rezelos.7z.001', 1992294400, '8da77da5f8cdf86983bcc44daefbad0cec138b09d146b0e0c12bf2b58299b1f7'],
  ['rezelos.7z.002', 1054105950, '05a990be91ceec598a9cafb40d32a4304839dc50d222891f6480bd8ed4800aa7']
]
const movies = ['ReZERO-LIM-HD-v1.zip', 1598390450, '4014447f2a8438d2b526c8f48c12b0168faff6f36cddd704fad72f35b6d62a24']
const full = ['Rezelos-v1.2-Full.zip', 5124959281, 'bd5dc7fb7a0208541fb12fbc07f6b0e59c17fc40c0339458c5d3c9191e2f13f4']

function inventory(group) {
  const raw = gunzipSync(fs.readFileSync(path.join(__dirname, 'inventory', group + '.tsv.gz')))
  return new Map(raw.toString().trimEnd().split('\n').map(line => {
    const [size, sha, name] = line.split('\t')
    return [name, {size: Number(size), sha}]
  }))
}
const lists = {base: inventory('base'), hd: inventory('hd')}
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

async function checkFolder(root, group, report, signal) {
  const files = [...lists[group]]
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

function installed(dir) {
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
  let groups
  let archives = []
  if (kind === 'folder') {
    const from = detect(source)
    if (!from) throw Error('Choose a game folder containing viewer/public or the public folder itself.')
    groups = Object.keys(entry).filter(g => !current[g] && fs.existsSync(path.join(from, entry[g])))
    const created = new Set()
    for (const g of groups) {
      if (g==='base') {
        await pack.write(pending,lists.base,entries.folder(from,lists.base),report,signal)
        continue
      }
      let done = 0
      const files = [...lists[g].keys()]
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
    groups = groups.filter(g => !current[g])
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
  if (groups.includes('hd')) await checkFolder(root,'hd',report,signal)
  signal?.throwIfAborted()
  if (groups.includes('base')) await fsp.rename(pending,path.join(dir,pack.filename))
  if (groups.includes('hd')) {
    const temp = path.join(dir, 'hd-installing')
    await fsp.rm(temp, {recursive:true, force:true})
    await fsp.mkdir(temp)
    await fsp.rename(path.join(root, 'movie-hd'), path.join(temp, 'movie-hd'))
    await fsp.rename(temp, path.join(dir, names.hd))
  }
  await fsp.rm(stage, {recursive:true, force:true})
  if (!source) for (const [name] of archives) await fsp.unlink(path.join(cache, name))
  return installed(dir)
}
module.exports = {parts,baseURL,hdURL,movies,convert,install, installed, detect, lists, verify, download,
  downloads:[...parts,movies].map(([name])=>name)}
