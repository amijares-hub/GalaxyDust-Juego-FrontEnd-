import React, { useEffect, useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Eye, Settings, X, Bell, Lock, Gift } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { ExpeditionsView } from '../components/ExpeditionsView';
import { MarketplaceView } from '../components/MarketplaceView';
import { PhantomStationView } from '../components/PhantomStationView';
import { InventoryView } from '../components/InventoryView';
import { AllianceView } from '../components/AllianceView';
import { CanView, GalaxyFrame } from '../components/CanView';
import { ProfileView } from '../components/ProfileView';
import { NotificationsView } from '../components/NotificationsView';
import { MissionView } from '../components/MissionView';
import { RankingsView } from '../components/RankingsView';
import { SettingsModal } from '../components/SettingsModal';
import { GDTutorialOverlay } from '../components/GDTutorialOverlay';
import { useTutorialStore } from '../store/useTutorialStore';
import { ChatSystem } from '../components/ChatSystem';
import { Header } from '../components/Header';
import { miningService, Block2EconomyAndTravelTelemetry } from '../services/miningService';
import { useNotifications } from '../hooks/useNotifications';
import { getCachedMediaUrl } from '../lib/assetCache';
import { CachedImage } from '../components/CachedImage';
import { MiningView } from '../components/MiningView';
import { resolveAvatarUrl } from '../lib/avatars';

const USER_PROFILES_HUD_COLUMNS =
  'id, gd_coin, quantum_credit, phantom_coin, metal, crystal, deuterium, dark_matter, avatar_url, tutorial_step, tutorial_completed';
const USER_PROFILES_MINIMAL_COLUMNS = 'id, metal, crystal, deuterium, dark_matter, avatar_url';

const ACTIVE_EXPEDITIONS_HUD_COLUMNS = 'id, user_id, sector_name, status, estimated_return_time';

let homepageProfileFallbackLevel = 0;
let homepageExpFallbackLevel = 0;

const GAME_ASSETS = {
  background:
    'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Background%20(Ambientes%20)/22.jpg',
};

interface UserProfile {
  email: string;
  name: string;
  provider: 'password' | 'google' | 'github' | 'facebook';
  registrationDate: string;
  mfaEnabled: boolean;
  verified: boolean;
  avatarUrl: string;
  assignedToken: string;
  allianceName?: string;
}

interface HomepageProps {
  user: UserProfile;
  onLogout: () => void;
}

interface SectorCard {
  id: string;
  title: string;
  description: string;
  imageSrc: string;
  targetTab?: 'inventory' | 'marketplace' | 'phantom' | 'can' | 'mission' | 'rankings';
  targetWindow?: 'expeditions' | 'mining' | 'alliance' | 'profile' | 'settings';
}

interface ToastNotification {
  id: string;
  text: string;
  timestamp: string;
}

const isValidUUID = (str?: string | null): boolean => {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(str);
};

const getNotifiedExpeditionIds = (userId: string): Set<string> => {
  try {
    const stored = localStorage.getItem(`notified_expeditions_${userId}`);
    return stored ? new Set(JSON.parse(stored)) : new Set();
  } catch {
    return new Set();
  }
};

const addNotifiedExpeditionId = (userId: string, expId: string) => {
  try {
    const stored = getNotifiedExpeditionIds(userId);
    stored.add(expId);
    localStorage.setItem(`notified_expeditions_${userId}`, JSON.stringify(Array.from(stored)));
  } catch (e) {
    console.error(e);
  }
};

