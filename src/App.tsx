import { useEffect, useMemo, useRef, useState } from 'react'
import { Charts } from './components/Charts'
import { FilterBar } from './components/FilterBar'
import { ForecastPanel } from './components/ForecastPanel'
import { ImportPanel } from './components/ImportPanel'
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
  yearIsInFile,
  yearStretch,
  yearCustomerLines,
  yearCustomerOptions,
  yearMonthSeries,
  yearSummaryFor,
  yearToDateInvoiceCount,
  yearTotals,
  type ReviewGrain,
} from './lib/yearView'
import { forecastScopeNote, reviewTarget, workingDayForecast } from './lib/forecast'
import { mtdWorkingDays } from './lib/hkHolidays'
import { initialFilters, reconcileFilters } from './lib/filters'
import { ALL_REPS_SKU_BAR, customerBarColor } from './lib/palette'
import { deleteInvoiceLines, describeInvoiceDelete } from './lib/deleteInvoice'
import { mergeImportedItems, type ImportMode } from './lib/ingest'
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

  useEffect(() => {
    let cancelled = false
    loadDashboard(workingSetStore, () => fetchSeed())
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
  }, [])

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

  async function handleImport(file: File, mode: ImportMode) {
    if (!payload || importingRef.current) return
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
      const reconciled = reconcileFilters(filters ?? initialFilters(next.lineItems), next.lineItems)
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
      setImportNote(note)
    } catch (err) {
      setImportError(err instanceof Error && err.message ? err.message : 'Import failed.')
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
      const reconciled = reconcileFilters(filters ?? initialFilters(next.lineItems), next.lineItems)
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

  return (
    <div className="shell">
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
        <div className="hero__aside">
          <p className="hero__week">{weekLabel(filters.weekKey)}</p>
          <p className="hero__aside-meta">
            MoM vs {priorLabel ? `prior month ${priorLabel}` : '—'}
          </p>
        </div>
      </header>

      <ImportPanel
        busy={importing}
        note={importNote}
        error={importError}
        items={canonicalLines}
        onImportFile={(file, mode) => {
          void handleImport(file, mode)
        }}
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
      />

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
          grain === 'year' && yearSummary ? (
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
          grain === 'year'
            ? yearCustomer
              ? 'Showing one customer. Clear × to go back to the team Year view.'
              : stretch
                ? `Year to date through ${stretch.throughDate.slice(5)}, versus the same stretch of ${stretch.priorYear}. Pick a customer here, or click a name in Top customers, to compare that customer’s years.`
                : 'Choose a review week to set the year-to-date cutoff.'
            : null
        }
      />

      {grain === 'year' && stretch && yearSummary ? (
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
        />
      ) : null}

      {surface.scorecard ? (
        <>
          <KpiRow
            weekLabel={filters.weekKey}
            priorPeriodLabel={priorLabel}
            revenue={revenue}
            prevRevenue={prevRevenue}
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
          />

          {surface.forecast && selectedRange && monthForecast ? (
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
            />
          ) : null}

          {surface.weekDetail ? (
            <>
              <RepBoard rows={bySp} invoiceCounts={weekInvoices} />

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
              />

              <LineTable rows={thisWeek} />
            </>
          ) : null}
        </>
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
