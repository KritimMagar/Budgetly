import { EXPENSE_BUCKETS } from './categories.js'

/**
 * A 50/30/20-style split: a whole-number percentage for each expense bucket,
 * together making exactly 100. Stored in settings and compared against what
 * actually happened each month.
 */
export function isValidAllocation(value) {
  if (!value || typeof value !== 'object') return false
  let total = 0
  for (const bucket of EXPENSE_BUCKETS) {
    const percent = value[bucket]
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) return false
    total += percent
  }
  return total === 100
}

/**
 * Checks a draft split from the settings form.
 *
 * @returns {{ok: true, value: {needs:number,wants:number,savings:number}}
 *   | {ok: false, error: string}}
 */
export function validateAllocation(draft) {
  const value = {}
  for (const bucket of EXPENSE_BUCKETS) {
    const raw = draft?.[bucket]
    const percent = typeof raw === 'string' ? Number(raw.trim()) : raw
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      return { ok: false, error: 'Each share must be a whole number from 0 to 100' }
    }
    value[bucket] = percent
  }
  const total = value.needs + value.wants + value.savings
  if (total !== 100) return { ok: false, error: `The three shares must add up to 100% (they make ${total}%)` }
  return { ok: true, value }
}

/** The target amount in cents for a bucket, given the month's income. */
export function targetCentsFor(incomeCents, allocationPercent) {
  return Math.round((incomeCents * allocationPercent) / 100)
}
