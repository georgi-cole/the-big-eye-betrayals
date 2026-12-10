import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import {
  IncomingInboxCardHeader,
  IncomingInboxReply,
} from '../components/IncomingInteractionsInbox/IncomingInboxChrome'
import PlayerAvatar from '../components/PlayerAvatar/PlayerAvatar'
import { preloadImage } from '../utils/preload'
import BetrayalsCinematicSkipButton from './BetrayalsCinematicSkipButton'
import { welcomeHallFallback, welcomeHallShots as art } from './firstSeasonOpeningArt'
import type { FirstSeasonOpening, OpeningAction, OpeningGuest } from './firstSeasonOpening'
import { welcomeCopy, welcomeGuests } from './firstSeasonOpeningCopy'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import type { Run } from './run'
import './betrayals-incoming.css'
import './betrayals-first-season-opening.css'

type Dialogue = { speaker: OpeningGuest | 'host'; text: string }
type Shot = {
  picture: keyof typeof art | 'black'
  camera?: OpeningGuest | 'doorway' | 'arrival' | 'chair' | 'mirror'
  light?: 'falter' | 'dark' | 'returning'
  effect?: 'shadow' | 'impact'
  duration?: number
  dialogue?: Dialogue
  soundCaption?: string
  cue?: [effect: string, volume: number]
}
type Reply = {
  title: string
  message: Dialogue
  choices: { text: string; action: OpeningAction }[]
}
type Sequence = { shots: Shot[]; reply?: Reply }

const hall: Shot = { picture: 'hall', camera: 'doorway' }
const conversation = {
  kian: { picture: 'talk-kian' },
  nova: { picture: 'talk-nova' },
  ivy: { picture: 'talk-ivy' },
} satisfies Record<OpeningGuest, Shot>

function direction(opening: FirstSeasonOpening): Sequence {
  switch (opening.beat) {
    case 'greeting':
      return {
        shots: [
          {
            picture: 'cast',
            camera: 'arrival',
            duration: 1250,
            cue: ['tv:ceremony_conclave_steps', 0.27],
          },
          {
            picture: 'invitation',
            duration: 2350,
            dialogue: { speaker: 'kian', text: welcomeCopy.seating[0] },
          },
          {
            picture: 'nova',
            duration: 3050,
            dialogue: { speaker: 'nova', text: welcomeCopy.seating[1] },
          },
          {
            picture: 'ivy',
            duration: 2950,
            dialogue: { speaker: 'ivy', text: welcomeCopy.seating[2] },
          },
          { picture: 'ivy' },
        ],
        reply: {
          title: welcomeCopy.choose,
          message: { speaker: 'ivy', text: welcomeCopy.seating[2] },
          choices: (['kian', 'nova', 'neutral'] as const).map((value) => ({
            text: welcomeCopy.greeting[value],
            action: { kind: 'greeting', value },
          })),
        },
      }
    case 'reaction': {
      const greeting = opening.greeting ?? 'neutral'
      const speaker = greeting === 'neutral' ? 'ivy' : greeting
      return {
        shots: [
          {
            picture: speaker === 'kian' ? 'fireside' : 'aside',
            duration: 2750,
            dialogue: { speaker, text: welcomeCopy.reaction[greeting] },
          },
        ],
      }
    }
    case 'contact':
      return {
        shots: [{ picture: 'regroup' }],
        reply: {
          title: welcomeCopy.contact,
          message: { speaker: 'ivy', text: welcomeCopy.contactPrompt },
          choices: opening.participants.map((value) => ({
            text: value,
            action: { kind: 'contact', value },
          })),
        },
      }
    case 'proposal': {
      const speaker = opening.contact ?? 'ivy'
      return {
        shots: [conversation[speaker]],
        reply: {
          title: welcomeCopy.privateWord,
          message: { speaker, text: welcomeGuests[speaker].proposal },
          choices: (['accept', 'defer', 'decline'] as const).map((value) => ({
            text: welcomeCopy.intention[value],
            action: { kind: 'intention', value },
          })),
        },
      }
    }
    case 'answer': {
      const speaker = opening.contact ?? 'ivy'
      return {
        shots: [
          {
            ...conversation[speaker],
            duration: 3100,
            dialogue: {
              speaker,
              text: welcomeGuests[speaker].answers[opening.intention ?? 'decline'],
            },
          },
        ],
      }
    }
    case 'protection': {
      const speaker = opening.pactGuest ?? 'kian'
      return {
        shots: [{ picture: `pact-${speaker}` }],
        reply: {
          title: welcomeCopy.protectionTitle,
          message: { speaker, text: welcomeCopy.protection[speaker] },
          choices: [
            { text: welcomeCopy.acceptProtection, action: { kind: 'pact', value: 'accept' } },
            ...(speaker === 'kian'
              ? [{ text: welcomeCopy.askNova, action: { kind: 'pact', value: 'nova' } as const }]
              : []),
            { text: welcomeCopy.declineProtection, action: { kind: 'pact', value: 'decline' } },
          ],
        },
      }
    }
    case 'blackout':
      return {
        shots: [
          {
            ...conversation[opening.contact ?? 'ivy'],
            light: 'falter',
            duration: 980,
            cue: ['tv:ceremony_transition', 0.48],
          },
          {
            picture: 'black',
            light: 'dark',
            duration: 2500,
            dialogue: { speaker: 'nova', text: welcomeCopy.blackoutAlarm },
          },
          {
            picture: 'aisle',
            light: 'dark',
            effect: 'shadow',
            duration: 2300,
            dialogue: { speaker: 'kian', text: welcomeCopy.darkMovement },
            cue: ['tv:ceremony_conclave_cloth', 0.52],
          },
          {
            picture: 'black',
            light: 'dark',
            effect: 'impact',
            duration: 1850,
            soundCaption: welcomeCopy.chairCrash,
            cue: ['tv:ceremony_conclave_chair', 0.96],
          },
        ],
      }
    case 'incident':
      return {
        shots: [
          {
            picture: 'overturned',
            camera: 'chair',
            light: 'returning',
            duration: 2700,
            cue: ['tv:ceremony_reveal', 0.26],
          },
          {
            picture: 'shock',
            camera: 'kian',
            duration: 2500,
            dialogue: { speaker: 'kian', text: welcomeCopy.lookingForIvy },
          },
          {
            picture: 'shock',
            camera: 'nova',
            duration: 3350,
            dialogue: { speaker: 'nova', text: welcomeCopy.novaAlarm },
          },
          {
            picture: 'hall',
            camera: 'mirror',
            duration: 4850,
            dialogue: { speaker: 'host', text: welcomeCopy.murderAnnouncement },
          },
        ],
      }
    default:
      return { shots: [hall] }
  }
}

