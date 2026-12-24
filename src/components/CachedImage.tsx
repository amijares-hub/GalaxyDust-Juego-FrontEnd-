import React, { useState, useEffect } from 'react';
import {
  getCachedMediaUrl,
  hasMediaUrlFailed,
  markMediaUrlFailed,
  normalizeStorageUrl,
} from '../lib/assetCache';

export interface CachedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackSrc?: string;
}

const loggedFailedUrls = new Set<string>();

/**
 * Componente <CachedImage />
 * Resuelve imágenes remotas a través de Cache Storage en disco.
 * Normaliza rutas relativas y URLs de bucket desde el fotograma 0 evitando src="" y falsos onError.
 * Incluye loading="lazy" y decoding="async" por defecto para máximo rendimiento.
 */
export const CachedImage: React.FC<CachedImageProps> = ({
  src,
  fallbackSrc,
  loading = 'lazy',
  decoding = 'async',
  onError,
  ...props
}) => {
  const [displaySrc, setDisplaySrc] = useState<string | null>(() => {
    const initialNormalized = normalizeStorageUrl(src);
    if (!initialNormalized || hasMediaUrlFailed(initialNormalized)) {
      return fallbackSrc ? normalizeStorageUrl(fallbackSrc) : null;
    }
    return initialNormalized;
  });

  useEffect(() => {
    const normalized = normalizeStorageUrl(src);
    const resolvedFallback = fallbackSrc ? normalizeStorageUrl(fallbackSrc) || null : null;

    if (!normalized || hasMediaUrlFailed(normalized)) {
      setDisplaySrc(resolvedFallback);
      return;
    }

    if (
      normalized.startsWith('blob:') ||
      normalized.startsWith('data:') ||
      (!normalized.startsWith('http://') && !normalized.startsWith('https://'))
    ) {
      setDisplaySrc(normalized);
      return;
    }

    let isMounted = true;
    getCachedMediaUrl(normalized)
      .then((cachedBlob) => {
        if (!isMounted) return;
        if (cachedBlob) {
          setDisplaySrc(cachedBlob);
        } else if (resolvedFallback) {
          setDisplaySrc(resolvedFallback);
        }
      })
      .catch(() => {
        if (isMounted && resolvedFallback) {
          setDisplaySrc(resolvedFallback);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [src, fallbackSrc]);

  if (!displaySrc) {
    return null;
  }

  return (
    <img
      src={displaySrc}
      loading={loading}
      decoding={decoding}
      onError={(e) => {
        e.currentTarget.onerror = null;
        markMediaUrlFailed(displaySrc);
        if (import.meta.env.DEV && !loggedFailedUrls.has(displaySrc)) {
          loggedFailedUrls.add(displaySrc);
          console.warn('[CachedImage] Failed to load image, using fallback:', {
            src,
            displaySrc,
            fallbackSrc,
          });
        }
        const resolvedFallback = fallbackSrc ? normalizeStorageUrl(fallbackSrc) : null;
        if (resolvedFallback && displaySrc !== resolvedFallback) {
          setDisplaySrc(resolvedFallback);
        }
        if (onError) onError(e);
      }}
      {...props}
    />
  );
};

export default CachedImage;
