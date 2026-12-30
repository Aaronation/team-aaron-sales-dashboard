import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { displayCustomer, formatCompactMoney, formatMoney, formatPct } from '../lib/aggregates'
import { CLAY, GRID, OLIVE, TAUPE } from '../lib/palette'
import {
  formatPriorYearMoney,
  formatYearDelta,
  yearAxisTicks,
  type YearCustomerRow,
  type YearFollowUpAccount,
  type YearMonthPoint,
  type YearRepRow,
  type YearStretch,
  type YearTotals,
} from '../lib/yearView'

type Props = {
  stretch: YearStretch
  totals: YearTotals
  months: YearMonthPoint[]
  customers: YearCustomerRow[]
  reps: YearRepRow[]
  followUp: YearFollowUpAccount[] | null
  salesperson: string
  priorYearInFile: boolean
  sourceNote: string
  customer: string | null
  onSelectCustomer: (name: string) => void
  /** iPhone has no hover. Tap a month to show the amounts, tap again to hide. */
  tapAmounts?: boolean
}

function yearAxisTick(value: number): string {
  if (!value) return '0'
  return formatCompactMoney(value)
}

/** Map a tap on the year chart to a month. The plot starts after the Y axis. */
function monthIndexAt(clientX: number, node: HTMLElement, count: number): number | null {
  const rect = node.getBoundingClientRect()
  const left = 64
  const right = 8
  const plot = rect.width - left - right
  if (plot <= 0 || count <= 0) return null
  const x = clientX - rect.left - left
  if (x < 0 || x > plot) return null
  return Math.min(count - 1, Math.max(0, Math.floor((x / plot) * count)))
}

function accountCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'account' : 'accounts'}`
}

function CompareTable({
  currentLabel,
  priorLabel,
  rows,
  priorYearInFile,
  selectedId = null,
  onSelect,
}: {
  currentLabel: string
  priorLabel: string
  rows: { id: string; name: string; current: number; prior: number; former?: boolean }[]
  priorYearInFile: boolean
  selectedId?: string | null
  onSelect?: (id: string) => void
}) {
  return (
    <>
      <div className="compare-head">
        <span />
        <span>{currentLabel}</span>
        <span />
        <span>{priorLabel}</span>
      </div>
      <ul className="compare-list">
        {rows.map((row) => {
          const selected = selectedId != null && selectedId === row.id
          const className = [
            'compare-row',
            row.former ? 'is-former' : '',
            selected ? 'is-selected' : '',
            onSelect ? 'is-pickable' : '',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <li key={row.id} className={className}>
              <span className="compare-name">
                {onSelect ? (
                  <button type="button" onClick={() => onSelect(row.id)} aria-pressed={selected}>
                    {row.name}
                  </button>
                ) : (
                  row.name
                )}
                {selected ? <span className="compare-selected">Selected</span> : null}
                {row.former ? <span className="compare-tag">Left team</span> : null}
              </span>
              <span className="compare-now">{formatCompactMoney(row.current)}</span>
              <span className="compare-slash">/</span>
              <span className="compare-prior">{formatPriorYearMoney(row.prior, priorYearInFile)}</span>
            </li>
          )
        })}
      </ul>
    </>
  )
}

export function YearReview({
  stretch,
  totals,
  months,
  customers,
  reps,
  followUp,
  salesperson,
  priorYearInFile,
  sourceNote,
  customer,
  onSelectCustomer,
  tapAmounts = false,
}: Props) {
  const [pickedMonth, setPickedMonth] = useState<string | null>(null)
  function pickMonth(label: unknown) {
    if (!tapAmounts || typeof label !== 'string' || !label) return
    setPickedMonth((current) => (current === label ? null : label))
  }
  const thisLabel = String(stretch.thisYear)
  const priorLabel = String(stretch.priorYear)
  const yoyClass =
    totals.deltaPct == null
      ? 'kpis__value'
      : totals.deltaPct > 0
        ? 'kpis__value kpis__value--up'
        : totals.deltaPct < 0
          ? 'kpis__value kpis__value--down'
          : 'kpis__value'
  const chartRows = months.map((month) => ({
    label: month.label,
    current: month.current,
    prior: month.prior,
  }))
  const peak = chartRows.reduce((max, row) => Math.max(max, row.current, row.prior), 0)
  const ticks = yearAxisTicks(peak)
  const repCaption =
    salesperson === 'all'
      ? 'Departed reps stay in the All total so last year is not undercounted. They stay off the current salesperson filter.'
      : 'This salesperson’s year to date, with last year’s same stretch beside it.'

  return (
    <section className="year-review" aria-label="Year to date">
      <p className="year-source">{sourceNote}</p>
      <div className="kpis kpis--year" aria-label="Year scorecard">
        <div>
          <p className="kpis__label">{customer ? `${displayCustomer(customer)} · ${thisLabel} YTD` : `${thisLabel} YTD`}</p>
          <p className="kpis__value">{formatCompactMoney(totals.current)}</p>
          <p className="kpis__hint">Through {stretch.throughDate.slice(5)}</p>
        </div>
        <div>
          <p className="kpis__label">{customer ? `${displayCustomer(customer)} · ${priorLabel} YTD` : `${priorLabel} YTD`}</p>
          <p className="kpis__value kpis__value--quiet">{formatPriorYearMoney(totals.prior, priorYearInFile)}</p>
          <p className="kpis__hint">Same stretch last year</p>
        </div>
        <div>
          <p className="kpis__label">Year on year</p>
          <p className={yoyClass}>{totals.deltaPct == null ? '—' : formatPct(totals.deltaPct)}</p>
          <p className="kpis__hint">{tapAmounts && !priorYearInFile ? '—' : formatYearDelta(totals.delta)}</p>
        </div>
      </div>

      <div className="year-panels">
        <figure className="chart-panel year-panel year-panel--months">
          <h2>{customer ? `${displayCustomer(customer)} · year to date by month` : 'Year to date by month'}</h2>
          <p className="year-panel__caption">
            {customer ? 'This customer only. ' : ''}
            {thisLabel} in clay, {priorLabel} as the quiet series. Shared scale, not stacked.
          </p>
          <ul className="year-legend">
            <li>
              <span className="year-legend__swatch" />
              {thisLabel}
            </li>
            <li>
              <span className="year-legend__swatch year-legend__swatch--prior" />
              {priorLabel}
            </li>
          </ul>
          <div
            className="year-chart"
            onPointerUp={
              tapAmounts
                ? (event) => {
                    const index = monthIndexAt(event.clientX, event.currentTarget, chartRows.length)
                    if (index == null) return
                    pickMonth(chartRows[index]?.label)
                  }
                : undefined
            }
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartRows}
                barGap={3}
                barCategoryGap="16%"
                margin={{ top: 18, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: TAUPE, fontSize: 11 }} />
                <YAxis
                  ticks={ticks}
                  domain={[0, ticks[ticks.length - 1] ?? 0]}
                  tickFormatter={(value) => yearAxisTick(Number(value))}
                  width={64}
                  tick={{ fill: TAUPE, fontSize: 11 }}
                />
                {tapAmounts ? null : <Tooltip formatter={(value) => formatMoney(Number(value))} />}
                <Bar
                  dataKey="prior"
                  name={priorLabel}
                  fill={OLIVE}
                  fillOpacity={0.45}
                  radius={[1, 1, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="current"
                  name={thisLabel}
                  fill={CLAY}
                  radius={[1, 1, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {tapAmounts && pickedMonth ? (
            <p className="year-chart-tip">
              {pickedMonth}
              {' · '}
              {thisLabel}{' '}
              {formatCompactMoney(chartRows.find((row) => row.label === pickedMonth)?.current ?? 0)}
              {' · '}
              {priorLabel}{' '}
              {formatPriorYearMoney(
                chartRows.find((row) => row.label === pickedMonth)?.prior ?? 0,
                priorYearInFile,
              )}
            </p>
          ) : null}
        </figure>

        <figure className="chart-panel year-panel">
          <h2>Top customers</h2>
          <p className="year-panel__caption">
            {customer
              ? `Team list stays visible, still top 10, no year stack. ${tapAmounts ? 'Tap' : 'Click'} another name to switch customer.`
              : 'This year’s YTD, with last year as a quiet second figure. No year stack. Select a customer to compare years.'}
          </p>
          {customers.length === 0 ? (
            <p className="monthly__empty">No customers in this year-to-date.</p>
          ) : (
            <CompareTable
              currentLabel={thisLabel}
              priorLabel={priorLabel}
              priorYearInFile={priorYearInFile}
              selectedId={customer}
              onSelect={onSelectCustomer}
              rows={customers.map((row) => ({
                id: row.name,
                name: displayCustomer(row.name),
                current: row.current,
                prior: row.prior,
              }))}
            />
          )}
        </figure>
      </div>

      {customer ? null : (
      <figure className="chart-panel year-panel year-panel--reps">
        <h2>By salesperson</h2>
        <p className="year-panel__caption">{repCaption}</p>
        {reps.length === 0 ? (
          <p className="monthly__empty">No salesperson totals in this stretch.</p>
        ) : (
          <CompareTable
            currentLabel={thisLabel}
            priorLabel={priorLabel}
            priorYearInFile={priorYearInFile}
            rows={reps}
          />
        )}
      </figure>
      )}

      {followUp != null && !customer ? (
        <figure className="chart-panel year-panel year-panel--follow">
          <h2>
            Follow up
            <span className="follow-up__count">{` · ${accountCountLabel(followUp.length)}`}</span>
          </h2>
          <p className="year-panel__caption">
            Top 10 still behind last year’s same period, largest gap first.
          </p>
          {followUp.length === 0 ? (
            <p className="monthly__empty">No accounts to chase for this year.</p>
          ) : (
            <>
              <div className="compare-head">
                <span />
                <span>Behind</span>
                <span>{thisLabel}</span>
                <span>{priorLabel}</span>
              </div>
              <ul className="compare-list">
                {followUp.map((account) => (
                  <li key={account.name} className="compare-row">
                    <span className="compare-name">{displayCustomer(account.name)}</span>
                    <span className="compare-now">{formatCompactMoney(account.gap)}</span>
                    <span className="compare-now">{formatCompactMoney(account.current)}</span>
                    <span className="compare-prior">
                      {formatPriorYearMoney(account.windowAmount, priorYearInFile)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </figure>
      ) : null}
    </section>
  )
}
