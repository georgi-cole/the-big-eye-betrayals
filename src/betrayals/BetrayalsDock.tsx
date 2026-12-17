import type { ReactNode } from 'react'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './BetrayalsDock.css'
import './betrayalsSkipButton.css'

type DockTarget = 'home' | 'social' | 'incoming' | 'settings'

type DockAction = {
  onClick: () => void
  active?: boolean
  disabled?: boolean
  count?: number
  unread?: number
  replyRequired?: boolean
  attentionKey?: string
}

type PlayAction = {
  label: string
  actionText?: string
  onClick: () => void
  disabled?: boolean
}

export interface BetrayalsDockProps {
  play?: PlayAction
  home?: DockAction
  social?: DockAction
  incoming?: DockAction
  incomingNotice?: ReactNode
  settings?: DockAction
  utility?: ReactNode
}

function Glyph({ target }: { target: DockTarget | 'play' | 'skip' }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      {target === 'home' && (
        <>
          <path d="M7 27V15c0-6 4-9 9-12 5 3 9 6 9 12v12M4 27h24M12 26V15c0-3 2-5 4-7 2 2 4 4 4 7v11" />
          <path d="m16 15 2 3-2 3-2-3z" className="betrayals-dock__metal-inlay" />
        </>
      )}
      {target === 'social' && (
        <>
          <path d="M4 25c4-1 5-4 5-8a5 5 0 0 1 10 0c0 4 1 7 5 8H4Zm14-17a5 5 0 0 1 7 5c0 4 1 7 4 8h-6" />
          <path d="m14 15 2 2-2 2-2-2zM22 5v5m-2.5-2.5h5" className="betrayals-dock__metal-inlay" />
        </>
      )}
      {target === 'incoming' && (
        <>
          <path d="M6 7h17v4l3 3v10H9V12C9 9 8 7 6 7H4v5h5m3 1 6 4 6-4m-11 8 4-3m7 3-4-3" />
          <path d="m18 16 2 2-2 2-2-2z" className="betrayals-dock__metal-inlay" />
        </>
      )}
      {target === 'settings' && (
        <>
          <path d="m16 3 4 4 5 1 1 5 3 3-3 3-1 5-5 1-4 4-4-4-5-1-1-5-3-3 3-3 1-5 5-1z" />
          <circle cx="16" cy="16" r="6" />
          <path d="m16 11 2 5-2 5-2-5z" className="betrayals-dock__metal-inlay" />
        </>
      )}
      {target === 'play' && (
        <>
          <path d="M12 4 6 10v12l6 6m8-24 6 6v12l-6 6M16 3v2m0 22v2" />
          <path d="m13 10 9 6-9 6z" className="betrayals-dock__metal-inlay" />
        </>
      )}
      {target === 'skip' && (
        <>
          <path d="M12 4 6 10v12l6 6m8-24 6 6v12l-6 6M16 3v2m0 22v2M21 11v10" />
          <path d="m11 10 8 6-8 6z" className="betrayals-dock__metal-inlay" />
        </>
      )}
    </svg>
  )
}

export function BetrayalsPlayButton({ label, actionText, onClick, disabled }: PlayAction) {
  const { t } = useBetrayalsLanguage()
  const skip = actionText === 'Skip'
  const visibleLabel = !skip && actionText
  return (
    <button
      className={skip ? 'betrayals-dock__play betrayals-skip-button' : 'betrayals-dock__play'}
      type="button"
      onClick={onClick}
      aria-label={t(label)}
      title={t(label)}
      disabled={disabled}
      data-labeled={visibleLabel ? true : undefined}
    >
      <span className="betrayals-dock__play-glyph">
        <Glyph target={skip ? 'skip' : 'play'} />
      </span>
      {visibleLabel && <span className="betrayals-dock__play-label">{t(visibleLabel)}</span>}
    </button>
  )
}

function DockButton({
  target,
  label,
  action,
}: {
  target: DockTarget
  label: string
  action: DockAction
}) {
  const { t } = useBetrayalsLanguage()
  const { onClick, active, disabled, count = 0, unread = 0, replyRequired, attentionKey } = action

  return (
    <button
      className="betrayals-dock__side"
      type="button"
      onClick={onClick}
      aria-label={count > 0 ? `${t(label)} (${count})` : t(label)}
      title={t(label)}
      aria-description={
        replyRequired
          ? t('Reply in the Inbox to continue')
          : unread > 0
            ? t('{count} unread', { count: unread })
            : undefined
      }
      aria-expanded={active}
      aria-haspopup={target !== 'home' ? 'dialog' : undefined}
      disabled={disabled}
      data-target={target}
      data-unread={unread > 0 || undefined}
      data-reply-required={replyRequired || undefined}
    >
      {(unread > 0 || replyRequired) && (
        <span key={attentionKey} className="betrayals-dock__spotlight" aria-hidden="true" />
      )}
      <span className="betrayals-dock__icon-frame" aria-hidden="true">
        <Glyph target={target} />
        {count > 0 && <span className="betrayals-dock__count">{Math.min(count, 99)}</span>}
      </span>
    </button>
  )
}

export function BetrayalsDock({
  play,
  home,
  social,
  incoming,
  incomingNotice,
  settings,
  utility,
}: BetrayalsDockProps) {
  const { t } = useBetrayalsLanguage()
  return (
    <nav className="betrayals-dock" aria-label={t('Season actions')}>
      {utility && <div className="betrayals-dock__utility">{utility}</div>}
      {incomingNotice}
      <div className="betrayals-dock__shell">
        {home && <DockButton target="home" label="Home" action={home} />}
        {social && <DockButton target="social" label="Social" action={social} />}
        {play && <BetrayalsPlayButton {...play} />}
        {incoming && <DockButton target="incoming" label="Inbox" action={incoming} />}
        {settings && <DockButton target="settings" label="Settings" action={settings} />}
      </div>
    </nav>
  )
}
