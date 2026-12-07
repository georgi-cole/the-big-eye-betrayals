const summaries: Record<string, string> = {
  batteryLow: 'The charge each contestant secures counts toward the pot.',
  boxedOut: 'Points from safe boxes build the prize.',
  capitalization: 'Accurate, fast answers across the nine capital questions earn money.',
  cardClash:
    'Points across four memory boards build the prize. Efficient clears earn an extra share.',
  chainOfGreed: 'Each round adds a share based on the amounts contestants bank.',
  colorMatch: 'Closer color matches earn more. Hints reduce the contribution.',
  crystal_path_shattered: 'The deepest run earns money for each row cleared.',
  dontGoOver: 'Both finalists earn money for guessing close without going over.',
  estimationGame: 'The closer everyone’s estimates, the larger the prize.',
  famousFigures: 'Earlier correct identifications earn more for the pot.',
  gatesOfTheEye: 'Correct doors and scoring streaks build the prize.',
  glass_bridge_brutal: 'Earn money for each safe row and a bonus for the first full crossing.',
  gridOfLuck: 'The starting Life Points that survive become prize money.',
  holdWall: 'The group can earn three payments by staying on the wall.',
  houseOfDarkness: 'Each board earns money for the lifespan the group preserves.',
  lastLight: 'Every original flame still lit after the opening ballots contributes to the prize.',
  logicLocks: 'Points earned opening the vaults build the prize.',
  majorityRules: 'Every pick that matches the majority contributes to the pot.',
  mysticChamber: 'The pot rewards Power the contestants create above their starting total.',
  percentagePanic: 'Survey accuracy earns money, with a bonus for a quick final duel.',
  pressurePlank: 'Every second the contestants stay balanced counts.',
  quickTap: 'Everyone’s taps count. Reaching the race target adds a bonus.',
  quickTapSeasons: 'Season-adjusted scores build the prize. Reaching the race target adds a bonus.',
  riskWheel: 'The two highest balances in the final round build the prize.',
  riskWheelAbyss: 'The net points locked in regulation rounds build the prize.',
  rockPaperScissors: 'Every life left after the tournament contributes to the prize.',
  threeDigitsQuiz: 'Points across the number questions build the prize.',
  tiltLabyrinth: 'Finishing the maze in under two minutes earns money for time saved.',
  timingBar: 'More accurate stops earn more for the pot.',
  trapAuction: 'The tokens left across all banks after the auction determine the prize.',
}

export function challengePrizeSummary(gameKey: string, sharedFinal: boolean): string {
  return sharedFinal ? 'The team keeps every unit secured in the shared bank.' : summaries[gameKey]
}
