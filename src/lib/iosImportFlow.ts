export type IosImportStep = 'choose' | 'file' | 'confirm-replace' | 'merged' | 'replaced' | 'failed'

export type IosImportResult =
  | { status: 'merged'; added: number; updated: number; total: number }
  | { status: 'replaced' }
  | { status: 'failed' }

export function iosImportShowsClose(step: IosImportStep): boolean {
  switch (step) {
    case 'choose':
    case 'file':
    case 'confirm-replace':
    case 'failed':
      return true
    case 'merged':
    case 'replaced':
      return false
    default: {
      const neverStep: never = step
      return neverStep
    }
  }
}

export function iosImportShowsDone(step: IosImportStep): boolean {
  switch (step) {
    case 'merged':
    case 'replaced':
      return true
    case 'choose':
    case 'file':
    case 'confirm-replace':
    case 'failed':
      return false
    default: {
      const neverStep: never = step
      return neverStep
    }
  }
}
