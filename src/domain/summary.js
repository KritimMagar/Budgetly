import { isInMonth } from './dates.js'
import { BUCKET_LABELS, EXPENSE_BUCKETS, findCategory } from './categories.js'
import { formatMoney, sumCents } from './money.js'
import { targetCentsFor } from './allocation.js'

/** All arithmetic here stays in integer cents; only percentages are floats. */

export function transactionsInMonth(transactions, monthKey) {
  return transactions.filter((transaction) => isInMonth(transaction.date, monthKey))
}

export function monthTotals(transactions) {
  let incomeCents = 0
  let expenseCents = 0
  for (const transaction of transactions) {
    if (transaction.type === 'income') incomeCents += transaction.amountCents
    else expenseCents += transaction.amountCents
  }
  return { incomeCents, expenseCents, balanceCents: incomeCents - expenseCents, count: transactions.length }
}

/**
 * Spend (or income) per category, largest first, with each slice's share of
 * the total as a 0-100 percentage.
 */
export function breakdownByCategory(transactions, categories, { type = 'expense' } = {}) {
  const totals = new Map()
  let totalCents = 0

  for (const transaction of transactions) {
    if (transaction.type !== type) continue
    totals.set(transaction.categoryId, (totals.get(transaction.categoryId) ?? 0) + transaction.amountCents)
    totalCents += transaction.amountCents
  }

  const rows = [...totals.entries()].map(([categoryId, cents]) => {
    const category = findCategory(categories, categoryId)
    return {
      categoryId,
      name: category?.name ?? 'Unknown',
      colorKey: category?.colorKey ?? 'violet',
      icon: category?.icon,
      cents,
      percent: totalCents === 0 ? 0 : (cents / totalCents) * 100,
    }
  })

  rows.sort((a, b) => (b.cents !== a.cents ? b.cents - a.cents : a.name.localeCompare(b.name)))
  return { rows, totalCents }
}

/** Months that actually hold data, newest first — used to offer quick jumps. */
export function monthsWithData(transactions) {
  const months = new Set(transactions.map((transaction) => transaction.date.slice(0, 7)))
  return [...months].sort().reverse()
}

/** Warn before the limit is actually breached, not only after. */
export const BUDGET_WARNING_THRESHOLD = 0.8

function budgetState(spentCents, budgetCents) {
  if (spentCents > budgetCents) return 'over'
  if (spentCents >= budgetCents * BUDGET_WARNING_THRESHOLD) return 'warning'
  return 'under'
}

/**
 * One row per expense category that either has a budget or was spent on this
 * month, so spending is visible before a limit exists. Budgeted rows carry
 * progress; the rest carry the amount spent and nothing to measure it against.
 *
 * Ordering: over budget first, then nearest the limit, then unbudgeted rows by
 * spend descending.
 */
export function budgetProgress(monthTransactions, budgets, categories) {
  const spentByCategory = new Map()
  for (const transaction of monthTransactions) {
    if (transaction.type !== 'expense') continue
    spentByCategory.set(
      transaction.categoryId,
      (spentByCategory.get(transaction.categoryId) ?? 0) + transaction.amountCents,
    )
  }

  const budgeted = []
  const unbudgeted = []
  let budgetedCents = 0
  let spentCents = 0

  for (const category of categories) {
    if (category.kind !== 'expense') continue

    const budgetCents = budgets[category.id]
    const spent = spentByCategory.get(category.id) ?? 0

    if (budgetCents) {
      budgetedCents += budgetCents
      spentCents += spent
      budgeted.push({
        categoryId: category.id,
        name: category.name,
        colorKey: category.colorKey,
        icon: category.icon,
        budgetCents,
        spentCents: spent,
        remainingCents: budgetCents - spent,
        percent: (spent / budgetCents) * 100,
        state: budgetState(spent, budgetCents),
      })
    } else if (spent > 0) {
      unbudgeted.push({
        categoryId: category.id,
        name: category.name,
        colorKey: category.colorKey,
        icon: category.icon,
        budgetCents: null,
        spentCents: spent,
        remainingCents: null,
        percent: null,
        state: 'unbudgeted',
      })
    }
  }

  // Trouble first: over budget, then closest to the limit.
  budgeted.sort((a, b) => (b.percent !== a.percent ? b.percent - a.percent : a.name.localeCompare(b.name)))
  unbudgeted.sort((a, b) =>
    b.spentCents !== a.spentCents ? b.spentCents - a.spentCents : a.name.localeCompare(b.name),
  )

  return {
    rows: [...budgeted, ...unbudgeted],
    totals: {
      budgetedCents,
      spentCents,
      remainingCents: budgetedCents - spentCents,
      overCount: budgeted.filter((row) => row.state === 'over').length,
    },
  }
}

