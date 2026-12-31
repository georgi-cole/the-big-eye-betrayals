import type { LiveVipPurchaseProof } from './commerce/purchaseService'
import { liveBallotContext, type LiveBallotMemory } from './betrayalsLiveBallots'
import type { LiveCastleFacts } from './betrayalsLiveFacts'
import { isLiveClarification } from './betrayalsLiveQuestions'
import { hasBetrayalsLiveConsent, type LiveConsentScope } from './betrayalsLiveConsent'
import { getBackendConfig } from '../services/backend/config'
import { authenticatedBackend } from '../services/backend/supabaseTransport'
import { canUseAdultServices } from '../safety/playerSafety'
import { IS_BETRAYALS_LIVE_HOSTED } from './qaBuild'
import {
  isLiveConnectionOutcome,
  isLiveTableReaction,
  type LiveConnectionOutcome,
  type LiveTableReaction,
} from './run'

export type BetrayalsLiveLine = {
  speakerId: string
  text: string
  fromBallot?: true
  fromOpener?: true
  afterPublicLines?: number
}
export type PublicDiscussionLine = BetrayalsLiveLine & { targetId: string; verb?: string }
export type LiveTableRead = { tone: LiveTableReaction | 'neutral'; targetId: string }
type BetrayalsLiveSpeaker = { id: string; name: string; context: string; aliases?: string[] }
export type BetrayalsLiveRoom = {
  seasonId: string
  /** Local profile identity; never serialized in the provider request. */
  consentProfileId?: string
  day: number
  room: 'private' | 'table' | 'conclave' | 'alliance'
  scope: string
  afterVote?: true
  opening?: BetrayalsLiveLine[]
  locale: 'en' | 'bg' | 'fr'
  activeGuests?: number
  revision?: string | number
  speakers: BetrayalsLiveSpeaker[]
  tableGuests?: BetrayalsLiveSpeaker[]
  ballotMemory?: LiveBallotMemory
  castleFacts?: LiveCastleFacts
  context: string
}

type StoredLine = BetrayalsLiveLine & { day: number }

export type LiveSafetyNotice = 'live-chat-warning' | 'live-chat-final-warning' | 'live-chat-revoked'
type LiveFailure = 'limit' | 'unavailable' | 'funding' | 'busy' | 'invalid' | LiveSafetyNotice
type LiveResult =
  | {
      lines: BetrayalsLiveLine[]
      energyCost?: 1
      relationship?: LiveConnectionOutcome
      tableReaction?: LiveTableRead
    }
  | { error: LiveFailure; uncertain?: true; usage?: BetrayalsLiveUsage }

export type BetrayalsLiveUsage = {
  turnsLeft: number
  powerLimit?: number
  seasonLeft: number
  seasonLimit: number
  initiativeAvailable: boolean
  reason?:
    | 'season'
    | 'day'
    | 'utc-day'
    | 'pace'
    | 'room-reserve'
    | 'rate'
    | 'capacity'
    | 'vip'
    | 'energy'
    | 'initiative'
  retryAfterMs?: number
  energyCost?: 1
  replyAdAvailable?: boolean
}

const route = '/api/betrayals-live'
const storageKey = 'the-big-eye:betrayals-live:transcripts:v1'
const maxStoredThreads = 60
const maxStoredLines = 16
const maxStoredTableLines = 90
const maxContextLines = 8
export const livePlayerId = 'player'
export const liveMessageLimit = 280

async function liveFetch(path: string, options: RequestInit) {
  if (!IS_BETRAYALS_LIVE_HOSTED) return fetch(route + path, options)
  const config = getBackendConfig()
  if (!config || !canUseAdultServices()) throw new Error('Live chat is unavailable.')
  const { client } = await authenticatedBackend('betrayals_live')
  const session = await client.auth.getSession()
  const token = session.data.session?.access_token
  if (!token || session.error) throw new Error('Live chat is unavailable.')
  options.signal?.throwIfAborted()
  const headers = new Headers(options.headers)
  headers.set('apikey', config.key)
  headers.set('Authorization', `Bearer ${token}`)
  return fetch(`${config.url}/functions/v1/betrayals-live${path}`, { ...options, headers })
}

export function verifyBetrayalsLiveVip(proof: LiveVipPurchaseProof, signal: AbortSignal) {
  return liveFetch('/vip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(proof),
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  })
}

