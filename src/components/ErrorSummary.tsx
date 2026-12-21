import { useId } from 'react'
import type { MouseEvent, RefObject } from 'react'

export type ErrorSummaryItem = {
  // The id of the field the message is about.
  fieldId: string
  message: string
}

type ErrorSummaryProps = {
  items: ErrorSummaryItem[]
  summaryRef: RefObject<HTMLElement | null>
}

function focusField(event: MouseEvent<HTMLAnchorElement>, fieldId: string) {
  const field = document.getElementById(fieldId)
  if (field) {
    // A hash link would only scroll; this also moves focus into the field.
    event.preventDefault()
    field.focus()
  }
}

// Lists what stopped a form from saving, one link per problem. It takes focus
// after a failed submit (see utils/useErrorSummary) so a screen reader reads it first.
export function ErrorSummary({ items, summaryRef }: ErrorSummaryProps) {
  const headingId = useId()

  if (items.length === 0) {
    return null
  }

  return (
    <section aria-labelledby={headingId} className="error-summary" ref={summaryRef} tabIndex={-1}>
      <h3 className="error-summary-title" id={headingId}>
        There is a problem
      </h3>
      <ul className="error-summary-list">
        {items.map((item) => (
          <li key={item.fieldId}>
            <a href={`#${item.fieldId}`} onClick={(event) => focusField(event, item.fieldId)}>
              {item.message}
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
