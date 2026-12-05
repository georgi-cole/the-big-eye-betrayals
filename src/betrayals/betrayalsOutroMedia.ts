import { Capacitor, registerPlugin } from '@capacitor/core'

export const outroClips = {
  credits: { file: 'betrayals-credits.mp4', label: 'Season credits' },
  promo: { file: 'kolequant-promo.mp4', label: 'Kolequant Games promo' },
} as const

export const nativeOutro = registerPlugin<{
  play(options: { clip: keyof typeof outroClips; volume: number }): Promise<void>
  stop(): Promise<void>
}>('BetrayalsOutro')

export const hasNativeOutro = () =>
  Capacitor.getPlatform() === 'ios' && Capacitor.isPluginAvailable('BetrayalsOutro')

let preparedCredits: Promise<Blob> | undefined

export const outroSource = (file: string) =>
  import.meta.env.BASE_URL + 'assets/betrayals/outro/' + file

async function fetchClip(source: string, signal?: AbortSignal) {
  const response = await fetch(source, { signal })
  if (!response.ok) throw new Error('Outro clip unavailable')
  const bytes = await response.blob()
  if (!bytes.size) throw new Error('Outro clip is empty')
  return bytes
}

export function prepareBetrayalsCredits() {
  if (Capacitor.getPlatform() !== 'ios' || hasNativeOutro() || preparedCredits) return
  const request = fetchClip(outroSource(outroClips.credits.file))
  preparedCredits = request
  void request.catch(() => {
    if (preparedCredits === request) preparedCredits = undefined
  })
}

export async function loadBetrayalsOutro(
  source: string,
  signal: AbortSignal,
  usePreparedCredits: boolean
) {
  const cached = usePreparedCredits ? preparedCredits : undefined
  const read = () => fetchClip(source, signal)
  const bytes = await (cached?.catch(read) ?? read())
  if (!signal.aborted && cached === preparedCredits) preparedCredits = undefined
  return bytes
}
