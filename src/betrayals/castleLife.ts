import { openingContactFollowUp } from './firstSeasonOpening.ts'
import { getById } from '../data/houseguests.ts'
import { getCastleCharacter, getCastlePersonality } from './characterPersonality.ts'
import { mulberry32 } from '../store/rng.ts'
import { CASTLE_SCENES } from './castleLifeBank.ts'
import type { CastleChoice, CastleMoment, CastlePeriod, CastleSceneId } from './castleLifeBank.ts'
import {
  applyInvestigationAction,
  INVESTIGATION_ENERGY_COST,
  investigationActionBlock,
} from './investigation.ts'
import type { InvestigationAction } from './investigation.ts'
import {
  describeClaim,
  firsthandAt,
  guestName,
  investigationFor,
  isActiveGuest,
  isVoteClaim,
  waitingShieldWitnesses,
} from './investigationRecords.ts'
import {
  commandToken,
  eligibleBanishmentTargets,
  hashId,
  isCurrentCommand,
  publicNightShieldWinners,
} from './run.ts'
import type { CommandToken, Run } from './run.ts'
import { shieldTalkBlockedAfterGift } from './nightShields.ts'
import {
  applySocialMove,
  discussedToday,
  getSocialView,
  hasSocialStrain,
  isKnownConclaveTeammate,
  isSpeculativeSocialMove,
  rapport,
  socialMoveKinds,
} from './social.ts'
import {
  missingSocialResource,
  socialMoveCost,
  socialWalletFor,
  type SocialResources,
} from './socialResources.ts'
import { allianceOpinionCopy } from './allianceConsultation.ts'
import { banishmentOpinion } from './banishmentOpinion.ts'
import type { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

const momentPhase = {
  breakfast: 'dawn',
  lunch: 'after-immunity',
  afternoon: 'social',
  supper: 'shield-deals',
  cocktail: 'cocktail',
} as const
const momentLabels = {
  breakfast: 'At breakfast',
  lunch: 'Over lunch',
  afternoon: 'Around the castle',
  supper: 'Before the Table',
  cocktail: 'Over cocktails',
} as const
const teammateOpening: Record<CastlePeriod, string> = {
  breakfast:
    'I want to hear what the others are saying about last night before we decide how to act at breakfast.',
  lunch: 'Let’s compare what we heard during the challenge. Did anyone get close to our names?',
  afternoon:
    'I have been listening for anyone getting close to us. Come tell me what you have heard.',
  supper:
    'Let’s compare plans before the bell. If either of us is named, we need a reason the others will buy.',
  cocktail:
    'That vote showed who is watching our side. Walk with me and let’s go over what happened.',
}
const sceneIds = Object.keys(CASTLE_SCENES) as CastleSceneId[]

function storyRandom(run: Run, context: string) {
  return mulberry32(run.publicSeed ^ hashId(`${run.day}:castle life:${context}`))
}

function momentFor(run: Run, period: CastlePeriod) {
  return run.castleMoments?.find(
    ({ day, scene }) => day === run.day && CASTLE_SCENES[scene].period === period
  )
}

function visibleMoment(run: Run) {
  const period = (Object.keys(momentPhase) as CastlePeriod[]).find(
    (period) => momentPhase[period] === run.phase
  )
  return period && momentFor(run, period)
}

/** Pick from the period's authored scenes using public facts or the player's own social history. */
export function openCastleMoment(run: Run, period: CastlePeriod): Run {
  if (period === 'breakfast' && openingContactFollowUp(run)) return run
  if (!run.dayFlow?.castleDay || run.phase !== momentPhase[period] || momentFor(run, period))
    return run
  const guests = run.seats.filter(({ id, exit }) => !exit && id !== run.humanId)
  if (guests.length < 2) return run
  const random = storyRandom(run, period)
  const histories = run.castleMoments ?? []
  if (
    period === 'lunch' &&
    run.day === 1 &&
    run.firstSeasonOpening?.hallMurder === 'revealed' &&
    guests.some(({ id }) => id === 'nova')
  ) {
    return {
      ...run,
      castleMoments: [...histories, { day: run.day, scene: 'ivy-empty-chair', contactId: 'nova' }],
    }
  }
  const visible = getSocialView(run, run.humanId)
  const recent = histories.slice(-5)
  const publicVote = run.lastTable?.blind === false ? run.lastTable : undefined
  const lostId = run.lastDawn?.day === run.day ? run.lastDawn.eliminatedId : undefined
  const delivery = run.dayFlow.delivery
  const meetingId =
    delivery?.kind === 'meeting' && !run.dayFlow.breakfast ? delivery.guestId : undefined
  const shift =
    run.votePlans?.day === run.day && run.votePlans.kind === 'change' ? run.votePlans : undefined
  const witnesses = new Set(waitingShieldWitnesses(run))
  const winners = publicNightShieldWinners(run)
  const promise = run.dayFlow.safety
  const previous = histories.at(-1)
  const familiarId =
    previous?.day === run.day &&
    previous.response?.result === 'shared' &&
    previous.response.choice === 'rapport'
      ? previous.contactId
      : undefined
  const state = investigationFor(run)
  const later = period !== 'breakfast'
  const leads = state.incidents.filter(
    ({ fact, id }) =>
      fact.day === run.day &&
      isVoteClaim(fact) &&
      (fact.period === 'afternoon') === later &&
      !recent.some(({ incidentId }) => incidentId === id)
  )

  const candidates = sceneIds.flatMap((id) => {
    const scene = CASTLE_SCENES[id]
    if (scene.period !== period || scene.context === 'great-hall-murder') return []
    const context = scene.context
    if (
      (context === 'opening' && run.day !== 1) ||
      (context === 'absence' && !lostId) ||
      (context === 'tie' && !publicVote?.tiedByDraw) ||
      (context === 'after-vote' && !publicVote) ||
      (context === 'full-house' && lostId !== null) ||
      (context === 'vote-shift' && !shift) ||
      (context === 'immunity' && (!run.immunityId || run.immunityId === run.humanId))
    )
      return []
    const contacts = guests.flatMap(({ id: contactId }) => {
      if (
        (context === 'meeting' && contactId !== meetingId) ||
        (context === 'familiar' && contactId !== familiarId) ||
        (context === 'rift' && !hasSocialStrain(visible, run.humanId, contactId)) ||
        (context === 'witness' && !witnesses.has(contactId)) ||
        (context === 'public-safety' && !winners.includes(contactId)) ||
        (context === 'shield-promise' && contactId !== promise?.guestId) ||
        (context === 'vote-shift' &&
          !shift?.contacts.some(({ speakerId }) => contactId === speakerId))
      )
        return []
      const lead =
        context === 'lead'
          ? leads.filter(
              (incident) =>
                firsthandAt(incident, contactId) || incident.relayIds.includes(contactId)
            )
          : []
      const incident = lead[Math.floor(random() * lead.length)]
      if (context === 'lead' && !incident) return []
      const subjects = guests.filter(
        ({ id }) => id !== contactId && (context !== 'vote' || (publicVote?.tally[id] ?? 0) > 0)
      )
      const subjectId =
        context === 'absence'
          ? (lostId ?? undefined)
          : context === 'vote-shift'
            ? shift?.previousTargetId
            : context === 'immunity'
              ? run.immunityId
              : (incident?.guestId ?? subjects[Math.floor(random() * subjects.length)]?.id)
      if ((context === 'vote' || context === 'immunity') && (!subjectId || subjectId === contactId))
        return []
      const person = getCastlePersonality(contactId)
      const voice =
        scene.voice === 'composure' ? 1 - person.emotionalReactivity : person[scene.voice]
      const affinity = rapport(visible, contactId, run.humanId)
      const repeat = context !== 'familiar' && recent.some((event) => event.contactId === contactId)
      return [
        {
          moment: { day: run.day, scene: id, contactId, subjectId, incidentId: incident?.id },
          score: random() * 1.05 + voice * 0.42 + affinity * 0.23 - (repeat ? 0.38 : 0),
        },
      ]
    })
    const best = contacts.sort((a, b) => b.score - a.score)[0]
    if (!best) return []
    const recentScene = recent.some(({ scene }) => scene === id)
    const relevance =
      context === 'meeting'
        ? 4
        : context === 'vote-shift' ||
            context === 'witness' ||
            context === 'shield-promise' ||
            context === 'familiar'
          ? 0.35
          : context === 'routine'
            ? 0
            : 0.16
    return [{ ...best, score: best.score + relevance + random() - (recentScene ? 1.7 : 0) }]
  })
  const moment = candidates.sort((a, b) => b.score - a.score)[0]?.moment
  return moment ? { ...run, castleMoments: [...histories, moment] } : run
}

function remember(
  run: Run,
  moment: CastleMoment,
  response: NonNullable<CastleMoment['response']>
): Run {
  return {
    ...run,
    castleMoments: run.castleMoments?.map((entry) =>
      entry === moment ? { ...moment, response } : entry
    ),
  }
}

function requestedInvestigation(
  moment: CastleMoment,
  choice: CastleChoice
): InvestigationAction | undefined {
  const { incidentId, subjectId, contactId } = moment
  if (!incidentId || !subjectId) return
  if (choice === 'observe')
    return { kind: 'observe', guestId: subjectId, focus: 'contacts', incidentId }
  if (choice === 'ask') return { kind: 'ask', guestId: subjectId, speakerId: contactId, incidentId }
}

// If they raised the subject themselves, they can give an impression or discuss a
// public vote even when they would decline the same question out of the blue.
function offeredTopic(moment: CastleMoment, choice: CastleChoice) {
  const { context, opening } = CASTLE_SCENES[moment.scene]
  return (
    (choice === 'ask-about' && opening.includes('{subject}')) ||
    (choice === 'debrief' && ['after-vote', 'tie', 'vote', 'rift'].includes(context))
  )
}

function castleSocialEntry(run: Run, moment: CastleMoment, choice: CastleChoice) {
  return run.social.find(
    ({ kind, day, actorId, recipientId, suspectId }) =>
      day === moment.day &&
      actorId === run.humanId &&
      recipientId === moment.contactId &&
      kind === choice &&
      (choice === 'question' ||
        choice === 'debrief' ||
        suspectId === undefined ||
        suspectId === moment.subjectId)
  )
}

function recalledReply(
  run: Run,
  moment: CastleMoment,
  choice: CastleChoice
): CastleMoment['response'] {
  const investigation = requestedInvestigation(moment, choice)
  if (investigation && (investigation.kind === 'ask' || investigation.kind === 'observe')) {
    const report = investigationFor(run).reports.find(
      ({ day, method, guestId, incidentId, speakerId }) =>
        day === run.day &&
        method === investigation.kind &&
        guestId === investigation.guestId &&
        incidentId === investigation.incidentId &&
        (investigation.kind === 'observe' || speakerId === investigation.speakerId)
    )
    if (!report) return
    const { access } = report
    return {
      choice,
      result:
        access === 'observed' || access === 'hearsay' || access === 'firsthand'
          ? access
          : 'guarded',
      reportId: report.id,
    }
  }

  if (
    choice !== 'debrief' &&
    choice !== 'question' &&
    choice !== 'ask-about' &&
    choice !== 'defend-guest' &&
    choice !== 'share-suspicion'
  )
    return
  const prior = castleSocialEntry(run, moment, choice)
  if (!prior) return
  const guarded =
    (prior.reaction === 'held-back' && !offeredTopic(moment, choice)) ||
    prior.reaction === 'backfired' ||
    prior.reaction === 'unmoved'
  return { choice, result: guarded ? 'guarded' : 'shared' }
}

function choiceBlock(
  run: Run,
  moment: CastleMoment,
  choice: CastleChoice,
  recalled: boolean
): string | { resource: keyof SocialResources } | undefined {
  const investigation = requestedInvestigation(moment, choice)
  if (investigation) return recalled ? undefined : investigationActionBlock(run, investigation)
  if (choice === 'ask' || choice === 'observe' || !socialMoveKinds(run).includes(choice))
    return 'Unavailable at this point in the day.'
  if (isKnownConclaveTeammate(run, moment.contactId) && isSpeculativeSocialMove(choice))
    return 'Unavailable at this point in the day.'
  if (
    shieldTalkBlockedAfterGift(
      run.social,
      {
        actorId: run.humanId,
        recipientId: moment.contactId,
        kind: choice,
      },
      run.day
    )
  )
    return 'You already gave them a Night Shield.'
  if (
    choice === 'mend-fences' &&
    !hasSocialStrain(getSocialView(run, run.humanId), run.humanId, moment.contactId)
  )
    return 'You have already cleared the air.'
  const discussesGuest =
    choice === 'question' ||
    choice === 'ask-about' ||
    choice === 'defend-guest' ||
    choice === 'share-suspicion'
  if (
    discussesGuest &&
    (!moment.subjectId ||
      !isActiveGuest(run, moment.subjectId) ||
      moment.subjectId === run.humanId ||
      moment.subjectId === moment.contactId)
  )
    return 'That guest is unavailable.'
  if (recalled) return
  if (
    discussedToday(
      run.social,
      {
        actorId: run.humanId,
        recipientId: moment.contactId,
        kind: choice,
        suspectId: discussesGuest ? moment.subjectId : undefined,
      },
      run.day,
      true
    )
  )
    return 'You already spoke about this today.'
  const cost = socialMoveCost(choice, run.options.realityMode)
  const missing = missingSocialResource(socialWalletFor(run, run.humanId), cost)
  if (missing) return { resource: missing }
}

export function playCastleChoice(run: Run, token: CommandToken, choice: CastleChoice): Run {
  const moment = visibleMoment(run)
  if (
    !isCurrentCommand(run, token) ||
    run.presentation?.length ||
    !moment ||
    (moment.response && moment.response.result !== 'live') ||
    !isActiveGuest(run, run.humanId) ||
    !isActiveGuest(run, moment.contactId) ||
    !CASTLE_SCENES[moment.scene].choices.some(({ action }) => action === choice)
  )
    return run
  const recalled = recalledReply(run, moment, choice)
  if (choiceBlock(run, moment, choice, Boolean(recalled))) return run
  // The guest is following up on the same conversation. Resolve the Inbox card
  // once without charging again or creating another relationship or Intel event.
  if (recalled) return remember({ ...run, revision: run.revision + 1 }, moment, recalled)
  const action = requestedInvestigation(moment, choice)
  let next = run
  if (action) {
    next = applyInvestigationAction(run, token, action, { offeredAccount: action.kind === 'ask' })
  } else if (choice !== 'ask' && choice !== 'observe') {
    const { contactId } = moment
    const opinion =
      choice === 'question'
        ? banishmentOpinion(
            run,
            contactId,
            eligibleBanishmentTargets(run, contactId).filter((id) => id !== run.humanId)
          )
        : undefined
    next = applySocialMove(
      run,
      token,
      {
        actorId: run.humanId,
        recipientId: contactId,
        kind: choice,
        suspectId: opinion?.suspectId ?? moment.subjectId,
      },
      offeredTopic(moment, choice) ? 'offered-topic' : true
    )
    const entry = next !== run ? next.social.at(-1) : undefined
    if (opinion && entry?.kind === 'question') {
      next = {
        ...next,
        social: [...next.social.slice(0, -1), { ...entry, voteOpinion: opinion.voteOpinion }],
      }
    }
  }
  if (next === run) return run
  const reports = investigationFor(next).reports
  const report = reports.length > investigationFor(run).reports.length ? reports.at(-1) : undefined
  const social = action ? undefined : next.social.at(-1)
  const guarded = social && ['held-back', 'backfired', 'unmoved'].includes(social.reaction ?? '')
  const result =
    action && report?.access === 'observed'
      ? 'observed'
      : action && report?.access === 'firsthand'
        ? 'firsthand'
        : action && report?.access === 'hearsay'
          ? 'hearsay'
          : (action && report) || guarded
            ? 'guarded'
            : 'shared'
  const personality = getCastlePersonality(moment.contactId)
  const variation = storyRandom(run, `${moment.contactId}:confidence`)()
  const trustNeeded = 0.12 + (1 - personality.warmth) * 0.16 - variation * 0.14
  const firstConfidence =
    choice === 'rapport' &&
    result === 'shared' &&
    getCastleCharacter(moment.contactId) &&
    rapport(next.social, moment.contactId, run.humanId) >= trustNeeded &&
    !run.castleMoments?.some(
      ({ contactId, response }) => contactId === moment.contactId && response?.confidence
    )
  return remember(next, moment, {
    choice,
    result,
    reportId: report?.id,
    ...(firstConfidence ? { confidence: true } : {}),
  })
}

export function completeCastleMomentInLive(run: Run, interactionId: string): Run {
  const moment = visibleMoment(run)
  if (!moment || moment.response || interactionId !== moment.day + ':castle:' + moment.scene)
    return run
  return remember({ ...run, revision: run.revision + 1 }, moment, { result: 'live' })
}

/** The other guests use the time even if the player spends it elsewhere. */
export function closeCastleMoment(run: Run): Run {
  const moment = visibleMoment(run)
  if (!moment || moment.response) return run
  const random = storyRandom(run, `passed:${moment.scene}`)
  const companyView = getSocialView(run, moment.contactId)
  const company = run.seats
    .filter(({ id, exit }) => !exit && id !== run.humanId && id !== moment.contactId)
    .map(({ id }) => ({
      id,
      score: rapport(companyView, moment.contactId, id) + random() * 0.45,
    }))
    .sort((a, b) => b.score - a.score)[0]?.id
  let next = run
  if (company && isActiveGuest(run, moment.contactId)) {
    next = applySocialMove(run, commandToken(run), {
      actorId: moment.contactId,
      recipientId: company,
      kind: 'rapport',
    })
    // Someone else may hear the same conversation. The original account and source stay intact.
    if (
      next !== run &&
      moment.incidentId &&
      random() < 0.5 + getCastlePersonality(moment.contactId).gossipPropensity * 0.35
    ) {
      const state = investigationFor(next)
      const incidents = state.incidents.map((incident) => {
        if (
          incident.id !== moment.incidentId ||
          incident.relayIds.length >= 2 ||
          incident.guestId === company ||
          firsthandAt(incident, company) ||
          incident.relayIds.includes(company)
        )
          return incident
        return { ...incident, relayIds: [...incident.relayIds, company] }
      })
      next = { ...next, investigation: { ...state, incidents } }
    }
  }
  return remember(next, moment, { result: 'passed' })
}

type CastleMomentTranslate = ReturnType<typeof useBetrayalsLanguage>['t']

function copyFor(
  run: Run,
  moment: CastleMoment,
  copy: string,
  t?: CastleMomentTranslate,
  previousId?: string
) {
  const room = investigationFor(run).incidents.find(({ id }) => id === moment.incidentId)?.fact.room
  const guest = guestName(run.seats, moment.contactId)
  const subject = moment.subjectId
    ? guestName(run.seats, moment.subjectId)
    : (t?.('another guest') ?? 'another guest')
  const place = room ?? 'hall'
  const previous = previousId ? guestName(run.seats, previousId) : subject
  const values = { guest, subject, previous, room: t?.(place) ?? place }
  return (
    t?.(copy, values) ??
    copy.replace(
      /\{(guest|subject|previous|room)\}/g,
      (match, token: keyof typeof values) => values[token] ?? match
    )
  )
}

function castleReply(
  run: Run,
  moment: CastleMoment,
  t?: CastleMomentTranslate
): string | undefined {
  const response = moment.response
  if (!response?.choice || response.reportId) return
  const choice = response.choice
  const entry = castleSocialEntry(run, moment, choice)
  const { period } = CASTLE_SCENES[moment.scene]
  const subjectId = entry?.suspectId ?? moment.subjectId
  const line = (copy: string) => copyFor(run, { ...moment, subjectId }, copy, t)
  const reaction = entry?.reaction
  if (choice === 'rapport') {
    switch (period) {
      case 'breakfast':
        return line('Sit with me again tomorrow. It’s easier to face that room with someone.')
      case 'lunch':
        return line('I’m glad you stopped. It’s easier to talk when nobody is keeping score.')
      case 'afternoon':
        return line('Come find me later. I’d rather talk like this than shout across the hall.')
      case 'supper':
        return line('Thanks for sitting with me. I can think more clearly before the bell now.')
      case 'cocktail':
        return line('I needed that after the vote. Save me a seat at breakfast?')
    }
  }
  if (choice === 'question' && entry?.suspectId) {
    const opinion = allianceOpinionCopy(entry)
    return opinion
      ? copyFor(run, { ...moment, subjectId }, opinion, t, entry.voteOpinion?.previousId)
      : line('For me, {subject} is worth a closer look. See if their account makes sense to you.')
  }
  if (choice === 'ask-about') {
    if (reaction === 'trusts')
      return line('I’ve spent enough time with {subject} to give them the benefit of the doubt.')
    if (reaction === 'wary')
      return line(
        'I had doubts about {subject} before today. I’m still weighing what I heard at the Table.'
      )
    if (response.result === 'guarded')
      return line('I’d rather watch {subject} a little longer before I put that into words.')
    if (subjectId === run.immunityId && period === 'lunch')
      return line(
        'I’m watching who changes their version now that {subject} is safe. The applause itself tells me very little.'
      )
    return line(
      'I’m still making up my mind about {subject}. A few looks across the room won’t settle it.'
    )
  }
  if (choice === 'debrief') {
    if (response.result === 'guarded')
      return line('I’m still sore about how that vote went. Give me until breakfast.')
    if (entry?.suspectId)
      return line(
        isActiveGuest(run, entry.suspectId)
          ? 'I wrote {subject}. I want to hear where everyone else stood before I carry that vote into tomorrow.'
          : 'I wrote {subject}. Now I want to hear how the others see the guests who are still here.'
      )
    if (reaction === 'wary')
      return line(
        'That tie showed how differently we saw things. I’ll ask around before I pick a side again.'
      )
    return line(
      'I want to compare what we heard at the Table with what people are saying in the hall.'
    )
  }
  if (choice === 'mend-fences')
    return reaction === 'repaired'
      ? line('We can start fresh. If something bothers me next time, I’ll tell you first.')
      : line('I heard you. Give me some time before we pick this up again.')
  if (choice === 'defend-guest')
    return reaction === 'landed'
      ? line('Fair point. I’ll hear {subject} out before I decide where I stand.')
      : line('I hear you. There’s still something I’d like to ask {subject}.')
  if (choice === 'share-suspicion') {
    if (reaction === 'landed')
      return line('That gives me a reason to watch {subject} more closely.')
    if (reaction === 'backfired')
      return line('That’s a lot to put on {subject}. I’m less sure where I stand with you now.')
    return line('I’d need something I could check before I took that about {subject} to the Table.')
  }
  if (choice === 'ask-shield') {
    if (entry?.shieldReply === 'has')
      return line('I have a Night Shield. I’d like to keep that between us.')
    if (entry?.shieldReply === 'none') return line('I don’t have a Night Shield to spare.')
    return line('I need to keep my shield plans private until after the Table.')
  }
}

export function castleGlance(run: Run, t?: CastleMomentTranslate) {
  const moment = visibleMoment(run)
  return moment && copyFor(run, moment, CASTLE_SCENES[moment.scene].glance, t)
}

export function castleSocialMoment(run: Run, t?: CastleMomentTranslate) {
  const moment = visibleMoment(run)
  if (!moment || !isActiveGuest(run, run.humanId) || !isActiveGuest(run, moment.contactId)) return
  const scene = CASTLE_SCENES[moment.scene]
  const prior = [...(run.castleMoments ?? [])]
    .reverse()
    .find(
      (entry) =>
        entry !== moment &&
        entry.contactId === moment.contactId &&
        entry.day >= run.day - 1 &&
        entry.response?.choice &&
        entry.response.result !== 'guarded'
    )
  const priorChoice =
    prior &&
    CASTLE_SCENES[prior.scene].choices.find(({ action }) => action === prior.response?.choice)
  const personalPrior = (run.castleMoments ?? []).find(
    (entry) =>
      entry !== moment &&
      entry.contactId === moment.contactId &&
      entry.day >= run.day - 3 &&
      entry.response?.confidence
  )
  const response = moment.response
  const state = investigationFor(run)
  const report = response && state.reports.find(({ id }) => id === response.reportId)
  const callbackReport =
    prior?.response?.reportId && state.reports.find(({ id }) => id === prior.response?.reportId)
  const incident = moment.incidentId && state.incidents.find(({ id }) => id === moment.incidentId)
  const sceneOpening =
    incident && !firsthandAt(incident, moment.contactId)
      ? 'Someone told me they saw {subject} near the {room}. You would have to ask them what was said.'
      : scene.opening
  const teammates = isKnownConclaveTeammate(run, moment.contactId)
  const useTeammateOpening =
    teammates && ['routine', 'familiar', 'full-house'].includes(scene.context)
  const opening = copyFor(
    run,
    moment,
    useTeammateOpening ? teammateOpening[scene.period] : sceneOpening,
    t
  )
  const privatePreface = 'We can speak freely about the Conclave here.'
  const reply = castleReply(run, moment, t)
  const contactSex = getById(moment.contactId)?.sex?.trim().toLowerCase()
  const personalCallback =
    contactSex === 'female'
      ? '{guest} remembers that you made time to listen to her.'
      : contactSex === 'male'
        ? '{guest} remembers that you made time to listen to him.'
        : '{guest} remembers that you made time to listen.'
  return {
    id: `${moment.day}:castle:${moment.scene}`,
    required: scene.context === 'meeting' && run.dayFlow?.breakfast?.guestId !== moment.contactId,
    guestId: moment.contactId,
    title: t?.(momentLabels[scene.period]) ?? momentLabels[scene.period],
    opening:
      teammates && !useTeammateOpening
        ? `${t?.(privatePreface) ?? privatePreface} ${opening}`
        : opening,
    callback: personalPrior
      ? copyFor(run, moment, personalCallback, t)
      : prior && priorChoice
        ? copyFor(run, prior, priorChoice.remembered, t)
        : undefined,
    personalDetail: response?.confidence
      ? getCastleCharacter(moment.contactId)?.confidence.en
      : undefined,
    callbackGuestId: callbackReport ? callbackReport.guestId : undefined,
    options:
      response && response.result !== 'live'
        ? []
        : scene.choices.flatMap(({ action, label }) => {
            const recalled = Boolean(recalledReply(run, moment, action))
            const block = choiceBlock(run, moment, action, recalled)
            if (typeof block === 'string') return []
            return [
              {
                action,
                label: copyFor(
                  run,
                  moment,
                  teammates && action === 'debrief' ? 'Review the last public vote' : label,
                  t
                ),
                cost: recalled
                  ? { energy: 0, influence: 0, info: 0 }
                  : action === 'ask' || action === 'observe'
                    ? { energy: INVESTIGATION_ENERGY_COST, influence: 0, info: 0 }
                    : socialMoveCost(action, run.options.realityMode),
                shortfall: block?.resource,
              },
            ]
          }),
    response: response?.result,
    ...(reply && { reply }),
    reportGuestId: report?.guestId,
    reportText: report?.claim
      ? describeClaim(
          report.claim,
          guestName(run.seats, report.guestId),
          (id) => guestName(run.seats, id),
          t
        )
      : undefined,
  }
}
