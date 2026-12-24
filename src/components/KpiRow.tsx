import { formatAsp, formatMoney, formatPct, pctDelta } from '../lib/aggregates'

type Props = {
  weekLabel: string
  priorPeriodLabel: string | null
  revenue: number
  prevRevenue: number
  priorMtdRevenue?: number
  delta: number | null
  customers: number
  prevCustomers: number
  quantity: number
  invoices: number
  mtdRevenue: number
  monthTarget: number
  monthLabel: string
  monthRevenue: number
  reviewMonthLabel: string
  mtdWorkingDays: number
  monthWorkingDays: number
  workingDaysThrough: string
  holidaysLoaded: boolean
  weekAsp: number | null
  mtdAsp: number | null
  /** iPhone scorecard uses the shorter labels from the approved Duo layout. */
  compact?: boolean
}

function shortWeek(weekKey: string): string {
  const match = /^\d{4}-(W\d{2})$/.exec(weekKey)
  return match ? match[1] : weekKey
}

function shortMonth(label: string): string {
  return label.replace(/\s+\d{4}$/, '')
}

function Delta({ value }: { value: number | null }) {
  if (value == null) return <span className="delta delta--new">new</span>
  const cls = value > 0 ? 'delta delta--up' : value < 0 ? 'delta delta--down' : 'delta'
  return <span className={cls}>{formatPct(value)}</span>
}

export function KpiRow({
  weekLabel,
  priorPeriodLabel,
  revenue,
  prevRevenue,
  priorMtdRevenue = 0,
  delta,
  customers,
  prevCustomers,
  quantity,
  invoices,
  mtdRevenue,
  monthTarget,
  monthLabel,
  monthRevenue,
  reviewMonthLabel,
  mtdWorkingDays,
  monthWorkingDays,
  workingDaysThrough,
  holidaysLoaded,
  weekAsp,
  mtdAsp,
  compact = false,
}: Props) {
  const mtdPct = monthTarget > 0 ? mtdRevenue / monthTarget : 0
  const monthDelta = pctDelta(mtdRevenue, priorMtdRevenue)
  const custDelta =
    prevCustomers > 0 ? (customers - prevCustomers) / prevCustomers : customers > 0 ? null : 0

  return (
    <section className="kpis" aria-label="Weekly scorecard">
      <div>
        <p className="kpis__label">{compact ? `This week · ${shortWeek(weekLabel)}` : `This week (HKD) · ${weekLabel}`}</p>
        <p className="kpis__value">{formatMoney(revenue)}</p>
        <p className="kpis__hint">
          {compact
            ? `${delta == null ? 'new' : formatPct(delta)} vs same period last month`
            : `vs same period last month (${priorPeriodLabel ?? '—'}) ${formatMoney(prevRevenue)}`}{' '}
          {compact ? null : <Delta value={delta} />}
        </p>
        {compact ? null : <p className="kpis__hint">Week ASP {formatAsp(weekAsp)}</p>}
      </div>
      <div>
        <p className="kpis__label">{compact ? 'Month so far' : 'Month-over-month'}</p>
        <p className="kpis__value">
          <Delta value={compact ? monthDelta : delta} />
        </p>
        {compact ? (
          <p className="kpis__hint">
            {formatMoney(mtdRevenue)} vs {formatMoney(priorMtdRevenue)}
          </p>
        ) : (
          <>
            <p className="kpis__hint">
              {invoices.toLocaleString()} invoices · {quantity.toLocaleString()} units
            </p>
            <p className="kpis__label kpis__label--sub">Monthly revenue · {reviewMonthLabel}</p>
            <p className="kpis__month">{formatMoney(monthRevenue)}</p>
          </>
        )}
      </div>
      <div>
        <p className="kpis__label">Unique customers</p>
        <p className="kpis__value">{customers.toLocaleString()}</p>
        <p className="kpis__hint">
          {compact
            ? `Same period last month ${prevCustomers.toLocaleString()}`
            : `same period last month ${prevCustomers.toLocaleString()}`}{' '}
          {compact ? null : <Delta value={custDelta} />}
        </p>
      </div>
      <div>
        <p className="kpis__label">{compact ? `MTD ${shortMonth(reviewMonthLabel)}` : `MTD context (HKD) · ${monthLabel}`}</p>
        <p className="kpis__value">
          {formatMoney(mtdRevenue)}
          {compact ? null : <span className="kpis__sub"> / {formatMoney(monthTarget)}</span>}
        </p>
        <p className="kpis__hint">{(mtdPct * 100).toFixed(1)}% of monthly target</p>
        {compact ? null : <p className="kpis__hint">MTD ASP {formatAsp(mtdAsp)}</p>}
      </div>
      <div>
        <p className="kpis__label">{compact ? 'Working days' : `MTD working days · ${reviewMonthLabel}`}</p>
        <p className="kpis__value">
          {mtdWorkingDays}
          <span className="kpis__sub"> of {monthWorkingDays}</span>
        </p>
        <p className="kpis__hint">Mon–Fri through {workingDaysThrough}</p>
        {compact ? null : (
          <p className="kpis__hint">
            {holidaysLoaded ? 'HK public holidays excluded' : 'Weekends excluded'}
          </p>
        )}
      </div>
    </section>
  )
}
