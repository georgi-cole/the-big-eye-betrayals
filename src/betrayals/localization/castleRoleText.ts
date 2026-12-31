import {
  CASTLE_ROLE_CATALOG,
  CHANGE_OF_HEART_CAST,
  INFLUENCE_ROLE_MAX_USES,
  MAYOR_LAST_DAY,
  MAYOR_MAX_USES,
  SECRET_BETRAYER_CAST,
  type CastleRoleId,
} from '../castleRoles'
import type { useBetrayalsLanguage } from './useBetrayalsLanguage'

export function castleRoleDescription(
  id: CastleRoleId,
  t: ReturnType<typeof useBetrayalsLanguage>['t'],
  balanced = false
) {
  if (balanced) {
    const descriptions: Partial<Record<CastleRoleId, string>> = {
      doctor:
        'Protect one guest per night, never the same guest on consecutive nights. You can shield yourself once per season.',
      extrasense:
        'Learn whether one guest holds a Castle Role and whether they recently used a power. A reading does not identify their allegiance.',
      columbus:
        'Twice per season, check three other guests and learn whether at least one is a Betrayer. Results describe the moment of each check.',
      'dark-angel': 'Choose one guest, including yourself, to ward for one night, once per season.',
      illusionist:
        'Once per season, pick two guests. Redirect the murder letter to one of them, excluding the original target. Their protection still counts.',
      kamikaze: 'Upon leaving, mark one guest for scrutiny at the next Round Table.',
      introvert:
        'On even days, listen and study the public record instead of Social. Receive 75 Info and retain voting and Inbox access.',
      fatigued: 'Play one challenge per day. Gain 2 Energy and 25 Info for taking part.',
      diva: 'After Safety each day, select one guest and privately learn whether they hold a Night Shield and who they last voted for.',
      'last-will':
        'Upon leaving, reveal one guest’s current allegiance and role. A later conversion can change what was true.',
      cursed:
        'If deliberately targeted for murder, turn only while the castle still permits conversions.',
      'change-of-heart':
        'At thirteen or fewer guests, decide whether to turn, while the castle still permits conversions.',
      'alpha-betrayer':
        'Use two decisive Conclave votes per season. Double a contested opening nomination or break a tied final ballot with your vote.',
    }
    const description = descriptions[id]
    if (description) return t(description)
  }
  switch (id) {
    case 'mayor':
      return t('Double your first ballot at up to {uses} Round Tables through Day {day}.', {
        uses: MAYOR_MAX_USES,
        day: MAYOR_LAST_DAY,
      })
    case 'alpha-betrayer':
      return t('Double your opening nomination at up to {uses} separate Conclaves.', {
        uses: INFLUENCE_ROLE_MAX_USES,
      })
    case 'politician':
      return t('Direct one other guest’s first ballot at up to {uses} separate Round Tables.', {
        uses: INFLUENCE_ROLE_MAX_USES,
      })
    case 'secret-betrayer':
      return t(
        'While hidden, choose the murder target from a sealed shortlist. Join the Conclave when {cast} guests remain.',
        { cast: SECRET_BETRAYER_CAST }
      )
    case 'change-of-heart':
      return t(
        'Receive a private offer at dawn to join the Betrayers when {cast} or fewer guests remain.',
        { cast: CHANGE_OF_HEART_CAST }
      )
    case 'diva':
      return t(
        'After Safety each day, get one private truthful answer about a guest’s current Night Shield or most recent vote.'
      )
    default:
      return t(CASTLE_ROLE_CATALOG[id].description)
  }
}
