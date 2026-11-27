/**
 * 🚀 GALAXY DUST — MOTOR DE CACHÉ PERSISTENTE EN DISCO (CERO EGRESS REDUNDANTE)
 * Utiliza Cache Storage nativo del navegador/WebView ('galaxydust-media-cache-v1')
 * con capa de aceleración L1 en memoria RAM (Object URLs) para costo 0 de red y 0 I/O tras la primera descarga.
 */

const CACHE_NAME = 'galaxydust-media-cache-v1';
const memoryUrlCache = new Map<string, string>();
const SUPABASE_STORAGE_PUBLIC_BASE = 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web';

/**
 * 🛠️ Normalizador de URLs de Supabase Storage.
 * Asegura que cualquier ruta relativa de bucket (Tools/, Ships/, etc.) o URL mal codificada
 * se transforme en una URL pública absoluta y válida de Supabase Storage.
 */
export function normalizeStorageUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const clean = rawUrl.trim();
  if (!clean) return '';

  // 1. Si ya es una URL absoluta o recurso local de Vite/assets
  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('blob:') ||
    clean.startsWith('data:') ||
    clean.startsWith('/assets/') ||
    clean.startsWith('./assets/')
  ) {
    if (clean.includes('qldjeysusithpblfrmtq.supabase.co')) {
      return clean.replace(/ /g, '%20');
    }
    return clean;
  }

  // 2. Ruta relativa de bucket de Supabase
  const stripped = clean.replace(/^\/+/, '');

  if (stripped.startsWith('Assets%20para%20la%20Pagina%20Web/') || stripped.startsWith('Assets para la Pagina Web/')) {
    const withoutPrefix = stripped.replace(/^Assets(%20| )para(%20| )la(%20| )Pagina(%20| )Web\//, '');
    return `${SUPABASE_STORAGE_PUBLIC_BASE}/${withoutPrefix.replace(/ /g, '%20')}`;
  }

  if (stripped.startsWith('galaxy-assets/')) {
    return `https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/${stripped.replace(/ /g, '%20')}`;
  }

  return `${SUPABASE_STORAGE_PUBLIC_BASE}/${stripped.replace(/ /g, '%20')}`;
}

/**
 * Resuelve una URL remota a través de la caché persistente en disco del navegador.
 * Devuelve un Object URL local (blob:...) si ya está en caché o tras descargarlo.
 */
export async function getCachedMediaUrl(remoteUrl?: string | null): Promise<string> {
  const cleanUrl = normalizeStorageUrl(remoteUrl);
  if (!cleanUrl) return '';

  // 1. Si no es HTTP/HTTPS o ya es blob: / data:, devolver tal cual
  if (
    cleanUrl.startsWith('blob:') ||
    cleanUrl.startsWith('data:') ||
    (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://'))
  ) {
    return cleanUrl;
  }

  // 2. Comprobar memoria RAM (L1) para respuesta instantánea a 60fps (0ms)
  const existingBlob = memoryUrlCache.get(cleanUrl);
  if (existingBlob) {
    return existingBlob;
  }

  // 3. Comprobar Cache Storage nativo en disco (L2)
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

      // 4. Si no está en caché, intentar descargar con fetch CORS
      try {
        const response = await fetch(cleanUrl, { mode: 'cors' });

        // Verificación estricta: NO cachear nunca respuestas de error HTTP (4xx / 5xx)
        if (!response.ok) {
          return cleanUrl;
        }

        await cache.put(cleanUrl, response.clone());
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        memoryUrlCache.set(cleanUrl, objectUrl);
        return objectUrl;
      } catch (fetchErr) {
        // En caso de CORS o error de red, retornar la URL original para que <img> la intente cargar directamente
        console.warn('[GD_ASSET_CACHE] Fallo fetch/CORS en getCachedMediaUrl, usando URL directa:', cleanUrl, fetchErr);
        return cleanUrl;
      }
    } catch (err) {
      console.warn('[GD_ASSET_CACHE] Fallo al leer/guardar en caché persistente:', cleanUrl, err);
      return cleanUrl;
    }
  }

  return cleanUrl;
}

/**
 * Limpia la memoria RAM de Object URLs si fuera necesario
 */
export function clearMemoryUrlCache(): void {
  for (const url of memoryUrlCache.values()) {
    try {
      URL.revokeObjectURL(url);
    } catch {}
  }
  memoryUrlCache.clear();
}
