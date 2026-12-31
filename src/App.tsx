import { useEffect, useMemo, useRef, useState } from 'react'
import { Charts } from './components/Charts'
import { FilterBar } from './components/FilterBar'
import { ForecastPanel } from './components/ForecastPanel'
import { ImportPanel } from './components/ImportPanel'
import { IosPreviewRail } from './components/IosPreviewRail'
import { ReviewWeekPopup } from './components/ReviewWeekPopup'
import { KpiRow } from './components/KpiRow'
import { LineTable } from './components/LineTable'
import { MonthlySales } from './components/MonthlySales'
import { RepBoard } from './components/RepBoard'
import { CustomerYearField } from './components/CustomerYearField'
import { ViewSwitch } from './components/ViewSwitch'
import { YearReview } from './components/YearReview'
import {
  currentSalespeople,
  dailyTrend,
  filterIgnoringWeek,
  filterItems,
  asp,
  selectReviewLines,
  formatMonthLabel,
  groupBy,
  formatRangeLabel,
  groupByWithPrior,
  hongKongToday,
  invoiceCountsBy,
  isoWeekKey,
  listWeekKeys,
  monthKeyFromDate,
  monthlyTotals,
  pctDelta,
  repMonthAchievements,
  resolveReviewMonth,
  reviewMonthPinForWeek,
  samePeriodLastMonth,
  sellOutShares,
  shortName,
  straddlingWeekMonths,
  sumQty,
  sumRevenue,
  teamTargetForMonth,
  uniqueCustomers,
  uniqueInvoices,
  uniqueSorted,
  displayCustomer,
  formatCompactMoney,
  reviewWindow,
  sameSalesperson,
  weekLabel,
  type ReviewMonthPin,
} from './lib/aggregates'
import { customerWorkingDayMom, followUpAccounts, modelRepStacks, monthDailyComparison } from './lib/chartSeries'
import { alignCoweasyDepartment } from './lib/coweasy'
import {
  coweasySourceNote,
  initialReviewGrain,
  REVIEW_GRAINS,
  type ReviewGrain,
  yearIsInFile,
  yearStretch,
  yearCustomerLines,
  yearCustomerOptions,
  customerMatchesQuery,
  yearMonthSeries,
  yearSummaryFor,
  yearToDateInvoiceCount,
  yearTotals,
} from './lib/yearView'
import { forecastScopeNote, reviewTarget, workingDayForecast } from './lib/forecast'
import { mtdWorkingDays } from './lib/hkHolidays'
import { initialFilters, reconcileFilters } from './lib/filters'
import { ALL_REPS_SKU_BAR, customerBarColor } from './lib/palette'
import { deleteInvoiceLines, describeInvoiceDelete, invoiceDeleteMatches } from './lib/deleteInvoice'
import { invoiceSearchAmount, invoiceSearchRows } from './lib/invoiceSearch'
import {
  iosBarSide,
  iosCompactMonthCustomers,
  iosLayoutClass,
  isIosApp,
  postIosMessage,
  readIosLayout,
  type IosLayout,
} from './lib/iosApp'
import { mergeImportedItems, type ImportMode } from './lib/ingest'
import type { IosImportResult } from './lib/iosImportFlow'
import { isDuoCalendarWeek } from './lib/reviewWeekPicker'
import { canonicalizeCustomers } from './lib/partnerAliases'
import { readImportFile, type LoadedImport } from './lib/readImportFile'
import { reviewSurface } from './lib/reviewSurface'
import type { Filters, LineItem, SalesPayload } from './lib/types'
import {
  browserWorkingSetStore,
  loadDashboard,
  resetDashboard,
  saveFilters,
  saveImport,
} from './lib/workingSet'
import './App.css'

const workingSetStore = browserWorkingSetStore()
const NO_LINES: LineItem[] = []

async function fetchSeed(kind: 'data' | 'seed' = 'data'): Promise<SalesPayload> {
  const response = await fetch('/data/sales-line-items.json')
  if (!response.ok) {
    const label = kind === 'seed' ? 'seed data' : 'data'
    throw new Error(`Failed to load ${label} (${response.status})`)
  }
  return (await response.json()) as SalesPayload
}

function monthlyScopeNote(filters: Filters): string {
  const parts: string[] = []
  if (filters.salesperson !== 'all') parts.push(shortName(filters.salesperson))
  if (filters.department !== 'all') parts.push(filters.department)
  const query = filters.query.trim()
  if (query) parts.push(`search “${query}”`)
  const scope = parts.length ? `Narrowed to ${parts.join(' · ')}.` : 'All reps and departments.'
  return `${scope} Month totals ignore the review week. The sell-out pie keeps every rep.`
}

function dateSpan(items: LineItem[]): string | null {
  const dates = items.map((row) => row.date).filter((date): date is string => Boolean(date)).sort()
  if (dates.length === 0) return null
  if (dates[0] === dates[dates.length - 1]) return dates[0]
  return `${dates[0]} → ${dates[dates.length - 1]}`
}

