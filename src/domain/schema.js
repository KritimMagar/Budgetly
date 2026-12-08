import {
  RESERVED_CATEGORY_IDS,
  SAVINGS_CATEGORY_ID,
  createDefaultCategories,
  defaultBucketFor,
  fallbackCategoryId,
  isBucket,
  isCategoryKind,
} from './categories.js'
import { isStorableTransaction } from './transactions.js'
import { isValidCents } from './money.js'
import { DEFAULT_ICON, isIconName } from './icons.js'
import { MIDNIGHT, isValidMonth, isValidTime } from './dates.js'
import { COLOR_KEYS, colorKeyAt, isColorKey } from './palette.js'
import { isValidAllocation } from './allocation.js'

export const STORAGE_KEY = 'budgetly.v1'
export const SCHEMA_VERSION = 3

export const DEFAULT_ALLOCATION = { needs: 50, wants: 30, savings: 20 }
export const DEFAULT_SETTINGS = {
  currency: 'EUR',
  theme: 'dark',
  allocation: { ...DEFAULT_ALLOCATION },
  // The month the user last saw the review for; null means never shown.
  lastSeenMonth: null,
}

export function createEmptyState() {
  return {
    version: SCHEMA_VERSION,
    settings: { ...DEFAULT_SETTINGS, allocation: { ...DEFAULT_ALLOCATION } },
    categories: createDefaultCategories(),
    transactions: [],
    budgets: {},
    goals: [],
    debts: [],
  }
}

function normalizeSettings(raw) {
  const currency =
    typeof raw?.currency === 'string' && /^[A-Za-z]{3}$/.test(raw.currency)
      ? raw.currency.toUpperCase()
      : DEFAULT_SETTINGS.currency
  const theme = raw?.theme === 'light' ? 'light' : 'dark'
  const allocation = isValidAllocation(raw?.allocation)
    ? { needs: raw.allocation.needs, wants: raw.allocation.wants, savings: raw.allocation.savings }
    : { ...DEFAULT_ALLOCATION }
  const lastSeenMonth = isValidMonth(raw?.lastSeenMonth) ? raw.lastSeenMonth : null
  return { currency, theme, allocation, lastSeenMonth }
}

function normalizeGoals(raw) {
  const goals = []
  const seen = new Set()
  for (const candidate of Array.isArray(raw) ? raw : []) {
    if (!candidate || typeof candidate.id !== 'string' || seen.has(candidate.id)) continue
    const name = String(candidate.name ?? '').trim()
    if (name === '' || !isValidCents(candidate.targetCents)) continue
    seen.add(candidate.id)
    goals.push({
      id: candidate.id,
      name,
      targetCents: candidate.targetCents,
      createdAt: Number.isFinite(candidate.createdAt) ? candidate.createdAt : 0,
    })
  }
  return goals
}

function normalizeDebts(raw) {
  const debts = []
  const seen = new Set()
  for (const candidate of Array.isArray(raw) ? raw : []) {
    if (!candidate || typeof candidate.id !== 'string' || seen.has(candidate.id)) continue
    const name = String(candidate.name ?? '').trim()
    if (name === '' || !isValidCents(candidate.totalCents)) continue
    seen.add(candidate.id)
    debts.push({
      id: candidate.id,
      name,
      totalCents: candidate.totalCents,
      createdAt: Number.isFinite(candidate.createdAt) ? candidate.createdAt : 0,
    })
  }
  return debts
}

function normalizeCategories(raw) {
  // Categories stored before icons existed get the icon their default carries,
  // so the built-in set does not come back blank.
  const defaultIcons = new Map(createDefaultCategories().map((c) => [c.id, c.icon]))
  const categories = []
  const seen = new Set()

  for (const candidate of Array.isArray(raw) ? raw : []) {
    if (!candidate || typeof candidate.id !== 'string' || typeof candidate.name !== 'string') continue
    const name = candidate.name.trim()
    if (name === '' || seen.has(candidate.id)) continue

    const kind = isCategoryKind(candidate.kind) ? candidate.kind : 'expense'
    const sameKind = categories.filter((category) => category.kind === kind).length
    seen.add(candidate.id)
    categories.push({
      id: candidate.id,
      name,
      kind,
      bucket: bucketFor(candidate.id, kind, candidate.bucket),
      colorKey: isColorKey(candidate.colorKey) ? candidate.colorKey : colorKeyAt(sameKind),
      icon: isIconName(candidate.icon) ? candidate.icon : (defaultIcons.get(candidate.id) ?? DEFAULT_ICON),
      builtin: candidate.builtin === true,
    })
  }

  // The reserved categories must always exist: the two fallbacks orphaned
  // transactions fall back to, and the Savings category contributions use.
  const defaults = createDefaultCategories()
  for (const reservedId of RESERVED_CATEGORY_IDS) {
    if (!seen.has(reservedId)) categories.push(defaults.find((c) => c.id === reservedId))
  }
  return categories.length > RESERVED_CATEGORY_IDS.length
    ? categories
    : createDefaultCategories()
}

