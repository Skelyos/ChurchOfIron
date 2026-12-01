export function fetchSource(url: string): Promise<Response> {
  return fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(30000) });
}
