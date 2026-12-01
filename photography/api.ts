import { apiPath } from './photos'

export async function requestPhotos<T>(path: string, options?: RequestInit, managed = false): Promise<T> {
  const response = await fetch(`${apiPath}${path}`, { ...options, redirect: managed ? 'manual' : 'follow' })
  if (managed && (response.type === 'opaqueredirect' || response.status === 401 || response.status === 403)) {
    throw new Error('Curator access is required. Reload this page to sign in again.')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: string } | null
    throw new Error(data?.error ?? 'The photo archive is temporarily unavailable.')
  }
  return (response.json() as Promise<T>).catch((error: unknown) => {
    if (!(error instanceof SyntaxError)) throw error
    throw new Error(import.meta.env.DEV
      ? 'The photo API returned an unexpected response. Open the API-backed local preview.'
      : 'The photo archive is temporarily unavailable.')
  })
}
