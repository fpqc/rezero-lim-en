// Build a disposable, unmodified v1.0 folder using its published installation layout.
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import assets from './assets.cjs'
if(process.env.GITHUB_ACTIONS!=='true') throw Error('Requires disposable runner')
const dir=path.resolve('.release/browser')
fs.mkdirSync(dir)
const log = text=>fs.writeSync(2,new Date().toISOString()+' '+text+'\n')
const pc=['ReZERO-LIM-PC.zip',5466124,'8e91be36b684ff2842c8b115a4a6645b89b929c0721a72294cfe8eb595954f88']
const url='https://github.com/fpqc/rezero-lim-en/releases/download/legacy-v1.0/'
for(const item of [pc,...assets.parts,assets.movies]){
  const [name,size,sha]=item
  const file=path.join(dir,name)
  log('Downloading '+name)
  await assets.download(file,(item===pc?url:item===assets.movies?assets.hdURL:assets.baseURL)+name,size,()=>{})
  await assets.verify(file,size,sha)
  log('Verified '+name)
}
for(const [name,filter,dest] of [[pc[0],'*',dir],[assets.parts[0][0],'viewer/public/*',dir],
  [assets.movies[0],'movie-hd/*',path.join(dir,'viewer/public')]]){
  log('Extracting '+name)
  execFileSync('desktop/generated/tools/7z.exe',['x',path.join(dir,name),filter,'-o'+dest,'-y','-bso0'],{windowsHide:true})
}
log('Browser installation ready')
