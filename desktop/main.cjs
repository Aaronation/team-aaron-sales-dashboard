const { app, BrowserWindow, dialog, nativeImage, nativeTheme, protocol } = require('electron')
const { existsSync, realpathSync, statSync } = require('node:fs')
const { readFile } = require('node:fs/promises')
const path = require('node:path')
const { APP_HOST, contentType, resolveDistFile } = require('./distPath.cjs')

app.setName('Team Aaron Sales Dashboard')

// The dashboard fetches /data/... and stores imports in IndexedDB and localStorage.
// A standard app:// origin keeps those URLs and that storage working in the Mac app.
// The origin stays put across restarts, so the saved working set comes back.
// Chrome and Safari use a different origin, so their saved data is not in this app.

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
])

function dockIconPath() {
  const dark = nativeTheme.shouldUseDarkColors
  const file = dark ? 'sales-dashboard-icon-dark-1024.png' : 'sales-dashboard-icon-day-1024.png'
  if (app.isPackaged) return path.join(process.resourcesPath, file)
  const folder = dark ? 'dark' : 'day'
  return path.join(__dirname, 'icons', folder, file)
}

// The bundle icon stays Saturday's day icon. The Dock follows the Mac appearance
// while the app is running: day icon in light appearance, dark icon in dark appearance.
function applyDockIcon() {
  if (process.platform !== 'darwin' || !app.dock) return
  const iconPath = dockIconPath()
  if (!existsSync(iconPath)) return
  const image = nativeImage.createFromPath(iconPath)
  if (!image.isEmpty()) app.dock.setIcon(image)
}

function distDirectory() {
  if (app.isPackaged) return path.join(process.resourcesPath, 'dist')
  return path.join(app.getAppPath(), 'dist')
}

function text(status, message) {
  return new Response(message, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  })
}

async function serveDashboard(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return text(405, 'Method not allowed')

  let base
  try {
    base = realpathSync(distDirectory())
  } catch {
    return text(404, 'Not found')
  }

  const candidate = resolveDistFile(base, request.url)
  if (!candidate) return text(404, 'Not found')

  let filePath
  try {
    filePath = realpathSync(candidate)
  } catch {
    return text(404, 'Not found')
  }
  if (filePath !== base && !filePath.startsWith(base + path.sep)) return text(404, 'Not found')

  let info
  try {
    info = statSync(filePath)
  } catch {
    return text(404, 'Not found')
  }
  if (!info.isFile()) return text(404, 'Not found')

  const headers = {
    'content-type': contentType(filePath),
    'content-length': String(info.size),
    'cache-control': 'no-cache',
  }
  if (request.method === 'HEAD') return new Response(null, { status: 200, headers })

  const bytes = await readFile(filePath)
  return new Response(new Uint8Array(bytes), { status: 200, headers })
}

function createWindow() {
  const root = distDirectory()
  if (!existsSync(root)) {
    dialog.showErrorBox(
      'Team Aaron Sales Dashboard',
      'The dashboard files are missing. Run npm run build, then open the app again.',
    )
    app.quit()
    return
  }

  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    backgroundColor: '#f3ead8',
    title: 'Team Aaron · Sales Dashboard',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  })

  win.once('ready-to-show', () => {
    win.show()
  })

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event, target) => {
    try {
      const next = new URL(target)
      if (next.protocol === 'app:' && next.hostname === APP_HOST) return
    } catch {
      // Block anything that is not the dashboard origin.
    }
    event.preventDefault()
  })

  void win.loadURL(`app://${APP_HOST}/index.html`)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) {
      createWindow()
      return
    }
    if (win.isMinimized()) win.restore()
    win.focus()
  })

  app.whenReady().then(() => {
    protocol.handle('app', (request) =>
      serveDashboard(request).catch((error) => {
        console.error(error)
        return text(500, 'Could not read the dashboard files.')
      }),
    )
    applyDockIcon()
    nativeTheme.on('updated', applyDockIcon)
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
