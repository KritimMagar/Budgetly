import { COLOR_KEYS, colorKeyAt } from './palette.js'
import { DEFAULT_ICON } from './icons.js'

/**
 * Categories are typed: an expense is filed under an expense category and
 * income under an income one, so the two never mix in a list or a chart.
 * Each kind keeps its own fallback, which is where orphaned transactions land
 * and which therefore can never be deleted.
 */
export const FALLBACK_CATEGORY_IDS = {
  expense: 'cat_other',
  income: 'cat_income_other',
}

export const OTHER_CATEGORY_ID = FALLBACK_CATEGORY_IDS.expense
export const CATEGORY_KINDS = ['expense', 'income']

/**
 * The home for money set aside toward a savings goal. It is an ordinary
 * expense category — a contribution leaves your balance like any spending —
 * but it is reserved: it cannot be deleted while goals rely on it, and its
 * bucket is locked to savings so the 50/30/20 split stays honest.
 */
export const SAVINGS_CATEGORY_ID = 'cat_savings'

/**
 * The home for money paid toward a debt. Like Savings it is an ordinary
 * expense — a repayment leaves your balance — and reserved so it cannot be
 * deleted while debts rely on it. Its bucket is not locked: a repayment is a
 * need by default, but you can file it elsewhere in the 50/30/20 split.
 */
export const DEBT_CATEGORY_ID = 'cat_debt'

/** Categories that must always exist, so none can be deleted. */
export const RESERVED_CATEGORY_IDS = [
  ...Object.values(FALLBACK_CATEGORY_IDS),
  SAVINGS_CATEGORY_ID,
  DEBT_CATEGORY_ID,
]

/**
 * The 50/30/20 buckets. Every expense category falls in one; income
 * categories have none (income is what the buckets divide, not a bucket).
 */
export const EXPENSE_BUCKETS = ['needs', 'wants', 'savings']
export const BUCKET_LABELS = { needs: 'Needs', wants: 'Wants', savings: 'Savings' }
export const DEFAULT_BUCKET = 'wants'

export function isBucket(value) {
  return EXPENSE_BUCKETS.includes(value)
}

export const DEFAULT_CATEGORIES = [
  { id: 'cat_food', name: 'Food', kind: 'expense', bucket: 'needs', colorKey: 'blue', icon: 'utensils', builtin: true },
  { id: 'cat_rent', name: 'Rent', kind: 'expense', bucket: 'needs', colorKey: 'orange', icon: 'house', builtin: true },
  { id: 'cat_transport', name: 'Transport', kind: 'expense', bucket: 'needs', colorKey: 'aqua', icon: 'bus', builtin: true },
  { id: 'cat_bills', name: 'Bills', kind: 'expense', bucket: 'needs', colorKey: 'yellow', icon: 'receipt', builtin: true },
  { id: 'cat_fun', name: 'Fun', kind: 'expense', bucket: 'wants', colorKey: 'magenta', icon: 'gamepad-2', builtin: true },
  { id: 'cat_health', name: 'Health', kind: 'expense', bucket: 'needs', colorKey: 'green', icon: 'heart-pulse', builtin: true },
  { id: SAVINGS_CATEGORY_ID, name: 'Savings', kind: 'expense', bucket: 'savings', colorKey: 'red', icon: 'piggy-bank', builtin: true },
  { id: DEBT_CATEGORY_ID, name: 'Debt', kind: 'expense', bucket: 'needs', colorKey: 'blue', icon: 'banknote', builtin: true },
  { id: FALLBACK_CATEGORY_IDS.expense, name: 'Other', kind: 'expense', bucket: 'wants', colorKey: 'violet', icon: DEFAULT_ICON, builtin: true },

  { id: 'cat_salary', name: 'Salary', kind: 'income', bucket: null, colorKey: 'blue', icon: 'wallet', builtin: true },
  { id: 'cat_freelance', name: 'Freelance', kind: 'income', bucket: null, colorKey: 'orange', icon: 'laptop', builtin: true },
  { id: 'cat_gift', name: 'Gift', kind: 'income', bucket: null, colorKey: 'aqua', icon: 'gift', builtin: true },
  { id: FALLBACK_CATEGORY_IDS.income, name: 'Other', kind: 'income', bucket: null, colorKey: 'yellow', icon: 'coins', builtin: true },
]

export const MAX_CATEGORY_NAME = 24

export function isCategoryKind(value) {
  return CATEGORY_KINDS.includes(value)
}

export function createDefaultCategories() {
  return DEFAULT_CATEGORIES.map((category) => ({ ...category }))
}

export function findCategory(categories, id) {
  return categories.find((category) => category.id === id) ?? null
}

export function categoriesOfKind(categories, kind) {
  return categories.filter((category) => category.kind === kind)
}

/** Where a transaction of this type goes when its own category is gone. */
export function fallbackCategoryId(kind) {
  return FALLBACK_CATEGORY_IDS[kind] ?? FALLBACK_CATEGORY_IDS.expense
}

export function isFallbackCategory(id) {
  return Object.values(FALLBACK_CATEGORY_IDS).includes(id)
}

export function isReservedCategory(id) {
  return RESERVED_CATEGORY_IDS.includes(id)
}

/** Built-in default bucket for a category id, for repairing older data. */
export function defaultBucketFor(id) {
  return DEFAULT_CATEGORIES.find((category) => category.id === id)?.bucket ?? DEFAULT_BUCKET
}

/** Name of a category id, for rows that reference a deleted one. */
export function categoryName(categories, id) {
  return findCategory(categories, id)?.name ?? 'Unknown'
}

/**
 * Names only have to be unique within their own kind: each list has its own
 * "Other", and a Gift you give can sit beside a Gift you receive.
 *
 * @returns {{ok: true, name: string} | {ok: false, error: string}}
 */
export function validateCategoryName(rawName, categories, { kind, excludeId = null } = {}) {
  const name = String(rawName ?? '').trim().replace(/\s+/g, ' ')
  if (name === '') return { ok: false, error: 'Enter a name' }
  if (name.length > MAX_CATEGORY_NAME) {
    return { ok: false, error: `Keep it under ${MAX_CATEGORY_NAME} characters` }
  }
  const taken = categories.some(
    (category) =>
      category.id !== excludeId &&
      category.kind === kind &&
      category.name.toLowerCase() === name.toLowerCase(),
  )
  if (taken) return { ok: false, error: 'That category already exists' }
  return { ok: true, name }
}

/**
 * Next free palette slot within a kind. Income and expense categories never
 * share a chart, so each kind starts again at the first slot.
 */
export function nextColorKey(categories, kind) {
  const used = new Set(categoriesOfKind(categories, kind).map((category) => category.colorKey))
  const free = COLOR_KEYS.find((key) => !used.has(key))
  return free ?? colorKeyAt(categoriesOfKind(categories, kind).length)
}
