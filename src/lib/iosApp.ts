export type IosLayout = 'front' | 'inner-portrait' | 'inner-land' | 'split-left' | 'split-right'

export type IosChromeState = {
  layout: IosLayout
  searchOpen: boolean
  importOpen: boolean
}

declare global {
  interface Window {
    __TEAM_AARON_IOS__?: boolean
    teamAaron?: TeamAaronBridge
    webkit?: {
      messageHandlers?: {
        teamAaron?: { postMessage: (body: unknown) => void }
      }
    }
  }
}

export type TeamAaronBridge = {
  setGrain: (grain: string) => void
  setSalesperson: (name: string) => void
  setDepartment: (name: string) => void
  setQuery: (query: string) => void
  setWeek: (weekKey: string) => void
  openSearch: () => void
  closeSearch: () => void
  openImport: () => void
  closeImport: () => void
  resetToSeed: () => void
  searchInvoices: (query: string) => string
  searchDashboard: (query: string) => string
  deleteInvoice: (invoice: string) => void
  snapshot: () => string
}

export function isIosApp(): boolean {
  return typeof window !== 'undefined' && window.__TEAM_AARON_IOS__ === true
}

export function iosLayoutClass(layout: IosLayout): string {
  switch (layout) {
    case 'front':
    case 'split-left':
    case 'split-right':
      return 'shell--compact'
    case 'inner-portrait':
    case 'inner-land':
      return 'shell--wide'
    default: {
      const neverLayout: never = layout
      return neverLayout
    }
  }
}

export function iosBarSide(layout: IosLayout): 'left' | 'right' {
  switch (layout) {
    case 'split-left':
      return 'left'
    case 'front':
    case 'inner-portrait':
    case 'inner-land':
    case 'split-right':
      return 'right'
    default: {
      const neverLayout: never = layout
      return neverLayout
    }
  }
}

/** Month Top customers uses the shorter name column on the front screen and both Split View halves. */
export function iosCompactMonthCustomers(layout: IosLayout): boolean {
  switch (layout) {
    case 'front':
    case 'split-left':
    case 'split-right':
      return true
    case 'inner-portrait':
    case 'inner-land':
      return false
    default: {
      const neverLayout: never = layout
      return neverLayout
    }
  }
}

export function readIosLayout(): IosLayout {
  const raw = document.documentElement.dataset.iosLayout
  switch (raw) {
    case 'front':
    case 'inner-portrait':
    case 'inner-land':
    case 'split-left':
    case 'split-right':
      return raw
    default:
      return 'front'
  }
}

export function postIosMessage(body: unknown): void {
  window.webkit?.messageHandlers?.teamAaron?.postMessage(body)
}
