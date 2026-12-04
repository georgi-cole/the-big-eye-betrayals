import type { ConclaveLine, ConclaveProposal } from './night.ts'

export type ConclaveReport = ConclaveLine & { aboutId: string; cautionsAgainstTarget?: boolean }
export type ConclaveStyle = { assertive: boolean; takesRisks: boolean }

export function composeConclaveConversation(
  proposals: readonly ConclaveProposal[],
  reports: readonly ConclaveReport[],
  translate: (source: string) => string = (source) => source,
  styles: ReadonlyMap<string, ConclaveStyle> = new Map(),
  openingExchange: readonly ConclaveLine[] = []
): ConclaveLine[] {
  // Open on a nomination someone else can actually respond to.
  const opening = proposals.find((proposal) =>
    reports.some(
      (report) => report.aboutId === proposal.nomineeId && report.speakerId !== proposal.speakerId
    )
  )
  const nominations = opening
    ? [opening, ...proposals.filter((proposal) => proposal !== opening)]
    : proposals
  const lines: ConclaveLine[] = [...openingExchange]
  const covered = new Map<string, Set<string>>()
  const given = new Set<ConclaveReport>()
  const heard = new Set<string>()
  let previousNominee: string | undefined
  let previousPreference: string | undefined

  for (const { nomineeId, nomineeName, ...proposal } of nominations) {
    const cases = covered.get(nomineeId) ?? new Set<string>()
    const style = styles.get(proposal.speakerId)
    const duplicate = cases.has(proposal.argument)
    if (duplicate && heard.has(proposal.speakerId)) continue

    let lead = `${nomineeName}.`
    if (cases.size) {
      const agreement = translate(`I agree about ${nomineeName}.`)
      lead =
        previousNominee !== nomineeId
          ? translate(`I'd go back to ${nomineeName}.`)
          : lines.at(-1)?.argument === agreement
            ? translate(`My vote goes to ${nomineeName}, too.`)
            : agreement
    } else if (previousPreference) {
      lead = translate(
        style?.assertive
          ? `I'd put ${nomineeName} ahead of ${previousPreference}.`
          : `Before we settle on ${previousPreference}, hear me out on ${nomineeName}.`
      )
    }
    lines.push({
      ...proposal,
      nomineeName,
      argument: duplicate ? lead : `${lead} ${proposal.argument}`,
    })
    cases.add(proposal.argument)
    covered.set(nomineeId, cases)
    heard.add(proposal.speakerId)
    previousNominee = nomineeId
    previousPreference = nomineeName

    const replies = reports.filter(
      (report) =>
        !given.has(report) &&
        report.aboutId === nomineeId &&
        report.speakerId !== proposal.speakerId
    )
    for (const report of replies) {
      lines.push(dialogueLine(report))
      given.add(report)
    }
    if (style && replies.some(({ cautionsAgainstTarget }) => cautionsAgainstTarget)) {
      lines.push({
        ...proposal,
        nomineeName,
        argument: translate(
          style.takesRisks
            ? 'A shield can change hands. I would still take the risk.'
            : 'A wasted letter buys us nothing. Let’s hear a second name.'
        ),
      })
    }
  }

  // Reports on other eligible guests can still matter to the player's vote.
  return [...lines, ...reports.filter((report) => !given.has(report)).map(dialogueLine)]
}

function dialogueLine({
  speakerId,
  speakerName,
  portrait,
  argument,
}: ConclaveReport): ConclaveLine {
  return { speakerId, speakerName, portrait, argument }
}
