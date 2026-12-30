import { useEffect, useId, useRef, useState } from 'react'
import { displayCustomer, formatCompactMoney } from '../lib/aggregates'
import { customerMatchesQuery, type YearCustomerOption } from '../lib/yearView'

type Props = {
  options: YearCustomerOption[]
  value: string | null
  disabled?: boolean
  onSelect: (name: string) => void
  onClear: () => void
}

function highlightMatch(name: string, query: string) {
  const text = query.trim()
  if (!text) return name
  const index = name.toLowerCase().indexOf(text.toLowerCase())
  if (index < 0) return name
  return (
    <>
      {name.slice(0, index)}
      <strong>{name.slice(index, index + text.length)}</strong>
      {name.slice(index + text.length)}
    </>
  )
}

export function CustomerYearField({ options, value, disabled = false, onSelect, onClear }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const listId = useId()
  const typing = draft != null
  const text = typing ? draft : value ? displayCustomer(value) : ''
  const matches = typing
    ? options.filter((option) => customerMatchesQuery(draft, option.name)).slice(0, 8)
    : []

  useEffect(() => {
    if (!open) return
    function onPointer(event: MouseEvent) {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open])

  function choose(name: string) {
    onSelect(name)
    setDraft(null)
    setOpen(false)
  }

  return (
    <div className="customer-year" ref={box}>
      <label className="customer-year__label" htmlFor={`${listId}-input`}>
        Customer
      </label>
      <div className={value && !typing ? 'customer-year__control is-filled' : 'customer-year__control'}>
        <input
          id={`${listId}-input`}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          placeholder="Find a customer…"
          disabled={disabled}
          value={text}
          onChange={(event) => {
            setDraft(event.target.value)
            setActive(0)
            setOpen(true)
          }}
          onFocus={() => {
            if (draft != null) setOpen(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setOpen(true)
              setActive((index) => Math.min(index + 1, Math.max(matches.length - 1, 0)))
            } else if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActive((index) => Math.max(index - 1, 0))
            } else if (event.key === 'Enter' && open && matches[active]) {
              event.preventDefault()
              choose(matches[active].name)
            } else if (event.key === 'Escape') {
              setOpen(false)
            }
          }}
        />
        {value && !typing ? (
          <button type="button" className="customer-year__clear" aria-label="Clear customer" onClick={onClear}>
            ×
          </button>
        ) : null}
      </div>
      {open && typing ? (
        <div className="customer-year__menu" id={listId} role="listbox">
          {matches.length === 0 ? (
            <p className="customer-year__empty">No matching customer.</p>
          ) : (
            matches.map((option, index) => (
              <button
                key={option.name}
                type="button"
                role="option"
                aria-selected={index === active}
                className={index === active ? 'is-active' : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(option.name)}
              >
                <span>{highlightMatch(displayCustomer(option.name), draft)}</span>
                <span className="customer-year__money">{formatCompactMoney(option.current)}</span>
              </button>
            ))
          )}
          <p className="customer-year__hint">↑ ↓ to move · Enter to select · Esc to close</p>
        </div>
      ) : null}
    </div>
  )
}
