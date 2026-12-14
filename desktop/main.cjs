const {app,BrowserWindow,Menu,dialog,ipcMain,protocol,session,screen,shell} = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const {install,installed,detect,convert,configure,needsUpdate} = require('./assets.cjs')
const {handler} = require('./protocol.cjs')
const {keys,parse,storage} = require('./saves.cjs')
const title = 'Re:ZERO Lost in Memories English v1.06'
const home = 'lim://game/'
const setup = home + 'setup/index.html'
const resources = app.isPackaged ? process.resourcesPath : __dirname
const web = app.isPackaged ? path.join(__dirname,'web') : path.join(__dirname,'../viewer/dist')
const binary = path.join(app.isPackaged ? resources : path.join(__dirname,'generated'),
  'tools',process.platform === 'win32' ? '7z.exe' : '7zz')
const profile = app.getPath('userData')
let updates, serve
function loadViewer() {
  updates = app.isPackaged ? require('./hotfix.cjs').create(profile,web) : null
  const overlay=updates?.start()
  const data=overlay?.get('asset-packs.json')
  try { catalog=configure(data ? JSON.parse(data) : undefined) }
  catch(e) { console.warn('Ignoring invalid pack manifest',e.message); catalog=configure() }
  // The protocol handler also pins the inline script hash for this snapshot.
  serve=handler(web,roots,overlay)
}
const {readLocation,remember,destination,moveData,reclaim,oldFiles,finishConversion} = require('./storage.cjs')
const application = path.dirname(app.getPath('exe'))
const localInstall = process.platform==='win32' && app.isPackaged &&
  fs.existsSync(path.join(resources,'local-packs')) ? application : null
let dir, moving = false, launchedPack
const bounds = path.join(profile,'window.json')
const roots = {}
let game, installer, operation, catalog, offered=false
function updateAvailable() { return needsUpdate(roots.hd) }
async function offerRestart() {
  if (!game || game.isDestroyed()) return
  if (installer) {
    installer.once('closed',()=>offerRestart().catch(console.warn))
    return
  }
  const {response}=await dialog.showMessageBox(game,{
    message:'Game updated.',
    detail:'Restart the game to return to the home screen and apply the update. If you wait, it will apply next time you open the app.',
    buttons:['Restart to apply','Wait until later'],defaultId:1,cancelId:1
  })
  if (response!==0 || !game || installer || operation) return
  const oldDigest=catalog.digest
  loadViewer()
  if (catalog.digest!==oldDigest) offered=false
  menu()
  game.webContents.reloadIgnoringCache()
}
async function offerMovies() {
  if (offered || !updateAvailable() || installer || !game) return
  offered=true
  const file=path.join(profile,'deferred-hd')
  if (fs.existsSync(file) && fs.readFileSync(file,'utf8')===catalog.digest) return
  const {response}=await dialog.showMessageBox(game,{buttons:['Update…','Later'],defaultId:1,cancelId:1,
    message:'HD movie update available',
    detail:catalog.id+' · '+(catalog.size/1e9).toFixed(2)+' GB. Keep playing with your installed movies or update now. You can also update later from Game → Update HD movie pack.'})
  if (response===0 && game) openSetup()
  else fs.writeFileSync(file,catalog.digest)
}

app.enableSandbox()
app.setAppUserModelId('org.rezelos.story.desktop')
protocol.registerSchemesAsPrivileged([{scheme:'lim', privileges:{
  standard:true,secure:true,supportFetchAPI:true,stream:true,corsEnabled:true
}}])

function windowFor(options) {
  const win = new BrowserWindow({
    title, backgroundColor:'#241939',icon:path.join(__dirname,'generated/icon.png'),
    webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,
      preload:path.join(__dirname,'preload.cjs')}, ...options
  })
  win.webContents.setWindowOpenHandler(() => ({action:'deny'}))
  win.webContents.on('will-navigate', e => e.preventDefault())
  win.on('page-title-updated', e => e.preventDefault())
  return win
}
function openGame() {
  if (game) return game.focus()
  let state = {}
  try { state = JSON.parse(fs.readFileSync(bounds,'utf8')) } catch {}
  const {width,height} = screen.getPrimaryDisplay().workAreaSize
  game = windowFor({width:Math.min(state.width || 1100,width),height:Math.min(state.height || 860,height),
    minWidth:420,minHeight:480})
  if (state.maximized) game.maximize()
  game.on('close', event => {
    if (operation) {
      event.preventDefault()
      installer.focus()
      return
    }
    const {width,height} = game.getNormalBounds()
    fs.writeFileSync(bounds,JSON.stringify({width,height,maximized:game.isMaximized()}))
  })
  game.on('closed', () => { game = null })
  game.loadURL(home)
  menu()
}

