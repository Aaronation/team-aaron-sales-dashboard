import type { Filters } from '../lib/types'
import { monthSwitchLabels, shortName, weekLabel } from '../lib/aggregates'

type Props = {
  filters: Filters
  weeks: string[]
  salespeople: string[]
  departments: string[]
  onChange: (next: Filters) => void
  rowCount: number
  /** Week and Month count the review week. Year counts this year’s year-to-date. */
  countLabel?: string
  disabled?: boolean
  /** Earlier and later months when the selected week spans two calendar months. */
  reviewMonths: readonly [string, string] | null
  reviewMonth: string | null
  onReviewMonth: (monthKey: string) => void
}

export function FilterBar({
  filters,
  weeks,
  salespeople,
  departments,
  onChange,
  rowCount,
  countLabel = 'invoices this week',
  disabled = false,
  reviewMonths,
  reviewMonth,
  onReviewMonth,
}: Props) {
  const labels = reviewMonths ? monthSwitchLabels(filters.weekKey) : null
  return (
    <div
      className={[
        'filters',
        reviewMonths ? 'filters--with-month' : '',
        countLabel === 'invoices this week' ? '' : 'filters--year',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <label>
        <span>Review week</span>
        <select
          value={filters.weekKey}
          disabled={disabled}
          onChange={(e) => onChange({ ...filters, weekKey: e.target.value })}
        >
          {weeks.map((w) => (
            <option key={w} value={w}>
              {weekLabel(w)}
            </option>
          ))}
        </select>
      </label>
      {reviewMonths && labels ? (
        <div className="filters__month">
          <span>Month</span>
          <div className="month-switch" role="group" aria-label="Month">
            {reviewMonths.map((monthKey, index) => {
              const selected = monthKey === reviewMonth
              return (
                <button
                  key={monthKey}
                  type="button"
                  className={selected ? 'is-selected' : undefined}
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => onReviewMonth(monthKey)}
                >
                  {labels[index]}
                </button>
              )
            })}
          </div>
        </div>
      ) : null}
      <label>
        <span>Salesperson</span>
        <select
          value={filters.salesperson}
          disabled={disabled}
          onChange={(e) => onChange({ ...filters, salesperson: e.target.value })}
        >
          <option value="all">All reps</option>
          {salespeople.map((s) => (
            <option key={s} value={s}>
              {shortName(s)}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>Department</span>
        <select
          value={filters.department}
          disabled={disabled}
          onChange={(e) => onChange({ ...filters, department: e.target.value })}
        >
          <option value="all">All</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>
      <label className="filters__search">
        <span>Search</span>
        <input
          type="search"
          placeholder="Invoice, customer, SKU…"
          value={filters.query}
          disabled={disabled}
          onChange={(e) => onChange({ ...filters, query: e.target.value })}
        />
      </label>
      <p className="filters__meta">
        {rowCount.toLocaleString()} {countLabel}
      </p>
    </div>
  )
}
