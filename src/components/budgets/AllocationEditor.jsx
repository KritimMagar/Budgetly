import { useState } from 'react'
import Button from '../ui/Button.jsx'
import { controlClass, controlErrorClass } from '../ui/Field.jsx'
import { BUCKET_LABELS, EXPENSE_BUCKETS } from '../../domain/categories.js'
import { validateAllocation } from '../../domain/allocation.js'

/**
 * Sets the three shares of the 50/30/20 split. They have to add up to 100, so
 * the running total is shown as you type and the save is blocked until it does.
 */
export default function AllocationEditor({ allocation, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => ({
    needs: String(allocation.needs),
    wants: String(allocation.wants),
    savings: String(allocation.savings),
  }))
  const [error, setError] = useState(null)

  const total = EXPENSE_BUCKETS.reduce((sum, bucket) => sum + (Number(draft[bucket]) || 0), 0)

  function handleSubmit(event) {
    event.preventDefault()
    const result = validateAllocation(draft)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onSave(result.value)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div className="space-y-3">
        {EXPENSE_BUCKETS.map((bucket) => (
          <label key={bucket} className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{BUCKET_LABELS[bucket]}</span>
            <span className="relative w-28">
              <input
                value={draft[bucket]}
                onChange={(event) => {
                  setDraft((current) => ({ ...current, [bucket]: event.target.value }))
                  setError(null)
                }}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                aria-label={`${BUCKET_LABELS[bucket]} percentage`}
                className={`${controlClass} pr-7 text-right tabular ${error ? controlErrorClass : ''}`}
              />
              <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-zinc-500 dark:text-zinc-400">
                %
              </span>
            </span>
          </label>
        ))}
      </div>

      <p className={`text-sm tabular ${total === 100 ? 'text-zinc-500 dark:text-zinc-400' : 'text-amber-600 dark:text-amber-400'}`}>
        Adds up to {total}%{total === 100 ? '' : ' — needs to be 100%'}
      </p>
      {error ? <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{error}</p> : null}

      <div className="flex items-center gap-2">
        <Button type="submit" className="flex-1">Save split</Button>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}
