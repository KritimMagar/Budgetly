import { useState } from 'react'
import Button from '../ui/Button.jsx'
import Field, { controlClass, controlErrorClass } from '../ui/Field.jsx'
import { centsToDecimalString, currencySymbol, parseAmount } from '../../domain/money.js'
import { MAX_CATEGORY_NAME } from '../../domain/categories.js'

/**
 * Create or edit a debt: who you owe and how much. Totals go through the same
 * parseAmount rules as everything else, so a debt can never be zero.
 */
export default function DebtForm({ debt = null, currency, onSubmit, onDelete, onCancel }) {
  const [name, setName] = useState(debt?.name ?? '')
  const [amount, setAmount] = useState(debt ? centsToDecimalString(debt.totalCents) : '')
  const [errors, setErrors] = useState({})
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  function handleSubmit(event) {
    event.preventDefault()
    const next = {}
    const trimmed = name.trim()
    if (trimmed === '') next.name = 'Who do you owe?'
    else if (trimmed.length > MAX_CATEGORY_NAME) next.name = `Keep it under ${MAX_CATEGORY_NAME} characters`

    const total = parseAmount(amount)
    if (!total.ok) next.amount = total.error

    if (Object.keys(next).length > 0) {
      setErrors(next)
      return
    }
    onSubmit({ name: trimmed, totalCents: total.cents })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <Field label="Who do you owe?" error={errors.name}>
        {(props) => (
          <input
            {...props}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setErrors(({ name: _n, ...rest }) => rest)
            }}
            type="text"
            maxLength={MAX_CATEGORY_NAME}
            placeholder="Alex, or Car loan"
            autoComplete="off"
            autoFocus
            className={`${controlClass} ${errors.name ? controlErrorClass : ''}`}
          />
        )}
      </Field>

      <Field label="How much do you owe?" error={errors.amount}>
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
                setErrors(({ amount: _a, ...rest }) => rest)
              }}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              className={`${controlClass} pl-9 tabular ${errors.amount ? controlErrorClass : ''}`}
            />
          </div>
        )}
      </Field>

      {confirmingDelete ? (
        <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/40">
          <p className="text-sm text-rose-700 dark:text-rose-300">
            Remove this debt? The payments you've already made stay as Debt spending.
          </p>
          <div className="mt-3 flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConfirmingDelete(false)}>
              Keep it
            </Button>
            <Button variant="danger" size="sm" onClick={onDelete}>
              Remove
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Button type="submit" className="flex-1">
            {debt ? 'Save debt' : 'Add debt'}
          </Button>
          {debt ? (
            <Button variant="danger" onClick={() => setConfirmingDelete(true)}>
              Remove
            </Button>
          ) : (
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      )}
    </form>
  )
}