export function mixTableLines(
  speeches: readonly PublicDiscussionLine[],
  live: readonly BetrayalsLiveLine[]
): (BetrayalsLiveLine | PublicDiscussionLine)[] {
  const rows: (BetrayalsLiveLine | PublicDiscussionLine)[] = []
  let heard = 0
  for (const line of live) {
    const position = Math.min(speeches.length, line.afterPublicLines ?? 4)
    if (position > heard) {
      rows.push(...speeches.slice(heard, position))
      heard = position
    }
    rows.push(line)
  }
  return [...rows, ...speeches.slice(heard)]
}

export function liveThreadKey(room: BetrayalsLiveRoom) {
  return JSON.stringify([
    room.seasonId,
    room.room,
    room.scope,
    room.speakers.map(({ id }) => id).sort(),
  ])
}

function readArchive(): [string, unknown][] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(saved)
      ? saved.filter(
          (entry): entry is [string, unknown] =>
            Array.isArray(entry) && entry.length === 2 && typeof entry[0] === 'string'
        )
      : []
  } catch {
    return []
  }
}

function isLine(line: unknown): line is BetrayalsLiveLine {
  return (
    !!line &&
    typeof line === 'object' &&
    'speakerId' in line &&
    typeof line.speakerId === 'string' &&
    'text' in line &&
    typeof line.text === 'string' &&
    line.text === line.text.trim() &&
    line.text.length > 0 &&
    line.text.length <= liveMessageLimit
  )
}

function readDatedLines(value: unknown): StoredLine[] {
  return Array.isArray(value)
    ? value.filter(
        (line): line is StoredLine =>
          isLine(line) &&
          'day' in line &&
          typeof line.day === 'number' &&
          Number.isInteger(line.day)
      )
    : []
}

function writeArchive(archive: [string, unknown][]) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(archive))
  } catch {
    // The conversation remains available in the pane when storage is disabled.
  }
}

export function readLiveHistory(room: BetrayalsLiveRoom): StoredLine[] {
  const saved = readArchive().find(([key]) => key === liveThreadKey(room))?.[1]
  const guests = room.tableGuests ?? room.speakers
  const ids = new Set([livePlayerId, ...guests.map(({ id }) => id)])
  return readDatedLines(saved)
    .filter((line) => line.day <= room.day && ids.has(line.speakerId))
    .slice(-(room.room === 'table' ? maxStoredTableLines : maxStoredLines))
}

export function keepLiveHistory(
  room: BetrayalsLiveRoom,
  history: StoredLine[],
  lines: BetrayalsLiveLine[]
): StoredLine[] {
  const recent = [...history, ...lines.map((line) => ({ ...line, day: room.day }))].slice(
    -(room.room === 'table' ? maxStoredTableLines : maxStoredLines)
  )
  const key = liveThreadKey(room)
  const others = readArchive().filter(([storedKey]) => storedKey !== key)
  writeArchive([...others.slice(-(maxStoredThreads - 1)), [key, recent]])
  return recent
}

export function rememberBetrayalsLiveOpener(
  room: BetrayalsLiveRoom,
  speakerId: string,
  text: string
) {
  const opener = {
    speakerId,
    text: text.trim().slice(0, liveMessageLimit).trimEnd(),
    fromOpener: true as const,
  }
  if (!isLine(opener)) return
  const history = readLiveHistory(room)
  if (
    !history.some(
      (line) => line.day === room.day && line.speakerId === speakerId && line.text === opener.text
    )
  )
    keepLiveHistory(room, history, [opener])
}

export function hasBetrayalsLiveIncomingReply(
  room: BetrayalsLiveRoom,
  speakerId: string,
  opener: string
) {
  const text = opener.trim().slice(0, liveMessageLimit).trimEnd()
  const history = readLiveHistory(room)
  return history.some((line, index) => {
    const [player, reply] = history.slice(index + 1, index + 3)
    return (
      line.day === room.day &&
      line.speakerId === speakerId &&
      line.text === text &&
      player?.day === room.day &&
      player.speakerId === livePlayerId &&
      reply?.day === room.day &&
      reply.speakerId === speakerId
    )
  })
}

const pendingKeyPrefix = (seasonId: string) =>
  'betrayals-live:pending:' + JSON.stringify(seasonId) + ':'

export function liveAttemptKey(room: BetrayalsLiveRoom) {
  return (
    pendingKeyPrefix(room.seasonId) +
    room.day +
    ':' +
    JSON.stringify([liveThreadKey(room), room.locale])
  )
}

