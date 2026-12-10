import { useEffect, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import useSpotlightTarget, { findSpotlightTarget } from '../onboarding/useSpotlightTarget'
import { betrayalsTutorialLessons, type BetrayalsTutorialLesson } from './betrayalsTutorialLessons'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './betrayalsSkipButton.css'
import './betrayalsTutorial.css'

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

export function BetrayalsTutorial({
  lesson,
  onDismiss,
  onSkip,
  guided = false,
}: {
  lesson: BetrayalsTutorialLesson
  onDismiss: () => void
  onSkip: () => void
  guided?: boolean
}) {
  const { t } = useBetrayalsLanguage()
  const { target: selector, title, body } = betrayalsTutorialLessons[lesson]
  const rect = useSpotlightTarget(selector, 3)
  const target = rect && findSpotlightTarget(selector)

  useEffect(() => {
    if (!target) return
    function acknowledge(event: MouseEvent) {
      const button = event.target instanceof Element && event.target.closest('button')
      if (button && !button.disabled && button.getAttribute('aria-disabled') !== 'true') {
        onDismiss()
      }
    }
    target.addEventListener('click', acknowledge)
    return () => target.removeEventListener('click', acknowledge)
  }, [target, onDismiss])

  if (!rect || !target) return null

  const viewportWidth = window.visualViewport?.width ?? window.innerWidth
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight
  const horizontalInset = 12
  const gap = 11
  const safeTop = 12
  const safeBottom = 12
  const width = Math.min(320, viewportWidth - horizontalInset * 2)
  const top = clamp(rect.top, 0, viewportHeight)
  const bottom = clamp(rect.bottom, top, viewportHeight)
  const inboxHeader = target.closest('dialog')?.querySelector('.inbox-header')
  const upperEdge = Math.min(top, inboxHeader?.getBoundingClientRect().top ?? top)
  const roomAbove = upperEdge - safeTop - gap
  const roomBelow = viewportHeight - bottom - safeBottom - gap
  const placeBelow = roomBelow >= 150 || roomBelow > roomAbove
  const left = clamp(
    rect.left + rect.width / 2 - width / 2,
    horizontalInset,
    viewportWidth - width - horizontalInset
  )
  const card: CSSProperties = {
    left,
    width,
    maxHeight: Math.max(72, placeBelow ? roomBelow : roomAbove),
    ...(placeBelow ? { top: bottom + gap } : { bottom: viewportHeight - upperEdge + gap }),
  }

  return createPortal(
    <div className="betrayals-tutorial" data-lesson={lesson}>
      <div
        className="betrayals-tutorial__spotlight"
        aria-hidden="true"
        style={{ left: rect.left, top, width: rect.width, height: bottom - top }}
      />
      <aside className="betrayals-tutorial__card" aria-label={t('Season tutorial')} style={card}>
        <div role="status" aria-atomic="true">
          <h2>{t(title)}</h2>
          <p>{t(body)}</p>
        </div>
        <div className="betrayals-tutorial__actions">
          <button type="button" className="betrayals-skip-button" onClick={onSkip}>
            {t('Skip tutorial')}
          </button>
          <button type="button" className="betrayals-tutorial__dismiss" onClick={onDismiss}>
            {t(guided ? 'Next' : 'Got it')}
          </button>
        </div>
      </aside>
    </div>,
    target.closest('dialog[open]') ?? document.body
  )
}
