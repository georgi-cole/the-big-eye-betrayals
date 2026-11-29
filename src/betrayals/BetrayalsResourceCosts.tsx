import {
  BETRAYALS_RESOURCE_ICONS as socialResourceIcons,
  BETRAYALS_RESOURCE_NAMES as socialResourceNames,
} from './socialResourcePresentation'
import type { SocialResources } from './socialResources'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'

const resources = ['energy', 'influence', 'info'] as const

export function BetrayalsResourceCosts({ cost }: { cost: SocialResources }) {
  const { t } = useBetrayalsLanguage()
  const charged = resources.filter((resource) => cost[resource] > 0)
  if (!charged.length) return null
  return (
    <span className="betrayals-resource-costs">
      {charged.map((resource) => (
        <span
          key={resource}
          role="img"
          aria-label={t('{amount} {resource}', {
            amount: cost[resource],
            resource: t(socialResourceNames[resource]),
          })}
        >
          {socialResourceIcons[resource]} {cost[resource]}
        </span>
      ))}
    </span>
  )
}