export const Homepage: React.FC<HomepageProps> = ({ user, onLogout }) => {
  const { t } = useTranslation();

  const isTutorialActive = useTutorialStore((s) => s.isActive);
  const tutorialStep = useTutorialStore((s) => s.currentStep);
  const supplyClaimed = useTutorialStore((s) => s.supplyClaimed);

  const cards: SectorCard[] = useMemo(
    () => [
      {
        id: 'expedition',
        title: t('hub.expedition_title', 'EXPEDICIÓN'),
        description: t(
          'hub.expedition_desc',
          'Adéntrate en lo desconocido. Explora clústeres, recolecta recursos y domina sectores estelares.'
        ),
        imageSrc:
          'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Background%20(Ambientes%20)/13.jpg',
        targetWindow: 'expeditions',
      },
      {
        id: 'alliance',
        title: t('hub.alliance_title', 'ALIANZA'),
        description: t(
          'hub.alliance_desc',
          'Coordina tu flota, expande tu dominio y forja imperios galácticos.'
        ),
        imageSrc:
          'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Background%20(Ambientes%20)/Alliance%20depot.jpg',
        targetWindow: 'alliance',
      },
      {
        id: 'market',
        title: t('hub.market_title', 'MERCADO'),
        description: t(
          'hub.market_desc',
          'Comercia cargamentos, aceleradores y tecnología con otros comandantes.'
        ),
        imageSrc:
          'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Background%20(Ambientes%20)/17.jpg',
        targetTab: 'marketplace',
      },
      {
        id: 'phantom',
        title: t('hub.phantom_title', 'ESTACIÓN PHANTOM'),
        description: t(
          'hub.phantom_desc',
          'Intercambia cristales del vacío por planos tácticos y prototipos clasificados.'
        ),
        imageSrc:
          'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png',
        targetTab: 'phantom',
      },
    ],
    [t]
  );

  const [activeTab, setActiveTab] = useState<
    'home' | 'marketplace' | 'phantom' | 'can' | 'inventory' | 'mission' | 'rankings'
  >('home');
  const [activeWindow, setActiveWindow] = useState<
    'home' | 'expeditions' | 'mining' | 'alliance' | 'profile' | 'settings'
  >('home');

  const [showFlightsModal, setShowFlightsModal] = useState<boolean>(false);
  const [showNotificationsModal, setShowNotificationsModal] = useState<boolean>(false);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);

  const [currentAvatarUrl, setCurrentAvatarUrl] = useState<string>(user.avatarUrl || '');
  const [utcTime, setUtcTime] = useState<string>(miningService.getFormattedUtcTime());

  const { unreadCount, refresh: refreshNotifications } = useNotifications();

  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [activeFlights, setActiveFlights] = useState<any[]>([]);

  const [power, setPower] = useState(0);
  const [currencies, setCurrencies] = useState({
    gd_coin: 0,
    quantum_credit: 0,
    phantom_coin: 0,
    halloween_coin: 0,
    xmas_coin: 0,
    valentine_coin: 0,
  });
  const [resources, setResources] = useState({
    metal: 0,
    crystal: 0,
    deuterium: 0,
    dark_matter: 0,
    omniplate: 0,
    orichaltron: 0,
    lunar_fiber: 0,
    infinite_core: 0,
    primal_token: 0,
    xenoplasm: 0,
    organium: 0,
    mana: 0,
    wood: 0,
  });
  const [economyTelemetry, setEconomyTelemetry] = useState<Block2EconomyAndTravelTelemetry | null>(
    null
  );

  const lastFetchTimestampRef = useRef<number>(0);
  const [cachedBgUrl, setCachedBgUrl] = useState<string>(GAME_ASSETS.background);

  useEffect(() => {
    let isMounted = true;
    getCachedMediaUrl(GAME_ASSETS.background).then((url) => {
      if (isMounted && url) setCachedBgUrl(url);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const readyFlightsCount = useMemo(() => {
    const nowMs = Date.now();
    return activeFlights.filter((exp) => new Date(exp.estimated_return_time).getTime() <= nowMs)
      .length;
  }, [activeFlights, utcTime]);

  const currentUserIdRef = useRef<string | null>(null);
  const refreshNotificationsRef = useRef(refreshNotifications);
  refreshNotificationsRef.current = refreshNotifications;

  useEffect(() => {
    const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000;
    let lastActivityTimestamp = Date.now();

    const recordUserActivity = () => {
      lastActivityTimestamp = Date.now();
    };

    const monitoredEvents = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    monitoredEvents.forEach((evt) => {
      window.addEventListener(evt, recordUserActivity, { passive: true });
    });

    const verifyActivityTimeout = async () => {
      if (Date.now() - lastActivityTimestamp >= INACTIVITY_TIMEOUT_MS) {
        try {
          await supabase.auth.signOut();
        } catch (err) {
          console.error('Error al cerrar sesión:', err);
        }
        onLogout();
      }
    };

    const inactivityInterval = setInterval(verifyActivityTimeout, 30000);

    const handleTabVisibility = () => {
      if (document.visibilityState === 'visible') {
        verifyActivityTimeout();
      }
    };
    document.addEventListener('visibilitychange', handleTabVisibility);

    return () => {
      monitoredEvents.forEach((evt) => {
        window.removeEventListener(evt, recordUserActivity);
      });
      clearInterval(inactivityInterval);
      document.removeEventListener('visibilitychange', handleTabVisibility);
    };
  }, [onLogout]);

  const handleTriggerNotification = async (text: string, payloadOrExpId?: any) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 5);
    const newToast: ToastNotification = {
      id,
      text,
      timestamp: new Date().toLocaleTimeString(),
    };

    setToasts((prev) => [newToast, ...prev].slice(0, 4));

    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 5500);

    const rawExpId =
      typeof payloadOrExpId === 'string'
        ? payloadOrExpId
        : payloadOrExpId && typeof payloadOrExpId === 'object'
        ? payloadOrExpId.expedition_id || payloadOrExpId.expId
        : null;

    const validExpId = isValidUUID(rawExpId) ? rawExpId : null;
    if (!validExpId) return;

    try {
      const authUserId = currentUserIdRef.current;
      if (!authUserId) return;

      const { data: existingLog } = await supabase
        .from('expedition_logs')
        .select('id')
        .eq('user_id', authUserId)
        .eq('expedition_id', validExpId)
        .maybeSingle();

      if (existingLog) return;

      const title =
        typeof payloadOrExpId === 'object' && payloadOrExpId?.title
          ? payloadOrExpId.title
          : 'COMUNICADO OFICIAL';
      const eventType =
        typeof payloadOrExpId === 'object' && (payloadOrExpId?.event_type || payloadOrExpId?.category)
          ? payloadOrExpId.event_type || payloadOrExpId.category
          : 'EXPEDITION';
      const rewardsPayload =
        typeof payloadOrExpId === 'object' && payloadOrExpId?.rewards
          ? payloadOrExpId.rewards
          : {};

      await supabase.from('expedition_logs').insert([
        {
          user_id: authUserId,
          expedition_id: validExpId,
          event_type: eventType,
          title,
          message: text,
          rewards_looted: rewardsPayload,
          is_read: false,
        },
      ]);

      refreshNotificationsRef.current?.();
    } catch (err: any) {
      console.warn('[NOTIFICATIONS] Error al persistir comunicado oficial:', err?.message || err);
    }
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  useEffect(() => {
    const timer = setInterval(() => {
      setUtcTime(miningService.getFormattedUtcTime());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!activeFlights.length) return;
    const authUserId = currentUserIdRef.current;
    if (!authUserId) return;

    const nowMs = Date.now();
    const notifiedSet = getNotifiedExpeditionIds(authUserId);

    activeFlights.forEach((exp) => {
      const returnMs = new Date(exp.estimated_return_time).getTime();
      if (nowMs >= returnMs && !notifiedSet.has(exp.id)) {
        addNotifiedExpeditionId(authUserId, exp.id);

        handleTriggerNotification(
          `🎉 ¡EXPEDICIÓN FINALIZADA! La flota ${
            exp.fleet_name || 'de expedición'
          } ha llegado a su destino (${
            exp.sector_name || 'SC'
          }). Reclama tus recompensas en Expeditions In Flight.`,
          { expId: exp.id, category: 'EXPEDITION', title: 'EXPEDICIÓN FINALIZADA' }
        );
      }
    });
  }, [utcTime, activeFlights]);

  useEffect(() => {
    let profileChannel: any;
    let logsChannel: any;
    let expeditionsChannel: any;
    let handleProfileRefresh: (() => void) | null = null;
    let handleVisibilityChange: (() => void) | null = null;
    let handleCloseFlightsModal: (() => void) | null = null;
    let lastRealtimeProfileMs = 0;
    let lastRealtimeExpMs = 0;
    let profileInFlight = false;
    let profileFailures = 0;
    let profileRetryBlockedUntil = 0;
    let isMounted = true;

    const loadUserProfile = async (userId: string) => {
      const nowMs = Date.now();
      if (profileInFlight || nowMs < profileRetryBlockedUntil) return;
      profileInFlight = true;
      try {
        const cols =
          homepageProfileFallbackLevel === 0
            ? USER_PROFILES_HUD_COLUMNS
            : USER_PROFILES_MINIMAL_COLUMNS;

        const { data: rawProfile, error: profErr } = await supabase
          .from('user_profiles')
          .select(cols)
          .eq('id', userId)
          .maybeSingle();

        let profile: any = rawProfile;

        if (profErr && homepageProfileFallbackLevel === 0) {
          homepageProfileFallbackLevel = 1;
          const { data: safeProfile, error: safeErr } = await supabase
            .from('user_profiles')
            .select(USER_PROFILES_MINIMAL_COLUMNS)
            .eq('id', userId)
            .maybeSingle();
          if (safeErr) {
            profileFailures += 1;
            profileRetryBlockedUntil =
              Date.now() + Math.min(300000, 15000 * Math.pow(2, profileFailures));
            return;
          }
          profile = safeProfile;
        } else if (profErr) {
          profileFailures += 1;
          profileRetryBlockedUntil =
            Date.now() + Math.min(300000, 15000 * Math.pow(2, profileFailures));
          return;
        }

        profileFailures = 0;
        profileRetryBlockedUntil = 0;

        if (profile && isMounted) {
        if (profile.avatar_url) {
          const validUrl = resolveAvatarUrl(profile.avatar_url);
          setCurrentAvatarUrl(validUrl);
          try {
            localStorage.setItem(`user_avatar_${userId}`, validUrl);
          } catch {}
        }
        setCurrencies({
          gd_coin: parseFloat(profile.gd_coin || 0),
          quantum_credit: parseFloat(profile.quantum_credit || 0),
          phantom_coin: parseFloat(profile.phantom_coin || 0),
          halloween_coin: parseFloat(profile.halloween_coin || 0),
          xmas_coin: parseFloat(profile.xmas_coin || 0),
          valentine_coin: parseFloat(profile.valentine_coin || 0),
        });
        setResources({
          metal: parseFloat(profile.metal || 0),
          crystal: parseFloat(profile.crystal || 0),
          deuterium: parseFloat(profile.deuterium || 0),
          dark_matter: parseFloat(profile.dark_matter || 0),
          omniplate: parseFloat(profile.omniplate || 0),
          orichaltron: parseFloat(profile.orichaltron || 0),
          lunar_fiber: parseFloat(profile.lunar_fiber || 0),
          infinite_core: parseFloat(profile.infinite_core || 0),
          primal_token: parseFloat(profile.primal_token || 0),
          xenoplasm: parseFloat(profile.xenoplasm || 0),
          organium: parseFloat(profile.organium || 0),
          mana: parseFloat(profile.mana || 0),
          wood: parseFloat(profile.wood || 0),
        });

        const hasClaimedSupplyDrop = Boolean(
          (profile.tutorial_step && profile.tutorial_step > 0) || profile.tutorial_completed
        );

        useTutorialStore
          .getState()
          .initTutorial(
            profile.tutorial_step ?? 0,
            profile.tutorial_completed ?? false,
            hasClaimedSupplyDrop
          );

        miningService
          .fetchEconomyAndTravelTelemetry(userId)
          .then((tel) => {
            if (isMounted) setEconomyTelemetry(tel);
          })
          .catch(() => {});
      }
      } finally {
        profileInFlight = false;
      }
    };

    const loadActiveExpeditions = async (userId: string) => {
      if (homepageExpFallbackLevel > 0) return;

      const { data: expData, error: expErr } = await supabase
        .from('active_expeditions')
        .select(ACTIVE_EXPEDITIONS_HUD_COLUMNS)
        .eq('user_id', userId)
        .neq('status', 'CLAIMED');

      if (!expErr && expData && isMounted) {
        setActiveFlights(expData);
        return;
      }

      if (expErr) {
        homepageExpFallbackLevel = 1;
      }
    };

    const initEngine = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const authUser = session?.user;
      if (!authUser || !isMounted) return;

      currentUserIdRef.current = authUser.id;

      const savedAvatar = localStorage.getItem(`user_avatar_${authUser.id}`);
      if (savedAvatar) {
        setCurrentAvatarUrl(savedAvatar);
      }

      await loadUserProfile(authUser.id);
      await loadActiveExpeditions(authUser.id);
      lastFetchTimestampRef.current = Date.now();

      const createSafeChannel = async (
        channelName: string,
        options: any,
        callback: () => void
      ) => {
        const existing = supabase
          .getChannels()
          .find(
            (ch) => ch.topic === channelName || ch.topic === `realtime:${channelName}`
          );
        if (existing) await supabase.removeChannel(existing);
        return supabase.channel(channelName).on('postgres_changes', options, callback).subscribe();
      };

      profileChannel = await createSafeChannel(
        `economy_hud_stream_${authUser.id}`,
        { event: 'UPDATE', schema: 'public', table: 'user_profiles', filter: `id=eq.${authUser.id}` },
        () => {
          const now = Date.now();
          if (isMounted && now - lastRealtimeProfileMs > 10000) {
            lastRealtimeProfileMs = now;
            loadUserProfile(authUser.id);
          }
        }
      );

      expeditionsChannel = await createSafeChannel(
        `active_expeditions_stream_${authUser.id}`,
        {
          event: '*',
          schema: 'public',
          table: 'active_expeditions',
          filter: `user_id=eq.${authUser.id}`,
        },
        () => {
          const now = Date.now();
          if (isMounted && now - lastRealtimeExpMs > 10000) {
            lastRealtimeExpMs = now;
            loadActiveExpeditions(authUser.id);
          }
        }
      );

      logsChannel = await createSafeChannel(
        `expedition_logs_stream_${authUser.id}`,
        {
          event: 'INSERT',
          schema: 'public',
          table: 'expedition_logs',
          filter: `user_id=eq.${authUser.id}`,
        },
        () => {
          if (isMounted) refreshNotificationsRef.current?.();
        }
      );

      handleVisibilityChange = () => {
        const now = Date.now();
        if (document.visibilityState === 'visible' && isMounted) {
          if (now - lastFetchTimestampRef.current > 60000) {
            lastFetchTimestampRef.current = now;
            loadUserProfile(authUser.id);
            loadActiveExpeditions(authUser.id);
          }
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);

      handleProfileRefresh = () => {
        if (isMounted) loadUserProfile(authUser.id);
      };
      window.addEventListener('gd_refresh_profile', handleProfileRefresh);
      window.addEventListener('gd_tutorial_step_advanced', handleProfileRefresh);

      handleCloseFlightsModal = () => setShowFlightsModal(false);
      window.addEventListener('gd_close_flights_modal', handleCloseFlightsModal);
    };

    initEngine();

    return () => {
      isMounted = false;
      if (handleProfileRefresh) {
        window.removeEventListener('gd_refresh_profile', handleProfileRefresh);
        window.removeEventListener('gd_tutorial_step_advanced', handleProfileRefresh);
      }
      if (handleCloseFlightsModal) {
        window.removeEventListener('gd_close_flights_modal', handleCloseFlightsModal);
      }
      if (handleVisibilityChange) {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (profileChannel) supabase.removeChannel(profileChannel);
      if (logsChannel) supabase.removeChannel(logsChannel);
      if (expeditionsChannel) supabase.removeChannel(expeditionsChannel);
    };
  }, []);

  return (
    <div
      className="game-viewport-lock gd-mobile-safe-shell w-full h-full bg-[#04080e] flex flex-col items-stretch overflow-hidden bg-cover bg-center bg-no-repeat bg-fixed font-sans select-none text-white relative"
      style={{ backgroundImage: `url('${cachedBgUrl}')` }}
    >
      <div className="fixed inset-0 bg-[#04080e]/60 backdrop-blur-[1px] z-0 pointer-events-none" />

      <div className="fixed top-14 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none font-mono">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 40, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.94 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="pointer-events-auto aaa-card border-cyan-400/70 rounded-xl p-3 shadow-[0_0_22px_rgba(0,242,255,0.28)] backdrop-blur-md flex items-start gap-3 relative text-left"
            >
              <div className="p-1.5 bg-cyan-950/80 border border-cyan-400/50 rounded-lg text-cyan-300 shrink-0">
                <Bell className="w-4 h-4" />
              </div>

              <div className="flex-1 pr-4">
                <div className="flex justify-between items-center mb-0.5">
                  <span className="text-[9px] font-black text-cyan-300 uppercase tracking-widest">
                    ALERTA C.A.N.
                  </span>
                  <span className="text-[7.5px] text-zinc-400 font-mono">{toast.timestamp}</span>
                </div>
                <p className="text-[9.5px] font-bold text-zinc-100 leading-tight uppercase">
                  {toast.text}
                </p>
              </div>

              <button
                onClick={() => removeToast(toast.id)}
                className="absolute top-2 right-2 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <Header
        userProfile={{
          ...user,
          username: user.name,
          avatar_url: currentAvatarUrl,
          level: 1,
          gd_coin: currencies.gd_coin,
          quantum_credit: currencies.quantum_credit,
          phantom_coin: currencies.phantom_coin,
          halloween_coin: currencies.halloween_coin,
          xmas_coin: currencies.xmas_coin,
          valentine_coin: currencies.valentine_coin,
          metal: resources.metal,
          crystal: resources.crystal,
          deuterium: resources.deuterium,
          dark_matter: resources.dark_matter,
          omniplate: resources.omniplate,
          orichaltron: resources.orichaltron,
          lunar_fiber: resources.lunar_fiber,
          infinite_core: resources.infinite_core,
          primal_token: resources.primal_token,
          xenoplasm: resources.xenoplasm,
          organium: resources.organium,
          mana: resources.mana,
          wood: resources.wood,
        }}
        utcTime={utcTime}
        activeTab={
          activeTab === 'marketplace'
            ? 'MARKET'
            : activeTab === 'phantom'
            ? 'PHANTOM'
            : activeTab === 'inventory'
            ? 'INVENTORY'
            : activeTab === 'mission'
            ? 'MISSION'
            : activeTab === 'rankings'
            ? 'RANKINGS'
            : activeTab === 'can'
            ? 'CAN'
            : activeWindow === 'expeditions'
            ? 'EXPEDITIONS'
            : 'MAIN'
        }
        onSelectTab={(tab) => {
          const normalized = String(tab || '').toUpperCase();
          if (normalized === 'MAIN' || normalized === 'HOME' || normalized === 'INICIO') {
            setActiveTab('home');
            setActiveWindow('home');
          } else if (normalized === 'CAN' || normalized === 'C.A.N.' || normalized === 'C.A.N') {
            setActiveTab('can');
            setActiveWindow('home');
          } else if (
            normalized === 'EXPEDITIONS' ||
            normalized === 'EXPEDITION' ||
            normalized === 'FLIGHTS'
          ) {
            setActiveTab('home');
            setActiveWindow('expeditions');
          } else if (normalized === 'MARKET' || normalized === 'MARKETPLACE') {
            setActiveTab('marketplace');
            setActiveWindow('home');
          } else if (normalized === 'PHANTOM' || normalized === 'PHANTOM_STATION') {
            setActiveTab('phantom');
            setActiveWindow('home');
          } else if (normalized === 'INVENTORY' || normalized === 'INVENTARIO') {
            setActiveTab('inventory');
            setActiveWindow('home');
          } else if (
            normalized === 'MISSION' ||
            normalized === 'MISSIONS' ||
            normalized === 'MISION' ||
            normalized === 'MISIONES'
          ) {
            setActiveTab('mission');
            setActiveWindow('home');
          } else if (normalized === 'RANKINGS' || normalized === 'RANKING') {
            setActiveTab('rankings');
            setActiveWindow('home');
          }
        }}
        unreadNotificationsCount={unreadCount}
        onOpenNotifications={() => {
          setShowNotificationsModal(true);
          refreshNotifications();
        }}
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenProfile={() => {
          setActiveTab('home');
          setActiveWindow('profile');
        }}
      />

      <div
        className="fixed top-12 lg:top-16 flex flex-col items-center gap-1 lg:gap-2 z-30 font-mono"
        style={{ right: 'max(6px, env(safe-area-inset-right))' }}
      >
        <button
          data-tutorial-id="gd-tut-open-flights"
          onClick={() => setShowFlightsModal(true)}
          className="w-6 h-6 lg:w-8 lg:h-8 flex items-center justify-center bg-[#060d15]/90 text-cyan-300 border border-cyan-500/45 rounded-lg cursor-pointer relative hover:border-cyan-300 transition-all shadow-[0_0_15px_rgba(0,242,255,0.22)]"
          title="Expeditions in Flight"
        >
          <Eye className="w-3 h-3 lg:w-4 lg:h-4 text-cyan-300" />
          {readyFlightsCount > 0 ? (
            <span className="absolute -top-1 -right-1 bg-emerald-400 text-black text-[7px] lg:text-[7.5px] font-black px-1 py-0.2 rounded-full border border-emerald-200 shadow-[0_0_8px_#10b981]">
              {readyFlightsCount}
            </span>
          ) : activeFlights.length > 0 ? (
            <span className="absolute -top-1 -right-1 bg-cyan-950 text-cyan-300 text-[7px] lg:text-[7.5px] font-black px-1 py-0.2 rounded-full border border-cyan-500">
              {activeFlights.length}
            </span>
          ) : null}
        </button>

        <button
          onClick={() => {
            setShowNotificationsModal(true);
            refreshNotifications();
          }}
          className="w-6 h-6 lg:w-8 lg:h-8 flex items-center justify-center bg-[#060d15]/90 text-cyan-300 border border-cyan-500/45 rounded-lg cursor-pointer relative hover:border-cyan-300 transition-all shadow-md"
          title="Comunicados Oficiales"
        >
          <Bell className="w-3 h-3 lg:w-4 lg:h-4 text-cyan-300" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 bg-red-500 text-white font-mono text-[7px] font-black w-3.5 h-3.5 rounded-full flex items-center justify-center shadow-[0_0_8px_rgba(239,68,68,0.8)] border border-black">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setShowSettingsModal(true)}
          className="w-6 h-6 lg:w-8 lg:h-8 flex items-center justify-center bg-[#060d15]/90 text-cyan-300 border border-cyan-500/45 rounded-lg cursor-pointer hover:border-cyan-300 transition-all shadow-md"
          title="Ajustes del Sistema"
        >
          <Settings className="w-3 h-3 lg:w-4 lg:h-4 text-cyan-300" />
        </button>
      </div>

      <main className="gd-mobile-scroll-y lg:overflow-hidden flex-1 min-h-0 w-full relative flex flex-col items-stretch pr-11 lg:pr-0 pb-12 lg:pb-0">
        <AnimatePresence mode="wait">
          {activeTab === 'home' &&
            (activeWindow === 'home' ? (
              <motion.div
                key="sector-home-screen"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
                className="w-full h-full max-h-full flex flex-col justify-between p-2 sm:p-3 overflow-hidden"
              >
                {isTutorialActive && tutorialStep === 0 && !supplyClaimed && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-2 shrink-0 aaa-card border-amber-400/70 p-2.5 rounded-xl flex items-center justify-between shadow-[0_0_24px_rgba(245,158,11,0.22)] backdrop-blur-md"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 rounded-lg bg-amber-950/60 border border-amber-400/60 text-amber-300">
                        <Gift className="w-5 h-5 text-amber-300" />
                      </div>
                      <div className="text-left font-mono">
                        <span className="text-[7.5px] font-black text-amber-400 tracking-widest uppercase block">
                          [GD TUTORIAL] FASE 01 // PUENTE DE MANDO
                        </span>
                        <h4 className="text-xs font-black text-white uppercase tracking-wider">
                          SUMINISTRO DE ARRANQUE DISPONIBLE
                        </h4>
                        <span className="text-[8px] text-zinc-300 uppercase">
                          Reclama tu primera nave espacial (Light Hunter 360d) y combustible (1k Metal / 1k Cristal)
                        </span>
                      </div>
                    </div>

                    <button
                      data-tutorial-id="gd-tut-supply-drop"
                      onClick={async () => {
                        await useTutorialStore.getState().completeCurrentStep(0);
                      }}
                      className="px-4 py-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 border border-amber-300 text-black font-mono font-black text-xs uppercase rounded-lg shadow-[0_0_15px_rgba(245,158,11,0.5)] cursor-pointer transition-all active:scale-95 flex items-center gap-1.5"
                    >
                      <span>RECLAMAR SUPPLY DROP #01</span>
                    </button>
                  </motion.div>
                )}

                <div className="flex-1 grid grid-cols-4 gap-2.5 max-h-[calc(100%-1.75rem)] items-stretch w-full">
                  {cards.map((card, idx) => {
                    const isLocked = card.id === 'alliance';
                    const sectorLabels = ['SEC-01', 'SEC-02', 'SEC-03', 'SEC-04'];
                    const tutorialCardAttr = card.id === 'phantom' ? 'gd-tut-nav-phantom' : undefined;
                    return (
                      <motion.div
                        key={card.id}
                        data-tutorial-id={tutorialCardAttr}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.06, duration: 0.28, ease: 'easeOut' }}
                        className="relative h-full flex flex-col"
                      >
                        <GalaxyFrame
                          className={`h-full w-full transition-all duration-200 group shadow-2xl bg-transparent
                            ${
                              isLocked
                                ? 'pointer-events-none opacity-50 grayscale'
                                : 'cursor-pointer hover:scale-[1.02] hover:shadow-[0_0_26px_rgba(0,242,255,0.28)] active:scale-[0.98]'
                            }`}
                          innerPadding="p-0"
                        >
                          <div className="absolute inset-0 z-0 overflow-hidden rounded-[inherit]">
                            <CachedImage
                              src={card.imageSrc}
                              alt={card.title}
                              className="w-full h-full object-cover brightness-50 group-hover:scale-105 group-hover:brightness-70 transition-all duration-500"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#04080e]/95 via-[#04080e]/35 to-transparent" />
                            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-cyan-400/80 to-transparent group-hover:via-cyan-300 transition-colors duration-200 pointer-events-none" />
                          </div>

                          <div
                            onClick={() => {
                              if (isLocked) return;
                              if (card.targetWindow) {
                                setActiveTab('home');
                                setActiveWindow(card.targetWindow);
                              } else if (card.targetTab) {
                                setActiveTab(card.targetTab);
                                setActiveWindow('home');
                              }
                            }}
                            className="relative z-10 h-full w-full flex flex-col justify-between p-2 sm:p-3"
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[7px] sm:text-[8px] font-mono font-black tracking-widest uppercase border backdrop-blur-sm ${
                                  isLocked
                                    ? 'bg-zinc-950/80 border-zinc-700/60 text-zinc-400'
                                    : 'bg-cyan-950/80 border-cyan-500/45 text-cyan-300 shadow-[0_0_10px_rgba(0,242,255,0.18)]'
                                }`}
                              >
                                {sectorLabels[idx]} // {isLocked ? 'LOCKED' : 'ONLINE'}
                              </span>
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  isLocked
                                    ? 'bg-zinc-600'
                                    : 'bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                                }`}
                              />
                            </div>

                            <div className="mt-auto">
                              <h2 className="text-xs sm:text-sm font-black text-white uppercase tracking-widest leading-tight group-hover:text-cyan-300 transition-colors drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                                {card.title}
                              </h2>
                              <p className="text-[7px] sm:text-[8.5px] font-mono text-zinc-300/90 leading-snug uppercase mt-1 line-clamp-2 drop-shadow-md">
                                {card.description}
                              </p>

                              {!isLocked && (
                                <div className="mt-2.5 flex items-center justify-between gap-2">
                                  <div className="h-[1px] flex-1 bg-gradient-to-r from-cyan-500/50 to-transparent group-hover:from-cyan-400 transition-colors" />
                                  <span className="px-2.5 py-0.5 rounded-md bg-cyan-950/75 group-hover:bg-cyan-500/20 border border-cyan-500/40 group-hover:border-cyan-300 text-[7px] sm:text-[8px] font-black uppercase tracking-widest text-cyan-300 group-hover:text-white transition-all shadow-[0_0_10px_rgba(0,242,255,0.15)]">
                                    {t('hub.access', 'ACCEDER')} →
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {isLocked && (
                            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center pointer-events-none">
                              <motion.div
                                initial={{ opacity: 0, scale: 0.85 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: 0.2 }}
                                className="bg-[#04080e]/90 border border-cyan-500/40 rounded-lg px-3 py-2 flex flex-col items-center gap-1.5 shadow-[0_0_20px_rgba(0,242,255,0.2)] backdrop-blur-md"
                              >
                                <Lock className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />
                                <span className="text-[7.5px] sm:text-[8.5px] font-black text-cyan-300 tracking-widest uppercase">
                                  {t('hub.coming_soon', 'PRÓXIMAMENTE')}
                                </span>
                              </motion.div>
                            </div>
                          )}
                        </GalaxyFrame>
                      </motion.div>
                    );
                  })}
                </div>

                <div className="h-7 shrink-0 flex justify-between items-center gap-2 px-2.5 py-1 rounded-lg bg-[#04080e]/92 border border-cyan-500/30 font-mono text-[8px] sm:text-[8.5px] text-cyan-300/85 uppercase">
                  <span className="flex items-center gap-1.5 font-bold shrink-0 text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#10b981]" />
                    {t('hub.status_online', 'ESTADO: SISTEMA EN LÍNEA')}
                  </span>
                  {economyTelemetry && (
                    <div className="hidden md:flex items-center gap-1.5 text-[7.5px] text-zinc-300 truncate">
                      <span className="px-2 py-0.5 rounded bg-[#07111a] border border-emerald-500/30">
                        ⚡{' '}
                        <strong
                          className={
                            economyTelemetry.energy.balance >= 0
                              ? 'text-emerald-300'
                              : 'text-red-400'
                          }
                        >
                          {Math.round(economyTelemetry.energy.efficiency_factor * 100)}%
                        </strong>
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#07111a] border border-cyan-500/30">
                        ⛏️{' '}
                        <strong className="text-cyan-300">
                          +{economyTelemetry.production_per_hour.metal.toLocaleString()}M
                        </strong>{' '}
                        /{' '}
                        <strong className="text-purple-300">
                          +{economyTelemetry.production_per_hour.crystal.toLocaleString()}C
                        </strong>
                        /h
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#07111a] border border-amber-500/30">
                        📦{' '}
                        <strong className="text-amber-300">
                          {economyTelemetry.storage_caps.metal.toLocaleString()}M
                        </strong>
                      </span>
                    </div>
                  )}
                  <span className="font-bold tracking-widest text-zinc-400 shrink-0">
                    {t('hub.sector_label', 'SECTOR: 01 // HUB ALPHA')}
                  </span>
                </div>
              </motion.div>
            ) : activeWindow === 'expeditions' ? (
              <ExpeditionsView
                initialView="selection"
                triggerNotification={handleTriggerNotification}
              />
            ) : activeWindow === 'mining' ? (
              <MiningView
                onBack={() => {
                  setActiveTab('home');
                  setActiveWindow('home');
                }}
                triggerNotification={handleTriggerNotification}
              />
            ) : activeWindow === 'alliance' ? (
              <AllianceView
                playerGems={resources.crystal}
                setPlayerGems={(v) =>
                  setResources((p) => ({
                    ...p,
                    crystal: typeof v === 'function' ? v(p.crystal) : v,
                  }))
                }
                playerPower={power}
                setPlayerPower={setPower}
                onBack={() => {
                  setActiveTab('home');
                  setActiveWindow('home');
                }}
                triggerNotification={handleTriggerNotification}
              />
            ) : (
              <ProfileView
                onBack={() => {
                  setActiveTab('home');
                  setActiveWindow('home');
                }}
                triggerNotification={handleTriggerNotification}
                onProfileUpdate={(updated) => {
                  if (updated.avatar_url) {
                    setCurrentAvatarUrl(updated.avatar_url);
                  }
                }}
              />
            ))}

          {activeTab === 'mission' && (
            <MissionView
              triggerNotification={handleTriggerNotification}
              onBack={() => {
                setActiveTab('home');
                setActiveWindow('home');
              }}
            />
          )}

          {activeTab === 'rankings' && (
            <RankingsView
              triggerNotification={handleTriggerNotification}
              onBack={() => {
                setActiveTab('home');
                setActiveWindow('home');
              }}
            />
          )}

          {activeTab === 'can' && <CanView triggerNotification={handleTriggerNotification} />}
          {activeTab === 'marketplace' && (
            <MarketplaceView
              playerGems={resources.crystal}
              setPlayerGems={(v) =>
                setResources((p) => ({
                  ...p,
                  crystal: typeof v === 'function' ? v(p.crystal) : v,
                }))
              }
              playerPower={power}
              setPlayerPower={setPower}
              playerGold={currencies.gd_coin}
              setPlayerGold={(v) =>
                setCurrencies((p) => ({
                  ...p,
                  gd_coin: typeof v === 'function' ? v(p.gd_coin) : v,
                }))
              }
              onBack={() => {
                setActiveTab('home');
                setActiveWindow('home');
              }}
              triggerNotification={handleTriggerNotification}
            />
          )}
          {activeTab === 'phantom' && (
            <PhantomStationView
              onBack={() => {
                setActiveTab('home');
                setActiveWindow('home');
              }}
              triggerNotification={handleTriggerNotification}
            />
          )}
          {activeTab === 'inventory' && (
            <InventoryView triggerNotification={handleTriggerNotification} />
          )}
        </AnimatePresence>
      </main>

      <AnimatePresence>
        {showFlightsModal && (
          <div className="fixed inset-0 bg-[#04080e]/85 backdrop-blur-md z-[9999] flex items-start sm:items-center justify-center p-2 pt-9 sm:p-4 sm:pt-4 overflow-hidden">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="w-full max-w-5xl max-h-[calc(100dvh-2.25rem)] overflow-y-auto relative"
            >
              <ExpeditionsView
                initialView="flights"
                onBack={() => setShowFlightsModal(false)}
                triggerNotification={handleTriggerNotification}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showNotificationsModal && (
          <div className="fixed inset-0 bg-[#04080e]/85 backdrop-blur-md z-[9999] flex items-start sm:items-center justify-center p-2 pt-9 sm:p-4 sm:pt-4 overflow-hidden">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="w-full max-w-3xl max-h-[calc(100dvh-2.25rem)] overflow-y-auto relative"
            >
              <GalaxyFrame
                className="w-full h-full overflow-hidden text-left"
                innerPadding="p-2 sm:p-5"
              >
                <NotificationsView
                  onBack={() => setShowNotificationsModal(false)}
                  triggerNotification={handleTriggerNotification}
                />
              </GalaxyFrame>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <SettingsModal
        isOpen={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        triggerNotification={handleTriggerNotification}
      />

      <GDTutorialOverlay />

      <ChatSystem
        userAllianceName={user.allianceName}
        triggerNotification={handleTriggerNotification}
      />
    </div>
  );
};

export default Homepage;