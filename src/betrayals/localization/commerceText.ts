import { IS_BETRAYALS_QA_BUILD } from '../qaBuild'
import type { useBetrayalsLanguage } from './useBetrayalsLanguage'

type Translate = ReturnType<typeof useBetrayalsLanguage>['t']

export function translateBetrayalsCommerceFeedback(text: string, t: Translate): string {
  const unlocked = text.match(/^(.+) is now unlocked\.$/)
  if (unlocked) return t('{title} is now unlocked.', { title: t(unlocked[1]) })

  const delivered = text.match(/^([\d,]+) Eyeros added to your profile\.$/)
  if (delivered) {
    const title = t('{balance} Eyeros', { balance: delivered[1] })
    return t('{title} added to your profile.', { title })
  }

  if (IS_BETRAYALS_QA_BUILD) {
    const simulated = text.match(/^QA Eyeros top-up: ([\d,]+) Eyeros added\.$/)
    if (simulated) {
      const title = t('{balance} Eyeros', { balance: simulated[1] })
      return t('QA Eyeros top-up: {title} added.', { title })
    }
  }

  return t(text)
}
