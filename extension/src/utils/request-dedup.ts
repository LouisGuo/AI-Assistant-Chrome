const pending = new Map<string, Promise<any>>()

export function dedupRequest<T>(
  key: string,
  factory: () => Promise<T>,
  ttl = 5_000
): Promise<T> {
  const existing = pending.get(key)
  if (existing) return existing as Promise<T>

  const promise = factory().finally(() => {
    setTimeout(() => pending.delete(key), ttl)
  })
  pending.set(key, promise)
  return promise
}
