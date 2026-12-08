import { formatMoney } from '../../domain/money.js'

const BAR_TONE = {
  ok: 'bg-emerald-500',
  overspend: 'bg-rose-500',
  undersave: 'bg-amber-500',
}

function toneFor(row) {
  if (row.onTrack) return 'ok'
  return row.kind === 'save' ? 'undersave' : 'overspend'
}

/**
 * The month's spending against the 50/30/20 split: a row per bucket with its
 * target share, what actually went there, and a bar that fills to the share of
 * income it took. Needs and wants read well under target; savings reads well
 * at or over it.
 */
export default function AllocationPanel({ breakdown, currency, onEdit }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">How your money split</h2>
        <button
          type="button"
          onClick={onEdit}
          className="shrink-0 rounded-lg px-2 py-1 text-sm font-medium text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
        >
          Adjust split
        </button>
      </div>

      {!breakdown.hasIncome ? (
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Record some income this month to see how your spending measures up to your targets.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {breakdown.rows.map((row) => {
            const tone = toneFor(row)
            return (
              <li key={row.bucket}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium">
                    {row.label}
                    <span className="ml-2 text-xs text-zinc-500 dark:text-zinc-400">target {row.targetPercent}%</span>
                  </span>
                  <span className="shrink-0 text-sm tabular text-zinc-500 dark:text-zinc-400">
                    {formatMoney(row.actualCents, currency)} of {formatMoney(row.targetCents, currency)}
                  </span>
                </div>
                <div aria-hidden="true" className="mt-1.5 h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full ${BAR_TONE[tone]}`}
                    style={{ width: `${Math.min(Math.max(row.actualPercent, row.actualCents > 0 ? 2 : 0), 100)}%` }}
                  />
                </div>
                <p className={`mt-1 text-xs ${tone === 'ok' ? 'text-zinc-500 dark:text-zinc-400' : tone === 'undersave' ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {row.kind === 'save'
                    ? row.onTrack
                      ? 'On track for your savings target'
                      : `${formatMoney(row.targetCents - row.actualCents, currency)} short of your savings target`
                    : row.onTrack
                      ? `${formatMoney(row.targetCents - row.actualCents, currency)} under target`
                      : `${formatMoney(row.actualCents - row.targetCents, currency)} over target`}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
