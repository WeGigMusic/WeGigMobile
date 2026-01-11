// server/services/cache.ts
export type CacheEntry<T> = { value: T; expiresAt: number };

export class TtlCache<T> {
  private map = new Map<string, CacheEntry<T>>();

  constructor(private defaultTtlMs: number) {}

  get(key: string): T | null {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number = this.defaultTtlMs) {
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  delete(key: string) {
    this.map.delete(key);
  }
}
