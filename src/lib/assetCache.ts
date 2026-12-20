/**
 * 🚀 GALAXY DUST — MOTOR DE CACHÉ PERSISTENTE EN DISCO
 * Utiliza Cache Storage nativo del navegador/WebView ('galaxydust-media-cache-v1')
 * con capa de aceleración L1 en memoria RAM (Object URLs).
 */

const CACHE_NAME = 'galaxydust-media-cache-v1';
const memoryUrlCache = new Map<string, string>();

const SUPABASE_STORAGE_PUBLIC_BASE =
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web';
const R2_PUBLIC_BASE =
  'https://pub-1bd09e3b60064904964a8775a482dc6d.r2.dev';

export function normalizeStorageUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const clean = rawUrl.trim();
  if (!clean) return '';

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
      return clean.replace(/ /g, '%20');
    }
    return clean;
  }

  const stripped = clean.replace(/^\/+/, '');

  if (stripped.startsWith('seed_')) {
    return `${R2_PUBLIC_BASE}/${stripped.replace(/ /g, '%20')}`;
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
  if (!cleanUrl) return '';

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

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await window.caches.open(CACHE_NAME);
      const match = await cache.match(cleanUrl);
      if (match) {
        const blob = await match.blob();
        const objectUrl = URL.createObjectURL(blob);
        memoryUrlCache.set(cleanUrl, objectUrl);
        return objectUrl;
      }

      try {
        const response = await fetch(cleanUrl, { mode: 'cors' });
        if (!response.ok) {
          return cleanUrl;
        }

        await cache.put(cleanUrl, response.clone());
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        memoryUrlCache.set(cleanUrl, objectUrl);
        return objectUrl;
      } catch {
        // Si R2 bloquea fetch CORS, devolver la URL directa para que <img> intente cargarla
        return cleanUrl;
      }
    } catch {
      return cleanUrl;
    }
  }

  return cleanUrl;
}

export function clearMemoryUrlCache(): void {
  for (const url of memoryUrlCache.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {}
  }
  memoryUrlCache.clear();
}