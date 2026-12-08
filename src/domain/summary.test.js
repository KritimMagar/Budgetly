import { describe, it, expect } from 'vitest'
import {
  breakdownByCategory,
  bucketBreakdown,
  budgetDonut,
  budgetProgress,
  debtsProgress,
  goalsProgress,
  monthTotals,
  monthlyReview,
  monthsWithData,
  transactionsInMonth,
} from './summary.js'
import { createDefaultCategories } from './categories.js'

const categories = createDefaultCategories()

const txn = (over) => ({
  id: Math.random().toString(36),
  amountCents: 1000,
  type: 'expense',
  categoryId: 'cat_food',
  date: '2026-09-10',
  time: '12:00',
  note: '',
  ...over,
})

describe('transactionsInMonth', () => {
  it('includes both month boundaries and excludes neighbours', () => {
    const all = [
      txn({ date: '2026-08-31' }),
      txn({ date: '2026-09-01' }),
      txn({ date: '2026-09-30' }),
      txn({ date: '2026-10-01' }),
    ]
    expect(transactionsInMonth(all, '2026-09').map((t) => t.date)).toEqual(['2026-09-01', '2026-09-30'])
  })
})

describe('monthTotals', () => {
  it('separates income from expenses and derives the balance', () => {
    const totals = monthTotals([
      txn({ type: 'income', amountCents: 250000 }),
      txn({ amountCents: 1250 }),
      txn({ amountCents: 829 }),
    ])
    expect(totals).toEqual({ incomeCents: 250000, expenseCents: 2079, balanceCents: 247921, count: 3 })
  })

  it('reports zeroes for an empty month and allows a negative balance', () => {
    expect(monthTotals([])).toEqual({ incomeCents: 0, expenseCents: 0, balanceCents: 0, count: 0 })
    expect(monthTotals([txn({ amountCents: 500 })]).balanceCents).toBe(-500)
  })
})

describe('breakdownByCategory', () => {
  it('groups expenses by category, largest first, with shares that sum to 100', () => {
    const { rows, totalCents } = breakdownByCategory(
      [
        txn({ categoryId: 'cat_food', amountCents: 2500 }),
        txn({ categoryId: 'cat_food', amountCents: 2500 }),
        txn({ categoryId: 'cat_rent', amountCents: 5000 }),
        txn({ categoryId: 'cat_fun', amountCents: 10000 }),
        txn({ categoryId: 'cat_food', type: 'income', amountCents: 99999 }),
      ],
      categories,
    )

    expect(totalCents).toBe(20000)
    expect(rows.map((row) => [row.name, row.cents, row.percent])).toEqual([
      ['Fun', 10000, 50],
      ['Food', 5000, 25],
      ['Rent', 5000, 25],
    ])
    expect(rows.reduce((sum, row) => sum + row.percent, 0)).toBe(100)
  })

  it('can break down income instead, and stays empty when nothing matches', () => {
    const income = breakdownByCategory([txn({ type: 'income', amountCents: 700 })], categories, { type: 'income' })
    expect(income.rows).toHaveLength(1)
    expect(breakdownByCategory([], categories).rows).toEqual([])
    expect(breakdownByCategory([], categories).totalCents).toBe(0)
  })

  it('labels a category that no longer exists rather than dropping its spend', () => {
    const { rows } = breakdownByCategory([txn({ categoryId: 'cat_gone' })], categories)
    expect(rows[0]).toMatchObject({ name: 'Unknown', cents: 1000 })
  })
})

describe('monthsWithData', () => {
  it('lists distinct months newest first', () => {
    expect(
      monthsWithData([txn({ date: '2026-09-10' }), txn({ date: '2026-07-01' }), txn({ date: '2026-09-30' })]),
    ).toEqual(['2026-09', '2026-07'])
  })
})

