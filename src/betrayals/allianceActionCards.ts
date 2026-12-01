import type { CastleAllianceChange } from './allianceRecords'

export const GROUP_ALLIANCE_CHANGES = [
  'invite',
  'rename',
  'suggest-rename',
  'leave',
  'clear-coleader',
  'dissolve',
] as const satisfies readonly CastleAllianceChange[]

export const MEMBER_ALLIANCE_CHANGES = [
  'appoint',
  'transfer',
  'remove',
  'suggest-remove',
] as const satisfies readonly CastleAllianceChange[]

export const allianceActionCards = {
  invite: {
    title: 'Invite a guest',
    description: 'Your allies vote first. The guest can then accept or decline.',
    execute: 'Start vote',
    icon: '+',
  },
  rename: {
    title: 'Rename {alliance}',
    description: 'Choose the name shown to your alliance.',
    execute: 'Rename alliance',
    icon: '✎',
  },
  'suggest-rename': {
    title: 'Suggest a new name',
    description: 'Send a name idea to the alliance leader for approval.',
    execute: 'Suggest name',
    icon: '✎',
  },
  leave: {
    title: 'Leave {alliance}',
    description: 'Leave this group and keep your other commitments.',
    execute: 'Leave group',
    icon: '↗',
  },
  'clear-coleader': {
    title: 'Clear co-leader',
    description: '{name} returns to regular member status.',
    execute: 'Clear role',
    icon: '♜',
  },
  dissolve: {
    title: 'Dissolve {alliance}',
    description: 'End the group for everyone. Personal pacts stay active.',
    execute: 'Dissolve group',
    icon: '✦',
  },
  appoint: {
    title: 'Offer co-leader to {name}',
    description: '{name} must accept before taking the role.',
    execute: 'Offer role',
    icon: '♜',
  },
  transfer: {
    title: 'Offer leadership to {name}',
    description: 'If {name} accepts, you become a regular member.',
    execute: 'Offer leadership',
    icon: '♛',
  },
  remove: {
    title: 'Remove {name}',
    description: 'End {name}’s membership in this group.',
    execute: 'Remove member',
    icon: '−',
  },
  'suggest-remove': {
    title: 'Suggest removing {name}',
    description: 'Ask the alliance officers to decide whether {name} should leave.',
    execute: 'Send suggestion',
    icon: '−',
  },
} satisfies Record<
  CastleAllianceChange,
  { title: string; description: string; execute: string; icon: string }
>
