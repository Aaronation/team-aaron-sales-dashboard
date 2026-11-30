import type { Filters } from '../lib/types'
import { formatMonthShort, shortName, weekLabel } from '../lib/aggregates'

type Props = {
  filters: Filters
  weeks: string[]
  salespeople: string[]
  departments: string[]
  onChange: (next: Filters) => void
  rowCount: number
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
  disabled = false,
  reviewMonths,
  reviewMonth,
  onReviewMonth,
}: Props) {
  return (
    <div className="filters">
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
      <p className="filters__meta">{rowCount.toLocaleString()} invoices this week</p>
      {reviewMonths ? (
        <fieldset className="month-switch">
          <legend>Month</legend>
          {reviewMonths.map((monthKey) => (
            <label key={monthKey} className={monthKey === reviewMonth ? 'is-selected' : undefined}>
              <input
                type="radio"
                name="review-month"
                value={monthKey}
                checked={monthKey === reviewMonth}
                disabled={disabled}
                onChange={() => onReviewMonth(monthKey)}
              />
              {formatMonthShort(monthKey)}
            </label>
          ))}
        </fieldset>
      ) : null}
    </div>
  )
}
