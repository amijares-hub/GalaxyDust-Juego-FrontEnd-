import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Pickaxe,
  Radio,
  Clock,
  AlertTriangle,
  ChevronRight,
  Check,
  X,
  Shield,
  Users,
  Sparkles,
  Layers,
  RefreshCw,
  Rocket,
  Lock,
  ArrowLeft,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  miningService,
  MiningSectorConfig,
  UserDiscoveredStar,
  ActiveMiningExpedition
} from '../services/miningService';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { CachedImage } from './CachedImage';
import { GalaxyFrame } from './CanView';
import { FALLBACK_HOLOGRAM_SVG, resolveImageUrl } from '../hooks/useInventory';
import { normalizeStorageUrl } from '../lib/assetCache';
import { useTutorialStore } from '../store/useTutorialStore';

export interface MiningViewProps {
  onBack?: () => void;
  triggerNotification?: (text: string, payload?: any) => void;
}

// ── HELPERS UNIVERSALES SEGUROS ANTE VALORES NO-STRING / JSONB / OBJETOS ──
export const upperSafe = (v: unknown): string => {
  if (v == null) return '';
  if (typeof v === 'string') return v.toUpperCase();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v).toUpperCase();
  if (typeof v === 'object') {
    try {
      return JSON.stringify(v).toUpperCase();
    } catch {
      return '';
    }
  }
  return String(v).toUpperCase();
};

export const lowerSafe = (v: unknown): string => {
  if (v == null) return '';
  if (typeof v === 'string') return v.toLowerCase();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v).toLowerCase();
  if (typeof v === 'object') {
    try {
      return JSON.stringify(v).toLowerCase();
    } catch {
      return '';
    }
  }
  return String(v).toLowerCase();
};

