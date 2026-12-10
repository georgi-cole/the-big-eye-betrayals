import { useEffect, useRef } from 'react'
import { CastSigil } from './CastSigil'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import { SleepMask } from './SleepMask'
import { sadBetrayalsPortrait } from './betrayalsAppearance'
import houseguestGridStyles from '../components/HouseguestGrid/HouseguestGrid.module.css'
import type { viewFor } from './run'
import './roster.css'

type CastView = ReturnType<typeof viewFor>
type Props = {
  view: CastView
  selectedId?: string
  selectedIds?: readonly string[]
  humanId: string
  sleeping?: boolean
  selectableIds?: readonly string[]
  runoffIds?: readonly string[]
  announcedNightId?: string
  compactExitId?: string
  mourning?: boolean
  onSelect: (id: string) => void
  onOpenProfile?: (id: string) => void
  onHoldProfile?: (id: string) => void
}

const profileHoldMs = 450
const profileHoldTolerance = 10

export function Roster({
  view,
  selectedId,
  selectedIds,
  humanId,
  sleeping,
  selectableIds,
  runoffIds,
  announcedNightId,
  compactExitId,
  mourning,
  onSelect,
  onOpenProfile,
  onHoldProfile,
}: Props) {
  const { t } = useBetrayalsLanguage()
  const hold = useRef<{ pointerId: number; x: number; y: number; timer: number } | undefined>(
    undefined
  )
  const heldSeat = useRef<string | undefined>(undefined)
  function clearHold() {
    if (hold.current) window.clearTimeout(hold.current.timer)
    hold.current = undefined
  }
  useEffect(() => clearHold, [])

  return (
    <ul className="betrayals-roster" aria-label={t('Contestant roster')}>
      {view.seats.map((seat) => {
        const cause = seat.exit?.cause ?? (seat.id === announcedNightId ? 'night' : undefined)
        const compactExit = seat.id === compactExitId
        const asleep = sleeping && !cause
        const sadPortrait = mourning && !cause ? sadBetrayalsPortrait(seat.portrait) : undefined
        const nightShield =
          !seat.exit &&
          view.knownNightShieldIds.includes(seat.id) &&
          (seat.id === humanId && view.purchasedNightShieldActive
            ? 'Purchased Night Shield'
            : seat.id === humanId && view.nightShieldCount
              ? view.nightShieldCount > 1
                ? '2 Night Shields'
                : 'Night Shield'
              : 'Won a Night Shield')
        const selectable = !selectableIds || selectableIds.includes(seat.id)
        const openProfile = !selectableIds && seat.id !== humanId ? onOpenProfile : undefined
        const holdProfile = seat.id !== humanId ? onHoldProfile : undefined
        const tied = runoffIds?.includes(seat.id)
        const highlightedInRunoff = tied && (!selectableIds?.length || selectable)
        const confirmedRole = seat.exit?.revealedRole ?? seat.finaleRole
        const knownBetrayer = !cause && view.knownConclaveBetrayerIds.includes(seat.id)
        const sigilRole = confirmedRole ?? (knownBetrayer ? 'betrayer' : undefined)
        const roleLabel = sigilRole && (sigilRole === 'betrayer' ? 'Betrayer' : 'Loyal')
        const exitLabel =
          cause &&
          (cause === 'banished'
            ? 'Banished'
            : cause === 'plain-sight'
              ? 'Murdered in the Great Hall'
              : 'Eliminated at Night')
        const status = [
          tied && 'Tied in the runoff',
          seat.fullImmunity && 'Full Immunity',
          nightShield,
          asleep && 'Asleep',
          exitLabel,
          roleLabel,
        ].filter(Boolean)
        const label = [seat.name, ...status.map((value) => t(String(value)))].join(', ')
        return (
          <li key={seat.id}>
            <button
              type="button"
              className="betrayals-roster__seat"
              aria-label={label}
              aria-haspopup={openProfile ? 'dialog' : undefined}
              aria-pressed={
                openProfile
                  ? undefined
                  : selectedIds
                    ? selectedIds.includes(seat.id)
                    : seat.id === selectedId
              }
              aria-disabled={!selectable || undefined}
              data-seat-id={seat.id}
              data-hold-profile={Boolean(holdProfile) || undefined}
              data-you={seat.id === humanId || undefined}
              data-exit={cause}
              data-role={confirmedRole}
              data-asleep={asleep || undefined}
              data-runoff={runoffIds?.length ? (highlightedInRunoff ? 'tied' : 'other') : undefined}
              onPointerDown={(event) => {
                if (!holdProfile || event.button > 0 || hold.current) return
                heldSeat.current = undefined
                hold.current = {
                  pointerId: event.pointerId,
                  x: event.clientX,
                  y: event.clientY,
                  timer: window.setTimeout(() => {
                    heldSeat.current = seat.id
                    hold.current = undefined
                    holdProfile(seat.id)
                  }, profileHoldMs),
                }
              }}
              onPointerMove={(event) => {
                const press = hold.current
                if (
                  press &&
                  press.pointerId === event.pointerId &&
                  Math.hypot(event.clientX - press.x, event.clientY - press.y) >
                    profileHoldTolerance
                ) {
                  clearHold()
                }
              }}
              onPointerUp={clearHold}
              onPointerLeave={clearHold}
              onPointerCancel={clearHold}
              onContextMenu={holdProfile ? (event) => event.preventDefault() : undefined}
              onClick={(event) => {
                if (heldSeat.current === seat.id && event.detail > 0) {
                  heldSeat.current = undefined
                  return
                }
                if (selectable) (openProfile ?? onSelect)(seat.id)
              }}
            >
              <span className="betrayals-roster__portrait" aria-hidden="true">
                {seat.portrait ? (
                  <img
                    key={sadPortrait || seat.portrait}
                    src={sadPortrait || seat.portrait}
                    data-mourning={
                      Boolean(sadPortrait && sadPortrait !== seat.portrait) || undefined
                    }
                    alt=""
                    decoding="async"
                    draggable={false}
                    onError={(event) => {
                      const image = event.currentTarget
                      if (image.hasAttribute('data-mourning') && seat.portrait) {
                        image.removeAttribute('data-mourning')
                        image.src = seat.portrait
                      }
                    }}
                  />
                ) : (
                  <span className="betrayals-roster__initial">{seat.name[0]}</span>
                )}
                {asleep && <SleepMask portrait={seat.portrait} />}
                {compactExit && (
                  <span
                    aria-hidden="true"
                    className={
                      houseguestGridStyles.cross + ' ' + houseguestGridStyles.crossAnimated
                    }
                    data-brief-exit-mark
                  >
                    <img
                      className={houseguestGridStyles.crossArtwork}
                      src={import.meta.env.BASE_URL + 'evictionmark/evictionmark.png'}
                      alt=""
                      draggable={false}
                    />
                  </span>
                )}
                {cause && !compactExit && (
                  <span
                    className="betrayals-roster__seal"
                    data-seal={cause}
                    title={exitLabel ? t(exitLabel) : undefined}
                  >
                    <CastSigil kind={cause === 'banished' ? cause : 'night'} />
                  </span>
                )}
                <span className={houseguestGridStyles.nameOverlay}>{seat.name}</span>
              </span>
              {tied && (
                <span className="betrayals-roster__runoff-mark" aria-hidden="true">
                  {t('Tied')}
                </span>
              )}
              {sigilRole && (
                <span
                  className="betrayals-roster__role"
                  data-role-sigil={sigilRole}
                  data-private-betrayer={!confirmedRole && knownBetrayer ? true : undefined}
                  aria-hidden="true"
                  title={roleLabel ? t(roleLabel) : undefined}
                >
                  <CastSigil kind={sigilRole === 'betrayer' ? 'betrayer' : 'loyal'} />
                </span>
              )}
              {(seat.fullImmunity || nightShield) && (
                <span className="betrayals-roster__protections" aria-hidden="true">
                  {seat.fullImmunity && (
                    <span title={t('Full Immunity')} data-protection="immunity">
                      <CastSigil kind="immunity" />
                    </span>
                  )}
                  {nightShield && (
                    <span title={t(nightShield)} data-protection="night">
                      <CastSigil kind="shield-night" />
                    </span>
                  )}
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
