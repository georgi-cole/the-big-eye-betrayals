export function excludeBetrayalsUnusedAssets(
  root: string,
  outputDirectory: string,
  options?: { excludeFinaleFilm?: boolean }
): Promise<{ excludedPaths: string[]; excludedBytes: number }>
