import { useState, type CSSProperties } from 'react'
import type { CinematicCastMember } from './CinematicScene'
import { BETRAYALS_REWARD_AMOUNTS } from './economy'
import { FINALE_CAST_SIZE } from './seasonPhases'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import './BetrayalsFinale.css'

export const finaleBackdrop = import.meta.env.BASE_URL + 'assets/betrayals/finale-gallery.jpg'
const wallDrips = import.meta.env.BASE_URL + 'assets/betrayals/final-five/finale-wall-drips.png'
const victoryBonus = BETRAYALS_REWARD_AMOUNTS.seasonWinner.toLocaleString('en-US')

function WinnerPortrait({
  winner,
  index,
  showReward,
}: {
  winner: CinematicCastMember
  index: number
  showReward: boolean
}) {
  const [missingPortrait, setMissingPortrait] = useState(false)
  return (
    <li className="betrayals-finale__winner" style={{ '--winner-order': index } as CSSProperties}>
      <div className="betrayals-finale__portrait" aria-hidden="true">
        <div className="betrayals-finale__mat">
          {winner.portrait && !missingPortrait ? (
            <img
              src={winner.portrait}
              alt=""
              decoding="async"
              draggable={false}
              onError={() => setMissingPortrait(true)}
            />
          ) : (
            <span>{winner.name[0]}</span>
          )}
        </div>
      </div>
      <span className="betrayals-finale__name">{winner.name}</span>
      {showReward && <span className="betrayals-finale__reward">+{victoryBonus} Eyeros</span>}
    </li>
  )
}

export function BetrayalsFinale({
  title,
  titleId,
  verdict,
  winners = [],
  revealedBetrayers = [],
  revealed,
  reducedMotion,
  onEnd,
}: {
  title: string
  titleId: string
  verdict?: 'loyal' | 'betrayer'
  winners?: readonly CinematicCastMember[]
  revealedBetrayers?: readonly Pick<CinematicCastMember, 'id' | 'name'>[]
  revealed: boolean
  reducedMotion: boolean
  onEnd: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const [page, setPage] = useState(0)
  const pageCount = Math.max(1, Math.ceil(winners.length / FINALE_CAST_SIZE))
  const largePageCount = winners.length % pageCount
  const basePageSize = Math.floor(winners.length / pageCount)
  const pageSize = basePageSize + Number(page < largePageCount)
  const first = page * basePageSize + Math.min(page, largePageCount)
  const spread = winners.slice(first, first + pageSize)

  return (
    <section
      className="betrayals-finale"
      aria-labelledby={titleId}
      data-verdict={verdict}
      data-revealed={revealed}
      data-reduced={reducedMotion}
    >
      <img
        className="betrayals-finale__backdrop"
        src={finaleBackdrop}
        alt=""
        decoding="async"
        draggable={false}
      />
      {verdict === 'betrayer' && revealed && (
        <img className="betrayals-finale__wall-drips" src={wallDrips} alt="" draggable={false} />
      )}
      <header className="betrayals-finale__heading" aria-live="polite">
        <h2 key={title} id={titleId}>
          {title}
        </h2>
        <span className="betrayals-finale__ornament" aria-hidden="true">
          <i />
        </span>
      </header>
      {revealed && (
        <>
          <div className="betrayals-finale__gallery">
            <ul
              key={page}
              className="betrayals-finale__portraits"
              role="list"
              aria-label={t('Winners')}
              data-count={spread.length}
            >
              {spread.map((winner, index) => (
                <WinnerPortrait
                  key={winner.id}
                  winner={winner}
                  index={index}
                  showReward={verdict === 'loyal'}
                />
              ))}
            </ul>
            {pageCount > 1 && (
              <nav className="betrayals-finale__pages" aria-label={t('Winner portraits')}>
                <button
                  type="button"
                  aria-label={t('Previous winners')}
                  onClick={() => setPage((current) => (current + pageCount - 1) % pageCount)}
                />
                <span aria-live="polite">
                  {page + 1} / {pageCount}
                </span>
                <button
                  type="button"
                  aria-label={t('Next winners')}
                  onClick={() => setPage((current) => (current + 1) % pageCount)}
                />
              </nav>
            )}
          </div>
          <div className="betrayals-finale__reveal-slot">
            {revealedBetrayers.length > 0 && (
              <div className="betrayals-finale__reveal">
                <p>{t('Betrayers revealed')}</p>
                <ul role="list" aria-label={t('Betrayers revealed')}>
                  {revealedBetrayers.map(({ id, name }) => (
                    <li key={id}>{name}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <footer className="betrayals-finale__footer">
            <button type="button" className="betrayals-finale__end" onClick={onEnd}>
              {t('The End')}
            </button>
          </footer>
        </>
      )}
    </section>
  )
}
