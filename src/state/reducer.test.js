import { describe, it, expect } from 'vitest'
import { reducer } from './reducer.js'
import { createEmptyState } from '../domain/schema.js'
import { DEBT_CATEGORY_ID, FALLBACK_CATEGORY_IDS, OTHER_CATEGORY_ID, SAVINGS_CATEGORY_ID } from '../domain/categories.js'
import * as actions from './actions.js'

const VALID = {
  amountCents: 1250,
  type: 'expense',
  categoryId: 'cat_food',
  date: '2026-09-10',
  time: '14:35',
  note: 'Lunch',
}

function stateWith(...transactionValues) {
  return transactionValues.reduce(
    (state, value, index) => reducer(state, actions.addTransaction(value, 1000 + index)),
    createEmptyState(),
  )
}

describe('transaction/add', () => {
  it('stores a validated transaction with an id and timestamps', () => {
    const state = stateWith(VALID)
    expect(state.transactions).toHaveLength(1)
    expect(state.transactions[0]).toMatchObject({ ...VALID, createdAt: 1000, updatedAt: 1000 })
    expect(state.transactions[0].id).toMatch(/^txn_/)
  })

  it('refuses payloads that would corrupt the store', () => {
    const base = createEmptyState()
    const bad = [
      { ...VALID, amountCents: -500 },
      { ...VALID, amountCents: 0 },
      { ...VALID, amountCents: 12.5 },
      { ...VALID, type: 'transfer' },
      { ...VALID, date: '2026-02-30' },
      { ...VALID, time: '24:00' },
      { ...VALID, time: undefined },
      { ...VALID, categoryId: 'cat_missing' },
      // An expense filed under an income category, and the reverse.
      { ...VALID, categoryId: 'cat_salary' },
      { ...VALID, type: 'income', categoryId: 'cat_food' },
    ]
    for (const value of bad) {
      expect(reducer(base, actions.addTransaction(value)).transactions, JSON.stringify(value)).toHaveLength(0)
    }
  })
})

describe('transaction/update', () => {
  it('applies changes while keeping id and createdAt', () => {
    const state = stateWith(VALID)
    const { id } = state.transactions[0]
    const next = reducer(state, actions.updateTransaction(id, { amountCents: 999, note: 'Dinner' }, 2000))

    expect(next.transactions[0]).toMatchObject({ id, amountCents: 999, note: 'Dinner', createdAt: 1000, updatedAt: 2000 })
  })

  it('ignores unknown ids and invalid changes', () => {
    const state = stateWith(VALID)
    const { id } = state.transactions[0]
    expect(reducer(state, actions.updateTransaction('nope', { amountCents: 1 }))).toBe(state)
    expect(reducer(state, actions.updateTransaction(id, { amountCents: -1 }))).toBe(state)
    expect(reducer(state, actions.updateTransaction(id, { categoryId: 'cat_missing' }))).toBe(state)
  })
})

describe('transaction/delete', () => {
  it('removes the transaction and leaves state alone for unknown ids', () => {
    const state = stateWith(VALID)
    const { id } = state.transactions[0]
    expect(reducer(state, actions.deleteTransaction(id)).transactions).toHaveLength(0)
    expect(reducer(state, actions.deleteTransaction('nope'))).toBe(state)
  })
})

