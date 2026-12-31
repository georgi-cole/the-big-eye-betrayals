import { useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from 'react'
import GameBackButton from '../components/ui/GameBackButton/GameBackButton'
import { usePacedReveal } from '../hooks/usePacedReveal'
import { usePresentationReducedMotion } from '../services/presentation/usePresentationReducedMotion'
import {
  moreTableGuests,
  tableChoiceUsed,
  tableDiscussion,
  tableInteractions,
  tableMainTopics,
  tableDiscussionTargets,
} from './table'
import {
  MAX_TABLE_INTERACTIONS,
  ROUND_TABLE_DISCUSSION_MINUTES,
  type Run,
  type Seat,
  type TableSway,
} from './run'
import { leadForPlayer } from './intel'
import { RoundTableShot } from './RoundTableShot'
import { PortraitGallery } from './PortraitGallery'
import { WitnessLeadCard } from './WitnessLeadCard'
import { caseReports } from './investigationEvidence'
import { InvestigationAccountCard } from './InvestigationAccountCard'
import { witnessReply } from './investigationRecords'
import { BetrayalsPremiumButton } from './BetrayalsPremiumButton'
import { canUseBetrayalsTableSway } from './premiumAccess'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import {
  BetrayalsLiveChat,
  type LiveTableExchange,
  type LiveTableTranscript,
  type LiveRecharge,
} from './BetrayalsLiveChat'
import { livePlayerId, readLiveHistory, type BetrayalsLiveRoom } from './betrayalsLiveClient'
import './betrayals-pulse.css'
import './RoundTableDiscussion.css'
import './ceremonyActions.css'

type Props = {
  run: Run
  open: boolean
  art: string
  reducedMotion?: boolean
  hasRealityMode?: boolean
  liveRoom?: BetrayalsLiveRoom
  liveRecharge?: LiveRecharge
  onUpgrade?: () => void
  onSleepTable?: () => void
  onOpenQa?: () => void
  onBack: () => void
  onListen: () => void
  onSway: (choice: TableSway | null) => void
  onStartClock?: () => void
  onLiveReaction?: (exchange: LiveTableExchange) => void
}

function tableReadingDelay(line: string | undefined) {
  const words = line?.trim().split(/\s+/u).length ?? 0
  return Math.min(7800, Math.max(2200, 600 + words * 235))
}

function Portrait({ guest }: { guest?: Seat }) {
  return guest?.portrait ? (
    <img src={guest.portrait} alt="" decoding="async" />
  ) : (
    <span className="round-table-room__initial" aria-hidden="true">
      {guest?.name.slice(0, 1)}
    </span>
  )
}

function TableTranscript({
  rows,
  pending,
  thinkingSpeaker,
  scriptedThinking,
  visible,
  followLatestRef,
  transcriptRef,
  seats,
  humanId,
  additional,
  onBehind,
}: LiveTableTranscript & {
  scriptedThinking: boolean
  visible: boolean
  followLatestRef: RefObject<boolean>
  transcriptRef: RefObject<HTMLDivElement | null>
  seats: ReadonlyMap<string, Seat>
  humanId: string
  additional?: LiveTableTranscript['rows']
  onBehind: (behind: boolean) => void
}) {
  const { t } = useBetrayalsLanguage()
  useEffect(() => {
    const transcript = transcriptRef.current
    if (visible && transcript && followLatestRef.current)
      transcript.scrollTop = transcript.scrollHeight
  }, [additional, followLatestRef, rows, scriptedThinking, thinkingSpeaker, transcriptRef, visible])

  const thinking = thinkingSpeaker && seats.get(thinkingSpeaker)
  function renderRow(row: LiveTableTranscript['rows'][number], index: number, extra = false) {
    const player = row.speakerId === livePlayerId
    const guest = seats.get(player ? humanId : row.speakerId)
    const scripted = 'targetId' in row
    return (
      <article
        key={row.speakerId + ':' + index + ':' + row.text}
        data-current={(!extra && index === rows.length - 1) || undefined}
        data-pending={row === pending || undefined}
      >
        <Portrait guest={guest} />
        <div>
          <header>
            <strong>{player ? t('You') : guest?.name}</strong>
            {scripted ? (
              <span>
                {' '}
                {t(row.verb ?? 'names')} {seats.get(row.targetId)?.name}
              </span>
            ) : (
              !player && (
                <span className="betrayals-live-chat__source">
                  {t(row.fromBallot ? 'Vote record' : 'Live')}
                </span>
              )
            )}
          </header>
          <p>{row.text}</p>
        </div>
      </article>
    )
  }
  return (
    <div
      ref={transcriptRef}
      className="round-table-room__transcript"
      role="log"
      aria-label={t('Round Table conversation')}
      aria-live="polite"
      tabIndex={0}
      onScroll={(event) => {
        const log = event.currentTarget
        const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 42
        onBehind(!atEnd)
      }}
    >
      {rows.map((row, index) => renderRow(row, index))}
      {additional && additional.length > 0 && (
        <section className="round-table-room__supplement" aria-label={t('Other public statements')}>
          <h3>{t('Other public statements')}</h3>
          <p>
            {t('The guests already heard these statements. Reading them does not change the vote.')}
          </p>
          {additional.map((row, index) => renderRow(row, index, true))}
        </section>
      )}
      {(thinking || scriptedThinking) && (
        <div
          className="round-table-room__typing"
          role="status"
          aria-label={
            thinking
              ? t('{name} is thinking.', { name: thinking.name })
              : t('A guest takes the floor…')
          }
        >
          {thinking && <strong aria-hidden="true">{thinking.name}</strong>}
          <span aria-hidden="true" />
          <span aria-hidden="true" />
          <span aria-hidden="true" />
        </div>
      )}
      {!scriptedThinking && !rows.length && (
        <p className="round-table-room__waiting">{t('The room is silent.')}</p>
      )}
    </div>
  )
}

export function RoundTableDiscussion({
  run,
  open,
  art,
  reducedMotion,
  hasRealityMode = false,
  liveRoom,
  liveRecharge,
  onUpgrade,
  onSleepTable,
  onOpenQa,
  onBack,
  onListen,
  onSway,
  onStartClock,
  onLiveReaction,
}: Props) {
  const { t, castName } = useBetrayalsLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const transcriptRef = useRef<HTMLDivElement>(null)
  const caseHeading = useRef<HTMLHeadingElement>(null)
  const followLatest = useRef(true)
  const speeches = useMemo(() => tableDiscussion(run, t), [run, t])
  const publicLines = useMemo(
    () =>
      speeches.map(({ speakerId, targetId, argument, verb }) => ({
        speakerId,
        targetId,
        text: argument,
        verb,
      })),
    [speeches]
  )
  const extraLines = useMemo(
    () =>
      tableDiscussion(run, t, 'other').map(({ speakerId, targetId, argument, verb }) => ({
        speakerId,
        targetId,
        text: argument,
        verb,
      })),
    [run, t]
  )
  const mainTopics = useMemo(() => tableMainTopics(run), [run])
  const [fullTranscript, setFullTranscript] = useState(false)
  const [caseOpen, setCaseOpen] = useState(false)
  const [clockTime, setClockTime] = useState(() => Date.now())
  const secondsLeft =
    run.tableDeadline === undefined
      ? ROUND_TABLE_DISCUSSION_MINUTES * 60
      : Math.min(
          ROUND_TABLE_DISCUSSION_MINUTES * 60,
          Math.max(0, Math.ceil((run.tableDeadline - clockTime) / 1000))
        )
  const lead = hasRealityMode ? leadForPlayer(run) : undefined
  const [targetId, setTargetId] = useState(
    () =>
      lead?.suspectId ??
      (hasRealityMode
        ? caseReports(run).find(({ report }) =>
            tableDiscussionTargets(run, run.humanId).includes(report.guestId)
          )?.report.guestId
        : undefined) ??
      ''
  )
  const [actionIndex, setActionIndex] = useState(0)
  const [behind, setBehind] = useState(false)
  const prefersReducedMotion = usePresentationReducedMotion()
  const motionReduced = reducedMotion || prefersReducedMotion
  const [heardOnOpen] = useState(() =>
    run.tableArguments || (liveRoom && readLiveHistory(liveRoom).length) ? speeches.length : 0
  )
  const [batchStart, setBatchStart] = useState(heardOnOpen)
  const firstLineDelay = 550
  const preview = usePacedReveal(speeches.length - heardOnOpen, {
    firstDelay: firstLineDelay,
    stepDelay: (index) =>
      heardOnOpen + index + 1 === batchStart
        ? firstLineDelay
        : tableReadingDelay(speeches[heardOnOpen + index]?.argument),
    paused: !open || caseOpen,
    immediate: motionReduced,
  })
  const visible = heardOnOpen + preview.visible
  const complete = visible >= speeches.length
  const seats = new Map(
    run.seats.map((seat) => [seat.id, { ...seat, name: castName(seat.id, seat.name) }])
  )
  const shotStart = Math.floor(Math.max(0, visible - 1) / 4) * 4
  const featuredIds = speeches.slice(shotStart, shotStart + 4).map(({ speakerId }) => speakerId)
  const speakerId = speeches[visible - 1]?.speakerId
  const interactions = tableInteractions(run)
  const canInteract = secondsLeft > 0 && interactions < MAX_TABLE_INTERACTIONS
  const canListen = run.ruleset !== 'balanced-v2' && moreTableGuests(run)
  const candidates = tableDiscussionTargets(run, run.humanId)
  const target = candidates.includes(targetId) ? seats.get(targetId) : undefined
  const accounts = hasRealityMode && target ? caseReports(run, target.id) : []
  const arranged = hasRealityMode
    ? caseReports(run).find(
        ({ report, witnessAsked }) => witnessAsked?.shield && candidates.includes(report.guestId)
      )
    : undefined
  const name = (id: string) => seats.get(id)?.name ?? t('Guest')
  const actions: { label: string; choice: TableSway }[] = [
    { label: t('Ask for a reason'), choice: { targetId, tone: 'careful', stance: 'question' } },
    { label: t('Defend'), choice: { targetId, tone: 'careful', stance: 'defend' } },
    { label: t('Make a case'), choice: { targetId, tone: 'careful' } },
    { label: t('Press hard'), choice: { targetId, tone: 'forceful' } },
  ]
  if (lead && lead.suspectId === targetId) {
    if (lead.promised) {
      actions.push({
        label: t('Call {name}', { name: lead.witness }),
        choice: { targetId, tone: 'careful', evidence: 'call-witness' },
      })
    }
    actions.push({
      label: t('Name {name} as your source', { name: lead.source }),
      choice: { targetId, tone: 'careful', evidence: 'name-source' },
    })
  }
  const activeAction = actions[actionIndex % actions.length]
  const activeActionLocked = !canUseBetrayalsTableSway(activeAction.choice, hasRealityMode)

  function selectTarget(id: string) {
    setTargetId(id)
    setActionIndex(0)
  }

  function stepAction(direction: number) {
    setActionIndex((index) => (index + direction + actions.length) % actions.length)
  }

  useEffect(() => {
    const dialog = dialogRef.current
    if (!open || !dialog) return
    if (typeof dialog.showModal === 'function') {
      dialog.showModal()
      return () => dialog.close()
    }
    dialog.setAttribute('open', '')
    return () => dialog.removeAttribute('open')
  }, [open])

  const startClock = useEffectEvent(() => onStartClock?.())
  const openBallot = useEffectEvent(() => onSway(null))
  const deadline = run.tableDeadline
  useEffect(() => {
    if (open && deadline === undefined) startClock()
  }, [open, deadline])
  useEffect(() => {
    if (deadline === undefined) return
    let nextBallotAttempt = deadline
    const tick = () => {
      const now = Date.now()
      setClockTime(now)
      if (now >= nextBallotAttempt) {
        nextBallotAttempt = now + 1000
        openBallot()
      }
    }
    const expiry = window.setTimeout(tick, Math.max(0, deadline - Date.now()))
    const clock = window.setInterval(tick, 1000)
    window.addEventListener('focus', tick)
    return () => {
      window.clearTimeout(expiry)
      window.clearInterval(clock)
      window.removeEventListener('focus', tick)
    }
  }, [deadline])

  useEffect(() => {
    if (caseOpen && open) caseHeading.current?.focus()
  }, [caseOpen, open])

  function catchUp() {
    followLatest.current = true
    const transcript = transcriptRef.current
    if (transcript) transcript.scrollTop = transcript.scrollHeight
    setBehind(false)
  }

  function chooseSway(choice: TableSway | null) {
    if (!canUseBetrayalsTableSway(choice, hasRealityMode)) {
      onUpgrade?.()
      return
    }
    if (choice && (!canInteract || tableChoiceUsed(run, choice))) return
    setCaseOpen(false)
    catchUp()
    if (choice) {
      setBatchStart(speeches.length)
    }
    onSway(choice)
  }

  function renderTranscript({ rows, pending, thinkingSpeaker }: LiveTableTranscript) {
    return (
      <TableTranscript
        rows={rows}
        pending={pending}
        thinkingSpeaker={thinkingSpeaker}
        scriptedThinking={!complete}
        visible={open && !caseOpen}
        followLatestRef={followLatest}
        transcriptRef={transcriptRef}
        seats={seats}
        humanId={run.humanId}
        additional={fullTranscript ? extraLines : undefined}
        onBehind={(behind) => {
          followLatest.current = !behind
          setBehind(behind)
        }}
      />
    )
  }

  return (
    <dialog
      ref={dialogRef}
      className="round-table-room"
      aria-labelledby="round-table-room-title"
      data-motion={motionReduced ? 'reduced' : undefined}
      onCancel={(event) => {
        event.preventDefault()
        onBack()
      }}
    >
      <div
        className="round-table-room__frame"
        data-case={caseOpen || undefined}
        data-live={Boolean(liveRoom) || undefined}
      >
        <div className="round-table-room__camera" aria-hidden="true">
          <img src={art} alt="" />
        </div>
        <header className="round-table-room__head">
          <div className="round-table-room__topline">
            <span>{t('Day {day}', { day: run.day })}</span>
            <span
              className="round-table-room__clock"
              role="timer"
              aria-label={t('Time left in discussion')}
            >
              {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
            </span>
            {(import.meta.env.DEV || import.meta.env.MODE === 'betrayals-qa') && onOpenQa && (
              <button
                className="betrayals-ceremony-action--compact round-table-room__qa"
                type="button"
                aria-label={t('Open Castle QA')}
                onClick={onOpenQa}
              >
                QA
              </button>
            )}
            <GameBackButton
              className="round-table-room__back"
              label={t('Back to castle')}
              onClick={onBack}
            />
          </div>
          <h2 id="round-table-room-title">{t('Round Table')}</h2>
          {onSleepTable && (
            <div className="round-table-room__spell">
              <p>{t('Bad Witch · Cancel one Round Table before voting.')}</p>
              <button
                type="button"
                className="betrayals-ceremony-action--compact"
                onClick={onSleepTable}
              >
                {t('Cast sleep spell')}
              </button>
            </div>
          )}
        </header>

        {!caseOpen && (
          <div className="round-table-room__shot">
            <RoundTableShot
              cast={run.seats}
              featuredIds={featuredIds}
              focusId={speakerId}
              close={Boolean(speakerId)}
              reducedMotion={motionReduced}
            />
          </div>
        )}

        <section
          className="round-table-room__body"
          data-focused={(!caseOpen && mainTopics.length > 0) || undefined}
          aria-label={t('Round Table proceedings')}
        >
          <div className="round-table-room__status">
            <span>
              {caseOpen
                ? t('{remaining} of {total} questions or statements left', {
                    remaining: MAX_TABLE_INTERACTIONS - interactions,
                    total: MAX_TABLE_INTERACTIONS,
                  })
                : t(run.ruleset === 'balanced-v2' ? 'Main discussion' : 'Public discussion')}
            </span>
            {caseOpen ? (
              <button type="button" onClick={() => setCaseOpen(false)}>
                {t('Back to discussion')}
              </button>
            ) : (
              <span>{t('{visible} / {total} heard', { visible, total: speeches.length })}</span>
            )}
          </div>

          {!caseOpen && mainTopics.length > 0 && (
            <p className="round-table-room__main-cases">
              <strong>{t('Main cases')}</strong>
              <span>{mainTopics.map(name).join(' · ')}</span>
            </p>
          )}

          <div className="round-table-room__discussion" hidden={caseOpen}>
            {open && liveRoom ? (
              <BetrayalsLiveChat
                room={liveRoom}
                recharge={liveRecharge}
                publicDiscussion={{
                  speeches: publicLines,
                  visible,
                  revealAll: preview.revealAll,
                  renderTranscript,
                  deadline: run.tableDeadline,
                  onReaction: onLiveReaction,
                }}
              />
            ) : (
              renderTranscript({ rows: publicLines.slice(0, visible) })
            )}
          </div>

          {caseOpen && (
            <div className="round-table-room__case">
              {!hasRealityMode && (
                <BetrayalsPremiumButton
                  variant="round-table"
                  title={t('Reality Mode')}
                  detail={t('Bring evidence and call witnesses.')}
                  onClick={onUpgrade}
                />
              )}
              {lead && candidates.includes(lead.suspectId) && <WitnessLeadCard lead={lead} />}
              <h3 ref={caseHeading} tabIndex={-1}>
                {t('Who do you want to discuss?')}
              </h3>
              <PortraitGallery
                guests={run.seats.filter(({ id }) => candidates.includes(id))}
                target={target}
                reducedMotion={motionReduced}
                onSelect={selectTarget}
              />
              {target && accounts.length > 0 && (
                <details
                  className="round-table-accounts"
                  open={arranged?.report.guestId === targetId || undefined}
                >
                  <summary>{t('Present an account ({count})', { count: accounts.length })}</summary>
                  <div>
                    {accounts.map(({ report, witness, witnessAsked }) => {
                      const choice = {
                        targetId,
                        tone: 'careful',
                        investigation: { reportId: report.id },
                      } satisfies TableSway
                      const used = tableChoiceUsed(run, choice)
                      return (
                        <InvestigationAccountCard key={report.id} account={report} name={name}>
                          <button type="button" disabled={used} onClick={() => chooseSway(choice)}>
                            {t(run.dayFlow ? 'Cite account anonymously' : 'Cite account')}
                          </button>
                          {witness &&
                            (witnessAsked?.accepted ? (
                              <button
                                type="button"
                                disabled={used}
                                onClick={() =>
                                  chooseSway({
                                    ...choice,
                                    investigation: { ...choice.investigation, witness: true },
                                  })
                                }
                              >
                                {t('Call {name}', { name: name(witness) })}
                              </button>
                            ) : witnessAsked ? (
                              <>
                                <small>
                                  {name(witness)} · {t(witnessReply(witnessAsked))}
                                </small>
                                {witnessAsked.shield === 'unmet' && (
                                  <button
                                    type="button"
                                    disabled={used}
                                    onClick={() =>
                                      chooseSway({
                                        ...choice,
                                        investigation: { ...choice.investigation, named: true },
                                      })
                                    }
                                  >
                                    {t('Name {name} as your source', { name: name(witness) })}
                                  </button>
                                )}
                              </>
                            ) : null)}
                        </InvestigationAccountCard>
                      )
                    })}
                  </div>
                </details>
              )}
            </div>
          )}
        </section>

        <footer className="round-table-room__footer">
          {caseOpen && target && (
            <div
              className="round-table-room__stances"
              role="group"
              aria-label={t('Round Table actions')}
            >
              <button
                className="round-table-room__action-arrow"
                type="button"
                aria-label={t('Previous action')}
                onClick={() => stepAction(-1)}
              >
                <span aria-hidden="true" />
              </button>
              <button
                className="betrayals-ceremony-action--secondary round-table-room__stance"
                type="button"
                data-premium-locked={activeActionLocked || undefined}
                disabled={tableChoiceUsed(run, activeAction.choice)}
                onClick={() => chooseSway(activeAction.choice)}
              >
                <span aria-live="polite">
                  {activeAction.label}
                  {activeActionLocked && ' · VIP'}
                </span>
              </button>
              <button
                className="round-table-room__action-arrow"
                type="button"
                aria-label={t('Next action')}
                onClick={() => stepAction(1)}
              >
                <span aria-hidden="true" />
              </button>
            </div>
          )}
          {!caseOpen && (
            <div className="round-table-room__navigation">
              {!complete && (
                <button
                  className="betrayals-ceremony-action--secondary"
                  type="button"
                  onClick={preview.revealAll}
                >
                  {t('Read all')}
                </button>
              )}
              {behind && (
                <button
                  className="betrayals-ceremony-action--secondary"
                  type="button"
                  onClick={catchUp}
                >
                  {t('Latest')}
                </button>
              )}
              {complete && run.ruleset === 'balanced-v2' && extraLines.length > 0 && (
                <button
                  className="betrayals-ceremony-action--secondary"
                  type="button"
                  aria-expanded={fullTranscript}
                  onClick={() => {
                    catchUp()
                    setFullTranscript(!fullTranscript)
                  }}
                >
                  {t(fullTranscript ? 'Main discussion' : 'Full transcript')}
                </button>
              )}
              {complete && run.ruleset !== 'balanced-v2' && canListen && secondsLeft > 0 && (
                <button
                  className="betrayals-ceremony-action--secondary"
                  type="button"
                  onClick={() => {
                    catchUp()
                    setBatchStart(speeches.length)
                    onListen()
                  }}
                >
                  {t('Listen to more')}
                </button>
              )}
              {complete && canInteract && candidates.length > 0 && (
                <button
                  className="betrayals-ceremony-action--secondary"
                  type="button"
                  onClick={() => {
                    if (arranged) selectTarget(arranged.report.guestId)
                    setCaseOpen(true)
                  }}
                >
                  {t('Ask at the table')}
                </button>
              )}
            </div>
          )}
          <button
            className="betrayals-ceremony-action--primary round-table-room__vote"
            type="button"
            disabled={!complete || caseOpen}
            onClick={() => chooseSway(null)}
          >
            {t('Voting')}
          </button>
        </footer>
      </div>
    </dialog>
  )
}
