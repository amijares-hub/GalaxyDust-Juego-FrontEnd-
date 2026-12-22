import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  ChevronLeft,
  Check,
  X,
  Users,
  RefreshCw,
  Rocket,
  Search,
  Layers,
  Bot,
  Wrench,
  PackageCheck,
  Package,
  GripHorizontal,
  Clock,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  miningService,
  MiningSectorConfig,
  UserDiscoveredStar,
  ActiveMiningExpedition,
} from '../services/miningService';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { CachedImage } from './CachedImage';
import { FALLBACK_HOLOGRAM_SVG, resolveImageUrl } from '../hooks/useInventory';
import { normalizeStorageUrl } from '../lib/assetCache';
import { useTutorialStore } from '../store/useTutorialStore';

export interface MiningViewProps {
  onBack?: () => void;
  triggerNotification?: (text: string, payload?: any) => void;
}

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

type MiningCategoryTab = 'FLOTA' | 'NAVES' | 'ASTROBOTS' | 'TOOLS' | 'CONSUMIBLES';
type PopupDisplayMode = 'AUTO' | 'PINNED' | 'OFF';

interface MiningAssetItem {
  id: string;
  seed_id?: string;
  name: string;
  category: MiningCategoryTab;
  rarity: string;
  role: string;
  avatar_url: string;
  power: number;
  cargo: number;
  quantity: number;
  attack: number;
  laserAttack: number;
  plasmaAttack: number;
  ionAttack: number;
  gravitonAttack: number;
  health: number;
  shield: number;
  defense: number;
  speed: number;
  skills: string[];
  is_available: boolean;
}

interface MiningFleetRow {
  id: string;
  name: string;
  total_power_score: number;
  ship_ids: string[];
}

interface HoveredAssetInfo {
  title: string;
  subtitle: string;
  stats: Array<{ label: string; value: string | number }>;
  skills: string[];
}

const NPC_MINING_DEFAULT_SECTORS: MiningSectorConfig[] = [
  {
    id: 'NPC-MIN-01',
    sector_code: 'NPC-MIN-01',
    sector_name: 'SECTOR NPC-MIN-01',
    gc: 'NPC-SECTOR',
    galaxy: 'NPC',
    star_cluster: 'NPC-MINING',
    star_system: 'NPC-01',
    is_minable: true,
    base_travel_seconds: 30,
    base_mining_seconds: 120,
    base_return_seconds: 30,
    base_metal_per_cycle: 600,
    base_crystal_per_cycle: 300,
  },
];

const parseSkillsList = (rawSkills: any): string[] => {
  if (!rawSkills) return [];
  if (Array.isArray(rawSkills)) {
    return rawSkills.map((s) => (typeof s === 'string' ? s.trim() : String(s))).filter(Boolean);
  }
  if (typeof rawSkills === 'object') {
    return Object.entries(rawSkills).map(([k, v]) => `${k}: ${String(v)}`);
  }
  if (typeof rawSkills === 'string') {
    const trimmed = rawSkills.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return parseSkillsList(JSON.parse(trimmed));
      } catch {}
    }
    return trimmed
      .split(/\s*\|\s*|;\s*|\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [String(rawSkills)];
};

