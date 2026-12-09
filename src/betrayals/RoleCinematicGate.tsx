import { useEffect, useEffectEvent, useState, type ComponentProps, type ComponentType } from 'react'
import BetrayalsCinematicSkipButton from './BetrayalsCinematicSkipButton'
import type { CastleRoleId } from './castleRoles'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import type { RoleCinematicFilm } from './RoleCinematicFilm'
import './role-cinematic-loading.css'

type FilmProps = ComponentProps<typeof RoleCinematicFilm>
type PreparedFilm = { Film: ComponentType<FilmProps>; media: FilmProps['media'] }

const eye = import.meta.env.BASE_URL + 'assets/ceremonies/shared/shock-eye-seal.webp'
const seasonLoadMinimumMs = 360
const seasonLoadGraceMs = 2200
const playbackLoadGraceMs = 1100

async function prepareRoleFilm(roleId: CastleRoleId): Promise<PreparedFilm> {
  const [{ prepareRoleCinematicMedia }, { RoleCinematicFilm: Film }] = await Promise.all([
    import('./roleCinematicPack'),
    import('./RoleCinematicFilm'),
  ])
  return { Film, media: await prepareRoleCinematicMedia(roleId) }
}

export function RoleCinematicGate({
  roleId,
  prefetch = false,
  onContinue,
}: {
  roleId: CastleRoleId
  prefetch?: boolean
  onContinue: () => void
}) {
  const { t } = useBetrayalsLanguage()
  const [film, setFilm] = useState<PreparedFilm>()
  const finish = useEffectEvent(onContinue)
  useEffect(() => {
    let closed = false
    const start = performance.now()
    let minimum: number | undefined
    const finishLoading = (ready?: PreparedFilm) => {
      if (closed) return
      closed = true
      window.clearTimeout(deadline)
      if (ready && !prefetch) setFilm(ready)
      else finish()
    }
    const deadline = window.setTimeout(
      finishLoading,
      prefetch ? seasonLoadGraceMs : playbackLoadGraceMs
    )
    const whenSettled = (ready?: PreparedFilm) => {
      if (closed) return
      const remaining = prefetch ? seasonLoadMinimumMs - (performance.now() - start) : 0
      if (remaining > 0) minimum = window.setTimeout(() => finishLoading(ready), remaining)
      else finishLoading(ready)
    }
    void prepareRoleFilm(roleId).then(whenSettled, () => whenSettled())
    return () => {
      closed = true
      window.clearTimeout(deadline)
      window.clearTimeout(minimum)
    }
  }, [roleId, prefetch])

  if (film) return <film.Film roleId={roleId} media={film.media} onContinue={onContinue} />

  return (
    <div className="betrayals-role-loading">
      <div role="status" className="betrayals-role-loading__status">
        <img src={eye} alt="" width="256" height="192" />
        <p>{t('Loading cinematics')}</p>
      </div>
      <BetrayalsCinematicSkipButton
        onClick={onContinue}
        ariaLabel={t('Skip cinematic')}
        label={t('Skip')}
      />
    </div>
  )
}