export function forgetBetrayalsLiveHistorySince(seasonId: string, day: number) {
  try {
    const prefix = pendingKeyPrefix(seasonId)
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(prefix) && Number(key.slice(prefix.length).split(':', 1)[0]) >= day)
        sessionStorage.removeItem(key)
    }
  } catch {
    // The local transcript can still be pruned when session storage is disabled.
  }
  const seasonKey = '[' + JSON.stringify(seasonId) + ','
  writeArchive(
    readArchive().flatMap(([key, saved]): [string, unknown][] => {
      if (!key.startsWith(seasonKey)) return [[key, saved]]
      const remaining = readDatedLines(saved).filter((line) => line.day < day)
      return remaining.length ? [[key, remaining]] : []
    })
  )
}

export type BetrayalsLiveStatus =
  | 'ready'
  | 'offline'
  | 'funding'
  | 'key-required'
  | 'ledger-unavailable'
  | 'live-chat-revoked'
export type GeminiConnectionError =
  | 'invalid'
  | 'key-rejected'
  | 'provider-unreachable'
  | 'busy'
  | 'unavailable'

function liveUsage(raw: unknown): BetrayalsLiveUsage | undefined {
  if (!raw || typeof raw !== 'object') return
  const {
    turnsLeft,
    powerLimit,
    seasonLeft,
    seasonLimit,
    initiativeAvailable,
    reason,
    retryAfterMs,
    energyCost,
    replyAdAvailable,
  } = raw as Partial<BetrayalsLiveUsage>
  if (
    typeof turnsLeft !== 'number' ||
    !Number.isInteger(turnsLeft) ||
    turnsLeft < 0 ||
    typeof seasonLeft !== 'number' ||
    !Number.isInteger(seasonLeft) ||
    seasonLeft < 0 ||
    typeof seasonLimit !== 'number' ||
    !Number.isInteger(seasonLimit) ||
    seasonLimit < seasonLeft ||
    typeof initiativeAvailable !== 'boolean'
  )
    return
  return {
    turnsLeft,
    powerLimit:
      typeof powerLimit === 'number' && Number.isInteger(powerLimit) && powerLimit >= turnsLeft
        ? powerLimit
        : undefined,
    seasonLeft,
    seasonLimit,
    initiativeAvailable,
    reason:
      reason &&
      [
        'season',
        'day',
        'utc-day',
        'pace',
        'room-reserve',
        'rate',
        'capacity',
        'vip',
        'energy',
        'initiative',
      ].includes(reason)
        ? reason
        : undefined,
    ...(energyCost === 1 && { energyCost }),
    ...(replyAdAvailable === true && { replyAdAvailable }),
    retryAfterMs:
      typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs > 0
        ? Math.min(retryAfterMs, 60_000)
        : undefined,
  }
}

type LiveScope = Pick<BetrayalsLiveRoom, 'seasonId' | 'day' | 'room' | 'afterVote' | 'activeGuests'>

function liveQuery(room: LiveScope) {
  return new URLSearchParams({
    seasonId: room.seasonId,
    day: String(room.day),
    room: room.room,
    ...(room.afterVote && { afterVote: 'true' }),
    ...(room.activeGuests !== undefined && { activeGuests: String(room.activeGuests) }),
  })
}

export async function beginBetrayalsReplyAd(room: LiveScope, adUnit: string) {
  const query = liveQuery(room)
  query.set('adUnit', adUnit)
  try {
    const response = await liveFetch('/reply-ad?' + query, {
      method: 'POST',
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    })
    const body: { claim?: unknown } = await response.json()
    if (
      response.ok &&
      typeof body.claim === 'string' &&
      /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(body.claim)
    )
      return body.claim
  } catch {
    // The room can still use its regular controls when the ad service is unavailable.
  }
}

export async function getBetrayalsLiveStatus(
  room: LiveScope,
  signal: AbortSignal
): Promise<{ connection: BetrayalsLiveStatus; usage?: BetrayalsLiveUsage }> {
  try {
    const query = liveQuery(room)
    const options: RequestInit = {
      cache: 'no-store',
      signal: AbortSignal.any([
        signal,
        AbortSignal.timeout(IS_BETRAYALS_LIVE_HOSTED ? 12_000 : 4500),
      ]),
    }
    const scoped = await liveFetch('/status?' + query, options)
    // An open local gateway from the previous build still responds to the unscoped check.
    const response =
      scoped.status === 404 && !IS_BETRAYALS_LIVE_HOSTED
        ? await liveFetch('/status', options)
        : scoped
    if (!response.ok) return { connection: 'offline' }
    const status: { available?: unknown; reason?: unknown; usage?: unknown } = await response.json()
    if (status?.available === true) return { connection: 'ready', usage: liveUsage(status.usage) }
    if (
      status?.reason === 'funding' ||
      status?.reason === 'key-required' ||
      status?.reason === 'ledger-unavailable' ||
      status?.reason === 'live-chat-revoked'
    ) {
      return { connection: status.reason }
    }
    return { connection: 'offline' }
  } catch {
    return { connection: 'offline' }
  }
}