describe('budgetProgress', () => {
  const budgets = { cat_food: 20000, cat_fun: 5000, cat_rent: 100000 }

  it('reports spend, remainder and state per budgeted category', () => {
    const { rows } = budgetProgress(
      [
        txn({ categoryId: 'cat_food', amountCents: 5000 }),
        txn({ categoryId: 'cat_fun', amountCents: 6000 }),
        txn({ categoryId: 'cat_rent', amountCents: 80000 }),
      ],
      budgets,
      categories,
    )

    expect(rows.map((row) => [row.name, row.spentCents, row.remainingCents, row.state])).toEqual([
      ['Fun', 6000, -1000, 'over'],
      ['Rent', 80000, 20000, 'warning'],
      ['Food', 5000, 15000, 'under'],
    ])
  })

  it('warns from 80% and only counts expenses', () => {
    const at80 = budgetProgress([txn({ categoryId: 'cat_fun', amountCents: 4000 })], budgets, categories)
    expect(at80.rows.find((row) => row.name === 'Fun').state).toBe('warning')

    const justUnder = budgetProgress([txn({ categoryId: 'cat_fun', amountCents: 3999 })], budgets, categories)
    expect(justUnder.rows.find((row) => row.name === 'Fun').state).toBe('under')

    const income = budgetProgress(
      [txn({ categoryId: 'cat_fun', type: 'income', amountCents: 9999 })],
      budgets,
      categories,
    )
    expect(income.rows.find((row) => row.name === 'Fun').spentCents).toBe(0)
  })

  it('exactly on the limit is not yet over', () => {
    const { rows } = budgetProgress([txn({ categoryId: 'cat_fun', amountCents: 5000 })], budgets, categories)
    const fun = rows.find((row) => row.name === 'Fun')
    expect(fun.state).toBe('warning')
    expect(fun.remainingCents).toBe(0)
  })

  it('lists a category spent on without a limit, and leaves it out of the totals', () => {
    const { rows, totals } = budgetProgress(
      [txn({ categoryId: 'cat_bills', amountCents: 9999 }), txn({ categoryId: 'cat_food', amountCents: 5000 })],
      { cat_food: 20000 },
      categories,
    )

    expect(rows.map((row) => [row.name, row.state, row.spentCents])).toEqual([
      ['Food', 'under', 5000],
      ['Bills', 'unbudgeted', 9999],
    ])
    // The header reads "spent of budgeted", so unbudgeted spend stays out of it.
    expect(totals).toEqual({ budgetedCents: 20000, spentCents: 5000, remainingCents: 15000, overCount: 0 })
  })

  it('gives an unbudgeted row nothing to measure progress against', () => {
    const { rows } = budgetProgress([txn({ categoryId: 'cat_food', amountCents: 5000 })], {}, categories)
    expect(rows[0]).toMatchObject({
      name: 'Food',
      state: 'unbudgeted',
      spentCents: 5000,
      budgetCents: null,
      remainingCents: null,
      percent: null,
    })
  })

  it('orders budgeted rows first, then unbudgeted ones by spend', () => {
    const { rows } = budgetProgress(
      [
        txn({ categoryId: 'cat_rent', amountCents: 95000 }),
        txn({ categoryId: 'cat_fun', amountCents: 2400 }),
        txn({ categoryId: 'cat_bills', amountCents: 6340 }),
        txn({ categoryId: 'cat_food', amountCents: 8185 }),
      ],
      { cat_bills: 6000, cat_food: 25000 },
      categories,
    )

    expect(rows.map((row) => row.name)).toEqual(['Bills', 'Food', 'Rent', 'Fun'])
  })

  it('lists a budgeted category that has not been spent on, but not an untouched one', () => {
    const { rows } = budgetProgress([], { cat_food: 20000 }, categories)
    expect(rows.map((row) => [row.name, row.spentCents])).toEqual([['Food', 0]])
  })

  it('has nothing to report with no budgets and no spending', () => {
    const { rows, totals } = budgetProgress([], {}, categories)
    expect(rows).toEqual([])
    expect(totals.budgetedCents).toBe(0)
  })

  it('never lists an income category, however it was spent', () => {
    const { rows } = budgetProgress(
      [txn({ categoryId: 'cat_salary', amountCents: 5000 }), txn({ categoryId: 'cat_salary', type: 'income', amountCents: 900 })],
      {},
      categories,
    )
    expect(rows).toEqual([])
  })
})