/**
 * The bucket a category belongs in. Income has none. The Savings category is
 * locked to savings whatever the stored value says. Everything else keeps a
 * valid stored bucket, else the built-in default, else a plain wants.
 */
function bucketFor(id, kind, stored) {
  if (kind !== 'expense') return null
  if (id === SAVINGS_CATEGORY_ID) return 'savings'
  if (isBucket(stored)) return stored
  return defaultBucketFor(id)
}

/**
 * Two categories of the same kind sharing a colour is only cosmetic, but it is
 * avoidable when seeding: give the later one the next free slot.
 */
function resolveColorCollisions(categories) {
  const usedByKind = new Map()
  return categories.map((category) => {
    const used = usedByKind.get(category.kind) ?? new Set()
    // Past the eighth slot there is nothing free left, and colours repeat.
    const colorKey = used.has(category.colorKey)
      ? (COLOR_KEYS.find((key) => !used.has(key)) ?? category.colorKey)
      : category.colorKey
    used.add(colorKey)
    usedByKind.set(category.kind, used)
    return colorKey === category.colorKey ? category : { ...category, colorKey }
  })
}

/**
 * Adds any default category the stored data is missing, which is how state
 * written before income categories existed — an income list holding nothing
 * but Other — gets the full set. Stored copies always win, so a renamed
 * default keeps its name, and custom categories keep their place after the
 * defaults of their kind.
 */
function seedMissingDefaults(categories) {
  const stored = new Map(categories.map((category) => [category.id, category]))
  const seeded = createDefaultCategories().map((fallback) => stored.get(fallback.id) ?? fallback)
  const seededIds = new Set(seeded.map((category) => category.id))

  for (const category of categories) {
    if (!seededIds.has(category.id)) seeded.push(category)
  }
  return resolveColorCollisions(seeded)
}

/**
 * Rebuilds a trustworthy state from unknown input: anything unrecognised is
 * dropped, and transactions pointing at a missing category fall back to Other
 * rather than disappearing.
 */
export function normalizeState(raw) {
  const base = createEmptyState()
  if (!raw || typeof raw !== 'object') return base

  // Data older than the current schema is missing categories that did not
  // exist when it was written. Only then are defaults seeded: from this
  // version on, a default the user deleted stays deleted.
  const isCurrent = Number.isFinite(raw.version) && raw.version >= SCHEMA_VERSION
  const categories = isCurrent
    ? normalizeCategories(raw.categories)
    : seedMissingDefaults(normalizeCategories(raw.categories))
  const kindById = new Map(categories.map((category) => [category.id, category.kind]))

  const goals = normalizeGoals(raw.goals)
  const goalIds = new Set(goals.map((goal) => goal.id))
  const debts = normalizeDebts(raw.debts)
  const debtIds = new Set(debts.map((debt) => debt.id))

  const transactions = []
  const seenIds = new Set()
  for (const stored of Array.isArray(raw.transactions) ? raw.transactions : []) {
    // Transactions written before times existed have none; they start at
    // midnight rather than being thrown away as unstorable.
    const candidate = stored && typeof stored === 'object'
      ? { ...stored, time: isValidTime(stored.time) ? stored.time : MIDNIGHT }
      : stored

    if (!isStorableTransaction(candidate) || seenIds.has(candidate.id)) continue
    seenIds.add(candidate.id)
    transactions.push({
      id: candidate.id,
      amountCents: candidate.amountCents,
      type: candidate.type,
      // A category of the wrong kind is as good as missing.
      categoryId:
        kindById.get(candidate.categoryId) === candidate.type
          ? candidate.categoryId
          : fallbackCategoryId(candidate.type),
      date: candidate.date,
      time: candidate.time,
      note: candidate.note,
      // A contribution links to its goal; a link to a goal that is gone, or a
      // link on a non-expense, is dropped rather than left dangling.
      goalId:
        typeof candidate.goalId === 'string' && candidate.type === 'expense' && goalIds.has(candidate.goalId)
          ? candidate.goalId
          : null,
      // A repayment links to its debt, on the same terms as a goal link.
      debtId:
        typeof candidate.debtId === 'string' && candidate.type === 'expense' && debtIds.has(candidate.debtId)
          ? candidate.debtId
          : null,
      createdAt: Number.isFinite(candidate.createdAt) ? candidate.createdAt : 0,
      updatedAt: Number.isFinite(candidate.updatedAt) ? candidate.updatedAt : 0,
    })
  }

  // Only spending has a budget, so income categories never carry one.
  const budgets = {}
  for (const [categoryId, cents] of Object.entries(raw.budgets ?? {})) {
    if (kindById.get(categoryId) === 'expense' && isValidCents(cents)) budgets[categoryId] = cents
  }

  return {
    version: SCHEMA_VERSION,
    settings: normalizeSettings(raw.settings),
    categories,
    transactions,
    budgets,
    goals,
    debts,
  }
}
