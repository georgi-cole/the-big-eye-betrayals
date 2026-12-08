type RetestCase = readonly [id: string, label: string]

type RetestCheck = {
  title: string
  steps: string
  language?: 'bg'
  cases: readonly RetestCase[]
}

export const dec9RetestChecks = [
  {
    title: '1. Home share',
    steps:
      'Use the share icon in Home. Share the game link, or verify that the browser offers a copyable public link.',
    cases: [['dec9-share', 'Open Home']],
  },
  {
    title: '2. Majority Rules finale',
    steps:
      'Play a regular field to see it narrow. The two-survivor shortcut goes straight to the deciding dice duel. Play until one winner remains.',
    cases: [
      ['dec9-majority', 'Play from the first vote'],
      ['dec9-majority-dice', 'Play the last-two duel'],
    ],
  },
  {
    title: '3. Standard QuickTap rivals',
    steps:
      'Sprint with multiple fingers if your device supports it. Compare your result with the cast, which includes one-, two- and three-finger tappers.',
    cases: [['dec9-quicktap', 'Play standard QuickTap']],
  },
  {
    title: '4. Skip focus outline',
    steps: 'Look at Skip when the scene opens. Use Tab to test the keyboard focus indicator.',
    language: 'bg',
    cases: [['dec9-skip-outline', 'Watch nightfall']],
  },
  {
    title: '5. Compact Bulgarian Skip',
    steps:
      'Look at the center dock control during the Illusionist’s night. Compare its size and position with the other dock icons.',
    language: 'bg',
    cases: [['dec9-dock', 'Open the night dock']],
  },
  {
    title: '6. Bulgarian QuickTap Seasons',
    steps:
      'Start the challenge and check that ТАП stays centered inside the circle as the season changes.',
    language: 'bg',
    cases: [['dec9-tap-label', 'Play QuickTap Seasons']],
  },
  {
    title: '7. Night Shield purchase window',
    steps:
      'Both cases start with 55,350 Eyeros. Buy once after the banishment and check the balance and active shield. Before the banishment, read the timing message.',
    language: 'bg',
    cases: [
      ['dec9-shield-open', 'Shop after banishment'],
      ['dec9-shield-closed', 'Shop before banishment'],
    ],
  },
  {
    title: '8. Betrayer walk of shame',
    steps:
      'Watch Nico’s banishment through the end. His name and caption should disappear with the departure.',
    language: 'bg',
    cases: [['dec9-departure', 'Watch Nico leave']],
  },
  {
    title: '9. Murder verdict controls',
    steps:
      'Let Rey’s death letter reach the portrait verdict. The verdict should offer only Continue.',
    language: 'bg',
    cases: [['dec9-death-letter', 'Open Rey’s death letter']],
  },
  {
    title: '10. Night Shield gift and question',
    steps:
      'Rune has already given you tonight’s shield. Look for his gift in Inbox and check that there is no outstanding shield question from him.',
    language: 'bg',
    cases: [['dec9-shield-inbox', 'Read Rune’s message']],
  },
  {
    title: '11. Post-vote debrief',
    steps:
      'In Inbox, open History and read Lux’s reply after Kai’s banishment. Her next vote should focus on guests still in the castle.',
    language: 'bg',
    cases: [['dec9-debrief', 'Read Lux’s debrief']],
  },
  {
    title: '12. Partial and repeat alliance founding',
    steps:
      'Invite Bea, Echo, Mimi, Noa and Remy. Check how Energy changes with the number selected. If Bea declines, the guests who agree should form the alliance. Try founding another with Ash and Dex.',
    cases: [['dec9-founder', 'Open alliance founding']],
  },
  {
    title: '13. Capitalization standings',
    steps:
      'Play through the rounds and compare the rosters. Everyone should stay in the field and the highest total score wins.',
    cases: [['dec9-capitalization', 'Play Capitalization']],
  },
  {
    title: '14. Solo Rush final bank',
    steps:
      'Inspect the finished Safety table. An immune finalist banked zero. The top final bank should be 22,400 and finish first. The live shortcut plays three short rounds.',
    cases: [
      ['dec9-solo-result', 'Open the seeded standings'],
      ['dec9-solo-live', 'Play Solo Rush'],
    ],
  },
  {
    title: '15. Bulgarian pronouns',
    steps: 'Read Rae’s breakfast follow-up. Her memory subtitle should use я.',
    language: 'bg',
    cases: [['dec9-gender', 'Read Rae’s breakfast message']],
  },
  {
    title: '16. Bigg Gates sound',
    steps:
      'Unmute the browser and game. Pick a door and seal it. Listen for door movement, a collapse, and the survival cue.',
    cases: [['dec9-gates', 'Play Bigg Gates']],
  },
  {
    title: '17. Alliance consultation by phase',
    steps:
      'Consult Gallery Circle in Social for Round Table advice. Check the same-phase limit, then try the later phase where today’s earlier consultation is already recorded.',
    cases: [
      ['dec9-consult', 'Consult before the challenge'],
      ['dec9-consult-later', 'Consult again later the same day'],
    ],
  },
  {
    title: '18. Shared Chain of Greed AI',
    steps:
      'Choose Higher at 39. The next number is 98. Watch the next guest call Lower, then follow the other guests’ guesses.',
    cases: [['dec9-shared-chain', 'Play the finale team round']],
  },
  {
    title: '19. Winner reveal controls',
    steps:
      'Watch the winner animation. Check that Skip is absent. Continue after the result is shown.',
    cases: [['dec9-finale-reveal', 'Watch Betrayers win']],
  },
  {
    title: '20. Finale results and return to Home',
    steps:
      'Review the Loyal winners, prize shares, and revealed Betrayers. Choose The End, then finish the credits and promo. Home should offer Start season.',
    language: 'bg',
    cases: [['dec9-finale-home', 'Watch Loyals win and return Home']],
  },
] as const satisfies readonly RetestCheck[]

export type Dec9RetestId = (typeof dec9RetestChecks)[number]['cases'][number][0]

const details = new Map<Dec9RetestId, RetestCheck & { label: string }>(
  dec9RetestChecks.flatMap((check) =>
    check.cases.map(([id, label]) => [id, { label, ...check }] as const)
  )
)

export function dec9RetestDetails(id: string | null) {
  return id === null ? undefined : details.get(id as Dec9RetestId)
}

export function isDec9Retest(id: string | null): id is Dec9RetestId {
  return Boolean(dec9RetestDetails(id))
}
