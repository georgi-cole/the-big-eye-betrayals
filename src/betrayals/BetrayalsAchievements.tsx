import { useRef, useState } from 'react'
import { CastSigil } from './CastSigil'
import { BETRAYALS_REWARD_AMOUNTS } from './economy'
import {
  buildCastleBadgeCase,
  type BadgeText,
  type BetrayalsMilestones,
  type CastleBadgeIcon,
} from './castleBadges'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import type { BetrayalsWallet } from './profileWallet'
import './betrayalsAchievements.css'

export type { BetrayalsMilestones } from './castleBadges'

const amounts = BETRAYALS_REWARD_AMOUNTS
const rewards = [
  ['Make an eligible social move', 'Направи ход за награда в „Общуване“', amounts.socialAction],
  ['Finish a challenge', 'Завърши изпитание', amounts.challengeParticipation],
  ['Win immunity', 'Спечели имунитет', amounts.immunityWin],
  ['Win a Night Shield', 'Спечели нощен щит', amounts.safetyWin],
  ['Survive the night', 'Преживей нощта', amounts.survivedNight],
  ['Win the final challenge', 'Спечели финалното изпитание', amounts.finalChallengeWin],
  ['Reach the finale', 'Стигни до финала', amounts.finalist],
  [
    'Reach the season result as a survivor',
    'Остани в играта до края на сезона',
    amounts.seasonCompleted,
  ],
  ['Win the season', 'Спечели сезона', null],
] as const

const trophyArt = import.meta.env.BASE_URL + 'assets/intro_hub_icons/hall_of_fame.svg'

function BadgeMedallion({ kind }: { kind: CastleBadgeIcon }) {
  return (
    <span className="betrayals-honors__medallion" aria-hidden="true">
      {kind === 'trophy' ? <img src={trophyArt} alt="" /> : <CastSigil kind={kind} />}
    </span>
  )
}

