import { deleteImage, loadImage, saveImage } from '../utils/imageDb'
import { preloadImage } from '../utils/preload'
import { BETRAYALS_SHARE_URL } from './betrayalsShare'
import type { CastleRoleId } from './castleRoles'
import { ROLE_CINEMATIC_MEDIA } from './roleCinematicScenes'

const optionalMediaDirectory = 'assets/betrayals/role-cinematics/'
const downloadTimeoutMs = 10000
const assets = new Map<string, Promise<string>>()

async function decodable(url: string) {
  const result = await preloadImage(url)
  if (result.status !== 'loaded') throw new Error('Role cinematic image unavailable.')
  return url
}

async function blobUrl(blob: Blob) {
  const url = URL.createObjectURL(blob)
  try {
    return await decodable(url)
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

async function downloadAsset(path: string) {
  const cacheKey = 'betrayals-role-cinematic:' + path
  const cached = await loadImage(cacheKey)
  if (cached) {
    try {
      return await blobUrl(cached)
    } catch {
      await deleteImage(cacheKey)
    }
  }

  const url =
    import.meta.env.VITE_NATIVE_BUILD === 'true'
      ? new URL(path, BETRAYALS_SHARE_URL).href
      : import.meta.env.BASE_URL + path
  const controller = new AbortController()
  const deadline = window.setTimeout(() => controller.abort(), downloadTimeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit' })
    if (!response.ok) throw new Error('Role cinematic download unavailable.')
    const blob = await response.blob()
    const ready = await blobUrl(blob)
    // Storage restrictions should affect only the next visit's offline playback.
    void saveImage(cacheKey, blob).catch(() => undefined)
    return ready
  } finally {
    window.clearTimeout(deadline)
  }
}

function prepareAsset(path: string) {
  const cached = assets.get(path)
  if (cached) return cached
  const prepared = (
    path.startsWith(optionalMediaDirectory)
      ? downloadAsset(path)
      : decodable(import.meta.env.BASE_URL + path)
  ).catch((error: unknown) => {
    assets.delete(path)
    throw error
  })
  assets.set(path, prepared)
  return prepared
}

/** Download only the new artwork used by this role, and decode its existing castle assets. */
export async function prepareRoleCinematicMedia(
  roleId: CastleRoleId
): Promise<Readonly<Record<string, string>>> {
  const paths = Object.entries(ROLE_CINEMATIC_MEDIA[roleId])
  return Object.fromEntries(
    await Promise.all(paths.map(async ([name, path]) => [name, await prepareAsset(path)] as const))
  )
}