describe('budgetDonut', () => {
  const build = (spend, budgets) => {
    const { rows, totals } = budgetProgress(
      Object.entries(spend).map(([categoryId, amountCents]) => txn({ categoryId, amountCents })),
      budgets,
      categories,
    )
    return budgetDonut(rows, totals)
  }

  it('splits the budget into category spend plus what is left', () => {
    const donut = build({ cat_food: 5000, cat_fun: 2500 }, { cat_food: 20000, cat_fun: 5000 })

    expect(donut.slices.map((slice) => [slice.name, slice.cents])).toEqual([
      ['Food', 5000],
      ['Fun', 2500],
      ['Left to spend', 17500],
    ])
    // Slices are shares of the whole budget, so they add up to 100%.
    expect(donut.slices.reduce((sum, slice) => sum + slice.percent, 0)).toBeCloseTo(100)
    expect(donut.usedPercent).toBe(30)
    expect(donut.overCents).toBe(0)
  })

  it('drops the remainder and reports the overspend once the budget is passed', () => {
    const donut = build({ cat_food: 25000 }, { cat_food: 20000 })

    expect(donut.slices.map((slice) => slice.name)).toEqual(['Food'])
    expect(donut.slices[0].percent).toBe(100)
    expect(donut.usedPercent).toBe(125)
    expect(donut.overCents).toBe(5000)
  })

  it('leaves out categories with no limit, and those with a limit but no spend', () => {
    const donut = build({ cat_rent: 90000, cat_food: 5000 }, { cat_food: 20000, cat_fun: 5000 })

    expect(donut.slices.map((slice) => slice.name)).toEqual(['Food', 'Left to spend'])
    expect(donut.categoryCount).toBe(1)
  })

  it('folds the smallest together rather than drawing unreadable slivers', () => {
    const donut = build(
      { cat_food: 6000, cat_rent: 5000, cat_transport: 4000, cat_bills: 3000, cat_fun: 200, cat_health: 100 },
      { cat_food: 9000, cat_rent: 9000, cat_transport: 9000, cat_bills: 9000, cat_fun: 9000, cat_health: 9000 },
    )

    expect(donut.categoryCount).toBe(5)
    expect(donut.slices.map((slice) => slice.name)).toEqual([
      'Food', 'Rent', 'Transport', 'Bills', '2 smaller categories', 'Left to spend',
    ])
    expect(donut.slices[4].cents).toBe(300)
    expect(donut.slices[4].colorKey).toBe(null)
  })

  it('stays at zero when nothing is budgeted', () => {
    const donut = build({ cat_food: 5000 }, {})
    expect(donut.slices).toEqual([])
    expect(donut.usedPercent).toBe(0)
    expect(donut.overCents).toBe(0)
  })
})

describe('bucketBreakdown', () => {
  const allocation = { needs: 50, wants: 30, savings: 20 }
  // Food/Rent are needs, Fun is wants, Savings is the savings bucket.
  const rows = [
    txn({ categoryId: 'cat_food', amountCents: 40000 }),
    txn({ categoryId: 'cat_fun', amountCents: 20000 }),
    txn({ categoryId: 'cat_savings', amountCents: 20000 }),
    txn({ categoryId: 'cat_salary', type: 'income', amountCents: 100000 }),
  ]

  it('sums each bucket and measures it against its share of income', () => {
    const { rows: out, hasIncome } = bucketBreakdown(rows, categories, allocation, 100000)
    const by = Object.fromEntries(out.map((r) => [r.bucket, r]))

    expect(hasIncome).toBe(true)
    expect(by.needs).toMatchObject({ actualCents: 40000, targetCents: 50000, kind: 'spend', onTrack: true })
    expect(by.wants).toMatchObject({ actualCents: 20000, targetCents: 30000, kind: 'spend', onTrack: true })
    // Saving is on track when it reaches the target, not when it stays under.
    expect(by.savings).toMatchObject({ actualCents: 20000, targetCents: 20000, kind: 'save', onTrack: true })
  })

  it('flags a spend bucket over target and a savings bucket under target', () => {
    const over = [
      txn({ categoryId: 'cat_fun', amountCents: 40000 }),
      txn({ categoryId: 'cat_savings', amountCents: 5000 }),
      txn({ categoryId: 'cat_salary', type: 'income', amountCents: 100000 }),
    ]
    const by = Object.fromEntries(bucketBreakdown(over, categories, allocation, 100000).rows.map((r) => [r.bucket, r]))
    expect(by.wants.onTrack).toBe(false)
    expect(by.savings.onTrack).toBe(false)
  })

  it('reports no income rather than painting every bucket over', () => {
    const { hasIncome, rows: out } = bucketBreakdown(
      [txn({ categoryId: 'cat_food', amountCents: 5000 })],
      categories,
      allocation,
      0,
    )
    expect(hasIncome).toBe(false)
    expect(out.every((r) => r.targetCents === 0)).toBe(true)
  })
})

