import LiveVipGate from '../vip/LiveVipGate'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { answerLiveBallotQuestion } from './betrayalsLiveBallots'
import { explicitLiveReaction } from './betrayalsLiveReactions'
import { IS_BETRAYALS_LIVE_HOSTED } from './qaBuild'
import {
  addressedTableGuests,
  connectBetrayalsGemini,
  getBetrayalsLiveStatus,
  keepLiveHistory,
  liveMessageLimit,
  livePlayerId,
  liveThreadKey,
  mixTableLines,
  prepareBetrayalsLiveTurn,
  readLiveHistory,
  sendBetrayalsLiveTurn,
  verifyBetrayalsLiveVip,
  type BetrayalsLiveRoom,
  type BetrayalsLiveLine,
  type BetrayalsLiveStatus,
  type BetrayalsLiveUsage,
  type GeminiConnectionError,
  type LiveSafetyNotice,
  type PublicDiscussionLine,
} from './betrayalsLiveClient'
import type { LiveConnectionOutcome, LiveTableReaction } from './run'
import './BetrayalsLiveChat.css'

const copy = {
  en: {
    power: 'Power',
    totalPower: 'Total Power',
    pace: 'More Live turns unlock on the next game day.',
    reserve: 'The remaining turns today are reserved for later rooms.',
    seasonLimit: 'This season’s Live request limit is reached.',
    rate: 'Live chat is cooling down. Try again shortly.',
    initiativeLimit: 'Today’s guest-led exchange has been used.',
    settings: 'AI settings',
    connected: 'Gemini connected.',
    emptyGroup: 'Bring up a name or hear what the guests have to say.',
    key: 'Gemini API key',
    connect: 'Connect Gemini',
    required: 'Enter the Gemini key for your Betrayals project.',
    checkingKey: 'Checking access to Gemini…',
    ledger: 'The gateway couldn’t open its usage ledger.',
    rejected: 'Gemini rejected this key. Check that it’s valid and has Gemini API access.',
    unreachable: 'The gateway couldn’t verify access to this Gemini model.',
    invalidKey: 'Enter a valid Gemini API key.',
    chat: 'Live conversation',
    vip: 'You used your five free Live Chat interactions for this castle day. VIP unlocks more.',
    fold: 'Fold Live Chat',
    expand: 'Expand Live Chat',
    message: 'Your message',
    placeholder: 'Write a message…',
    send: 'Send',
    hear: 'Hear the guests',
    check: 'Check connection',
    checking: 'Connecting to Live chat…',
    waiting: 'The guests are thinking…',
    waitingPrivate: 'Waiting for a reply…',
    offline: 'Live chat is unavailable. The regular room controls are available.',
    limit: 'Live chat has reached its limit. You can continue with the regular room controls.',
    busy: 'A reply is already in progress. Try again in a moment.',
    invalid: 'Live chat could not send that message. Try rewording it.',
    player: 'You',
    voteRecord: 'Vote record',
    live: 'Live',
    atTable: 'Speak at the table',
  },
  bg: {
    power: 'Сила',
    totalPower: 'Обща сила',
    pace: 'На следващия ден се отключват още ходове на живо.',
    reserve: 'Останалите ходове днес са запазени за по-късните разговори.',
    seasonLimit: 'Лимитът за разговори на живо за сезона е достигнат.',
    rate: 'Чатът на живо е в кратка пауза. Опитай отново след малко.',
    initiativeLimit: 'Гостите вече започнаха разговор днес.',
    settings: 'Настройки на ИИ',
    connected: 'Gemini е свързан.',
    emptyGroup: 'Предложи име или чуй какво имат да кажат гостите.',
    key: 'API ключ за Gemini',
    connect: 'Свържи Gemini',
    required: 'Въведете ключа за Gemini от проекта си за Betrayals.',
    checkingKey: 'Проверка на достъпа до Gemini…',
    ledger: 'Локалният сървър не можа да отвори регистъра за използване.',
    rejected: 'Gemini отхвърли ключа. Проверете дали е валиден и има достъп до Gemini API.',
    unreachable: 'Локалният сървър не можа да потвърди достъпа до този модел на Gemini.',
    invalidKey: 'Въведете валиден API ключ за Gemini.',
    chat: 'Разговор на живо',
    vip: 'Използва петте си безплатни разговора за този ден в замъка. За още е нужен VIP.',
    fold: 'Свий чата',
    expand: 'Разгъни чата',
    message: 'Твоето съобщение',
    placeholder: 'Напиши съобщение…',
    send: 'Изпрати',
    hear: 'Чуй гостите',
    check: 'Провери връзката',
    checking: 'Свързване с чата на живо…',
    waiting: 'Гостите обмислят какво да кажат…',
    waitingPrivate: 'В очакване на отговор…',
    offline: 'Чатът на живо е недостъпен. Можеш да използваш обичайните бутони в стаята.',
    limit: 'Достигна лимита за чат на живо. Можеш да продължиш с обичайните бутони в стаята.',
    busy: 'Вече се подготвя отговор. Опитай пак след малко.',
    invalid: 'Съобщението не беше изпратено. Опитай да го преформулираш.',
    player: 'Ти',
    voteRecord: 'Запис от вота',
    live: 'На живо',
    atTable: 'Кажи нещо на масата',
  },
  fr: {
    power: 'Puissance',
    totalPower: 'Puissance totale',
    pace: 'De nouveaux tours seront disponibles le prochain jour de jeu.',
    reserve: 'Les tours restants aujourd’hui sont réservés aux discussions suivantes.',
    seasonLimit: 'La limite des échanges en direct de cette saison est atteinte.',
    rate: 'Le chat est brièvement en pause. Réessayez dans un instant.',
    initiativeLimit: 'Les invités ont déjà lancé une discussion aujourd’hui.',
    settings: 'Paramètres IA',
    connected: 'Gemini est connecté.',
    emptyGroup: 'Proposez un nom ou écoutez ce que les invités ont à dire.',
    key: 'Clé API Gemini',
    connect: 'Connecter Gemini',
    required: 'Saisissez la clé Gemini de votre projet Betrayals.',
    checkingKey: 'Vérification de l’accès à Gemini…',
    ledger: 'La passerelle n’a pas pu ouvrir le registre d’utilisation.',
    rejected: 'Gemini a refusé la clé. Vérifiez qu’elle est valide et donne accès à l’API Gemini.',
    unreachable: 'La passerelle n’a pas pu vérifier l’accès à ce modèle Gemini.',
    invalidKey: 'Saisissez une clé API Gemini valide.',
    chat: 'Conversation en direct',
    vip: 'Vous avez utilisé vos cinq interactions gratuites pour cette journée au château. Le VIP permet de continuer.',
    fold: 'Replier le chat en direct',
    expand: 'Déplier le chat en direct',
    message: 'Votre message',
    placeholder: 'Écrivez un message…',
    send: 'Envoyer',
    hear: 'Écouter les invités',
    check: 'Vérifier la connexion',
    checking: 'Connexion au chat en direct…',
    waiting: 'Les invités réfléchissent…',
    waitingPrivate: 'En attente d’une réponse…',
    offline: 'Le chat en direct est indisponible. Les commandes habituelles restent accessibles.',
    limit: 'La limite du chat est atteinte. Vous pouvez continuer avec les commandes habituelles.',
    busy: 'Une réponse est déjà en cours. Réessayez dans un instant.',
    invalid: 'Le message n’a pas été envoyé. Essayez de le reformuler.',
    player: 'Vous',
    voteRecord: 'Relevé de vote',
    live: 'En direct',
    atTable: 'Prendre la parole',
  },
} as const

