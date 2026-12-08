import {
  SAVINGS_CATEGORY_ID,
  categoriesOfKind,
  defaultBucketFor,
  fallbackCategoryId,
  findCategory,
  isBucket,
  isCategoryKind,
  isReservedCategory,
} from '../domain/categories.js'
import { colorKeyAt, isColorKey } from '../domain/palette.js'
import { DEFAULT_ICON, isIconName } from '../domain/icons.js'
import { isValidCents } from '../domain/money.js'
import { isValidAllocation } from '../domain/allocation.js'
import { isValidMonth } from '../domain/dates.js'
import { normalizeState } from '../domain/schema.js'
import { isStorableTransaction } from '../domain/transactions.js'

/**
 * Pure state transitions. Every case returns the previous state untouched when
 * a payload would corrupt the store, so a bug in a caller can never persist a
 * negative amount or an orphaned category.
 */
export function reducer(state, action) {
  switch (action.type) {
    case 'transaction/add': {
      const goalId =
        typeof action.payload.goalId === 'string' && state.goals.some((g) => g.id === action.payload.goalId)
          ? action.payload.goalId
          : null
      const debtId =
        typeof action.payload.debtId === 'string' && state.debts.some((d) => d.id === action.payload.debtId)
          ? action.payload.debtId
          : null
      const transaction = { ...action.payload, goalId, debtId }
      if (!isStorableTransaction(transaction)) return state
      if (!hasCategoryOfKind(state, transaction.categoryId, transaction.type)) return state
      return { ...state, transactions: [transaction, ...state.transactions] }
    }

    case 'transaction/update': {
      const { id, value, updatedAt } = action.payload
      const existing = state.transactions.find((transaction) => transaction.id === id)
      if (!existing) return state

      const next = { ...existing, ...value, id, createdAt: existing.createdAt, updatedAt }
      if (!isStorableTransaction(next)) return state
      if (!hasCategoryOfKind(state, next.categoryId, next.type)) return state

      return {
        ...state,
        transactions: state.transactions.map((transaction) =>
          transaction.id === id ? next : transaction,
        ),
      }
    }

    case 'transaction/delete': {
      const { id } = action.payload
      if (!state.transactions.some((transaction) => transaction.id === id)) return state
      return {
        ...state,
        transactions: state.transactions.filter((transaction) => transaction.id !== id),
      }
    }

    case 'category/add': {
      const { id, name, kind, colorKey, icon, bucket } = action.payload
      const trimmed = String(name ?? '').trim()
      if (trimmed === '' || !isCategoryKind(kind) || hasCategory(state, id)) return state
      return {
        ...state,
        categories: [
          ...state.categories,
          {
            id,
            name: trimmed,
            kind,
            // Income has no bucket; a new expense category takes a valid one or a plain wants.
            bucket: kind === 'expense' ? (isBucket(bucket) ? bucket : 'wants') : null,
            colorKey: isColorKey(colorKey)
              ? colorKey
              : colorKeyAt(categoriesOfKind(state.categories, kind).length),
            icon: isIconName(icon) ? icon : DEFAULT_ICON,
            builtin: false,
          },
        ],
      }
    }

    case 'category/update': {
      const { id, name, icon, bucket } = action.payload
      const category = findCategory(state.categories, id)
      if (!category) return state

      const patch = {}
      if (name !== undefined) {
        const trimmed = String(name).trim()
        if (trimmed === '') return state
        patch.name = trimmed
      }
      if (icon !== undefined) {
        if (!isIconName(icon)) return state
        patch.icon = icon
      }
      if (bucket !== undefined) {
        // Only expense categories have a bucket, and Savings is locked to its own.
        if (category.kind !== 'expense' || id === SAVINGS_CATEGORY_ID || !isBucket(bucket)) return state
        patch.bucket = bucket
      }
      if (Object.keys(patch).length === 0) return state

      return {
        ...state,
        categories: state.categories.map((category) =>
          category.id === id ? { ...category, ...patch } : category,
        ),
      }
    }

    case 'category/delete': {
      const { id, reassignTo } = action.payload
      const removed = state.categories.find((category) => category.id === id)
      // Fallbacks catch orphans and Savings holds contributions, so neither goes.
      if (!removed || isReservedCategory(id)) return state

      // Moving spending into an income category would corrupt every total.
      const proposed = state.categories.find((category) => category.id === reassignTo)
      const target =
        proposed && proposed.id !== id && proposed.kind === removed.kind
          ? proposed.id
          : fallbackCategoryId(removed.kind)

      const { [id]: _removed, ...budgets } = state.budgets
      return {
        ...state,
        categories: state.categories.filter((category) => category.id !== id),
        transactions: state.transactions.map((transaction) =>
          transaction.categoryId === id ? { ...transaction, categoryId: target } : transaction,
        ),
        budgets,
      }
    }

    case 'budget/set': {
      const { categoryId, cents } = action.payload
      // Budgets are a spending limit; income categories do not get one.
      if (!hasCategoryOfKind(state, categoryId, 'expense')) return state

      if (!isValidCents(cents)) {
        if (!(categoryId in state.budgets)) return state
        const { [categoryId]: _cleared, ...budgets } = state.budgets
        return { ...state, budgets }
      }
      return { ...state, budgets: { ...state.budgets, [categoryId]: cents } }
    }

    case 'settings/update': {
      const patch = {}
      if (typeof action.payload.currency === 'string' && /^[A-Za-z]{3}$/.test(action.payload.currency)) {
        patch.currency = action.payload.currency.toUpperCase()
      }
      if (action.payload.theme === 'dark' || action.payload.theme === 'light') {
        patch.theme = action.payload.theme
      }
      if ('allocation' in action.payload && isValidAllocation(action.payload.allocation)) {
        const { needs, wants, savings } = action.payload.allocation
        patch.allocation = { needs, wants, savings }
      }
      if ('lastSeenMonth' in action.payload) {
        const month = action.payload.lastSeenMonth
        if (month === null || isValidMonth(month)) patch.lastSeenMonth = month
      }
      if (Object.keys(patch).length === 0) return state
      return { ...state, settings: { ...state.settings, ...patch } }
    }

    case 'goal/add': {
      const { id, name, targetCents, createdAt } = action.payload
      const trimmed = String(name ?? '').trim()
      if (trimmed === '' || !isValidCents(targetCents) || state.goals.some((g) => g.id === id)) return state
      return { ...state, goals: [...state.goals, { id, name: trimmed, targetCents, createdAt }] }
    }

    case 'goal/update': {
      const { id, name, targetCents } = action.payload
      if (!state.goals.some((g) => g.id === id)) return state

      const patch = {}
      if (name !== undefined) {
        const trimmed = String(name).trim()
        if (trimmed === '') return state
        patch.name = trimmed
      }
      if (targetCents !== undefined) {
        if (!isValidCents(targetCents)) return state
        patch.targetCents = targetCents
      }
      if (Object.keys(patch).length === 0) return state
      return {
        ...state,
        goals: state.goals.map((goal) => (goal.id === id ? { ...goal, ...patch } : goal)),
      }
    }

    case 'goal/delete': {
      const { id } = action.payload
      if (!state.goals.some((g) => g.id === id)) return state
      // The contributions were real spending, so they stay; only the link to
      // the vanished goal is cut, leaving them as plain Savings expenses.
      return {
        ...state,
        goals: state.goals.filter((goal) => goal.id !== id),
        transactions: state.transactions.map((transaction) =>
          transaction.goalId === id ? { ...transaction, goalId: null } : transaction,
        ),
      }
    }

    case 'debt/add': {
      const { id, name, totalCents, createdAt } = action.payload
      const trimmed = String(name ?? '').trim()
      if (trimmed === '' || !isValidCents(totalCents) || state.debts.some((d) => d.id === id)) return state
      return { ...state, debts: [...state.debts, { id, name: trimmed, totalCents, createdAt }] }
    }

    case 'debt/update': {
      const { id, name, totalCents } = action.payload
      if (!state.debts.some((d) => d.id === id)) return state

      const patch = {}
      if (name !== undefined) {
        const trimmed = String(name).trim()
        if (trimmed === '') return state
        patch.name = trimmed
      }
      if (totalCents !== undefined) {
        if (!isValidCents(totalCents)) return state
        patch.totalCents = totalCents
      }
      if (Object.keys(patch).length === 0) return state
      return {
        ...state,
        debts: state.debts.map((debt) => (debt.id === id ? { ...debt, ...patch } : debt)),
      }
    }

    case 'debt/delete': {
      const { id } = action.payload
      if (!state.debts.some((d) => d.id === id)) return state
      // The repayments were real spending, so they stay; only the link to the
      // vanished debt is cut, leaving them as plain Debt expenses.
      return {
        ...state,
        debts: state.debts.filter((debt) => debt.id !== id),
        transactions: state.transactions.map((transaction) =>
          transaction.debtId === id ? { ...transaction, debtId: null } : transaction,
        ),
      }
    }

    // Used by import and reset, where the input is untrusted by definition.
    case 'state/replace':
      return normalizeState(action.payload)

    default:
      return state
  }
}

function hasCategory(state, id) {
  return state.categories.some((category) => category.id === id)
}

function hasCategoryOfKind(state, id, kind) {
  return state.categories.some((category) => category.id === id && category.kind === kind)
}