export async function connectBetrayalsGemini(
  key: string,
  signal: AbortSignal
): Promise<GeminiConnectionError | undefined> {
  if (IS_BETRAYALS_LIVE_HOSTED) return 'unavailable'
  try {
    const response = await fetch(route + '/connect', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    })
    const body: { available?: unknown; error?: unknown } = await response.json()
    if (response.ok && body?.available === true) return undefined
    switch (body?.error) {
      case 'invalid':
      case 'key-rejected':
      case 'provider-unreachable':
      case 'busy':
        return body.error
      default:
        return 'unavailable'
    }
  } catch {
    return 'unavailable'
  }
}

export function addressedTableGuests(guests: readonly BetrayalsLiveSpeaker[], message: string) {
  const text = message.toLowerCase().normalize()
  const nameCharacters = '\\p{L}\\p{M}\\p{N}_'
  const boundary = '(?:^|[^' + nameCharacters + '])'
  return guests
    .flatMap((guest) => {
      const names = [guest.name, ...(guest.aliases ?? [])]
        .map((name) =>
          name
            .toLowerCase()
            .normalize()
            .replace(/[.*+?^{}()|[\]\\$]/g, '\\$&')
        )
        .join('|')
      const name = '(?:' + names + ')(?![' + nameCharacters + '])'
      const tag = text.match(new RegExp(boundary + '@' + name, 'u'))
      const directAddress = text.match(
        new RegExp('(?:^|[.!?])\\s*' + name + '\\s*[,:]|,\\s*' + name + '(?=\\s*[.!?]|\\s*$)', 'u')
      )
      const match = tag ?? directAddress ?? text.match(new RegExp(boundary + name, 'u'))
      const priority = tag ? 2 : directAddress ? 1 : 0
      return match?.index === undefined ? [] : [{ guest, index: match.index, priority }]
    })
    .sort((left, right) => right.priority - left.priority || left.index - right.index)
    .map(({ guest }) => guest)
}

export function prepareBetrayalsLiveTurn(
  room: BetrayalsLiveRoom,
  history: BetrayalsLiveLine[],
  message: string,
  initiative: boolean,
  publicSpeeches?: readonly PublicDiscussionLine[],
  canSpendEnergy?: boolean
) {
  const { seasonId, room: roomKind, day, locale, speakers, context } = room
  const table = roomKind === 'table'
  const last = history.at(-1)
  const guests = room.tableGuests ?? speakers
  const previous = speakers.findIndex(({ id }) => id === last?.speakerId)
  const addressed = table && !initiative ? addressedTableGuests(guests, message) : []
  const ballotSpeaker =
    table && !initiative && !addressed.length && last?.fromBallot && isLiveClarification(message)
      ? guests.find(({ id }) => id === last.speakerId)
      : undefined
  const firstSpeakers = ballotSpeaker ? [ballotSpeaker] : addressed
  const firstIds = new Set(firstSpeakers.map(({ id }) => id))
  const firstInRotation = firstSpeakers.length
    ? speakers.findIndex(({ id }) => id === firstSpeakers[0].id)
    : previous
  const rotation = table ? firstInRotation + 1 : Math.max(0, previous)
  const rotated = [...speakers.slice(rotation), ...speakers.slice(0, rotation)]
  const ordered = [...firstSpeakers, ...rotated.filter(({ id }) => !firstIds.has(id))]
  const scene = [
    addressed.length &&
      'The player is addressing ' +
        addressed
          .slice(0, 2)
          .map(({ name }) => name)
          .join(' and ') +
        ' in the latest message.',
    liveBallotContext(room, history, message),
    context,
  ]
    .filter(Boolean)
    .join('\n')
  const promptHistory = table
    ? (publicSpeeches
        ? mixTableLines(publicSpeeches, history)
        : [...(room.opening ?? []), ...history]
      ).slice(-4)
    : history.slice(-maxContextLines)
  return {
    seasonId,
    day,
    room: roomKind,
    locale,
    message: initiative ? '' : message.trim(),
    ...(room.activeGuests !== undefined && { activeGuests: room.activeGuests }),
    ...(canSpendEnergy !== undefined && { canSpendEnergy }),
    speakers: (table ? ordered.slice(0, 2) : ordered).map(
      ({ id, name, context: speakerContext }) => ({
        id,
        name,
        context: speakerContext.slice(0, table ? 230 : 800),
      })
    ),
    history: promptHistory.map(({ speakerId, text }) => ({
      speakerId,
      text: text.slice(0, liveMessageLimit).trimEnd(),
    })),
    context: scene.slice(0, table ? 800 : 1200),
    ...(room.afterVote && { afterVote: true as const }),
    ...(initiative ? { initiative: true as const } : {}),
  }
}