/** Five categories plus the unused remainder — past six segments a ring stops being readable. */
export const MAX_DONUT_SLICES = 5

/**
 * The month's budget as a whole: one slice per budgeted category that was
 * spent on, plus whatever is left unspent. Slices are ordered largest first,
 * and the smallest are folded together rather than shaved into unreadable
 * slivers.
 *
 * Spending in categories with no limit is left out, because it is not part of
 * this whole — the same reason it stays out of the header total.
 */
export function budgetDonut(rows, totals) {
  const spent = rows
    .filter((row) => row.budgetCents !== null && row.spentCents > 0)
    .map((row) => ({
      key: row.categoryId,
      name: row.name,
      colorKey: row.colorKey,
      cents: row.spentCents,
    }))
    .sort((a, b) => (b.cents !== a.cents ? b.cents - a.cents : a.name.localeCompare(b.name)))

  let categories = spent
  if (spent.length > MAX_DONUT_SLICES) {
    const shown = spent.slice(0, MAX_DONUT_SLICES - 1)
    const folded = spent.slice(MAX_DONUT_SLICES - 1)
    categories = [
      ...shown,
      {
        key: 'folded',
        name: `${folded.length} smaller categories`,
        colorKey: null,
        cents: sumCents(folded.map((slice) => slice.cents)),
      },
    ]
  }

  // Overspending makes the whole bigger than the budget; there is no remainder.
  const whole = Math.max(totals.budgetedCents, totals.spentCents)
  const slices = [...categories]
  if (totals.remainingCents > 0) {
    slices.push({ key: 'remaining', name: 'Left to spend', colorKey: null, cents: totals.remainingCents })
  }

  return {
    slices: slices.map((slice) => ({ ...slice, percent: whole === 0 ? 0 : (slice.cents / whole) * 100 })),
    categoryCount: categories.length,
    usedPercent: totals.budgetedCents === 0 ? 0 : (totals.spentCents / totals.budgetedCents) * 100,
    overCents: Math.max(0, totals.spentCents - totals.budgetedCents),
  }
}

/**
 * The month's spending split into the 50/30/20 buckets and measured against
 * the allocation. The denominator is income, so a month with no income yet
 * has zero targets — the caller shows guidance rather than scary overspend.
 *
 * A bucket is "spend" (needs, wants) when staying under target is the goal, or
 * "save" (savings) when reaching target is. `onTrack` reads each the right way.
 */
export function bucketBreakdown(monthTransactions, categories, allocation, incomeCents) {
  const bucketById = new Map(categories.map((category) => [category.id, category.bucket]))

  const actual = { needs: 0, wants: 0, savings: 0 }
  for (const transaction of monthTransactions) {
    if (transaction.type !== 'expense') continue
    const bucket = bucketById.get(transaction.categoryId)
    if (bucket in actual) actual[bucket] += transaction.amountCents
  }

  const rows = EXPENSE_BUCKETS.map((bucket) => {
    const kind = bucket === 'savings' ? 'save' : 'spend'
    const targetPercent = allocation[bucket]
    const targetCents = targetCentsFor(incomeCents, targetPercent)
    const actualCents = actual[bucket]
    const onTrack = kind === 'save' ? actualCents >= targetCents : actualCents <= targetCents
    return {
      bucket,
      label: BUCKET_LABELS[bucket],
      kind,
      targetPercent,
      targetCents,
      actualCents,
      // Share of income this bucket actually took, for the bar fill.
      actualPercent: incomeCents > 0 ? (actualCents / incomeCents) * 100 : 0,
      onTrack,
    }
  })

  return { rows, incomeCents, hasIncome: incomeCents > 0 }
}

/**
 * How far each savings goal has come. Progress is every contribution ever made
 * toward it, across all months, since a goal is saved up over time. Reached
 * goals sort to the bottom so what still needs funding stays on top.
 */
