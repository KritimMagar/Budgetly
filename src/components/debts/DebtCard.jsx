import { Check, HandCoins } from 'lucide-react'
import Button from '../ui/Button.jsx'
import { formatMoney } from '../../domain/money.js'
import { colorFor } from '../../domain/palette.js'

/**
 * One debt: how much is paid off against the total, and what's still owed. A
 * cleared debt turns green and done; otherwise it reads in a warm "owing" tone.
 */
export default function DebtCard({ row, currency, theme, onRepay, onEdit }) {
  const color = row.settled ? colorFor('green', theme) : colorFor('orange', theme)

  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
          style={{ backgroundColor: `${color}22` }}
        >
          {row.settled ? (
            <Check size={20} color={color} strokeWidth={2.4} />
          ) : (
            <HandCoins size={20} color={color} strokeWidth={1.9} />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="truncate font-semibold">{row.name}</h2>
            <button
              type="button"
              onClick={() => onEdit(row.id)}
              className="shrink-0 rounded-lg px-2 py-1 text-sm font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              Edit
            </button>
          </div>
          <p className="text-sm tabular text-zinc-500 dark:text-zinc-400">
            {formatMoney(row.paidCents, currency)} paid of {formatMoney(row.totalCents, currency)}
          </p>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800"
      >
        <div className="h-full rounded-full" style={{ width: `${Math.max(row.percent, row.paidCents > 0 ? 2 : 0)}%`, backgroundColor: color }} />
      </div>

      <div className="mt-2 flex items-center justify-between gap-3">
        <p className={`text-sm tabular ${row.settled ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
          {row.settled
            ? 'Paid off — all settled'
            : `${formatMoney(row.remainingCents, currency)} still owed · ${Math.round(row.percent)}%`}
        </p>
        {row.settled ? null : (
          <Button size="sm" onClick={() => onRepay(row.id)}>
            Record payment
          </Button>
        )}
      </div>
    </section>
  )
}
