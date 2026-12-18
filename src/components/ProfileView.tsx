import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ChevronLeft,
  Pencil,
  Shield,
  X,
  Check,
  Trophy,
  Swords,
  Coins,
  BarChart3,
  RefreshCw,
  LogOut,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { usePlayerProfile } from '../hooks/usePlayerProfile';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { CachedImage } from './CachedImage';
import { normalizeStorageUrl } from '../lib/assetCache';

interface ProfileViewProps {
  onBack?: () => void;
  triggerNotification?: (text: string, e?: any) => void;
  onProfileUpdate?: (updatedFields: {
    avatar_url?: string;
    badge_name?: string;
    badge_image?: string;
  }) => void;
}

const SAFE_FALLBACK_AVATAR =
  'https://images.unsplash.com/photo-1566492031773-4f4e44671857?q=80&w=200&auto=format&fit=crop';

const resolveAvatarUrl = (rawUrl?: string): string => {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.trim() === '') {
    return SAFE_FALLBACK_AVATAR;
  }
  const clean = rawUrl.trim();
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return normalizeStorageUrl(clean);
  }
  return normalizeStorageUrl(
    `https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/galaxy-assets/${clean.replace(
      /^\/+/,
      ''
    )}`
  );
};

const GAME_AVATARS = [
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/1.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/2.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/3.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/4.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/5.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/6.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/7.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/8.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/9.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/10.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/11.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/12.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/13.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/14.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/15.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/17.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/18.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/19.png',
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/20.png',
];

