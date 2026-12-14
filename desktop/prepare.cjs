const fs = require('node:fs')
const path = require('node:path')
const sharp = require('sharp')
const root = path.resolve(__dirname, '..')
const out = path.join(__dirname, 'generated')
const log = message => fs.writeSync(2, new Date().toISOString() + ' ' + message + '\n')
async function prepare() {
  log('Preparing desktop resources')
  fs.rmSync(out, {recursive:true, force:true})
  fs.mkdirSync(path.join(out, 'tools'), {recursive:true})
  // 26.6.0 ships ARM64 bytes under mac/x64/7zz. Its 7zzc is native x86_64.
  const intelMac = process.platform === 'darwin' && process.arch === 'x64'
  const zip = require('7zip-bin-full')
  const bin = intelMac ? zip.path7zc : zip.path7z
  for (const file of [path.basename(bin), 'License.txt', ...(process.platform === 'win32' ? ['7z.dll'] : [])]) {
    fs.copyFileSync(path.join(path.dirname(bin), file), path.join(out, 'tools', file==='7zzc' ? '7zz' : file))
  }
  const extractor = path.join(out,'tools',process.platform==='win32' ? '7z.exe' : '7zz')
  fs.chmodSync(extractor, 0o755)
  require('node:child_process').execFileSync(extractor,['i'],{timeout:15000})
  fs.writeFileSync(path.join(out,'tools','NOTICE.txt'), 'This application uses 7-Zip (GNU LGPL, see License.txt).\nSource code: https://www.7-zip.org/download.html\n')
  const xml = fs.readFileSync(path.join(root, 'android/res/drawable/icon.xml'), 'utf8')
  const paths = xml.match(/<path .*?\/>/g).map(tag => tag.replaceAll('android:', '')
    .replace('pathData=', 'd=').replace('fillColor=', 'fill=')
    .replace('strokeColor=', 'fill="none" stroke=').replace('strokeWidth=', 'stroke-width='))
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 108 108">' + paths.join('') + '</svg>'
  await sharp(Buffer.from(svg)).png().toFile(path.join(out, 'icon.png'))
  log('Prepared icon and platform extractor')
}
prepare().catch(e => { console.error(e); process.exitCode = 1 })
