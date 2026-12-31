import { useEffect, useRef } from 'react'
import type { castleRoleFor } from './castleRoles'
import type { Role } from './run'
import { CastSigil } from './CastSigil'
import { castleRoleDescription } from './localization/castleRoleText'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import {
  CASTLE_ROLE_CATALOG,
  MAYOR_LAST_DAY,
  ROLE_IMPACT_MIN_CAST,
  mayorUsesRemaining,
  influenceUsesRemaining,
} from './castleRoles'
import './betrayals-castle-role.css'

type RoleCard = NonNullable<ReturnType<typeof castleRoleFor>>
type RoleResultProps = { role: RoleCard; label: (id: string) => string }

const roleGuide: Partial<Record<RoleCard['roleId'], string>> = {
  doctor:
    'During Night, select an exposed guest and press Protect. A ward lasts for that night and works separately from Night Shields. Save your single self-ward for a night you expect to be targeted.',
  extrasense:
    'During Night, select a guest and press Check. The answer tells you whether they hold a Castle Role. Their allegiance and the name of their role stay hidden.',
  mayor:
    'At the Round Table, select a guest and press Double vote to cast both votes for them. Press Skip to open the regular ballot. Save your two uses for close votes. Runoffs count normally.',
  'good-witch':
    'At Night, arm the spell on the TV and press Cast spell. Use it when you think a vulnerable ally is at risk. On a recruitment night, your charge is kept.',
  illusionist:
    'At Night, ready the decoy on the TV and press Redirect. Any other living guest can receive the letter, including you or a Betrayer. Full Immunity, Night Shields, and the Doctor’s ward still apply.',
  cursed:
    'The curse triggers automatically. You start Loyal. A shield, ward, or redirected letter can change whether the curse triggers. After you turn, your new teammates learn you joined them.',
  columbus:
    'During Night, select exactly five other portraits and press Check group. Try grouping a suspect with guests you already trust. A clear result clears all five for the moment of the check.',
  'secret-betrayer':
    'While hidden, you receive an anonymous shortlist at Night. Select a guest and cast the deciding murder vote. When seventeen guests remain, you join the Conclave and meet your teammates.',
  'alpha-betrayer':
    'Ready your double vote on the opening Conclave ballot. You have two uses per season, and runoff votes are single.',
  'bad-witch':
    'Look for Cast sleep spell when the Round Table opens. One use per season. The castle continues to Night with everyone still inside.',
  politician:
    'After the Round Table discussion, choose a voter, then their target. You can bind two opening ballots per season, on separate days. Runoff votes are theirs.',
  'dark-angel':
    'The first time the bound Betrayer tries to vote for you, they must choose someone else for that Conclave. Another Betrayer can still target you.',
  'change-of-heart':
    'At dawn with thirteen or fewer guests, you can accept the offer through Play. You immediately become a Betrayer and learn your teammates.',
  medium:
    'At dawn, select a murdered guest or a banished guest publicly revealed as Loyal. They return with the same allegiance. A publicly confirmed Loyal can be recruited only after another Betrayer leaves.',
  'last-will':
    'If you leave before the late-game cutoff, select one living guest and press Reveal. The castle learns their allegiance and any current Castle Role.',
  kamikaze:
    'If you leave before the late-game cutoff, select one living guest and press Play. Full Immunity, Night Shields, and the Doctor’s ward still protect them.',
  introvert:
    'On even-numbered days, you can answer incoming messages and vote as usual. Social reopens the next day.',
  fatigued:
    'You must sit out one trial each day. Play for Immunity and skip the Shield Trial, or select Save energy for shields to skip Immunity.',
  diva: 'After Safety, pick one guest each day for a private, truthful answer about their shield or most recent vote. They keep their allegiance secret.',
}