describe('categories', () => {
  it('adds with a colour, an icon and a kind', () => {
    const added = reducer(
      createEmptyState(),
      actions.addCategory('  Books  ', 'expense', { colorKey: 'red', icon: 'book-open' }),
    )
    const category = added.categories.at(-1)
    expect(category).toMatchObject({
      name: 'Books',
      kind: 'expense',
      colorKey: 'red',
      icon: 'book-open',
      builtin: false,
    })

    // Unknown slot and unknown icon are both replaced rather than stored.
    const fallback = reducer(
      createEmptyState(),
      actions.addCategory('Pets', 'expense', { colorKey: '#ff0000', icon: 'not-an-icon' }),
    )
    // Expense has more defaults than palette slots, so an invalid one wraps round.
    expect(fallback.categories.at(-1)).toMatchObject({ colorKey: 'orange', icon: 'tag' })

    // A category has to be one kind or the other.
    const base = createEmptyState()
    expect(reducer(base, actions.addCategory('Savings', 'transfer', { colorKey: 'red' }))).toBe(base)
  })

  it('updates a name, an icon, or both', () => {
    const added = reducer(createEmptyState(), actions.addCategory('Books', 'expense', { icon: 'book-open' }))
    const { id } = added.categories.at(-1)

    expect(reducer(added, actions.updateCategory(id, { name: 'Reading' })).categories.at(-1)).toMatchObject({
      name: 'Reading',
      icon: 'book-open',
    })
    expect(reducer(added, actions.updateCategory(id, { icon: 'music' })).categories.at(-1)).toMatchObject({
      name: 'Books',
      icon: 'music',
    })
    expect(
      reducer(added, actions.updateCategory(id, { name: 'Reading', icon: 'music' })).categories.at(-1),
    ).toMatchObject({ name: 'Reading', icon: 'music' })

    // Nothing usable in the patch leaves the state untouched.
    expect(reducer(added, actions.updateCategory(id, { name: '   ' }))).toBe(added)
    expect(reducer(added, actions.updateCategory(id, { icon: 'nope' }))).toBe(added)
    expect(reducer(added, actions.updateCategory(id, {}))).toBe(added)
    expect(reducer(added, actions.updateCategory('cat_missing', { name: 'X' }))).toBe(added)
  })

  it('moves transactions and drops the budget when a category is deleted', () => {
    let state = stateWith(VALID, { ...VALID, categoryId: 'cat_rent', amountCents: 90000 })
    state = reducer(state, actions.setBudget('cat_food', 30000))

    const next = reducer(state, actions.deleteCategory('cat_food', 'cat_rent'))

    expect(next.categories.some((category) => category.id === 'cat_food')).toBe(false)
    expect(next.transactions.every((transaction) => transaction.categoryId === 'cat_rent')).toBe(true)
    expect(next.budgets).toEqual({})
  })

  it('falls back to Other when the target is unusable', () => {
    const state = stateWith(VALID)
    const next = reducer(state, actions.deleteCategory('cat_food', 'cat_gone'))
    expect(next.transactions[0].categoryId).toBe(OTHER_CATEGORY_ID)
  })

  it('refuses to move spending into an income category', () => {
    const state = stateWith(VALID)
    const next = reducer(state, actions.deleteCategory('cat_food', 'cat_salary'))
    expect(next.transactions[0].categoryId).toBe(OTHER_CATEGORY_ID)
  })

  it('keeps income transactions inside income categories when one is deleted', () => {
    const state = stateWith({ ...VALID, type: 'income', categoryId: 'cat_gift' })
    const next = reducer(state, actions.deleteCategory('cat_gift', 'cat_freelance'))
    expect(next.transactions[0].categoryId).toBe('cat_freelance')
  })

  it('never deletes either fallback, because transactions need somewhere to land', () => {
    for (const fallbackId of Object.values(FALLBACK_CATEGORY_IDS)) {
      const state = createEmptyState()
      expect(reducer(state, actions.deleteCategory(fallbackId, 'cat_food')), fallbackId).toBe(state)
    }
  })
})

describe('budget/set', () => {
  it('sets, overwrites and clears a budget', () => {
    let state = reducer(createEmptyState(), actions.setBudget('cat_food', 30000))
    expect(state.budgets).toEqual({ cat_food: 30000 })

    state = reducer(state, actions.setBudget('cat_food', 45000))
    expect(state.budgets).toEqual({ cat_food: 45000 })

    expect(reducer(state, actions.setBudget('cat_food', null)).budgets).toEqual({})
    expect(reducer(state, actions.setBudget('cat_food', -1)).budgets).toEqual({})
  })

  it('ignores unknown categories, and income categories, which have no limit', () => {
    const state = createEmptyState()
    expect(reducer(state, actions.setBudget('cat_missing', 100))).toBe(state)
    expect(reducer(state, actions.setBudget('cat_salary', 100))).toBe(state)
  })
})

describe('settings/update', () => {
  it('accepts a currency code and a known theme', () => {
    const state = createEmptyState()
    expect(reducer(state, actions.updateSettings({ currency: 'usd' })).settings.currency).toBe('USD')
    expect(reducer(state, actions.updateSettings({ theme: 'light' })).settings.theme).toBe('light')
  })

  it('ignores nonsense rather than storing it', () => {
    const state = createEmptyState()
    expect(reducer(state, actions.updateSettings({ currency: 'euros' }))).toBe(state)
    expect(reducer(state, actions.updateSettings({ theme: 'neon' }))).toBe(state)
  })
})

describe('state/replace', () => {
  it('normalizes whatever it is given', () => {
    const next = reducer(createEmptyState(), actions.replaceState({ transactions: 'nope' }))
    expect(next.transactions).toEqual([])
    expect(next.settings.currency).toBe('EUR')
  })
})

