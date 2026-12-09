import { useEffect, useState } from 'react'
import { usePresentationReducedMotion } from '../../services/presentation/usePresentationReducedMotion'
import { preloadImage } from '../../utils/preload'
import { CASTLE_ROLE_CATALOG, CASTLE_ROLE_PLAYTEST, type CastleRoleId } from '../castleRoles'
import { HotelBedroom } from '../HotelBedroom'
import { hotelBedroomPath, hotelNightSkies, type NightRoom } from '../hotelBedroomArt'
import { useBetrayalsLanguage } from '../localization/useBetrayalsLanguage'
import type { CastleWeather } from '../presentation'
import { RoleCinematicFilm } from '../RoleCinematicFilm'
import { ROLE_CINEMATIC_MEDIA } from '../roleCinematicScenes'
import './betrayals-cinematics-review.css'

type ResolveAsset = (path: string) => string
type ReviewSection = 'roles' | 'bedrooms'

const roomAngles = {
  window: 'Front window',
  overhead: 'Overhead',
  footboard: 'Footboard',
  pillow: 'Pillow close-up',
  bedside: 'Bedside',
} satisfies Record<'window' | NonNullable<NightRoom['angle']>, string>
type RoomAngle = keyof typeof roomAngles
const skies: Record<NightRoom['sky'], string> = {
  crescent: 'Crescent moon',
  quarter: 'Quarter moon',
  gibbous: 'Gibbous moon',
  full: 'Full moon',
  waning: 'Waning moon',
  storm: 'Storm',
}
const weatherLabels = {
  clear: 'Clear',
  mist: 'Mist',
  rain: 'Rain',
  snow: 'Snow',
} satisfies Record<CastleWeather, string>
const eye = 'assets/ceremonies/shared/shock-eye-seal.webp'
const publicUrl: ResolveAsset = (path) => import.meta.env.BASE_URL + path

type Playback =
  | { kind: 'ready' }
  | { kind: 'loading' }
  | { kind: 'failed' }
  | { kind: 'playing'; media: Readonly<Record<string, string>> }

function RolePreview({
  roleId,
  reducedMotion,
  resolveAsset,
}: {
  roleId: CastleRoleId
  reducedMotion: boolean
  resolveAsset: ResolveAsset
}) {
  const { t } = useBetrayalsLanguage()
  const [playback, setPlayback] = useState<Playback>({ kind: 'ready' })
  const title = t(CASTLE_ROLE_CATALOG[roleId].title)

  useEffect(() => {
    if (playback.kind !== 'loading') return
    let current = true
    const media = Object.entries(ROLE_CINEMATIC_MEDIA[roleId]).map(
      ([name, path]) => [name, resolveAsset(path)] as const
    )
    void Promise.all(media.map(([, url]) => preloadImage(url))).then((images) => {
      if (!current) return
      setPlayback(
        images.every(({ status }) => status === 'loaded')
          ? { kind: 'playing', media: Object.fromEntries(media) }
          : { kind: 'failed' }
      )
    })
    return () => {
      current = false
    }
  }, [playback.kind, roleId, resolveAsset])

  if (playback.kind === 'playing') {
    return (
      <RoleCinematicFilm
        roleId={roleId}
        media={playback.media}
        reducedMotion={reducedMotion}
        embedded
        onContinue={() => setPlayback({ kind: 'ready' })}
      />
    )
  }

  return (
    <div className="cinematics-review__poster">
      <img src={resolveAsset(ROLE_CINEMATIC_MEDIA[roleId].wide)} alt="" />
      <div className="cinematics-review__poster-action">
        <h2>{title}</h2>
        {playback.kind === 'failed' && <p role="status">{t('Scene media could not load.')}</p>}
        <button
          type="button"
          className="cinematics-review__play"
          disabled={playback.kind === 'loading'}
          onClick={() => setPlayback({ kind: 'loading' })}
        >
          {t(
            playback.kind === 'loading'
              ? 'Loading cinematics'
              : playback.kind === 'failed'
                ? 'Retry scene'
                : 'Play scene'
          )}
        </button>
      </div>
    </div>
  )
}

