// A div with role dialog keeps the overlay and layout under the app's own styles;
// the native dialog element would bring its own.
/* oxlint-disable jsx-a11y/prefer-tag-over-role */
import { useId, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { X } from 'lucide-react'
import { useDialog } from '../utils/useDialog'

type DialogProps = {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  // Gets focus when the dialog opens. Defaults to the first control.
  initialFocusRef?: RefObject<HTMLElement | null>
}

// A modal dialog: focus moves in when it opens, Tab stays inside, Escape closes
// it, and focus goes back to the control that opened it (see useDialog).
export function Dialog({ title, onClose, children, footer, initialFocusRef }: DialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useDialog(true, dialogRef, onClose, initialFocusRef)

  return (
    // The overlay click is a mouse shortcut; Escape and the Close button do the same by keyboard.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div className="modal-overlay" onClick={onClose}>
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions */}
      <div
        aria-labelledby={titleId}
        aria-modal="true"
        className="modal-content"
        onClick={(event) => event.stopPropagation()}
        ref={dialogRef}
        role="dialog"
      >
        <div className="modal-header">
          <h3 id={titleId}>{title}</h3>
          <button aria-label="Close" className="modal-close" onClick={onClose} type="button">
            <X aria-hidden="true" size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  )
}