function describeImport(
  loaded: LoadedImport,
  mode: ImportMode,
  integrated: { added: number; replaced: number; lineItems: LineItem[] },
): string {
  const span = dateSpan(loaded.lineItems)
  const spanText = span ? ` (${span})` : ''
  const base =
    mode === 'replace'
      ? `Replaced dashboard data with ${loaded.lineItems.length.toLocaleString()} rows from ${loaded.label}${spanText}.`
      : `Merged ${loaded.label}${spanText}: ${integrated.added.toLocaleString()} added, ${integrated.replaced.toLocaleString()} updated. ${integrated.lineItems.length.toLocaleString()} rows now.`
  const extra = loaded.warnings.slice(0, 2).join(' ')
  return extra ? `${base} ${extra}` : base
}

export default function App() {
  const [payload, setPayload] = useState<SalesPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState<Filters | null>(null)
  const [grain, setGrain] = useState<ReviewGrain>(initialReviewGrain)
  const [yearCustomer, setYearCustomer] = useState<string | null>(null)
  const [monthPin, setMonthPin] = useState<ReviewMonthPin | null>(null)
  const [importing, setImporting] = useState(false)
  const [importNote, setImportNote] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const importingRef = useRef(false)
  const persistedRef = useRef(false)
  const ios = isIosApp()
  const [iosLayout, setIosLayout] = useState<IosLayout>(() => (ios ? readIosLayout() : 'front'))
  const [searchOpen, setSearchOpen] = useState(false)
  const [yearSearchQuery, setYearSearchQuery] = useState('')
  const [importOpen, setImportOpen] = useState(false)
  const [weekPickerOpen, setWeekPickerOpen] = useState(false)
  const iosPreview = typeof document !== 'undefined' && document.documentElement.dataset.iosPreview === '1'
  const bridgeRef = useRef({
    filters,
    payload,
    canonicalLines: [] as LineItem[],
    grain,
    salespeople: [] as string[],
    departments: [] as string[],
    weeks: [] as string[],
  })

  useEffect(() => {
    let cancelled = false
    loadDashboard(workingSetStore, () => fetchSeed(), ios ? isDuoCalendarWeek : undefined)
      .then((loaded) => {
        if (cancelled) return
        persistedRef.current = loaded.source === 'saved'
        setSaved(loaded.source === 'saved')
        setPayload(loaded.payload)
        setFilters(loaded.filters)
        setImportNote(loaded.note)
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message)
      })
    return () => {
      cancelled = true
    }
  }, [ios])

  function keepMonthPin(nextWeek: string) {
    setMonthPin((pin) =>
      filters && nextWeek === filters.weekKey ? reviewMonthPinForWeek(pin, nextWeek) : null,
    )
  }

  function handleFilters(next: Filters) {
    keepMonthPin(next.weekKey)
    setFilters(next)
    if (!persistedRef.current) return
    try {
      saveFilters(workingSetStore, next)
    } catch {
      // The imported lines stay saved. This filter change may reset on refresh.
    }
  }

  function selectReviewMonth(monthKey: string) {
    if (!filters) return
    const months = straddlingWeekMonths(filters.weekKey)
    if (!months || (monthKey !== months[0] && monthKey !== months[1])) return
    setMonthPin({ weekKey: filters.weekKey, monthKey })
  }

  const canonicalLines = useMemo(
    () => (payload ? canonicalizeCustomers(payload.lineItems) : []),
    [payload],
  )
  const weeks = useMemo(() => listWeekKeys(canonicalLines), [canonicalLines])
  const salespeople = useMemo(() => currentSalespeople(canonicalLines), [canonicalLines])
  const departments = useMemo(
    () => uniqueSorted(canonicalLines.map((row) => row.department)),
    [canonicalLines],
  )
  const dateExtent = useMemo(() => {
    let from: string | null = null
    let to: string | null = null
    for (const row of canonicalLines) {
      if (!row.date) continue
      if (from == null || row.date < from) from = row.date
      if (to == null || row.date > to) to = row.date
    }
    return { from, to }
  }, [canonicalLines])
  const invoiceCount = useMemo(() => uniqueInvoices(canonicalLines), [canonicalLines])

  useEffect(() => {
    bridgeRef.current = {
      filters,
      payload,
      canonicalLines,
      grain,
      salespeople,
      departments,
      weeks,
    }
  }, [canonicalLines, departments, filters, grain, payload, salespeople, weeks])

  const todayIso = hongKongToday()
  const reviewMonth = filters ? resolveReviewMonth(filters.weekKey, todayIso, monthPin) : null
  const reviewMonths = filters ? straddlingWeekMonths(filters.weekKey) : null
  const review =
    filters && reviewMonth && filters.weekKey !== 'all' ? reviewWindow(filters.weekKey, reviewMonth) : null
  const selectedRange = review?.range ?? null
  const priorStart = selectedRange ? samePeriodLastMonth(selectedRange).start : null
  const priorEnd = selectedRange ? samePeriodLastMonth(selectedRange).end : null
  const throughDate = review?.throughDate ?? null
  const surface = reviewSurface(grain)
  const showPeriod = surface.scorecard
  const showWeekDetail = surface.weekDetail
  const showMonth = surface.monthly
  const showYear = surface.year
  const workingDays = useMemo(
    () =>
      reviewMonth && throughDate
        ? mtdWorkingDays(reviewMonth, throughDate, canonicalLines.map((row) => row.date))
        : { elapsed: 0, total: 0, holidaysLoaded: false, through: null },
    [canonicalLines, reviewMonth, throughDate],
  )

  const slice = useMemo(() => {
    if (!showPeriod || !payload || !filters) return null
    return selectReviewLines(canonicalLines, filters, priorStart, priorEnd, reviewMonth, throughDate)
  }, [canonicalLines, filters, payload, priorEnd, priorStart, reviewMonth, showPeriod, throughDate])
  const thisWeek = slice?.thisWeek ?? NO_LINES
  const priorPeriod = slice?.priorPeriod ?? NO_LINES
  const mtd = slice?.mtd ?? NO_LINES
  const monthScoped = slice?.monthScoped ?? NO_LINES
  const priorMtdRevenue = useMemo(() => {
    if (!throughDate || !filters) return 0
    const priorThrough = samePeriodLastMonth({ start: throughDate, end: throughDate }).end
    const priorMonth = monthKeyFromDate(priorThrough)
    if (!priorMonth) return 0
    return sumRevenue(
      filterIgnoringWeek(canonicalLines, filters).filter((row) => {
        if (!row.date) return false
        return monthKeyFromDate(row.date) === priorMonth && row.date <= priorThrough
      }),
    )
  }, [canonicalLines, filters, throughDate])

  const bySp = useMemo(
    () => (showWeekDetail ? groupByWithPrior(thisWeek, priorPeriod, (r) => r.salesperson) : []),
    [priorPeriod, showWeekDetail, thisWeek],
  )
  const byCust = useMemo(
    () => (showWeekDetail ? groupByWithPrior(thisWeek, priorPeriod, (r) => r.customer) : []),
    [priorPeriod, showWeekDetail, thisWeek],
  )
  const bySku = useMemo(
    () => (showWeekDetail ? groupByWithPrior(thisWeek, priorPeriod, (r) => r.productModel || r.sku) : []),
    [priorPeriod, showWeekDetail, thisWeek],
  )
  const daily = useMemo(() => (showWeekDetail ? dailyTrend(thisWeek) : []), [showWeekDetail, thisWeek])

  const months = useMemo(
    () => (showPeriod ? monthlyTotals(monthScoped) : []),
    [monthScoped, showPeriod],
  )

  const shareMonthKey = review?.monthKey ?? null
  const dayComparison = useMemo(
    () => (showMonth && shareMonthKey ? monthDailyComparison(monthScoped, shareMonthKey) : null),
    [monthScoped, shareMonthKey, showMonth],
  )
  const customerMom = useMemo(
    () =>
      showMonth && shareMonthKey && throughDate
        ? customerWorkingDayMom(monthScoped, shareMonthKey, throughDate)
        : null,
    [monthScoped, shareMonthKey, showMonth, throughDate],
  )
  const followUp = useMemo(
    () =>
      showMonth && filters && shareMonthKey && throughDate
        ? followUpAccounts(monthScoped, shareMonthKey, throughDate, filters.salesperson)
        : null,
    [filters, monthScoped, shareMonthKey, showMonth, throughDate],
  )
  const modelStacks = useMemo(
    () =>
      showMonth && shareMonthKey && throughDate
        ? modelRepStacks(monthScoped, shareMonthKey, throughDate)
        : { series: [], bars: [] },
    [monthScoped, shareMonthKey, showMonth, throughDate],
  )
  const weekInvoices = useMemo(
    () => (showWeekDetail ? invoiceCountsBy(thisWeek, (row) => row.salesperson) : new Map<string, number>()),
    [showWeekDetail, thisWeek],
  )
  const teamLines = useMemo(() => {
    if (slice) return slice.teamLines
    if (!showYear || !payload || !filters) return []
    return filterIgnoringWeek(canonicalLines, {
      weekKey: filters.weekKey,
      salesperson: 'all',
      department: filters.department,
      query: filters.query,
    })
  }, [canonicalLines, filters, payload, showYear, slice])
  const shareRows = useMemo(() => {
    if (!showPeriod) return []
    if (!shareMonthKey) return teamLines
    return teamLines.filter((row) => row.date != null && monthKeyFromDate(row.date) === shareMonthKey)
  }, [shareMonthKey, showPeriod, teamLines])
  const shares = useMemo(() => (showPeriod ? sellOutShares(shareRows) : []), [shareRows, showPeriod])
  const repRows = useMemo(
    () => (showMonth ? repMonthAchievements(teamLines) : []),
    [showMonth, teamLines],
  )
  const mtdByRep = useMemo(
    () =>
      showMonth
        ? new Map(groupBy(mtd, (row) => row.salesperson || 'Unassigned').map((row) => [row.name, row.asp]))
        : new Map<string, number | null>(),
    [mtd, showMonth],
  )

  const throughKey = throughDate ?? ''
  const yearSummary = useMemo(() => {
    if (!showYear || !throughKey || !filters) return null
    const stretch = yearStretch(throughKey)
    const scoped =
      filters.salesperson === 'all'
        ? teamLines
        : teamLines.filter((row) => sameSalesperson(row.salesperson, filters.salesperson))
    const summary = yearSummaryFor(scoped, stretch, filters.salesperson)
    const options = yearCustomerOptions(teamLines, stretch)
    if (!yearCustomer) return { ...summary, options, picked: null, customerTotals: null, customerMonths: null }
    const lines = yearCustomerLines(teamLines, yearCustomer)
    return {
      ...summary,
      options,
      picked: yearCustomer,
      customerTotals: yearTotals(lines, stretch),
      customerMonths: yearMonthSeries(lines, stretch),
    }
  }, [filters, showYear, teamLines, throughKey, yearCustomer])
  const yearInvoiceCount = useMemo(() => {
    if (!showYear || !throughDate || !filters) return null
    const yearWindow = yearStretch(throughDate)
    const base = yearCustomer
      ? yearCustomerLines(teamLines, yearCustomer)
      : filters.salesperson === 'all'
        ? teamLines
        : teamLines.filter((row) => sameSalesperson(row.salesperson, filters.salesperson))
    return yearToDateInvoiceCount(base, yearWindow)
  }, [filters, showYear, teamLines, throughDate, yearCustomer])
  const priorYearInFile = useMemo(
    () => (showYear && throughKey ? yearIsInFile(canonicalLines, yearStretch(throughKey).priorYear) : false),
    [canonicalLines, showYear, throughKey],
  )
  const sourceNote = useMemo(
    () => (showYear ? coweasySourceNote(canonicalLines) : ''),
    [canonicalLines, showYear],
  )

  async function handleImport(file: File, mode: ImportMode): Promise<IosImportResult> {
    if (!payload || importingRef.current) return { status: 'failed' }
    importingRef.current = true
    setImporting(true)
    setImportError(null)
    try {
      const loaded = await readImportFile(file)
      const imported = alignCoweasyDepartment(
        loaded.lineItems,
        payload.lineItems.map((row) => row.department),
      )
      const integrated = mergeImportedItems(payload.lineItems, imported, mode)
      const generatedFrom =
        mode === 'replace'
          ? [`import:${loaded.label}`]
          : [...payload.meta.generatedFrom, `import:${loaded.label}`]
      const next: SalesPayload = {
        ...payload,
        meta: {
          ...payload.meta,
          generatedFrom,
          mergedRows: integrated.lineItems.length,
        },
        lineItems: integrated.lineItems,
      }
      const note = describeImport(loaded, mode, integrated)
      const reconciled = reconcileFilters(
        filters ?? initialFilters(next.lineItems),
        next.lineItems,
        ios ? isDuoCalendarWeek : undefined,
      )
      try {
        await saveImport(workingSetStore, next, reconciled, note)
        persistedRef.current = true
        setSaved(true)
      } catch {
        setImportError('This browser could not save the latest import.')
      }
      setPayload(next)
      keepMonthPin(reconciled.weekKey)
      setFilters(reconciled)
      if (!ios) setImportNote(note)
      if (mode === 'replace') return { status: 'replaced' }
      return {
        status: 'merged',
        added: integrated.added,
        updated: integrated.replaced,
        total: integrated.lineItems.length,
      }
    } catch (err) {
      setImportError(err instanceof Error && err.message ? err.message : 'Import failed.')
      return { status: 'failed' }
    } finally {
      importingRef.current = false
      setImporting(false)
    }
  }

  async function handleLoadSample(mode: ImportMode) {
    const response = await fetch('/data/sample-kingdee-import.csv')
    if (!response.ok) {
      setImportError('Sample export is missing.')
      return
    }
    const blob = await response.blob()
    await handleImport(new File([blob], 'sample-kingdee-import.csv', { type: 'text/csv' }), mode)
  }

  async function handleReset() {
    if (importingRef.current) return
    importingRef.current = true
    setImporting(true)
    setImportError(null)
    try {
      const restored = await resetDashboard(workingSetStore, () => fetchSeed('seed'))
      persistedRef.current = false
      setSaved(false)
      setPayload(restored.payload)
      keepMonthPin(restored.filters.weekKey)
      setFilters(restored.filters)
      setImportNote(restored.note)
    } catch (err) {
      setImportError(err instanceof Error && err.message ? err.message : 'Could not restore seed data.')
    } finally {
      importingRef.current = false
      setImporting(false)
    }
  }

  async function handleDeleteInvoice(invoice: string) {
    if (!payload || importingRef.current) return
    importingRef.current = true
    setImporting(true)
    setImportError(null)
    try {
      const deleted = deleteInvoiceLines(payload.lineItems, invoice)
      if (deleted.removed === 0) {
        setImportError(`Invoice ${invoice} is not in the working set.`)
        return
      }
      const next: SalesPayload = {
        ...payload,
        meta: {
          ...payload.meta,
          generatedFrom: [...payload.meta.generatedFrom, `delete:${invoice}`],
          mergedRows: deleted.lineItems.length,
        },
        lineItems: deleted.lineItems,
      }
      const note = describeInvoiceDelete(invoice, deleted.removed, deleted.lineItems.length)
      const reconciled = reconcileFilters(
        filters ?? initialFilters(next.lineItems),
        next.lineItems,
        ios ? isDuoCalendarWeek : undefined,
      )
      try {
        await saveImport(workingSetStore, next, reconciled, note)
        persistedRef.current = true
        setSaved(true)
      } catch {
        setImportError('This browser could not save the invoice deletion.')
      }
      setPayload(next)
      keepMonthPin(reconciled.weekKey)
      setFilters(reconciled)
      setImportNote(note)
    } finally {
      importingRef.current = false
      setImporting(false)
    }
  }

  const handlersRef = useRef({ handleFilters, handleReset, handleDeleteInvoice })
  useEffect(() => {
    handlersRef.current = { handleFilters, handleReset, handleDeleteInvoice }
  })

  useEffect(() => {
    if (!ios) return
    document.documentElement.classList.add('ios-app')
    function onLayout(event: Event) {
      const detail = (event as CustomEvent<{ layout?: IosLayout }>).detail
      if (detail?.layout) setIosLayout(detail.layout)
    }
    window.addEventListener('team-aaron-layout', onLayout)
    window.teamAaron = {
      setGrain(next) {
        if ((REVIEW_GRAINS as readonly string[]).includes(next)) {
          setGrain(next as ReviewGrain)
          setSearchOpen(false)
          setYearSearchQuery('')
        }
      },
      setSalesperson(name) {
        const current = bridgeRef.current.filters
        if (!current) return
        handlersRef.current.handleFilters({ ...current, salesperson: name })
      },
      setDepartment(name) {
        const current = bridgeRef.current.filters
        if (!current) return
        handlersRef.current.handleFilters({ ...current, department: name })
      },
      setQuery(query) {
        const current = bridgeRef.current.filters
        if (!current) return
        handlersRef.current.handleFilters({ ...current, query })
      },
      setWeek(weekKey) {
        const current = bridgeRef.current.filters
        if (!current) return
        handlersRef.current.handleFilters({ ...current, weekKey })
      },
      openSearch() {
        setSearchOpen(true)
        setYearSearchQuery('')
        const current = bridgeRef.current.filters
        if (current?.query) handlersRef.current.handleFilters({ ...current, query: '' })
      },
      closeSearch() {
        setSearchOpen(false)
        setYearSearchQuery('')
        const current = bridgeRef.current.filters
        if (current) handlersRef.current.handleFilters({ ...current, query: '' })
      },
      openImport() {
        setWeekPickerOpen(false)
        setImportOpen(true)
      },
      closeImport() {
        setImportOpen(false)
      },
      resetToSeed() {
        void handlersRef.current.handleReset()
      },
      searchInvoices(query) {
        const items = bridgeRef.current.payload?.lineItems ?? []
        return JSON.stringify(invoiceDeleteMatches(items, query))
      },
      searchDashboard(query) {
        const current = bridgeRef.current
        if (!current.filters) return '[]'
        const next = { ...current.filters, query }
        handlersRef.current.handleFilters(next)
        const lines = filterItems(current.canonicalLines, next)
        return JSON.stringify(invoiceSearchRows(lines))
      },
      deleteInvoice(invoice) {
        void handlersRef.current.handleDeleteInvoice(invoice)
      },
      snapshot() {
        const current = bridgeRef.current
        return JSON.stringify({
          grain: current.grain,
          salesperson: current.filters?.salesperson ?? 'all',
          department: current.filters?.department ?? 'all',
          query: current.filters?.query ?? '',
          weekKey: current.filters?.weekKey ?? '',
          weeks: current.weeks,
          salespeople: current.salespeople,
          salespersonLabels: Object.fromEntries(
            current.salespeople.map((name) => [name, shortName(name)]),
          ),
          departments: current.departments,
        })
      },
    }
    postIosMessage({ type: 'ready' })
    return () => {
      window.removeEventListener('team-aaron-layout', onLayout)
    }
  }, [ios])

  useEffect(() => {
    if (!ios || !filters) return
    postIosMessage({
      type: 'state',
      grain,
      salesperson: filters.salesperson,
      department: filters.department,
      query: filters.query,
      weekKey: filters.weekKey,
      weeks,
      salespeople,
      departments,
    })
  }, [departments, filters, grain, ios, salespeople, weeks])

  useEffect(() => {
    if (!ios || !importNote) return
    const timer = window.setTimeout(() => setImportNote(null), 6000)
    return () => window.clearTimeout(timer)
  }, [importNote, ios])

  useEffect(() => {
    if (!ios || !searchOpen) return
    window.scrollTo(0, 0)
  }, [ios, searchOpen])

  if (error) {
    return (
      <div className="shell shell--error">
        <p>Could not load sales data: {error}</p>
      </div>
    )
  }

  if (!payload || !filters) {
    return (
      <div className="shell shell--loading">
        <p>Loading weekly review…</p>
      </div>
    )
  }

  const revenue = sumRevenue(thisWeek)
  const prevRevenue = sumRevenue(priorPeriod)
  const delta = pctDelta(revenue, prevRevenue)
  const monthKey = review?.monthKey ?? '2026-10'
  const monthTarget = teamTargetForMonth(monthKey, payload.meta.targets)
  const pacedTarget = reviewTarget(filters.salesperson, monthKey, payload.meta.targets)
  const mtdRevenue = sumRevenue(mtd)
  const weekAsp = asp(thisWeek)
  const mtdAsp = asp(mtd)
  const monthForecast = selectedRange
    ? {
        target: pacedTarget.amount,
        mtdRevenue,
        elapsedWorkingDays: workingDays.elapsed,
        totalWorkingDays: workingDays.total,
        holidaysLoaded: workingDays.holidaysLoaded,
        elapsedThrough: workingDays.through,
        ...workingDayForecast({
          target: pacedTarget.amount,
          mtdRevenue,
          elapsedWorkingDays: workingDays.elapsed,
          totalWorkingDays: workingDays.total,
        }),
      }
    : null
  const dataFrom = dateExtent.from
  const dataTo = dateExtent.to
  const priorLabel = priorStart && priorEnd ? formatRangeLabel({ start: priorStart, end: priorEnd }) : null
  const stretch = throughDate ? yearStretch(throughDate) : null

  const salespersonChip =
    filters.salesperson === 'all' ? 'All reps' : shortName(filters.salesperson)
  const departmentChip = filters.department === 'all' ? 'All' : filters.department
  const searchQuery = filters.query.trim()
  const yearSearch = ios && searchOpen && grain === 'year'
  const yearSearchText = yearSearchQuery.trim()
  const yearSearchRows =
    yearSearch && yearSearchText && yearSummary
      ? yearSummary.options.filter((row) => customerMatchesQuery(yearSearchText, row.name))
      : []
  const searchRows =
    ios && searchOpen && grain !== 'year' && searchQuery
      ? invoiceSearchRows(filterItems(canonicalLines, filters))
      : []

  return (
    <div
      className={
        ios
          ? [
              'shell',
              'shell--ios',
              iosLayoutClass(iosLayout),
              iosLayout === 'inner-land' ? 'shell--land' : '',
              iosBarSide(iosLayout) === 'left' ? 'shell--bar-left' : 'shell--bar-right',
            ]
              .filter(Boolean)
              .join(' ')
          : 'shell'
      }
    >
      <header className="hero">
        <div className="hero__brand">
          <img
            className="hero__logo"
            src="/brand/momax-logo-black.svg"
            alt="Momax"
            width={201}
            height={32}
          />
          <p className="hero__eyebrow">Team Aaron · Galaxy / KA</p>
          <h1>Sales Dashboard</h1>
          <p className="hero__lede">
            Pick a review week, then compare it to the{' '}
            <strong>same calendar dates last month</strong> (MoM). Scan reps and
            movers, then open line detail. The monthly charts and lists are on
            Month. Target pace and a working-day forecast sit beside the
            scorecard. Seeded from the Team Aaron Excel
            examples ({dataFrom} → {dataTo}). Currency: HKD.
          </p>
        </div>
        {ios ? (
          <div className="ios-week">
            <span className="ios-week__label">Review week</span>
            <button
              type="button"
              className="ios-week__pill"
              aria-label="Review week"
              disabled={importing}
              onClick={() => {
                setImportOpen(false)
                setWeekPickerOpen(true)
              }}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                <rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <path d="M2 6.5h12M5.5 2v2.5M10.5 2v2.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              </svg>
              {weekLabel(filters.weekKey)}
              <span aria-hidden="true">▾</span>
            </button>
            <p className="ios-mom">MoM vs {priorLabel ? `prior month ${priorLabel}` : '—'}</p>
          </div>
        ) : (
          <div className="hero__aside">
            <p className="hero__week">{weekLabel(filters.weekKey)}</p>
            <p className="hero__aside-meta">
              MoM vs {priorLabel ? `prior month ${priorLabel}` : '—'}
            </p>
          </div>
        )}
      </header>

      {ios ? (
        <div className="ios-chips">
          <span>Salesperson {salespersonChip}</span>
          <span>Department {departmentChip}</span>
        </div>
      ) : null}

      {ios && grain === 'year' && yearCustomer && !searchOpen ? (
        <div className="ios-year-customer">
          <p className="ios-year-customer__chip">
            <span>CUSTOMER</span>
            <strong>{displayCustomer(yearCustomer)}</strong>
            <button type="button" aria-label="Clear customer" onClick={() => setYearCustomer(null)}>
              ×
            </button>
          </p>
          <p className="ios-year-customer__note">Showing one customer. Tap × to go back to team Year.</p>
        </div>
      ) : null}

      {ios && searchOpen ? (
        <section className="ios-search" aria-label={yearSearch ? 'Customer search' : 'Search results'}>
          <div className="ios-search__bar">
            <label className="ios-search__field">
              <span className="visually-hidden">{yearSearch ? 'Find a customer' : 'Search'}</span>
              <input
                value={yearSearch ? yearSearchQuery : filters.query}
                placeholder={yearSearch ? 'Find a customer…' : 'Invoice, customer, SKU…'}
                autoCapitalize="none"
                autoCorrect="off"
                onChange={(event) => {
                  if (yearSearch) setYearSearchQuery(event.target.value)
                  else handleFilters({ ...filters, query: event.target.value })
                }}
              />
            </label>
            <button
              type="button"
              className="ios-search__cancel"
              onClick={() => {
                setSearchOpen(false)
                setYearSearchQuery('')
                if (!yearSearch) handleFilters({ ...filters, query: '' })
                postIosMessage({ type: 'search', open: false })
              }}
            >
              Cancel
            </button>
          </div>
          {yearSearch ? (
            yearSearchText ? (
              <div className="ios-search__results">
                <h2>Customers</h2>
                <p className="ios-search__count">
                  {yearSearchRows.length} {yearSearchRows.length === 1 ? 'customer matches' : 'customers match'} “
                  {yearSearchText}” · 2026 year to date. Tap a name to compare its years.
                </p>
                {yearSearchRows.length === 0 ? (
                  <p className="ios-search__empty">No matching customer.</p>
                ) : (
                  <ul>
                    {yearSearchRows.map((row, index) => (
                      <li key={row.name}>
                        <button
                          type="button"
                          className={index === 0 ? 'ios-search__pick is-active' : 'ios-search__pick'}
                          onClick={() => {
                            setYearCustomer(row.name)
                            setSearchOpen(false)
                            setYearSearchQuery('')
                            postIosMessage({ type: 'search', open: false })
                          }}
                        >
                          <span className="ios-search__name">
                            {highlightCustomerMatch(displayCustomer(row.name), yearSearchText)}
                          </span>
                          <span className="ios-search__amount">2026 YTD {formatCompactMoney(row.current)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null
          ) : searchQuery ? (
            <div className="ios-search__results">
              <h2>Search results</h2>
              <p className="ios-search__count">
                {searchRows.length} {searchRows.length === 1 ? 'invoice matches' : 'invoices match'} “
                {searchQuery}” in review week {filters.weekKey}.
              </p>
              {searchRows.length === 0 ? (
                <p className="ios-search__empty">No matching invoice.</p>
              ) : (
                <ul>
                  {searchRows.map((row) => (
                    <li key={row.invoice}>
                      <p className="ios-search__name">{row.customer ?? row.invoice}</p>
                      <p className="ios-search__amount">{invoiceSearchAmount(row)}</p>
                      <p className="ios-search__meta">
                        {[row.date, row.invoice].filter(Boolean).join(' · ')}
                      </p>
                      <p className="ios-search__rep">{row.salesperson ? shortName(row.salesperson) : '—'}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="ios-search__hint">Type an invoice, customer, or SKU.</p>
          )}
        </section>
      ) : null}

      <ImportPanel
        busy={importing}
        note={importNote}
        error={importError}
        items={canonicalLines}
        onImportFile={(file, mode) => handleImport(file, mode)}
        onLoadSample={(mode) => {
          void handleLoadSample(mode)
        }}
        onReset={() => {
          void handleReset()
        }}
        onDeleteInvoice={(invoice) => {
          void handleDeleteInvoice(invoice)
        }}
        saved={saved}
        ios={ios}
        open={importOpen}
        onClose={() => {
          setImportOpen(false)
          setImportError(null)
          setImportNote(null)
          postIosMessage({ type: 'import', open: false })
        }}
      />

      {ios && weekPickerOpen ? (
        <ReviewWeekPopup
          weekKey={filters.weekKey}
          loadedWeekKeys={weeks}
          onSelect={(weekKey) => {
            handleFilters({ ...filters, weekKey })
            setWeekPickerOpen(false)
          }}
          onClose={() => setWeekPickerOpen(false)}
        />
      ) : null}

      <FilterBar
        filters={filters}
        weeks={weeks}
        salespeople={salespeople}
        departments={departments}
        onChange={handleFilters}
        rowCount={yearInvoiceCount ?? uniqueInvoices(thisWeek)}
        countLabel={showYear ? 'invoices year to date' : 'invoices this week'}
        disabled={importing}
        reviewMonths={reviewMonths}
        reviewMonth={review?.monthKey ?? null}
        onReviewMonth={selectReviewMonth}
      />

      <ViewSwitch
        grain={grain}
        disabled={importing}
        onChange={setGrain}
        accessory={
          !ios && grain === 'year' && yearSummary ? (
            <CustomerYearField
              options={yearSummary.options}
              value={yearCustomer}
              disabled={importing}
              onSelect={setYearCustomer}
              onClear={() => setYearCustomer(null)}
            />
          ) : null
        }
        note={
          ios
            ? null
            : grain === 'year'
              ? yearCustomer
                ? 'Showing one customer. Clear × to go back to the team Year view.'
                : stretch
                  ? `Year to date through ${stretch.throughDate.slice(5)}, versus the same stretch of ${stretch.priorYear}. Pick a customer here, or click a name in Top customers, to compare that customer’s years.`
                  : 'Choose a review week to set the year-to-date cutoff.'
              : null
        }
      />

      {ios && searchOpen ? null : grain === 'year' && stretch && yearSummary ? (
        <YearReview
          stretch={stretch}
          totals={yearSummary.customerTotals ?? yearSummary.totals}
          months={yearSummary.customerMonths ?? yearSummary.months}
          customers={yearSummary.customers}
          reps={yearSummary.reps}
          followUp={yearCustomer ? null : yearSummary.followUp}
          salesperson={filters.salesperson}
          priorYearInFile={priorYearInFile}
          sourceNote={sourceNote}
          customer={yearCustomer}
          onSelectCustomer={setYearCustomer}
          tapAmounts={ios}
        />
      ) : null}

      {ios && searchOpen ? null : surface.scorecard ? (
        <>
          <KpiRow
            weekLabel={filters.weekKey}
            priorPeriodLabel={priorLabel}
            revenue={revenue}
            prevRevenue={prevRevenue}
            priorMtdRevenue={priorMtdRevenue}
            delta={delta}
            customers={uniqueCustomers(thisWeek)}
            prevCustomers={uniqueCustomers(priorPeriod)}
            quantity={sumQty(thisWeek)}
            invoices={uniqueInvoices(thisWeek)}
            weekAsp={weekAsp}
            mtdAsp={mtdAsp}
            mtdRevenue={mtdRevenue}
            monthTarget={monthTarget}
            monthLabel={monthKey}
            monthRevenue={months.find((month) => month.monthKey === monthKey)?.revenue ?? 0}
            reviewMonthLabel={formatMonthLabel(monthKey)}
            mtdWorkingDays={workingDays.elapsed}
            monthWorkingDays={workingDays.total}
            workingDaysThrough={workingDays.through ? workingDays.through.slice(5) : '—'}
            holidaysLoaded={workingDays.holidaysLoaded}
            compact={ios}
          />

          {ios && iosLayout === 'inner-land' && surface.forecast && selectedRange && monthForecast && surface.weekDetail ? (
            <div className="ios-land-pair">
              <ForecastPanel
                monthLabel={formatMonthLabel(monthKey)}
                targetLabel={pacedTarget.label}
                scopeNote={forecastScopeNote(filters)}
                result={monthForecast}
              />
              <RepBoard rows={bySp} invoiceCounts={weekInvoices} />
            </div>
          ) : surface.forecast && selectedRange && monthForecast ? (
            <ForecastPanel
              monthLabel={formatMonthLabel(monthKey)}
              targetLabel={pacedTarget.label}
              scopeNote={forecastScopeNote(filters)}
              result={monthForecast}
            />
          ) : null}

          {surface.monthly ? (
            <MonthlySales
              months={months}
              activeMonthKey={shareMonthKey}
              shares={shares}
              shareLabel={shareMonthKey ? formatMonthLabel(shareMonthKey) : 'All loaded months'}
              scopeNote={monthlyScopeNote(filters)}
              showTarget={filters.salesperson === 'all'}
              repRows={repRows}
              dayComparison={dayComparison}
              customerMom={customerMom}
              followUp={followUp}
              modelStacks={modelStacks}
              mtdThroughLabel={throughDate ? throughDate.slice(5) : null}
              salesperson={filters.salesperson}
              teamMtdAsp={mtdAsp}
              mtdAspByRep={mtdByRep}
              ios={ios}
              compactCustomerAxis={ios && iosCompactMonthCustomers(iosLayout)}
            />
          ) : null}

          {surface.weekDetail ? (
            <>
              {ios && iosLayout === 'inner-land' && surface.forecast && selectedRange && monthForecast ? null : (
                <RepBoard rows={bySp} invoiceCounts={weekInvoices} />
              )}

              <Charts
                bySalesperson={bySp}
                byCustomer={byCust}
                bySku={bySku}
                daily={daily}
                customerTitle={
                  filters.salesperson === 'all'
                    ? 'Top customers this week'
                    : `${shortName(filters.salesperson)} top customers`
                }
                customerBarColor={customerBarColor(shares, filters.salesperson)}
                skuTitle={
                  filters.salesperson === 'all'
                    ? 'Top product models (qty)'
                    : `${shortName(filters.salesperson)} top product models`
                }
                skuBarColor={customerBarColor(shares, filters.salesperson, ALL_REPS_SKU_BAR)}
                ios={ios}
              />

              <LineTable rows={thisWeek} />
            </>
          ) : null}
        </>
      ) : null}

      {ios && !importOpen && (importNote || importError) ? (
        <div className="ios-banner" role="status">
          <span className="ios-banner__mark" aria-hidden="true">
            {importError ? '!' : '✓'}
          </span>
          <p>{importError ?? importNote}</p>
        </div>
      ) : null}

      {ios && iosPreview ? (
        <IosPreviewRail
          layout={iosLayout}
          grain={grain}
          onImport={() => {
            setWeekPickerOpen(false)
            setImportOpen(true)
          }}
          onReset={() => {
            void handleReset()
          }}
          onGrain={setGrain}
        />
      ) : null}

      <footer className="footer">
        <p>
          Phase 3 · {invoiceCount.toLocaleString()} invoices · ISO week{' '}
          {filters.weekKey}
          {payload.meta.generatedFrom.some((name) => name.startsWith('import:') || name.startsWith('delete:'))
            ? ` · ${payload.meta.generatedFrom
                .filter((name) => name.startsWith('import:') || name.startsWith('delete:'))
                .map((name) =>
                  name.startsWith('delete:')
                    ? `deleted ${name.replace(/^delete:/, '')}`
                    : name.replace(/^import:/, ''),
                )
                .join(', ')}`
            : ' · bundled seed'}
          {priorStart && priorEnd ? ` · MoM baseline ${priorStart} → ${priorEnd}` : ''}
          {thisWeek[0]?.date
            ? ` · sample day ${isoWeekKey(thisWeek[0].date!)}`
            : ''}
        </p>
      </footer>
    </div>
  )
}

function highlightCustomerMatch(name: string, query: string) {
  const text = query.trim()
  if (!text) return name
  const index = name.toLowerCase().indexOf(text.toLowerCase())
  if (index < 0) return name
  return (
    <>
      {name.slice(0, index)}
      <strong>{name.slice(index, index + text.length)}</strong>
      {name.slice(index + text.length)}
    </>
  )
}
