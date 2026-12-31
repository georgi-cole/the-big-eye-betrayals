import { answerLiveBallotQuestion, answerLiveSpeakerBallot } from './betrayalsLiveBallots'
import type { BetrayalsLiveLine, BetrayalsLiveRoom } from './betrayalsLiveClient'
import {
  isLiveClarification,
  previousLiveQuestion,
  type LiveHistory,
} from './betrayalsLiveQuestions'

const pactQuestion =
  /^(?:are we (?:still )?(?:voting together(?: tonight)?|voting (?:for|against) [^.!?…]+|sticking (?:to|with) (?:our|the) (?:vote pact|vote plan|pact))|do we (?:still )?have a (?:vote pact|vote plan)|who are we voting (?:for|against)|what['’]s our vote plan|ще гласуваме ли заедно|за кого ще гласуваме|имаме ли уговорка за гласуването|est-ce qu['’]on vote (?:toujours )?ensemble|on vote (?:toujours )?ensemble|contre qui votons-nous)$/iu
const intentionQuestion =
  /^(?:who(?:m)? (?:are you voting (?:for|against)|will you vote (?:for|against)|are you planning to banish|do you plan to banish)(?: today| tonight)?|за кого (?:ще гласуваш|смяташ да гласуваш)|(?:contre|pour) qui (?:vas-tu voter|comptes-tu voter))$/iu
