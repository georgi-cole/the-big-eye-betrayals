const consentPrefix = 'betrayals-live:ai-permission:v1:'
const consentChanged = 'betrayals-live:ai-permission-changed'

export function hasBetrayalsLiveConsent(seasonId: string): boolean {
  try {
    return sessionStorage.getItem(consentPrefix + seasonId) === 'granted'
  } catch {
    return false
  }
}

export function setBetrayalsLiveConsent(seasonId: string, allowed: boolean) {
  try {
    const key = consentPrefix + seasonId
    if (allowed) sessionStorage.setItem(key, 'granted')
    else sessionStorage.removeItem(key)
  } catch {
    // When storage is unavailable, hosted chat stays disabled.
  }
  window.dispatchEvent(new Event(consentChanged))
}

export function subscribeBetrayalsLiveConsent(onChange: () => void) {
  window.addEventListener(consentChanged, onChange)
  return () => window.removeEventListener(consentChanged, onChange)
}
