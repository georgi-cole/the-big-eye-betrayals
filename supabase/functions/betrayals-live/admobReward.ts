import { Buffer } from 'node:buffer'
import { createPublicKey, verify, type KeyObject } from 'node:crypto'
import { readBoundedJson } from './dialogue.mjs'

const keyUrl = 'https://www.gstatic.com/admob/reward/verifier-keys.json'

export function createBetrayalsAdVerifier(units: readonly string[], fetchKeys = fetch) {
  let keys = new Map<string, KeyObject>()
  let fetchedAt = 0
  let loading: Promise<void> | undefined

  async function refreshKeys() {
    const response = await fetchKeys(keyUrl, {
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) throw new Error('AdMob verification keys unavailable')
    const keyset: { keys?: unknown } | null = await readBoundedJson(response, 32_768)
    if (!Array.isArray(keyset?.keys) || keyset.keys.length > 50)
      throw new Error('Invalid AdMob key set')
    const next = new Map<string, KeyObject>()
    for (const { keyId, pem } of keyset.keys) {
      if (!Number.isSafeInteger(keyId) || typeof pem !== 'string') continue
      const key = createPublicKey(pem)
      if (key.asymmetricKeyType === 'ec') next.set(String(keyId), key)
    }
    if (!next.size) throw new Error('Missing AdMob verification keys')
    keys = next
    fetchedAt = Date.now()
  }

  return async (url: URL) => {
    // Google signs the original query bytes through the last reward field.
    const match = /^(.*)&signature=([a-zA-Z0-9_-]{1,256})&key_id=(\d{1,10})$/.exec(
      url.search.slice(1)
    )
    if (!match || match[1].length > 4096) return null
    const [, signed, signature, keyId] = match
    const params = new URLSearchParams(signed)
    if (new Set(params.keys()).size !== [...params.keys()].length) return null
    const adUnit = params.get('ad_unit') ?? ''
    const transactionId = params.get('transaction_id') ?? ''
    const customData = params.get('custom_data') ?? ''
    const verificationOnly = adUnit === '1234567890' && customData === 'verify:betrayals'
    const claim = /^live:([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/.exec(customData)?.[1]
    if (
      !verificationOnly &&
      (!claim || !units.includes(adUnit) || !/^[0-9a-f]{16,128}$/i.test(transactionId))
    )
      return null

    const age = Date.now() - fetchedAt
    if (age >= 6 * 60 * 60_000 || (!keys.has(keyId) && age >= 60_000)) {
      loading ??= refreshKeys().finally(() => {
        loading = undefined
      })
      await loading
    }
    const key = keys.get(keyId)
    if (
      !key ||
      !verify('sha256', Buffer.from(signed, 'utf8'), key, Buffer.from(signature, 'base64url'))
    )
      return null
    if (verificationOnly) return { verificationOnly: true }
    return { claim, transactionId, adUnit }
  }
}
