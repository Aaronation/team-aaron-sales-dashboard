import { displayCustomer, tickLabel } from './aggregates'

const LONG_YAO = '新八佰伴投資管理'
const SHORT_YAO = '新八佰伴'

/** Chart tick only. Stored customer names, grouping, and aliases stay unchanged. */
export function topCustomerChartLabel(name: string, ios: boolean, max: number): string {
  const shown = tickLabel(name, ios ? Math.max(max, 40) : max)
  if (!ios) return shown
  const identity = displayCustomer(name)
  if (identity === LONG_YAO || shown === LONG_YAO) return SHORT_YAO
  return shown
}

/** Wrap a 104 pt iOS name column. New Vision Technology stays two lines. */
export function wrapTopCustomerLabel(label: string, widthPt: number): string[] {
  if (labelWidth(label) <= widthPt) return [label]
  const space = label.lastIndexOf(' ')
  if (space > 0) {
    const first = label.slice(0, space)
    const second = label.slice(space + 1)
    if (labelWidth(first) <= widthPt && labelWidth(second) <= widthPt) return [first, second]
  }
  return [label]
}

function labelWidth(label: string): number {
  let width = 0
  for (const char of label) {
    width += char.charCodeAt(0) > 255 ? 12 : 7
  }
  return width
}
