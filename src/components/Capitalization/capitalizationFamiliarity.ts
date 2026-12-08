import type { CapitalizationCountry } from './capitalizationData'

export type CapitalFamiliarity = 'very-high' | 'high' | 'medium' | 'low' | 'very-low'

// Broad tuning bands informed by JetPunk's World Capitals Quiz answer stats.
// Quiz takers are self-selected. These bands describe game recall, not population knowledge.
// https://www.jetpunk.com/quizzes/name-world-capitals/stats
const familiarityGroups: Record<Exclude<CapitalFamiliarity, 'low'>, string> = {
  'very-high': 'FR GB IT DE ES RU US GR IE VA JP',
  high: 'NL PT NO BE AT UA MX CN DK MC HU IN PL FI CZ SE BR KR LU CA BG CH SM AU IS AR EG IL HR TH SG RO TR BY AL',
  medium:
    'ID PE CU IR KP LV AE IQ AF BA PH PA ZA CL CO EE NZ CR SK MY KW AZ QA SY SI MT LT DZ LB VE UY KE MK TN LI NP SV GT EC GE CY JO MD HT MA KZ ME RS BD PK VN JM MN BO YE OM PS',
  'very-low':
    'MZ BJ CV WS ML GN TZ NE MU CF KN VU CI GM TV MW KM LS SZ MR NR BI SB TO KI MH PW FM ZM TG LC BW RW GA LR TD DM ER',
}

const familiarityByCode = new Map(
  Object.entries(familiarityGroups).flatMap(([band, codes]) =>
    codes.split(' ').map((code) => [code, band as CapitalFamiliarity] as const)
  )
)

export function capitalFamiliarity(
  country: Pick<CapitalizationCountry, 'flag'>
): CapitalFamiliarity {
  const code = [...country.flag]
    .map((letter) => String.fromCodePoint(letter.codePointAt(0)! - 127397))
    .join('')
  return familiarityByCode.get(code) ?? 'low'
}

export const CAPITAL_RECALL_CHANCE: Readonly<Record<CapitalFamiliarity, number>> = {
  'very-high': 0.96,
  high: 0.74,
  medium: 0.43,
  low: 0.22,
  'very-low': 0.08,
}