export function goalsProgress(goals, transactions) {
  const savedByGoal = new Map()
  for (const transaction of transactions) {
    if (transaction.type !== 'expense' || !transaction.goalId) continue
    savedByGoal.set(transaction.goalId, (savedByGoal.get(transaction.goalId) ?? 0) + transaction.amountCents)
  }

  const rows = goals.map((goal) => {
    const savedCents = savedByGoal.get(goal.id) ?? 0
    const reached = savedCents >= goal.targetCents
    return {
      id: goal.id,
      name: goal.name,
      targetCents: goal.targetCents,
      savedCents,
      remainingCents: Math.max(goal.targetCents - savedCents, 0),
      percent: goal.targetCents === 0 ? 0 : Math.min((savedCents / goal.targetCents) * 100, 100),
      reached,
      contributionCount: transactions.filter(
        (t) => t.type === 'expense' && t.goalId === goal.id,
      ).length,
    }
  })

  rows.sort((a, b) => {
    if (a.reached !== b.reached) return a.reached ? 1 : -1
    if (b.percent !== a.percent) return b.percent - a.percent
    return a.name.localeCompare(b.name)
  })
  return rows
}

/**
 * How far each debt has been paid down. Progress is every repayment ever made
 * toward it, since a debt is cleared over time. Settled debts sort to the
 * bottom so what you still owe stays on top.
 */
export function debtsProgress(debts, transactions) {
  const paidByDebt = new Map()
  for (const transaction of transactions) {
    if (transaction.type !== 'expense' || !transaction.debtId) continue
    paidByDebt.set(transaction.debtId, (paidByDebt.get(transaction.debtId) ?? 0) + transaction.amountCents)
  }

  const rows = debts.map((debt) => {
    const paidCents = paidByDebt.get(debt.id) ?? 0
    const settled = paidCents >= debt.totalCents
    return {
      id: debt.id,
      name: debt.name,
      totalCents: debt.totalCents,
      paidCents,
      remainingCents: Math.max(debt.totalCents - paidCents, 0),
      percent: debt.totalCents === 0 ? 0 : Math.min((paidCents / debt.totalCents) * 100, 100),
      settled,
      repaymentCount: transactions.filter((t) => t.type === 'expense' && t.debtId === debt.id).length,
    }
  })

  rows.sort((a, b) => {
    if (a.settled !== b.settled) return a.settled ? 1 : -1
    // Most still owing first, so the biggest remaining debt leads.
    if (b.remainingCents !== a.remainingCents) return b.remainingCents - a.remainingCents
    return a.name.localeCompare(b.name)
  })
  return rows
}

/**
 * The end-of-month recap shown when a new month begins: last month's income,
 * spending, saving and balance, its bucket split, and a few plain-language
 * notes drawn from the numbers. Pure, so the wording is tested rather than
 * eyeballed; the currency is passed in only to format those notes.
 */
export function monthlyReview(monthTransactions, categories, allocation, currency = 'EUR') {
  const totals = monthTotals(monthTransactions)
  const buckets = bucketBreakdown(monthTransactions, categories, allocation, totals.incomeCents)
  const savings = buckets.rows.find((row) => row.bucket === 'savings')
  const savedCents = savings.actualCents
  const savingsRatePercent = totals.incomeCents > 0 ? (savedCents / totals.incomeCents) * 100 : 0

  const money = (cents) => formatMoney(cents, currency)
  const notes = []

  if (totals.balanceCents >= 0) {
    notes.push(`You finished ${money(totals.balanceCents)} ahead — income was ${money(totals.incomeCents)} against ${money(totals.expenseCents)} spent.`)
  } else {
    notes.push(`You spent ${money(-totals.balanceCents)} more than you earned — ${money(totals.expenseCents)} against ${money(totals.incomeCents)} of income.`)
  }

  if (savedCents <= 0) {
    notes.push(`You didn't set anything aside. Your target is ${savings.targetPercent}% of income.`)
  } else if (savings.onTrack) {
    notes.push(`You saved ${money(savedCents)} — ${Math.round(savingsRatePercent)}% of income, at or above your ${savings.targetPercent}% target. Nicely done.`)
  } else {
    notes.push(`You saved ${money(savedCents)} — ${Math.round(savingsRatePercent)}%, short of your ${savings.targetPercent}% target of ${money(savings.targetCents)}.`)
  }

  const wants = buckets.rows.find((row) => row.bucket === 'wants')
  if (totals.incomeCents > 0 && !wants.onTrack) {
    notes.push(`Wants came to ${money(wants.actualCents)}, over the ${money(wants.targetCents)} your ${wants.targetPercent}% target allows.`)
  }

  return {
    totals,
    savedCents,
    savingsRatePercent,
    buckets,
    notes,
    hasActivity: totals.count > 0,
  }
}