const shieldAwardQuestion =
  /^(?:who won (?:the )?(?:night shields?|shields?|safety)(?: today)?|ко(?:й спечели|и спечелиха) (?:нощния щит|нощните щитове|щита|щитовете|защитата)|qui a (?:gagné|remporté) (?:les boucliers|le bouclier|l['’]épreuve de protection))$/iu
const shieldHolderQuestion =
  /^(?:who (?:has|holds) (?:a |the )?(?:night shields?|shields?)(?: right now| now| tonight)?|кой има (?:нощен )?щит|qui (?:a|détient) (?:un|le) bouclier)$/iu
const ownShieldQuestion =
  /^(?:do you (?:still )?have (?:a |the |your )(?:night )?shield(?: right now| now| tonight)?|имаш ли (?:още )?(?:нощен )?щит|est-ce que tu as (?:encore )?un bouclier|as-tu (?:encore )?un bouclier)$/iu
const immunityQuestion =
  /^(?:who (?:just )?(?:won|has|got) (?:the )?(?:full )?immunity(?: challenge| competition)?(?: today)?|кой (?:спечели|има) (?:пълен |пълния )?имунитет(?:а)?|qui (?:a (?:gagné|remporté|obtenu)|a) l['’]immunité(?: totale)?)$/iu
const latestChallengeQuestion =
  /^(?:who (?:just )?won(?: (?:the |that )?(?:challenge|competition))?|кой (?:току-що )?спечели(?: изпитанието)?|qui (?:vient de gagner|a gagné)(?: l['’]épreuve)?)$/iu
const banishmentQuestion =
  /^(?:who (?:was |got )(?:just )?banished(?: today| tonight| last night)?|кой (?:беше |бе )?(?:току-що )?прогонен|qui (?:vient d['’]être|a été) banni)$/iu
const dawnQuestion =
  /^(?:who (?:was murdered|died|didn['’]t return|was lost)(?: last night| at dawn| overnight)?|кой (?:беше убит|не се върна)(?: през нощта| тази нощ| на разсъмване)?|qui (?:a été assassiné|n['’]est pas revenu)(?: cette nuit| à l['’]aube)?)$/iu

function castleQuestion(message: string) {
  const question = message
    .normalize()
    .trim()
    .replace(/^(?:(?:and|but|so|et|mais|alors|а|и|но)[,\s]+)*/iu, '')
    .replace(/[\s.!?…]+$/u, '')
  if (pactQuestion.test(question)) return 'pact'
  if (intentionQuestion.test(question)) return 'intention'
  if (shieldAwardQuestion.test(question)) return 'shield-awards'
  if (shieldHolderQuestion.test(question)) return 'shield-holders'
  if (ownShieldQuestion.test(question)) return 'own-shield'
  if (immunityQuestion.test(question)) return 'immunity'
  if (latestChallengeQuestion.test(question)) return 'latest-challenge'
  if (banishmentQuestion.test(question)) return 'banishment'
  if (dawnQuestion.test(question)) return 'dawn'
}

const copyByLocale = {
  en: {
    agreed: (name: string) => `Our vote pact is for ${name}. The ballot is still ahead.`,
    conditional: (name: string) => `We agreed to vote for ${name} if the witness speaks.`,
    immune: (name: string) => `Our pact was about ${name}. They have Full Immunity now.`,
    ineligible: (name: string) => `Our pact was about ${name}. They can’t be on the ballot now.`,
    noPact: 'We haven’t confirmed a pact for this vote.',
    closed: 'There’s no Round Table vote for us to plan right now.',
    shieldAwards: (names: string, count: number) =>
      `At Safety, ${count === 1 ? 'a Night Shield' : 'Night Shields'} went to ${names}.`,
    noShieldAwards: 'I don’t have a public Safety result to share.',
    shieldHolders: 'Shield handoffs can happen in private. Current holders aren’t announced.',
    has: 'I told you earlier that I had a Night Shield. I’m keeping my current protection private.',
    none: 'Earlier I told you I didn’t have a Night Shield. I’m keeping my current protection private.',
    gave: 'I handed you a Night Shield earlier. That’s the handoff I can confirm.',
    received: 'You handed me a Night Shield earlier. I’m keeping my current protection private.',
    shieldPrivate: 'I’m keeping that to myself.',
    immunity: (name: string) => `${name} won Full Immunity. We cannot banish them today.`,
    noImmunity: 'There is no announced Immunity winner yet today.',
    safetyPrivate: 'Safety is over. The winners were kept private.',
    banishment: (name: string, day: number) => `On Day ${day}, ${name} was banished.`,
    role: (role: 'loyal' | 'betrayer') =>
      role === 'loyal' ? 'They were revealed as a Loyal.' : 'They were revealed as a Betrayer.',
    noBanishment: 'I have no announced banishment to share.',
    dawn: (name: string) => `${name} did not return at Dawn.`,
    safeDawn: 'Everyone still in the castle made it through the night.',
    noDawn: 'There has been no Dawn announcement today.',
  },
  bg: {
    agreed: (name: string) => `Уговорката ни е да гласуваме за ${name}. Вотът още предстои.`,
    conditional: (name: string) => `Уговорихме се да гласуваме за ${name}, ако свидетелят говори.`,
    immune: (name: string) => `Уговорката ни беше за ${name}, но вече има пълен имунитет.`,
    ineligible: (name: string) =>
      `Уговорката ни беше за ${name}, но вече не може да получава гласове.`,
    noPact: 'Още нямаме уговорка за този вот.',
    closed: 'В момента няма вот на Кръглата маса, който да обсъдим.',
    shieldAwards: (names: string, count: number) =>
      `В изпитанието за защита ${count === 1 ? 'нощен щит спечели' : 'нощни щитове спечелиха'} ${names}.`,
    noShieldAwards: 'Нямам обявен резултат от изпитанието за защита.',
    shieldHolders: 'Щитовете могат да се предават тайно. Кой ги държи сега, не се обявява.',
    has: 'По-рано ти казах, че имам нощен щит. Ще запазя в тайна каква защита имам сега.',
    none: 'По-рано ти казах, че нямам нощен щит. Ще запазя в тайна каква защита имам сега.',
    gave: 'По-рано ти дадох нощен щит. Това мога да потвърдя.',
    received: 'По-рано ми даде нощен щит. Ще запазя в тайна каква защита имам сега.',
    shieldPrivate: 'Ще запазя това за себе си.',
    immunity: (name: string) =>
      `${name} спечели пълен имунитет. Днес не можем да гласуваме срещу този играч.`,
    noImmunity: 'Още няма обявен победител в изпитанието за имунитет днес.',
    safetyPrivate: 'Изпитанието за защита приключи. Победителите останаха в тайна.',
    banishment: (name: string, day: number) => `На ден ${day} от замъка си тръгна ${name}.`,
    role: (role: 'loyal' | 'betrayer') =>
      role === 'loyal'
        ? 'Разкрита бе принадлежност към Верните.'
        : 'Разкрита бе принадлежност към Предателите.',
    noBanishment: 'Нямам обявен резултат от прогонване.',
    dawn: (name: string) => `${name} не се върна на разсъмване.`,
    safeDawn: 'Всички останали в замъка преживяха нощта.',
    noDawn: 'Днес все още няма съобщение от разсъмването.',
  },
  fr: {
    agreed: (name: string) =>
      `On s’est mis d’accord pour voter contre ${name}. Le vote reste à venir.`,
    conditional: (name: string) =>
      `On s’est mis d’accord pour voter contre ${name} si le témoin parle.`,
    immune: (name: string) =>
      `Notre accord concernait ${name}, qui a maintenant l’immunité totale.`,
    ineligible: (name: string) =>
      `Notre accord concernait ${name}, qui ne peut plus recevoir de voix.`,
    noPact: 'On n’a conclu aucun accord pour ce vote.',
    closed: 'Pour le moment, on n’a pas de vote à préparer pour la Table ronde.',
    shieldAwards: (names: string, count: number) =>
      `À l’épreuve de protection, ${count === 1 ? 'un bouclier a été remis' : 'des boucliers ont été remis'} à ${names}.`,
    noShieldAwards: 'Je n’ai pas de résultat public de l’épreuve de protection à partager.',
    shieldHolders:
      'Les boucliers peuvent changer de mains en privé. Les détenteurs actuels ne sont pas annoncés.',
    has: 'Je t’ai dit que j’avais un bouclier. Je garde ma protection actuelle pour moi.',
    none: 'Je t’ai dit que je n’avais pas de bouclier. Je garde ma protection actuelle pour moi.',
    gave: 'Je t’ai remis un bouclier. C’est ce que je peux confirmer.',
    received: 'Tu m’as remis un bouclier. Je garde ma protection actuelle pour moi.',
    shieldPrivate: 'Je garde ça pour moi.',
    immunity: (name: string) =>
      `${name} a remporté l’immunité totale. Impossible de bannir cette personne aujourd’hui.`,
    noImmunity: 'Aucun résultat d’immunité n’a encore été annoncé aujourd’hui.',
    safetyPrivate: 'L’épreuve de protection est terminée. Les gagnants sont restés secrets.',
    banishment: (name: string, day: number) =>
      `Au jour ${day}, ${name} a quitté le château par bannissement.`,
    role: (role: 'loyal' | 'betrayer') =>
      role === 'loyal'
        ? 'Son allégeance aux Loyaux a été révélée.'
        : 'Son allégeance aux Traîtres a été révélée.',
    noBanishment: 'Je n’ai aucun bannissement annoncé à partager.',
    dawn: (name: string) => `${name} n’est pas de retour à l’aube.`,
    safeDawn: 'Toutes les personnes encore au château ont passé la nuit.',
    noDawn: 'Il n’y a pas encore eu d’annonce à l’aube aujourd’hui.',
  },
} as const

export function answerBetrayalsLiveDecision(
  room: BetrayalsLiveRoom,
  history: LiveHistory,
  message: string,
  speakerId: string
): BetrayalsLiveLine | undefined {
  const ballot = answerLiveBallotQuestion(room, history, message, speakerId)
  if (ballot) return { speakerId, text: ballot, fromBallot: true }

  const facts = room.castleFacts
  if (!facts) return
  const question =
    castleQuestion(message) ??
    (isLiveClarification(message)
      ? castleQuestion(previousLiveQuestion(history, room.day))
      : undefined)
  const copy = copyByLocale[room.locale]
  if (question === 'immunity' || (question === 'latest-challenge' && !facts.safetyFinished)) {
    const text = facts.immunityWinner ? copy.immunity(facts.immunityWinner) : copy.noImmunity
    const pact = room.room === 'private' ? facts.privateVote?.pact : undefined
    return {
      speakerId,
      text: pact?.status === 'immune' ? `${text} ${copy.immune(pact.target)}` : text,
    }
  }
  if (question === 'banishment') {
    const banished = facts.banished
    return {
      speakerId,
      text: banished
        ? [copy.banishment(banished.name, banished.day), banished.role && copy.role(banished.role)]
            .filter(Boolean)
            .join(' ')
        : copy.noBanishment,
    }
  }
  if (question === 'dawn') {
    return {
      speakerId,
      text: facts.dawn
        ? facts.dawn.departed
          ? copy.dawn(facts.dawn.departed)
          : copy.safeDawn
        : copy.noDawn,
    }
  }

  if (
    question === 'shield-awards' ||
    question === 'shield-holders' ||
    question === 'latest-challenge'
  ) {
    const winners = facts.shieldWinners
    const awards = winners.length
      ? copy.shieldAwards(new Intl.ListFormat(room.locale).format(winners), winners.length)
      : ''
    return {
      speakerId,
      text:
        question !== 'shield-holders'
          ? awards || (facts.safetyFinished ? copy.safetyPrivate : copy.noShieldAwards)
          : [awards, copy.shieldHolders].filter(Boolean).join(' '),
    }
  }
  if (room.room !== 'private') return
  if (question === 'own-shield')
    return { speakerId, text: copy[facts.privateShield ?? 'shieldPrivate'] }

  const vote = facts.privateVote
  if (!vote || (question !== 'pact' && question !== 'intention')) return
  if (!vote.open) {
    const record = answerLiveSpeakerBallot(room, speakerId, room.day)
    return record ? { speakerId, text: record, fromBallot: true } : { speakerId, text: copy.closed }
  }
  if (vote.pact) return { speakerId, text: copy[vote.pact.status](vote.pact.target) }
  if (question === 'pact') return { speakerId, text: copy.noPact }
}
