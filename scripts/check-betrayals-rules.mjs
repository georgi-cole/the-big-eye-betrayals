import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const repo = new URL('../', import.meta.url)
const reviewFile = new URL('src/betrayals/rules-review.json', repo)
const rulesSources = [
  'server/live/betrayalsLedger.mjs',
  'supabase/functions/betrayals-live/dialogue.mjs',
  'supabase/functions/betrayals-live/liveChatSafety.mjs',
  'supabase/migrations/20261217152408_betrayals_live_allowance.sql',
  'supabase/migrations/20261217164345_betrayals_opening_power.sql',
  'supabase/migrations/20261218200000_live_chat_safety.sql',
  'supabase/migrations/20261218204000_live_chat_vip.sql',
  'supabase/migrations/20261223120000_betrayals_live_reply_recovery.sql',
  'supabase/migrations/20261223121000_betrayals_live_promotional_grants.sql',
  'src/betrayals/BetrayalsLiveChat.tsx',
  'src/betrayals/BetrayalsConclave.tsx',
  'src/betrayals/BetrayalsSocialPanel.tsx',
  'src/betrayals/BetrayalsIncomingInteractions.tsx',
  'src/betrayals/RoundTableDiscussion.tsx',
  'src/betrayals/betrayalsLivePrivate.ts',
  'src/betrayals/betrayalsLiveClient.ts',
  'src/betrayals/betrayalsLiveConsent.ts',
  'src/betrayals/betrayalsLiveActions.ts',
  'src/betrayals/betrayalsLiveFacts.ts',
  'src/betrayals/betrayalsLiveBallots.ts',
  'src/betrayals/betrayalsLiveDecisions.ts',
  'src/betrayals/betrayalsLiveQuestions.ts',
  'src/betrayals/betrayalsLiveGroup.ts',
  'src/betrayals/betrayalsLiveReactions.ts',
  'src/betrayals/perception.ts',
  'src/betrayals/BetrayalsRules.tsx',
  'src/betrayals/BetrayalsGeneralActions.tsx',
  'src/betrayals/BetrayalsRecruitmentOffer.tsx',
  'src/betrayals/BetrayalsCastleRole.tsx',
  'src/betrayals/BetrayalsHome.tsx',
  'src/betrayals/BetrayalsScreen.tsx',
  'src/betrayals/BetrayalsWelcomeOfferDialog.tsx',
  'src/betrayals/betrayerConfrontation.ts',
  'src/betrayals/betrayalsTutorialLessons.ts',
  'src/betrayals/DarkForestCeremony.tsx',
  'src/betrayals/FinaleFilmOverlays.tsx',
  'src/betrayals/FinaleStatement.tsx',
  'src/betrayals/BetrayalsFinaleSequence.tsx',
  'src/betrayals/allianceConsultation.ts',
  'src/betrayals/allianceRecords.ts',
  'src/betrayals/banishmentOpinion.ts',
  'src/betrayals/castleLife.ts',
  'src/betrayals/castleLifeBank.ts',
  'src/betrayals/castleBadges.ts',
  'src/betrayals/castleRoles.ts',
  'src/betrayals/castleRoleEvents.ts',
  'src/betrayals/castleJudgment.ts',
  'src/betrayals/castleRoleDecisions.ts',
  'src/betrayals/roleAi.ts',
  'src/betrayals/publicCaseMemory.ts',
  'src/betrayals/conversionRules.ts',
  'src/betrayals/challengeRewind.ts',
  'src/betrayals/challengeRotation.ts',
  'src/betrayals/challenges.ts',
  'src/betrayals/challengePrizeSummaries.ts',
  'src/betrayals/challengePrizeSimulations.ts',
  'src/betrayals/challengeScoreSimulations.ts',
  'src/betrayals/challengeBoardScores.ts',
  'src/betrayals/ChallengePrizeDisplay.tsx',
  'src/betrayals/localization/challengePrizesBg.ts',
  'src/components/Capitalization/capitalizationUtils.ts',
  'src/features/percentagePanic/logic.ts',
  'src/features/holdTheWall/prizeEvidence.ts',
  'src/minigames/socialChallenges/abyss/abyssRules.ts',
  'src/minigames/socialChallenges/lastLight/lastLightLogic.ts',
  'src/components/ChainOfGreed/chainOfGreedLogic.ts',
  'src/components/TrapAuction/trapAuctionHelpers.ts',
  'src/components/HouseOfDarknessComp/houseOfDarknessSimulation.ts',
  'src/minigames/socialChallenges/rps/rules.ts',
  'src/betrayals/challengePrizes.ts',
  'src/betrayals/daySocial.ts',
  'src/betrayals/backgroundConversation.ts',
  'src/betrayals/dayFlow.ts',
  'src/betrayals/dayAftermath.ts',
  'src/betrayals/dayMeetings.ts',
  'src/betrayals/economy.ts',
  'src/betrayals/engagement.ts',
  'src/betrayals/generalSocial.ts',
  'src/betrayals/fireRules.ts',
  'src/betrayals/firstSeasonOpening.ts',
  'src/betrayals/firstSeasonOpeningCopy.ts',
  'src/betrayals/commerce/welcomeSeason.ts',
  'src/betrayals/gameLog.ts',
  'src/betrayals/guestImpressions.ts',
  'src/betrayals/incoming.ts',
  'src/betrayals/intel.ts',
  'src/betrayals/investigation.ts',
  'src/betrayals/mediumReturnOpinion.ts',
  'src/betrayals/localization/handbookBg.ts',
  'src/betrayals/localization/castleRoleText.ts',
  'src/betrayals/localization/roleOverhaulBg.ts',
  'src/betrayals/localization/tutorialBg.ts',
  'src/betrayals/night.ts',
  'src/betrayals/nightShields.ts',
  'src/betrayals/premiumAccess.ts',
  'src/betrayals/recruitment.ts',
  'src/betrayals/roleCoordination.ts',
  'src/betrayals/roleDisclosure.ts',
  'src/betrayals/roleStrategyEffects.ts',
  'src/betrayals/roleStrategyRules.ts',
  'src/betrayals/roleJudgment.ts',
  'src/betrayals/roleCoordination.ts',
  'src/betrayals/run.ts',
  'src/betrayals/persistence.ts',
  'src/betrayals/seasonPhases.ts',
  'src/betrayals/seasonRewards.ts',
  'src/betrayals/settlement.ts',
  'src/betrayals/shieldSocial.ts',
  'src/betrayals/social.ts',
  'src/betrayals/socialResources.ts',
  'src/betrayals/strategy.ts',
  'src/betrayals/table.ts',
  'src/betrayals/tableConsequences.ts',
  'src/betrayals/tableObservations.ts',
  'src/betrayals/tableDialogue.ts',
  'src/betrayals/finaleResults.ts',
  'src/components/Capitalization/Capitalization.tsx',
  'src/components/ChainOfGreed/ChainOfGreed.tsx',
  'src/components/ChainOfGreed/chainOfGreedLogic.ts',
  'src/components/PressurePlank/pressurePlankLogic.ts',
  'src/features/majorityRules/majorityRulesRules.ts',
  'src/services/ads/adsService.ts',
  'src/services/ads/adDailyUsage.ts',
  'src/social/socialResourceCalibration.ts',
  'src/social/socialResourceEconomy.ts',
]

