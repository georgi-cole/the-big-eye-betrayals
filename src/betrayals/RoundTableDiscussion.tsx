import { useEffect, useMemo, useRef, useState } from 'react'
import GameBackButton from '../components/ui/GameBackButton/GameBackButton'
import { usePacedReveal } from '../hooks/usePacedReveal'
import { usePresentationReducedMotion } from '../services/presentation/usePresentationReducedMotion'
import {
  moreTableGuests,
  tableChoiceUsed,
  tableDiscussion,
  tableInteractions,
  tableTargets,
} from './table'
import { MAX_TABLE_INTERACTIONS, type Run, type Seat, type TableSway } from './run'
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
import './betrayals-pulse.css'
import './RoundTableDiscussion.css'
import './ceremonyActions.css'

type Props = {
  run: Run
  open: boolean
  art: string
  reducedMotion?: boolean
  hasRealityMode?: boolean
  onUpgrade?: () => void
  onSleepTable?: () => void
  onOpenQa?: () => void
  onBack: () => void
  onListen: () => void
  onSway: (choice: TableSway | null) => void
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

export function RoundTableDiscussion({
  run,
  open,
  art,
  reducedMotion,
  hasRealityMode = false,
  onUpgrade,
  onSleepTable,
  onOpenQa,
  onBack,
  onListen,
  onSway,
}: Props) {
  const { t, castName } = useBetrayalsLanguage()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const transcriptRef = useRef<HTMLDivElement>(null)
  const caseHeading = useRef<HTMLHeadingElement>(null)
  const followLatest = useRef(true)
  const speeches = useMemo(() => tableDiscussion(run, t), [run, t])
  const [caseOpen, setCaseOpen] = useState(false)
  const lead = hasRealityMode ? leadForPlayer(run) : undefined
  const [targetId, setTargetId] = useState(
    () =>
      lead?.suspectId ??
      (hasRealityMode
        ? caseReports(run).find(({ report }) =>
            tableTargets(run, run.humanId).includes(report.guestId)
          )?.report.guestId
        : undefined) ??
      ''
  )
  const [actionIndex, setActionIndex] = useState(0)
  const [behind, setBehind] = useState(false)
  const prefersReducedMotion = usePresentationReducedMotion()
  const motionReduced = reducedMotion || prefersReducedMotion
  const [heardOnOpen] = useState(() => (run.tableArguments ? speeches.length : 0))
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
  const canInteract = interactions < MAX_TABLE_INTERACTIONS
  const canListen = moreTableGuests(run)
  const candidates = tableTargets(run, run.humanId)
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

  useEffect(() => {
    const transcript = transcriptRef.current
    if (open && !caseOpen && transcript && followLatest.current) {
      transcript.scrollTop = transcript.scrollHeight
    }
  }, [caseOpen, open, visible])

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
    if (choice) setBatchStart(speeches.length)
    onSway(choice)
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
      <div className="round-table-room__frame" data-case={caseOpen || undefined}>
        <div className="round-table-room__camera" aria-hidden="true">
          <img src={art} alt="" />
        </div>
        <header className="round-table-room__head">
          <div className="round-table-room__topline">
            <span>{t('Day {day}', { day: run.day })}</span>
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

        <section className="round-table-room__body" aria-label={t('Round Table proceedings')}>
          <div className="round-table-room__status">
            <span>
              {caseOpen
                ? t('{remaining} of {total} questions or statements left', {
                    remaining: MAX_TABLE_INTERACTIONS - interactions,
                    total: MAX_TABLE_INTERACTIONS,
                  })
                : t('Public discussion')}
            </span>
            {caseOpen ? (
              <button type="button" onClick={() => setCaseOpen(false)}>
                {t('Public discussion')}
              </button>
            ) : (
              <span>{t('{visible} / {total} heard', { visible, total: speeches.length })}</span>
            )}
          </div>
          <div
            ref={transcriptRef}
            className="round-table-room__transcript"
            role="log"
            aria-label={t('Round Table conversation')}
            aria-live="polite"
            tabIndex={0}
            hidden={caseOpen}
            onScroll={(event) => {
              const log = event.currentTarget
              const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 42
              followLatest.current = atEnd
              setBehind(!atEnd)
            }}
          >
            {speeches
              .slice(0, visible)
              .map(({ speakerId, targetId: nomination, argument, verb }, index) => (
                <article
                  key={speakerId + ':' + index}
                  data-current={index === visible - 1 || undefined}
                >
                  <Portrait guest={seats.get(speakerId)} />
                  <div>
                    <header>
                      <strong>{seats.get(speakerId)?.name}</strong>
                      <span>
                        {' '}
                        {t(verb ?? 'names')} {seats.get(nomination)?.name}
                      </span>
                    </header>
                    <p>{argument}</p>
                  </div>
                </article>
              ))}
            {!complete && (
              <div
                className="round-table-room__typing"
                role="status"
                aria-label={t('A guest takes the floor…')}
              >
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span aria-hidden="true" />
              </div>
            )}
            {complete && !speeches.length && (
              <p className="round-table-room__waiting">{t('The room is silent.')}</p>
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
              {complete && canListen && (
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