function openSetup(move=false) {
  if (installer) {
    if (!operation && moving!==move) {
      moving = move
      installer.reload()
    }
    return installer.focus()
  }
  if (!move && roots.hd && roots.base && !updateAvailable()) return
  moving = move
  installer = windowFor({width:600,height:760,minWidth:460,minHeight:560,
    parent:game || undefined,modal:!!game})
  if (game) installer.removeMenu()
  else Menu.setApplicationMenu(Menu.buildFromTemplate([...(process.platform==='darwin'?[{role:'appMenu'}]:[]),fileMenu()]))
  installer.on('close', e => {
    if (operation) {
      e.preventDefault()
      operation.abort()
    }
  })
  installer.on('closed', () => { installer = null; moving = false })
  installer.loadURL(setup)
}
function start() {
  if (roots.base) openGame()
  else openSetup()
}
function trusted(event, win, url) {
  return win && event.sender === win.webContents && event.senderFrame === win.webContents.mainFrame &&
    event.senderFrame.url === url
}
ipcMain.on('hd-update',event=>{event.returnValue=!!trusted(event,game,home) && updateAvailable()})
ipcMain.on('packs', event => { if (trusted(event,game,home)) openSetup() })
ipcMain.on('home-ready',event=>{
  if (trusted(event,game,home)) {
    // Download in parallel, but keep the two native prompts separate.
    Promise.all([updates?.ready(),offerMovies().catch(console.warn)])
      .then(([changed])=>changed && offerRestart()).catch(console.warn)
  }
  if(trusted(event,game,home) && roots.base?.file && !operation) {
    launchedPack=roots.base
    menu()
  }
})
ipcMain.on('exit-game', event => {
  if (trusted(event,game,home) && !installer) game.close()
})
ipcMain.handle('setup', async (event, action) => {
  if (!trusted(event,installer,setup)) return
  if (action === 'cancel') return operation?.abort()
  if (operation) return
  const nearby = detect(path.dirname(app.getPath('exe')))
  if (action === 'status') return {hd:!!roots.base,update:updateAvailable(),catalog, nearby:!!nearby,moving,directory:dir}
  if (action==='back' && moving) {
    if (game) installer.close()
    else openSetup()
    return
  }
  if (moving===true) {
    if(action!=='move' && !(action==='browser' && !roots.base)) return
  } else if (moving ? action!==moving : !['download','folder','archive','nearby'].includes(action)) return
  operation = new AbortController()
  let last = 0
  const report = (label,pct) => {
    if (Date.now()-last < 150 && pct !== 1) return
    last = Date.now()
    installer.setProgressBar(pct)
    installer.webContents.send('progress',label,pct)
  }
  try {
    if (moving==='convert' || moving==='cleanup') {
      if (moving==='convert') {
        const next=await convert(dir,report,operation.signal)
        Object.assign(roots,next)
        const warning=await finishConversion(profile,dir,roots.base,report)
        await dialog.showMessageBox(installer,{message:'Conversion complete',detail:warning || 'Verified originals removed. HD movies and saves are unchanged.'})
      } else {
        const loose=roots.base.loose
        if (!loose || launchedPack!==roots.base) throw Error('Restart the game from the pack first.')
        const result=await dialog.showMessageBox(installer,{
          buttons:['Keep files','Remove loose files'],defaultId:0,cancelId:0,
          message:'Remove the old base files from '+loose+'?',
          detail:'Older versions need these files. Keep them if you plan to downgrade. Saves, settings, HD movies and unrelated files stay in place.'
        })
        if(result.response!==1) return {}
        const retained=await reclaim(roots.base,loose,report,operation.signal)
        roots.base.loose=undefined
        await remember(profile,dir,null)
        await dialog.showMessageBox(installer,{message:'Cleanup complete',detail:retained+' modified files kept.'})
      }
      operation=null
      installer.close()
      menu()
      return {}
    }
    if (moving) {
      let browser
      if(action==='browser'){
        const source=await dialog.showOpenDialog(installer,{title:'Choose the old v1.0 game folder',properties:['openDirectory']})
        if(source.canceled) return {}
        browser=detect(source.filePaths[0])
        if(!browser || !fs.existsSync(path.join(browser,'data/index.json'))) throw Error('Choose a v1.0 folder containing viewer/public.')
      }
      const choice = await dialog.showOpenDialog(installer,{
        title:'Choose a parent folder for game data',properties:['openDirectory','createDirectory']
      })
      if (choice.canceled) return {}
      const target = await destination(dir,choice.filePaths[0],application)
      if(browser) await destination(browser,choice.filePaths[0],application)
      const result = await dialog.showMessageBox(installer,{
        buttons:['Cancel','Move Game Data'],defaultId:0,cancelId:0,
        message:'Move game data and future downloads?',
        detail:'From '+(browser||dir)+'\nTo '+target+'\n\nLoose files will be converted. HD movies move separately. Verified originals are removed after the switch. '+(browser?'Export browser saves before moving. Older versions need loose files.':'Saves and settings stay in your profile.')
      })
      if (result.response!==1) return {}
      const warning = await moveData({profile,browser,current:dir,target,signal:operation.signal,report,
        activate:next=>{dir=target; Object.assign(roots,next)}})
      await dialog.showMessageBox(installer,{message:'Game data location updated',detail:dir+(warning?'\n'+warning:'')})
      operation = null
      if (game || roots.base) {
        if(!game) openGame()
        else menu()
        installer.close()
      } else openSetup()
      return {}
    }
    let source
    if (action === 'nearby') {
      if (!nearby) throw Error('Game folder no longer available.')
      source = nearby
      action = 'folder'
    } else if (action !== 'download') {
      const folder = action === 'folder'
      const result = await dialog.showOpenDialog(installer, {
        properties:[folder ? 'openDirectory' : 'openFile'],
        filters:folder ? [] : [{name:'Game archives', extensions:['001','zip']}]
      })
      if (result.canceled) return {}
      source = result.filePaths[0]
    }
    const kind = source ? action : roots.base ? 'hd' : 'base'
    await remember(profile,dir)
    Object.assign(roots,await install(dir,binary,kind,source,report,operation.signal))
    operation = null
    if (game) {
      menu()
      await dialog.showMessageBox(installer,{message:'HD movies installed. Restart the game after saving to enable them.'})
    } else openGame()
    installer.close()
  } catch (e) {
    return {error:operation?.signal.aborted ? (moving==='cleanup'?'Cleanup stopped. The pack remains installed.':moving?'Operation cancelled. Original files kept.':'Installation cancelled. Retry to resume downloads.') : e.message}
  }
  finally {
    operation = null
    if (installer) installer.setProgressBar(-1)
  }
})

