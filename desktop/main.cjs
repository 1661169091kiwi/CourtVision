const { app, BrowserWindow, net, protocol, session } = require('electron')
const { join, resolve, sep } = require('node:path')
const { pathToFileURL } = require('node:url')

const home = 'court://local/'
const assets = app.isPackaged ? join(__dirname, 'public') : resolve(__dirname, '../public')
protocol.registerSchemesAsPrivileged([{
  scheme: 'court',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
}])

app.whenReady().then(async () => {
  // A stable, local origin keeps IndexedDB across upgrades without opening a port.
  protocol.handle('court', request => {
    const url = new URL(request.url)
    const name = url.pathname === '/' ? '/index.html' : url.pathname
    const file = resolve(assets, '.' + name)
    if (request.method !== 'GET' || url.host !== 'local' || !file.startsWith(assets + sep) ||
        !/^\/[\w./-]+$/.test(name)) return new Response(null, { status: 404 })
    return net.fetch(pathToFileURL(file).href)
  })
  const local = url => url?.startsWith(home)
  const ses = session.defaultSession
  ses.setPermissionCheckHandler((contents, permission, origin, details) =>
    local(contents?.getURL()) && permission === 'media' && details.mediaType === 'video')
  ses.setPermissionRequestHandler((contents, permission, callback, details) =>
    callback(local(contents?.getURL()) && permission === 'media' &&
      details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'video'))
  const win = new BrowserWindow({
    title: 'CourtVision · 智慧球场', width: 1280, height: 860, minWidth: 720, minHeight: 560,
    backgroundColor: '#f2f3f7', icon: join(__dirname, 'court.ico'),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  win.setMenu(null)
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, url) => {
    if (!local(url)) event.preventDefault()
  })
  await win.loadURL(home)
}).catch(error => {
  console.error(error)
  app.exit(1)
})
app.on('window-all-closed', () => app.quit())
