const fs=require('node:fs')
const path=require('node:path')
const {spawn,execFile}=require('node:child_process')
const {promisify}=require('node:util')

// Both archive types are pinned by whole-file SHA-256 before this is called.
// 7-Zip lists headers in archive order. Use the same selection for -so,
// framing its single sequential extraction by the checked inventory lengths.
// Never trust an unchecked listing or rely on human-readable progress output.
async function* archive(binary,file,split,list,signal) {
  const select=split?['viewer/public/*']:['-x!movie-hd/*','-x!Rezelos-Stories.apk','-x!ReZERO-LIM-Archive.apk','-x!INSTALL.txt']
  const {stdout}=await promisify(execFile)(binary,['l','-slt','-ba','-sccUTF-8',file,...select],
    {windowsHide:true,maxBuffer:48*1024*1024,signal})
  const keys=[], seen=new Set()
  for(const row of stdout.split(/\r?\n\r?\n/)) {
    if(!row.trim() || /^(Attributes = D|Folder = \+)/m.test(row)) continue
    const name=/^Path = (.+)$/m.exec(row)?.[1].replaceAll('\\','/')
    const key=split && name?.startsWith('viewer/public/')?name.slice(14):name
    if(!list.has(key) || seen.has(key) || +/^Size = (\d+)$/m.exec(row)?.[1]!==list.get(key).size)
      throw Error('Invalid archive entry: '+name)
    keys.push(key)
    seen.add(key)
  }
  if(keys.length!==list.size) throw Error('Missing archive entry: '+[...list.keys()].find(k=>!seen.has(k)))
  const process=spawn(binary,['x','-so','-bsp0',file,...select],{windowsHide:true,signal,stdio:['ignore','pipe','ignore']})
  const exit=new Promise(resolve=>{
    process.on('error',resolve)
    process.on('close',code=>resolve(code===0?null:Error('Extraction failed: '+code)))
  })
  const stream=process.stdout[Symbol.asyncIterator]()
  let tail=Buffer.alloc(0)
  async function* read(key) {
    let remaining=list.get(key).size
    while(remaining) {
      if(!tail.length) {
        const part=await stream.next()
        if(part.done) throw Error('Truncated archive: '+key)
        tail=part.value
      }
      const n=Math.min(remaining,tail.length)
      yield tail.subarray(0,n)
      remaining-=n
      tail=tail.subarray(n)
    }
  }
  try {
    for(const key of keys) yield [key,read(key)]
    if(tail.length || !(await stream.next()).done) throw Error('Unexpected archive data')
    const error=await exit
    if(error) throw error
  } finally {
    process.kill()
    process.stdout.destroy()
    await exit
  }
}
async function* folder(root,list) {
  // Keep at most 12 small reads outstanding. Never trust a changed source's
  // length to fit the buffer allocated from the pinned inventory.
  const keys=[...list.keys()]
  for(let i=0;i<keys.length;i+=12) {
    const batch=await Promise.all(keys.slice(i,i+12).map(async key=>{
      const file=path.join(root,key),size=list.get(key).size
      if(size>256*1024) return [key,null]
      const fd=await fs.promises.open(file,'r')
      try {
        const buf=Buffer.alloc(size+1)
        if((await fd.read(buf)).bytesRead!==size) throw Error('Wrong size: '+key)
        return [key,[buf.subarray(0,size)]]
      } finally {await fd.close()}
    }))
    for(const [key,data] of batch)
      yield [key,data || fs.createReadStream(path.join(root,key),{highWaterMark:256*1024})]
  }
}
module.exports={archive,folder}