async function saves(importing) {
  const wc = game.webContents
  const run = values => wc.executeJavaScript('(' + storage.toString() + ')(' + JSON.stringify(keys) + ',' + JSON.stringify(values) + ')')
  try {
    if (!importing) {
      const out = await dialog.showSaveDialog(game,{defaultPath:'ReZERO-saves.json'})
      if (!out.canceled) fs.writeFileSync(out.filePath,await run(null))
      return
    }
    const result = await dialog.showOpenDialog(game,{filters:[{name:'Save backup',extensions:['json']}]})
    if (result.canceled) return
    const file = result.filePaths[0]
    if (fs.statSync(file).size > 32 * 1024 * 1024) throw Error('Backup is too large.')
    const values = parse(fs.readFileSync(file,'utf8'))
    const backup = path.join(profile,'before-import-' + Date.now() + '.json')
    const choice = await dialog.showMessageBox(game,{buttons:['Cancel','Import'],defaultId:0,cancelId:0,
      message:'Replace all saves, progress and settings and restart?',
      detail:'Your current data will be backed up to ' + backup})
    if (choice.response !== 1) return
    fs.writeFileSync(backup,await run(null),{flag:'wx'})
    await run(values)
    wc.reload()
  } catch (e) { dialog.showErrorBox('Save transfer failed', e.message) }
}

function fileMenu() {
  return {label:'File',submenu:[
    {label:'Convert installed assets…',enabled:typeof roots.base==='string',click:()=>openSetup('convert')},
    ...(roots.base?.loose && launchedPack===roots.base ? [{label:'Finish cleanup…',click:()=>openSetup('cleanup')}] : []),
    {label:'Move Game Data…',click:()=>openSetup(true)},
    {label:'Show Game Data',click:()=>shell.openPath(dir).then(error=>{
      if (error) dialog.showMessageBox(installer || game,{message:'Game data folder',detail:dir})
    })},
    {label:'Show Saves and Settings',click:()=>shell.openPath(profile)},
    {type:'separator'},{role:'quit'}
  ]}
}
function menu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{role:'appMenu'}] : []),
    fileMenu(),
    {label:'Game',submenu:[
      {label:updateAvailable()?'Update HD movie pack…':'HD movie pack…',enabled:!roots.hd || updateAvailable(),click:()=>openSetup()},
      {label:'Import saves…',click:()=>saves(true)},
      {label:'Export saves…',click:()=>saves(false)},
      {label:'Get browser export page…',click:async () => {
        const out = await dialog.showSaveDialog(game,{defaultPath:'export-saves.html',
          title:'Save in your old game’s viewer/dist folder, then visit /export-saves.html there'})
        if (!out.canceled) fs.copyFileSync(path.join(resources,'export-saves.html'),out.filePath)
      }}
    ]},
    {label:'Window',submenu:[{role:'togglefullscreen',accelerator:'F11'},{role:'minimize'},{role:'close'}]}
  ]))
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => {
    const win = installer || game
    if (win?.isMinimized()) win.restore()
    win?.focus()
  })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_wc,_permission,cb) => cb(false))
    session.defaultSession.setPermissionCheckHandler(() => false)
    dir = readLocation(profile,localInstall)
    loadViewer()
    Object.assign(roots,installed(dir))
    if(roots.base?.file && !roots.base.loose) roots.base.loose=oldFiles(profile)
    protocol.handle('lim',request=>serve(request))
    Menu.setApplicationMenu(null)
    start()
  }).catch(e=>{dialog.showErrorBox('Could not open game data',e.message);app.quit()})
}
