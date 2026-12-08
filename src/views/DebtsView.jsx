import { useMemo, useState } from 'react'
import DebtCard from '../components/debts/DebtCard.jsx'
import DebtForm from '../components/debts/DebtForm.jsx'
import RepaymentForm from '../components/debts/RepaymentForm.jsx'
import Button from '../components/ui/Button.jsx'
import EmptyState from '../components/ui/EmptyState.jsx'
import Modal from '../components/ui/Modal.jsx'
import { formatMoney } from '../domain/money.js'
import { debtsProgress } from '../domain/summary.js'
import { nowTime, todayISO } from '../domain/dates.js'
import { addDebt, deleteDebt, recordRepayment, updateDebt } from '../state/actions.js'
import { useStore } from '../state/hooks.js'

export default function DebtsView() {
  const { state, dispatch } = useStore()
  // null when closed; { mode: 'new' | 'edit' | 'repay', id? } when open.
  const [editor, setEditor] = useState(null)

  const rows = useMemo(() => debtsProgress(state.debts, state.transactions), [state.debts, state.transactions])

  const currency = state.settings.currency
  const activeRow = editor?.id ? rows.find((row) => row.id === editor.id) : null
  const totalOwed = rows.reduce((sum, row) => sum + row.remainingCents, 0)
  const close = () => setEditor(null)

  function submitDebt({ name, totalCents }) {
    dispatch(editor.mode === 'edit' ? updateDebt(editor.id, { name, totalCents }) : addDebt(name, totalCents))
    close()
  }

  function submitRepayment(cents) {
    dispatch(
      recordRepayment(editor.id, {
        amountCents: cents,
        date: todayISO(),
        time: nowTime(),
        note: activeRow?.name ?? '',
      }),
    )
    close()
  }

  const modalTitle =
    editor?.mode === 'repay' ? 'Record payment' : editor?.mode === 'edit' ? 'Edit debt' : 'New debt'

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-semibold">Debts</h1>
          {totalOwed > 0 ? (
            <p className="text-sm tabular text-zinc-500 dark:text-zinc-400">
              {formatMoney(totalOwed, currency)} still owed
            </p>
          ) : null}
        </div>
        <Button size="sm" onClick={() => setEditor({ mode: 'new' })}>
          <span aria-hidden="true" className="text-base leading-none">+</span>
          New debt
        </Button>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="Nothing owed"
          description="Owe someone — a friend, a loan? Add it with what you owe, then record each payment. Every payment counts as spending in a Debt category."
          action={<Button onClick={() => setEditor({ mode: 'new' })}>Add a debt</Button>}
        />
      ) : (
        rows.map((row) => (
          <DebtCard
            key={row.id}
            row={row}
            currency={currency}
            theme={state.settings.theme}
            onRepay={(id) => setEditor({ mode: 'repay', id })}
            onEdit={(id) => setEditor({ mode: 'edit', id })}
          />
        ))
      )}

      <Modal open={editor !== null} title={modalTitle} onClose={close}>
        {editor?.mode === 'repay' && activeRow ? (
          <RepaymentForm
            debt={activeRow}
            remainingCents={activeRow.remainingCents}
            currency={currency}
            onSubmit={submitRepayment}
            onCancel={close}
          />
        ) : editor ? (
          <DebtForm
            debt={editor.mode === 'edit' ? activeRow : null}
            currency={currency}
            onSubmit={submitDebt}
            onDelete={() => {
              dispatch(deleteDebt(editor.id))
              close()
            }}
            onCancel={close}
          />
        ) : null}
      </Modal>
    </div>
  )
}
