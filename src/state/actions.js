import { createId } from '../domain/ids.js'
import { DEBT_CATEGORY_ID, SAVINGS_CATEGORY_ID } from '../domain/categories.js'

/**
 * Action creators own the impure bits — ids and timestamps — so the reducer
 * stays a pure function of (state, action) and is trivially testable.
 */

export function addTransaction(value, now = Date.now()) {
  return {
    type: 'transaction/add',
    payload: { ...value, id: createId('txn'), createdAt: now, updatedAt: now },
  }
}

export function updateTransaction(id, value, now = Date.now()) {
  return { type: 'transaction/update', payload: { id, value, updatedAt: now } }
}

export function deleteTransaction(id) {
  return { type: 'transaction/delete', payload: { id } }
}

export function addCategory(name, kind, { colorKey, icon, bucket } = {}) {
  return { type: 'category/add', payload: { id: createId('cat'), name, kind, colorKey, icon, bucket } }
}

/** Patch may carry a name, an icon, a bucket, or any combination. */
export function updateCategory(id, patch) {
  return { type: 'category/update', payload: { id, ...patch } }
}

/** Transactions in the removed category move to `reassignTo`, which must share its kind. */
export function deleteCategory(id, reassignTo) {
  return { type: 'category/delete', payload: { id, reassignTo } }
}

/** `cents` of null clears the budget for that category. */
export function setBudget(categoryId, cents) {
  return { type: 'budget/set', payload: { categoryId, cents } }
}

export function updateSettings(patch) {
  return { type: 'settings/update', payload: patch }
}

export function addGoal(name, targetCents, now = Date.now()) {
  return { type: 'goal/add', payload: { id: createId('goal'), name, targetCents, createdAt: now } }
}

/** Patch may carry a name, a target, or both. */
export function updateGoal(id, patch) {
  return { type: 'goal/update', payload: { id, ...patch } }
}

export function deleteGoal(id) {
  return { type: 'goal/delete', payload: { id } }
}

/**
 * A contribution is an ordinary expense in the Savings category, linked back
 * to its goal. It leaves the balance like any spending; the link is what the
 * goal's progress is summed from.
 */
export function contributeToGoal(goalId, value, now = Date.now()) {
  return {
    type: 'transaction/add',
    payload: {
      ...value,
      type: 'expense',
      categoryId: SAVINGS_CATEGORY_ID,
      goalId,
      id: createId('txn'),
      createdAt: now,
      updatedAt: now,
    },
  }
}

export function addDebt(name, totalCents, now = Date.now()) {
  return { type: 'debt/add', payload: { id: createId('debt'), name, totalCents, createdAt: now } }
}

/** Patch may carry a name, a total, or both. */
export function updateDebt(id, patch) {
  return { type: 'debt/update', payload: { id, ...patch } }
}

export function deleteDebt(id) {
  return { type: 'debt/delete', payload: { id } }
}

/**
 * A repayment is an ordinary expense in the Debt category, linked back to the
 * debt. It leaves the balance like any spending; the link is what the debt's
 * remaining amount is paid down from.
 */
export function recordRepayment(debtId, value, now = Date.now()) {
  return {
    type: 'transaction/add',
    payload: {
      ...value,
      type: 'expense',
      categoryId: DEBT_CATEGORY_ID,
      debtId,
      id: createId('txn'),
      createdAt: now,
      updatedAt: now,
    },
  }
}

export function replaceState(state) {
  return { type: 'state/replace', payload: state }
}
