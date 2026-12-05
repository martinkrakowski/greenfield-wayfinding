import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from '../ui'

type Props = {
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/**
 * A small native modal <dialog> for confirming a step the visitor can't undo. The safe choice
 * (cancel) is focused first, so an accidental Enter or tap on the default does no harm.
 */
// The ::backdrop colour is a literal (slate-900 at 40%): in some browsers ::backdrop doesn't
// inherit custom properties, so the scrim token wouldn't apply.
export function ConfirmDialog({ title, children, confirmLabel, cancelLabel, onConfirm, onCancel }: Readonly<Props>) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const d = dialogRef.current
    if (d && !d.open) d.showModal()
    cancelRef.current?.focus()
    // No d.close() on cleanup: it fires the native close event (see NearbyDialog).
  }, [])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-body"
      {...{ closedby: 'any' }}
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
      onClose={onCancel}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-background p-5 text-text-primary shadow-lg backdrop:bg-[rgb(15_23_42/0.4)]"
    >
      <h2 id="confirm-title" className="text-lg font-bold text-text-emphasis">
        {title}
      </h2>
      <div id="confirm-body" className="mt-2 text-[15px] leading-relaxed text-text-secondary">
        {children}
      </div>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button ref={cancelRef} variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button onClick={onConfirm}>{confirmLabel}</Button>
      </div>
    </dialog>
  )
}
