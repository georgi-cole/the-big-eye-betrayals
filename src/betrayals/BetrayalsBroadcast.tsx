import { useEffect, useState, type ReactNode } from 'react'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './BetrayalsBroadcast.css'

export type BroadcastNotice = { id: string; title: string; message: ReactNode }

export interface BetrayalsBroadcastProps {
  title: string
  message?: ReactNode
  detail?: ReactNode
  cueKey?: string | number
  mode?: 'default' | 'ceremony' | 'night' | 'daybreak' | 'immunity' | 'safety' | 'finale'
  art?: string
  opener?: ReactNode
  interactive?: boolean
  controlsRef?: (node: HTMLDivElement | null) => void
  notices?: readonly BroadcastNotice[]
}

export function BetrayalsBroadcast({
  title,
  message,
  detail,
  cueKey,
  mode = 'default',
  art,
  opener,
  interactive = false,
  controlsRef,
  notices,
}: BetrayalsBroadcastProps) {
  const { t } = useBetrayalsLanguage()
  const [readNotices, setReadNotices] = useState<readonly string[]>([])
  const notice = notices?.find(({ id }) => !readNotices.includes(id))
  const noticeId = notice?.id
  useEffect(() => {
    if (!noticeId) return
    const timer = window.setTimeout(() => setReadNotices((read) => [...read, noticeId]), 4500)
    return () => window.clearTimeout(timer)
  }, [noticeId])
  const visibleMessage = notice ? notice.message : message
  const visibleDetail = notice ? undefined : detail
  return (
    <section
      className="betrayals-broadcast"
      data-mode={mode}
      data-interactive={interactive || undefined}
      aria-label={t('Faux TV')}
    >
      <div className="betrayals-broadcast__glass">
        {art && <img key={art} className="betrayals-broadcast__art" src={art} alt="" />}
        {opener}
        <div className="betrayals-broadcast__grain" aria-hidden="true" />
        <span className="betrayals-broadcast__lamp" aria-hidden="true" />
        <div
          key={noticeId ?? cueKey ?? title}
          className="betrayals-broadcast__readout"
          data-role-notice={Boolean(notice) || undefined}
          aria-live={!notice && interactive ? undefined : 'polite'}
          aria-atomic={notice || !interactive ? true : undefined}
          tabIndex={0}
        >
          <div className="betrayals-broadcast__transmission">
            <h1 className="betrayals-broadcast__title">{t(notice?.title ?? title)}</h1>
            {visibleMessage && (
              <div className="betrayals-broadcast__message">
                {typeof visibleMessage === 'string' ? t(visibleMessage) : visibleMessage}
              </div>
            )}
            {visibleDetail && (
              <div className="betrayals-broadcast__detail">
                {typeof visibleDetail === 'string' ? t(visibleDetail) : visibleDetail}
              </div>
            )}
          </div>
        </div>
        {controlsRef && <div className="betrayals-broadcast__controls" ref={controlsRef} />}
      </div>
      <div className="betrayals-broadcast__vents" aria-hidden="true" />
    </section>
  )
}