function fingerprint(path) {
  const source = readFileSync(new URL(path, repo), 'utf8').replaceAll('\r\n', '\n')
  return createHash('sha256').update(source).digest('hex')
}

const current = Object.fromEntries(rulesSources.map((path) => [path, fingerprint(path)]))
const args = process.argv.slice(2)
if (args.length === 1 && args[0] === '--record-reviewed') {
  writeFileSync(reviewFile, JSON.stringify(current, null, 2) + '\n')
  console.log('Recorded the reviewed Betrayals rules and game flow.')
} else if (args.length === 0) {
  const reviewed = JSON.parse(readFileSync(reviewFile, 'utf8'))
  const changed = [...new Set([...Object.keys(reviewed), ...Object.keys(current)])].filter(
    (path) => reviewed[path] !== current[path]
  )
  if (changed.length === 0) {
    console.log('Betrayals rules review is current.')
  } else {
    console.error('Betrayals rules review required. Changed sources:')
    console.error(changed.map((path) => `  ${path}`).join('\n'))
    console.error(
      'Check these changes against BetrayalsRules.tsx and update the guide where needed. ' +
        'Then run node scripts/check-betrayals-rules.mjs --record-reviewed.'
    )
    process.exitCode = 1
  }
} else {
  console.error('Usage: node scripts/check-betrayals-rules.mjs [--record-reviewed]')
  process.exitCode = 1
}