const safetyCopy = {
  en: {
    host: 'The Big Eye',
    'live-chat-warning':
      'Keep it respectful. Swearing, offensive messages and spam are against the castle rules. Edit your message to continue.',
    'live-chat-final-warning':
      'Final warning. The next breach of the castle rules will remove your access to Live Chat.',
    'live-chat-revoked':
      'Your Live Chat access has been suspended. You can continue with scripted actions. If you think this was a mistake, send a screenshot of the chat to support@kolequant.xyz.',
  },
  bg: {
    host: 'Голямото око',
    'live-chat-warning':
      'Пази добрия тон. Обиди, неуместни съобщения и спам не са позволени. Промени съобщението си.',
    'live-chat-final-warning':
      'Последно предупреждение. При следващо нарушение ще загубиш достъп до чата на живо.',
    'live-chat-revoked':
      'Достъпът ти до чата на живо е спрян. Можеш да продължиш с готовите действия. Ако смяташ, че има грешка, изпрати снимка на чата на support@kolequant.xyz.',
  },
  fr: {
    host: 'The Big Eye',
    'live-chat-warning':
      'Restez respectueux. Les jurons, les messages offensants et le spam enfreignent les règles du château. Modifiez votre message pour continuer.',
    'live-chat-final-warning':
      'Dernier avertissement. La prochaine infraction aux règles du château vous fera perdre l’accès au chat en direct.',
    'live-chat-revoked':
      'Votre accès au chat en direct est suspendu. Vous pouvez continuer avec les actions proposées. Si vous pensez qu’il s’agit d’une erreur, envoyez une capture du chat à support@kolequant.xyz.',
  },
} as const

