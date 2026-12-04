export const confrontationDialogue = {
  apologize: {
    label: 'Apologize',
    line: 'I went too far at the table. I’m sorry I put you in danger.',
    replies: {
      believed: 'I needed to hear that. Next time you want to put on a show, tell me first.',
      pretended: 'All right. I heard you. I’ll be watching whose name you write next time.',
      retaliates:
        'You made sure everyone was looking at me. Next time, I’ll ask them to look at you.',
    },
  },
  'claim-cover': {
    label: 'Say it was cover',
    line: 'They were watching us. I needed them to see me go against you.',
    replies: {
      believed: 'I wondered if that was it. Next time, give me a signal before you do it.',
      pretended: 'All right. I can work with that. Let’s see how you handle the next vote.',
      retaliates:
        'A question would’ve been cover. You tried to send me home. I can make a case of my own.',
    },
  },
  'offer-truce': {
    label: 'Offer a truce',
    line: 'If we keep this up, the room wins. Let’s stay off each other’s ballots.',
    replies: {
      believed: 'One vote at a time. Leave my name alone and we can get through the next one.',
      pretended: 'Sure. We can call it a truce. I’ll see what that’s worth at the table.',
      retaliates: 'You want a truce because you missed. I’ll take my chances at the table.',
    },
  },
  'call-their-bluff': {
    label: 'Say you’re coming for them',
    line: 'You read it right. If I have the votes, I’m coming for you again.',
    replies: {
      believed: 'I hear you. I’ll keep my distance and make my own decisions.',
      pretended: 'Then we understand each other. I’ll smile when we walk back in.',
      retaliates: 'Then our deal is over. I’ll give them a reason to write your name.',
    },
  },
} as const
