const {contextBridge,ipcRenderer} = require('electron')
if (location.href === 'lim://game/setup/index.html') {
  contextBridge.exposeInMainWorld('setup', {
    request: action => ipcRenderer.invoke('setup', action),
    onProgress: fn => ipcRenderer.on('progress', (_event,label,pct) => fn(label,pct))
  })
} else if (location.href === 'lim://game/') {
  contextBridge.exposeInMainWorld('RezelosDesktop', {
    hdUpdate: () => ipcRenderer.sendSync('hd-update'),
    packs: () => ipcRenderer.send('packs'),
    homeReady: () => ipcRenderer.send('home-ready'),
    exitGame: () => ipcRenderer.send('exit-game')
  })
}
