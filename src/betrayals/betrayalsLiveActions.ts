import type { CastleAllianceChange } from './allianceRecords'

type GuestName = { id: string; name: string; displayName: string }

function namedGuest(name: string, guests: readonly GuestName[]) {
  const spoken = name.trim().replace(/^@/u, '').normalize().toLocaleLowerCase()
  const matches = guests.filter((guest) =>
    [guest.name, guest.displayName].some(
      (alias) => alias.normalize().toLocaleLowerCase() === spoken
    )
  )
  return matches.length === 1 ? matches[0].id : undefined
}

function statement(text: string) {
  return text.includes('?')
    ? ''
    : text
        .trim()
        .replace(/[.!]+$/u, '')
        .toLocaleLowerCase()
}

export function livePrivateAction(text: string, guests: readonly GuestName[]) {
  const line = statement(text)
  if (
    /^(?:let['’]s make a pact|form a pact with me|нека сключим пакт|formons un pact)$/iu.test(line)
  )
    return { kind: 'alliance' as const }
  const vote =
    /^(?:let['’]s vote against|let['’]s banish|propose a vote plan against|нека гласуваме срещу|нека прокудим|votons contre|bannissons)\s+(.+)$/iu.exec(
      line
    )
  const targetId = vote && namedGuest(vote[1], guests)
  return targetId ? { kind: 'vote-plan' as const, targetId } : undefined
}

export function liveAllianceAction(
  text: string,
  guests: readonly GuestName[]
): { change: CastleAllianceChange; targetId?: string } | undefined {
  const line = statement(text)
  if (/^(?:leave (?:this|the) alliance|напусни съюза|quitter l['’]alliance)$/iu.test(line))
    return { change: 'leave' }
  if (/^(?:dissolve (?:this|the) alliance|разпусни съюза|dissoudre l['’]alliance)$/iu.test(line))
    return { change: 'dissolve' }
  const invite =
    /^(?:invite|покани|inviter)\s+(.+?)(?:\s+(?:to (?:the|our) alliance|в съюза|dans l['’]alliance))?$/iu.exec(
      line
    )
  const remove =
    /^(?:remove|изключи|exclure)\s+(.+?)(?:\s+(?:from (?:the|our) alliance|от съюза|de l['’]alliance))?$/iu.exec(
      line
    )
  const proposal = invite ?? remove
  const targetId = proposal && namedGuest(proposal[1], guests)
  if (targetId) return { change: invite ? 'invite' : 'remove', targetId }
}
