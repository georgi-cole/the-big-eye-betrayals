// Consent is local to this installation and version of the AI disclosure.
const profilePrefix = 'betrayals-live:profile-ai-permission:v2:'
const sessionPrefix = 'betrayals-live:session-ai-permission:v2:'
const consentChanged = 'betrayals-live:ai-permission-changed'

export type LiveConsentScope = { seasonId: string; consentProfileId?: string }
export type LiveConsentState = 'unasked' | 'granted' | 'disabled'

function consentKey(scope: LiveConsentScope) {
  return scope.consentProfileId
    ? profilePrefix + encodeURIComponent(scope.consentProfileId)
    : sessionPrefix + encodeURIComponent(scope.seasonId)
}

// A failed write must never leave a previously granted permission active in this page.
const revokedInMemory = new Set<string>()

export function getBetrayalsLiveConsent(scope: LiveConsentScope): LiveConsentState {
  const key = consentKey(scope)
  if (revokedInMemory.has(key)) return 'disabled'
  try {
    const storage = scope.consentProfileId ? localStorage : sessionStorage
    const value = storage.getItem(key)
    return value === 'granted' || value === 'disabled' ? value : 'unasked'
  } catch {
    return 'unasked'
  }
}

export function hasBetrayalsLiveConsent(scope: LiveConsentScope): boolean {
  return getBetrayalsLiveConsent(scope) === 'granted'
}

export function setBetrayalsLiveConsent(scope: LiveConsentScope, allowed: boolean) {
  const key = consentKey(scope)
  if (!allowed) revokedInMemory.add(key)
  try {
    const storage = scope.consentProfileId ? localStorage : sessionStorage
    storage.setItem(key, allowed ? 'granted' : 'disabled')
    revokedInMemory.delete(key)
  } catch {
    // Never grant permission if storage is unavailable.
  }
  window.dispatchEvent(new Event(consentChanged))
}

export function subscribeBetrayalsLiveConsent(onChange: () => void) {
  window.addEventListener(consentChanged, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(consentChanged, onChange)
    window.removeEventListener('storage', onChange)
  }
}
