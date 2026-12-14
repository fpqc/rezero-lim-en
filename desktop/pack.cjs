// v1.2 ZIP64 profile shared with Pack.java. Entries fit classic 32-bit fields,
// use UTF-8, signed data descriptors, no extras and a ZIP64 end directory.
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const {crc32,deflateRawSync,inflateRawSync} = require('node:zlib')
const {once} = require('node:events')
const {finished} = require('node:stream/promises')
const filename = 'japanese-v1.2.zip'
const method = key=>key.endsWith('.json') ? 8 : 0
function record(...fields) {
  const buf = Buffer.alloc(fields.reduce((n,[size])=>n+size,0))
  let pos=0
  for (const [size,value] of fields) {
    if (size===8) buf.writeBigUInt64LE(BigInt(value),pos)
    else buf.writeUIntLE(value,pos,size)
    pos+=size
  }
  return buf
}
function end(count,size,start) {
  return record([4,0x06064b50],[8,44],[2,45],[2,45],[8,0],[8,count],[8,count],[8,size],[8,start],
    [4,0x07064b50],[4,0],[8,start+size],[4,1],
    [4,0x06054b50],[4,0],[2,count],[2,count],[4,size],[4,start],[2,0])
}
function open(file,list) {
  const bad=()=>{throw Error('Damaged game pack index: '+file)}
  const fd=fs.openSync(file,'r')
  try {
    const read=(start,n)=>{
      const b=Buffer.alloc(n)
      if(start<0 || fs.readSync(fd,b,0,n,start)!==n) bad()
      return b
    }
    const size=fs.fstatSync(fd).size
    const tail=read(size-98,98)
    const length=tail.readUInt32LE(88), start=tail.readUInt32LE(92)
    if(length>list.size*1024 || start+length+98!==size || !tail.equals(end(list.size,length,start))) bad()
    const cd=read(start,length), entries=new Map()
    let offset=0
    for(let p=0;p<length;) {
      const len=cd.readUInt16LE(p+28), key=cd.toString('utf8',p+46,p+46+len)
      const spec=list.get(key), compressed=cd.readUInt32LE(p+20)
      if(!spec || entries.has(key) || cd.readUInt32LE(p)!==0x02014b50 ||
        cd.readUInt16LE(p+8)!==0x808 || cd.readUInt16LE(p+10)!==method(key) ||
        cd.readUInt32LE(p+24)!==spec.size || cd.readUInt32LE(p+30)!==0 ||
        cd.readUInt32LE(p+42)!==offset || !compressed ||
        (method(key) ? compressed>spec.size+65536 : compressed!==spec.size)) bad()
      offset+=30+len
      entries.set(key,{offset,compressed})
      offset+=compressed+16
      p+=46+len
    }
    if(offset!==start || entries.size!==list.size) bad()
    return {file,entries}
  } finally {fs.closeSync(fd)}
}

async function bytes(pack,key,spec) {
  const {offset,compressed}=pack.entries.get(key)
  const fd=await fs.promises.open(pack.file,'r')
  try {
    const buf=Buffer.alloc(compressed)
    if((await fd.read(buf,0,compressed,offset)).bytesRead!==compressed) throw Error(key)
    const data=method(key)?inflateRawSync(buf,{maxOutputLength:spec.size}):buf
    if(createHash('sha256').update(data).digest('hex')!==spec.sha) throw Error('Corrupt '+key)
    return data
  } finally {await fd.close()}
}

async function space(dir,list) {
  const {bavail,bsize}=await fs.promises.statfs(dir)
  let need=16*1024*1024
  for (const {size} of list.values()) need+=size+512
  if (bavail*bsize<need) throw Error('Allow '+Math.ceil(need/1e8)/10+' GB free to convert game files.')
}

// Each source yields one name and a bounded byte stream. Only JSON (at most
// 1.8 MB in this immutable inventory) is buffered, never media or whole packs.
async function write(file,list,source,report,signal) {
  await space(path.dirname(file),list)
  const out=fs.createWriteStream(file,{flags:'wx',highWaterMark:1024*1024,flush:true})
  const closed=finished(out)
  closed.catch(()=>{})
  const pending=new Set(list.keys()), directory=[]
  let pos=0
  async function emit(buf) {
    if(out.errored) throw out.errored
    if(!out.write(buf)) await once(out,'drain')
    pos+=buf.length
  }
  try {
    for await (const [key,input] of source) {
      signal?.throwIfAborted()
      if (!pending.delete(key)) throw Error('Unexpected or duplicate asset: '+key)
      const spec=list.get(key), name=Buffer.from(key), start=pos
      const common=[[2,20],[2,0x808],[2,method(key)],[2,0],[2,33]]
      await emit(record([4,0x04034b50],...common,[8,0],[4,0],[2,name.length],[2,0]))
      await emit(name)
      const dataStart=pos, digest=createHash('sha256'), json=[]
      let size=0,crc=0
      for await (const chunk of input) {
        signal?.throwIfAborted()
        size+=chunk.length
        if(size>spec.size) throw Error('Wrong size: '+key)
        digest.update(chunk)
        crc=crc32(chunk,crc)
        if(method(key)) json.push(chunk)
        else await emit(chunk)
      }
      if(size!==spec.size || digest.digest('hex')!==spec.sha) throw Error('Size or SHA-256 mismatch: '+key)
      if(method(key)) await emit(deflateRawSync(Buffer.concat(json),{level:3}))
      const stats=[[4,crc],[4,pos-dataStart],[4,size]]
      await emit(record([4,0x08074b50],...stats))
      directory.push(record([4,0x02014b50],[2,45],...common,...stats,[2,name.length],[8,0],[4,0],[4,start]),name)
      if(pending.size%64===0) report('Packing game files',1-pending.size/list.size)
    }
    if(pending.size) throw Error('Missing asset: '+pending.values().next().value)
    const cd=Buffer.concat(directory)
    out.end(Buffer.concat([cd,end(list.size,cd.length,pos)]))
    await closed
    signal?.throwIfAborted()
    open(file,list)
  } finally {
    out.destroy()
    await closed.catch(()=>{})
  }
}
// Sequential, bounded readback before retiring old data. Avoid 55k opens.
async function verify(index,list,report,signal) {
  const stream=fs.createReadStream(index.file,{highWaterMark:1024*1024})
  const chunks=stream[Symbol.asyncIterator]()
  let chunk=Buffer.alloc(0),pos=0,done=0
  async function consume(n,update) {
    while(n>0) {
      if(!chunk.length) {
        const next=await chunks.next()
        if(next.done) throw Error('Truncated game pack')
        chunk=next.value
      }
      const len=Math.min(n,chunk.length)
      if(update) update(chunk.subarray(0,len))
      chunk=chunk.subarray(len)
      n-=len
      pos+=len
    }
  }
  try {
    for(const [key,{offset,compressed}] of index.entries) {
      signal.throwIfAborted()
      const info=list.get(key),digest=createHash('sha256'),parts=[]
      await consume(offset-pos)
      await consume(compressed,buf=>method(key)?parts.push(buf):digest.update(buf))
      if(method(key)) digest.update(inflateRawSync(Buffer.concat(parts),{maxOutputLength:info.size}))
      if(digest.digest('hex')!==info.sha) throw Error('Damaged game pack entry: '+key)
      if(++done%256===0 || done===list.size) report('Verifying game pack',done/list.size)
    }
  } finally {stream.destroy()}
}
module.exports={open,write,bytes,filename,space,verify}
