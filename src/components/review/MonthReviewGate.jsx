import { useEffect, useRef, useState } from 'react'
import Modal from '../ui/Modal.jsx'
import MonthReview from './MonthReview.jsx'
import { addMonths, currentMonth, formatMonthLabel } from '../../domain/dates.js'
import { monthlyReview, transactionsInMonth } from '../../domain/summary.js'
import { updateSettings } from '../../state/actions.js'
import { useStore } from '../../state/hooks.js'

/**
 * Shows last month's review once, the first time the app is opened in a new
 * month. If there was nothing to report, the marker is quietly caught up so
 * the check doesn't run every load; otherwise the review appears and closing
 * it marks the month seen.
 */
export default function MonthReviewGate() {
  const { state, dispatch } = useStore()
  // Fixed for the life of the session, so the modal can't flip mid-use.
  const [thisMonth] = useState(currentMonth)
  const [reviewMonth, setReviewMonth] = useState(null)
  const decided = useRef(false)

  useEffect(() => {
    if (decided.current) return
    decided.current = true

    if (state.settings.lastSeenMonth === thisMonth) return

    const previous = addMonths(thisMonth, -1)
    const hadActivity = transactionsInMonth(state.transactions, previous).length > 0
    if (hadActivity) setReviewMonth(previous)
    else dispatch(updateSettings({ lastSeenMonth: thisMonth }))
    // Mount-only: the decision is made once per session against the loaded state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function close() {
    dispatch(updateSettings({ lastSeenMonth: thisMonth }))
    setReviewMonth(null)
  }

  const review = reviewMonth
    ? monthlyReview(
        transactionsInMonth(state.transactions, reviewMonth),
        state.categories,
        state.settings.allocation,
        state.settings.currency,
      )
    : null

  return (
    <Modal open={reviewMonth !== null} title={`Your ${reviewMonth ? formatMonthLabel(reviewMonth) : ''}`} onClose={close}>
      {review ? (
        <MonthReview
          review={review}
          monthLabel={formatMonthLabel(reviewMonth)}
          currency={state.settings.currency}
          onClose={close}
        />
      ) : null}
    </Modal>
  )
}