export async function sendBetrayalsLiveTurn(
  turn: ReturnType<typeof prepareBetrayalsLiveTurn>,
  requestId: string,
  signal: AbortSignal,
  groundedReply?: BetrayalsLiveLine,
  consentScope: LiveConsentScope = turn
): Promise<LiveResult> {
  if (
    IS_BETRAYALS_LIVE_HOSTED &&
    (consentScope.seasonId !== turn.seasonId || !hasBetrayalsLiveConsent(consentScope))
  )
    return { error: 'unavailable' }
  if (groundedReply && !IS_BETRAYALS_LIVE_HOSTED) return { lines: [groundedReply] }
  const request = new AbortController()
  const abort = () => request.abort(signal.reason)
  signal.addEventListener('abort', abort, { once: true })
  if (signal.aborted) abort()
  const timeout = setTimeout(() => request.abort(), IS_BETRAYALS_LIVE_HOSTED ? 42_000 : 15_000)
  try {
    const bodyForRequest = groundedReply
      ? {
          ...turn,
          context: '',
          history: [],
          speakers: turn.speakers.map(({ id, name }) => ({ id, name, context: '' })),
        }
      : turn
    const response = await liveFetch(groundedReply ? '/screen' : '/chat', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...bodyForRequest, requestId }),
      signal: request.signal,
    })
    const body: {
      lines?: unknown
      error?: unknown
      cleared?: unknown
      uncertain?: unknown
      energyCost?: unknown
      usage?: unknown
      relationship?: unknown
      tableReaction?: { tone?: unknown; targetId?: unknown }
    } = await response.json()
    if (!response.ok) {
      switch (body?.error) {
        case 'limit':
          return { error: 'limit', usage: liveUsage(body.usage) }
        case 'unavailable':
        case 'funding':
        case 'busy':
        case 'invalid':
        case 'live-chat-warning':
        case 'live-chat-final-warning':
        case 'live-chat-revoked':
          return { error: body.error, ...(body.uncertain === true && { uncertain: true }) }
        default:
          return { error: 'unavailable', uncertain: true }
      }
    }
    if (groundedReply)
      return body.cleared === true ? { lines: [groundedReply] } : { error: 'unavailable' }
    const lines = body?.lines
    if (
      !Array.isArray(lines) ||
      lines.length !== turn.speakers.length ||
      !lines.every((line, index) => isLine(line) && line.speakerId === turn.speakers[index].id)
    ) {
      return { error: 'unavailable' }
    }
    const relationship = body.relationship
    const replies = lines.map(({ speakerId, text }) => ({ speakerId, text }))
    const read = body.tableReaction
    const tableReaction: LiveTableRead | undefined =
      turn.room === 'table' &&
      read &&
      (read.tone === 'neutral' || isLiveTableReaction(read.tone)) &&
      typeof read.targetId === 'string' &&
      (read.targetId === '' || turn.speakers.some(({ id }) => id === read.targetId))
        ? { tone: read.tone, targetId: read.targetId }
        : undefined
    return {
      lines: replies,
      ...((turn.room === 'private' || turn.room === 'alliance') &&
        body.energyCost === 1 && { energyCost: 1 }),
      ...(turn.room === 'private' && isLiveConnectionOutcome(relationship) && { relationship }),
      ...(tableReaction && { tableReaction }),
    }
  } catch {
    return { error: 'unavailable', uncertain: true }
  } finally {
    clearTimeout(timeout)
    signal.removeEventListener('abort', abort)
  }
}
