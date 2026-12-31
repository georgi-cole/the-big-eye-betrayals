import LiveVipGate from '../vip/LiveVipGate'
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from 'react'
import { getVerifiedReplyAdUnit } from '../services/ads/admobBridge'
import { LIVE_RECHARGE_ENERGY } from './socialResources'
import { answerBetrayalsLiveDecision } from './betrayalsLiveDecisions'
import { explicitLiveReaction } from './betrayalsLiveReactions'
import { IS_BETRAYALS_LIVE_HOSTED } from './qaBuild'
import {
  addressedTableGuests,
  beginBetrayalsReplyAd,
  connectBetrayalsGemini,
  getBetrayalsLiveStatus,
  keepLiveHistory,
  liveAttemptKey,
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
import {
  getBetrayalsLiveConsent,
  type LiveConsentState,
  setBetrayalsLiveConsent,
  subscribeBetrayalsLiveConsent,
} from './betrayalsLiveConsent'
import './BetrayalsLiveChat.css'

const consentCopy = {
  en: {
    title: 'Live Chat privacy',
    disclosure:
      'For AI replies, your messages, recent chat and game context go via Supabase to OpenAI or Google Gemini. Avoid personal details.',
    allow: 'Allow Live',
    enable: 'Enable Live',
    decline: 'Not now',
    revoke: 'Turn off Live',
    policy: 'Privacy policy',
  },
  bg: {
    title: 'Поверителност в Live Chat',
    disclosure:
      'За ИИ отговори изпращаме съобщенията ти, скорошния разговор и игровия контекст чрез Supabase до OpenAI или Google Gemini. Не споделяй лични данни.',
    allow: 'Разреши Live',
    enable: 'Включи Live',
    decline: 'Не сега',
    revoke: 'Изключи Live',
    policy: 'Политика за поверителност',
  },
  fr: {
    title: 'Confidentialité du chat en direct',
    disclosure:
      'Pour les réponses IA, vos messages, échanges récents et contexte du jeu passent par Supabase vers OpenAI ou Google Gemini. Évitez les données personnelles.',
    allow: 'Autoriser le direct',
    enable: 'Activer le direct',
    decline: 'Pas maintenant',
    revoke: 'Désactiver le direct',
    policy: 'Politique de confidentialité',
  },
}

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
    fold: 'Fold Live Chat',
    expand: 'Expand Live Chat',
    message: 'Your message',
    placeholder: 'Write a message…',
    send: 'Send',
    hear: 'Hear the guests',
    check: 'Check connection',
    checkReply: 'Check reply',
    interrupted: 'The connection dropped. Check for your reply.',
    noReply: 'No reply came through. Your message is ready to resend.',
    day: 'Live Chat returns next castle day.',
    utcDay: 'Your Live Chat allowance renews at midnight UTC.',
    funding: 'Live Chat is taking a break. You can keep playing with Castle actions.',
    energy: 'You need 1 Energy to send your next message.',
    messageCost: '1 Energy per reply',
    recharge: `Watch ad for +${LIVE_RECHARGE_ENERGY} Energy`,
    rechargeReplies: `Watch ad for +3 replies and +${LIVE_RECHARGE_ENERGY} Energy`,
    rewardPending: 'Checking reward…',
    rewardWaiting: 'Bonus replies are awaiting confirmation. Check again in a moment.',
    adsUsed: 'You’ve used today’s ad recharges.',
    adUnavailable: 'An ad is unavailable right now.',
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
    fold: 'Свий чата',
    expand: 'Разгъни чата',
    message: 'Твоето съобщение',
    placeholder: 'Напиши съобщение…',
    send: 'Изпрати',
    hear: 'Чуй гостите',
    check: 'Провери връзката',
    checkReply: 'Провери за отговор',
    interrupted: 'Връзката прекъсна. Провери за отговор.',
    noReply: 'Няма отговор. Можеш да изпратиш съобщението отново.',
    day: 'Чатът на живо се връща на следващия ден в замъка.',
    utcDay: 'Лимитът за чат се подновява в полунощ по UTC.',
    funding: 'Чатът на живо е в пауза. Можеш да продължиш с действията в замъка.',
    energy: 'За следващото съобщение ти трябва 1 енергия.',
    messageCost: '1 енергия за отговор',
    recharge: `Реклама за +${LIVE_RECHARGE_ENERGY} енергия`,
    rechargeReplies: `Реклама за +3 отговора и +${LIVE_RECHARGE_ENERGY} енергия`,
    rewardPending: 'Проверяваме наградата…',
    rewardWaiting: 'Допълнителните отговори чакат потвърждение. Провери след малко.',
    adsUsed: 'Използва днешните реклами за презареждане.',
    adUnavailable: 'В момента няма налична реклама.',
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
    fold: 'Replier le chat en direct',
    expand: 'Déplier le chat en direct',
    message: 'Votre message',
    placeholder: 'Écrivez un message…',
    send: 'Envoyer',
    hear: 'Écouter les invités',
    check: 'Vérifier la connexion',
    checkReply: 'Chercher la réponse',
    interrupted: 'La connexion a été coupée. Vérifiez si une réponse est arrivée.',
    noReply: 'Aucune réponse reçue. Vous pouvez renvoyer votre message.',
    day: 'Le chat reprend au prochain jour au château.',
    utcDay: 'Votre quota de chat se renouvelle à minuit UTC.',
    funding: 'Le chat est en pause. Vous pouvez continuer avec les actions du château.',
    energy: 'Il vous faut 1 énergie pour envoyer votre prochain message.',
    messageCost: '1 énergie par réponse',
    recharge: `Publicité pour +${LIVE_RECHARGE_ENERGY} énergie`,
    rechargeReplies: `Publicité pour +3 réponses et +${LIVE_RECHARGE_ENERGY} énergie`,
    rewardPending: 'Vérification du bonus…',
    rewardWaiting: 'Les réponses bonus attendent une confirmation. Réessayez dans un instant.',
    adsUsed: 'Vous avez utilisé les recharges publicitaires du jour.',
    adUnavailable: 'Aucune publicité disponible pour le moment.',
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

type Notice =
  | 'limit'
  | 'unavailable'
  | 'uncertain'
  | 'no-reply'
  | 'funding'
  | 'busy'
  | 'invalid'
  | LiveSafetyNotice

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
type PendingAttempt = {
  id: string
  turn: ReturnType<typeof prepareBetrayalsLiveTurn>
  groundedReply?: BetrayalsLiveLine
  startedAt: number
}
type LiveFallback = { label: string; onOpen: () => void }

type LiveReply = (requestId: string, outcome?: LiveConnectionOutcome, cost?: 1) => void
export type LiveRecharge = {
  watch: (verification?: { customData: string }) => Promise<boolean>
  pending: boolean
  dailyLimit: boolean
  available: boolean
}

function storedAttempt(key: string): PendingAttempt | null {
  if (!IS_BETRAYALS_LIVE_HOSTED) return null
  try {
    const saved: (PendingAttempt & { ballot?: BetrayalsLiveLine }) | null = JSON.parse(
      sessionStorage.getItem(key) ?? 'null'
    )
    if (saved?.id && saved.turn?.message !== undefined && Date.now() - saved.startedAt < 3600_000) {
      const { ballot, ...attempt } = saved
      return { ...attempt, groundedReply: attempt.groundedReply ?? ballot }
    }
    sessionStorage.removeItem(key)
  } catch {
    // A blocked browser store still allows recovery while this conversation is open.
  }
  return null
}

function saveAttempt(key: string, attempt: PendingAttempt | null) {
  if (!IS_BETRAYALS_LIVE_HOSTED) return
  try {
    if (attempt) sessionStorage.setItem(key, JSON.stringify(attempt))
    else sessionStorage.removeItem(key)
  } catch {
    // The in-memory receipt remains usable.
  }
}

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
  energy,
  recharge,
  offerAction,
}: {
  room: BetrayalsLiveRoom
  fallback?: LiveFallback
  onReply?: LiveReply
  publicDiscussion?: PublicDiscussion
  energy?: number
  recharge?: LiveRecharge
  offerAction?: (message: string) => LiveFallback | undefined
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [recentAction, setRecentAction] = useState<{ threadDay: string; message: string }>()
  const [rewardWait, setRewardWait] = useState<{ threadDay: string; until: number }>()
  const [folded, setFolded] = useState(false)
  const consentState = useSyncExternalStore(
    subscribeBetrayalsLiveConsent,
    () => getBetrayalsLiveConsent(room),
    () => 'unasked' as const
  )
  const thread = JSON.stringify([room.consentProfileId ?? null, liveThreadKey(room)])
  const threadDay = JSON.stringify([thread, room.day])
  const draft = drafts[thread] ?? ''
  const updateDraft = (value: string) => setDrafts((previous) => ({ ...previous, [thread]: value }))
  if (IS_BETRAYALS_LIVE_HOSTED && consentState !== 'granted') {
    return (
      <LiveConsentEntry
        key={threadDay}
        room={room}
        state={consentState}
        draft={draft}
        onDraftChange={updateDraft}
        folded={folded}
        onToggleFold={() => setFolded((previous) => !previous)}
        fallback={fallback}
        publicDiscussion={publicDiscussion}
      />
    )
  }
  // An old request can never arrive in a different room, day or audience.
  return (
    <LiveThread
      key={JSON.stringify([thread, room.day, room.locale, room.revision])}
      room={room}
      fallback={fallback}
      onReply={onReply}
      publicDiscussion={publicDiscussion}
      energy={energy}
      recharge={recharge}
      offerAction={offerAction}
      actionMessage={recentAction?.threadDay === threadDay ? recentAction.message : undefined}
      onActionMessage={(message) => setRecentAction(message ? { threadDay, message } : undefined)}
      rewardWaitUntil={rewardWait?.threadDay === threadDay ? rewardWait.until : undefined}
      onRewardWait={(until) => setRewardWait(until ? { threadDay, until } : undefined)}
      draft={draft}
      folded={folded}
      onToggleFold={() => setFolded((previous) => !previous)}
      onDraftChange={updateDraft}
    />
  )
}