type Notice = 'limit' | 'unavailable' | 'busy' | 'invalid' | LiveSafetyNotice

function PowerMeter({
  label,
  remaining,
  total,
}: {
  label: string
  remaining: number
  total: number
}) {
  const fraction = total > 0 ? Math.min(1, remaining / total) : 0
  return (
    <div className="betrayals-live-chat__power" data-low={fraction <= 0.2 || undefined}>
      <span className="betrayals-live-chat__power-label">{label}</span>
      <div
        className="betrayals-live-chat__power-track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(fraction * 100)}
      >
        <span style={{ width: `${fraction * 100}%` }} />
      </div>
    </div>
  )
}
type PendingAttempt = { key: string; id: string }
type LiveFallback = { label: string; onOpen: () => void }

type LiveReply = (requestId: string, outcome?: LiveConnectionOutcome) => void

export type LiveTableExchange = {
  requestId: string
  reaction: LiveTableReaction
  responderId: string
  targetId?: string
}

export type LiveTableTranscript = {
  rows: (PublicDiscussionLine | BetrayalsLiveLine)[]
  pending?: BetrayalsLiveLine
  thinkingSpeaker?: string
}

type PublicDiscussion = {
  speeches: readonly PublicDiscussionLine[]
  visible: number
  revealAll: () => void
  renderTranscript: (transcript: LiveTableTranscript) => ReactNode
  deadline?: number
  onReaction?: (exchange: LiveTableExchange) => void
}