function CastleBadgeCarousel({
  groups,
  bulgarian,
  number,
}: {
  groups: ReturnType<typeof buildCastleBadgeCase>['groups']
  bulgarian: boolean
  number: Intl.NumberFormat
}) {
  const [page, setPage] = useState(0)
  const viewport = useRef<HTMLDivElement>(null)
  const languageIndex = Number(bulgarian)
  const badges = groups.flatMap((group) => group.badges)
  const earned = badges.filter(({ progress, target }) => progress >= target).length

  function moveTo(nextPage: number) {
    const carousel = viewport.current
    if (carousel?.clientWidth) carousel.scrollTo({ left: nextPage * carousel.clientWidth })
  }

  return (
    <section
      className="betrayals-honors__badges"
      aria-label={bulgarian ? 'Отличия' : 'Castle badges'}
    >
      <div className="betrayals-honors__badge-heading">
        <h3>{bulgarian ? 'Отличия' : 'Castle badges'}</h3>
        <span>
          {bulgarian
            ? `Спечелени ${number.format(earned)} от ${number.format(badges.length)}`
            : `${number.format(earned)} of ${number.format(badges.length)} earned`}
        </span>
      </div>
      <div className="betrayals-honors__pager">
        <button
          type="button"
          aria-label={bulgarian ? 'Предишна група отличия' : 'Previous badge group'}
          disabled={page === 0}
          onClick={() => moveTo(page - 1)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="m10 3-5 5 5 5" />
          </svg>
        </button>
        <p aria-live="polite">
          <strong>{groups[page].name[languageIndex]}</strong>
          <span>
            {number.format(page + 1)} / {number.format(groups.length)}
          </span>
        </p>
        <button
          type="button"
          aria-label={bulgarian ? 'Следваща група отличия' : 'Next badge group'}
          disabled={page === groups.length - 1}
          onClick={() => moveTo(page + 1)}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="m6 3 5 5-5 5" />
          </svg>
        </button>
      </div>
      <div
        ref={viewport}
        className="betrayals-honors__badge-viewport"
        onScroll={(event) => {
          const { scrollLeft, clientWidth } = event.currentTarget
          if (clientWidth) {
            setPage(Math.max(0, Math.min(groups.length - 1, Math.round(scrollLeft / clientWidth))))
          }
        }}
      >
        {groups.map((group, index) => (
          <ul key={group.name[0]} aria-hidden={page !== index} data-badge-tier={index + 1}>
            {group.badges.map(({ id, name, requirement, progress, target, icon }) => {
              const unlocked = progress >= target
              return (
                <li key={id} data-earned={unlocked}>
                  <BadgeMedallion kind={icon} />
                  <strong>{name[languageIndex]}</strong>
                  <span>{requirement[languageIndex]}</span>
                  <small>
                    {unlocked
                      ? bulgarian
                        ? 'Спечелено'
                        : 'Earned'
                      : bulgarian
                        ? 'Заключено'
                        : 'Locked'}
                    {!unlocked &&
                      target > 1 &&
                      ` · ${number.format(progress)} / ${number.format(target)}`}
                  </small>
                </li>
              )
            })}
          </ul>
        ))}
      </div>
    </section>
  )
}

export function BetrayalsAchievements({
  milestones,
  wallet,
  name,
}: {
  milestones?: BetrayalsMilestones
  wallet?: BetrayalsWallet
  name?: string
}) {
  const [tab, setTab] = useState<'case' | 'rewards'>('case')
  const { language } = useBetrayalsLanguage()
  const bulgarian = language === 'bg'
  const number = new Intl.NumberFormat(bulgarian ? 'bg-BG' : 'en-US')
  const { groups, stats } = buildCastleBadgeCase(milestones, wallet)
  const statCards: readonly [BadgeText, number, CastleBadgeIcon][] = [
    [['Season victories', 'Спечелени сезони'], stats.victories, 'trophy'],
    [['Nights survived', 'Преживени нощи'], stats.nights, 'loyal'],
    [['Immunity wins', 'Спечелени имунитети'], stats.immunities, 'immunity'],
    [['Finales reached', 'Достигнати финали'], stats.finales, 'public'],
  ]
  const rewardsTitle = bulgarian ? 'Награди в Eyeros' : 'Eyeros rewards'

  return (
    <div className="betrayals-honors">
      <div
        className="betrayals-honors__tabs"
        role="group"
        aria-label={bulgarian ? 'Раздели в Залата на славата' : 'Hall of Fame views'}
      >
        <button type="button" aria-pressed={tab === 'case'} onClick={() => setTab('case')}>
          {bulgarian ? 'Витрина с трофеи' : 'Trophy case'}
        </button>
        <button type="button" aria-pressed={tab === 'rewards'} onClick={() => setTab('rewards')}>
          {rewardsTitle}
        </button>
      </div>
      {tab === 'case' ? (
        <>
          <section
            className="betrayals-honors__display"
            aria-label={bulgarian ? 'Твоите постижения' : 'Career stats'}
          >
            <h3>
              {name
                ? bulgarian
                  ? `Трофеите на ${name}`
                  : `${name}'s trophy case`
                : bulgarian
                  ? 'Твоите трофеи'
                  : 'Your trophy case'}
            </h3>
            <dl className="betrayals-honors__stats">
              {statCards.map(([label, value, mark]) => (
                <div key={label[0]}>
                  <dt>
                    <BadgeMedallion kind={mark} />
                    {label[Number(bulgarian)]}
                  </dt>
                  <dd>{number.format(value)}</dd>
                </div>
              ))}
            </dl>
          </section>
          <CastleBadgeCarousel groups={groups} bulgarian={bulgarian} number={number} />
        </>
      ) : (
        <section className="betrayals-honors__rewards" aria-label={rewardsTitle}>
          <p>
            {bulgarian
              ? 'Спечелените Eyeros влизат в портфейла ти.'
              : 'Earned Eyeros go to your Wallet.'}
          </p>
          <dl>
            {rewards.map(([english, translated, amount]) => (
              <div key={english}>
                <dt>{bulgarian ? translated : english}</dt>
                <dd>
                  {amount === null
                    ? bulgarian
                      ? 'Твоят дял от наградния фонд'
                      : 'Your share of the season pot'
                    : `${number.format(amount)} Eyeros`}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  )
}