interface AvailableAsset {
  id: string;
  seed_id?: string;
  name: string;
  type: string;
  rarity?: string;
  role?: string;
  avatar_url?: string;
  image_url?: string;
  power?: number;
  cargo?: number;
  quantity?: number;
  on_air?: boolean;
  is_busy?: boolean;
  is_available?: boolean;
  health?: number;
  max_health?: number;
  percentage_health?: number;
  is_critical_hp?: boolean;
  effect?: string | number;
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

export const MiningView: React.FC<MiningViewProps> = ({
  onBack,
  triggerNotification
}) => {
  const { playSfx } = useAudioEngine();
  const {
    isActive: isTutActive,
    tutorialStarCode,
    setIsMiningCompleted
  } = useTutorialStore();

  // ── ESTADOS PRINCIPALES DE DATOS ──
  const [sectorConfigs, setSectorConfigs] = useState<MiningSectorConfig[]>([]);
  const [discoveredStars, setDiscoveredStars] = useState<UserDiscoveredStar[]>([]);
  const [activeExpeditions, setActiveExpeditions] = useState<ActiveMiningExpedition[]>([]);
  const [availableShips, setAvailableShips] = useState<AvailableAsset[]>([]);
  const [availableTools, setAvailableTools] = useState<AvailableAsset[]>([]);

  // ── ESTADOS DE SELECCIÓN DE DESPLIEGUE ──
  const [selectedSector, setSelectedSector] = useState<MiningSectorConfig | null>(null);
  const [selectedShipIds, setSelectedShipIds] = useState<string[]>([]);
  const [selectedToolId, setSelectedToolId] = useState<string | null>(null);
  const [searchSectorQuery, setSearchSectorQuery] = useState('');

  // ── ESTADOS DE RELOJ Y OPTIMIZACIÓN (CERO POLLING) ──
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [localNow, setLocalNow] = useState<number>(Date.now());
  const [activePlayers15m, setActivePlayers15m] = useState<number>(1);
  const lastHeartbeatTimestampRef = useRef<number>(0);

  // ── ESTADOS DE ACCIÓN Y SEGURIDAD ──
  const [isLaunching, setIsLaunching] = useState(false);
  const [recallingExpedition, setRecallingExpedition] = useState<ActiveMiningExpedition | null>(null);
  const [isRecalling, setIsRecalling] = useState(false);
  const [claimingExpeditionId, setClaimingExpeditionId] = useState<string | null>(null);
  const [claimRewardDrop, setClaimRewardDrop] = useState<{ metal: number; crystal: number; dark_matter: number; drops?: any } | null>(null);
  const [expandedExpeditionId, setExpandedExpeditionId] = useState<string | null>(null);

  // Conjunto en memoria de expediciones cuyo estado ya fue sincronizado al llegar a 00:00
  const syncedExpeditionIdsRef = useRef<Set<string>>(new Set());
  const currentUserIdRef = useRef<string | null>(null);

  // ── 1. RELOJ LOCAL A 1000ms EN MEMORIA (0 EGRESS) ──
  useEffect(() => {
    const timer = setInterval(() => {
      setLocalNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const currentNowWithOffset = useMemo(() => {
    return localNow + serverOffsetMs;
  }, [localNow, serverOffsetMs]);

  // Formato UTC en vivo basado en tiempo sincronizado
  const formattedUtcClock = useMemo(() => {
    const d = new Date(currentNowWithOffset);
    const h = String(d.getUTCHours()).padStart(2, '0');
    const m = String(d.getUTCMinutes()).padStart(2, '0');
    const s = String(d.getUTCSeconds()).padStart(2, '0');
    return `${h}:${m}:${s} UTC`;
  }, [currentNowWithOffset]);

  // ── 2. CARGA DE ACTIVOS DISPONIBLES (NAVES Y HERRAMIENTAS SIN JOIN DE POSTGREST) ──
  const loadUserAssets = useCallback(async (userId: string, busyShipIds: Set<string>, busyToolIds: Set<string>) => {
    try {
      // 1. Obtener naves y herramientas en paralelo junto a los catálogos en memoria
      const [rawShips, rawTools, seedShipsMap, seedToolsMap] = await Promise.all([
        miningService.fetchUserShipsRaw(userId).catch(() => []),
        miningService.fetchUserToolsRaw(userId).catch(() => []),
        miningService.getOrFetchSeedShips().catch(() => new Map()),
        miningService.getOrFetchSeedTools().catch(() => new Map())
      ]);

      // Naves
      const shipsList: AvailableAsset[] = [];
      (rawShips || []).forEach((row: any) => {
        const idStr = String(row.id);
        const fk = String(row.ship_id || row.id_ship || row.id || '');
        const seed = seedShipsMap.get(fk) || seedShipsMap.get(String(row.id)) || {};

        const onAir = row.on_air === true || row.on_air === 1;
        const isBusy = busyShipIds.has(idStr) || onAir;
        const isAvailable = !isBusy;

        const hpPercent =
          row.percentage_health != null
            ? Number(row.percentage_health)
            : row.health && row.max_health
            ? (Number(row.health) / Number(row.max_health)) * 100
            : 100;
        const isCriticalHp = hpPercent <= 10;

        const shipName =
          row.ship_name ||
          row.name_ship ||
          row.name ||
          seed.ship_name ||
          seed.name ||
          `Nave #${row.ship_id || row.id_ship || row.id}`;

        const rawImg = seed.image_url || seed.avatar_url || row.image_url || row.image || row.icon_url;
        const resolvedImg = resolveImageUrl(rawImg);

        shipsList.push({
          id: idStr,
          seed_id: fk,
          name: shipName,
          type: 'Naves',
          rarity: seed.rarity || row.rarity || 'Common',
          role: seed.ship_role || row.ship_role || row.role || 'Caza de Escolta',
          avatar_url: resolvedImg,
          power: Number(seed.combat_power || seed.attack || row.combat_power || 100),
          cargo: Number(seed.cargo || seed.cargo_capacity || 500),
          quantity: Number(row.quantity || 1),
          on_air: onAir,
          is_busy: isBusy,
          is_available: isAvailable,
          health: Number(row.health ?? 100),
          max_health: Number(row.max_health ?? 100),
          percentage_health: hpPercent,
          is_critical_hp: isCriticalHp
        });
      });

      // Herramientas
      const toolsList: AvailableAsset[] = [];
      (rawTools || []).forEach((row: any) => {
        const idStr = String(row.id);
        const fk = String(row.tool_id || row.id_tool || row.id || '');
        const seed = seedToolsMap.get(fk) || seedToolsMap.get(String(row.id)) || {};

        const toolName =
          seed.name ||
          seed.tool_name ||
          seed.title ||
          row.name ||
          `Herramienta #${row.tool_id || row.id}`;

        const rawImg = seed.image_url || seed.avatar_url || row.image_url;
        const resolvedImg = resolveImageUrl(rawImg);

        const isBusy = busyToolIds.has(idStr);
        const isAvailable = !isBusy;

        toolsList.push({
          id: idStr,
          seed_id: fk,
          name: toolName,
          type: 'Tools',
          rarity: seed.rarity || 'Common',
          role: seed.type || seed.category || 'Extractor',
          avatar_url: resolvedImg,
          quantity: Number(row.quantity || 1),
          effect: seed.mining_bonus || seed.effect || '+15% Extracción',
          is_busy: isBusy,
          is_available: isAvailable
        });
      });

      setAvailableShips(shipsList);
      setAvailableTools(toolsList);
    } catch (err) {
      console.warn('[MINING] Error al cargar inventario para minería:', err);
    }
  }, []);

  // ── 3. SINCRONIZACIÓN GENERAL DE DATOS DE MINERÍA AISLADA CON TRY/CATCH ──
  const syncMiningData = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const authUser = session?.user;
      if (!authUser) return;
      currentUserIdRef.current = authUser.id;

      // 1. Sectores, Estrellas y Expediciones en paralelo aislados
      const [sectors, stars, expeditions] = await Promise.all([
        miningService.fetchMiningSectorConfigs().catch((e) => { console.warn(e); return []; }),
        miningService.fetchUserDiscoveredStars(authUser.id).catch((e) => { console.warn(e); return []; }),
        miningService.fetchActiveMiningExpeditions(authUser.id).catch((e) => { console.warn(e); return []; })
      ]);

      setSectorConfigs(sectors || []);
      setDiscoveredStars(stars || []);
      setActiveExpeditions(expeditions || []);

      // Calcular naves y herramientas ocupadas
      const busyShips = new Set<string>();
      const busyTools = new Set<string>();

      (expeditions || []).forEach(exp => {
        if (upperSafe(exp.status) === 'CLAIMED') return;
        if (exp.ship_id) busyShips.add(String(exp.ship_id));
        if (exp.tool_id) busyTools.add(String(exp.tool_id));
        if (Array.isArray(exp.equipped_assets)) {
          exp.equipped_assets.forEach((a: any) => {
            if (a.id) {
              if (lowerSafe(a.type).includes('tool')) busyTools.add(String(a.id));
              else busyShips.add(String(a.id));
            }
          });
        }
      });

      await loadUserAssets(authUser.id, busyShips, busyTools);
    } catch (err) {
      console.error('[MINING] Error al sincronizar centro de minería:', err);
    }
  }, [loadUserAssets]);

  // ── 4. HEARTBEAT DE JUGADORES ACTIVOS (COOLDOWN DE 60s) ──
  const performHeartbeat = useCallback(async () => {
    const nowMs = Date.now();
    if (nowMs - lastHeartbeatTimestampRef.current < 60000) {
      return; // Respetar cooldown estricto de 60 segundos
    }
    lastHeartbeatTimestampRef.current = nowMs;

    const result = await miningService.heartbeatActivePlayer();
    setActivePlayers15m(result.active_players_15m);

    // Calcular offset de servidor
    const calculatedOffset = result.server_time_ms - nowMs;
    setServerOffsetMs(calculatedOffset);
  }, []);

  useEffect(() => {
    syncMiningData();
    performHeartbeat();

    const heartbeatInterval = setInterval(() => {
      performHeartbeat();
    }, 60000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        performHeartbeat();
        syncMiningData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(heartbeatInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [syncMiningData, performHeartbeat]);

  // ── 5. COMBINACIÓN DE ESTRELLAS DESCUBIERTAS CON CONFIGURACIÓN DE MINERÍA ──
  const combinedSectors = useMemo(() => {
    const configMap = new Map<string, MiningSectorConfig>();
    (sectorConfigs || []).forEach(cfg => {
      configMap.set(lowerSafe(cfg.sector_code), cfg);
      configMap.set(lowerSafe(cfg.sector_name), cfg);
      configMap.set(lowerSafe(cfg.id), cfg);
    });

    const activeExpeditionSectors = new Map<string, ActiveMiningExpedition>();
    (activeExpeditions || []).forEach(exp => {
      if (upperSafe(exp.status) !== 'CLAIMED') {
        activeExpeditionSectors.set(lowerSafe(exp.sector_name), exp);
      }
    });

    const result: Array<{
      sectorCode: string;
      sectorName: string;
      cluster: string;
      isMinable: boolean;
      activeExpedition?: ActiveMiningExpedition;
      config?: MiningSectorConfig;
      hasBoost: boolean;
      boostMultiplier: number;
      boostTimeRemainingSec: number;
    }> = [];

    if (discoveredStars && discoveredStars.length > 0) {
      discoveredStars.forEach(star => {
        const starKey = lowerSafe(star.star_name || star.star_id);
        const clusterKey = lowerSafe(star.cluster);
        const matchedCfg = configMap.get(starKey) || configMap.get(clusterKey);
        const isMinable = matchedCfg ? Boolean(matchedCfg.is_minable) : false;
        const activeExp =
          activeExpeditionSectors.get(starKey) ||
          (matchedCfg ? activeExpeditionSectors.get(lowerSafe(matchedCfg.sector_name)) : undefined);

        let hasBoost = false;
        let boostMultiplier = 1.0;
        let boostTimeRemainingSec = 0;

        if (matchedCfg && matchedCfg.production_boost_until) {
          const boostEndMs = new Date(matchedCfg.production_boost_until).getTime();
          const remMs = boostEndMs - currentNowWithOffset;
          if (remMs > 0) {
            hasBoost = true;
            boostMultiplier = Number(matchedCfg.production_boost_multiplier) || 1.25;
            boostTimeRemainingSec = Math.min(86400, Math.floor(remMs / 1000));
          }
        }

        result.push({
          sectorCode: String(matchedCfg?.sector_code || star.star_id || ''),
          sectorName: String(star.star_name || matchedCfg?.sector_name || 'SECTOR MINERO'),
          cluster: String(star.cluster || matchedCfg?.gc || 'CLUSTER ALPHA'),
          isMinable,
          activeExpedition: activeExp,
          config: matchedCfg,
          hasBoost,
          boostMultiplier,
          boostTimeRemainingSec
        });
      });
    } else {
      (sectorConfigs || []).forEach(cfg => {
        const activeExp = activeExpeditionSectors.get(lowerSafe(cfg.sector_name));
        let hasBoost = false;
        let boostMultiplier = 1.0;
        let boostTimeRemainingSec = 0;

        if (cfg.production_boost_until) {
          const boostEndMs = new Date(cfg.production_boost_until).getTime();
          const remMs = boostEndMs - currentNowWithOffset;
          if (remMs > 0) {
            hasBoost = true;
            boostMultiplier = Number(cfg.production_boost_multiplier) || 1.25;
            boostTimeRemainingSec = Math.min(86400, Math.floor(remMs / 1000));
          }
        }

        result.push({
          sectorCode: String(cfg.sector_code || ''),
          sectorName: String(cfg.sector_name || ''),
          cluster: String(cfg.gc || 'INARA'),
          isMinable: Boolean(cfg.is_minable),
          activeExpedition: activeExp,
          config: cfg,
          hasBoost,
          boostMultiplier,
          boostTimeRemainingSec
        });
      });
    }

    // 🛡️ Regla 1: Anti-exploit incondicional blindado con upperSafe + 1 sola estrella NPC en tutorial
    let tutorialStarSeen = false;
    const filteredResult = result.filter(s => {
      const codeUpper = upperSafe(s.sectorCode);
      const clusterUpper = upperSafe(s.cluster);
      const configCodeUpper = upperSafe(s.config?.sector_code);
      const configClusterUpper = upperSafe(s.config?.star_cluster);
      const nameUpper = upperSafe(s.sectorName);

      const isTutSector =
        codeUpper.startsWith('TUT-STAR-') ||
        clusterUpper === 'TUTORIAL-SIM' ||
        configCodeUpper.startsWith('TUT-STAR-') ||
        configClusterUpper === 'TUTORIAL-SIM' ||
        nameUpper.includes('[TUTORIAL]');

      if (!isTutActive) {
        return !isTutSector;
      }

      if (isTutSector) {
        if (tutorialStarSeen) return false;
        tutorialStarSeen = true;
      }
      return true;
    });

    // Si el tutorial está activo, situar el sector de calibración al inicio de la lista
    if (isTutActive) {
      filteredResult.sort((a, b) => {
        const aIsTut = upperSafe(a.sectorCode).startsWith('TUT-STAR-') || upperSafe(a.sectorName).includes('[TUTORIAL]');
        const bIsTut = upperSafe(b.sectorCode).startsWith('TUT-STAR-') || upperSafe(b.sectorName).includes('[TUTORIAL]');
        if (aIsTut && !bIsTut) return -1;
        if (!aIsTut && bIsTut) return 1;
        return 0;
      });
    }

    if (!searchSectorQuery.trim()) return filteredResult;
    const q = lowerSafe(searchSectorQuery);
    return filteredResult.filter(s =>
      lowerSafe(s.sectorName).includes(q) ||
      lowerSafe(s.sectorCode).includes(q) ||
      lowerSafe(s.cluster).includes(q)
    );
  }, [discoveredStars, sectorConfigs, activeExpeditions, searchSectorQuery, currentNowWithOffset, isTutActive]);

  // ── 6. SELECCIONAR SECTOR PARA DESPLIEGUE ──
  const handleSelectSector = (sec: typeof combinedSectors[0]) => {
    playSfx(750);
    if (selectedSector?.sector_code === sec.sectorCode) {
      setSelectedSector(null);
    } else {
      const cfg = sec.config || {
        id: sec.sectorCode,
        sector_code: sec.sectorCode,
        sector_name: sec.sectorName,
        is_minable: sec.isMinable,
        base_travel_seconds: 300,
        base_mining_seconds: 900,
        base_return_seconds: 300,
        base_metal_per_cycle: 1500,
        base_crystal_per_cycle: 750,
      };
      setSelectedSector(cfg);
    }
  };

  const toggleSelectShip = (shipId: string) => {
    playSfx(880);
    setSelectedShipIds(prev =>
      prev.includes(shipId) ? prev.filter(id => id !== shipId) : [...prev, shipId]
    );
  };

  const toggleSelectTool = (toolId: string) => {
    playSfx(880);
    setSelectedToolId(prev => (prev === toolId ? null : toolId));
  };

  // ── 7. LANZAMIENTO SEGURO DE EXPEDICIÓN MINERA (RPC) ──
  const handleLaunchMining = async () => {
    if (!selectedSector) {
      if (triggerNotification) triggerNotification('⛔ SELECCIONA UN SECTOR MINABLE DESTINO');
      return;
    }
    if (!selectedSector.is_minable) {
      if (triggerNotification) triggerNotification('⛔ ESTE SECTOR NO TIENE ACTIVIDAD MINABLE HABILITADA');
      return;
    }
    if (selectedShipIds.length === 0) {
      if (triggerNotification) triggerNotification('⛔ ASIGNA AL MENOS UNA NAVE ESPACIAL PARA LA FLOTA MINERA');
      return;
    }

    setIsLaunching(true);
    playSfx(1200);

    try {
      const { data, error } = await miningService.launchMiningExpeditionSecure(
        selectedSector.sector_code,
        selectedShipIds,
        selectedToolId
      );

      if (error) {
        throw new Error(error.message || 'Error al iniciar expedición de minería.');
      }

      if (data && data.success === false) {
        throw new Error(data.error || data.message || 'No fue posible iniciar la expedición minera.');
      }

      playSfx(1400);
      if (triggerNotification) {
        triggerNotification(`⛏️ FLOTA DE MINERÍA DESPLEGADA EN ${upperSafe(selectedSector.sector_name)}`);
      }

      setSelectedShipIds([]);
      setSelectedToolId(null);
      await syncMiningData();
    } catch (err: any) {
      console.error('[MINING] Fallo al lanzar minería:', err);
      playSfx(300);
      if (triggerNotification) {
        triggerNotification(`⛔ ERROR AL DESPLEGAR: ${err.message}`);
      }
    } finally {
      setIsLaunching(false);
    }
  };

  // ── 8. RETORNO ANTICIPADO (RECALL) SEGURO (RPC) ──
  const handleConfirmRecall = async () => {
    if (!recallingExpedition) return;
    setIsRecalling(true);
    playSfx(880);

    try {
      const { data, error } = await miningService.recallMiningExpeditionSecure(recallingExpedition.id);
      if (error) throw error;

      if (data && data.success === false) {
        throw new Error(data.error || 'No fue posible ordenar el retorno anticipado.');
      }

      playSfx(1200);
      if (triggerNotification) {
        triggerNotification(`🚨 ORDEN DE RETORNO EMITIDA: La flota regresa con el botín ya consolidado.`);
      }

      if (isTutActive) {
        setIsMiningCompleted(true);
      }

      setRecallingExpedition(null);
      await syncMiningData();
    } catch (err: any) {
      console.error('[MINING] Error al ejecutar recall:', err);
      playSfx(300);
      if (triggerNotification) {
        triggerNotification(`⛔ ERROR EN RETORNO: ${err.message}`);
      }
    } finally {
      setIsRecalling(false);
    }
  };

  // ── 9. SINCRONIZACIÓN Y RECLAMO SEGURO (RPC) ──
  const handleClaimMiningRewards = async (exp: ActiveMiningExpedition) => {
    setClaimingExpeditionId(exp.id);
    playSfx(1000);

    try {
      // 1. Asegurar consolidación en servidor
      await miningService.syncMiningExpeditionState(exp.id);

      // 2. Ejecutar reclamo seguro
      const { data, error } = await miningService.claimMiningExpeditionSecure(exp.id);
      if (error) throw error;

      if (data && data.success === false) {
        throw new Error(data.error || 'No fue posible reclamar el botín minero.');
      }

      playSfx(1400);

      const metal = Number(data?.metal_mined ?? exp.banked_metal ?? exp.extracted_metal ?? 0);
      const crystal = Number(data?.crystal_mined ?? exp.banked_crystal ?? exp.extracted_crystal ?? 0);
      const darkMatter = Number(data?.dark_matter_mined ?? 0);

      setClaimRewardDrop({
        metal,
        crystal,
        dark_matter: darkMatter,
        drops: data?.rewards || exp.banked_drops
      });

      if (triggerNotification) {
        triggerNotification(`🎉 BOTÍN DE MINERÍA RECLAMADO: +${metal.toLocaleString()} Metal | +${crystal.toLocaleString()} Cristal`);
      }

      if (isTutActive) {
        setIsMiningCompleted(true);
      }

      // Notificar a Homepage y HUD para refrescar balances de recursos
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
      }

      await syncMiningData();
    } catch (err: any) {
      console.error('[MINING] Error al reclamar botín:', err);
      playSfx(300);
      if (triggerNotification) {
        triggerNotification(`⛔ ERROR AL RECLAMAR: ${err.message}`);
      }
    } finally {
      setClaimingExpeditionId(null);
    }
  };

  return (
    <div className="w-full h-full max-h-full flex flex-col overflow-hidden py-1">
      <GalaxyFrame
        className="w-full max-w-7xl mx-auto h-full max-h-full flex flex-col min-h-0 font-mono text-left select-none text-white"
        innerPadding="p-2 sm:p-3 h-full flex flex-col min-h-0"
      >
        <div className="flex flex-col gap-2 h-full min-h-0 flex-1 overflow-hidden">
          
          {/* ── CABECERA DE TELEMETRÍA Y CONTROL ── */}
          <div className="w-full bg-[#05070a] border border-cyan-500/40 p-2.5 sm:p-3 rounded-xl flex flex-wrap justify-between items-center gap-2 shrink-0 shadow-[0_0_15px_rgba(6,182,212,0.15)]">
            <div className="flex items-center gap-3">
              {onBack && (
                <button
                  onClick={() => { playSfx(600); onBack(); }}
                  className="px-2.5 py-1 bg-black/60 hover:bg-cyan-950/60 border border-cyan-500/40 rounded-lg text-cyan-400 font-bold text-[9px] uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> ATRÁS
                </button>
              )}
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-300">
                  <Pickaxe className="w-4 h-4 animate-bounce" />
                </div>
                <div>
                  <h1 className="text-xs sm:text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
                    CENTRO DE CONTROL // MINERÍA ORBITAL
                  </h1>
                  <span className="text-[7.5px] sm:text-[8.5px] text-zinc-400 font-mono uppercase block">
                    EXTRACCIÓN SEGURA DE RECURSOS • PROTOCOLO CENTRALIZADO SASORILABS
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 text-[8.5px] sm:text-[9.5px]">
              <div className="flex items-center gap-1.5 bg-black/70 px-2.5 py-1 rounded-lg border border-cyan-900/60 text-cyan-300 font-bold">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                <span>{formattedUtcClock}</span>
              </div>

              <div className="flex items-center gap-1.5 bg-black/70 px-2.5 py-1 rounded-lg border border-emerald-900/60 text-emerald-300 font-bold">
                <Users className="w-3.5 h-3.5 text-emerald-400" />
                <span>{activePlayers15m} EN LÍNEA</span>
              </div>

              <button
                onClick={() => { playSfx(880); syncMiningData(); performHeartbeat(); }}
                className="p-1.5 bg-cyan-950/50 hover:bg-cyan-900/60 text-cyan-300 border border-cyan-500/40 rounded-lg cursor-pointer transition-all active:scale-95"
                title="Sincronizar telemetría"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* ── CUERPO SUPERIOR: MATRIZ DE SECTORES (IZQ) Y DESPLIEGUE (DER) ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 min-h-0 flex-1 overflow-hidden">
            
            {/* ── COLUMNA IZQUIERDA: SECTORES DESCUBIERTOS (6 COLS) ── */}
            <div className="lg:col-span-6 flex flex-col min-h-0 h-full bg-[#05080c]/90 border border-cyan-500/30 rounded-xl p-2.5 overflow-hidden">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-cyan-950 gap-2 shrink-0">
                <span className="text-[9px] font-black text-cyan-300 uppercase tracking-widest flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-cyan-400" /> SECTORES ESTELARES DESCUBIERTOS ({combinedSectors.length})
                </span>
                <input
                  type="text"
                  placeholder="FILTRAR SECTOR..."
                  value={searchSectorQuery}
                  onChange={(e) => setSearchSectorQuery(e.target.value)}
                  className="bg-black/70 border border-cyan-950 text-cyan-300 text-[8px] font-mono px-2 py-1 rounded w-28 sm:w-36 outline-none uppercase focus:border-cyan-500/60"
                />
              </div>

              <div className="flex-1 overflow-y-auto pr-1 space-y-1.5 custom-scrollbar min-h-0">
                {combinedSectors.length === 0 ? (
                  <div className="p-8 text-center text-zinc-500 text-[9px] uppercase bg-black/40 rounded-lg border border-cyan-950/50">
                    NO HAY SECTORES REGISTRADOS EN LA BASE DE DATOS
                  </div>
                ) : (
                  combinedSectors.map((sec) => {
                    const isSelected = selectedSector?.sector_code === sec.sectorCode;
                    const inOperation = Boolean(sec.activeExpedition);
                    const isTutStar =
                      isTutActive &&
                      Boolean(
                        upperSafe(sec.sectorCode).startsWith('TUT-STAR-') ||
                        upperSafe(sec.sectorName).includes('[TUTORIAL]') ||
                        upperSafe(sec.cluster) === 'TUTORIAL-SIM'
                      );

                    return (
                      <div
                        key={sec.sectorCode}
                        data-tutorial-id={isTutStar ? 'gd-tut-mining-sector-tutorial' : undefined}
                        onClick={() => handleSelectSector(sec)}
                        className={`p-2 rounded-lg border transition-all cursor-pointer text-left flex flex-col gap-1.5 relative ${
                          isSelected
                            ? 'bg-cyan-950/40 border-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.3)] ring-1 ring-cyan-400'
                            : isTutStar
                            ? 'bg-cyan-950/30 border-cyan-400/80 hover:border-cyan-400 hover:bg-cyan-900/40 shadow-[0_0_8px_rgba(0,242,255,0.25)]'
                            : 'bg-black/60 border-cyan-950 hover:border-cyan-700/60 hover:bg-[#07131e]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[8px] font-mono font-black px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-300 shrink-0">
                              {upperSafe(sec.sectorCode)}
                            </span>
                            <span className="text-[10px] font-bold text-white uppercase truncate">
                              {sec.sectorName}
                            </span>
                            {isTutStar && (
                              <span className="text-[6.5px] font-mono font-black px-1.5 py-0.2 rounded bg-cyan-950 border border-cyan-400 text-cyan-300 uppercase shadow-[0_0_6px_#00f2ff] animate-pulse">
                                CALIBRACIÓN
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {sec.isMinable ? (
                              <span className="text-[7px] font-mono font-black px-1.5 py-0.2 rounded bg-emerald-950 border border-emerald-500/60 text-emerald-300 uppercase">
                                MINABLE
                              </span>
                            ) : (
                              <span className="text-[7px] font-mono font-bold px-1.5 py-0.2 rounded bg-zinc-900 border border-zinc-700 text-zinc-500 uppercase">
                                NO MINABLE
                              </span>
                            )}

                            {inOperation && (
                              <span className="text-[7px] font-mono font-black px-1.5 py-0.2 rounded bg-amber-950 border border-amber-500 text-amber-300 uppercase animate-pulse">
                                EN OPERACIÓN
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-[7.5px] font-mono text-zinc-400 border-t border-cyan-950/60 pt-1">
                          <span>CLÚSTER: <span className="text-cyan-200">{sec.cluster}</span></span>
                          {sec.hasBoost && (
                            <span className="text-purple-300 font-bold flex items-center gap-1">
                              <Sparkles className="w-2.5 h-2.5 text-purple-400" /> BOOST x{sec.boostMultiplier} ({formatSeconds(sec.boostTimeRemainingSec)})
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* ── COLUMNA DERECHA: CONSOLA DE DESPLIEGUE TÁCTICO (6 COLS) ── */}
            <div className="lg:col-span-6 flex flex-col min-h-0 h-full bg-[#05080c]/90 border border-cyan-500/30 rounded-xl p-2.5 overflow-hidden">
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-cyan-950 shrink-0">
                <span className="text-[9px] font-black text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Rocket className="w-3.5 h-3.5 text-amber-400" /> CONSOLA DE ASIGNACIÓN DE FLOTA
                </span>
                {selectedSector && (
                  <span className="text-[8px] font-mono font-black text-cyan-300 bg-cyan-950 px-2 py-0.5 rounded border border-cyan-800">
                    SECTOR: {upperSafe(selectedSector.sector_name)}
                  </span>
                )}
              </div>

              {!selectedSector ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-zinc-500 text-[9px] font-mono uppercase bg-black/40 rounded-lg border border-cyan-950/60">
                  <Pickaxe className="w-8 h-8 text-zinc-700 mb-2" />
                  <span>SELECCIONA UN SECTOR MINABLE DE LA LISTA IZQUIERDA PARA CONFIGURAR LA MISIÓN</span>
                </div>
              ) : (
                <div className="flex-1 flex flex-col gap-2 min-h-0 overflow-y-auto pr-1 custom-scrollbar">
                  {/* TIEMPOS ESTIMADOS SEGÚN SECTOR */}
                  <div className="grid grid-cols-3 gap-1.5 p-2 bg-black/60 border border-cyan-950 rounded-lg text-center font-mono text-[7.5px] sm:text-[8px] shrink-0">
                    <div>
                      <span className="text-zinc-500 block">TIEMPO VUELO IDA</span>
                      <span className="text-cyan-300 font-bold">{formatSeconds(selectedSector.base_travel_seconds || 300)}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">DURACIÓN EXTRACCIÓN</span>
                      <span className="text-amber-300 font-bold">{formatSeconds(selectedSector.base_mining_seconds || 900)}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">VUELO RETORNO</span>
                      <span className="text-purple-300 font-bold">{formatSeconds(selectedSector.base_return_seconds || 300)}</span>
                    </div>
                  </div>

                  {/* SELECTOR DE NAVES (HOLLYWOOD AAA MATRIX) */}
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <div className="flex items-center justify-between">
                      <span className="text-[8px] font-mono font-black text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Rocket className="w-3 h-3 text-cyan-400" /> 1. SELECCIONA NAVES ESPACIALES ({selectedShipIds.length} ASIGNADAS)
                      </span>
                      <span className="text-zinc-500 text-[7px] font-mono">
                        DISPONIBLES: <strong className="text-cyan-300">{availableShips.filter(s => s.is_available).length}</strong> / {availableShips.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto custom-scrollbar p-1.5 bg-black/60 border border-cyan-950/80 rounded-lg">
                      {availableShips.length === 0 ? (
                        <div className="col-span-full p-4 text-center text-zinc-600 text-[8px] font-mono uppercase">
                          NO TIENES NAVES DISPONIBLES EN EL HANGAR
                        </div>
                      ) : (
                        availableShips.map((ship, sIdx) => {
                          const isPicked = selectedShipIds.includes(ship.id);
                          const isDisabled = !ship.is_available;
                          const rarityUpper = upperSafe(ship.rarity || 'COMMON');

                          const rarityBadgeStyle =
                            rarityUpper === 'LEGENDARY' ? 'text-amber-400 border-amber-500/60 bg-amber-950/40' :
                            rarityUpper === 'EPIC' ? 'text-purple-400 border-purple-500/60 bg-purple-950/40' :
                            rarityUpper === 'RARE' ? 'text-cyan-400 border-cyan-500/60 bg-cyan-950/40' :
                            rarityUpper === 'UNCOMMON' ? 'text-emerald-400 border-emerald-500/60 bg-emerald-950/40' :
                            'text-zinc-400 border-zinc-700 bg-zinc-900/40';

                          return (
                            <div
                              key={ship.id}
                              data-tutorial-id={sIdx === 0 ? 'gd-tut-mining-first-ship' : undefined}
                              onClick={() => {
                                if (!isDisabled) toggleSelectShip(ship.id);
                              }}
                              className={`p-1.5 rounded-lg border text-left transition-all relative flex flex-col gap-1 ${
                                isDisabled
                                  ? 'opacity-40 grayscale cursor-not-allowed bg-zinc-950/60 border-zinc-900'
                                  : isPicked
                                  ? 'bg-gradient-to-b from-cyan-950/90 to-blue-950/90 border-cyan-400 text-white shadow-[0_0_12px_rgba(6,182,212,0.4)] ring-1 ring-cyan-400 cursor-pointer'
                                  : 'bg-black/70 border-cyan-950/80 text-zinc-300 hover:text-white hover:border-cyan-700/80 hover:bg-[#07131e] cursor-pointer'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <div className="w-8 h-8 rounded bg-black/90 border border-cyan-900/60 overflow-hidden shrink-0 relative flex items-center justify-center p-0.5">
                                  <CachedImage
                                    src={normalizeStorageUrl(ship.avatar_url || ship.image_url)}
                                    fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                                    alt={ship.name}
                                    className="w-full h-full object-contain"
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = FALLBACK_HOLOGRAM_SVG;
                                    }}
                                  />
                                </div>
                                <div className="min-w-0 flex-1 leading-tight">
                                  <div className="text-[8px] font-bold uppercase truncate text-white">
                                    {ship.name}
                                  </div>
                                  <div className="flex items-center gap-1 mt-0.5">
                                    <span className={`text-[6px] font-mono font-bold px-1 py-0.2 rounded border uppercase ${rarityBadgeStyle}`}>
                                      {rarityUpper}
                                    </span>
                                    {ship.role && (
                                      <span className="text-[6px] font-mono text-zinc-400 truncate">
                                        {ship.role}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="shrink-0">
                                  {isDisabled ? (
                                    <span className="text-[6px] font-mono font-bold px-1 py-0.5 rounded bg-red-950/80 border border-red-800 text-red-400 uppercase">
                                      {ship.is_critical_hp ? 'CRÍTICO' : 'EN MISIÓN'}
                                    </span>
                                  ) : isPicked ? (
                                    <div className="w-4 h-4 rounded bg-cyan-500 text-black flex items-center justify-center shadow-[0_0_6px_#06b6d4]">
                                      <Check className="w-3 h-3 stroke-[3]" />
                                    </div>
                                  ) : null}
                                </div>
                              </div>

                              <div className="flex items-center justify-between text-[6.5px] font-mono border-t border-cyan-950/50 pt-1">
                                <span className={`font-bold ${ship.is_critical_hp ? 'text-red-400' : 'text-emerald-400'}`}>
                                  {ship.is_critical_hp ? '⚠️ HP ' : '🟢 HP '}{Math.round(ship.percentage_health)}%
                                </span>
                                <div className="flex items-center gap-1.5 text-zinc-400">
                                  <span>POW: <strong className="text-cyan-300">{ship.power || 100}</strong></span>
                                  <span>CARGA: <strong className="text-amber-300">{ship.cargo || 500}</strong></span>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* SELECTOR DE HERRAMIENTA (HOLLYWOOD AAA MATRIX) */}
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <div className="flex items-center justify-between">
                      <span className="text-[8px] font-mono font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                        <Pickaxe className="w-3 h-3 text-amber-400" /> 2. HERRAMIENTA DE EXTRACCIÓN (OPCIONAL)
                      </span>
                      <div className="flex items-center gap-2">
                        {selectedToolId && (
                          <button
                            onClick={() => setSelectedToolId(null)}
                            className="text-[6.5px] font-mono font-bold text-zinc-400 hover:text-amber-300 px-1.5 py-0.2 rounded border border-zinc-700 hover:border-amber-500/60 uppercase transition-all"
                          >
                            [DESELECCIONAR]
                          </button>
                        )}
                        <span className="text-zinc-500 text-[7px] font-mono">
                          DISPONIBLES: <strong className="text-amber-300">{availableTools.length}</strong>
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-32 overflow-y-auto custom-scrollbar p-1.5 bg-black/60 border border-cyan-950/80 rounded-lg">
                      {availableTools.length === 0 ? (
                        <div className="col-span-full p-2.5 text-center text-zinc-600 text-[7.5px] font-mono uppercase">
                          NO TIENES HERRAMIENTAS DE MINERÍA (SE PUEDE MINAR SIN HERRAMIENTA)
                        </div>
                      ) : (
                        availableTools.map(tool => {
                          const isPicked = selectedToolId === tool.id;
                          const rarityUpper = upperSafe(tool.rarity || 'COMMON');
                          const rarityBadgeStyle =
                            rarityUpper === 'LEGENDARY' ? 'text-amber-400 border-amber-500/60 bg-amber-950/40' :
                            rarityUpper === 'EPIC' ? 'text-purple-400 border-purple-500/60 bg-purple-950/40' :
                            rarityUpper === 'RARE' ? 'text-cyan-400 border-cyan-500/60 bg-cyan-950/40' :
                            'text-zinc-400 border-zinc-700 bg-zinc-900/40';

                          return (
                            <div
                              key={tool.id}
                              onClick={() => toggleSelectTool(tool.id)}
                              className={`p-1.5 rounded-lg border text-left transition-all relative flex flex-col gap-1 cursor-pointer ${
                                isPicked
                                  ? 'bg-gradient-to-b from-amber-950/90 to-orange-950/90 border-amber-400 text-white shadow-[0_0_12px_rgba(245,158,11,0.4)] ring-1 ring-amber-400'
                                  : 'bg-black/70 border-cyan-950/80 text-zinc-300 hover:text-white hover:border-amber-700/80 hover:bg-[#161009]'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <div className="w-8 h-8 rounded bg-black/90 border border-amber-900/60 overflow-hidden shrink-0 relative flex items-center justify-center p-0.5">
                                  <CachedImage
                                    src={normalizeStorageUrl(tool.avatar_url || tool.image_url)}
                                    fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                                    alt={tool.name}
                                    className="w-full h-full object-contain"
                                    onError={(e) => {
                                      (e.target as HTMLImageElement).src = FALLBACK_HOLOGRAM_SVG;
                                    }}
                                  />
                                </div>
                                <div className="min-w-0 flex-1 leading-tight">
                                  <div className="text-[8px] font-bold uppercase truncate text-white">
                                    {tool.name}
                                  </div>
                                  <div className="flex items-center gap-1 mt-0.5">
                                    <span className={`text-[6px] font-mono font-bold px-1 py-0.2 rounded border uppercase ${rarityBadgeStyle}`}>
                                      {rarityUpper}
                                    </span>
                                    {Boolean(tool.quantity && tool.quantity > 1) && (
                                      <span className="text-[6px] font-mono text-amber-300 font-bold bg-amber-950/60 px-1 rounded border border-amber-800">
                                        x{tool.quantity}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="shrink-0">
                                  {isPicked && (
                                    <div className="w-4 h-4 rounded bg-amber-400 text-black flex items-center justify-center shadow-[0_0_6px_#f59e0b]">
                                      <Check className="w-3 h-3 stroke-[3]" />
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between text-[6.5px] font-mono border-t border-amber-950/50 pt-1">
                                <span className="text-amber-300 font-bold">
                                  {tool.power > 0 ? `+${tool.power}% POTENCIA` : 'EQUIPO EXTRACCIÓN'}
                                </span>
                                <span className="text-zinc-400">
                                  {isPicked ? 'SELECCIONADA' : 'EQUIPAR'}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* AVISO DE AUTORIDAD DE SERVIDOR */}
                  <div className="p-2 bg-cyan-950/30 border border-cyan-800/40 rounded-lg flex items-center gap-2 text-[7px] text-cyan-300 font-mono">
                    <Shield className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>
                      SEGURIDAD CENTRALIZADA: Las cuotas de recursos, multiplicadores y drops son auditados por Supabase en servidor.
                    </span>
                  </div>

                  {/* BOTÓN DE LANZAMIENTO */}
                  <button
                    data-tutorial-id="gd-tut-mining-launch"
                    disabled={isLaunching || selectedShipIds.length === 0}
                    onClick={handleLaunchMining}
                    className="mt-auto py-2 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 disabled:opacity-50 text-black font-black font-mono text-[9px] uppercase tracking-wider rounded-lg shadow-[0_0_15px_rgba(245,158,11,0.5)] cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-2"
                  >
                    <Rocket className="w-4 h-4 text-black" />
                    <span>{isLaunching ? 'DESPLEGANDO FLOTA...' : 'DESPLEGAR FLOTA DE MINERÍA'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* ── CUERPO INFERIOR: RADAR DE OPERACIONES MINERAS ACTIVAS ── */}
          <div className="w-full h-44 sm:h-52 bg-[#05080c]/90 border border-cyan-500/40 rounded-xl p-2.5 flex flex-col min-h-0 shrink-0 overflow-hidden shadow-[0_0_15px_rgba(6,182,212,0.1)]">
            <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-cyan-950 shrink-0">
              <span className="text-[9px] font-black text-cyan-400 uppercase tracking-widest flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-cyan-400 animate-pulse" /> RADAR DE OPERACIONES MINERAS ACTIVAS ({activeExpeditions.length})
              </span>
              <span className="text-[7.5px] text-zinc-500 font-mono uppercase">
                ESTADO CONSOLIDADO POR MOTOR RPC
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 custom-scrollbar min-h-0">
              {activeExpeditions.length === 0 ? (
                <div className="p-6 text-center text-zinc-600 text-[8.5px] uppercase font-mono">
                  NO HAY EXPEDICIONES DE MINERÍA EN TRÁNSITO
                </div>
              ) : (
                activeExpeditions.map((exp) => {
                  const returnMs = new Date(exp.estimated_return_time).getTime();
                  const remainingSec = Math.max(0, Math.floor((returnMs - currentNowWithOffset) / 1000));
                  const isFinished = remainingSec === 0 || exp.status === 'FINISHED' || exp.status === 'SUCCESS';
                  const isReturning = exp.status === 'RETURNING' || Boolean(exp.recalled_at);

                  // Si el temporizador local llegó a 0 y aún no se sincronizó con el servidor
                  if (remainingSec === 0 && !syncedExpeditionIdsRef.current.has(exp.id)) {
                    syncedExpeditionIdsRef.current.add(exp.id);
                    miningService.syncMiningExpeditionState(exp.id).catch(() => {});
                  }

                  let phaseBadge = 'VIAJANDO';
                  let phaseColor = 'bg-cyan-950 text-cyan-300 border-cyan-700';

                  if (isFinished) {
                    phaseBadge = 'LISTA PARA RECLAMAR';
                    phaseColor = 'bg-emerald-950 text-emerald-300 border-emerald-500 animate-pulse shadow-[0_0_8px_#10b981]';
                  } else if (isReturning) {
                    phaseBadge = 'RETORNANDO A BASE';
                    phaseColor = 'bg-amber-950 text-amber-300 border-amber-600';
                  } else if (exp.status === 'MINING' || (exp.mining_started_at && currentNowWithOffset >= new Date(exp.mining_started_at).getTime())) {
                    phaseBadge = 'EXTRAYENDO RECURSOS';
                    phaseColor = 'bg-purple-950 text-purple-300 border-purple-500 animate-pulse';
                  }

                  const isExpanded = expandedExpeditionId === exp.id;

                  const isTutExp =
                    isTutActive &&
                    Boolean(
                      upperSafe(exp.sector_name).includes('[TUTORIAL]') ||
                      upperSafe(exp.galaxy_cluster) === 'TUTORIAL-SIM'
                    );

                  return (
                    <div
                      key={exp.id}
                      data-tutorial-id={isTutExp ? 'gd-tut-mining-active-card' : undefined}
                      className="p-2 rounded-lg bg-black/70 border border-cyan-950 text-left flex flex-col gap-1.5 transition-all"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`text-[7.5px] font-mono font-black px-1.5 py-0.5 rounded border uppercase ${phaseColor}`}>
                            {phaseBadge}
                          </span>
                          <span className="text-[9.5px] font-bold text-white uppercase">
                            EXP #{exp.id.substring(0, 5)} // {upperSafe(exp.sector_name)}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-[8.5px] font-mono">
                          <span className="text-zinc-400">
                            TIEMPO RESTANTE: <span className="text-white font-bold">{formatSeconds(remainingSec)}</span>
                          </span>

                          <div className="flex items-center gap-1.5">
                            {/* BOTÓN RECALL */}
                            {!isFinished && !isReturning && (
                              <button
                                data-tutorial-id={isTutExp ? 'gd-tut-mining-recall-btn' : undefined}
                                onClick={() => setRecallingExpedition(exp)}
                                className="px-2.5 py-0.5 bg-red-950/80 hover:bg-red-900 border border-red-500 text-red-300 font-bold text-[7.5px] uppercase rounded cursor-pointer transition-all active:scale-95"
                              >
                                RETORNO (RECALL)
                              </button>
                            )}

                            {/* BOTÓN RECLAMAR */}
                            <button
                              data-tutorial-id={isTutExp && isFinished ? 'gd-tut-mining-claim-btn' : undefined}
                              disabled={!isFinished || claimingExpeditionId === exp.id}
                              onClick={() => handleClaimMiningRewards(exp)}
                              className={`px-3 py-0.5 font-bold text-[8px] uppercase rounded border transition-all cursor-pointer ${
                                isFinished
                                  ? 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white border-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.5)] active:scale-95'
                                  : 'bg-black/60 text-zinc-600 border-zinc-800 opacity-40 cursor-not-allowed'
                              }`}
                            >
                              {claimingExpeditionId === exp.id ? 'RECLAMANDO...' : 'RECLAMAR BOTÍN'}
                            </button>

                            <button
                              onClick={() => setExpandedExpeditionId(isExpanded ? null : exp.id)}
                              className="p-1 text-zinc-400 hover:text-white"
                            >
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* DETALLE EXPANDIBLE DE RECURSOS CONSOLIDADOS */}
                      {isExpanded && (
                        <div className="pt-1.5 border-t border-cyan-950 grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-[7.5px]">
                          <div className="bg-black/80 p-1 rounded border border-cyan-950">
                            <span className="text-zinc-500 block">METAL ESTIMADO</span>
                            <span className="text-cyan-300 font-bold">+{Number(exp.banked_metal || exp.extracted_metal || exp.calculated_max_metal || 0).toLocaleString()}</span>
                          </div>
                          <div className="bg-black/80 p-1 rounded border border-cyan-950">
                            <span className="text-zinc-500 block">CRISTAL ESTIMADO</span>
                            <span className="text-purple-300 font-bold">+{Number(exp.banked_crystal || exp.extracted_crystal || exp.calculated_max_crystal || 0).toLocaleString()}</span>
                          </div>
                          <div className="bg-black/80 p-1 rounded border border-cyan-950">
                            <span className="text-zinc-500 block">FECHA LANZAMIENTO</span>
                            <span className="text-zinc-300 font-bold">{new Date(exp.launch_time || exp.started_at || Date.now()).toLocaleTimeString()}</span>
                          </div>
                          <div className="bg-black/80 p-1 rounded border border-cyan-950">
                            <span className="text-zinc-500 block">RETORNO ESTIMADO</span>
                            <span className="text-emerald-300 font-bold">{new Date(exp.estimated_return_time).toLocaleTimeString()}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </GalaxyFrame>

      {/* ── MODAL CRÍTICO DE CONFIRMACIÓN DE RECALL ── */}
      <AnimatePresence>
        {recallingExpedition && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[10000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-[#0a0505] border-2 border-red-500/80 rounded-2xl p-4 text-left font-mono text-white shadow-[0_0_40px_rgba(239,68,68,0.35)] relative overflow-hidden"
            >
              <div className="flex items-center gap-2 text-red-400 border-b border-red-900/60 pb-2 mb-3">
                <AlertTriangle className="w-5 h-5 text-red-500 animate-pulse" />
                <h3 className="text-xs font-black uppercase tracking-wider">
                  CONFIRMACIÓN DE RETORNO TÁCTICO (RECALL)
                </h3>
              </div>

              <p className="text-[8.5px] sm:text-[9px] text-zinc-300 leading-relaxed uppercase mb-4">
                ⚠️ ADVERTENCIA: La flota abortará inmediatamente su misión en <strong className="text-white">{upperSafe(recallingExpedition.sector_name)}</strong>.
                Cualquier recurso aún no consolidado en servidor se perderá y la nave regresará únicamente con lo ya extraído.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-red-950">
                <button
                  disabled={isRecalling}
                  onClick={() => setRecallingExpedition(null)}
                  className="px-3 py-1.5 bg-black/60 hover:bg-zinc-900 border border-zinc-700 text-zinc-300 text-[8.5px] font-bold uppercase rounded-lg cursor-pointer"
                >
                  CANCELAR
                </button>
                <button
                  disabled={isRecalling}
                  onClick={handleConfirmRecall}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-500 text-white text-[8.5px] font-black uppercase rounded-lg border border-red-400 shadow-[0_0_15px_rgba(239,68,68,0.5)] cursor-pointer transition-all active:scale-95"
                >
                  {isRecalling ? 'TRANSMITIENDO...' : 'CONFIRMAR RETORNO INMEDIATO'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── MODAL DE BOTÍN DE RECLAMO EXITOSO ── */}
      <AnimatePresence>
        {claimRewardDrop && (
          <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[10000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-sm bg-[#050b14] border-2 border-cyan-400 rounded-2xl p-4 text-center font-mono text-white shadow-[0_0_40px_rgba(6,182,212,0.4)]"
            >
              <div className="flex justify-center mb-2">
                <div className="p-3 bg-cyan-950/80 border border-cyan-400 rounded-full text-cyan-300 animate-bounce">
                  <Pickaxe className="w-6 h-6 text-cyan-400" />
                </div>
              </div>

              <span className="text-[7.5px] font-mono text-amber-400 font-black tracking-widest uppercase block mb-1">
                COMUNICADO OFICIAL // SASORILABS
              </span>
              <h3 className="text-sm font-black text-white uppercase tracking-wider mb-3">
                BOTÍN MINERO CONSOLIDADO
              </h3>

              <div className="space-y-1.5 mb-4">
                <div className="bg-black/60 border border-cyan-950 p-2 rounded-lg flex justify-between items-center text-[9px]">
                  <span className="text-zinc-400 uppercase font-bold">METAL EXTRAÍDO</span>
                  <span className="text-cyan-300 font-black">+{claimRewardDrop.metal.toLocaleString()}</span>
                </div>
                <div className="bg-black/60 border border-cyan-950 p-2 rounded-lg flex justify-between items-center text-[9px]">
                  <span className="text-zinc-400 uppercase font-bold">CRISTAL EXTRAÍDO</span>
                  <span className="text-purple-300 font-black">+{claimRewardDrop.crystal.toLocaleString()}</span>
                </div>
                {claimRewardDrop.dark_matter > 0 && (
                  <div className="bg-black/60 border border-cyan-950 p-2 rounded-lg flex justify-between items-center text-[9px]">
                    <span className="text-zinc-400 uppercase font-bold">MATERIA OSCURA</span>
                    <span className="text-emerald-400 font-black">+{claimRewardDrop.dark_matter.toLocaleString()}</span>
                  </div>
                )}
              </div>

              <button
                onClick={() => setClaimRewardDrop(null)}
                className="w-full py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-black font-black font-mono text-[9px] uppercase tracking-wider rounded-lg shadow-[0_0_15px_rgba(6,182,212,0.5)] cursor-pointer"
              >
                ENTENDIDO
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default MiningView;