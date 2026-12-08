import { formatMoney } from '../../domain/money.js'

function Stat({ label, value, tone = 'neutral' }) {
  const tones = {
    neutral: 'text-zinc-900 dark:text-zinc-100',
    income: 'text-emerald-600 dark:text-emerald-400',
    expense: 'text-rose-600 dark:text-rose-400',
    save: 'text-emerald-600 dark:text-emerald-400',
  }
  return (
    <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
      <p className="text-xs text-zinc-500 dark:text-zinc-400">{label}</p>
      <p className={`mt-0.5 text-lg font-semibold tabular ${tones[tone]}`}>{value}</p>
    </div>
  )
}

/**
 * The recap shown when a new month begins: last month's numbers and the
 * plain-language notes the review generated from them. Read-only — the point
 * is a glance back, not another place to edit.
 */
export default function MonthReview({ review, monthLabel, currency, onClose }) {
  const { totals, savedCents } = review

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-500 dark:text-zinc-400">Here's how {monthLabel} went.</p>

      <ul className="space-y-2">
        {review.notes.map((note, index) => (
          <li
            key={index}
            className="rounded-xl bg-zinc-50 px-3 py-2 text-sm text-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-200"
          >
            {note}
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Income" value={formatMoney(totals.incomeCents, currency)} tone="income" />
        <Stat label="Spent" value={formatMoney(totals.expenseCents, currency)} tone="expense" />
        <Stat label="Saved" value={formatMoney(savedCents, currency)} tone="save" />
        <Stat
          label="Net"
          value={formatMoney(totals.balanceCents, currency)}
          tone={totals.balanceCents < 0 ? 'expense' : 'neutral'}
        />
      </div>

      <button
        type="button"
        onClick={onClose}
        className="h-11 w-full rounded-xl bg-emerald-500 font-medium text-zinc-950 transition-colors hover:bg-emerald-400"
      >
        Got it
      </button>
    </div>
  )
}
