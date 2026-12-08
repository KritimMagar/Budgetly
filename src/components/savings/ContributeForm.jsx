import { useState } from 'react'
import Button from '../ui/Button.jsx'
import Field, { controlClass, controlErrorClass } from '../ui/Field.jsx'
import { currencySymbol, formatMoney, parseAmount } from '../../domain/money.js'

/**
 * Puts money toward a goal. The contribution is dated now and recorded as a
 * Savings expense by the caller; here we only take a valid amount.
 */
export default function ContributeForm({ goal, remainingCents, currency, onSubmit, onCancel }) {
  const [amount, setAmount] = useState('')
  const [error, setError] = useState(null)

  function handleSubmit(event) {
    event.preventDefault()
    const result = parseAmount(amount)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onSubmit(result.cents)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <Field
        label={`Add to ${goal.name}`}
        error={error}
        hint={remainingCents > 0 ? `${formatMoney(remainingCents, currency)} to go` : 'Already funded — anything extra is a head start.'}
      >
        {(props) => (
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-zinc-500 dark:text-zinc-400">
              {currencySymbol(currency)}
            </span>
            <input
              {...props}
              value={amount}
              onChange={(event) => {
                setAmount(event.target.value)
                setError(null)
              }}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              autoFocus
              className={`${controlClass} pl-9 tabular ${error ? controlErrorClass : ''}`}
            />
          </div>
        )}
      </Field>

      <div className="flex items-center gap-2">
        <Button type="submit" className="flex-1">
          Add money
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