// The unapproved view never mounts LiveThread: no status, AI, reward or account request
// is started before the player explicitly grants permission for this profile.
function LiveConsentEntry({
  room,
  state,
  draft,
  onDraftChange,
  folded,
  onToggleFold,
  fallback,
  publicDiscussion,
}: {
  room: BetrayalsLiveRoom
  state: LiveConsentState
  draft: string
  onDraftChange: (value: string) => void
  folded: boolean
  onToggleFold: () => void
  fallback?: LiveFallback
  publicDiscussion?: PublicDiscussion
}) {
  const [showConsent, setShowConsent] = useState(false)
  const consentTitle = useId()
  const inputId = useId()
  const bodyId = useId()
  const consent = consentCopy[room.locale]
  const ui = copy[room.locale]
  const canListen = room.room === 'conclave' && room.speakers.length > 1
  const requestConsent = () => setShowConsent(true)
  return (
    <section
      className={
        'betrayals-live-chat' +
        (room.room === 'private' ? ' betrayals-live-chat--private' : '') +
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
          aria-controls={bodyId}
          onClick={onToggleFold}
        >
          <span aria-hidden="true" />
        </button>
        {state === 'disabled' && (
          <button
            type="button"
            className="betrayals-live-chat__revoke"
            onClick={() => {
              if (folded) onToggleFold()
              requestConsent()
            }}
          >
            {consent.enable}
          </button>
        )}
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
      {publicDiscussion?.renderTranscript({
        rows: publicDiscussion.speeches.slice(0, publicDiscussion.visible),
      })}
      <footer
        id={bodyId}
        className="betrayals-live-chat__footer"
        hidden={folded || (state === 'disabled' && !showConsent)}
      >
        {showConsent ? (
          <div className="betrayals-live-chat__privacy" aria-labelledby={consentTitle}>
            <strong id={consentTitle}>{consent.title}</strong>
            <p>{consent.disclosure}</p>
            <a href={`${import.meta.env.BASE_URL}legal/privacy-policy.html`}>{consent.policy}</a>
            <div className="betrayals-live-chat__toolbar">
              <button
                type="button"
                className="betrayals-live-chat__send"
                onClick={() => setBetrayalsLiveConsent(room, true)}
              >
                {consent.allow}
              </button>
              <button
                type="button"
                className="betrayals-live-chat__secondary"
                onClick={() => {
                  setShowConsent(false)
                  setBetrayalsLiveConsent(room, false)
                  onDraftChange('')
                  fallback?.onOpen()
                }}
              >
                {consent.decline}
              </button>
            </div>
          </div>
        ) : state === 'unasked' ? (
          <>
            <form
              className="betrayals-live-chat__composer"
              onSubmit={(event) => {
                event.preventDefault()
                if (draft.trim()) requestConsent()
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
                  placeholder={publicDiscussion ? ui.atTable : ui.placeholder}
                  value={draft}
                  onChange={(event) => onDraftChange(event.currentTarget.value)}
                  onKeyDown={(event) => {
                    if (
                      event.key === 'Enter' &&
                      !event.shiftKey &&
                      !event.nativeEvent.isComposing
                    ) {
                      event.preventDefault()
                      if (draft.trim()) requestConsent()
                    }
                  }}
                />
                <button
                  type="submit"
                  className="betrayals-live-chat__send"
                  disabled={!draft.trim()}
                >
                  {ui.send}
                </button>
              </div>
            </form>
            {canListen && (
              <button
                type="button"
                className="betrayals-live-chat__secondary"
                onClick={requestConsent}
              >
                {ui.hear}
              </button>
            )}
          </>
        ) : null}
      </footer>
    </section>
  )
}

function LiveThread({
  room,
  fallback,
  onReply,
  publicDiscussion,
  energy,
  recharge,
  offerAction,
  actionMessage,
  onActionMessage,
  rewardWaitUntil,
  onRewardWait,
  draft,
  folded,
  onToggleFold,
  onDraftChange,
}: {
  room: BetrayalsLiveRoom
  fallback?: LiveFallback
  onReply?: LiveReply
  publicDiscussion?: PublicDiscussion
  energy?: number
  recharge?: LiveRecharge
  offerAction?: (message: string) => LiveFallback | undefined
  actionMessage?: string
  onActionMessage: (message?: string) => void
  rewardWaitUntil?: number
  onRewardWait: (until?: number) => void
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
  const attemptKey = liveAttemptKey(room)
  const [unresolved, setUnresolved] = useState(() => storedAttempt(attemptKey))
  const previousAttempt = useRef(unresolved)
  const [rewardNotice, setRewardNotice] = useState<string>()
  const [confirmingReward, setConfirmingReward] = useState(false)
  const rewardCheck = useRef<AbortController | null>(null)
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
  const [notice, setNotice] = useState<Notice | null>(unresolved ? 'uncertain' : null)
  const needsEnergy = usage?.energyCost === 1 && energy === 0
  const roomReady =
    connection === 'ready' &&
    !pending &&
    !confirmingReward &&
    unrevealed === 0 &&
    !checkingKey &&
    room.speakers.length > 0
  const ready = roomReady && !unresolved && !needsEnergy && notice !== 'limit' && !usage?.reason
  const canListen = room.room === 'conclave' && room.speakers.length > 1
  const canInitiate = roomReady && !unresolved && canListen && usage?.initiativeAvailable !== false
  const { seasonId, day, room: roomKind, afterVote, activeGuests } = room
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
      { seasonId, day, room: roomKind, afterVote, activeGuests },
      controller.signal
    ).then((status) => {
      if (controller.signal.aborted) return
      setConnection(status.connection)
      setUsage(status.usage)
    })
    return () => controller.abort()
  }, [checkCount, seasonId, day, roomKind, afterVote, activeGuests])

  useEffect(() => () => rewardCheck.current?.abort(), [])

  useEffect(() => {
    if (!rewardWaitUntil || usage?.reason !== 'day') return
    const remaining = rewardWaitUntil - Date.now()
    const timer = window.setTimeout(
      () => {
        if (Date.now() >= rewardWaitUntil) setRewardNotice(ui.rewardWaiting)
        else setCheckCount((previous) => previous + 1)
      },
      Math.max(0, Math.min(remaining, 1500))
    )
    return () => window.clearTimeout(timer)
  }, [rewardWaitUntil, usage, ui.rewardWaiting])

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

  async function send(initiative = false, recovering = false) {
    const saved = recovering ? previousAttempt.current : null
    if (
      pendingRequest.current ||
      (recovering ? !saved : initiative ? !canInitiate : !ready || !draft.trim())
    )
      return
    const deadline = publicDiscussion?.deadline
    if (deadline !== undefined && Date.now() >= deadline) return
    const speeches = publicDiscussion?.speeches
    const mixedHistory = speeches ? mixTableLines(speeches, history) : history
    const position = speeches ? { afterPublicLines: speeches.length } : {}
    const turn =
      saved?.turn ??
      prepareBetrayalsLiveTurn(
        room,
        history,
        draft,
        initiative,
        speeches,
        energy === undefined ? undefined : energy > 0
      )
    initiative = turn.initiative === true
    const message = turn.message
    const playerLine = { speakerId: livePlayerId, text: message, ...position }
    const speakerId = turn.speakers[0]?.id
    const groundedReply =
      !initiative && speakerId && (!saved || saved.groundedReply)
        ? (answerBetrayalsLiveDecision(room, history, message, speakerId) ?? saved?.groundedReply)
        : undefined
    const attempt = saved ?? {
      id:
        previousAttempt.current &&
        JSON.stringify(previousAttempt.current.turn) === JSON.stringify(turn)
          ? previousAttempt.current.id
          : crypto.randomUUID(),
      startedAt: Date.now(),
      turn,
      groundedReply,
    }
    const controller = new AbortController()
    previousAttempt.current = attempt
    saveAttempt(attemptKey, attempt)
    pendingRequest.current = controller
    setPending(true)
    setPendingLine(initiative ? undefined : playerLine)
    publicDiscussion?.revealAll()
    if (table) setThinkingSpeaker(turn.speakers[0]?.id)
    setNotice(null)
    setConnectionError(undefined)
    const result = await sendBetrayalsLiveTurn(
      turn,
      attempt.id,
      controller.signal,
      groundedReply,
      room
    )
    if (controller.signal.aborted) return
    pendingRequest.current = null
    setPending(false)
    setPendingLine(undefined)
    if (deadline !== undefined && Date.now() >= deadline) return
    if (
      'error' in result &&
      (result.uncertain || result.error === 'busy') &&
      IS_BETRAYALS_LIVE_HOSTED
    ) {
      setUnresolved(attempt)
      setNotice('uncertain')
      return
    }
    if (!('error' in result) || (!result.uncertain && result.error !== 'busy')) {
      previousAttempt.current = null
      saveAttempt(attemptKey, null)
      setUnresolved(null)
    }
    if ('error' in result) {
      if (recovering && !initiative) onDraftChange(message)
      if (result.usage) setUsage(result.usage)
      setNotice(
        result.error === 'limit' && result.usage
          ? null
          : result.error === 'unavailable' && (recovering || IS_BETRAYALS_LIVE_HOSTED)
            ? 'no-reply'
            : result.error
      )
      if (result.error === 'live-chat-revoked') setConnection('live-chat-revoked')
      if (result.error === 'unavailable' || result.error === 'funding')
        setCheckCount((previous) => previous + 1)
      return
    }
    if (!groundedReply) setCheckCount((previous) => previous + 1)
    const appended = initiative
      ? result.lines
      : [playerLine, ...result.lines.map((line) => ({ ...line, ...position }))]
    setHistory(keepLiveHistory(room, history, appended))
    if (table) setUnrevealed(result.lines.length)
    if (!initiative) {
      onDraftChange('')
      onActionMessage(groundedReply ? undefined : message)
    }
    const addressed = roomKind === 'private' ? guests[0] : addressedTableGuests(guests, message)[0]
    const explicit = groundedReply ? undefined : explicitLiveReaction(message, addressed?.name)
    const privateOutcome =
      roomKind === 'private' &&
      (explicit === 'hostile' || explicit === 'disruptive'
        ? 'strained'
        : explicit === 'reconciling' || explicit === 'supportive'
          ? 'warmer'
          : undefined)
    const outcome = result.relationship ?? (privateOutcome || undefined)
    if (result.energyCost) onReply?.(attempt.id, outcome, result.energyCost)
    else onReply?.(attempt.id, outcome)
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

  const adUnit = usage?.replyAdAvailable ? getVerifiedReplyAdUnit() : undefined
  const withReplies = usage?.reason === 'day' && !!adUnit
  const showRecharge =
    connection === 'ready' && (needsEnergy || usage?.reason === 'energy' || withReplies)
  async function watchRecharge() {
    if (!recharge || rewardCheck.current || pendingRequest.current) return
    const controller = new AbortController()
    rewardCheck.current = controller
    setRewardNotice(undefined)
    setConfirmingReward(true)
    try {
      const claim = withReplies && adUnit ? await beginBetrayalsReplyAd(room, adUnit) : undefined
      if (controller.signal.aborted) return
      if (
        (withReplies && !claim) ||
        !(await recharge.watch(claim ? { customData: 'live:' + claim } : undefined))
      ) {
        if (!controller.signal.aborted) setRewardNotice(ui.adUnavailable)
        return
      }
      // Granting Energy can advance the saved revision before Google confirms the reply bonus.
      if (claim) onRewardWait(Date.now() + 10_000)
      if (!controller.signal.aborted) setCheckCount((previous) => previous + 1)
    } finally {
      rewardCheck.current = null
      if (!controller.signal.aborted) setConfirmingReward(false)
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
    funding: ui.funding,
    ready: '',
  }
  const privateRoom = room.room === 'private'
  const canConnect = connection === 'key-required' || connection === 'ready'
  const vipRequired = connection === 'ready' && usage?.reason === 'vip'
  const allowanceCopy = {
    day: ui.day,
    'utc-day': ui.utcDay,
    energy: ui.energy,
    initiative: ui.initiativeLimit,
    pace: ui.pace,
    'room-reserve': ui.reserve,
    season: ui.seasonLimit,
    rate: ui.rate,
    capacity: ui.limit,
  }
  const fallbackAvailable =
    connection === 'offline' ||
    connection === 'funding' ||
    needsEnergy ||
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
    (notice === 'uncertain' && ui.interrupted) ||
    statusCopy[connection] ||
    (usage?.reason && usage.reason !== 'vip' && allowanceCopy[usage.reason]) ||
    (needsEnergy && ui.energy) ||
    (notice &&
      {
        ...ui,
        ...safety,
        unavailable: ui.offline,
        uncertain: ui.interrupted,
        'no-reply': ui.noReply,
      }[notice])
  const showSafetyHost =
    connection === 'live-chat-revoked' ||
    notice === 'live-chat-warning' ||
    notice === 'live-chat-final-warning'
  const showConnectionControl =
    !IS_BETRAYALS_LIVE_HOSTED ||
    connection === 'offline' ||
    connection === 'funding' ||
    (usage?.reason === 'day' && (withReplies || !!rewardNotice))
  const action = actionMessage ? offerAction?.(actionMessage) : undefined
  const waitingForReward =
    withReplies && rewardWaitUntil !== undefined && rewardNotice !== ui.rewardWaiting
  const displayedDraft = unresolved?.turn.message ?? draft
  const showCount = !vipRequired && displayedDraft.length >= liveMessageLimit - 40
  const showListen = canListen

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
        {IS_BETRAYALS_LIVE_HOSTED && (
          <button
            type="button"
            className="betrayals-live-chat__revoke"
            onClick={() => setBetrayalsLiveConsent(room, false)}
          >
            {consentCopy[room.locale].revoke}
          </button>
        )}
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
        {showRecharge && recharge && (
          <div className="betrayals-live-chat__toolbar">
            {recharge.dailyLimit ? (
              <small>{ui.adsUsed}</small>
            ) : (
              recharge.available && (
                <button
                  type="button"
                  className="betrayals-live-chat__secondary"
                  disabled={pending || recharge.pending || confirmingReward || waitingForReward}
                  onClick={() => void watchRecharge()}
                >
                  {confirmingReward || recharge.pending || waitingForReward
                    ? ui.rewardPending
                    : withReplies
                      ? ui.rechargeReplies
                      : ui.recharge}
                </button>
              )
            )}
            {rewardNotice && usage?.reason === 'day' && <small role="status">{rewardNotice}</small>}
          </div>
        )}
        {vipRequired ? (
          <LiveVipGate
            locale={room.locale}
            href="#/store/vip"
            sync={verifyBetrayalsLiveVip}
            onVerified={() => {
              setNotice(null)
              setCheckCount((previous) => previous + 1)
            }}
          />
        ) : (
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
                value={displayedDraft}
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
                disabled={!ready || !displayedDraft.trim()}
                aria-busy={pending}
              >
                {ui.send}
              </button>
            </div>
          </form>
        )}
        {(showConnectionControl ||
          fallbackAvailable ||
          showListen ||
          showCount ||
          unresolved ||
          usage?.energyCost ||
          action) && (
          <div className="betrayals-live-chat__toolbar">
            {action && (
              <button
                type="button"
                className="betrayals-live-chat__secondary"
                onClick={() => {
                  onActionMessage(undefined)
                  onToggleFold()
                  action.onOpen()
                }}
              >
                {action.label}
              </button>
            )}
            {unresolved && (
              <button
                type="button"
                className="betrayals-live-chat__secondary"
                disabled={pending}
                onClick={() => void send(false, true)}
              >
                {ui.checkReply}
              </button>
            )}
            {!vipRequired && !needsEnergy && usage?.energyCost === 1 && (
              <small className="betrayals-live-chat__count">{ui.messageCost}</small>
            )}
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
            {showListen && (
              <button
                type="button"
                className="betrayals-live-chat__secondary"
                disabled={!canInitiate}
                title={canInitiate ? undefined : ui.initiativeLimit}
                onClick={() => void send(true)}
              >
                {ui.hear}
              </button>
            )}
            {showCount && (
              <span className="betrayals-live-chat__count">
                {displayedDraft.length}/{liveMessageLimit}
              </span>
            )}
          </div>
        )}
      </footer>
    </section>
  )
}
