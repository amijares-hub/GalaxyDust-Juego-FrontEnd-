import React, { useState, useEffect } from 'react';
import { getCachedMediaUrl, normalizeStorageUrl } from '../lib/assetCache';

export interface CachedImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  fallbackSrc?: string;
}

/**
 * 🖼️ Componente <CachedImage />
 * Resuelve imágenes remotas (Supabase Storage, CDNs, etc.) a través de Cache Storage en disco.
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
  // Inicialización síncrona con la URL normalizada para tener URL válida desde el primer frame
  const [displaySrc, setDisplaySrc] = useState<string | null>(() => {
    const initialNormalized = normalizeStorageUrl(src);
    return initialNormalized || (fallbackSrc ? normalizeStorageUrl(fallbackSrc) : null);
  });
  const [hasError, setHasError] = useState<boolean>(false);

  useEffect(() => {
    setHasError(false);
    const normalized = normalizeStorageUrl(src);

    if (!normalized) {
      setDisplaySrc(fallbackSrc ? normalizeStorageUrl(fallbackSrc) || null : null);
      return;
    }

    // Establecer la URL remota normalizada inmediatamente
    setDisplaySrc(normalized);

    let isMounted = true;
    getCachedMediaUrl(normalized).then((cachedBlob) => {
      // Si devolvió un blob o URL válida, actualizar el displaySrc
      if (isMounted && cachedBlob && cachedBlob !== normalized) {
        setDisplaySrc(cachedBlob);
      }
    }).catch(() => {
      // Si falla la caché, mantenemos la URL remota normalizada para carga nativa
    });

    return () => {
      isMounted = false;
    };
  }, [src, fallbackSrc]);

  // Si no hay ninguna URL para mostrar, no renderizamos <img src="" />
  if (!displaySrc) {
    return null;
  }

  return (
    <img
      src={displaySrc}
      loading={loading}
      decoding={decoding}
      onError={(e) => {
        setHasError(true);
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
