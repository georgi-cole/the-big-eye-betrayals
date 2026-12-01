const guestTakes = new Set(['dex', 'echo', 'ivy', 'nova'])

export function forestPerformanceFile(id: string) {
  return guestTakes.has(id) ? 'performances/' + id + '-pour.mp4' : undefined
}

export const FOREST_PERFORMANCE_POUR_MS = 1000
export const FOREST_PERFORMANCE_CUT_MS = 1460
export const FOREST_PERFORMANCE_RETURN_MS = 2070
