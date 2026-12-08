import { useMemo, useState } from 'react'
import MonthSwitcher from '../components/layout/MonthSwitcher.jsx'
import AllocationEditor from '../components/budgets/AllocationEditor.jsx'
import AllocationPanel from '../components/budgets/AllocationPanel.jsx'
import BudgetDonut from '../components/budgets/BudgetDonut.jsx'
import BudgetEditor from '../components/budgets/BudgetEditor.jsx'
import BudgetRow from '../components/budgets/BudgetRow.jsx'
import Button from '../components/ui/Button.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Modal from '../components/ui/Modal.jsx'
import { categoriesOfKind, findCategory } from '../domain/categories.js'
import { formatMoney } from '../domain/money.js'
import { bucketBreakdown, budgetDonut, budgetProgress, monthTotals, transactionsInMonth } from '../domain/summary.js'
import { sortTransactions } from '../domain/transactions.js'
import { setBudget, updateSettings } from '../state/actions.js'
import { useStore } from '../state/hooks.js'

export default function BudgetsView({ month, onMonthChange, onSeeCategory }) {
  const { state, dispatch } = useStore()
  const [editingId, setEditingId] = useState(null)
  const [editingAllocation, setEditingAllocation] = useState(false)
  // A set, because more than one row can be open at a time.
  const [expanded, setExpanded] = useState(() => new Set())

  const monthTransactions = useMemo(
    () => transactionsInMonth(state.transactions, month),
    [state.transactions, month],
  )
  const { rows, totals } = useMemo(
    () => budgetProgress(monthTransactions, state.budgets, state.categories),
    [monthTransactions, state.budgets, state.categories],
  )

  const donut = useMemo(() => budgetDonut(rows, totals), [rows, totals])
  const allocationBreakdown = useMemo(() => {
    const incomeCents = monthTotals(monthTransactions).incomeCents
    return bucketBreakdown(monthTransactions, state.categories, state.settings.allocation, incomeCents)
  }, [monthTransactions, state.categories, state.settings.allocation])

  const byCategory = useMemo(() => {
    const grouped = new Map()
    for (const transaction of sortTransactions(monthTransactions)) {
      const list = grouped.get(transaction.categoryId)
      if (list) list.push(transaction)
      else grouped.set(transaction.categoryId, [transaction])
    }
    return grouped
  }, [monthTransactions])

  function toggle(categoryId) {
    setExpanded((current) => {
      const next = new Set(current)
      if (!next.delete(categoryId)) next.add(categoryId)
      return next
    })
  }

  // Anything spent on this month is already a row, so this is only the
  // categories left to budget ahead for.
  const listed = new Set(rows.map((row) => row.categoryId))
  const unused = categoriesOfKind(state.categories, 'expense').filter(
    (category) => !listed.has(category.id),
  )
  const editingCategory = editingId ? findCategory(state.categories, editingId) : null
  const currency = state.settings.currency

  function save(cents) {
    dispatch(setBudget(editingId, cents))
    setEditingId(null)
  }

  function clear() {
    dispatch(setBudget(editingId, null))
    setEditingId(null)
  }

  return (
    <div className="space-y-4">
      <MonthSwitcher month={month} onChange={onMonthChange} />

      <AllocationPanel
        breakdown={allocationBreakdown}
        currency={currency}
        onEdit={() => setEditingAllocation(true)}
      />

      {rows.length === 0 ? (
        <EmptyState
          title="Nothing to budget yet"
          description="Categories show up here as you spend on them. Set a limit once and it applies every month until you change it."
        />
      ) : (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-semibold">Budgets</h2>
            {totals.budgetedCents > 0 ? (
              <p className="text-sm tabular text-zinc-500 dark:text-zinc-400">
                {formatMoney(totals.spentCents, currency)} of {formatMoney(totals.budgetedCents, currency)}
              </p>
            ) : null}
          </div>
          <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
            Each limit is set once and applies every month — only the spending below changes as you switch months. Edit a limit any time with its pencil.
          </p>
          {donut.categoryCount >= 2 ? (
            <div className="mt-4">
              <BudgetDonut
                donut={donut}
                currency={currency}
                theme={state.settings.theme}
                label={`${Math.round(donut.usedPercent)}% of the month's budget used, split across ${donut.categoryCount} categories`}
              />
            </div>
          ) : null}

          {totals.overCount > 0 ? (
            <p className="mt-1 text-sm text-rose-600 dark:text-rose-400">
              {totals.overCount} {totals.overCount === 1 ? 'category is' : 'categories are'} over budget
            </p>
          ) : null}

          <ul className="mt-3 space-y-2">
            {rows.map((row) => (
              <BudgetRow
                key={row.categoryId}
                row={row}
                currency={currency}
                theme={state.settings.theme}
                transactions={byCategory.get(row.categoryId) ?? []}
                expanded={expanded.has(row.categoryId)}
                onToggle={toggle}
                onEdit={setEditingId}
                onSeeAll={onSeeCategory}
              />
            ))}
          </ul>
        </section>
      )}

      {unused.length > 0 ? (
        <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-semibold">Budget ahead</h2>
          <p className="mt-0.5 text-sm text-zinc-500 dark:text-zinc-400">
            Nothing spent on these this month.
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {unused.map((category) => (
              <li key={category.id}>
                <Button variant="secondary" size="sm" onClick={() => setEditingId(category.id)}>
                  <span aria-hidden="true" className="text-base leading-none">+</span>
                  {category.name}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <Modal open={editingAllocation} title="Adjust your 50/30/20 split" onClose={() => setEditingAllocation(false)}>
        {editingAllocation ? (
          <AllocationEditor
            allocation={state.settings.allocation}
            onSave={(allocation) => {
              dispatch(updateSettings({ allocation }))
              setEditingAllocation(false)
            }}
            onCancel={() => setEditingAllocation(false)}
          />
        ) : null}
      </Modal>

      <Modal
        open={editingCategory !== null}
        title={state.budgets[editingId] ? 'Edit budget' : 'Set budget'}
        onClose={() => setEditingId(null)}
      >
        {editingCategory ? (
          <BudgetEditor
            category={editingCategory}
            budgetCents={state.budgets[editingId] ?? null}
            currency={currency}
            onSave={save}
            onClear={clear}
            onCancel={() => setEditingId(null)}
          />
        ) : null}
      </Modal>
    </div>
  )
}
