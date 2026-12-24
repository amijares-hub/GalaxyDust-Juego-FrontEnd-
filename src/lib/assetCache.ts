/**
 * 🚀 GALAXY DUST — MOTOR DE CACHÉ PERSISTENTE EN DISCO
 * Utiliza Cache Storage nativo del navegador/WebView ('galaxydust-media-cache-v1')
 * con capa de aceleración L1 en memoria RAM (Object URLs).
 */

const CACHE_NAME = 'galaxydust-media-cache-v1';
const FAILED_URL_TTL_MS = 5 * 60 * 1000;
const memoryUrlCache = new Map<string, string>();
const failedUrlExpiryMap = new Map<string, number>();
const inFlightMap = new Map<string, Promise<string>>();

const SUPABASE_STORAGE_PUBLIC_BASE =
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web';
const R2_PUBLIC_BASE =
  'https://pub-1bd09e3b60064904964a8775a482dc6d.r2.dev';

export function isInvalidAssetUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return true;
  const clean = rawUrl.trim();
  if (!clean) return true;
  const lower = clean.toLowerCase();
  return (
    lower.includes('pub-xxxx.r2.dev') ||
    lower.includes('undefined') ||
    lower.includes('[object object]')
  );
}

export function hasMediaUrlFailed(url?: string | null): boolean {
  if (!url) return false;
  const expiresAt = failedUrlExpiryMap.get(url);
  if (!expiresAt) return false;
  if (Date.now() >= expiresAt) {
    failedUrlExpiryMap.delete(url);
    return false;
  }
  return true;
}

export function markMediaUrlFailed(url?: string | null): void {
  if (!url || typeof url !== 'string') return;
  const clean = url.trim();
  if (clean && !clean.startsWith('data:') && !clean.startsWith('blob:')) {
    failedUrlExpiryMap.set(clean, Date.now() + FAILED_URL_TTL_MS);
  }
}

export async function purgeInvalidCacheEntries(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(CACHE_NAME);
    const requests = await cache.keys();
    await Promise.all(
      requests.map((req) => {
        const u = req.url || '';
        if (
          u.includes('pub-xxxx.r2.dev') ||
          /\/seed_licenses\/(2\.jpg|3\.jpg|4\.PNG|5\.PNG|6\.PNG|7\.(png|jpg|jpeg|webp))$/i.test(u)
        ) {
          return cache.delete(req);
        }
        return Promise.resolve(false);
      })
    );
  } catch {
    // Ignorar si Cache Storage no está disponible
  }
}

if (typeof window !== 'undefined') {
  void purgeInvalidCacheEntries();
}

const R2_NESTED_SEED_REGEX =
  /^(https:\/\/pub-1bd09e3b60064904964a8775a482dc6d\.r2\.dev\/)(seed_(?:astrobots|badges|blueprints|consumables|defenses|licenses|structures|technologies|tools))\/(?!\2\/)(.+)$/i;

export function normalizeStorageUrl(rawUrl?: string | null): string {
  if (isInvalidAssetUrl(rawUrl)) return '';
  let clean = String(rawUrl).trim();

  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('blob:') ||
    clean.startsWith('data:') ||
    clean.startsWith('/assets/') ||
    clean.startsWith('./assets/')
  ) {
    if (
      clean.includes('qldjeysusithpblfrmtq.supabase.co') ||
      clean.includes('.r2.dev')
    ) {
      clean = clean.replace(/ /g, '%20');
      clean = clean.replace(R2_NESTED_SEED_REGEX, '$1$2/$2/$3');
    }
    return clean;
  }

  const stripped = clean.replace(/^\/+/, '');

  if (stripped.startsWith('seed_')) {
    const r2Url = `${R2_PUBLIC_BASE}/${stripped.replace(/ /g, '%20')}`;
    return r2Url.replace(R2_NESTED_SEED_REGEX, '$1$2/$2/$3');
  }

  if (
    stripped.startsWith('Assets%20para%20la%20Pagina%20Web/') ||
    stripped.startsWith('Assets para la Pagina Web/')
  ) {
    const withoutPrefix = stripped.replace(
      /^Assets(%20| )para(%20| )la(%20| )Pagina(%20| )Web\//,
      ''
    );
    return `${SUPABASE_STORAGE_PUBLIC_BASE}/${withoutPrefix.replace(/ /g, '%20')}`;
  }

  if (stripped.startsWith('galaxy-assets/')) {
    return `https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/${stripped.replace(
      / /g,
      '%20'
    )}`;
  }

  return `${SUPABASE_STORAGE_PUBLIC_BASE}/${stripped.replace(/ /g, '%20')}`;
}

export async function getCachedMediaUrl(remoteUrl?: string | null): Promise<string> {
  const cleanUrl = normalizeStorageUrl(remoteUrl);
  if (!cleanUrl || hasMediaUrlFailed(cleanUrl)) return '';

  if (
    cleanUrl.startsWith('blob:') ||
    cleanUrl.startsWith('data:') ||
    (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://'))
  ) {
    return cleanUrl;
  }

  const existingBlob = memoryUrlCache.get(cleanUrl);
  if (existingBlob) {
    return existingBlob;
  }

  const existingPromise = inFlightMap.get(cleanUrl);
  if (existingPromise) {
    return existingPromise;
  }

  const fetchPromise = (async (): Promise<string> => {
    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        const cache = await window.caches.open(CACHE_NAME);
        const match = await cache.match(cleanUrl);
        if (match) {
          if (!match.ok) {
            await cache.delete(cleanUrl);
            markMediaUrlFailed(cleanUrl);
            return '';
          }
          const blob = await match.blob();
          const objectUrl = URL.createObjectURL(blob);
          memoryUrlCache.set(cleanUrl, objectUrl);
          return objectUrl;
        }

        try {
          const response = await fetch(cleanUrl, { mode: 'cors' });
          if (!response.ok) {
            markMediaUrlFailed(cleanUrl);
            return '';
          }

          await cache.put(cleanUrl, response.clone());
          const blob = await response.blob();
          const objectUrl = URL.createObjectURL(blob);
          memoryUrlCache.set(cleanUrl, objectUrl);
          return objectUrl;
        } catch {
          markMediaUrlFailed(cleanUrl);
          return '';
        }
      } catch {
        return cleanUrl;
      }
    }

    return cleanUrl;
  })().finally(() => {
    inFlightMap.delete(cleanUrl);
  });

  inFlightMap.set(cleanUrl, fetchPromise);
  return fetchPromise;
}

export function clearMemoryUrlCache(): void {
  for (const url of memoryUrlCache.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {}
  }
  memoryUrlCache.clear();
}