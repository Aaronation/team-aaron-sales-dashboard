import type { ReactNode } from 'react'
import { REVIEW_GRAINS, reviewGrainLabel, type ReviewGrain } from '../lib/yearView'

type Props = {
  grain: ReviewGrain
  onChange: (grain: ReviewGrain) => void
  disabled?: boolean
  note: string | null
  accessory?: ReactNode
}

export function ViewSwitch({ grain, onChange, disabled = false, note, accessory = null }: Props) {
  return (
    <div className="view-row">
      <div className="view-row__field">
        <span>View</span>
        <div className="view-switch" role="group" aria-label="View">
          {REVIEW_GRAINS.map((option) => {
            const selected = option === grain
            return (
              <button
                key={option}
                type="button"
                className={selected ? 'is-selected' : undefined}
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => onChange(option)}
              >
                {reviewGrainLabel(option)}
              </button>
            )
          })}
        </div>
      </div>
      {accessory}
      {note ? <p className="view-row__note">{note}</p> : null}
    </div>
  )
}
