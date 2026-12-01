import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { ForestCinemaContext } from './forestCinemaContext'
import './DarkForestCeremony.css'
import './ceremonyActions.css'

export function ForestCinema({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current
    element?.showModal?.()
    if (!element?.open) element?.setAttribute('open', '')
    return () => element?.close?.()
  }, [])

  return (
    <ForestCinemaContext.Provider value>
      <dialog
        ref={dialog}
        className="dark-forest forest-cinema"
        aria-label="Dark Forest finale"
        onCancel={(event) => event.preventDefault()}
      >
        {children}
      </dialog>
    </ForestCinemaContext.Provider>
  )
}

export function ForestCaption({
  children,
  className,
  announce = false,
}: {
  children: ReactNode
  className?: string
  announce?: boolean
}) {
  return (
    <div
      className={['forest-caption', className].filter(Boolean).join(' ')}
      role={announce ? 'status' : undefined}
    >
      {children}
    </div>
  )
}
