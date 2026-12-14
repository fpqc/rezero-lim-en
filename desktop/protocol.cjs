const pack = require('./pack.cjs')
const fs = require('node:fs')
const path = require('node:path')
const { Readable } = require('node:stream')
const { createHash } = require('node:crypto')
const { lists, verify } = require('./assets.cjs')

const mime = {
  html:'text/html; charset=utf-8', js:'text/javascript', css:'text/css', json:'application/json',
  fnt:'text/xml', png:'image/png', jpg:'image/jpeg', ogg:'audio/ogg', webm:'video/webm', mp4:'video/mp4'
}
function rangeFor(header, size) {
  if (!header) return {start:0, end:size-1}
  const m = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!m || (!m[1] && !m[2])) return null
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  const end = m[1] && m[2] ? Math.min(size-1, Number(m[2])) : size-1
  return start <= end ? {start,end} : null
}

function handler(web, roots, overlay=new Map()) {
  // Only the viewer's bundled startup script can run inline. PixiJS compiles shaders at runtime.
  const index = path.join(web,'index.html')
  const page = overlay.get('index.html')?.toString() ?? (fs.existsSync(index) ? fs.readFileSync(index,'utf8') : '')
  const inline = page.match(/<script>([^<]+)<\/script>/)?.[1]
  const digest = createHash('sha256').update(inline || '').digest('base64')
  return async req => {
    try {
      const url = new URL(req.url)
      if (url.host !== 'game' || !['GET','HEAD'].includes(req.method)) return new Response(null,{status:403})
      const key = decodeURIComponent(url.pathname.slice(1)) || 'index.html'
      if (/[\\:\0]/.test(key) || key.split('/').some(x => !x || x === '..' || x === '.')) throw Error()
      let file, data, length, offset=0
      if (['setup/index.html','setup/style.css','setup/setup.js','generated/icon.png'].includes(key)) {
        file = path.join(__dirname,key)
      } else if (key === 'index.html' || key.startsWith('assets/') || key.startsWith('locale-en/') || key === 'game-captions-en.json') {
        data = overlay.get(key)
        length = data?.length
        file = path.join(web,key)
        if (!fs.existsSync(file) && path.basename(web) === 'dist') file = path.join(web,'../public',key)
      } else {
        const group = key.startsWith('movie-hd/') ? 'hd' : 'base'
        const info = lists[group].get(key)
        if (!info || !roots[group]) throw Error()
        const root=roots[group]
        if(typeof root==='string') {
          file=path.join(root,key)
          if (key.endsWith('.js')) await verify(file, info.size, info.sha)
        } else {
          try {
            length=info.size
            file=root.file
            if(key.endsWith('.json') || key.endsWith('.js')) data=await pack.bytes(root,key,info)
            else offset=root.entries.get(key).offset
          } catch(e) {
            if (!root.loose) throw e
            file=path.join(root.loose,key)
            await verify(file,info.size,info.sha)
          }
        }
      }
      const size = length ?? (await fs.promises.stat(file)).size
      const range = req.headers.get('range')
      const span = rangeFor(range,size)
      if (!span) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}})
      const {start,end} = span
      const headers = {
        'Content-Type': mime[path.extname(key).slice(1)] || 'application/octet-stream',
        'Content-Length': String(end-start+1), 'Accept-Ranges':'bytes', 'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff',
        'Content-Security-Policy': key.startsWith('setup/') ? "default-src 'self'; object-src 'none'; base-uri 'none'" :
          "default-src 'self'; script-src 'self' 'sha256-" + digest + "' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'none'"
      }
      if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size
      const body = !size || req.method === 'HEAD' ? null : data ? data.subarray(start,end+1) :
        Readable.toWeb(fs.createReadStream(file,{start:start+offset,end:end+offset}))
      return new Response(body, {headers,status:range ? 206 : 200})
    } catch { return new Response(null,{status:404}) }
  }
}
module.exports = {handler, rangeFor}
