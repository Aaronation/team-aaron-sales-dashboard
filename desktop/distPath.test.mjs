import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { contentType, resolveDistFile } from './distPath.cjs'

const root = path.resolve('/tmp/team-aaron-dist')

describe('resolveDistFile', () => {
  it('serves the dashboard entry and the bundled data files', () => {
    expect(resolveDistFile(root, 'app://dashboard/')).toBe(path.join(root, 'index.html'))
    expect(resolveDistFile(root, 'app://dashboard/index.html')).toBe(path.join(root, 'index.html'))
    expect(resolveDistFile(root, 'app://dashboard/data/sales-line-items.json')).toBe(
      path.join(root, 'data', 'sales-line-items.json'),
    )
    expect(resolveDistFile(root, 'app://dashboard/assets/index-abc.js')).toBe(
      path.join(root, 'assets', 'index-abc.js'),
    )
  })

  it('ignores the query string', () => {
    expect(resolveDistFile(root, 'app://dashboard/data/sample-kingdee-import.csv?v=1')).toBe(
      path.join(root, 'data', 'sample-kingdee-import.csv'),
    )
  })

  it('rejects other origins', () => {
    expect(resolveDistFile(root, 'app://other/index.html')).toBeNull()
    expect(resolveDistFile(root, 'file:///tmp/team-aaron-dist/index.html')).toBeNull()
    expect(resolveDistFile(root, 'not a url')).toBeNull()
  })

  it('keeps parent segments inside the build directory', () => {
    const requests = [
      'app://dashboard/../secret.txt',
      'app://dashboard/data/../../secret.txt',
      'app://dashboard/%2e%2e/secret.txt',
      'app://dashboard/foo/../../../etc/passwd',
    ]
    for (const requestUrl of requests) {
      const resolved = resolveDistFile(root, requestUrl)
      expect(resolved.startsWith(root + path.sep)).toBe(true)
      expect(resolved.includes('..')).toBe(false)
    }
    expect(resolveDistFile(root, 'app://dashboard/../secret.txt')).toBe(path.join(root, 'secret.txt'))
  })
})

describe('contentType', () => {
  it('labels the files the dashboard fetches', () => {
    expect(contentType('index.html')).toBe('text/html; charset=utf-8')
    expect(contentType('assets/index.js')).toBe('text/javascript; charset=utf-8')
    expect(contentType('assets/index.css')).toBe('text/css; charset=utf-8')
    expect(contentType('data/sales-line-items.json')).toBe('application/json; charset=utf-8')
    expect(contentType('data/sample-kingdee-import.csv')).toBe('text/csv; charset=utf-8')
    expect(contentType('favicon.svg')).toBe('image/svg+xml')
  })
})
