import { useState } from 'react'
import type { ReviewGrain } from '../lib/yearView'
import { iosBarSide, type IosLayout } from '../lib/iosApp'

type Props = {
  layout: IosLayout
  grain: ReviewGrain
  onImport: () => void
  onReset: () => void
  onGrain: (grain: ReviewGrain) => void
}

/** Browser-only stand-in for the native Duo rail, used with `?iosPreview=`. */
export function IosPreviewRail({ layout, grain, onImport, onReset, onGrain }: Props) {
  const side = iosBarSide(layout)
  const [moreOpen, setMoreOpen] = useState(false)
  return (
    <aside className={`ios-preview-rail ios-preview-rail--${side}`} aria-label="Duo preview rail">
      <button type="button" className="ios-preview-rail__round" aria-label="Salesperson">
        ●
      </button>
      <div className="ios-preview-rail__more">
        <button
          type="button"
          className="ios-preview-rail__round"
          aria-label="More"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((open) => !open)}
        >
          ···
        </button>
        {moreOpen ? (
          <div className="ios-preview-rail__menu">
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false)
                onImport()
              }}
            >
              Import raw data
            </button>
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false)
                onReset()
              }}
            >
              Reset to seed
            </button>
          </div>
        ) : null}
      </div>
      <div className="ios-preview-rail__grains">
        {(['week', 'month', 'year'] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={grain === value ? 'is-selected' : undefined}
            onClick={() => onGrain(value)}
          >
            {value === 'week' ? 'Week' : value === 'month' ? 'Month' : 'Year'}
          </button>
        ))}
      </div>
    </aside>
  )
}