export function CastleRoleResult({ role, label }: RoleResultProps) {
  const { t } = useBetrayalsLanguage()
  const used = role.used
  if (used?.roleId === 'doctor' && used.saved)
    return (
      <p>
        {t('Night {day}. Your ward saved {target}.', {
          day: used.day,
          target: label(used.targetId),
        })}
      </p>
    )
  if (used?.roleId === 'doctor')
    return (
      <p>
        {t('Night {day}. You warded {target}.', { day: used.day, target: label(used.targetId) })}
      </p>
    )
  if (used?.roleId === 'extrasense')
    return (
      <p>
        {t(
          used.hasRole
            ? 'Night {day}. {target} held a Castle Role.'
            : 'Night {day}. {target} held no Castle Role.',
          { day: used.day, target: label(used.targetId) }
        )}
        {used.recentActivity !== undefined &&
          ' ' +
            t(
              used.recentActivity
                ? 'Recent magical activity detected.'
                : 'No recent magical activity detected.'
            )}
      </p>
    )
  if (used?.roleId === 'good-witch')
    return <p>{t('Night {day}. You stopped the Conclave.', { day: used.day })}</p>
  if (used?.roleId === 'illusionist')
    return <p>{t('Night {day}. You redirected the letter.', { day: used.day })}</p>
  if (used?.roleId === 'cursed')
    return <p>{t('After Night {day}, you joined the Betrayers.', { day: used.day })}</p>
  if (used?.roleId === 'columbus')
    return (
      <p>
        {t(
          used.hasBetrayer
            ? 'Night {day}. At least one Betrayer was in your group. {guests}.'
            : 'Night {day}. There were no Betrayers in your group. {guests}.',
          { day: used.day, guests: used.guestIds.map(label).join(', ') }
        )}
      </p>
    )
  if (used?.roleId === 'diva') {
    const target = label(used.targetId)
    if (used.fact === 'no-shield')
      return (
        <p>
          {t('{target}: "I have no Night Shield."', { target })}
          {used.subjectId &&
            ' ' +
              t('{target}: "I last voted for {subject}."', {
                target,
                subject: label(used.subjectId),
              })}
        </p>
      )
    if (used.fact === 'shield') return <p>{t('{target}: “I have a Night Shield.”', { target })}</p>
    if (used.fact === 'ballot' && used.subjectId)
      return (
        <p>
          {t('{target}: “I last voted for {subject}.”', { target, subject: label(used.subjectId) })}
        </p>
      )
    return <p>{t('{target}: “I have no shield or ballot to tell you about.”', { target })}</p>
  }
  if (used?.roleId === 'change-of-heart')
    return <p>{t('Day {day}. You joined the Betrayers.', { day: used.day })}</p>
  if (used?.roleId === 'medium') {
    const target = label(used.targetId)
    return (
      <p>
        {used.rememberedVote
          ? t('{target} returned. In the séance, they recalled voting for {subject}.', {
              target,
              subject: label(used.rememberedVote),
            })
          : t('{target} returned. They shared no remembered ballot in the séance.', { target })}
      </p>
    )
  }
  if (used?.roleId === 'dark-angel' && used.ward)
    return (
      <p>
        {t(
          used.saved
            ? 'Night {day}. Your ward saved {target}.'
            : 'Night {day}. You warded {target}.',
          { day: used.day, target: label(used.targetId) }
        )}
      </p>
    )
  if (used?.roleId === 'dark-angel')
    return <p>{t('Night {day}. The bond deflected a nomination.', { day: used.day })}</p>
  return null
}

