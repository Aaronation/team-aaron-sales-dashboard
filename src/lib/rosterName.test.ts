import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { canonicalRosterName } from './aggregates'
import { coweasySalesperson } from './coweasy'

const ROSTER_FIX =
  'Aaron, Kelvin, and Kenny roster patterns belong in canonicalRosterName. coweasySalesperson should call it after the staff code is removed.'

/** Built in pieces so this file is not itself a second copy of the pattern. */
const ROSTER_MARKERS = [
  '/^aaron(?:' + '\\s+chang)?$/i',
  '/^kelvin(?:' + '\\s+lai)?$/i',
  '/^kenny(?:' + '\\s+ma)?$/i',
]

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sourceFiles(path))
    else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) out.push(path)
  }
  return out
}

describe('one roster spelling', () => {
  it('keeps the Aaron, Kelvin, and Kenny patterns in canonicalRosterName only', () => {
    const srcRoot = join(dirname(fileURLToPath(import.meta.url)), '..')
    const hits = new Set<string>()
    for (const path of sourceFiles(srcRoot)) {
      const source = readFileSync(path, 'utf8')
      if (ROSTER_MARKERS.some((marker) => source.includes(marker))) {
        hits.add(path.slice(srcRoot.length + 1))
      }
    }
    expect([...hits].sort(), ROSTER_FIX).toEqual(['lib/aggregates.ts'])
  })

  it('stores a Coweasy short name with the same spelling the year filter uses', () => {
    expect(coweasySalesperson('S009 Aaron')).toBe(canonicalRosterName('Aaron'))
    expect(coweasySalesperson('S003 Kelvin')).toBe(canonicalRosterName('Kelvin'))
    expect(coweasySalesperson('kenny')).toBe(canonicalRosterName('Kenny'))
    expect(coweasySalesperson('Aaron Chang')).toBe('Aaron Chang')
    expect(coweasySalesperson('S013 exhibition')).toBe('Exhibition')
    expect(coweasySalesperson('S001 Yan')).toBe('Yan')
    expect(canonicalRosterName('Aaron Foo')).toBe('Aaron Foo')
  })
})