export function BetrayalsLiveChat({
  room,
  fallback,
  onReply,
  publicDiscussion,
}: {
  room: BetrayalsLiveRoom
  fallback?: LiveFallback
  onReply?: LiveReply
  publicDiscussion?: PublicDiscussion
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [folded, setFolded] = useState(false)
  const thread = liveThreadKey(room)
  // An old request can never arrive in a different room, day or audience.
  return (
    <LiveThread
      key={JSON.stringify([thread, room.day, room.locale, room.revision])}
      room={room}
      fallback={fallback}
      onReply={onReply}
      publicDiscussion={publicDiscussion}
      draft={drafts[thread] ?? ''}
      folded={folded}
      onToggleFold={() => setFolded((previous) => !previous)}
      onDraftChange={(value) => setDrafts((previous) => ({ ...previous, [thread]: value }))}
    />
  )
}

function LiveThread({
  room,
  fallback,
  onReply,
  publicDiscussion,
  draft,
  folded,
  onToggleFold,
  onDraftChange,
}: {
  room: BetrayalsLiveRoom
  fallback?: LiveFallback
  onReply?: LiveReply
  publicDiscussion?: PublicDiscussion
  draft: string
  folded: boolean
  onToggleFold: () => void
  onDraftChange: (value: string) => void
}) {
  const ui = copy[room.locale]
  const safety = safetyCopy[room.locale]
  const inputId = useId()
  const statusId = useId()
  const settingsId = useId()
  const chatBodyId = useId()
  const log = useRef<HTMLDivElement>(null)
  const pendingRequest = useRef<AbortController | null>(null)
  const previousAttempt = useRef<PendingAttempt | null>(null)
  const [history, setHistory] = useState(() => readLiveHistory(room))
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pendingLine, setPendingLine] = useState<BetrayalsLiveLine>()
  const [thinkingSpeaker, setThinkingSpeaker] = useState<string>()
  const [unrevealed, setUnrevealed] = useState(0)
  const [connection, setConnection] = useState<'checking' | BetrayalsLiveStatus>('checking')
  const [usage, setUsage] = useState<BetrayalsLiveUsage>()
  const connecting = useRef<AbortController | null>(null)
  const [checkingKey, setCheckingKey] = useState(false)
  const [connectionError, setConnectionError] = useState<GeminiConnectionError>()
  const [checkCount, setCheckCount] = useState(0)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const ready =
    connection === 'ready' &&
    !pending &&
    unrevealed === 0 &&
    !checkingKey &&
    notice !== 'limit' &&
    !usage?.reason &&
    room.speakers.length > 0
  const canListen = room.room === 'conclave' && room.speakers.length > 1
  const canInitiate = canListen && usage?.initiativeAvailable !== false
  const { seasonId, day, room: roomKind, afterVote } = room
  const table = roomKind === 'table'
  const guests = room.tableGuests ?? room.speakers
  const tableOpening = room.opening ?? []
  const nextSpeaker =
    unrevealed > 0 ? history[history.length - unrevealed]?.speakerId : thinkingSpeaker
  const typing = table && !!nextSpeaker && (pending || unrevealed > 0)
  const revealedHistory = history.slice(0, history.length - unrevealed)
  const hasTranscript = tableOpening.length > 0 || history.length > 0 || !!pendingLine || typing

  useEffect(() => {
    const controller = new AbortController()
    void getBetrayalsLiveStatus(
      { seasonId, day, room: roomKind, afterVote },
      controller.signal
    ).then((status) => {
      if (controller.signal.aborted) return
      setConnection(status.connection)
      setUsage(status.usage)
    })
    return () => controller.abort()
  }, [checkCount, seasonId, day, roomKind, afterVote])

  useEffect(() => {
    if (!usage?.retryAfterMs) return
    const timer = window.setTimeout(
      () => setCheckCount((previous) => previous + 1),
      usage.retryAfterMs + 100
    )
    return () => window.clearTimeout(timer)
  }, [usage])

  useEffect(
    () => () => {
      pendingRequest.current?.abort()
      connecting.current?.abort()
    },
    []
  )

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [history, pendingLine, unrevealed, typing])

  useEffect(() => {
    if (!unrevealed) return
    const line = history[history.length - unrevealed]
    const delay = 450 + Math.min(650, (line?.text.length ?? 0) * 5)
    const timer = setTimeout(() => setUnrevealed((remaining) => remaining - 1), delay)
    return () => clearTimeout(timer)
  }, [history, unrevealed])

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (connecting.current || pendingRequest.current) return
    const form = event.currentTarget
    const key = String(new FormData(form).get('gemini-key') ?? '').trim()
    form.reset()
    if (!key) return
    const controller = new AbortController()
    connecting.current = controller
    setCheckingKey(true)
    setConnectionError(undefined)
    const error = await connectBetrayalsGemini(key, controller.signal)
    if (controller.signal.aborted) return
    connecting.current = null
    setCheckingKey(false)
    setConnectionError(error)
    if (!error) {
      setNotice(null)
      setConnection('ready')
      setCheckCount((previous) => previous + 1)
      setSettingsOpen(false)
    }
  }

  async function send(initiative = false) {
    const message = draft.trim()
    if (!ready || pendingRequest.current || (initiative ? !canInitiate : !message)) return
    const deadline = publicDiscussion?.deadline
    if (deadline !== undefined && Date.now() >= deadline) return
    const speeches = publicDiscussion?.speeches
    const mixedHistory = speeches ? mixTableLines(speeches, history) : history
    const position = speeches ? { afterPublicLines: speeches.length } : {}
    const playerLine = { speakerId: livePlayerId, text: message, ...position }
    const turn = prepareBetrayalsLiveTurn(room, history, message, initiative, speeches)
    const key = JSON.stringify(turn)
    const attempt =
      previousAttempt.current?.key === key
        ? previousAttempt.current
        : { key, id: crypto.randomUUID() }
    const controller = new AbortController()
    previousAttempt.current = attempt
    pendingRequest.current = controller
    setPending(true)
    setPendingLine(initiative ? undefined : playerLine)
    publicDiscussion?.revealAll()
    if (table) setThinkingSpeaker(turn.speakers[0]?.id)
    setNotice(null)
    setConnectionError(undefined)
    const speakerId = turn.speakers[0]?.id
    const ballotAnswer =
      !initiative && speakerId
        ? answerLiveBallotQuestion(room, history, message, speakerId)
        : undefined
    const result = await sendBetrayalsLiveTurn(
      turn,
      attempt.id,
      controller.signal,
      ballotAnswer && speakerId ? { speakerId, text: ballotAnswer, fromBallot: true } : undefined
    )
    if (controller.signal.aborted) return
    pendingRequest.current = null
    setPending(false)
    setPendingLine(undefined)
    if (deadline !== undefined && Date.now() >= deadline) return
    if ('error' in result) {
      if (!result.uncertain && result.error !== 'busy') previousAttempt.current = null
      if (result.usage) setUsage(result.usage)
      setNotice(result.error === 'limit' && result.usage ? null : result.error)
      if (result.error === 'live-chat-revoked') setConnection('live-chat-revoked')
      if (result.error === 'unavailable') setCheckCount((previous) => previous + 1)
      return
    }
    if (!ballotAnswer) setCheckCount((previous) => previous + 1)
    previousAttempt.current = null
    const appended = initiative
      ? result.lines
      : [playerLine, ...result.lines.map((line) => ({ ...line, ...position }))]
    setHistory(keepLiveHistory(room, history, appended))
    if (table) setUnrevealed(result.lines.length)
    if (!initiative) onDraftChange('')
    const addressed = roomKind === 'private' ? guests[0] : addressedTableGuests(guests, message)[0]
    const explicit = ballotAnswer ? undefined : explicitLiveReaction(message, addressed?.name)
    const privateOutcome =
      roomKind === 'private' &&
      (explicit === 'hostile' || explicit === 'disruptive'
        ? 'strained'
        : explicit === 'reconciling' || explicit === 'supportive'
          ? 'warmer'
          : undefined)
    onReply?.(attempt.id, result.relationship ?? (privateOutcome || undefined))
    const reaction = result.tableReaction?.tone ?? explicit
    if (publicDiscussion && speakerId && reaction && reaction !== 'neutral') {
      const recentGuest = [...mixedHistory]
        .reverse()
        .find((line) => line.speakerId !== livePlayerId)
      const targetId = result.tableReaction
        ? result.tableReaction.targetId
        : (addressed?.id ?? (reaction === 'hostile' ? recentGuest?.speakerId : undefined))
      publicDiscussion.onReaction?.({
        requestId: attempt.id,
        reaction,
        responderId: speakerId,
        targetId: targetId || undefined,
      })
    }
  }

  const connectionCopy = {
    'key-rejected': ui.rejected,
    'provider-unreachable': ui.unreachable,
    invalid: ui.invalidKey,
    unavailable: ui.offline,
    busy: ui.busy,
  }
  const statusCopy = {
    'key-required': IS_BETRAYALS_LIVE_HOSTED ? ui.offline : ui.required,
    'ledger-unavailable': ui.ledger,
    'live-chat-revoked': safety['live-chat-revoked'],
    checking: ui.checking,
    offline: ui.offline,
    ready: '',
  }
  const privateRoom = room.room === 'private'
  const canConnect = connection === 'key-required' || connection === 'ready'
  const allowanceCopy = {
    day: ui.pace,
    pace: ui.pace,
    'room-reserve': ui.reserve,
    season: ui.seasonLimit,
    rate: ui.rate,
    capacity: ui.limit,
    vip: ui.vip,
  }
  const fallbackAvailable =
    connection === 'offline' ||
    connection === 'key-required' ||
    connection === 'ledger-unavailable' ||
    connection === 'live-chat-revoked' ||
    Boolean(usage?.reason) ||
    notice === 'limit' ||
    notice === 'unavailable'
  const status =
    (checkingKey && ui.checkingKey) ||
    (connectionError && connectionCopy[connectionError]) ||
    (pending && !table && (privateRoom ? ui.waitingPrivate : ui.waiting)) ||
    statusCopy[connection] ||
    (usage?.reason && allowanceCopy[usage.reason]) ||
    (notice && (notice === 'unavailable' ? ui.offline : { ...ui, ...safety }[notice]))
  const showSafetyHost =
    connection === 'live-chat-revoked' ||
    notice === 'live-chat-warning' ||
    notice === 'live-chat-final-warning'
  const showConnectionControl = !IS_BETRAYALS_LIVE_HOSTED || connection === 'offline'
  const showCount = draft.length >= liveMessageLimit - 40

  return (
    <section
      className={
        'betrayals-live-chat' +
        (privateRoom ? ' betrayals-live-chat--private' : '') +
        (publicDiscussion ? ' betrayals-live-chat--at-table' : '')
      }
      aria-label={ui.chat}
    >
      <div className="betrayals-live-chat__fold-row">
        <button
          type="button"
          className="betrayals-live-chat__fold"
          aria-label={folded ? ui.expand : ui.fold}
          aria-expanded={!folded}
          aria-controls={chatBodyId}
          onClick={onToggleFold}
        >
          <span aria-hidden="true" />
        </button>
        {folded && fallback && (
          <button
            type="button"
            className="betrayals-live-chat__secondary"
            onClick={fallback.onOpen}
          >
            {fallback.label}
          </button>
        )}
      </div>
      {publicDiscussion ? (
        publicDiscussion.renderTranscript({
          rows: mixTableLines(
            publicDiscussion.speeches.slice(0, publicDiscussion.visible),
            pendingLine ? [...revealedHistory, pendingLine] : revealedHistory
          ),
          pending: pendingLine,
          thinkingSpeaker: typing ? nextSpeaker : undefined,
        })
      ) : !privateRoom || hasTranscript ? (
        <div
          className="betrayals-live-chat__log"
          hidden={folded}
          role="log"
          aria-label={ui.chat}
          ref={log}
          tabIndex={0}
        >
          {!hasTranscript && <p className="betrayals-live-chat__empty">{ui.emptyGroup}</p>}
          {[...tableOpening, ...revealedHistory].map(({ speakerId, text, fromBallot }, index) => {
            const isPlayer = speakerId === livePlayerId
            const name = isPlayer ? ui.player : guests.find(({ id }) => id === speakerId)?.name
            return (
              <article
                key={index + ':' + speakerId + ':' + text}
                className={
                  isPlayer
                    ? 'betrayals-live-chat__message betrayals-live-chat__message--player'
                    : 'betrayals-live-chat__message'
                }
              >
                <div className="betrayals-live-chat__author">
                  <strong>{name}</strong>
                  {!isPlayer && index >= tableOpening.length && (
                    <span className="betrayals-live-chat__source">
                      {fromBallot ? ui.voteRecord : ui.live}
                    </span>
                  )}
                </div>
                <p>{text}</p>
              </article>
            )
          })}
          {pendingLine && (
            <article className="betrayals-live-chat__message betrayals-live-chat__message--player betrayals-live-chat__message--pending">
              <div className="betrayals-live-chat__author">
                <strong>{ui.player}</strong>
              </div>
              <p>{pendingLine.text}</p>
            </article>
          )}
          {typing && (
            <article
              className="betrayals-live-chat__message betrayals-live-chat__typing"
              role="status"
              aria-label={ui.waiting}
            >
              <strong>{guests.find(({ id }) => id === nextSpeaker)?.name}</strong>
              <span className="betrayals-live-chat__typing-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </article>
          )}
        </div>
      ) : null}
      <footer id={chatBodyId} className="betrayals-live-chat__footer" hidden={folded}>
        {status && (
          <p
            className="betrayals-live-chat__status"
            id={statusId}
            role={showSafetyHost ? 'alert' : 'status'}
          >
            {showSafetyHost && <strong>{safety.host} </strong>}
            {status}
          </p>
        )}
        {usage?.reason === 'vip' && (
          <LiveVipGate
            locale={room.locale}
            href="#/store/vip"
            sync={verifyBetrayalsLiveVip}
            onVerified={() => {
              setNotice(null)
              setCheckCount((previous) => previous + 1)
            }}
          />
        )}
        {usage?.powerLimit !== undefined && (
          <PowerMeter label={ui.power} remaining={usage.turnsLeft} total={usage.powerLimit} />
        )}
        {usage && usage.seasonLeft * 10 < usage.seasonLimit && (
          <PowerMeter
            label={ui.totalPower}
            remaining={usage.seasonLeft}
            total={usage.seasonLimit}
          />
        )}
        {!IS_BETRAYALS_LIVE_HOSTED && settingsOpen && (
          <section
            className="betrayals-live-chat__settings"
            id={settingsId}
            aria-label={ui.settings}
          >
            {connection === 'ready' && !notice && !connectionError && (
              <p className="betrayals-live-chat__status">{ui.connected}</p>
            )}
            {canConnect ? (
              <form
                method="post"
                className="betrayals-live-chat__controls"
                onSubmit={(event) => void connect(event)}
              >
                <input
                  type="password"
                  name="gemini-key"
                  aria-label={ui.key}
                  placeholder={ui.key}
                  autoComplete="off"
                  maxLength={512}
                  required
                  disabled={checkingKey || pending}
                />
                <button
                  type="submit"
                  className="betrayals-live-chat__secondary"
                  disabled={checkingKey || pending}
                >
                  {ui.connect}
                </button>
              </form>
            ) : (
              <button
                type="button"
                className="betrayals-live-chat__secondary"
                disabled={connection === 'checking'}
                onClick={() => {
                  setConnection('checking')
                  setCheckCount((previous) => previous + 1)
                }}
              >
                {ui.check}
              </button>
            )}
          </section>
        )}
        <form
          className="betrayals-live-chat__composer"
          onSubmit={(event) => {
            event.preventDefault()
            void send()
          }}
        >
          <label className="betrayals-live-chat__label" htmlFor={inputId}>
            {ui.message}
          </label>
          <div className="betrayals-live-chat__compose-line">
            <textarea
              id={inputId}
              rows={1}
              maxLength={liveMessageLimit}
              aria-describedby={status ? statusId : undefined}
              placeholder={publicDiscussion ? ui.atTable : ui.placeholder}
              disabled={!ready}
              value={draft}
              onChange={(event) => onDraftChange(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  void send()
                }
              }}
            />
            <button
              type="submit"
              className="betrayals-live-chat__send"
              disabled={!ready || !draft.trim()}
              aria-busy={pending}
            >
              {ui.send}
            </button>
          </div>
          {(showConnectionControl || fallbackAvailable || canListen || showCount) && (
            <div className="betrayals-live-chat__toolbar">
              {showConnectionControl && (
                <button
                  type="button"
                  className="betrayals-live-chat__secondary betrayals-live-chat__connection"
                  aria-expanded={IS_BETRAYALS_LIVE_HOSTED ? undefined : settingsOpen}
                  aria-controls={settingsOpen ? settingsId : undefined}
                  onClick={() => {
                    if (IS_BETRAYALS_LIVE_HOSTED) {
                      setConnection('checking')
                      setCheckCount((previous) => previous + 1)
                    } else {
                      setSettingsOpen(!settingsOpen)
                    }
                  }}
                >
                  {IS_BETRAYALS_LIVE_HOSTED ? ui.check : ui.settings}
                </button>
              )}
              {fallbackAvailable && fallback && (
                <button
                  type="button"
                  className="betrayals-live-chat__secondary"
                  onClick={fallback.onOpen}
                >
                  {fallback.label}
                </button>
              )}
              {canListen && (
                <button
                  type="button"
                  className="betrayals-live-chat__secondary"
                  disabled={!ready || !canInitiate}
                  title={canInitiate ? undefined : ui.initiativeLimit}
                  onClick={() => void send(true)}
                >
                  {ui.hear}
                </button>
              )}
              {showCount && (
                <span className="betrayals-live-chat__count">
                  {draft.length}/{liveMessageLimit}
                </span>
              )}
            </div>
          )}
        </form>
      </footer>
    </section>
  )
}
