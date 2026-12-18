const path = require('node:path')

const APP_HOST = 'dashboard'

/**
 * Map an app://dashboard URL onto a file inside the built dashboard directory.
 * Returns null when the URL is a different origin or would leave that directory.
 */
function resolveDistFile(root, requestUrl) {
  let url
  try {
    url = new URL(requestUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'app:' || url.hostname !== APP_HOST) return null

  const base = path.resolve(root)
  const pathname = url.pathname
  if (pathname.includes('\0') || pathname.includes('\\')) return null
  if (pathname === '' || pathname === '/') return path.join(base, 'index.html')

  const segments = pathname.split('/').filter((segment) => segment.length > 0)
  if (segments.some((segment) => segment === '.' || segment === '..')) return null

  const filePath = path.resolve(base, ...segments)
  if (filePath !== base && !filePath.startsWith(base + path.sep)) return null
  return filePath
}

function contentType(filePath) {
  switch (path.extname(filePath).toLowerCase()) {
    case '.html':
      return 'text/html; charset=utf-8'
    case '.js':
    case '.mjs':
      return 'text/javascript; charset=utf-8'
    case '.css':
      return 'text/css; charset=utf-8'
    case '.json':
    case '.map':
      return 'application/json; charset=utf-8'
    case '.svg':
      return 'image/svg+xml'
    case '.png':
      return 'image/png'
    case '.csv':
      return 'text/csv; charset=utf-8'
    case '.txt':
      return 'text/plain; charset=utf-8'
    case '.woff':
      return 'font/woff'
    case '.woff2':
      return 'font/woff2'
    case '.ico':
      return 'image/x-icon'
    default:
      return 'application/octet-stream'
  }
}

module.exports = {
  APP_HOST,
  contentType,
  resolveDistFile,
}
