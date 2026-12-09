import { Capacitor, registerPlugin } from '@capacitor/core'

export const BETRAYALS_SHARE_URL = 'https://georgi-cole.github.io/the-big-eye-betrayals/'

type GameShareData = Required<Pick<ShareData, 'title' | 'text' | 'url'>>

const nativeShare = registerPlugin<{
  open(data: GameShareData): Promise<{ opened: boolean }>
}>('BetrayalsShare')

export async function shareBetrayals(title: string, text: string) {
  const data = { title, text, url: BETRAYALS_SHARE_URL }
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('BetrayalsShare')) {
    try {
      const { opened } = await nativeShare.open(data)
      return opened ? 'opened' : 'cancelled'
    } catch {
      // Try the same web and clipboard paths as a browser.
    }
  }
  if (navigator.share) {
    try {
      await navigator.share(data)
      return 'opened'
    } catch (error) {
      if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') {
        return 'cancelled'
      }
    }
  }
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(data.url)
      return 'copied'
    } catch {
      // Show a selectable link when copying is denied.
    }
  }
  return 'manual'
}
