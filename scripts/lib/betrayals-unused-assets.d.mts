export function excludeBetrayalsUnusedAssets(
  root: string,
  outputDirectory: string,
  options?: { excludeStreamedMedia?: boolean }
): Promise<{ excludedPaths: string[]; excludedBytes: number }>