export default function BetrayalsCinematicsReview({
  resolveAsset = publicUrl,
}: {
  resolveAsset?: ResolveAsset
} = {}) {
  const { t } = useBetrayalsLanguage()
  const systemReduced = usePresentationReducedMotion()
  const [section, setSection] = useState<ReviewSection>('roles')
  const [roleId, setRoleId] = useState<CastleRoleId>('good-witch')
  const [angle, setAngle] = useState<RoomAngle>('window')
  const [sky, setSky] = useState<NightRoom['sky']>('full')
  const [silhouette, setSilhouette] = useState<NightRoom['silhouette']>('narrow')
  const [weather, setWeather] = useState<CastleWeather>('clear')
  const [still, setStill] = useState(false)
  const reducedMotion = still || systemReduced
  const room: NightRoom = { sky, silhouette, angle: angle === 'window' ? undefined : angle }

  return (
    <main className="cinematics-review" aria-labelledby="cinematics-review-title">
      <header className="cinematics-review__header">
        <img src={resolveAsset(eye)} alt="" width="62" height="50" />
        <div>
          <p>The Big Eye: Betrayals</p>
          <h1 id="cinematics-review-title">{t('Cinematics review')}</h1>
        </div>
      </header>

      <div className="cinematics-review__layout">
        <div className="cinematics-review__controls">
          <div className="cinematics-review__sections" role="group" aria-label={t('Scene type')}>
            <button
              type="button"
              aria-pressed={section === 'roles'}
              onClick={() => setSection('roles')}
            >
              {t('Castle Roles')}
            </button>
            <button
              type="button"
              aria-pressed={section === 'bedrooms'}
              onClick={() => setSection('bedrooms')}
            >
              {t('Hotel bedrooms')}
            </button>
          </div>

          {section === 'roles' ? (
            <label className="cinematics-review__field">
              {t('Castle Role')}
              <select
                value={roleId}
                onChange={(event) => setRoleId(event.target.value as CastleRoleId)}
              >
                {CASTLE_ROLE_PLAYTEST.map((id) => (
                  <option key={id} value={id}>
                    {t(CASTLE_ROLE_CATALOG[id].title)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className="cinematics-review__field">
                {t('Camera angle')}
                <select
                  value={angle}
                  onChange={(event) => setAngle(event.target.value as RoomAngle)}
                >
                  {Object.entries(roomAngles).map(([id, label]) => (
                    <option key={id} value={id}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="cinematics-review__conditions">
                <label className="cinematics-review__field">
                  {t('Sky')}
                  <select
                    value={sky}
                    onChange={(event) => setSky(event.target.value as NightRoom['sky'])}
                  >
                    {hotelNightSkies.map((id) => (
                      <option key={id} value={id}>
                        {t(skies[id])}
                      </option>
                    ))}
                  </select>
                </label>
                {angle === 'window' && (
                  <label className="cinematics-review__field">
                    {t('Sleeping guest')}
                    <select
                      value={silhouette}
                      onChange={(event) =>
                        setSilhouette(event.target.value as NightRoom['silhouette'])
                      }
                    >
                      <option value="narrow">{t('Guest A')}</option>
                      <option value="broad">{t('Guest B')}</option>
                    </select>
                  </label>
                )}
                {sky !== 'storm' && (
                  <label className="cinematics-review__field">
                    {t('Weather')}
                    <select
                      value={weather}
                      onChange={(event) => setWeather(event.target.value as CastleWeather)}
                    >
                      {Object.entries(weatherLabels).map(([id, label]) => (
                        <option key={id} value={id}>
                          {t(label)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            </>
          )}

          <label className="cinematics-review__motion">
            <input
              type="checkbox"
              checked={reducedMotion}
              disabled={systemReduced}
              onChange={(event) => setStill(event.target.checked)}
            />
            {t('Hold still')}
          </label>
        </div>

        <section className="cinematics-review__screen" aria-label={t('Scene preview')}>
          {section === 'roles' ? (
            <RolePreview
              key={roleId}
              roleId={roleId}
              reducedMotion={reducedMotion}
              resolveAsset={resolveAsset}
            />
          ) : (
            <div className="betrayals-hotel__camera" key={angle}>
              <HotelBedroom
                src={resolveAsset(hotelBedroomPath(room))}
                nightRoom={room}
                weather={weather}
                reducedMotion={reducedMotion}
                resolveAsset={resolveAsset}
              />
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
