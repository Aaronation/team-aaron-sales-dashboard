import type { ReviewGrain } from './yearView'

export type ReviewSurface = {
  scorecard: boolean
  forecast: boolean
  monthly: boolean
  weekDetail: boolean
  year: boolean
}

/**
 * Which review blocks are on screen.
 * Week keeps the weekly scorecard, forecast, rep board, week charts, and line detail.
 * Month adds the monthly charts and lists and hides the weekly board, charts, and line detail.
 * Year is the year comparison only.
 */
export function reviewSurface(grain: ReviewGrain): ReviewSurface {
  switch (grain) {
    case 'week':
      return { scorecard: true, forecast: true, monthly: false, weekDetail: true, year: false }
    case 'month':
      return { scorecard: true, forecast: true, monthly: true, weekDetail: false, year: false }
    case 'year':
      return { scorecard: false, forecast: false, monthly: false, weekDetail: false, year: true }
    default: {
      const neverGrain: never = grain
      return neverGrain
    }
  }
}