const GAME_BADGES = [
  {
    id: 'badge_1',
    name: 'INSIGNIA TÁCTICA ALPHA',
    subtitle: 'COMANDO DE FLOTA // SECTOR PRIMARIO',
    image:
      'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Background%20(Ambientes%20)/20.jpg',
  },
  {
    id: 'badge_2',
    name: 'INSIGNIA TÁCTICA BETA',
    subtitle: 'RECONOCIMIENTO PROFUNDO // RED GC',
    image:
      'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Background%20(Ambientes%20)/21.jpg',
  },
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  onBack,
  triggerNotification,
  onProfileUpdate,
}) => {
  const { t } = useTranslation();
  const { playSfx } = useAudioEngine();
  const { profile: hookProfile } = usePlayerProfile();

  const [activeSubTab, setActiveSubTab] = useState<0 | 1 | 2 | 3>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [isSavingPref, setIsSavingPref] = useState<boolean>(false);

  const [showAvatarModal, setShowAvatarModal] = useState<boolean>(false);
  const [showBadgeModal, setShowBadgeModal] = useState<boolean>(false);

  const [tempSelectedAvatar, setTempSelectedAvatar] = useState<string | null>(null);
  const [tempSelectedBadge, setTempSelectedBadge] = useState<{
    name: string;
    image: string;
  } | null>(null);

  const [memberSince, setMemberSince] = useState<string>('12/2026');
  const [verified, setVerified] = useState<boolean>(true);

  const [profileData, setProfileData] = useState<any>({
    username: 'COMANDANTE',
    avatar_url: GAME_AVATARS[0],
    level: 1,
    ep: 0,
    max_ep: 1000,
    power_score: 0,
    metal: 0,
    crystal: 0,
    deuterium: 0,
    dark_matter: 0,
    gd_coin: 0,
    quantum_credit: 0,
    phantom_coin: 0,
    badge_name: GAME_BADGES[0].name,
    badge_image: GAME_BADGES[0].image,
  });

  const [expeditionStats, setExpeditionStats] = useState({
    completed: 0,
    active: 0,
  });

  const [assetCounts, setAssetCounts] = useState({
    ships: 0,
    tools: 0,
    fleets: 0,
    discoveredStars: 0,
  });

  useEffect(() => {
    if (!hookProfile) return;

    const realAvatar = resolveAvatarUrl(
      hookProfile.avatar_url || hookProfile.avatar || GAME_AVATARS[0]
    );
    const realBadgeName = hookProfile.badge_name || GAME_BADGES[0].name;
    const realBadgeImage = hookProfile.badge_image || GAME_BADGES[0].image;
    const authoritativeGd = Number(hookProfile.gd_coin ?? hookProfile.gd_balance ?? 0);

    setProfileData({
      username: hookProfile.username || hookProfile.display_name || 'PILOTO IMPERIAL',
      avatar_url: realAvatar,
      level: Number(hookProfile.level || 1),
      ep: Number(hookProfile.exp_points || hookProfile.ep || 0),
      max_ep: Number(hookProfile.level || 1) * 1000,
      power_score: Number(hookProfile.power_score || 0),
      metal: Number(hookProfile.metal || 0),
      crystal: Number(hookProfile.crystal || 0),
      deuterium: Number(hookProfile.deuterium || 0),
      dark_matter: Number(hookProfile.dark_matter || 0),
      gd_coin: authoritativeGd,
      quantum_credit: Number(hookProfile.quantum_credit || 0),
      phantom_coin: Number(hookProfile.phantom_coin || 0),
      badge_name: realBadgeName,
      badge_image: realBadgeImage,
    });
  }, [hookProfile]);

  const fetchRealUserData = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const userId = user.id;

      if (user.created_at) {
        const dt = new Date(user.created_at);
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        setMemberSince(`${mm}/${dt.getFullYear()}`);
      }

      const [
        { count: completedCount },
        { count: activeCount },
        { count: shipsCount },
        { count: toolsCount },
        { count: fleetsCount },
        { count: starsCount },
        { data: profileRow },
      ] = await Promise.all([
        supabase
          .from('expedition_history')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId),
        supabase
          .from('active_expeditions')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .neq('status', 'CLAIMED'),
        supabase
          .from('user_ships')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId),
        supabase
          .from('user_tools')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId),
        supabase
          .from('fleets')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId),
        supabase
          .from('user_discovered_stars')
          .select('star_id', { count: 'exact', head: true })
          .eq('discoverer_id', userId),
        supabase.from('user_profiles').select('*').eq('id', userId).maybeSingle(),
      ]);

      setExpeditionStats({
        completed: completedCount || 0,
        active: activeCount || 0,
      });
      setAssetCounts({
        ships: shipsCount || 0,
        tools: toolsCount || 0,
        fleets: fleetsCount || 0,
        discoveredStars: starsCount || 0,
      });

      if (profileRow) {
        setVerified(profileRow.verified !== false);
        setProfileData((prev: any) => ({
          ...prev,
          username: profileRow.username || profileRow.display_name || prev.username,
          avatar_url: resolveAvatarUrl(profileRow.avatar_url || prev.avatar_url),
          level: Number(profileRow.level ?? prev.level ?? 1),
          ep: Number(profileRow.exp_points ?? profileRow.ep ?? prev.ep ?? 0),
          max_ep: Number(profileRow.level ?? prev.level ?? 1) * 1000,
          power_score: Number(profileRow.power_score ?? prev.power_score ?? 0),
          metal: Number(profileRow.metal ?? prev.metal ?? 0),
          crystal: Number(profileRow.crystal ?? prev.crystal ?? 0),
          deuterium: Number(profileRow.deuterium ?? prev.deuterium ?? 0),
          dark_matter: Number(profileRow.dark_matter ?? prev.dark_matter ?? 0),
          gd_coin: Number(profileRow.gd_coin ?? profileRow.gd_balance ?? prev.gd_coin ?? 0),
          quantum_credit: Number(profileRow.quantum_credit ?? prev.quantum_credit ?? 0),
          phantom_coin: Number(profileRow.phantom_coin ?? prev.phantom_coin ?? 0),
          badge_name: profileRow.badge_name || prev.badge_name,
          badge_image: profileRow.badge_image || prev.badge_image,
        }));
      }
    } catch (err) {
      console.error('Error al cargar estadísticas:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRealUserData();
  }, [fetchRealUserData]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showAvatarModal) setShowAvatarModal(false);
        else if (showBadgeModal) setShowBadgeModal(false);
        else if (onBack) {
          playSfx(440);
          onBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAvatarModal, showBadgeModal, onBack, playSfx]);

  const avatarCatalog = useMemo(() => {
    const current = resolveAvatarUrl(profileData.avatar_url || GAME_AVATARS[0]);
    const resolvedList = GAME_AVATARS.map((u) => resolveAvatarUrl(u));
    return current !== SAFE_FALLBACK_AVATAR && !resolvedList.includes(current)
      ? [current, ...resolvedList]
      : resolvedList;
  }, [profileData.avatar_url]);

  const handleOpenAvatarModal = () => {
    playSfx(660);
    setTempSelectedAvatar(resolveAvatarUrl(profileData.avatar_url || GAME_AVATARS[0]));
    setShowAvatarModal(true);
  };

  const handleOpenBadgeModal = () => {
    playSfx(660);
    setTempSelectedBadge({
      name: profileData.badge_name || GAME_BADGES[0].name,
      image: profileData.badge_image || GAME_BADGES[0].image,
    });
    setShowBadgeModal(true);
  };

  const handleConfirmAvatar = async () => {
    if (!tempSelectedAvatar || isSavingPref) return;
    setIsSavingPref(true);
    playSfx(1200);

    const validAvatar = resolveAvatarUrl(tempSelectedAvatar);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sesión no autenticada.');

      const { data, error } = await supabase.rpc('update_user_profile_customization_secure', {
        p_avatar_url: validAvatar,
      });
      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(data.error || data.message || 'No se pudo actualizar el avatar.');
      }

      try {
        localStorage.setItem(`user_avatar_${user.id}`, validAvatar);
      } catch {}

      setProfileData((prev: any) => ({ ...prev, avatar_url: validAvatar }));
      setShowAvatarModal(false);
      onProfileUpdate?.({ avatar_url: validAvatar });

      window.dispatchEvent(
        new CustomEvent('profile_updated', {
          detail: { avatar_url: validAvatar },
        })
      );
      window.dispatchEvent(new CustomEvent('gd_refresh_profile'));

      triggerNotification?.('✅ AVATAR GUARDADO CORRECTAMENTE EN LA RED');
    } catch (err: any) {
      console.error('Error al actualizar avatar:', err);
      playSfx(300);
      triggerNotification?.(`⛔ ERROR AL GUARDAR AVATAR: ${err.message}`);
    } finally {
      setIsSavingPref(false);
    }
  };

  const handleConfirmBadge = async () => {
    if (!tempSelectedBadge || isSavingPref) return;
    setIsSavingPref(true);
    playSfx(1200);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Sesión no autenticada.');

      const { data, error } = await supabase.rpc('update_user_profile_customization_secure', {
        p_badge_name: tempSelectedBadge.name,
        p_badge_image: tempSelectedBadge.image,
      });
      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(data.error || data.message || 'No se pudo actualizar la insignia.');
      }

      try {
        localStorage.setItem(`user_badge_name_${user.id}`, tempSelectedBadge.name);
        localStorage.setItem(`user_badge_image_${user.id}`, tempSelectedBadge.image);
      } catch {}

      setProfileData((prev: any) => ({
        ...prev,
        badge_name: tempSelectedBadge.name,
        badge_image: tempSelectedBadge.image,
      }));
      setShowBadgeModal(false);
      onProfileUpdate?.({
        badge_name: tempSelectedBadge.name,
        badge_image: tempSelectedBadge.image,
      });

      window.dispatchEvent(
        new CustomEvent('profile_updated', {
          detail: {
            badge_name: tempSelectedBadge.name,
            badge_image: tempSelectedBadge.image,
          },
        })
      );
      window.dispatchEvent(new CustomEvent('gd_refresh_profile'));

      triggerNotification?.(`✅ INSIGNIA GUARDADA: ${tempSelectedBadge.name}`);
    } catch (err: any) {
      console.error('Error al actualizar insignia:', err);
      playSfx(300);
      triggerNotification?.(`⛔ ERROR AL GUARDAR INSIGNIA: ${err.message}`);
    } finally {
      setIsSavingPref(false);
    }
  };

  const handleLogout = async () => {
    playSfx(440);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.id) {
        localStorage.removeItem(`user_avatar_${user.id}`);
        localStorage.removeItem(`user_badge_name_${user.id}`);
        localStorage.removeItem(`user_badge_image_${user.id}`);
      }
      localStorage.removeItem('user_avatar');
    } catch {}
    await supabase.auth.signOut();
    window.location.replace('/');
  };

  const epPercentage = Math.min(
    100,
    Math.max(0, (profileData.ep / (profileData.max_ep || 1000)) * 100)
  );

  const activeBadge = useMemo(
    () =>
      GAME_BADGES.find((b) => b.name === profileData.badge_name) || {
        id: 'custom',
        name: profileData.badge_name || GAME_BADGES[0].name,
        subtitle: 'INSIGNIA DE COMANDO ACTIVA',
        image: profileData.badge_image || GAME_BADGES[0].image,
      },
    [profileData.badge_name, profileData.badge_image]
  );

  const realAchievements = [
    {
      title: 'BAUTISMO DE VUELO',
      desc: 'Completar la primera expedición táctica',
      done: expeditionStats.completed > 0,
    },
    {
      title: 'COMANDANTE DE FLOTA',
      desc: 'Poseer al menos 5 naves en el hangar',
      done: assetCounts.ships >= 5,
    },
    {
      title: 'CARTÓGRAFO ESTELAR',
      desc: 'Descubrir al menos 1 nuevo sector/estrella',
      done: assetCounts.discoveredStars > 0,
    },
    {
      title: 'MINERO IMPERIAL',
      desc: 'Extraer más de 10,000 unidades de Metal',
      done: profileData.metal >= 10000,
    },
    {
      title: 'PODER ABRUMADOR',
      desc: 'Superar los 100,000 puntos de Poder Total',
      done: profileData.power_score >= 100000,
    },
  ];

  return (
    <div className="w-full h-full max-h-full overflow-y-auto custom-scrollbar p-3 sm:p-5 font-mono text-cyan-50 select-none">
      <div className="w-full max-w-5xl mx-auto flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                type="button"
                aria-label="Volver"
                onClick={() => {
                  playSfx(440);
                  onBack();
                }}
                className="w-9 h-9 rounded-full border-2 border-cyan-400 bg-cyan-500/10 hover:bg-cyan-400 hover:text-[#04080e] text-cyan-300 flex items-center justify-center cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            <h1 className="text-base sm:text-xl font-black tracking-[0.12em] uppercase text-white drop-shadow-[0_0_14px_rgba(0,242,255,0.45)]">
              {t('profile.title', 'Perfil de comando imperial')}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playSfx(660);
                fetchRealUserData();
              }}
              className="p-2 rounded border border-cyan-500/40 bg-[#05101c] hover:border-cyan-300 text-cyan-300 cursor-pointer"
              title="Sincronizar perfil"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 rounded bg-red-950/70 hover:bg-red-900/90 border border-red-500/60 hover:border-red-400 text-red-300 text-[9px] font-black uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-red-400" />
              <span>{t('profile.logout', 'Cerrar sesión')}</span>
            </button>
          </div>
        </div>

        <div
          style={{
            clipPath:
              'polygon(22px 0,100% 0,100% calc(100% - 22px),calc(100% - 22px) 100%,0 100%,0 22px)',
          }}
          className="grid grid-cols-1 lg:grid-cols-[auto_1fr_minmax(260px,340px)] gap-5 items-center p-5 border border-cyan-400/75 bg-gradient-to-r from-cyan-500/10 via-[#04111f]/95 to-[#030a14]/95 shadow-[0_0_40px_rgba(0,242,255,0.2)]"
        >
          <button
            type="button"
            onClick={handleOpenAvatarModal}
            className="relative group mx-auto lg:mx-0 cursor-pointer"
            title="Cambiar avatar"
          >
            <div
              style={{
                clipPath:
                  'polygon(50% 0,100% 22%,100% 78%,50% 100%,0 78%,0 22%)',
              }}
              className="w-32 h-36 bg-[#061c2e] border-2 border-cyan-400 p-1.5 flex items-center justify-center overflow-hidden shadow-[0_0_24px_rgba(0,242,255,0.35)]"
            >
              <CachedImage
                src={resolveAvatarUrl(profileData.avatar_url)}
                fallbackSrc={SAFE_FALLBACK_AVATAR}
                alt={profileData.username}
                className="w-full h-full object-contain group-hover:scale-105 transition-transform"
              />
            </div>
            <span className="absolute -right-1 bottom-1.5 w-8 h-8 rounded-full bg-cyan-400 text-[#04080e] flex items-center justify-center shadow-[0_0_14px_#00f2ff]">
              <Pencil className="w-3.5 h-3.5" />
            </span>
          </button>

          <div className="space-y-2 text-left">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl sm:text-3xl font-black tracking-[0.06em] uppercase text-white">
                {profileData.username}
              </h2>
              <span className="px-2.5 py-0.5 bg-cyan-400 text-[#04080e] text-[10px] font-black uppercase">
                LVL {profileData.level}
              </span>
              <span
                className={`px-2.5 py-0.5 border text-[10px] font-black uppercase ${
                  verified
                    ? 'border-cyan-400/60 bg-cyan-950/60 text-cyan-200'
                    : 'border-rose-500/60 bg-rose-950/60 text-rose-300'
                }`}
              >
                {verified ? 'Cuenta segura' : 'Sin verificar'}
              </span>
            </div>

            <div className="text-[10px] tracking-[0.16em] text-cyan-300/70 uppercase">
              Rango: Comandante de flota · Cuenta desde {memberSince}
            </div>

            <div className="max-w-sm pt-1 space-y-1.5">
              <div className="flex justify-between text-[9px] font-bold tracking-[0.16em] text-cyan-300/75 uppercase">
                <span>{t('profile.exp', 'Experiencia de comando')}</span>
                <strong className="text-cyan-300">
                  {profileData.ep.toLocaleString()} / {profileData.max_ep.toLocaleString()} XP
                </strong>
              </div>
              <div className="h-2 bg-[#071828] border border-cyan-900/70 overflow-hidden -skew-x-12">
                <div
                  className="h-full bg-gradient-to-r from-sky-500 to-cyan-300 shadow-[0_0_12px_#00f2ff] transition-all duration-700"
                  style={{ width: `${epPercentage}%` }}
                />
              </div>
            </div>
          </div>

          <div
            className="relative min-h-[124px] border border-cyan-400/50 p-3.5 flex flex-col justify-between gap-3 overflow-hidden bg-cover bg-center"
            style={{ backgroundImage: `url('${activeBadge.image}')` }}
          >
            <div className="absolute inset-0 bg-gradient-to-r from-[#040d18]/92 via-[#041526]/75 to-[#040d18]/92" />
            <div className="relative z-10">
              <div className="text-[8px] tracking-[0.22em] text-cyan-300/80 uppercase">
                Insignia activa
              </div>
              <div className="text-sm font-black tracking-[0.06em] uppercase text-white mt-1 truncate">
                {activeBadge.name}
              </div>
              <div className="text-[8px] text-cyan-200/75 uppercase mt-0.5 truncate">
                {activeBadge.subtitle}
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenBadgeModal}
              className="relative z-10 self-end px-3.5 py-2 bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 text-[#04080e] text-[9px] font-black tracking-[0.12em] uppercase cursor-pointer"
            >
              {t('profile.change_badge', 'Cambiar insignia')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 border border-cyan-900/70 bg-[#040d18]/90">
          {[
            { idx: 0 as const, label: t('profile.tab_stats', 'Estadísticas'), icon: BarChart3 },
            { idx: 1 as const, label: t('profile.tab_pvp', 'PvP / PvE'), icon: Swords },
            { idx: 2 as const, label: t('profile.tab_economy', 'Economía'), icon: Coins },
            { idx: 3 as const, label: t('profile.tab_achievements', 'Logros'), icon: Trophy },
          ].map((tabItem) => {
            const Icon = tabItem.icon;
            const active = activeSubTab === tabItem.idx;
            return (
              <button
                key={tabItem.idx}
                type="button"
                onClick={() => {
                  playSfx(880);
                  setActiveSubTab(tabItem.idx);
                }}
                className={`py-3 px-3 border-r last:border-r-0 border-cyan-950 text-[10px] font-bold tracking-[0.18em] uppercase flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 shadow-[inset_0_-2px_#00f2ff]'
                    : 'text-cyan-300/60 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tabItem.label}</span>
              </button>
            );
          })}
        </div>

        {activeSubTab === 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="border border-cyan-900/70 border-l-[3px] border-l-cyan-400 bg-[#040f1c]/90 p-5">
              <div className="text-[9px] tracking-[0.2em] text-cyan-300/70 uppercase">
                {t('profile.stat_domination', 'Dominación activa')}
              </div>
              <div className="text-4xl font-black text-cyan-300 mt-2.5">
                {assetCounts.discoveredStars.toLocaleString()}
              </div>
              <div className="text-[9px] tracking-[0.16em] text-cyan-200/60 uppercase mt-2">
                {t('profile.stat_stars', 'Sistemas controlados')}
              </div>
            </div>

            <div className="border border-cyan-900/70 border-l-[3px] border-l-amber-400 bg-[#040f1c]/90 p-5">
              <div className="flex items-center justify-between text-[9px] tracking-[0.2em] text-cyan-300/70 uppercase">
                <span>{t('profile.stat_expeditions', 'Expediciones')}</span>
                {expeditionStats.active > 0 && (
                  <span className="px-1.5 py-0.5 border border-amber-400 text-amber-300 font-black">
                    {expeditionStats.active} {t('profile.stat_in_flight', 'EN VUELO')}
                  </span>
                )}
              </div>
              <div className="text-4xl font-black text-amber-400 mt-2.5">
                {expeditionStats.completed.toLocaleString()}
              </div>
              <div className="text-[9px] tracking-[0.16em] text-cyan-200/60 uppercase mt-2">
                {t('profile.stat_completed', 'Completadas con éxito')}
              </div>
            </div>

            <div className="border border-cyan-900/70 border-l-[3px] border-l-purple-400 bg-[#040f1c]/90 p-5">
              <div className="text-[9px] tracking-[0.2em] text-cyan-300/70 uppercase">
                {t('profile.stat_power', 'Poder total de armada')}
              </div>
              <div className="text-4xl font-black text-purple-300 mt-2.5 flex items-baseline gap-1.5">
                <span>{profileData.power_score.toLocaleString()}</span>
                <span className="text-lg text-cyan-400/70">POW</span>
              </div>
              <div className="text-[9px] tracking-[0.16em] text-cyan-200/60 uppercase mt-2">
                {assetCounts.fleets} flotas · {assetCounts.ships} naves · {assetCounts.tools} tools
              </div>
            </div>
          </div>
        )}

        {activeSubTab === 1 && (
          <div className="flex flex-col items-center justify-center p-10 bg-[#040f1c]/90 rounded-xl border border-rose-900/60 relative overflow-hidden">
            <Lock className="w-9 h-9 text-rose-400 mb-2 opacity-85" />
            <span className="text-sm font-black text-rose-300 tracking-widest uppercase">
              MÓDULO DE COMBATE EN DESARROLLO
            </span>
            <p className="text-[9.5px] text-cyan-200/65 mt-2 text-center uppercase max-w-md leading-relaxed">
              El registro de operaciones PvP y simulaciones PvE se encuentra bajo restricciones de
              nivel Beta.
            </p>
          </div>
        )}

        {activeSubTab === 2 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="border border-cyan-900/70 bg-[#040f1c]/90 p-5 space-y-2.5">
              <h3 className="text-xs font-black tracking-[0.14em] uppercase text-cyan-300 border-b border-cyan-950 pb-1.5">
                Reserva de recursos básicos
              </h3>
              <div className="flex justify-between text-[10px] p-2 bg-black/50 rounded border border-cyan-950">
                <span className="text-cyan-200/70 uppercase">Metal</span>
                <strong className="text-amber-300">{profileData.metal.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-[10px] p-2 bg-black/50 rounded border border-cyan-950">
                <span className="text-cyan-200/70 uppercase">Cristal</span>
                <strong className="text-purple-300">{profileData.crystal.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-[10px] p-2 bg-black/50 rounded border border-cyan-950">
                <span className="text-cyan-200/70 uppercase">Deuterio</span>
                <strong className="text-sky-300">{profileData.deuterium.toLocaleString()}</strong>
              </div>
            </div>

            <div className="border border-cyan-900/70 bg-[#040f1c]/90 p-5 space-y-2.5">
              <h3 className="text-xs font-black tracking-[0.14em] uppercase text-amber-300 border-b border-cyan-950 pb-1.5">
                Saldo de monedas
              </h3>
              <div className="flex justify-between text-[10px] p-2 bg-black/50 rounded border border-cyan-950">
                <span className="text-cyan-200/70 uppercase">GD Coin</span>
                <strong className="text-amber-300">{profileData.gd_coin.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-[10px] p-2 bg-black/50 rounded border border-cyan-950">
                <span className="text-cyan-200/70 uppercase">Quantum Credit</span>
                <strong className="text-cyan-300">
                  {profileData.quantum_credit.toLocaleString()}
                </strong>
              </div>
              <div className="flex justify-between text-[10px] p-2 bg-black/50 rounded border border-cyan-950">
                <span className="text-cyan-200/70 uppercase">Phantom Coin</span>
                <strong className="text-purple-300">
                  {profileData.phantom_coin.toLocaleString()}
                </strong>
              </div>
            </div>
          </div>
        )}

        {activeSubTab === 3 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {realAchievements.map((ach, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-xl border flex items-center justify-between text-left ${
                  ach.done
                    ? 'bg-cyan-950/40 border-cyan-400/60'
                    : 'bg-black/60 border-cyan-950 opacity-55'
                }`}
              >
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-black text-white uppercase flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    {ach.title}
                  </span>
                  <span className="text-[8.5px] text-cyan-200/65">{ach.desc}</span>
                </div>
                {ach.done ? (
                  <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-cyan-500/40 shrink-0" />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {showAvatarModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAvatarModal(false);
          }}
          className="fixed inset-0 z-[120] bg-[#020810]/88 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg max-h-[85dvh] overflow-y-auto border-2 border-cyan-400 bg-gradient-to-b from-[#06192c] to-[#030b14] shadow-[0_0_60px_rgba(0,242,255,0.35)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-cyan-900/70 pb-2.5">
              <h3 className="text-sm font-black tracking-[0.1em] uppercase text-cyan-300">
                Seleccionar avatar imperial ({avatarCatalog.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowAvatarModal(false)}
                className="w-7 h-7 border border-cyan-900 hover:border-cyan-400 text-cyan-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-[10px] tracking-[0.08em] text-cyan-200/70 uppercase">
              Toca una opción para seleccionarla y luego presiona “Confirmar cambio”.
            </p>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 max-h-[320px] overflow-y-auto pr-1 custom-scrollbar">
              {avatarCatalog.map((url, idx) => {
                const selected = tempSelectedAvatar === url;
                return (
                  <button
                    key={`${url}-${idx}`}
                    type="button"
                    onClick={() => {
                      playSfx(660);
                      setTempSelectedAvatar(url);
                    }}
                    className={`relative aspect-square border bg-[#041220] p-1 flex items-center justify-center cursor-pointer ${
                      selected
                        ? 'border-2 border-cyan-300 shadow-[0_0_18px_rgba(0,242,255,0.55)]'
                        : 'border-cyan-950 hover:border-cyan-500/60 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <CachedImage
                      src={url}
                      fallbackSrc={SAFE_FALLBACK_AVATAR}
                      alt={`Avatar ${idx + 1}`}
                      className="w-full h-full object-contain"
                    />
                    {selected && (
                      <span className="absolute -right-1.5 -top-1.5 w-5 h-5 rounded-full bg-cyan-400 text-[#04080e] flex items-center justify-center">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAvatarModal(false)}
                className="px-4 py-2.5 border border-cyan-900 text-cyan-300/70 hover:text-white text-[10px] font-bold uppercase cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!tempSelectedAvatar || isSavingPref}
                onClick={handleConfirmAvatar}
                className="px-5 py-2.5 bg-gradient-to-r from-cyan-400 to-sky-500 text-[#04080e] text-[10px] font-black uppercase cursor-pointer disabled:opacity-50"
              >
                Confirmar cambio
              </button>
            </div>
          </div>
        </div>
      )}

      {showBadgeModal && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowBadgeModal(false);
          }}
          className="fixed inset-0 z-[120] bg-[#020810]/88 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg max-h-[85dvh] overflow-y-auto border-2 border-cyan-400 bg-gradient-to-b from-[#06192c] to-[#030b14] shadow-[0_0_60px_rgba(0,242,255,0.35)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-cyan-900/70 pb-2.5">
              <h3 className="text-sm font-black tracking-[0.1em] uppercase text-cyan-300 flex items-center gap-2">
                <Shield className="w-4 h-4" /> Catálogo de insignias
              </h3>
              <button
                type="button"
                onClick={() => setShowBadgeModal(false)}
                className="w-7 h-7 border border-cyan-900 hover:border-cyan-400 text-cyan-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <p className="text-[10px] tracking-[0.08em] text-cyan-200/70 uppercase">
              Toca una insignia para seleccionarla y luego presiona “Confirmar cambio”.
            </p>

            <div className="grid gap-2.5">
              {GAME_BADGES.map((b) => {
                const selected = tempSelectedBadge?.name === b.name;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      playSfx(660);
                      setTempSelectedBadge({ name: b.name, image: b.image });
                    }}
                    className={`relative h-20 px-4 border text-left flex items-center justify-between cursor-pointer overflow-hidden bg-cover bg-center ${
                      selected
                        ? 'border-2 border-cyan-300 shadow-[0_0_20px_rgba(0,242,255,0.45)]'
                        : 'border-cyan-950 hover:border-cyan-500/60 opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundImage: `url('${b.image}')` }}
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-[#040d18]/92 via-[#041526]/75 to-[#040d18]/92" />
                    <div className="relative z-10 min-w-0">
                      <div className="text-xs font-black tracking-[0.1em] uppercase text-white truncate">
                        {b.name}
                      </div>
                      <div className="text-[8.5px] text-cyan-200/75 uppercase mt-0.5 truncate">
                        {b.subtitle}
                      </div>
                    </div>
                    {selected && (
                      <span className="relative z-10 w-6 h-6 rounded-full bg-cyan-400 text-[#04080e] flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowBadgeModal(false)}
                className="px-4 py-2.5 border border-cyan-900 text-cyan-300/70 hover:text-white text-[10px] font-bold uppercase cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!tempSelectedBadge || isSavingPref}
                onClick={handleConfirmBadge}
                className="px-5 py-2.5 bg-gradient-to-r from-cyan-400 to-sky-500 text-[#04080e] text-[10px] font-black uppercase cursor-pointer disabled:opacity-50"
              >
                Confirmar cambio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileView;