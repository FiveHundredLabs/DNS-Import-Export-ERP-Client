import { apiClient } from '../api/axios';

const MAX_CACHED_AVATARS = 200;

const resolvedObjectUrls = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string | null>>();
const failedKeys = new Set<string>();

/**
 * Returns true if the URL points to an authenticated ERP avatar endpoint
 * (e.g. "/users/:id/avatar?v=..." or "/api/v1/users/:id/avatar?v=...").
 */
export function isProtectedAvatarPath(src?: string | null): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  return /^(\/api\/v1)?\/users\/[0-9a-f-]{36}\/avatar(\?.*)?$/i.test(trimmed);
}

function normalizeApiAvatarPath(src: string): string {
  const trimmed = src.trim();
  return trimmed.startsWith('/api/v1/') ? trimmed.slice('/api/v1'.length) : trimmed;
}

/**
 * Synchronously returns an already-resolved Blob ObjectURL if cached.
 */
export function getCachedAvatarUrl(src?: string | null): string | null {
  if (!src) return null;
  if (!isProtectedAvatarPath(src)) return src;
  const key = normalizeApiAvatarPath(src);
  return resolvedObjectUrls.get(key) ?? null;
}

/**
 * Deduplicated, authenticated binary avatar fetcher with bounded in-memory Blob caching.
 * Multiple components rendering the same user's avatar trigger only ONE network request.
 */
export async function resolveAvatarUrl(src?: string | null): Promise<string | null> {
  if (!src || !src.trim()) return null;
  if (!isProtectedAvatarPath(src)) return src.trim();

  const key = normalizeApiAvatarPath(src);
  const existing = resolvedObjectUrls.get(key);
  if (existing) return existing;
  if (failedKeys.has(key)) return null;

  const inflight = inflightRequests.get(key);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const response = await apiClient.get<Blob>(key, {
        responseType: 'blob',
        suppressErrorToast: true,
        suppressErrorRedirect: true,
      });
      const blob = response.data;
      if (!(blob instanceof Blob) || blob.size === 0) {
        failedKeys.add(key);
        return null;
      }

      // Bounded FIFO eviction to avoid unbounded memory growth over long sessions
      if (resolvedObjectUrls.size >= MAX_CACHED_AVATARS) {
        const oldestKey = resolvedObjectUrls.keys().next().value;
        if (oldestKey) {
          const oldestUrl = resolvedObjectUrls.get(oldestKey);
          if (oldestUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
            URL.revokeObjectURL(oldestUrl);
          }
          resolvedObjectUrls.delete(oldestKey);
        }
      }

      const objectUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(blob)
          : null;
      if (!objectUrl) return null;

      resolvedObjectUrls.set(key, objectUrl);
      return objectUrl;
    } catch {
      failedKeys.add(key);
      return null;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}

/**
 * Revokes all cached Blob ObjectURLs and clears avatar caches (called on logout/cache reset).
 */
export function clearAvatarCache(): void {
  if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    for (const objectUrl of resolvedObjectUrls.values()) {
      URL.revokeObjectURL(objectUrl);
    }
  }
  resolvedObjectUrls.clear();
  inflightRequests.clear();
  failedKeys.clear();
}

export function getUserInitials(name?: string | null): string {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