const formatSeconds = (totalSec: number): string => {
  if (totalSec <= 0) return '00:00';
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export const MiningView: React.FC<MiningViewProps> = ({
  onBack,
  triggerNotification,
}) => {
  const { playSfx } = useAudioEngine();
  const { isActive: isTutActive, setIsMiningCompleted } = useTutorialStore();

  const [selectedCategory, setSelectedCategory] = useState<MiningCategoryTab>('NAVES');
  const [sectorConfigs, setSectorConfigs] = useState<MiningSectorConfig[]>([]);
  const [discoveredStars, setDiscoveredStars] = useState<UserDiscoveredStar[]>([]);
  const [activeExpeditions, setActiveExpeditions] = useState<ActiveMiningExpedition[]>([]);
  const [userFleets, setUserFleets] = useState<MiningFleetRow[]>([]);
  const [ships, setShips] = useState<MiningAssetItem[]>([]);
  const [astrobots, setAstrobots] = useState<MiningAssetItem[]>([]);
  const [tools, setTools] = useState<MiningAssetItem[]>([]);
  const [consumables, setConsumables] = useState<MiningAssetItem[]>([]);

  const [selectedSector, setSelectedSector] = useState<MiningSectorConfig | null>(null);
  const [selectedFleetId, setSelectedFleetId] = useState<string | null>(null);
  const [selectedShipIds, setSelectedShipIds] = useState<string[]>([]);
  const [selectedAstrobotIds, setSelectedAstrobotIds] = useState<string[]>([]);
  const [selectedToolIds, setSelectedToolIds] = useState<string[]>([]);
  const [selectedConsumableId, setSelectedConsumableId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [popupMode, setPopupMode] = useState<PopupDisplayMode>('AUTO');
  const [hoveredAsset, setHoveredAsset] = useState<HoveredAssetInfo | null>(null);
  const [showHoveredSkills, setShowHoveredSkills] = useState(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [localNow, setLocalNow] = useState<number>(Date.now());
  const [activePlayers15m, setActivePlayers15m] = useState<number>(1);
  const lastHeartbeatTimestampRef = useRef<number>(0);
  const isSyncingRef = useRef<boolean>(false);
  const realtimeTimerRef = useRef<number | null>(null);

  const [isLaunching, setIsLaunching] = useState(false);
  const [recallingExpedition, setRecallingExpedition] =
    useState<ActiveMiningExpedition | null>(null);
  const [isRecalling, setIsRecalling] = useState(false);
  const [claimingExpeditionId, setClaimingExpeditionId] = useState<string | null>(null);
  const [claimRewardDrop, setClaimRewardDrop] = useState<{
    metal: number;
    crystal: number;
    dark_matter: number;
  } | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setLocalNow(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      if (realtimeTimerRef.current) window.clearTimeout(realtimeTimerRef.current);
    };
  }, []);

  const currentNowWithOffset = useMemo(() => localNow + serverOffsetMs, [localNow, serverOffsetMs]);

  const handleCyclePopupMode = () => {
    playSfx(660);
    setPopupMode((prev) => {
      if (prev === 'AUTO') return 'PINNED';
      if (prev === 'PINNED') {
        setHoveredAsset(null);
        setShowHoveredSkills(false);
        return 'OFF';
      }
      return 'AUTO';
    });
  };

  const handlePopupPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      originX: dragOffset.x,
      originY: dragOffset.y,
    };
  };

  const handlePopupPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    setDragOffset({
      x: dragStartRef.current.originX + (e.clientX - dragStartRef.current.pointerX),
      y: dragStartRef.current.originY + (e.clientY - dragStartRef.current.pointerY),
    });
  };

  const handlePopupPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const loadCategoryAssets = useCallback(
    async (
      userId: string,
      userTable: string,
      seedTable: string,
      category: MiningCategoryTab,
      fkCols: string[],
      busyIds: Set<string>
    ): Promise<MiningAssetItem[]> => {
      try {
        const [{ data: userRows, error: uErr }, { data: seedRows }] = await Promise.all([
          supabase.from(userTable).select('*').eq('user_id', userId).limit(150),
          supabase.from(seedTable).select('*').limit(300),
        ]);
        if (uErr || !Array.isArray(userRows) || userRows.length === 0) return [];

        const seedMap = new Map<string, any>();
        (seedRows || []).forEach((s: any) => {
          [
            s.id,
            s.ship_id,
            s.id_ship,
            s.astrobot_id,
            s.tool_id,
            s.consumable_id,
          ].forEach((k) => {
            if (k !== undefined && k !== null && String(k).trim() !== '') {
              seedMap.set(String(k).trim(), s);
            }
          });
        });

        return userRows.map((row: any, idx: number) => {
          const rowId = String(row.id ?? `${category}-${idx}`);
          let fkVal: string | null = null;
          for (const col of fkCols) {
            if (row[col] !== undefined && row[col] !== null && String(row[col]).trim() !== '') {
              fkVal = String(row[col]).trim();
              break;
            }
          }
          const seed = (fkVal && seedMap.get(fkVal)) || seedMap.get(rowId) || {};
          const rawImg =
            seed.image_url ||
            seed.avatar_url ||
            seed.image ||
            row.image_url ||
            row.avatar_url;

          const destroyedFlag =
            row.id_destroyed === 1 ||
            row.id_destroyed === true ||
            row.is_destroyed === true;
          const activeExpBusy =
            busyIds.has(rowId) || (fkVal ? busyIds.has(fkVal) : false);
          const qty = Math.max(1, Number(row.quantity ?? row.amount ?? 1) || 1);

          const atk = Number(seed.attack ?? seed.attack_standard ?? row.attack ?? 0);
          const las = Number(seed.laser_attack ?? seed.attack_laser ?? row.laser_attack ?? 0);
          const pls = Number(seed.plasma_attack ?? seed.attack_plasma ?? row.plasma_attack ?? 0);
          const ion = Number(seed.ion_attack ?? seed.attack_ionic ?? row.ion_attack ?? 0);
          const grv = Number(
            seed.graviton_attack ?? seed.attack_graviton ?? row.graviton_attack ?? 0
          );
          const hp = Number(
            seed.health ?? seed.max_health ?? row.health ?? row.max_health ?? 0
          );
          const shd = Number(seed.shield ?? row.shield ?? 0);
          const def = Number(seed.defense ?? row.defense ?? 0);
          const spd = Number(seed.speed ?? row.speed ?? 0);
          const crg = Number(
            seed.cargo ?? seed.cargo_capacity ?? row.cargo ?? row.cargo_capacity ?? 0
          );
          const pwr = Number(
            seed.combat_power ?? seed.power_score ?? seed.power ?? row.combat_power ?? 0
          );

          return {
            id: rowId,
            seed_id: fkVal || undefined,
            name: String(
              row.custom_name ||
                seed.ship_name ||
                seed.name_ship ||
                seed.name ||
                `${category} #${fkVal || rowId.slice(0, 6)}`
            ),
            category,
            rarity: String(seed.rarity || row.rarity || 'Common'),
            role: String(seed.ship_role || seed.role || category),
            avatar_url: rawImg
              ? normalizeStorageUrl(resolveImageUrl(rawImg))
              : FALLBACK_HOLOGRAM_SVG,
            power: pwr,
            cargo: crg,
            quantity: qty,
            attack: atk,
            laserAttack: las,
            plasmaAttack: pls,
            ionAttack: ion,
            gravitonAttack: grv,
            health: hp,
            shield: shd,
            defense: def,
            speed: spd,
            skills: parseSkillsList(seed.skills ?? row.skills),
            is_available: !destroyedFlag && !activeExpBusy,
          };
        });
      } catch {
        return [];
      }
    },
    []
  );

  const syncMiningData = useCallback(async () => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const authUser = session?.user;
      if (!authUser) return;

      const [sectors, stars, expeditions, fleetsRes] = await Promise.all([
        miningService.fetchMiningSectorConfigs().catch(() => []),
        miningService.fetchUserDiscoveredStars(authUser.id).catch(() => []),
        miningService.fetchActiveMiningExpeditions(authUser.id).catch(() => []),
        supabase
          .from('fleets')
          .select('*')
          .eq('user_id', authUser.id)
          .order('created_at', { ascending: false })
          .limit(30),
      ]);

      setSectorConfigs(sectors || []);
      setDiscoveredStars(stars || []);
      setActiveExpeditions(expeditions || []);

      const busyIds = new Set<string>();
      (expeditions || []).forEach((exp) => {
        if (upperSafe(exp.status) === 'CLAIMED') return;
        if (exp.ship_id) busyIds.add(String(exp.ship_id));
        if (exp.tool_id) busyIds.add(String(exp.tool_id));
        if (Array.isArray(exp.ship_ids)) {
          exp.ship_ids.forEach((sid) => sid && busyIds.add(String(sid)));
        }
        if (Array.isArray(exp.equipped_assets)) {
          exp.equipped_assets.forEach((a: any) => a?.id && busyIds.add(String(a.id)));
        }
      });

      const [shipsData, astrobotsData, toolsData, consumablesData] = await Promise.all([
        loadCategoryAssets(
          authUser.id,
          'user_ships',
          'seed_ships',
          'NAVES',
          ['ship_id', 'id_ship', 'id'],
          busyIds
        ),
        loadCategoryAssets(
          authUser.id,
          'user_astrobots',
          'seed_astrobots',
          'ASTROBOTS',
          ['astrobot_id', 'id'],
          busyIds
        ),
        loadCategoryAssets(
          authUser.id,
          'user_tools',
          'seed_tools',
          'TOOLS',
          ['tool_id', 'id'],
          busyIds
        ),
        loadCategoryAssets(
          authUser.id,
          'user_consumibles',
          'seed_consumables',
          'CONSUMIBLES',
          ['consumable_id', 'id'],
          busyIds
        ),
      ]);

      setShips(shipsData);
      setAstrobots(astrobotsData);
      setTools(toolsData);
      setConsumables(consumablesData);

      setUserFleets(
        Array.isArray(fleetsRes.data)
          ? fleetsRes.data.map((f: any) => ({
              id: String(f.id),
              name: String(f.name || 'Flota'),
              total_power_score: Number(f.total_power_score ?? 0),
              ship_ids: Array.isArray(f.ship_ids) ? f.ship_ids.map(String) : [],
            }))
          : []
      );
    } finally {
      isSyncingRef.current = false;
    }
  }, [loadCategoryAssets]);

  const performHeartbeat = useCallback(async () => {
    const nowMs = Date.now();
    if (nowMs - lastHeartbeatTimestampRef.current < 60000) return;
    lastHeartbeatTimestampRef.current = nowMs;
    const res = await miningService.heartbeatActivePlayer();
    setActivePlayers15m(res.active_players_15m);
    setServerOffsetMs(res.server_time_ms - nowMs);
  }, []);

  useEffect(() => {
    syncMiningData();
    performHeartbeat();
    const iv = setInterval(performHeartbeat, 60000);

    let channel: any;
    let active = true;
    supabase.auth.getSession().then(({ data: { session } }) => {
      const uid = session?.user?.id;
      if (!uid || !active) return;
      channel = supabase
        .channel(`mining_view_sync_${uid}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'active_expeditions', filter: `user_id=eq.${uid}` },
          () => {
            if (realtimeTimerRef.current) window.clearTimeout(realtimeTimerRef.current);
            realtimeTimerRef.current = window.setTimeout(() => syncMiningData(), 250);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'mining_sector_configs' },
          () => {
            if (realtimeTimerRef.current) window.clearTimeout(realtimeTimerRef.current);
            realtimeTimerRef.current = window.setTimeout(() => syncMiningData(), 250);
          }
        )
        .subscribe();
    });

    return () => {
      active = false;
      clearInterval(iv);
      if (channel) supabase.removeChannel(channel);
    };
  }, [syncMiningData, performHeartbeat]);

  const combinedSectors = useMemo(() => {
    const configMap = new Map<string, MiningSectorConfig>();
    (sectorConfigs || []).forEach((cfg) => {
      configMap.set(lowerSafe(cfg.sector_code), cfg);
      configMap.set(lowerSafe(cfg.sector_name), cfg);
      configMap.set(lowerSafe(cfg.id), cfg);
    });

    const list: MiningSectorConfig[] = [];
    if (discoveredStars && discoveredStars.length > 0) {
      discoveredStars.forEach((star, idx) => {
        const starCode = String(star.star_id || `STAR-${idx}`);
        const starLabel = String(star.star_name || star.star_id || 'SECTOR');
        const matched =
          configMap.get(lowerSafe(starLabel)) ||
          configMap.get(lowerSafe(starCode)) ||
          configMap.get(lowerSafe(star.cluster));
        list.push(
          matched || {
            id: starCode,
            sector_code: starCode,
            sector_name: starLabel,
            gc: String(star.cluster || 'CLUSTER'),
            is_minable: true,
            base_travel_seconds: 300,
            base_mining_seconds: 900,
            base_return_seconds: 300,
            base_metal_per_cycle: 1000,
            base_crystal_per_cycle: 500,
          }
        );
      });
    } else {
      list.push(...(sectorConfigs || []));
    }

    NPC_MINING_DEFAULT_SECTORS.forEach((npc) => {
      const existingIdx = list.findIndex(
        (s) => upperSafe(s.sector_code) === upperSafe(npc.sector_code)
      );
      if (existingIdx === -1) {
        list.unshift(npc);
      } else {
        list[existingIdx] = { ...list[existingIdx], is_minable: true };
      }
    });

    return list.filter((s) => {
      const codeUpper = upperSafe(s.sector_code);
      if (
        codeUpper.startsWith('NPC-MIN-02') ||
        codeUpper.startsWith('NPC-MIN-03') ||
        codeUpper.startsWith('NPC-MIN-04')
      ) {
        return false;
      }
      const isTut =
        codeUpper.startsWith('TUT-STAR-') ||
        upperSafe(s.gc) === 'TUTORIAL-SIM' ||
        upperSafe(s.sector_name).includes('[TUTORIAL]');
      return isTutActive ? true : !isTut;
    });
  }, [discoveredStars, sectorConfigs, isTutActive]);

  const activeSector = useMemo(() => {
    if (selectedSector) return { ...selectedSector, is_minable: true };
    const found = combinedSectors.find((s) => s.is_minable) || combinedSectors[0] || null;
    return found ? { ...found, is_minable: true } : null;
  }, [selectedSector, combinedSectors]);

  const allUnits = useMemo(() => [...ships, ...astrobots], [ships, astrobots]);
  const selectedUnitsList = useMemo(
    () =>
      allUnits.filter(
        (u) => selectedShipIds.includes(u.id) || selectedAstrobotIds.includes(u.id)
      ),
    [allUnits, selectedShipIds, selectedAstrobotIds]
  );
  const selectedToolsList = useMemo(
    () => tools.filter((t) => selectedToolIds.includes(t.id)),
    [tools, selectedToolIds]
  );
  const selectedConsumableObj = useMemo(
    () =>
      selectedConsumableId
        ? consumables.find((c) => c.id === selectedConsumableId) || null
        : null,
    [consumables, selectedConsumableId]
  );
  const selectedExtrasList = useMemo(
    () => [...selectedToolsList, ...(selectedConsumableObj ? [selectedConsumableObj] : [])],
    [selectedToolsList, selectedConsumableObj]
  );

  const totalCargo = useMemo(
    () =>
      selectedUnitsList.reduce((acc, u) => acc + Number(u.cargo || 0), 0) +
      selectedToolsList.reduce((acc, t) => acc + Number(t.cargo || 0), 0),
    [selectedUnitsList, selectedToolsList]
  );

  const totalPower = useMemo(
    () => selectedUnitsList.reduce((acc, u) => acc + Number(u.power || 0), 0),
    [selectedUnitsList]
  );

  const buildHoverInfo = (item: MiningAssetItem): HoveredAssetInfo => ({
    title: item.name,
    subtitle: `${upperSafe(item.rarity)} • ${upperSafe(item.category)} • ${upperSafe(item.role)}`,
    stats: [
      { label: 'PWR', value: item.power },
      { label: 'CARGA', value: `${item.cargo} U` },
      { label: 'CANT.', value: `x${item.quantity}` },
      { label: 'ATK', value: item.attack },
      { label: 'LÁSER', value: item.laserAttack },
      { label: 'PLASMA', value: item.plasmaAttack },
      { label: 'IÓN', value: item.ionAttack },
      { label: 'GRAVITÓN', value: item.gravitonAttack },
      { label: 'HP', value: item.health },
      { label: 'SHD', value: item.shield },
      { label: 'DEF', value: item.defense },
      { label: 'VEL', value: item.speed },
    ],
    skills: item.skills,
  });

  const handleHoverAsset = (info: HoveredAssetInfo) => {
    if (popupMode !== 'AUTO') return;
    setHoveredAsset(info);
  };

  const handleClickAssetPopup = (info: HoveredAssetInfo) => {
    if (popupMode !== 'PINNED') return;
    setHoveredAsset(info);
  };

  const toggleAssetByCategory = (item: MiningAssetItem) => {
    if (!item.is_available) {
      playSfx(300);
      return;
    }
    playSfx(660);
    handleClickAssetPopup(buildHoverInfo(item));

    if (item.category === 'NAVES') {
      setSelectedShipIds((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
      );
    } else if (item.category === 'ASTROBOTS') {
      setSelectedAstrobotIds((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
      );
    } else if (item.category === 'TOOLS') {
      setSelectedToolIds((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
      );
    } else if (item.category === 'CONSUMIBLES') {
      setSelectedConsumableId((prev) => (prev === item.id ? null : item.id));
    }
  };

  const handleSelectFleetPreset = (fleet: MiningFleetRow) => {
    playSfx(660);
    if (selectedFleetId === fleet.id) {
      setSelectedFleetId(null);
      setSelectedShipIds([]);
      return;
    }
    setSelectedFleetId(fleet.id);
    setSelectedShipIds(
      fleet.ship_ids.filter((id) =>
        ships.some((s) => (s.id === id || s.seed_id === id) && s.is_available)
      )
    );
  };

  const handleLaunchMining = async () => {
    if (!activeSector) {
      triggerNotification?.('⛔ SELECCIONA UN SECTOR MINABLE DESTINO');
      return;
    }
    const validShipIds = selectedShipIds.filter((id) =>
      ships.some((s) => s.id === id && s.is_available)
    );
    if (validShipIds.length === 0) {
      triggerNotification?.('⛔ SELECCIONA AL MENOS UNA NAVE DISPONIBLE');
      return;
    }

    setIsLaunching(true);
    playSfx(1200);
    try {
      const { data, error } = await miningService.launchMiningExpeditionSecure(
        activeSector.sector_code,
        validShipIds,
        selectedToolIds[0] || null
      );
      if (error) throw new Error(error.message);
      if (data && data.success === false) {
        throw new Error(data.error || data.message || 'Error al iniciar minería.');
      }

      playSfx(1400);
      triggerNotification?.(`⛏️ MINERÍA DESPLEGADA EN ${upperSafe(activeSector.sector_name)}`);
      setSelectedShipIds([]);
      setSelectedAstrobotIds([]);
      setSelectedToolIds([]);
      setSelectedConsumableId(null);
      setSelectedFleetId(null);
      window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
      await syncMiningData();
    } catch (err: any) {
      playSfx(300);
      triggerNotification?.(`⛔ ERROR AL DESPLEGAR: ${err?.message || 'Error'}`);
    } finally {
      setIsLaunching(false);
    }
  };

  const handleConfirmRecall = async () => {
    if (!recallingExpedition) return;
    setIsRecalling(true);
    playSfx(880);
    try {
      const { data, error } = await miningService.recallMiningExpeditionSecure(
        recallingExpedition.id
      );
      if (error) throw error;
      if (data && data.success === false) throw new Error(data.error || 'Error en retorno.');

      playSfx(1200);
      if (isTutActive) setIsMiningCompleted(true);
      setRecallingExpedition(null);
      await syncMiningData();
    } catch (err: any) {
      playSfx(300);
      triggerNotification?.(`⛔ ERROR EN RETORNO: ${err?.message || 'Error'}`);
    } finally {
      setIsRecalling(false);
    }
  };

  const handleClaimMiningRewards = async (exp: ActiveMiningExpedition) => {
    setClaimingExpeditionId(exp.id);
    playSfx(1000);
    try {
      await miningService.syncMiningExpeditionState(exp.id);
      const { data, error } = await miningService.claimMiningExpeditionSecure(exp.id);
      if (error) throw error;
      if (data && data.success === false) throw new Error(data.error || 'Error al reclamar.');

      playSfx(1400);
      setClaimRewardDrop({
        metal: Number(data?.metal_mined ?? exp.banked_metal ?? exp.extracted_metal ?? 0),
        crystal: Number(data?.crystal_mined ?? exp.banked_crystal ?? exp.extracted_crystal ?? 0),
        dark_matter: Number(data?.dark_matter_mined ?? 0),
      });
      if (isTutActive) setIsMiningCompleted(true);
      window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
      await syncMiningData();
    } catch (err: any) {
      playSfx(300);
      triggerNotification?.(`⛔ ERROR AL RECLAMAR: ${err?.message || 'Error'}`);
    } finally {
      setClaimingExpeditionId(null);
    }
  };

  const filteredFleets = useMemo(() => {
    if (!searchQuery.trim()) return userFleets;
    const q = lowerSafe(searchQuery);
    return userFleets.filter((f) => lowerSafe(f.name).includes(q));
  }, [userFleets, searchQuery]);

  const filteredCategoryItems = useMemo(() => {
    const source =
      selectedCategory === 'NAVES'
        ? ships
        : selectedCategory === 'ASTROBOTS'
        ? astrobots
        : selectedCategory === 'TOOLS'
        ? tools
        : consumables;
    if (!searchQuery.trim()) return source;
    const q = lowerSafe(searchQuery);
    return source.filter(
      (i) => lowerSafe(i.name).includes(q) || lowerSafe(i.rarity).includes(q)
    );
  }, [selectedCategory, ships, astrobots, tools, consumables, searchQuery]);

  const currentCategoryCount =
    selectedCategory === 'FLOTA' ? filteredFleets.length : filteredCategoryItems.length;

  const popupModeLabel =
    popupMode === 'AUTO'
      ? 'FICHA: AUTO'
      : popupMode === 'PINNED'
      ? 'FICHA: FIJADA'
      : 'FICHA: OFF';

  return (
    <div className="relative w-full h-full max-h-full flex flex-col overflow-hidden bg-[#04080e]/95 border border-cyan-500/35 rounded-md p-2 font-mono text-left select-none text-white gap-2">
      {popupMode !== 'OFF' && hoveredAsset && (
        <div
          onPointerDown={handlePopupPointerDown}
          onPointerMove={handlePopupPointerMove}
          onPointerUp={handlePopupPointerUp}
          style={{
            transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
            top: '64px',
            right: '56px',
          }}
          className="fixed z-[9999] w-[25rem] max-h-[82vh] overflow-y-auto bg-[#05101a]/98 border border-cyan-400/75 rounded-lg p-3 shadow-[0_0_25px_rgba(0,242,255,0.25)] text-left"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-cyan-500/20 cursor-grab active:cursor-grabbing">
            <div className="flex items-center gap-1.5 text-[9px] font-black text-cyan-300 uppercase">
              <GripHorizontal className="w-3.5 h-3.5 text-cyan-400" />
              <span>{popupMode === 'PINNED' ? 'FICHA FIJADA • ARRASTRAR' : 'ARRASTRAR FICHA'}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setHoveredAsset(null);
                setShowHoveredSkills(false);
              }}
              className="p-0.5 rounded text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="text-xs font-black text-cyan-200 uppercase break-words">
            {hoveredAsset.title}
          </div>
          <div className="text-[9.5px] text-zinc-400 uppercase break-words">
            {hoveredAsset.subtitle}
          </div>

          <div className="grid grid-cols-2 gap-1 text-[10px] my-2">
            {hoveredAsset.stats.map((st) => (
              <div
                key={st.label}
                className="flex justify-between items-center bg-[#040910] border border-cyan-500/15 rounded px-1.5 py-0.5"
              >
                <span className="text-zinc-400">{st.label}</span>
                <strong className="text-cyan-200">{st.value}</strong>
              </div>
            ))}
          </div>

          <div className="border-t border-cyan-500/20 pt-2 flex items-center justify-between gap-2">
            <span className="text-[9px] font-black text-amber-300 uppercase">
              SKILLS ({hoveredAsset.skills.length})
            </span>
            <button
              type="button"
              onClick={() => {
                playSfx(660);
                setShowHoveredSkills((v) => !v);
              }}
              className="px-2 py-0.5 rounded bg-purple-950/80 hover:bg-purple-900 border border-purple-400/60 text-[9px] font-black text-purple-200 uppercase cursor-pointer"
            >
              {showHoveredSkills ? 'OCULTAR SKILLS' : 'VER SKILLS'}
            </button>
          </div>

          {showHoveredSkills && (
            <div className="mt-2 pt-1.5 border-t border-purple-500/20 space-y-1.5">
              {hoveredAsset.skills.length === 0 ? (
                <span className="text-[9px] text-zinc-500 uppercase">SIN SKILLS REGISTRADAS</span>
              ) : (
                hoveredAsset.skills.map((sk, idx) => (
                  <div
                    key={idx}
                    className="p-2 rounded bg-purple-950/65 border border-purple-500/45 text-[9px] text-white uppercase"
                  >
                    {sk}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      <div className="min-h-[38px] lg:min-h-[48px] shrink-0 bg-[#050d16] border border-cyan-500/30 rounded px-2 py-1 lg:px-3 lg:py-1.5 flex items-center justify-between gap-1.5 lg:gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                playSfx(440);
                onBack();
              }}
              className="w-7 h-7 rounded bg-[#040910] border border-cyan-500/25 hover:border-cyan-300 flex items-center justify-center text-cyan-300 cursor-pointer shrink-0"
              title="Volver"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="text-[10px] tracking-[0.18em] text-amber-300/85 uppercase leading-none truncate">
              COMANDO DE OPERACIONES • SECTOR MINERO • EXTRACCIÓN ORBITAL
            </div>
            <h1 className="text-sm sm:text-base font-black tracking-[0.12em] text-cyan-200 uppercase mt-0.5 leading-tight truncate">
              MINERÍA ORBITAL Y EXTRACCIÓN
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded bg-[#040910] border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
            <Users className="w-3.5 h-3.5" />
            <span>{activePlayers15m}</span>
          </div>

          <button
            type="button"
            onClick={handleCyclePopupMode}
            className={`px-3 py-1.5 rounded text-[10px] font-black tracking-wider uppercase cursor-pointer border transition-colors ${
              popupMode === 'PINNED'
                ? 'bg-purple-950/80 border-purple-400 text-purple-200'
                : popupMode === 'OFF'
                ? 'bg-zinc-900 border-zinc-600 text-zinc-400'
                : 'bg-[#040910] border-cyan-500/25 text-cyan-300 hover:border-cyan-400'
            }`}
          >
            {popupModeLabel}
          </button>

          <button
            type="button"
            onClick={() => {
              playSfx(660);
              syncMiningData();
              performHeartbeat();
            }}
            className="p-1.5 rounded bg-[#040910] border border-cyan-500/25 text-cyan-300 hover:border-cyan-300 cursor-pointer"
            title="Sincronizar"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-[180px_minmax(0,1fr)] lg:grid-cols-12 gap-1.5 lg:gap-2 overflow-hidden">
        <div className="lg:col-span-3 h-full min-h-0 bg-[#050d16] border border-cyan-500/30 rounded p-1.5 lg:p-2.5 pb-14 lg:pb-2.5 flex flex-col justify-between gap-1.5 lg:gap-2 overflow-y-auto custom-scrollbar">
          <div className="space-y-1 shrink-0">
            <div className="text-[8.5px] lg:text-[10px] font-black tracking-[0.14em] lg:tracking-[0.16em] text-cyan-300 uppercase">
              SELECCIONAR CATEGORÍA
            </div>
            <div className="space-y-0.5 lg:space-y-1">
              {(
                [
                  { id: 'FLOTA', label: 'FLOTA', icon: Layers },
                  { id: 'NAVES', label: 'NAVES', icon: Rocket },
                  { id: 'ASTROBOTS', label: 'ASTROBOTS', icon: Bot },
                  { id: 'TOOLS', label: 'TOOLS', icon: Wrench },
                  { id: 'CONSUMIBLES', label: 'CONSUMIBLES', icon: PackageCheck },
                ] as const
              ).map((cat) => {
                const IconComp = cat.icon;
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      playSfx(660);
                      setSelectedCategory(cat.id);
                    }}
                    className={`w-full rounded border px-2 py-1 lg:px-2.5 lg:py-1.5 flex items-center gap-1.5 lg:gap-2 text-[8.5px] lg:text-[10px] font-black uppercase cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#082234] border-cyan-400 text-cyan-200'
                        : 'bg-[#040910] border-cyan-500/15 text-zinc-300 hover:border-cyan-400/40'
                    }`}
                  >
                    <IconComp className="w-3 h-3 lg:w-3.5 lg:h-3.5 text-cyan-300 shrink-0" />
                    <span className="truncate">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-h-[70px] flex flex-col gap-1 overflow-hidden">
            <span className="text-[8.5px] lg:text-[9.5px] font-black tracking-[0.12em] lg:tracking-[0.14em] text-cyan-300/85 uppercase shrink-0">
              SECTOR MINABLE ({combinedSectors.length})
            </span>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5 custom-scrollbar">
              {combinedSectors.map((sec) => {
                const isPicked = activeSector?.sector_code === sec.sector_code;
                const isTutStar =
                  isTutActive &&
                  (upperSafe(sec.sector_code).startsWith('TUT-STAR-') ||
                    upperSafe(sec.sector_name).includes('[TUTORIAL]'));
                return (
                  <button
                    key={sec.sector_code}
                    type="button"
                    data-tutorial-id={isTutStar ? 'gd-tut-mining-sector-tutorial' : undefined}
                    onClick={() => {
                      playSfx(660);
                      setSelectedSector(sec);
                    }}
                    className={`w-full rounded border px-2 py-1.5 text-left cursor-pointer transition-colors ${
                      isPicked
                        ? 'bg-[#082234] border-cyan-400 text-white'
                        : 'bg-[#040910] border-cyan-500/15 text-zinc-300 hover:border-cyan-400/40'
                    }`}
                  >
                    <div className="text-[10px] font-black truncate">{sec.sector_name}</div>
                    <div className="flex justify-between text-[8.5px] text-zinc-400 mt-0.5">
                      <span>MINABLE</span>
                      <span className="text-amber-300">
                        {formatSeconds(sec.base_mining_seconds || 900)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="shrink-0 space-y-1.5 border-t border-cyan-500/20 pt-2">
            <div className="bg-[#040910] border border-cyan-500/15 rounded p-2 space-y-1 text-[10px]">
              <div className="text-[8.5px] font-black tracking-[0.14em] text-cyan-300/80 uppercase">
                CAPACIDAD (CARGA: {totalCargo.toLocaleString()} U)
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Poder flota:</span>
                <strong className="text-cyan-300">{totalPower.toLocaleString()} POW</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Ciclo base:</span>
                <strong className="text-amber-300">
                  {formatSeconds(activeSector?.base_mining_seconds || 900)}
                </strong>
              </div>
            </div>

            <button
              type="button"
              data-tutorial-id="gd-tut-mining-launch"
              disabled={isLaunching || selectedShipIds.length === 0 || !activeSector}
              onClick={handleLaunchMining}
              className="w-full py-2.5 rounded bg-gradient-to-r from-teal-400 to-sky-500 hover:brightness-110 disabled:opacity-50 text-[#04080e] font-black text-[10.5px] tracking-[0.14em] uppercase cursor-pointer transition-all"
            >
              {isLaunching
                ? 'DESPLEGANDO...'
                : `DESPLEGAR MINERÍA (${selectedShipIds.length})`}
            </button>
          </div>
        </div>

        <div className="lg:col-span-9 h-full min-h-0 flex flex-col gap-1.5 lg:gap-2 overflow-hidden">
          <div className="h-[52%] min-h-0 bg-[#050d16] border border-cyan-500/30 rounded p-1.5 lg:p-2.5 flex flex-col gap-1.5 lg:gap-2 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-black tracking-[0.14em] text-cyan-300 uppercase">
                  DISPONIBLES: {selectedCategory} ({currentCategoryCount})
                </span>
                <span className="text-[9.5px] text-zinc-400 uppercase hidden sm:inline">
                  • PODER: <strong className="text-cyan-200">{totalPower.toLocaleString()}</strong>
                </span>
              </div>

              <div className="relative w-44 sm:w-56">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="BUSCAR POR NOMBRE..."
                  className="w-full bg-[#040910] border border-cyan-500/25 focus:border-cyan-400 rounded py-1 pl-7 pr-2.5 text-[10px] text-white placeholder-zinc-500 uppercase outline-none"
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 custom-scrollbar">
              {selectedCategory === 'FLOTA' ? (
                filteredFleets.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-[10.5px] text-zinc-500 uppercase">
                    NO HAY FLOTAS REGISTRADAS EN TU PERFIL
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {filteredFleets.map((fleet) => (
                      <button
                        key={fleet.id}
                        type="button"
                        onClick={() => handleSelectFleetPreset(fleet)}
                        className={`rounded border px-3 py-2 flex flex-col justify-between gap-1 text-left cursor-pointer ${
                          selectedFleetId === fleet.id
                            ? 'bg-[#082234] border-cyan-400'
                            : 'bg-[#040910] border-cyan-500/15 hover:border-cyan-400/45'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-black text-white uppercase truncate">
                            {fleet.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#071521] border border-cyan-500/25 text-[8.5px] font-black text-cyan-200">
                            {fleet.ship_ids.length} NAVES
                          </span>
                        </div>
                        <span className="text-[9px] text-cyan-300 font-bold uppercase">
                          PODER: {fleet.total_power_score.toLocaleString()} POW
                        </span>
                      </button>
                    ))}
                  </div>
                )
              ) : filteredCategoryItems.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[10.5px] text-zinc-500 uppercase">
                  NO HAY ACTIVOS EN {selectedCategory}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2">
                  {filteredCategoryItems.map((item, idx) => {
                    const isPicked =
                      item.category === 'NAVES'
                        ? selectedShipIds.includes(item.id)
                        : item.category === 'ASTROBOTS'
                        ? selectedAstrobotIds.includes(item.id)
                        : item.category === 'TOOLS'
                        ? selectedToolIds.includes(item.id)
                        : selectedConsumableId === item.id;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-tutorial-id={
                          idx === 0 && item.category === 'NAVES'
                            ? 'gd-tut-mining-first-ship'
                            : undefined
                        }
                        disabled={!item.is_available}
                        onMouseEnter={() => handleHoverAsset(buildHoverInfo(item))}
                        onClick={() => toggleAssetByCategory(item)}
                        className={`rounded border px-2.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-all disabled:opacity-45 disabled:cursor-not-allowed ${
                          isPicked
                            ? 'bg-[#082234] border-cyan-400 shadow-[inset_0_0_10px_rgba(0,242,255,0.18)]'
                            : 'bg-[#040910] border-cyan-500/15 hover:border-cyan-400/45'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded bg-[#050d16] border border-cyan-500/20 overflow-hidden shrink-0 flex items-center justify-center">
                            <CachedImage
                              src={item.avatar_url}
                              fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-black text-white truncate">
                              {item.name}
                            </div>
                            <div className="text-[8.5px] text-zinc-400 uppercase truncate">
                              {upperSafe(item.rarity)} • CARGA {item.cargo} U
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-black shrink-0 ${
                            isPicked
                              ? 'bg-cyan-400 text-[#04080e]'
                              : 'bg-[#0b1520] text-amber-300 border border-amber-500/25'
                          }`}
                        >
                          {isPicked ? <Check className="w-3 h-3" /> : `x${item.quantity}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 bg-[#050d16] border border-cyan-500/30 rounded p-1.5 lg:p-2.5 flex flex-col gap-1.5 lg:gap-2 overflow-hidden">
            <div className="flex items-center justify-between text-[10.5px] font-black tracking-[0.14em] uppercase leading-none shrink-0">
              <span className="text-cyan-300">
                ACTIVOS SELECCIONADOS PARA DESPLIEGUE (
                {selectedUnitsList.length + selectedExtrasList.length})
              </span>
              <span className="text-[9.5px] text-zinc-400">
                VUELOS ACTIVOS: {activeExpeditions.length}
              </span>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2 overflow-hidden">
              <div className="md:col-span-6 bg-[#040910] border border-cyan-500/20 rounded p-2 flex flex-col overflow-hidden">
                <span className="text-[9.5px] font-black text-cyan-300/90 uppercase mb-1.5 shrink-0">
                  UNIDADES SELECCIONADAS ({selectedUnitsList.length})
                </span>
                <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
                  {selectedUnitsList.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-[10px] text-zinc-500 uppercase">
                      SIN UNIDADES SELECCIONADAS
                    </div>
                  ) : (
                    selectedUnitsList.map((unit) => (
                      <div
                        key={unit.id}
                        onMouseEnter={() => handleHoverAsset(buildHoverInfo(unit))}
                        onClick={() => handleClickAssetPopup(buildHoverInfo(unit))}
                        className="rounded border border-cyan-400/50 bg-[#071826] p-2 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-black text-white truncate">
                            {unit.name}
                          </div>
                          <div className="text-[8.5px] text-amber-300 uppercase">
                            CARGA: {unit.cargo} U
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleAssetByCategory(unit);
                          }}
                          className="p-1 rounded bg-[#040910] border border-cyan-500/25 text-zinc-300 hover:text-rose-300 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="md:col-span-6 bg-[#040910] border border-amber-500/20 rounded p-2 flex flex-col overflow-hidden">
                <span className="text-[9.5px] font-black text-amber-300/90 uppercase mb-1.5 shrink-0">
                  TOOLS & CONSUMIBLES ({selectedExtrasList.length}) / OPERACIONES
                </span>
                <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
                  {selectedExtrasList.map((ext) => (
                    <div
                      key={ext.id}
                      onMouseEnter={() => handleHoverAsset(buildHoverInfo(ext))}
                      onClick={() => handleClickAssetPopup(buildHoverInfo(ext))}
                      className="w-full rounded border border-amber-400/60 bg-[#171105] p-1.5 flex items-center justify-between gap-2 cursor-pointer text-[9.5px]"
                    >
                      <span className="font-black text-amber-200 truncate">{ext.name}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleAssetByCategory(ext);
                        }}
                        className="p-1 text-amber-300 hover:text-rose-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {activeExpeditions.map((exp) => {
                    const remainingSec = Math.max(
                      0,
                      Math.floor(
                        (new Date(exp.estimated_return_time).getTime() - currentNowWithOffset) /
                          1000
                      )
                    );
                    const isFinished =
                      remainingSec === 0 ||
                      exp.status === 'FINISHED' ||
                      exp.status === 'SUCCESS';
                    return (
                      <div
                        key={exp.id}
                        className="rounded border border-cyan-500/20 bg-[#060e18] px-2 py-1.5 flex items-center justify-between gap-2 text-[9px]"
                      >
                        <div className="truncate">
                          <span className="font-bold text-white uppercase">
                            {upperSafe(exp.sector_name)}
                          </span>{' '}
                          <span className="text-cyan-300">
                            {isFinished ? 'LISTA' : formatSeconds(remainingSec)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {!isFinished && exp.status !== 'RETURNING' && !exp.recalled_at && (
                            <button
                              type="button"
                              onClick={() => setRecallingExpedition(exp)}
                              className="px-2 py-0.5 rounded bg-red-950/70 border border-red-500/50 text-red-300 text-[7.5px] font-black uppercase cursor-pointer"
                            >
                              RECALL
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={!isFinished || claimingExpeditionId === exp.id}
                            onClick={() => handleClaimMiningRewards(exp)}
                            className="px-2 py-0.5 rounded bg-emerald-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-[#04080e] text-[7.5px] font-black uppercase cursor-pointer"
                          >
                            RECLAMAR
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="shrink-0 bg-[#040910] border border-cyan-500/25 rounded px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[9.5px] font-black uppercase">
              <div className="flex items-center gap-2">
                <span className="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-500/40 text-amber-300">
                  LOGÍSTICA
                </span>
                <span className="text-amber-200 flex items-center gap-1">
                  <Package className="w-3 h-3 text-amber-400" /> {totalCargo.toLocaleString()}{' '}
                  <span className="text-zinc-500">U</span>
                </span>
              </div>
              <div className="flex items-center gap-2 text-cyan-300">
                <Clock className="w-3 h-3" />
                <span>
                  SECTOR: {activeSector ? upperSafe(activeSector.sector_name) : 'NINGUNO'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {recallingExpedition && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[10000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-[#0a0505] border-2 border-red-500/80 rounded-2xl p-4 text-left font-mono text-white"
            >
              <div className="flex items-center gap-2 text-red-400 border-b border-red-900/60 pb-2 mb-3">
                <AlertTriangle className="w-5 h-5 text-red-500" />
                <h3 className="text-xs font-black uppercase tracking-wider">
                  CONFIRMAR RETORNO (RECALL)
                </h3>
              </div>
              <p className="text-[9px] text-zinc-300 leading-relaxed uppercase mb-4">
                La flota abortará su misión en{' '}
                <strong className="text-white">{upperSafe(recallingExpedition.sector_name)}</strong>{' '}
                y regresará con el botín consolidado en servidor.
              </p>
              <div className="flex items-center justify-end gap-2">
                <button
                  disabled={isRecalling}
                  onClick={() => setRecallingExpedition(null)}
                  className="px-3 py-1.5 bg-black/60 border border-zinc-700 text-zinc-300 text-[8.5px] font-bold uppercase rounded-lg cursor-pointer"
                >
                  CANCELAR
                </button>
                <button
                  disabled={isRecalling}
                  onClick={handleConfirmRecall}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-500 text-white text-[8.5px] font-black uppercase rounded-lg cursor-pointer"
                >
                  {isRecalling ? 'TRANSMITIENDO...' : 'CONFIRMAR RETORNO'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {claimRewardDrop && (
          <div className="fixed inset-0 bg-black/85 backdrop-blur-md z-[10000] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-sm bg-[#050b14] border-2 border-cyan-400 rounded-2xl p-4 text-center font-mono text-white"
            >
              <h3 className="text-sm font-black text-white uppercase tracking-wider mb-3">
                BOTÍN MINERO CONSOLIDADO
              </h3>
              <div className="space-y-1.5 mb-4 text-[9px]">
                <div className="bg-black/60 border border-cyan-950 p-2 rounded-lg flex justify-between">
                  <span className="text-zinc-400 uppercase font-bold">METAL</span>
                  <span className="text-cyan-300 font-black">
                    +{claimRewardDrop.metal.toLocaleString()}
                  </span>
                </div>
                <div className="bg-black/60 border border-cyan-950 p-2 rounded-lg flex justify-between">
                  <span className="text-zinc-400 uppercase font-bold">CRISTAL</span>
                  <span className="text-purple-300 font-black">
                    +{claimRewardDrop.crystal.toLocaleString()}
                  </span>
                </div>
                {claimRewardDrop.dark_matter > 0 && (
                  <div className="bg-black/60 border border-cyan-950 p-2 rounded-lg flex justify-between">
                    <span className="text-zinc-400 uppercase font-bold">MATERIA OSCURA</span>
                    <span className="text-emerald-400 font-black">
                      +{claimRewardDrop.dark_matter.toLocaleString()}
                    </span>
                  </div>
                )}
              </div>
              <button
                onClick={() => setClaimRewardDrop(null)}
                className="w-full py-2 bg-cyan-500 hover:bg-cyan-400 text-black font-black text-[9px] uppercase rounded-lg cursor-pointer"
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