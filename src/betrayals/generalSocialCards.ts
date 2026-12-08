import type { SocialActionDefinition } from '../social/socialActions'
import type { GeneralSocialMove } from './generalSocial'

export const generalActionCards = [
  {
    id: 'group-chat',
    title: 'Group Chat',
    category: 'friendly',
    icon: '💬',
    description: 'Build rapport with two to four guests. Costs one Energy per guest.',
  },
  {
    id: 'lay-low',
    title: 'Lay Low',
    category: 'strategic',
    icon: '🌙',
    description: 'Sit out the conversation and keep your Energy for later.',
  },
  {
    id: 'explore-castle',
    title: 'Explore the Castle',
    category: 'strategic',
    icon: '🕯️',
    description: 'Listen around the castle for useful information.',
  },
  {
    id: 'eavesdrop',
    title: 'Eavesdrop',
    category: 'strategic',
    icon: '👂',
    description: 'Listen for a private conversation. You might catch a useful lead.',
  },
  {
    id: 'found-alliance',
    title: 'Found an alliance',
    category: 'alliance',
    icon: '🛡️',
    description: 'Invite at least two guests. Only those who agree join. One Energy per invite.',
  },
  {
    id: 'consult-alliance',
    title: 'Consult Alliance',
    category: 'alliance',
    icon: '💬',
    description: 'Hear where the group stands and what each ally is considering.',
  },
  {
    id: 'sway-alliance',
    title: 'Sway the vote',
    category: 'alliance',
    icon: '🗣️',
    description:
      'Make a private case to your alliance. Each ally decides how much weight to give it.',
  },
  {
    id: 'secret-meeting',
    title: 'Secret meeting',
    category: 'strategic',
    icon: '🕯️',
    description: 'Speak in daylight with the Betrayers you know.',
  },
] satisfies (Omit<SocialActionDefinition, 'baseCost'> & { id: GeneralSocialMove })[]