export function CastleRoleCard({
  role,
  eligible,
  label,
  day,
  expanded = false,
}: RoleResultProps & { eligible: boolean; day: number; expanded?: boolean }) {
  const { t } = useBetrayalsLanguage()
  const { title } = CASTLE_ROLE_CATALOG[role.roleId]
  const guide =
    role.balanced &&
    [
      'doctor',
      'extrasense',
      'columbus',
      'dark-angel',
      'illusionist',
      'kamikaze',
      'introvert',
      'fatigued',
      'diva',
      'last-will',
      'cursed',
      'change-of-heart',
      'alpha-betrayer',
    ].includes(role.roleId)
      ? undefined
      : roleGuide[role.roleId]
  const isMayor = role.roleId === 'mayor'
  const renews =
    role.roleId === 'doctor' ||
    role.roleId === 'extrasense' ||
    role.roleId === 'diva' ||
    role.roleId === 'fatigued' ||
    (role.roleId === 'columbus' && role.balanced)
  const lastsToFinalFive =
    role.roleId === 'extrasense' ||
    role.roleId === 'columbus' ||
    role.roleId === 'diva' ||
    role.roleId === 'introvert' ||
    role.roleId === 'fatigued'
  const remaining = isMayor
    ? mayorUsesRemaining(role)
    : role.roleId === 'alpha-betrayer' || role.roleId === 'politician'
      ? influenceUsesRemaining(role)
      : role.roleId === 'columbus' && role.balanced
        ? 2 - (role.columbusReadings?.length ?? Number(Boolean(role.used)))
        : undefined
  let state = t('Expired')
  if (role.status === 'retired') state = t('Retired')
  else if (remaining === 0 || (role.status === 'used' && remaining === undefined && !renews))
    state = t('Spent')
  else if (remaining !== undefined && (eligible || role.used?.day === day))
    state = t(remaining === 1 ? '{remaining} use left' : '{remaining} uses left', { remaining })
  else if (role.used?.day === day)
    state = t(role.roleId === 'diva' || role.roleId === 'fatigued' ? 'Used today' : 'Used tonight')
  else if (eligible) {
    state =
      role.passedDay === day
        ? t(
            role.roleId === 'introvert'
              ? 'Quiet day'
              : isMayor || role.roleId === 'diva'
                ? 'Skipped today'
                : 'Skipped tonight'
          )
        : t('Ready')
  }

  return (
    <div className="betrayals-castle-role">
      <strong>
        {t(title)} · {state}
      </strong>
      <p>{castleRoleDescription(role.roleId, t, role.balanced)}</p>
      {expanded && guide && <p>{t(guide)}</p>}
      {expanded && (
        <p>
          {lastsToFinalFive
            ? t('Available until the Final Five.')
            : isMayor
              ? t('Available while at least {cast} guests remain, through Day {day}.', {
                  cast: ROLE_IMPACT_MIN_CAST,
                  day: MAYOR_LAST_DAY,
                })
              : t('Available while at least {cast} guests remain.', { cast: ROLE_IMPACT_MIN_CAST })}
        </p>
      )}
      <CastleRoleResult role={role} label={label} />
    </div>
  )
}

export function CastleRoleShortcut({
  allegiance,
  specialRole,
  open,
  onOpen,
}: {
  allegiance: Role
  specialRole?: RoleCard['roleId']
  open: boolean
  onOpen: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const title = specialRole
    ? CASTLE_ROLE_CATALOG[specialRole].title
    : allegiance === 'betrayer'
      ? 'Betrayer'
      : 'Loyal'

  return (
    <button
      className="betrayals-phase-strip__log betrayals-role-shortcut"
      data-role-shortcut={specialRole ? 'special' : allegiance}
      type="button"
      aria-label={t('View your Castle Role')}
      aria-haspopup="dialog"
      aria-expanded={open}
      title={t(title)}
      onClick={onOpen}
    >
      {specialRole ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="3" width="14" height="18" rx="2" />
          <path d="m12 7 3.5 5-3.5 5-3.5-5z" />
        </svg>
      ) : (
        <CastSigil kind={allegiance} />
      )}
    </button>
  )
}

export function CastleRoleDialog({
  allegiance,
  card,
  onClose,
}: {
  allegiance: Role
  card?: Parameters<typeof CastleRoleCard>[0]
  onClose: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const roleTitle = t(allegiance === 'betrayer' ? 'Betrayer' : 'Loyal')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current
    if (!node) return
    if (typeof node.showModal === 'function') {
      node.showModal()
      return () => node.close()
    }
    node.setAttribute('open', '')
  }, [])

  return (
    <dialog
      ref={dialog}
      className="betrayals-utility-dialog"
      aria-label={t('Your Castle Role')}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="betrayals-utility-dialog__inner">
        <header className="betrayals-utility-dialog__header">
          <h2>{t('Your Castle Role')}</h2>
          <button
            type="button"
            className="betrayals-utility-dialog__close"
            aria-label={t('Close Castle Role')}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        {card ? (
          <>
            <p className="betrayals-castle-role__allegiance">
              {t('Current allegiance: {allegiance}', { allegiance: roleTitle })}
            </p>
            <CastleRoleCard {...card} expanded />
          </>
        ) : (
          <div className="betrayals-castle-role">
            <strong>{roleTitle}</strong>
            <p>
              {t(
                allegiance === 'betrayer'
                  ? 'Keep your role secret. At night, meet in the Conclave. If a Betrayer survives to the end, the surviving Betrayers share the pot.'
                  : 'Work out which guests are Betrayers and vote to banish them at the Round Table. Survive until all Betrayers are out of the castle.'
              )}
            </p>
          </div>
        )}
      </div>
    </dialog>
  )
}