describe('category buckets', () => {
  it('gives a new expense category the wants bucket unless told otherwise', () => {
    const base = createEmptyState()
    expect(reducer(base, actions.addCategory('Pets', 'expense')).categories.at(-1).bucket).toBe('wants')
    expect(reducer(base, actions.addCategory('Rent 2', 'expense', { bucket: 'needs' })).categories.at(-1).bucket).toBe('needs')
    // Income categories never carry a bucket.
    expect(reducer(base, actions.addCategory('Bonus', 'income', { bucket: 'needs' })).categories.at(-1).bucket).toBe(null)
  })

  it('moves a category between buckets, but refuses an invalid or locked change', () => {
    const base = createEmptyState()
    expect(reducer(base, actions.updateCategory('cat_fun', { bucket: 'needs' })).categories.find((c) => c.id === 'cat_fun').bucket).toBe('needs')
    // Savings is locked to its own bucket.
    expect(reducer(base, actions.updateCategory(SAVINGS_CATEGORY_ID, { bucket: 'wants' }))).toBe(base)
    // Income has no bucket to set, and nonsense is refused.
    expect(reducer(base, actions.updateCategory('cat_salary', { bucket: 'needs' }))).toBe(base)
    expect(reducer(base, actions.updateCategory('cat_fun', { bucket: 'luxuries' }))).toBe(base)
  })

  it('never deletes the Savings category, since contributions live there', () => {
    const base = createEmptyState()
    expect(reducer(base, actions.deleteCategory(SAVINGS_CATEGORY_ID, 'cat_food'))).toBe(base)
  })

  it('never deletes the Debt category, since repayments live there', () => {
    const base = createEmptyState()
    expect(reducer(base, actions.deleteCategory(DEBT_CATEGORY_ID, 'cat_food'))).toBe(base)
  })
})

describe('allocation and the review marker', () => {
  it('stores a valid split and rejects one that does not total 100', () => {
    const base = createEmptyState()
    expect(reducer(base, actions.updateSettings({ allocation: { needs: 60, wants: 25, savings: 15 } })).settings.allocation)
      .toEqual({ needs: 60, wants: 25, savings: 15 })
    expect(reducer(base, actions.updateSettings({ allocation: { needs: 60, wants: 25, savings: 25 } }))).toBe(base)
  })

  it('remembers the month the review was last seen, and can clear it', () => {
    const base = createEmptyState()
    const seen = reducer(base, actions.updateSettings({ lastSeenMonth: '2026-11' }))
    expect(seen.settings.lastSeenMonth).toBe('2026-11')
    expect(reducer(seen, actions.updateSettings({ lastSeenMonth: null })).settings.lastSeenMonth).toBe(null)
    expect(reducer(base, actions.updateSettings({ lastSeenMonth: 'nope' }))).toBe(base)
  })
})

describe('goals', () => {
  it('adds, renames and retargets a goal', () => {
    const added = reducer(createEmptyState(), actions.addGoal('  MacBook  ', 200000, 1000))
    const goal = added.goals.at(-1)
    expect(goal).toMatchObject({ name: 'MacBook', targetCents: 200000, createdAt: 1000 })
    expect(goal.id).toMatch(/^goal_/)

    expect(reducer(added, actions.updateGoal(goal.id, { name: 'MacBook Pro' })).goals.at(-1).name).toBe('MacBook Pro')
    expect(reducer(added, actions.updateGoal(goal.id, { targetCents: 250000 })).goals.at(-1).targetCents).toBe(250000)
    expect(reducer(added, actions.updateGoal(goal.id, { targetCents: 0 }))).toBe(added)
    expect(reducer(added, actions.updateGoal(goal.id, { name: '  ' }))).toBe(added)
  })

  it('refuses a goal with no name or a non-positive target', () => {
    const base = createEmptyState()
    expect(reducer(base, actions.addGoal('', 1000)).goals).toEqual([])
    expect(reducer(base, actions.addGoal('Trip', 0)).goals).toEqual([])
    expect(reducer(base, actions.addGoal('Trip', -500)).goals).toEqual([])
  })

  it('records a contribution as a Savings expense linked to the goal', () => {
    let state = reducer(createEmptyState(), actions.addGoal('MacBook', 200000, 1))
    const { id } = state.goals.at(-1)
    state = reducer(
      state,
      actions.contributeToGoal(id, { amountCents: 50000, date: '2026-12-01', time: '09:00', note: 'MacBook' }, 2000),
    )

    const contribution = state.transactions[0]
    expect(contribution).toMatchObject({
      amountCents: 50000,
      type: 'expense',
      categoryId: SAVINGS_CATEGORY_ID,
      goalId: id,
    })
  })

  it('drops a goalId that names no goal, leaving a plain Savings expense', () => {
    const state = reducer(
      createEmptyState(),
      actions.contributeToGoal('goal_gone', { amountCents: 50000, date: '2026-12-01', time: '09:00', note: '' }, 1),
    )
    expect(state.transactions[0].categoryId).toBe(SAVINGS_CATEGORY_ID)
    expect(state.transactions[0].goalId).toBe(null)
  })

  it('a normal transaction is stored with a null goalId', () => {
    const state = reducer(createEmptyState(), actions.addTransaction(VALID, 1))
    expect(state.transactions[0].goalId).toBe(null)
  })

  it('deleting a goal keeps its contributions but cuts their link', () => {
    let state = reducer(createEmptyState(), actions.addGoal('MacBook', 200000, 1))
    const { id } = state.goals.at(-1)
    state = reducer(state, actions.contributeToGoal(id, { amountCents: 50000, date: '2026-12-01', time: '09:00', note: '' }, 2))

    const after = reducer(state, actions.deleteGoal(id))
    expect(after.goals).toEqual([])
    expect(after.transactions).toHaveLength(1)
    expect(after.transactions[0]).toMatchObject({ amountCents: 50000, categoryId: SAVINGS_CATEGORY_ID, goalId: null })
  })
})

