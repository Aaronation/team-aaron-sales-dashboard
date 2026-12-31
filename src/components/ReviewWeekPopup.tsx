import { useMemo, useState } from 'react'
import {
  REVIEW_WEEK_MONTH_LABELS,
  REVIEW_WEEK_MONTHS,
  REVIEW_WEEK_YEARS,
  openingReviewWeekCursor,
  reviewWeekYearReady,
  weekButtonLabel,
  weeksForReviewMonth,
  type ReviewWeekMonth,
} from '../lib/reviewWeekPicker'

type Props = {
  weekKey: string
  loadedWeekKeys: readonly string[]
  onSelect: (weekKey: string) => void
  onClose: () => void
}

export function ReviewWeekPopup({ weekKey, loadedWeekKeys, onSelect, onClose }: Props) {
  const opening = openingReviewWeekCursor(weekKey)
  const [year, setYear] = useState(opening.year)
  const [month, setMonth] = useState<ReviewWeekMonth>(opening.month)
  const yearReady = reviewWeekYearReady(year, loadedWeekKeys)
  const weeks = useMemo(
    () => (yearReady ? weeksForReviewMonth(year, month) : []),
    [month, year, yearReady],
  )

  return (
    <div className="ios-popup-layer">
      <button type="button" className="ios-popup-scrim" aria-label="Dismiss review week" onClick={onClose} />
      <section className="ios-week-popup" role="dialog" aria-modal="true" aria-labelledby="ios-week-popup-title">
        <header className="ios-week-popup__head">
          <h2 id="ios-week-popup-title">Review week</h2>
          <button type="button" className="ios-popup-close" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="ios-week-popup__years" role="group" aria-label="Year">
          {REVIEW_WEEK_YEARS.map((value) => (
            <button
              key={value}
              type="button"
              className={value === year ? 'is-selected' : undefined}
              aria-pressed={value === year}
              onClick={() => setYear(value)}
            >
              {value}
            </button>
          ))}
        </div>
        <div
          className={['ios-week-popup__months', yearReady ? '' : 'is-dimmed'].filter(Boolean).join(' ')}
          role="group"
          aria-label="Month"
        >
          {REVIEW_WEEK_MONTHS.map((value, index) => (
            <button
              key={value}
              type="button"
              className={yearReady && value === month ? 'is-selected' : undefined}
              aria-pressed={yearReady && value === month}
              disabled={!yearReady}
              onClick={() => setMonth(value)}
            >
              {REVIEW_WEEK_MONTH_LABELS[index]}
            </button>
          ))}
        </div>
        <div className="ios-week-popup__weeks" role="listbox" aria-label="Weeks">
          {weeks.map((key) => {
            const selected = key === weekKey
            return (
              <button
                key={key}
                type="button"
                role="option"
                aria-selected={selected}
                className={selected ? 'is-selected' : undefined}
                onClick={() => onSelect(key)}
              >
                <span>{weekButtonLabel(key)}</span>
                {selected ? (
                  <span className="ios-week-popup__check" aria-hidden="true">
                    ✓
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
