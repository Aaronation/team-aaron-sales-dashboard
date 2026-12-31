import { useRef, useState } from 'react'
import type { ImportMode } from '../lib/ingest'
import {
  iosImportShowsClose,
  iosImportShowsDone,
  type IosImportResult,
  type IosImportStep,
} from '../lib/iosImportFlow'

const FILE_ACCEPT =
  '.csv,.txt,.xlsx,.xlsm,.xls,.json,text/csv,application/vnd.ms-excel,application/json'

type Props = {
  busy: boolean
  onImportFile: (file: File, mode: ImportMode) => Promise<IosImportResult>
  onClose: () => void
}

export function IosImportWindow({ busy, onImportFile, onClose }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [step, setStep] = useState<IosImportStep>('choose')
  const [file, setFile] = useState<File | null>(null)
  const [result, setResult] = useState<Extract<IosImportResult, { status: 'merged' }> | null>(null)

  function openPicker() {
    inputRef.current?.click()
  }

  function onFileChosen(next: File | undefined) {
    if (!next) return
    setFile(next)
    setResult(null)
    setStep('file')
  }

  async function runImport(mode: ImportMode) {
    if (!file || busy) return
    const outcome = await onImportFile(file, mode)
    switch (outcome.status) {
      case 'merged':
        setResult(outcome)
        setStep('merged')
        return
      case 'replaced':
        setResult(null)
        setStep('replaced')
        return
      case 'failed':
        setResult(null)
        setStep('failed')
        return
      default: {
        const neverOutcome: never = outcome
        return neverOutcome
      }
    }
  }

  const showClose = iosImportShowsClose(step)
  const showDone = iosImportShowsDone(step)

  return (
    <div className="ios-popup-layer">
      <div className="ios-popup-scrim" />
      <section
        className={['import-panel', 'import-panel--ios-open', step === 'confirm-replace' ? 'is-confirming' : '']
          .filter(Boolean)
          .join(' ')}
        aria-label="Import raw data"
        role="dialog"
        aria-modal="true"
      >
        <header className="ios-import__head">
          <h2>Import raw data</h2>
          {showClose ? (
            <button type="button" className="ios-popup-close" onClick={onClose}>
              Close
            </button>
          ) : null}
        </header>

        <input
          ref={inputRef}
          className="ios-import__file"
          type="file"
          accept={FILE_ACCEPT}
          disabled={busy}
          hidden
          onChange={(event) => {
            const next = event.target.files?.[0]
            event.target.value = ''
            onFileChosen(next)
          }}
        />

        {step === 'choose' ? (
          <button type="button" className="ios-import__primary" disabled={busy} onClick={openPicker}>
            <UploadMark />
            Choose File
          </button>
        ) : null}

        {step === 'file' || step === 'confirm-replace' || step === 'failed' ? (
          <p className="ios-import__filename">
            <FileMark />
            <span>{file?.name ?? ''}</span>
          </p>
        ) : null}

        {step === 'file' || step === 'confirm-replace' ? (
          <div className="ios-import__actions">
            <button
              type="button"
              className="ios-import__primary"
              disabled={busy}
              onClick={() => {
                void runImport('merge')
              }}
            >
              Merge into current
            </button>
            <button
              type="button"
              className="ios-import__replace"
              disabled={busy}
              onClick={() => setStep('confirm-replace')}
            >
              Replace all
            </button>
          </div>
        ) : null}

        {step === 'merged' && result ? (
          <div className="ios-import__done">
            <p className="ios-import__status">
              <CheckMark />
              Merged.
            </p>
            <dl className="ios-import__counts">
              <div>
                <dt>Rows added</dt>
                <dd>{result.added.toLocaleString()}</dd>
              </div>
              <div>
                <dt>Rows updated</dt>
                <dd>{result.updated.toLocaleString()}</dd>
              </div>
              <div>
                <dt>Total rows</dt>
                <dd>{result.total.toLocaleString()}</dd>
              </div>
            </dl>
          </div>
        ) : null}

        {step === 'replaced' ? (
          <p className="ios-import__status">
            <CheckMark />
            Replaced.
          </p>
        ) : null}

        {step === 'failed' ? (
          <>
            <p className="ios-import__error" role="alert">
              <FailMark />
              Import failed.
            </p>
            <button type="button" className="ios-import__primary" disabled={busy} onClick={openPicker}>
              Choose another file
            </button>
          </>
        ) : null}

        {showDone ? (
          <button type="button" className="ios-import__primary" onClick={onClose}>
            Done
          </button>
        ) : null}

      </section>
      {step === 'confirm-replace' ? (
        <div className="ios-replace-alert" role="alertdialog" aria-labelledby="ios-replace-title">
          <p id="ios-replace-title">Replace all data?</p>
          <div className="ios-replace-alert__actions">
            <button
              type="button"
              className="ios-import__replace"
              disabled={busy}
              onClick={() => {
                void runImport('replace')
              }}
            >
              Replace all
            </button>
            <button type="button" className="ios-replace-alert__cancel" onClick={() => setStep('file')}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function UploadMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M8 11.5V3.5M8 3.5 5.2 6.2M8 3.5l2.8 2.7M3 12.5h10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function FileMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path
        d="M4.5 2.5h5l3 3v8h-8z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M9.5 2.5v3h3" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

function CheckMark() {
  return (
    <span className="ios-import__mark ios-import__mark--ok" aria-hidden="true">
      ✓
    </span>
  )
}

function FailMark() {
  return (
    <span className="ios-import__mark ios-import__mark--fail" aria-hidden="true">
      !
    </span>
  )
}
