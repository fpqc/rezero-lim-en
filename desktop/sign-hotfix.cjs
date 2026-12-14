// From the repository root, after building the viewer: node desktop/sign-hotfix.cjs 1
const fs = require('node:fs')
const path = require('node:path')
const {sign} = require('node:crypto')
const {gzipSync} = require('node:zlib')
const {parse,channel,hash,allowed} = require('./hotfix.cjs')

function build(revision,dist,assets,out,key,publicKey) {
  fs.mkdirSync(out,{recursive:true})
  const target = path.join(out,'manifest.bin')
  if (fs.existsSync(target) && parse(fs.readFileSync(target),publicKey).revision>=revision)
    throw Error('Use a higher revision than the previous manifest')
  const files = []
  function add(root,name) {
    if (!allowed.test(name)) throw Error('Unexpected viewer file: '+name)
    const bytes = fs.readFileSync(path.join(root,name))
    const sha = hash(bytes)
    files.push([name,sha,bytes.length])
    const blob = path.join(out,sha+'.gz')
    if (!fs.existsSync(blob)) fs.writeFileSync(blob,gzipSync(bytes,{level:9}))
  }
  add(dist,'index.html')
  for (const name of fs.readdirSync(path.join(dist,'assets')).sort()) add(dist,'assets/'+name)
  add(assets,'game-captions-en.json')
  add(assets,'asset-packs.json')
  for (const name of fs.readdirSync(path.join(assets,'locale-en'),{recursive:true}).sort()) {
    if (name.endsWith('.json')) add(assets,'locale-en/'+name.replaceAll('\\','/'))
  }
  const body = Buffer.from(JSON.stringify({channel,revision,files}))
  const bytes = Buffer.concat([Buffer.from(sign('sha256',body,key).toString('base64')+'\n'),body])
  parse(bytes,publicKey)
  fs.writeFileSync(target+'.tmp',bytes)
  fs.renameSync(target+'.tmp',target)
  return files
}
if (require.main===module) {
  const revision = Number(process.argv[2])
  if (!Number.isSafeInteger(revision) || revision<1) throw Error('Usage: node desktop/sign-hotfix.cjs REVISION')
  const out = '.release/'+channel
  console.log(new Date().toISOString(),'Signing viewer revision',revision)
  const files = build(revision,'viewer/dist','viewer/public',out,
    fs.readFileSync('.release/private-hotfix/key.pem'))
  console.log(new Date().toISOString(),files.length,'files verified. Local output:',out)
}
module.exports = {build}