describe('goalsProgress', () => {
  const goals = [
    { id: 'goal_mac', name: 'MacBook', targetCents: 200000, createdAt: 1 },
    { id: 'goal_trip', name: 'Trip', targetCents: 100000, createdAt: 2 },
  ]
  const contribs = [
    txn({ categoryId: 'cat_savings', amountCents: 50000, goalId: 'goal_mac' }),
    txn({ categoryId: 'cat_savings', amountCents: 30000, goalId: 'goal_mac', date: '2026-10-05' }),
    txn({ categoryId: 'cat_savings', amountCents: 100000, goalId: 'goal_trip' }),
    // A plain savings expense with no goal link is not counted toward any goal.
    txn({ categoryId: 'cat_savings', amountCents: 9999 }),
  ]

  it('sums contributions per goal across all months', () => {
    const rows = goalsProgress(goals, contribs)
    const mac = rows.find((r) => r.id === 'goal_mac')
    expect(mac).toMatchObject({ savedCents: 80000, remainingCents: 120000, reached: false, contributionCount: 2 })
    expect(Math.round(mac.percent)).toBe(40)
  })

  it('caps percentage at 100 and sorts reached goals last', () => {
    const rows = goalsProgress(goals, contribs)
    expect(rows.map((r) => r.id)).toEqual(['goal_mac', 'goal_trip'])
    const trip = rows.find((r) => r.id === 'goal_trip')
    expect(trip).toMatchObject({ reached: true, remainingCents: 0 })
    expect(trip.percent).toBe(100)
  })

  it('ignores a non-expense transaction that happens to carry a goalId', () => {
    const rows = goalsProgress(goals, [txn({ type: 'income', amountCents: 5000, goalId: 'goal_mac' })])
    expect(rows.find((r) => r.id === 'goal_mac').savedCents).toBe(0)
  })
})

describe('monthlyReview', () => {
  const allocation = { needs: 50, wants: 30, savings: 20 }

  it('summarises a strong month: ahead and saving on target', () => {
    const review = monthlyReview(
      [
        txn({ categoryId: 'cat_salary', type: 'income', amountCents: 200000 }),
        txn({ categoryId: 'cat_food', amountCents: 40000 }),
        txn({ categoryId: 'cat_savings', amountCents: 40000, goalId: 'goal_mac' }),
      ],
      categories,
      allocation,
      'EUR',
    )
    expect(review.savedCents).toBe(40000)
    expect(Math.round(review.savingsRatePercent)).toBe(20)
    expect(review.notes[0]).toMatch(/ahead/i)
    expect(review.notes.some((n) => /at or above your 20% target/i.test(n))).toBe(true)
  })

  it('calls out an overspent, under-saved month', () => {
    const review = monthlyReview(
      [
        txn({ categoryId: 'cat_salary', type: 'income', amountCents: 100000 }),
        txn({ categoryId: 'cat_fun', amountCents: 120000 }),
      ],
      categories,
      allocation,
      'EUR',
    )
    expect(review.notes[0]).toMatch(/more than you earned/i)
    expect(review.notes.some((n) => /didn't set anything aside/i.test(n))).toBe(true)
    expect(review.notes.some((n) => /Wants came to/i.test(n))).toBe(true)
  })

  it('knows whether the month had any activity at all', () => {
    expect(monthlyReview([], categories, allocation).hasActivity).toBe(false)
  })
})

describe('debtsProgress', () => {
  const debts = [
    { id: 'debt_a', name: 'Alex', totalCents: 100000, createdAt: 1 },
    { id: 'debt_b', name: 'Bank', totalCents: 500000, createdAt: 2 },
  ]
  const repayments = [
    txn({ categoryId: 'cat_debt', amountCents: 40000, debtId: 'debt_a' }),
    txn({ categoryId: 'cat_debt', amountCents: 10000, debtId: 'debt_a', date: '2026-10-02' }),
    txn({ categoryId: 'cat_debt', amountCents: 500000, debtId: 'debt_b' }),
    // A plain Debt expense with no link is not counted toward any debt.
    txn({ categoryId: 'cat_debt', amountCents: 7777 }),
  ]

  it('sums repayments per debt across all months', () => {
    const rows = debtsProgress(debts, repayments)
    const alex = rows.find((r) => r.id === 'debt_a')
    expect(alex).toMatchObject({ paidCents: 50000, remainingCents: 50000, settled: false, repaymentCount: 2 })
    expect(Math.round(alex.percent)).toBe(50)
  })

  it('caps at 100, marks a cleared debt settled and sorts it last', () => {
    const rows = debtsProgress(debts, repayments)
    expect(rows.map((r) => r.id)).toEqual(['debt_a', 'debt_b'])
    const bank = rows.find((r) => r.id === 'debt_b')
    expect(bank).toMatchObject({ settled: true, remainingCents: 0 })
    expect(bank.percent).toBe(100)
  })

  it('ignores a non-expense carrying a debtId', () => {
    const rows = debtsProgress(debts, [txn({ type: 'income', amountCents: 5000, debtId: 'debt_a' })])
    expect(rows.find((r) => r.id === 'debt_a').paidCents).toBe(0)
  })

  it('orders by most still owed first', () => {
    const rows = debtsProgress(
      [
        { id: 'small', name: 'Small', totalCents: 10000, createdAt: 1 },
        { id: 'big', name: 'Big', totalCents: 90000, createdAt: 2 },
      ],
      [],
    )
    expect(rows.map((r) => r.id)).toEqual(['big', 'small'])
  })
})
