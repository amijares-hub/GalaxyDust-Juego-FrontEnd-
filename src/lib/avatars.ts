import { normalizeStorageUrl } from './assetCache';

const AVATAR_BASE =
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes';

// Lista exacta verificada en Supabase Storage (16.png no existe en el bucket)
const AVATAR_IDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 20] as const;

export const GAME_AVATARS: string[] = AVATAR_IDS.map((id) => `${AVATAR_BASE}/${id}.png`);

export const DEFAULT_COMMANDER_AVATAR: string = GAME_AVATARS[0];

/**
 * Selecciona de forma determinista un avatar real del catálogo oficial a partir de un seed.
 */
export function getDefaultAvatarForSeed(seed?: string | null): string {
  const cleanSeed = (seed || '').trim();
  if (!cleanSeed) return DEFAULT_COMMANDER_AVATAR;
  let hash = 0;
  for (let i = 0; i < cleanSeed.length; i++) {
    hash = (hash * 31 + cleanSeed.charCodeAt(i)) >>> 0;
  }
  return GAME_AVATARS[hash % GAME_AVATARS.length] || DEFAULT_COMMANDER_AVATAR;
}

const isDisallowedAvatarUrl = (url: string): boolean => {
  const lower = url.toLowerCase();
  return (
    lower.includes('dicebear.com') ||
    lower.includes('ui-avatars.com') ||
    lower.includes('unsplash.com') ||
    lower.includes('mixkit') ||
    lower.includes('photo-') ||
    lower.endsWith('.svg') ||
    lower.includes('.svg?')
  );
};

/**
 * Normaliza la URL del avatar del comandante y sustituye vacíos o URLs externas/IA por un avatar real.
 */
export function resolveAvatarUrl(rawUrl?: string | null, fallbackSeed?: string | null): string {
  const fallback = getDefaultAvatarForSeed(fallbackSeed);
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  const clean = rawUrl.trim();
  if (!clean || isDisallowedAvatarUrl(clean)) return fallback;

  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return normalizeStorageUrl(clean);
  }

  if (clean.includes('/')) {
    return normalizeStorageUrl(clean);
  }

  const fileName = clean.endsWith('.png') ? clean : `${clean}.png`;
  return `${AVATAR_BASE}/${fileName}`;
}
