import { useMemo, useState } from 'react'
import GoalCard from '../components/savings/GoalCard.jsx'
import GoalForm from '../components/savings/GoalForm.jsx'
import ContributeForm from '../components/savings/ContributeForm.jsx'
import Button from '../components/ui/Button.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Modal from '../components/ui/Modal.jsx'
import { formatMoney } from '../domain/money.js'
import { goalsProgress } from '../domain/summary.js'
import { nowTime, todayISO } from '../domain/dates.js'
import { addGoal, contributeToGoal, deleteGoal, updateGoal } from '../state/actions.js'
import { useStore } from '../state/hooks.js'

export default function SavingsView() {
  const { state, dispatch } = useStore()
  // null when closed; { mode: 'new' | 'edit' | 'contribute', id? } when open.
  const [editor, setEditor] = useState(null)

  const rows = useMemo(
    () => goalsProgress(state.goals, state.transactions),
    [state.goals, state.transactions],
  )

  const currency = state.settings.currency
  const activeRow = editor?.id ? rows.find((row) => row.id === editor.id) : null
  const totalSaved = rows.reduce((sum, row) => sum + row.savedCents, 0)
  const close = () => setEditor(null)

  function submitGoal({ name, targetCents }) {
    dispatch(editor.mode === 'edit' ? updateGoal(editor.id, { name, targetCents }) : addGoal(name, targetCents))
    close()
  }

  function submitContribution(cents) {
    dispatch(
      contributeToGoal(editor.id, {
        amountCents: cents,
        date: todayISO(),
        time: nowTime(),
        note: activeRow?.name ?? '',
      }),
    )
    close()
  }

  const modalTitle =
    editor?.mode === 'contribute' ? 'Add money' : editor?.mode === 'edit' ? 'Edit goal' : 'New goal'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-semibold">Savings goals</h1>
          {rows.length > 0 ? (
            <p className="text-sm tabular text-zinc-500 dark:text-zinc-400">
              {formatMoney(totalSaved, currency)} saved across {rows.length}{' '}
              {rows.length === 1 ? 'goal' : 'goals'}
            </p>
          ) : null}
        </div>
        <Button size="sm" onClick={() => setEditor({ mode: 'new' })}>
          <span aria-hidden="true" className="text-base leading-none">+</span>
          New goal
        </Button>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No goals yet"
          description="Saving for something — a MacBook, a trip? Set a target and put money aside toward it. Each contribution counts as spending in a Savings category."
          action={<Button onClick={() => setEditor({ mode: 'new' })}>Create a goal</Button>}
        />
      ) : (
        rows.map((row) => (
          <GoalCard
            key={row.id}
            row={row}
            currency={currency}
            theme={state.settings.theme}
            onContribute={(id) => setEditor({ mode: 'contribute', id })}
            onEdit={(id) => setEditor({ mode: 'edit', id })}
          />
        ))
      )}

      <Modal open={editor !== null} title={modalTitle} onClose={close}>
        {editor?.mode === 'contribute' && activeRow ? (
          <ContributeForm
            goal={activeRow}
            remainingCents={activeRow.remainingCents}
            currency={currency}
            onSubmit={submitContribution}
            onCancel={close}
          />
        ) : editor ? (
          <GoalForm
            goal={editor.mode === 'edit' ? activeRow : null}
            currency={currency}
            onSubmit={submitGoal}
            onDelete={() => {
              dispatch(deleteGoal(editor.id))
              close()
            }}
            onCancel={close}
          />
        ) : null}
      </Modal>
    </div>
  )
}