describe('debts', () => {
  it('adds, renames and retotals a debt', () => {
    const added = reducer(createEmptyState(), actions.addDebt('  Alex  ', 100000, 1000))
    const debt = added.debts.at(-1)
    expect(debt).toMatchObject({ name: 'Alex', totalCents: 100000, createdAt: 1000 })
    expect(debt.id).toMatch(/^debt_/)

    expect(reducer(added, actions.updateDebt(debt.id, { name: 'Alex P.' })).debts.at(-1).name).toBe('Alex P.')
    expect(reducer(added, actions.updateDebt(debt.id, { totalCents: 120000 })).debts.at(-1).totalCents).toBe(120000)
    expect(reducer(added, actions.updateDebt(debt.id, { totalCents: 0 }))).toBe(added)
    expect(reducer(added, actions.updateDebt(debt.id, { name: '  ' }))).toBe(added)
  })

  it('refuses a debt with no name or a non-positive total', () => {
    const base = createEmptyState()
    expect(reducer(base, actions.addDebt('', 1000)).debts).toEqual([])
    expect(reducer(base, actions.addDebt('Bank', 0)).debts).toEqual([])
    expect(reducer(base, actions.addDebt('Bank', -500)).debts).toEqual([])
  })

  it('records a repayment as a Debt expense linked to the debt', () => {
    let state = reducer(createEmptyState(), actions.addDebt('Alex', 100000, 1))
    const { id } = state.debts.at(-1)
    state = reducer(
      state,
      actions.recordRepayment(id, { amountCents: 40000, date: '2026-12-01', time: '09:00', note: 'Alex' }, 2000),
    )
    expect(state.transactions[0]).toMatchObject({
      amountCents: 40000,
      type: 'expense',
      categoryId: DEBT_CATEGORY_ID,
      debtId: id,
    })
  })

  it('drops a debtId that names no debt, leaving a plain Debt expense', () => {
    const state = reducer(
      createEmptyState(),
      actions.recordRepayment('debt_gone', { amountCents: 40000, date: '2026-12-01', time: '09:00', note: '' }, 1),
    )
    expect(state.transactions[0].categoryId).toBe(DEBT_CATEGORY_ID)
    expect(state.transactions[0].debtId).toBe(null)
  })

  it('a normal transaction is stored with a null debtId', () => {
    const state = reducer(createEmptyState(), actions.addTransaction(VALID, 1))
    expect(state.transactions[0].debtId).toBe(null)
  })

  it('deleting a debt keeps its repayments but cuts their link', () => {
    let state = reducer(createEmptyState(), actions.addDebt('Alex', 100000, 1))
    const { id } = state.debts.at(-1)
    state = reducer(state, actions.recordRepayment(id, { amountCents: 40000, date: '2026-12-01', time: '09:00', note: '' }, 2))

    const after = reducer(state, actions.deleteDebt(id))
    expect(after.debts).toEqual([])
    expect(after.transactions).toHaveLength(1)
    expect(after.transactions[0]).toMatchObject({ amountCents: 40000, categoryId: DEBT_CATEGORY_ID, debtId: null })
  })
})
