import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Swords,
  Shield,
  Crown,
  Trophy,
  Cpu,
  Rocket,
  Radio,
  Clock,
  AlertTriangle,
  ArrowLeft,
  Check,
  RefreshCw,
  Crosshair,
  Flag
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  dominationService,
  DominationActionType,
  DominationStarTarget,
  DominationShipAsset,
  UserQmpAsset,
  ActiveDominationExpedition,
  PvpLeaderboardEntry,
  DominationCombatResolution,
  normalizeDominationActionType,
  isValidUuid
} from '../services/dominationService';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { CachedImage } from './CachedImage';
import { GalaxyFrame } from './CanView';
import { FALLBACK_HOLOGRAM_SVG, resolveImageUrl } from '../hooks/useInventory';
import { normalizeStorageUrl } from '../lib/assetCache';
import { useTutorialStore } from '../store/useTutorialStore';
import { upperSafe, lowerSafe } from './MiningView';

export interface DominationViewProps {
  onBack?: () => void;
  triggerNotification?: (text: string, payload?: any) => void;
}

const formatSeconds = (totalSec: number): string => {
  if (totalSec <= 0) return '00:00';
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const ACTION_OPTIONS: Array<{
  uiKey: string;
  rpcValue: DominationActionType;
  label: string;
  desc: string;
  badgeColor: string;
}> = [
  {
    uiKey: 'ATTACK',
    rpcValue: 'ATTACK',
    label: 'ATACAR / SAQUEAR',
    desc: 'Asalto PvP por recursos (RAID -> ATTACK)',
    badgeColor: 'border-red-500/70 text-red-300 bg-red-950/60'
  },
  {
    uiKey: 'CONQUER',
    rpcValue: 'CLAIM',
    label: 'CONQUISTAR / RECLAMAR',
    desc: 'Captura de soberanía estelar (CONQUER -> CLAIM)',
    badgeColor: 'border-amber-500/70 text-amber-300 bg-amber-950/60'
  },
  {
    uiKey: 'DEFEND',
    rpcValue: 'REINFORCE',
    label: 'REFORZAR / DEFENDER',
    desc: 'Guarnición defensiva (DEFEND -> REINFORCE)',
    badgeColor: 'border-emerald-500/70 text-emerald-300 bg-emerald-950/60'
  }
];

const TUTORIAL_NPC_STAR_ID = 'TUT-STAR-NPC';
const TUTORIAL_SIM_SHIP_ID = 'TUT-SIM-SHIP-01';
const TUTORIAL_NPC_STAR: DominationStarTarget = {
  star_id: TUTORIAL_NPC_STAR_ID,
  star_name: 'SECTOR SIM-ALPHA [TUTORIAL]',
  cluster: 'TUTORIAL-SIM',
  discoverer_id: 'NPC-CMD-VEX9',
  discovery_order: 0,
};

export const DominationView: React.FC<DominationViewProps> = ({
  onBack,
  triggerNotification
}) => {
  const { playSfx } = useAudioEngine();
  const { isActive: isTutActive, setIsDominationTutCompleted, claimTutorialExpeditionRewardOnce } = useTutorialStore();

  const [activeSubTab, setActiveSubTab] = useState<'OPERATIONS' | 'RANKINGS'>('OPERATIONS');

  // ── ESTADO PRINCIPAL DE DATOS ──
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [stars, setStars] = useState<DominationStarTarget[]>([]);
  const [ships, setShips] = useState<DominationShipAsset[]>([]);
  const [qmps, setQmps] = useState<UserQmpAsset[]>([]);
  const [activeExpeditions, setActiveExpeditions] = useState<ActiveDominationExpedition[]>([]);

  // ── SELECCIÓN DE DESPLIEGUE ──
  const [selectedStar, setSelectedStar] = useState<DominationStarTarget | null>(null);
  const [selectedAction, setSelectedAction] = useState<DominationActionType>('ATTACK');
  const [selectedShipIds, setSelectedShipIds] = useState<string[]>([]);
  const [selectedQmpId, setSelectedQmpId] = useState<string | null>(null);
  const [searchStarQuery, setSearchStarQuery] = useState('');

  // ── RELOJ EN MEMORIA (1s, CERO POLLING) ──
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [localNow, setLocalNow] = useState<number>(Date.now());
  const lastSyncTimestampRef = useRef<number>(0);

  // ── ACCIONES Y MODALES ──
  const [isLoading, setIsLoading] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [resolvingExpeditionId, setResolvingExpeditionId] = useState<string | null>(null);
  const [combatReport, setCombatReport] = useState<DominationCombatResolution | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tutorialNpcExp, setTutorialNpcExp] = useState<ActiveDominationExpedition | null>(null);

  // Limpieza automática de entidades NPC simuladas cuando el tutorial se cierra, pausa o reinicia
  useEffect(() => {
    if (!isTutActive) {
      setTutorialNpcExp(null);
      setSelectedStar(prev => (prev?.star_id === TUTORIAL_NPC_STAR_ID ? null : prev));
      setSelectedShipIds(prev => prev.filter(id => id !== TUTORIAL_SIM_SHIP_ID));
    }
  }, [isTutActive]);

  // ── RANKINGS (CARGA ÚNICA BAJO DEMANDA) ──
  const [leaderboard, setLeaderboard] = useState<PvpLeaderboardEntry[]>([]);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const leaderboardLoadedRef = useRef(false);
  const lastLeaderboardRefreshRef = useRef<number>(0);

  // 1. Reloj local a 1000ms exclusivamente en memoria (0 egress)
  useEffect(() => {
    const timer = setInterval(() => {
      setLocalNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentNowWithOffset = useMemo(() => localNow + serverOffsetMs, [localNow, serverOffsetMs]);

  // 2. Sincronización de datos de Dominación (sin SELECT * ni bucles)
  const syncDominationData = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !isValidUuid(user.id)) {
        setIsLoading(false);
        return;
      }
      setCurrentUserId(user.id);

      const [starsData, activeExpData, qmpData, clockData] = await Promise.all([
        dominationService.fetchDominationStars(user.id).catch(() => []),
        dominationService.fetchActiveDominationExpeditions(user.id).catch(() => []),
        dominationService.fetchUserQmps(user.id).catch(() => []),
        dominationService.syncServerClockOffset().catch(() => null)
      ]);

      if (clockData) {
        setServerOffsetMs(clockData.server_time_ms - Date.now());
      }

      const busyShips = new Set<string>();
      activeExpData.forEach(exp => {
        if (upperSafe(exp.status) === 'CLAIMED') return;
        if (exp.ship_id) busyShips.add(String(exp.ship_id));
        if (Array.isArray(exp.equipped_assets)) {
          exp.equipped_assets.forEach((a: any) => {
            if (a && a.id) busyShips.add(String(a.id));
          });
        }
        const compRaw = exp.fleet_composition ?? exp.expedition_snapshot;
        if (compRaw) {
          try {
            const comp = typeof compRaw === 'string' ? JSON.parse(compRaw) : compRaw;
            const list = Array.isArray(comp)
              ? comp
              : Array.isArray(comp?.ship_ids)
              ? comp.ship_ids
              : Array.isArray(comp?.ships)
              ? comp.ships
              : [];
            list.forEach((item: any) => {
              const idVal = typeof item === 'object' ? item?.id : item;
              if (idVal) busyShips.add(String(idVal));
            });
          } catch {}
        }
      });

      const availableShipsData = await dominationService.fetchAvailableShips(user.id, busyShips);

      setStars(starsData);
      setActiveExpeditions(activeExpData);
      setQmps(qmpData);
      setShips(availableShipsData);
      lastSyncTimestampRef.current = Date.now();
    } catch (err) {
      console.error('[DOMINATION] Error al sincronizar módulo PvP:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    syncDominationData();
  }, [syncDominationData]);

  // 3. Carga única bajo demanda al abrir la pestaña de Rankings
  const loadLeaderboardOnce = useCallback(async (forceManual = false) => {
    if (!forceManual && leaderboardLoadedRef.current) return;

    const nowMs = Date.now();
    if (forceManual && nowMs - lastLeaderboardRefreshRef.current < 60000) {
      if (triggerNotification) {
        triggerNotification('⏱️ Clasificación ya sincronizada. Espera 60s antes de volver a consultar.');
      }
      return;
    }

    setIsLoadingLeaderboard(true);
    setLeaderboardError(null);
    try {
      const { data, error } = await dominationService.getPvpAndDominationLeaderboard(50);
      if (error) {
        setLeaderboardError(error.message || 'No se pudo cargar el ranking galáctico.');
      } else {
        setLeaderboard(data);
        leaderboardLoadedRef.current = true;
        lastLeaderboardRefreshRef.current = Date.now();
      }
    } catch (err: any) {
      setLeaderboardError(err?.message || 'Error de conexión al consultar leaderboard.');
    } finally {
      setIsLoadingLeaderboard(false);
    }
  }, [triggerNotification]);

  const handleOpenRankingsTab = () => {
    playSfx(660);
    setActiveSubTab('RANKINGS');
    loadLeaderboardOnce(false);
  };

  // 4. Filtro incondicional de estrellas de tutorial cuando !isTutActive (+1 sola estrella NPC en tutorial)
  const filteredStars = useMemo(() => {
    const visible = (stars || []).filter(star => {
      const codeUpper = upperSafe(star.star_id);
      const nameUpper = upperSafe(star.star_name);
      const clusterUpper = upperSafe(star.cluster);

      const isTutStar =
        codeUpper.startsWith('TUT-STAR-') ||
        clusterUpper === 'TUTORIAL-SIM' ||
        nameUpper.includes('[TUTORIAL]');

      // Cuando !isTutActive ocultar incondicionalmente cualquier estrella de tutorial;
      // cuando isTutActive, inyectamos únicamente la estrella NPC simulada abajo.
      return !isTutStar;
    });

    const withTutorialStar = isTutActive ? [TUTORIAL_NPC_STAR, ...visible] : visible;

    if (!searchStarQuery.trim()) return withTutorialStar;
    const q = lowerSafe(searchStarQuery);
    return withTutorialStar.filter(
      s =>
        lowerSafe(s.star_name).includes(q) ||
        lowerSafe(s.star_id).includes(q) ||
        lowerSafe(s.cluster).includes(q)
    );
  }, [stars, isTutActive, searchStarQuery]);

  // Naves elegibles (+1 unidad de entrenamiento en memoria solo durante tutorial si no hay naves libres)
  const effectiveShips = useMemo<DominationShipAsset[]>(() => {
    if (!isTutActive) return ships;
    const hasAvailable = ships.some(s => s.is_available === true);
    if (hasAvailable) return ships;
    return [
      {
        id: TUTORIAL_SIM_SHIP_ID,
        seed_id: 'TUT-SIM-LIGHT-HUNTER',
        name: 'LIGHT HUNTER [ENTRENAMIENTO NPC]',
        rarity: 'COMMON',
        role: 'FIGHTER',
        avatar_url: '',
        power: 150,
        attack: 50,
        defense: 35,
        shield: 25,
        health: 100,
        max_health: 100,
        percentage_health: 100,
        on_air: false,
        id_destroyed: null,
        is_busy: false,
        is_available: true,
      },
      ...ships,
    ];
  }, [ships, isTutActive]);

  // Filtrar también expediciones de tutorial si !isTutActive
  const visibleExpeditions = useMemo(() => {
    const base = (activeExpeditions || []).filter(exp => {
      const sectorUpper = upperSafe(exp.sector_name);
      const clusterUpper = upperSafe(exp.galaxy_cluster);
      const isTutExp = sectorUpper.includes('[TUTORIAL]') || clusterUpper === 'TUTORIAL-SIM';
      if (!isTutActive) return !isTutExp;
      return true;
    });
    if (isTutActive && tutorialNpcExp) {
      return [tutorialNpcExp, ...base];
    }
    return base;
  }, [activeExpeditions, isTutActive, tutorialNpcExp]);

  const toggleSelectShip = (shipId: string) => {
    const targetShip = effectiveShips.find(s => s.id === shipId);
    if (!targetShip || targetShip.is_available !== true) return;
    playSfx(880);
    setActionError(null);
    setSelectedShipIds(prev =>
      prev.includes(targetShip.id)
        ? prev.filter(id => id !== targetShip.id)
        : [...prev, targetShip.id]
    );
  };

  const toggleSelectQmp = (qmpId: string) => {
    playSfx(880);
    setActionError(null);
    setSelectedQmpId(prev => (prev === qmpId ? null : qmpId));
  };

  // 5. Lanzamiento seguro de expedición de Dominación / PvP (RPC o Simulación NPC de Tutorial)
  const handleLaunchDomination = async () => {
    setActionError(null);
    if (!selectedStar) {
      const msg = 'SELECCIONA UNA ESTRELLA OBJETIVO';
      setActionError(msg);
      if (triggerNotification) triggerNotification(`⛔ ${msg}`);
      return;
    }

    const validShipIds = selectedShipIds.filter(id =>
      effectiveShips.some(s => s.id === id && s.is_available === true && !s.on_air && !s.id_destroyed)
    );

    if (validShipIds.length === 0) {
      const msg = 'ASIGNA AL MENOS UNA NAVE DISPONIBLE (NO EN VUELO NI DESTRUIDA)';
      setActionError(msg);
      if (triggerNotification) triggerNotification(`⛔ ${msg}`);
      return;
    }

    // Simulación NPC en memoria durante el tutorial (sin escribir en BD ni consumir QMP real)
    if (isTutActive && selectedStar.star_id === TUTORIAL_NPC_STAR_ID) {
      playSfx(1400);
      const nowMs = Date.now() + serverOffsetMs;
      const simExp: ActiveDominationExpedition = {
        id: `TUT-EXP-${nowMs}`,
        user_id: currentUserId || 'TUTORIAL-SIM-USER',
        sector_name: TUTORIAL_NPC_STAR.star_name || 'SECTOR SIM-ALPHA [TUTORIAL]',
        galaxy_cluster: 'TUTORIAL-SIM',
        status: 'IN_PROGRESS',
        started_at: new Date(nowMs).toISOString(),
        estimated_return_time: new Date(nowMs + 5000).toISOString(),
        fleet_composition: {
          action_type: normalizeDominationActionType(selectedAction),
          npc_commander: 'CMD. VEX-9 [NPC]',
          npc_fleet: '2x Light Hunter [NPC]',
          simulated: true,
        },
      };
      setTutorialNpcExp(simExp);
      setSelectedShipIds([]);
      setSelectedQmpId(null);
      if (triggerNotification) {
        triggerNotification('⚔️ SIMULACIÓN PVP LANZADA VS CMD. VEX-9 [NPC] • IMPACTO EN 5s');
      }
      return;
    }

    setIsLaunching(true);
    playSfx(1200);

    try {
      const normalizedAction = normalizeDominationActionType(selectedAction);
      const { data, error } = await dominationService.launchDominationExpeditionSecure(
        selectedStar.star_id,
        validShipIds,
        normalizedAction,
        selectedQmpId
      );

      if (error) {
        throw new Error(error.message || 'Error al lanzar operación de Dominación.');
      }

      let parsedData: any = data;
      if (typeof data === 'string') {
        try {
          parsedData = JSON.parse(data);
        } catch {
          parsedData = data;
        }
      }

      if (parsedData && parsedData.success === false) {
        const exactError =
          parsedData.error ||
          parsedData.message ||
          parsedData.detail ||
          'Operación rechazada por el servidor.';
        setActionError(String(exactError));
        playSfx(300);
        if (triggerNotification) {
          triggerNotification(`⛔ ${exactError}`);
        }
        return;
      }

      playSfx(1400);
      if (triggerNotification) {
        triggerNotification(
          `⚔️ FLOTA DESPLEGADA (${normalizedAction}) EN ${upperSafe(selectedStar.star_name || selectedStar.star_id)}${
            selectedQmpId ? ' • QMP CONSUMIDO' : ''
          }`
        );
      }

      setSelectedShipIds([]);
      setSelectedQmpId(null);

      // Refrescar perfil/inventario y datos locales
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
      }
      await syncDominationData();
    } catch (err: any) {
      console.error('[DOMINATION] Error al lanzar operación:', err);
      const errText = err?.message || String(err);
      setActionError(errText);
      playSfx(300);
      if (triggerNotification) {
        triggerNotification(`⛔ ${errText}`);
      }
    } finally {
      setIsLaunching(false);
    }
  };

  // 6. Resolución autoritativa de combate PvP (RPC SECURITY DEFINER o Simulación NPC de Tutorial)
  const handleResolveCombat = async (exp: ActiveDominationExpedition) => {
    if (resolvingExpeditionId) return;

    // Resolución de combate NPC simulado durante el tutorial
    if (isTutActive && exp.id.startsWith('TUT-EXP-')) {
      setResolvingExpeditionId(exp.id);
      setActionError(null);
      playSfx(1200);
      try {
        const rewardRes = await claimTutorialExpeditionRewardOnce();
        setTutorialNpcExp(null);
        setIsDominationTutCompleted(true);
        playSfx(1400);
        setCombatReport({
          success: true,
          victory: true,
          outcome: 'VICTORIA VS CMD. VEX-9 [NPC]',
          metal_looted: rewardRes.metal,
          crystal_looted: rewardRes.crystal,
          defense_status: `FLOTA NPC (2x LIGHT HUNTER [NPC]) DERROTADA // ${rewardRes.message}`,
        });
        if (triggerNotification) {
          triggerNotification(`🏆 ${rewardRes.message}`);
        }
      } finally {
        setResolvingExpeditionId(null);
      }
      return;
    }

    if (!isValidUuid(exp.id)) {
      if (triggerNotification) {
        triggerNotification('⛔ IDENTIFICADOR DE EXPEDICIÓN INVÁLIDO');
      }
      return;
    }
    setResolvingExpeditionId(exp.id);
    setActionError(null);
    playSfx(1000);

    try {
      const { data, error } = await dominationService.resolveDominationCombatSecure(exp.id);
      if (error) {
        throw new Error(error.message || 'Error al resolver combate PvP.');
      }

      let parsedData: any = data;
      if (typeof data === 'string') {
        try {
          parsedData = JSON.parse(data);
        } catch {
          parsedData = data;
        }
      }

      if (parsedData && parsedData.success === false) {
        const exactError =
          parsedData.error ||
          parsedData.message ||
          parsedData.detail ||
          'No se pudo consolidar el combate.';
        setActionError(String(exactError));
        playSfx(300);
        if (triggerNotification) {
          triggerNotification(`⛔ ${exactError}`);
        }
        return;
      }

      playSfx(1400);
      setCombatReport((parsedData || { success: true }) as DominationCombatResolution);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
      }
      await syncDominationData();
    } catch (err: any) {
      console.error('[DOMINATION] Error al resolver combate:', err);
      const errText = err?.message || String(err);
      setActionError(errText);
      playSfx(300);
      if (triggerNotification) {
        triggerNotification(`⛔ ${errText}`);
      }
    } finally {
      setResolvingExpeditionId(null);
    }
  };

  const selectedQmpObj = useMemo(
    () => qmps.find(q => q.id === selectedQmpId) || null,
    [qmps, selectedQmpId]
  );

  const renderCombatReportModal = () => {
    if (!combatReport) return null;

    const rawLoot = combatReport.loot || combatReport.resources_looted || {};
    const metal = Number(combatReport.metal_looted ?? rawLoot.metal ?? 0);
    const crystal = Number(combatReport.crystal_looted ?? rawLoot.crystal ?? 0);
    const deuterium = Number(combatReport.deuterium_looted ?? rawLoot.deuterium ?? 0);
    const darkMatter = Number(combatReport.dark_matter_looted ?? rawLoot.dark_matter ?? 0);

    const capturedList = Array.isArray(combatReport.captured_ships)
      ? combatReport.captured_ships
      : Array.isArray(combatReport.ships_captured)
      ? combatReport.ships_captured
      : [];

    const outcomeText = upperSafe(
      combatReport.outcome ||
        combatReport.winner ||
        (combatReport.victory || combatReport.is_victory ? 'VICTORIA TÁCTICA' : 'COMBATE FINALIZADO')
    );

    const defenseText =
      combatReport.defense_status ||
      combatReport.star_status ||
      combatReport.control_status ||
      'Estado consolidado en servidor.';

    return (
      <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[10000] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.94 }}
          className="w-full max-w-lg bg-[#05080c] border-2 border-red-500/70 rounded-2xl p-4 sm:p-5 text-left font-mono text-white shadow-[0_0_50px_rgba(239,68,68,0.28)] space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-red-900/60 pb-2.5">
            <div className="flex items-center gap-2">
              <Swords className="w-5 h-5 text-red-400 animate-pulse" />
              <div>
                <span className="text-[7.5px] text-red-400 font-bold tracking-widest uppercase block">
                  INFORME OFICIAL DE COMBATE PVP // SECURITY DEFINER
                </span>
                <h3 className="text-sm font-black uppercase text-white tracking-wider">
                  {outcomeText}
                </h3>
              </div>
            </div>
            <button
              onClick={() => setCombatReport(null)}
              className="px-2 py-1 text-zinc-400 hover:text-white border border-zinc-800 rounded text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>

          {combatReport.message && (
            <div className="p-2.5 bg-black/60 border border-cyan-950 rounded-lg text-[8.5px] text-cyan-200 uppercase leading-relaxed">
              {combatReport.message}
            </div>
          )}

          {/* RECURSOS SAQUEADOS */}
          <div className="space-y-1">
            <span className="text-[8px] font-black text-amber-400 uppercase tracking-widest">
              RECURSOS SAQUEADOS
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-center text-[8px]">
              <div className="bg-black/70 border border-cyan-950 p-2 rounded">
                <span className="text-zinc-500 block">METAL</span>
                <span className="text-cyan-300 font-black">+{metal.toLocaleString()}</span>
              </div>
              <div className="bg-black/70 border border-purple-950 p-2 rounded">
                <span className="text-zinc-500 block">CRISTAL</span>
                <span className="text-purple-300 font-black">+{crystal.toLocaleString()}</span>
              </div>
              <div className="bg-black/70 border border-blue-950 p-2 rounded">
                <span className="text-zinc-500 block">DEUTERIO</span>
                <span className="text-blue-300 font-black">+{deuterium.toLocaleString()}</span>
              </div>
              <div className="bg-black/70 border border-emerald-950 p-2 rounded">
                <span className="text-zinc-500 block">M. OSCURA</span>
                <span className="text-emerald-300 font-black">+{darkMatter.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* NAVES CAPTURADAS (QMP) */}
          <div className="space-y-1">
            <span className="text-[8px] font-black text-purple-400 uppercase tracking-widest flex items-center gap-1">
              <Cpu className="w-3 h-3 text-purple-400" /> CAPTURA CUÁNTICA (QMP)
            </span>
            {capturedList.length > 0 ? (
              <div className="p-2.5 bg-purple-950/30 border border-purple-500/50 rounded-lg space-y-1">
                {capturedList.map((ship: any, idx: number) => (
                  <div key={idx} className="text-[8.5px] text-purple-200 font-bold uppercase flex items-center justify-between">
                    <span>🛸 {ship?.name || ship?.ship_name || `Nave Capturada #${idx + 1}`}</span>
                    <span className="text-emerald-400">+{ship?.quantity || 1} TRANSFERIDA</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-2 bg-black/60 border border-zinc-800 rounded-lg text-[8px] text-zinc-400 uppercase">
                {combatReport.qmp_consumed
                  ? 'QMP activado: no se capturaron naves intactas en este encuentro.'
                  : 'Sin captura de naves (no se equipó módulo QMP consumible).'}
              </div>
            )}
          </div>

          {/* ESTADO DE DEFENSA Y BAJAS */}
          <div className="p-2.5 bg-black/70 border border-cyan-950 rounded-lg flex flex-wrap items-center justify-between gap-2 text-[8px]">
            <div>
              <span className="text-zinc-500 block uppercase">ESTADO DE DEFENSA / SOBERANÍA</span>
              <span className="text-emerald-300 font-bold uppercase">{String(defenseText)}</span>
            </div>
            {combatReport.rating_delta != null && (
              <div className="text-right">
                <span className="text-zinc-500 block uppercase">DELTA RATING PVP</span>
                <span className={`font-black ${Number(combatReport.rating_delta) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {Number(combatReport.rating_delta) >= 0 ? '+' : ''}{combatReport.rating_delta}
                </span>
              </div>
            )}
          </div>

          <button
            data-tutorial-id="gd-tut-domination-report-close"
            onClick={() => setCombatReport(null)}
            className="w-full py-2 bg-gradient-to-r from-red-700 to-amber-600 hover:from-red-600 hover:to-amber-500 text-white font-black text-[9.5px] uppercase tracking-wider rounded-lg cursor-pointer transition-all"
          >
            CONFIRMAR Y CERRAR INFORME
          </button>
        </motion.div>
      </div>
    );
  };

  return (
    <div className="w-full h-full max-h-full flex flex-col overflow-hidden">
      <GalaxyFrame
        className="w-full max-w-7xl mx-auto h-full max-h-full flex flex-col min-h-0 font-mono text-left select-none text-white"
        innerPadding="p-2 sm:p-3 h-full flex flex-col min-h-0"
      >
        <div className="flex flex-col gap-2 h-full min-h-0 flex-1 overflow-hidden">
          {/* ── HEADER TÁCTICO DE DOMINACIÓN & RANKINGS ── */}
          <div className="w-full bg-[#05080c]/95 border border-red-500/35 p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-[0_0_20px_rgba(239,68,68,0.12)]">
            <div className="flex items-center gap-2.5">
              {onBack && (
                <button
                  onClick={() => { playSfx(440); onBack(); }}
                  className="p-1.5 bg-red-950/60 hover:bg-red-900/70 border border-red-500/40 text-red-300 rounded-lg cursor-pointer transition-all active:scale-95"
                  title="Volver a Expediciones"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <Swords className="w-6 h-6 text-red-400 animate-pulse shrink-0" />
              <div>
                <span className="text-[7.5px] text-red-400 font-bold tracking-widest uppercase block">
                  COMANDO DE SOBERANÍA ESTELAR // SERVIDOR AUTORITATIVO
                </span>
                <h1 className="text-xs sm:text-sm font-black tracking-widest text-white uppercase">
                  DOMINACIÓN, COMBATE PVP Y RANKINGS
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1 p-0.5 bg-black/70 border border-cyan-950 rounded-lg">
                <button
                  onClick={() => { playSfx(660); setActiveSubTab('OPERATIONS'); }}
                  className={`px-3 py-1 rounded text-[8.5px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all ${
                    activeSubTab === 'OPERATIONS'
                      ? 'bg-red-950/90 text-red-300 border border-red-500/70 shadow-[0_0_10px_rgba(239,68,68,0.3)]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Crosshair className="w-3 h-3" /> OPERACIONES PVP
                </button>
                <button
                  onClick={handleOpenRankingsTab}
                  className={`px-3 py-1 rounded text-[8.5px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all ${
                    activeSubTab === 'RANKINGS'
                      ? 'bg-amber-950/90 text-amber-300 border border-amber-500/70 shadow-[0_0_10px_rgba(245,158,11,0.3)]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Trophy className="w-3 h-3" /> RANKINGS
                </button>
              </div>

              <button
                onClick={() => {
                  playSfx(660);
                  if (activeSubTab === 'RANKINGS') {
                    loadLeaderboardOnce(true);
                  } else {
                    syncDominationData();
                  }
                }}
                disabled={isLoading || isLoadingLeaderboard}
                className="p-1.5 bg-cyan-950/70 hover:bg-cyan-900 border border-cyan-500/40 text-cyan-300 rounded-lg cursor-pointer transition-all disabled:opacity-40"
                title="Sincronizar vista"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${(isLoading || isLoadingLeaderboard) ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {activeSubTab === 'RANKINGS' ? (
            /* ── SUB-VISTA DE RANKINGS GALÁCTICOS (CARGA BAJO DEMANDA) ── */
            <div className="flex-1 min-h-0 flex flex-col bg-[#05080c]/90 border border-amber-500/30 rounded-xl p-3 overflow-hidden">
              <div className="flex items-center justify-between border-b border-amber-950/70 pb-2 mb-2 shrink-0">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-amber-400" />
                  <span className="text-[10px] font-black text-amber-300 uppercase tracking-widest">
                    CLASIFICACIÓN GLOBAL PVP Y DOMINACIÓN (TOP 50)
                  </span>
                </div>
                <span className="text-[7.5px] text-zinc-500 uppercase">
                  CARGA ÚNICA BAJO DEMANDA • CERO POLLING
                </span>
              </div>

              {leaderboardError && (
                <div className="p-3 bg-red-950/50 border border-red-500/60 rounded-lg text-[8.5px] text-red-300 uppercase mb-2">
                  ⚠️ {leaderboardError}
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1">
                {isLoadingLeaderboard ? (
                  <div className="p-10 text-center text-amber-300 text-[9px] uppercase animate-pulse">
                    SINCRONIZANDO CLASIFICACIÓN GALÁCTICA...
                  </div>
                ) : leaderboard.length === 0 ? (
                  <div className="p-10 text-center text-zinc-500 text-[9px] uppercase">
                    NO HAY REGISTROS EN LA TABLA DE CLASIFICACIÓN TODAVÍA
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {leaderboard.map((entry, idx) => {
                      const rankNum = entry.rank || idx + 1;
                      const isMe = currentUserId && entry.user_id === currentUserId;
                      const totalMatches = entry.wins + entry.losses;
                      const winRate = totalMatches > 0 ? Math.round((entry.wins / totalMatches) * 100) : 0;

                      const rankBadge =
                        rankNum === 1
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-[0_0_10px_rgba(245,158,11,0.35)]'
                          : rankNum === 2
                          ? 'bg-slate-400/20 border-slate-300 text-slate-200'
                          : rankNum === 3
                          ? 'bg-orange-700/25 border-orange-500 text-orange-300'
                          : 'bg-black/60 border-cyan-950 text-zinc-400';

                      return (
                        <div
                          key={`${entry.user_id}-${idx}`}
                          className={`p-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 transition-all ${
                            isMe
                              ? 'bg-cyan-950/40 border-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                              : 'bg-black/65 border-cyan-950/70 hover:border-amber-700/50'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className={`w-8 h-7 rounded border font-black text-[9.5px] flex items-center justify-center shrink-0 ${rankBadge}`}>
                              #{rankNum}
                            </span>
                            <div className="w-7 h-7 rounded-lg bg-black border border-cyan-900 overflow-hidden shrink-0">
                              <CachedImage
                                src={normalizeStorageUrl(entry.avatar_url || '')}
                                fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                                alt={entry.username || 'Comandante'}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[9.5px] font-black text-white uppercase truncate flex items-center gap-1.5">
                                <span>{entry.username}</span>
                                {isMe && (
                                  <span className="text-[6.5px] px-1 py-0.2 rounded bg-cyan-500 text-black font-black">
                                    TÚ
                                  </span>
                                )}
                              </div>
                              {entry.power_score != null && (
                                <span className="text-[7px] text-zinc-400">
                                  POW: {entry.power_score.toLocaleString()}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-3 text-right text-[8.5px] shrink-0">
                            <div>
                              <span className="text-[6.5px] text-zinc-500 block">RATING PVP</span>
                              <span className="text-amber-300 font-black">{entry.pvp_rating.toLocaleString()}</span>
                            </div>
                            <div>
                              <span className="text-[6.5px] text-zinc-500 block">V / D ({winRate}%)</span>
                              <span className="font-bold">
                                <span className="text-emerald-400">{entry.wins}</span>
                                <span className="text-zinc-600"> / </span>
                                <span className="text-red-400">{entry.losses}</span>
                              </span>
                            </div>
                            <div>
                              <span className="text-[6.5px] text-zinc-500 block">ESTRELLAS</span>
                              <span className="text-cyan-300 font-black">{entry.stars_dominated}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* ── SUB-VISTA DE OPERACIONES DOMINACIÓN & PVP ── */
            <>
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 overflow-hidden">
                {/* COLUMNA IZQUIERDA: ESTRELLAS / OBJETIVOS (5 COLS) */}
                <div className="lg:col-span-5 flex flex-col min-h-0 h-full bg-[#05080c]/90 border border-cyan-500/30 rounded-xl p-2.5 overflow-hidden">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-cyan-950 shrink-0 gap-2">
                    <span className="text-[9px] font-black text-cyan-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Flag className="w-3.5 h-3.5 text-cyan-400" /> ESTRELLAS OBJETIVO ({filteredStars.length})
                    </span>
                    <input
                      type="text"
                      value={searchStarQuery}
                      onChange={e => setSearchStarQuery(e.target.value)}
                      placeholder="BUSCAR ESTRELLA..."
                      className="w-36 bg-black/70 border border-cyan-950 rounded px-2 py-1 text-[8px] text-cyan-200 placeholder-zinc-600 outline-none focus:border-cyan-500 uppercase"
                    />
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                    {filteredStars.length === 0 ? (
                      <div className="p-8 text-center text-zinc-500 text-[8.5px] uppercase">
                        NO HAY ESTRELLAS DESCUBIERTAS DISPONIBLES PARA DOMINACIÓN
                      </div>
                    ) : (
                      filteredStars.map(star => {
                        const isPicked = selectedStar?.star_id === star.star_id;
                        const ownerId = star.discoverer_id || star.user_id || '';
                        const isMine = Boolean(currentUserId && ownerId === currentUserId);
                        const activeOnStar = visibleExpeditions.find(
                          exp =>
                            lowerSafe(exp.sector_name) === lowerSafe(star.star_name) ||
                            lowerSafe(exp.sector_name) === lowerSafe(star.star_id)
                        );

                        const isNpcTutStar = star.star_id === TUTORIAL_NPC_STAR_ID;
                        return (
                          <div
                            key={star.star_id}
                            data-tutorial-id={isTutActive && isNpcTutStar ? 'gd-tut-domination-npc-star' : undefined}
                            onClick={() => {
                              playSfx(660);
                              setSelectedStar(star);
                            }}
                            className={`p-2 rounded-lg border cursor-pointer transition-all flex flex-col gap-1 ${
                              isPicked
                                ? 'bg-red-950/35 border-red-400 shadow-[0_0_12px_rgba(239,68,68,0.3)] ring-1 ring-red-400'
                                : isNpcTutStar
                                ? 'bg-amber-950/20 border-amber-500/60 hover:border-amber-400'
                                : 'bg-black/65 border-cyan-950 hover:border-cyan-700/70'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="min-w-0 flex items-center gap-1.5">
                                <span className="text-[7.5px] font-black px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-300 shrink-0">
                                  {upperSafe(star.star_id).slice(0, 10)}
                                </span>
                                <span className="text-[9.5px] font-bold text-white uppercase truncate">
                                  {star.star_name || 'SISTEMA ESTELAR'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className={`text-[6.5px] font-black px-1.5 py-0.2 rounded border uppercase ${
                                    isNpcTutStar
                                      ? 'bg-amber-950/80 border-amber-500/70 text-amber-300'
                                      : isMine
                                      ? 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300'
                                      : 'bg-red-950/80 border-red-500/60 text-red-300'
                                  }`}
                                >
                                  {isNpcTutStar ? 'CMD. VEX-9 [NPC]' : isMine ? 'PROPIA' : 'SECTOR RIVAL'}
                                </span>
                                {activeOnStar && (
                                  <span className="text-[6.5px] font-black px-1.5 py-0.2 rounded bg-amber-950 border border-amber-500 text-amber-300 animate-pulse">
                                    EN VUELO
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="text-[7px] text-zinc-400 flex justify-between border-t border-cyan-950/60 pt-1">
                              <span>
                                {isNpcTutStar ? (
                                  <>FLOTA NPC: <strong className="text-amber-300">2x LIGHT HUNTER [NPC]</strong></>
                                ) : (
                                  <>CLÚSTER: <strong className="text-cyan-200">{upperSafe(star.cluster || 'INARA')}</strong></>
                                )}
                              </span>
                              {star.discovery_order != null && !isNpcTutStar && <span>ORDEN #{star.discovery_order}</span>}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* COLUMNA DERECHA: CONSOLA TÁCTICA PVP + NAVES + QMP (7 COLS) */}
                <div className="lg:col-span-7 flex flex-col min-h-0 h-full bg-[#05080c]/90 border border-red-500/30 rounded-xl p-2.5 overflow-hidden">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-cyan-950 shrink-0">
                    <span className="text-[9px] font-black text-red-400 uppercase tracking-widest flex items-center gap-1.5">
                      <Rocket className="w-3.5 h-3.5 text-red-400" /> DESPLIEGUE DE FLOTA PVP & QMP
                    </span>
                    {selectedStar && (
                      <span className="text-[8px] font-black text-amber-300 bg-amber-950/60 px-2 py-0.5 rounded border border-amber-700/60">
                        OBJETIVO: {upperSafe(selectedStar.star_name || selectedStar.star_id)}
                      </span>
                    )}
                  </div>

                  {!selectedStar ? (
                    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-500 text-[9px] uppercase bg-black/40 rounded-lg border border-cyan-950/60">
                      <Crosshair className="w-8 h-8 text-zinc-700 mb-2" />
                      <span>SELECCIONA UNA ESTRELLA OBJETIVO DE LA LISTA IZQUIERDA PARA CONFIGURAR EL DESPLIEGUE</span>
                    </div>
                  ) : (
                    <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto pr-1 custom-scrollbar">
                      {/* 1. TIPO DE ACCIÓN (NORMALIZADA A CLAIM / ATTACK / REINFORCE) */}
                      <div className="grid grid-cols-3 gap-1.5 shrink-0">
                        {ACTION_OPTIONS.map(opt => {
                          const isPicked = selectedAction === opt.rpcValue;
                          return (
                            <button
                              key={opt.uiKey}
                              onClick={() => { playSfx(660); setSelectedAction(opt.rpcValue); }}
                              className={`p-1.5 rounded-lg border text-left cursor-pointer transition-all ${
                                isPicked
                                  ? `${opt.badgeColor} ring-1 ring-current shadow-md`
                                  : 'bg-black/60 border-zinc-800 text-zinc-400 hover:text-white'
                              }`}
                            >
                              <div className="text-[7.5px] font-black uppercase truncate">{opt.label}</div>
                              <div className="text-[6px] opacity-80 truncate">{opt.rpcValue}</div>
                            </button>
                          );
                        })}
                      </div>

                      {/* 2. SELECTOR DE NAVES DISPONIBLES (on_air !== true, sin id_destroyed) */}
                      <div className="flex flex-col gap-1 shrink-0">
                        <div className="flex items-center justify-between text-[7.5px]">
                          <span className="font-black text-cyan-400 uppercase">
                            1. NAVES ELEGIBLES ({selectedShipIds.length} ASIGNADAS)
                          </span>
                          <span className="text-zinc-500">
                            LISTAS: <strong className="text-cyan-300">{effectiveShips.filter(s => s.is_available).length}</strong> / {effectiveShips.length}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto custom-scrollbar p-1.5 bg-black/60 border border-cyan-950/80 rounded-lg">
                          {effectiveShips.length === 0 ? (
                            <div className="col-span-full p-3 text-center text-zinc-600 text-[7.5px] uppercase">
                              NO TIENES NAVES INTACTAS DISPONIBLES EN HANGAR
                            </div>
                          ) : (
                            effectiveShips.map((ship, idx) => {
                              const isPicked = selectedShipIds.includes(ship.id);
                              const isDisabled = !ship.is_available;
                              const firstAvailableIdx = effectiveShips.findIndex(s => s.is_available);
                              return (
                                <div
                                  key={ship.id}
                                  data-tutorial-id={isTutActive && idx === firstAvailableIdx ? 'gd-tut-domination-first-ship' : undefined}
                                  onClick={() => { if (!isDisabled) toggleSelectShip(ship.id); }}
                                  className={`p-1.5 rounded-lg border text-left transition-all flex items-center gap-1.5 ${
                                    isDisabled
                                      ? 'opacity-40 grayscale cursor-not-allowed bg-zinc-950/60 border-zinc-900'
                                      : isPicked
                                      ? 'bg-cyan-950/90 border-cyan-400 text-white shadow-[0_0_10px_rgba(6,182,212,0.35)] cursor-pointer'
                                      : 'bg-black/70 border-cyan-950/80 text-zinc-300 hover:text-white hover:border-cyan-700 cursor-pointer'
                                  }`}
                                >
                                  <div className="w-7 h-7 rounded bg-black border border-cyan-900/60 overflow-hidden shrink-0">
                                    <CachedImage
                                      src={normalizeStorageUrl(ship.avatar_url) || resolveImageUrl(ship.avatar_url)}
                                      fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                                      alt={ship.name}
                                      className="w-full h-full object-contain"
                                      onError={e => {
                                        (e.target as HTMLImageElement).src = FALLBACK_HOLOGRAM_SVG;
                                      }}
                                    />
                                  </div>
                                  <div className="min-w-0 flex-1 leading-tight">
                                    <div className="text-[7.5px] font-bold uppercase truncate">{ship.name}</div>
                                    <div className="text-[6.5px] text-cyan-400">
                                      {ship.on_air ? 'EN VUELO' : `HP ${Math.round(ship.percentage_health)}% • POW ${ship.power}`}
                                    </div>
                                  </div>
                                  {isPicked && <Check className="w-3 h-3 text-cyan-400 shrink-0" />}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* 3. SELECTOR OPCIONAL DE QMP (CON AVISO EXPLÍCITO DE CONSUMO) */}
                      <div className="flex flex-col gap-1 shrink-0">
                        <div className="flex items-center justify-between text-[7.5px]">
                          <span className="font-black text-purple-400 uppercase flex items-center gap-1">
                            <Cpu className="w-3 h-3" /> 2. MÓDULO QMP (OPCIONAL • CAPTURA DE NAVES)
                          </span>
                          {selectedQmpId && (
                            <button
                              onClick={() => setSelectedQmpId(null)}
                              className="text-[6.5px] text-zinc-400 hover:text-purple-300 border border-zinc-700 px-1.5 rounded cursor-pointer"
                            >
                              [QUITAR QMP]
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-24 overflow-y-auto custom-scrollbar p-1.5 bg-black/60 border border-purple-950/70 rounded-lg">
                          {qmps.length === 0 ? (
                            <div className="col-span-full p-2 text-center text-zinc-600 text-[7.5px] uppercase">
                              NO TIENES MÓDULOS QMP DISPONIBLES EN TU INVENTARIO
                            </div>
                          ) : (
                            qmps.map(qmp => {
                              const isPicked = selectedQmpId === qmp.id;
                              return (
                                <div
                                  key={qmp.id}
                                  onClick={() => toggleSelectQmp(qmp.id)}
                                  className={`p-1.5 rounded-lg border text-left cursor-pointer transition-all flex items-center justify-between gap-1.5 ${
                                    isPicked
                                      ? 'bg-purple-950/90 border-purple-400 text-white shadow-[0_0_12px_rgba(168,85,247,0.4)]'
                                      : 'bg-black/70 border-purple-950/70 text-zinc-300 hover:border-purple-600'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-[7.5px] font-bold uppercase truncate">{qmp.name}</div>
                                    <div className="text-[6.5px] text-purple-300">USOS: {qmp.uses}</div>
                                  </div>
                                  {isPicked && <Check className="w-3 h-3 text-purple-300 shrink-0" />}
                                </div>
                              );
                            })
                          )}
                        </div>

                        {selectedQmpObj && (
                          <div className="p-2 bg-purple-950/50 border border-purple-500/70 rounded-lg flex items-center gap-2 text-[7px] text-purple-200 uppercase">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 animate-pulse" />
                            <span>
                              <strong>ATENCIÓN (CONSUMIBLE):</strong> Al lanzar la expedición, el <strong>{selectedQmpObj.name}</strong> se consumirá inmediatamente para intentar capturar naves enemigas en el combate PvP.
                            </span>
                          </div>
                        )}
                      </div>

                      {/* AVISO DE SEGURIDAD SERVIDOR */}
                      <div className="p-2 bg-cyan-950/25 border border-cyan-800/40 rounded-lg flex items-center gap-2 text-[7px] text-cyan-300">
                        <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>
                          AUTORIDAD DE SERVIDOR: El combate PvP, daños, saqueo y captura QMP se resuelven íntegramente vía SECURITY DEFINER en Supabase.
                        </span>
                      </div>

                      {actionError && (
                        <div className="p-2 bg-red-950/70 border border-red-500/80 rounded-lg flex items-center gap-2 text-[7.5px] text-red-200 uppercase">
                          <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                          <span className="break-words">{actionError}</span>
                        </div>
                      )}

                      <button
                        data-tutorial-id="gd-tut-domination-launch"
                        disabled={isLaunching || selectedShipIds.length === 0}
                        onClick={handleLaunchDomination}
                        className="mt-auto py-2 bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 disabled:opacity-50 text-white font-black text-[9px] uppercase tracking-wider rounded-lg shadow-[0_0_15px_rgba(239,68,68,0.45)] cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-2"
                      >
                        <Swords className="w-4 h-4" />
                        <span>
                          {isLaunching
                            ? 'DESPLEGANDO FLOTA PVP...'
                            : `LANZAR OPERACIÓN (${selectedAction})`}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* RADAR INFERIOR: OPERACIONES PVP / DOMINACIÓN EN CURSO */}
              <div className="w-full h-40 sm:h-48 bg-[#05080c]/90 border border-red-500/35 rounded-xl p-2.5 flex flex-col min-h-0 shrink-0 overflow-hidden">
                <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-cyan-950 shrink-0">
                  <span className="text-[9px] font-black text-red-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-red-400 animate-pulse" /> RADAR DE OPERACIONES PVP ({visibleExpeditions.length})
                  </span>
                  <span className="text-[7px] text-zinc-500 uppercase flex items-center gap-1">
                    <Clock className="w-3 h-3" /> RELOJ EN MEMORIA (0 EGRESS)
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar min-h-0">
                  {visibleExpeditions.length === 0 ? (
                    <div className="p-6 text-center text-zinc-600 text-[8.5px] uppercase">
                      NO HAY FLOTAS DE DOMINACIÓN O COMBATE EN TRÁNSITO
                    </div>
                  ) : (
                    visibleExpeditions.map(exp => {
                      const returnMs = new Date(exp.estimated_return_time).getTime();
                      const remainingSec = Math.max(0, Math.floor((returnMs - currentNowWithOffset) / 1000));
                      const statusUpper = upperSafe(exp.status);
                      const isReady = remainingSec === 0 || ['FINISHED', 'ARRIVED', 'READY_TO_RESOLVE'].includes(statusUpper);

                      let snap: any = {};
                      try {
                        const rawMeta = exp.fleet_composition ?? exp.expedition_snapshot;
                        snap = typeof rawMeta === 'string'
                          ? JSON.parse(rawMeta)
                          : rawMeta || {};
                      } catch {
                        snap = {};
                      }
                      const actionBadge = upperSafe(snap.action_type || snap.p_action_type || 'ATTACK');
                      const hasQmp = Boolean(snap.qmp_id || snap.p_qmp_id || snap.qmp_used);

                      return (
                        <div
                          key={exp.id}
                          className="p-2 rounded-lg bg-black/75 border border-red-950/80 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-[7.5px] font-black px-1.5 py-0.5 rounded border uppercase ${
                                isReady
                                  ? 'bg-emerald-950 text-emerald-300 border-emerald-500 animate-pulse'
                                  : 'bg-red-950 text-red-300 border-red-700'
                              }`}
                            >
                              {isReady ? 'LISTO PARA RESOLVER' : 'EN TRÁNSITO'}
                            </span>
                            <span className="text-[7.5px] font-black px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-amber-300">
                              {actionBadge}
                            </span>
                            {hasQmp && (
                              <span className="text-[7px] font-black px-1.5 py-0.5 rounded bg-purple-950 border border-purple-500/60 text-purple-300">
                                QMP ACTIVO
                              </span>
                            )}
                            <span className="text-[9px] font-bold text-white uppercase">
                              OP #{exp.id.slice(0, 5)} // {upperSafe(exp.sector_name)}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 text-[8.5px]">
                            <span className="text-zinc-400">
                              IMPACTO / RETORNO: <strong className="text-white">{formatSeconds(remainingSec)}</strong>
                            </span>
                            <button
                              data-tutorial-id={isTutActive && exp.id.startsWith('TUT-EXP-') ? 'gd-tut-domination-resolve' : undefined}
                              disabled={!isReady || resolvingExpeditionId === exp.id}
                              onClick={() => handleResolveCombat(exp)}
                              className={`px-3 py-1 rounded border text-[8px] font-black uppercase transition-all cursor-pointer ${
                                isReady
                                  ? 'bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-white border-amber-300 shadow-[0_0_10px_rgba(239,68,68,0.5)]'
                                  : 'bg-black/60 text-zinc-600 border-zinc-800 opacity-40 cursor-not-allowed'
                              }`}
                            >
                              {resolvingExpeditionId === exp.id ? 'RESOLVIENDO...' : 'RESOLVER COMBATE'}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </GalaxyFrame>

      <AnimatePresence>{renderCombatReportModal()}</AnimatePresence>
    </div>
  );
};

export default DominationView;
