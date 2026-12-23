import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { formatMoney, shortName } from '../lib/aggregates'
import {
  invoiceChoices,
  invoiceDeleteConfirmation,
  searchInvoiceChoices,
  type InvoiceChoice,
} from '../lib/deleteInvoice'
import type { LineItem } from '../lib/types'

type Props = {
  items: LineItem[]
  busy: boolean
  onDelete: (invoice: string) => void
}

export function DeleteInvoicePanel({ items, busy, onDelete }: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<InvoiceChoice | null>(null)
  const searchId = useId()
  const titleId = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const choices = useMemo(() => invoiceChoices(items), [items])
  const matches = useMemo(() => searchInvoiceChoices(choices, query), [choices, query])
  const confirmation = picked ? invoiceDeleteConfirmation(picked) : null

  useEffect(() => {
    if (open && !picked) searchRef.current?.focus()
  }, [open, picked])

  useEffect(() => {
    if (picked) cancelRef.current?.focus()
  }, [picked])

  useEffect(() => {
    if (!open) return
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (picked) {
        setPicked(null)
        return
      }
      closeSearch()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, picked])

  function closeSearch() {
    setOpen(false)
    setQuery('')
    setPicked(null)
  }

  function pick(choice: InvoiceChoice) {
    setPicked(choice)
  }

  function cancelConfirm() {
    setPicked(null)
  }

  function confirmDelete() {
    if (!picked) return
    const invoice = picked.invoice
    closeSearch()
    onDelete(invoice)
  }

  return (
    <div className="delete-invoice">
      <button
        type="button"
        disabled={busy}
        aria-expanded={open}
        onClick={() => {
          if (open) closeSearch()
          else setOpen(true)
        }}
      >
        Delete invoice
      </button>
      {open ? (
        <div className="delete-invoice__finder">
          <label className="delete-invoice__search" htmlFor={searchId}>
            <span>Find invoice</span>
            <input
              ref={searchRef}
              id={searchId}
              type="search"
              placeholder="Invoice, customer, date…"
              value={query}
              disabled={busy}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button type="button" disabled={busy} onClick={closeSearch}>
            Close
          </button>
          {query.trim() ? (
            matches.length === 0 ? (
              <p className="delete-invoice__empty">No matching invoice.</p>
            ) : (
              <ul className="delete-invoice__results" aria-label="Matching invoices">
                {matches.map((choice) => (
                  <li key={choice.invoice}>
                    <button type="button" disabled={busy} onClick={() => pick(choice)}>
                      <span className="delete-invoice__number">{choice.invoice}</span>
                      <span className="delete-invoice__meta">
                        {[
                          choice.date,
                          choice.customer,
                          choice.salesperson ? shortName(choice.salesperson) : null,
                          `${choice.lines.toLocaleString()} ${choice.lines === 1 ? 'line' : 'lines'}`,
                          formatMoney(choice.totalAmount),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <p className="delete-invoice__hint">Type an invoice number or customer, then pick the invoice.</p>
          )}
        </div>
      ) : null}
      {picked && confirmation ? (
        <div className="delete-invoice__backdrop">
          <div
            className="delete-invoice__dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <h3 id={titleId}>{confirmation.title}</h3>
            <p>{confirmation.body}</p>
            <div className="delete-invoice__actions">
              <button ref={cancelRef} type="button" disabled={busy} onClick={cancelConfirm}>
                {confirmation.cancelLabel}
              </button>
              <button
                type="button"
                className="delete-invoice__confirm"
                disabled={busy}
                onClick={confirmDelete}
              >
                {confirmation.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