const fallbackArt: Partial<Record<Shot['picture'], string>> = {
  invitation: art.cast,
  fireside: art.cast,
  regroup: art.cast,
  'talk-kian': art.cast,
  'talk-nova': art.nova,
  'talk-ivy': art.ivy,
  'pact-kian': art['talk-kian'],
  'pact-nova': art['talk-nova'],
  nova: art.aside,
  ivy: art.aside,
  shock: art.hall,
  overturned: art.hall,
}

type Props = {
  run: Run
  motion: boolean
  busy: boolean
  onAction: (action: OpeningAction) => void
  playEffect: (name: string, volume?: number) => void
  saveRetry?: ReactNode
}

function HallSequence({
  opening,
  run,
  motion,
  busy,
  onAction,
  playEffect,
  saveRetry,
}: Props & { opening: FirstSeasonOpening }) {
  const { t, castName } = useBetrayalsLanguage()
  const { shots, reply } = direction(opening)
  const [index, setIndex] = useState(0)
  const shot = shots[index]
  const { duration, cue } = shot
  const picture = shot.picture === 'black' ? undefined : art[shot.picture]
  const last = index === shots.length - 1
  const choice = last ? reply : undefined
  const awaitingReply = Boolean(choice)
  const choiceRef = useRef<HTMLElement>(null)
  const attemptedAction = useRef<OpeningAction>({ kind: 'continue' })
  const failed = Boolean(saveRetry)
  function submit(action: OpeningAction) {
    attemptedAction.current = action
    onAction(action)
  }
  const transition = useEffectEvent(() => {
    if (last) submit({ kind: 'continue' })
    else setIndex(index + 1)
  })
  const sound = useEffectEvent(() => {
    if (cue) playEffect(...cue)
  })

  useEffect(() => {
    if (!duration || failed) return
    const soundTimer = window.setTimeout(sound, 0)
    const timer = window.setTimeout(transition, duration)
    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(soundTimer)
    }
  }, [duration, failed, index])
  useEffect(() => {
    if (awaitingReply) choiceRef.current?.focus({ preventScroll: true })
  }, [awaitingReply, opening.pactGuest])
  useEffect(() => {
    if (opening.beat === 'greeting') {
      for (const picture of [art.aside, art.fireside, art.regroup]) void preloadImage(picture)
    }
    if (opening.beat === 'contact') {
      for (const shot of Object.values(conversation)) void preloadImage(art[shot.picture])
    }
    if (opening.beat === 'proposal' || opening.beat === 'answer') {
      for (const picture of [art.aisle, art.overturned, art.shock, art.hall]) {
        void preloadImage(picture)
      }
    }
    if (opening.beat === 'incident') {
      void preloadImage(art['pact-kian'])
      void preloadImage(art['pact-nova'])
    }
  }, [opening.beat])

  function guestName(id: OpeningGuest | 'host') {
    if (id === 'host') return t(welcomeCopy.host)
    return castName(id, run.seats.find((seat) => seat.id === id)?.name ?? id)
  }

  const speaker = choice && run.seats.find(({ id }) => id === choice.message.speaker)
  const skipAvailable = !['blackout', 'incident', 'protection'].includes(opening.beat)
  const tones = ['positive', 'neutral', 'dismiss'] as const

  return (
    <main
      className="betrayals-welcome"
      data-opening-beat={opening.beat}
      data-motion={motion ? 'on' : 'off'}
      data-picture={shot.picture}
      data-camera={shot.camera}
      data-light={shot.light}
      data-effect={shot.effect}
      data-frame={index}
      aria-labelledby="welcome-hall-title"
    >
      <h1 className="betrayals-welcome__heading" id="welcome-hall-title">
        {t(welcomeCopy.greatHall)}
      </h1>
      {picture && (
        <div className="betrayals-welcome__shot" aria-hidden="true">
          <div className="betrayals-welcome__camera">
            <div className="betrayals-welcome__plate" key={shot.picture}>
              <img
                className="betrayals-welcome__image"
                src={picture}
                alt=""
                onError={({ currentTarget: image }) => {
                  if (shot.picture === 'aisle' || shot.light === 'falter') {
                    image.hidden = true
                    return
                  }
                  if (!image.src.endsWith(welcomeHallFallback)) {
                    image.src = image.src.endsWith(picture)
                      ? (fallbackArt[shot.picture] ?? welcomeHallFallback)
                      : welcomeHallFallback
                    image.dataset.fallback = 'true'
                  }
                }}
              />
              {shot.light === 'returning' && (
                <div
                  className="betrayals-welcome__exposure"
                  style={{ backgroundImage: `url("${picture}")` }}
                />
              )}
              {!shot.light && motion && <div className="betrayals-welcome__reflections" />}
              {shot.effect === 'shadow' && motion && (
                <div className="betrayals-welcome__shadow">
                  <div className="betrayals-welcome__projection" />
                </div>
              )}
            </div>
          </div>
          <div className="betrayals-welcome__lighting" />
        </div>
      )}
      {skipAvailable && (
        <BetrayalsCinematicSkipButton
          ariaLabel={t(welcomeCopy.skip)}
          label={t('Skip')}
          disabled={busy}
          onClick={() => submit({ kind: 'skip' })}
        />
      )}
      <div className="betrayals-welcome__subtitles" aria-live="polite" aria-atomic="true">
        {shot.dialogue && !failed && (
          <p key={index}>
            <strong>{guestName(shot.dialogue.speaker)}</strong>
            <span>{t(shot.dialogue.text)}</span>
          </p>
        )}
        {shot.soundCaption && !failed && (
          <p key={index} className="betrayals-welcome__sound-caption">
            {t(shot.soundCaption)}
          </p>
        )}
        {shot.light === 'falter' && (
          <span className="betrayals-welcome__heading">{t(welcomeCopy.lightsOut)}</span>
        )}
        {shot.light === 'returning' && (
          <span className="betrayals-welcome__heading">{t(welcomeCopy.lightsReturn)}</span>
        )}
      </div>
      {choice && (
        <section
          className="betrayals-welcome__incoming betrayals-inbox-card-theme"
          aria-label={t('Incoming interactions')}
          tabIndex={-1}
          ref={choiceRef}
        >
          <div className="inbox-item inbox-item--priority-medium inbox-item--policy-required inbox-item--unread">
            <IncomingInboxCardHeader
              avatar={
                speaker && (
                  <PlayerAvatar
                    size="sm"
                    player={{
                      id: speaker.id,
                      name: speaker.name,
                      avatar: speaker.portrait ?? '',
                      status: 'active',
                    }}
                    showRelationshipOutline={false}
                    showEvictedStyle={false}
                  />
                )
              }
              sender={guestName(choice.message.speaker)}
              typeLabel={t(choice.title)}
              icon="check_in"
              status={t('Reply required')}
              unread
            />
            <p className="inbox-item__text">{t(choice.message.text)}</p>
            <fieldset className="inbox-item__actions betrayals-welcome__replies" disabled={busy}>
              {choice.choices.map(({ text, action }, position) => (
                <IncomingInboxReply
                  key={text}
                  tone={tones[position]}
                  onClick={() => submit(action)}
                >
                  {action.kind === 'contact' ? guestName(action.value) : t(text)}
                </IncomingInboxReply>
              ))}
            </fieldset>
          </div>
        </section>
      )}
      {saveRetry && (
        <div className="betrayals-welcome-save">
          {saveRetry}
          {!choice && (
            <button
              type="button"
              className="betrayals-ceremony-action--compact"
              disabled={busy}
              onClick={() => submit(attemptedAction.current)}
            >
              {t(welcomeCopy.retrySave)}
            </button>
          )}
        </div>
      )}
    </main>
  )
}

export default function BetrayalsFirstSeasonOpening(props: Props) {
  const opening = props.run.firstSeasonOpening
  return opening && <HallSequence key={opening.beat} {...props} opening={opening} />
}
