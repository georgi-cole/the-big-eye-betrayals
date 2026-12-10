const play = '.betrayals-layout--game .betrayals-dock__play:enabled'
const tv = '.betrayals-layout--game .betrayals-broadcast'
const cast = '.betrayals-layout--game .betrayals-cast'
const social = '.betrayals-layout--game [data-target="social"]:enabled'
const socialPanel = '.betrayals-social-dialog[open]'
const roleShortcut = '.betrayals-layout--game .betrayals-role-shortcut'
const inbox = '.betrayals-layout--game [data-target="incoming"]:enabled'
const conclave = '.betrayals-conclave-dialog[open]'
const conclaveAdvance = conclave + ' footer > .betrayals-ceremony-action--primary:enabled'
const conclaveChoices = conclave + ' .betrayals-gallery'
const inboxReplies = '.betrayals-incoming-dialog[open] .inbox-item__actions:has(button:enabled)'

export const betrayalsTutorialLessons = {
  loyal: {
    title: 'The Big Eye TV',
    body: 'Your private allegiance appears here first. You are a Loyal: find the Betrayers and survive to share the pot. Watch the TV for challenges, votes and announcements as the season unfolds.',
    target: tv,
  },
  betrayer: {
    title: 'The Big Eye TV',
    body: 'Your private allegiance appears here first. You are a Betrayer: keep it secret, meet your teammates in the Conclave after dark and try to reach the finale. The TV also carries the castle’s challenges, votes and announcements.',
    target: tv,
  },
  'role-details': {
    title: 'Review your role',
    body: 'Open this button whenever you want to check your allegiance and what it takes to win.',
    target: roleShortcut,
  },
  'drama-role-details': {
    title: 'Review your Castle Role',
    body: 'This button shows your allegiance. If you have a Castle Role, it also explains your power, when you can use it and how many uses remain. Castle Roles are part of Drama Mode.',
    target: roleShortcut,
  },
  'drama-settings': {
    title: 'Adjust Drama Mode',
    body: 'Open Settings and look under Next season to turn Drama Mode on or off for a future season. The choice is applied when you start that season.',
    target: '.betrayals-layout--game [data-target="settings"]',
  },
  'opening-play': {
    title: 'Move the season forward',
    body: 'Press Play when you are ready. It opens the next scene, decision or challenge. You can read the TV and check your role again before moving on.',
    target: play,
  },
  breakfast: {
    title: 'A new day in the castle',
    body: 'The TV announces what is happening. Play moves the day forward and opens the next challenge or decision.',
    target: play,
  },
  dawn: {
    title: 'Who came back?',
    body: 'Check the TV and the portraits at breakfast to see who survived the night. Then use Play to begin the next event.',
    target: play,
  },
  immunity: {
    title: 'Play for Full Immunity',
    body: 'The winner is safe at the Round Table and at night. Competing also helps grow the shared pot.',
    target: play,
  },
  'challenge-rules': {
    title: 'Read the challenge rules',
    body: 'Each challenge has its own controls and scoring. When you are ready, start the countdown here.',
    target: '.betrayals-layout--challenge .minigame-rules-btn-start:enabled',
  },
  lunch: {
    title: 'Check the Immunity result',
    body: 'The crown marks the guest with Full Immunity. Use the time after the trial to talk to other guests before the vote.',
    target: tv,
  },
  social: {
    title: 'Talk to the guests',
    body: 'Open Social to build trust, share suspicions or discuss a vote. Use Play when you are ready for the next event.',
    target: social,
  },
  'social-pact': {
    title: 'Your personal pact',
    body: 'This badge marks your agreement to look out for each other. Check in here to build trust and find out where your ally stands. Both of you still make your own decisions at the Round Table.',
    target: socialPanel + ' [data-social-pact="true"]',
  },
  'social-roster': {
    title: 'Choose someone to talk to',
    body: 'Social is where you start a private conversation. Choose a guest to see your relationship with them and the actions available to you. Their messages to you arrive in the Inbox.',
    target: socialPanel + ' [data-social-tour="roster"] .sp2-section-heading',
  },
  'social-profile': {
    title: 'Read the relationship',
    body: 'This is your private read on the guest. The badges show trust, tension and any pact you share. Use the cross to return to the guest list.',
    target: socialPanel + ' [data-social-tour="profile"]',
  },
  'social-resources': {
    title: 'Manage your resources',
    body: 'Energy returns each morning and pays for most actions. A friendly check-in can earn Influence. Hearing a suspicion or exploring the castle can earn Info.',
    target: socialPanel + ' [data-social-tour="resources"]',
  },
  'social-actions': {
    title: 'Choose and execute a move',
    body: 'Select an action to read its effect and cost. Use the categories to find ways to talk, share information or plan together, then press Execute to make your move.',
    target: socialPanel + ' .sp2-moves__heading',
  },
  'afternoon-next': {
    title: 'Move on when you are ready',
    body: 'Use Play to finish the current social window. You can also open Social or the Inbox while you have time.',
    target: play,
  },
  inbox: {
    title: 'Check your Inbox',
    body: 'Guests send you conversations, offers and questions here. Open the Inbox to see who is reaching out.',
    target: inbox,
  },
  'inbox-required': {
    title: 'A reply is required',
    body: 'Open the Inbox and answer the message marked Reply required. Once you reply or pass, you can continue.',
    target: inbox,
  },
  'inbox-reply': {
    title: 'Choose what to tell them',
    body: 'The Inbox shows the same Energy, Influence and Info balances as Social. Check the icons on a reply for its cost. If you are short, tap the reply to see how to get more or choose a free reply when one is available.',
    target: inboxReplies,
  },
  safety: {
    title: 'Play for a Night Shield',
    body: 'The best eligible scores earn Night Shields. A Night Shield can stop a night attack. Round Table votes can still send its holder home.',
    target: play,
  },
  'safety-results': {
    title: 'Check the shield results',
    body: 'Use Play to follow the results when you sit out. If the winners are hidden, you can watch an optional ad to see who earned the Night Shields.',
    target: play,
  },
  'shield-deals': {
    title: 'Time to make shield deals',
    body: 'You can discuss shields in Social before the vote. When you open the Round Table, shield handoffs close.',
    target: play,
  },
  'table-open': {
    title: 'Enter the Round Table',
    body: 'Hear what the guests have to say and decide whether to make a case before casting your vote.',
    target: play,
  },
  'table-discussion': {
    title: 'Hear the cases',
    body: 'Everyone hears the Round Table discussion. Take the floor to speak publicly, or choose Voting when you are ready to cast your ballot.',
    target: '.round-table-room[open] .round-table-room__vote',
  },
  'table-target': {
    title: 'Choose someone to banish',
    body: 'Select an eligible portrait. Guests with Full Immunity are safe from the Round Table vote.',
    target: cast,
  },
  'open-runoff': {
    title: 'The vote is tied',
    body: 'Review the count, then use Play to open another ballot among the tied guests.',
    target: play,
  },
  'runoff-target': {
    title: 'Break the tie',
    body: 'Choose among the tied targets marked in the roster. Your new ballot counts toward the runoff.',
    target: cast,
  },
  'table-confirm': {
    title: 'Cast your Round Table vote',
    body: 'Check the name you selected, then press Play to lock your vote.',
    target: play,
  },
  'table-result': {
    title: 'Reveal the vote result',
    body: 'The guest with the most votes is banished. At a regular Round Table their allegiance is revealed.',
    target: play,
  },
  cocktails: {
    title: 'Review the votes',
    body: 'Use All votes in the TV to review who voted for whom. You can talk to guests before moving on to Night.',
    target: tv,
  },
  'castle-role': {
    title: 'Use your Castle Role',
    body: 'Read the instructions for your ability. When it needs targets, choose from the eligible portraits. Play confirms your choice or skips an optional power.',
    target: tv,
  },
  'loyal-night': {
    title: 'The castle goes to sleep',
    body: 'The Conclave acts in secret. Press Play to go to sleep and find out what happened when dawn comes.',
    target: play,
  },
  'conclave-discussion': {
    title: 'Listen to your teammates',
    body: 'Hear who the other Betrayers want to target. Dark red hoods will mark the Betrayers you meet here. Continue through the discussion to open your private ballot.',
    target: conclaveAdvance + ', ' + play,
  },
  'conclave-target': {
    title: 'Choose your Night target',
    body: 'Select an eligible Loyal. Full Immunity keeps a guest off this ballot. A hidden Night Shield can still stop the attack.',
    target: conclaveChoices + ', ' + cast,
  },
  'conclave-confirm': {
    title: 'Cast your private vote',
    body: 'Check your choice and confirm. The guests at breakfast will learn the outcome of the night.',
    target: conclaveAdvance + ', ' + play,
  },
  'recruitment-confirm': {
    title: 'Send the recruitment offer',
    body: 'Check the guest you selected before you confirm. The Conclave will learn how they answer.',
    target: conclaveAdvance + ', ' + play,
  },
  'recruitment-target': {
    title: 'Choose a guest to recruit',
    body: 'Select an eligible guest and confirm the offer. Watch for the reply before planning what to do next.',
    target: conclaveChoices + ', ' + cast,
  },
  'recruitment-offer': {
    title: 'Decide in private',
    body: 'Read the terms of this offer before you answer. Accepting changes your allegiance. The offer explains what happens if you decline.',
    target: '[data-recruitment-choice="true"] .betrayals-cine__controls, ' + tv,
  },
  'open-dawn': {
    title: 'Continue to breakfast',
    body: 'Press Play to reveal who made it back to the castle this morning.',
    target: play,
  },
  'final-challenge': {
    title: 'Play the last challenge',
    body: 'This is your last chance to add to the season pot before the Dark Forest ceremony.',
    target: play,
  },
  'enter-forest': {
    title: 'Enter the Dark Forest',
    body: 'Use Play to see the choices at the final fire.',
    target: play,
  },
  'forest-decision': {
    title: 'Choose what to pour',
    body: 'Read the outcome described under each choice before you pour. The fire reveals everyone’s decisions after they have voted.',
    target:
      '.forest-cinema[open] .dark-forest__choices, .betrayals-on-air__actions[aria-label="Finale vote"]',
  },
  'forest-ballot': {
    title: 'Vote at the final banishment',
    body: 'Choose who should leave and confirm your vote. Their allegiance stays sealed until the finale result.',
    target: '.forest-cinema[open] .finale-window__ballot, ' + cast,
  },
} as const

export type BetrayalsTutorialLesson = keyof typeof betrayalsTutorialLessons
