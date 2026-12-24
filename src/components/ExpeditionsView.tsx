import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CornerUpLeft,
  X,
  Search,
  Lock,
  MapPin,
  Wrench,
  Bot,
  FileText,
  Package,
  Radio,
  Box,
  Trash2,
  Rocket,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Swords,
  Pickaxe,
  Wand2,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { useFleetLicense, hasFleetLicense } from '../hooks/useFleetLicense';
import { GalaxyFrame } from './CanView';
import { stackAssets } from '../utils/assetStacker';
import { useTutorialStore } from '../store/useTutorialStore';
import { MiningView } from './MiningView';
import { DominationView } from './DominationView';
import { isDominationExpeditionRow } from '../services/dominationService';
import {
  miningService,
  Block2EconomyAndTravelTelemetry,
} from '../services/miningService';
import {
  computeLocalExpeditionModifiers,
  Block3ExpeditionSkillsResult,
} from '../services/expeditionsSkillService';
import { getCachedSkillCatalogs, SkillCatalogsCache } from '../lib/gameCache';

export interface Asset {
  id: string;
  seed_id?: string;
  name: string;
  type: 'Naves' | 'Astrobots' | 'Tools' | 'Consumibles' | 'Licencia' | string;
  rarity: string;
  collection: string;
  image_url?: string;
  is_nft?: boolean;
  engine?: string;
  quantity?: number;
  level?: number;
  effect?: number;
  skill_bonus?: number;
  skills?: string[];
  skill_requirements?: any;
  attack?: number;
  defense?: number;
  cargo_capacity?: number;
  speed?: number;
  fuel_consumption?: number;
  min_metal_capacity?: number;
  max_metal_capacity?: number;
  min_crystal_capacity?: number;
  max_crystal_capacity?: number;
  can_mine_metal?: boolean;
  can_mine_crystal?: boolean;
  min_metal_bonus?: number;
  max_metal_bonus?: number;
  min_crystal_bonus?: number;
  max_crystal_bonus?: number;
  seed_ships?: any;
  seed_data?: any;
  raw_data?: any;
  seed?: any;
  tactical_stats?: any;
  laser_attack?: number;
  plasma_attack?: number;
  ion_attack?: number;
  graviton_attack?: number;
  health?: number;
  shield?: number;
  cargo?: number;
  production?: number;
}

export interface Fleet {
  id: string;
  name: string;
  total_power_score: number;
  ships?: Asset[];
  astrobots?: Asset[];
  tools?: Asset[];
  consumables?: Asset[];
  licenses?: Asset[];
}

export interface DiscoveredStar {
  id: string;
  name: string;
  type: string;
  isDiscovered: boolean;
  x: number;
  y: number;
  description?: string;
  risk_factor?: number;
  duration_hours?: number;
}

export interface Expedition {
  id: string;
  source_table?: 'active_expeditions' | 'domination_expeditions';
  fleet_name: string;
  sector_name: string;
  galaxy_cluster: string;
  cluster_id?: string;
  gc_id?: string;
  star_cluster?: string;
  sc_id?: string;
  applied_success_rate?: number;
  progress?: number;
  status: 'LAUNCHED' | 'IN_TRANSIT' | 'RETURNING' | 'SUCCESS' | 'FAILED' | 'CLAIMED';
  estimated_return_time: string;
  return_time?: string;
  ends_at?: string;
  travel_ends_at?: string;
  domination_ends_at?: string;
  return_ends_at?: string;
  launch_time: string;
  started_at?: string;
  created_at?: string;
  duration_seconds?: number;
  duration_minutes?: number;
  duration_hours?: number;
  is_adrift?: boolean;
  type?: 'EXPLORATION' | 'MINING' | 'DOMINATION';
  equipped_assets?: any[];
  calculated_min_metal?: number;
  calculated_max_metal?: number;
  calculated_min_crystal?: number;
  calculated_max_crystal?: number;
  expedition_snapshot?: any;
  combat_summary?: any;
  captured_ships?: any[];
  qmp_consumed?: boolean;
  action_type?: string;
  fleet_id?: string;
  ship_id?: string;
  ship_ids?: string[];
  tool_id?: string;
}

export interface ExpeditionHistoryRecord {
  id: string;
  fleet_name: string;
  galaxy_cluster: string;
  sector_name?: string;
  star_cluster?: string;
  sc_id?: string;
  status: string;
  metal_mined?: number;
  crystal_mined?: number;
  dark_matter_mined?: number;
  created_at: string;
  equipped_assets?: any[];
  expedition_snapshot?: any;
  ship_id?: string;
  ship_ids?: string[];
  tool_id?: string;
  fleet_id?: string;
}

export interface GCEntryRequirements {
  require_ship?: boolean;
  require_tool?: boolean;
  require_license?: boolean;
  require_non_nft?: boolean;
  prev_gc?: string | null;
  required_prev_count?: number;
}

export interface GCClusterData {
  id: string;
  name: string;
  code?: string;
  entry_requirements?: GCEntryRequirements;
  base_duration_minutes?: number | null;
  base_duration_seconds?: number | null;
  base_metal_min?: number | null;
  base_metal_max?: number | null;
  base_crystal_min?: number | null;
  base_crystal_max?: number | null;
  min_metal?: number | null;
  max_metal?: number | null;
  max_metal_per_fleet?: number | null;
  min_crystal?: number | null;
  max_crystal?: number | null;
  max_crystal_per_fleet?: number | null;
  ss_discovery_rate?: number;
}

export type LeftMenuCategory =
  | 'Fleets'
  | 'Naves'
  | 'Astrobots'
  | 'Tools'
  | 'Licencia'
  | 'Consumibles';
export type SelectionStep = 'GC' | 'GAL' | 'SC' | 'SS' | 'PLANETA';
type RoleFilterKey = 'ALL' | 'EXPLORER' | 'COMBAT' | 'CARGO';

export interface ExpeditionViewProps {
  initialView?: 'selection' | 'flights' | 'mining' | 'domination';
  onBack?: () => void;
  triggerNotification?: (text: string, payload?: any) => void;
}

export type ExpeditionsViewProps = ExpeditionViewProps;

const isValidUUID = (str?: string | null): boolean => {
  if (!str) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    str
  );
};

const resolveImageUrl = (rawUrl?: string) => {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=200';
  }
  const clean = rawUrl.trim();
  if (
    clean === '' ||
    clean.includes('global_hud_config') ||
    clean.includes('undefined') ||
    clean.includes('[object Object]')
  ) {
    return 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=200';
  }
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean;
  }
  if (clean.includes('.') || clean.includes('/')) {
    return `https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/galaxy-assets/${clean.replace(
      /^\//,
      ''
    )}`;
  }
  return 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=200';
};

const formatDurationHms = (totalSec: number): string => {
  const s = Math.max(0, Math.round(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const extractGcDurationSeconds = (row: any): number | null => {
  const mins = Number(
    row.base_duration_minutes ?? row.travel_minutes ?? row.duration_minutes ?? 0
  );
  if (mins > 0) return Math.round(mins * 60);
  const sec = Number(row.base_duration_seconds ?? row.duration_seconds ?? 0);
  if (sec > 0) return Math.round(sec);
  const hrs = Number(row.base_time_hours ?? row.duration_hours ?? 0);
  if (hrs > 0) return Math.round(hrs * 3600);
  return null;
};

const parseTimestampMs = (raw?: string | null): number | null => {
  if (!raw) return null;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : null;
};

const parseSnapshot = (exp: Expedition | ExpeditionHistoryRecord): any => {
  try {
    if (typeof exp.expedition_snapshot === 'string') {
      return JSON.parse(exp.expedition_snapshot);
    }
    return exp.expedition_snapshot || {};
  } catch {
    return {};
  }
};

const mapDominationRowToExpedition = (row: any): Expedition => {
  const rawPhase = String(row.phase || '').toUpperCase();
  const mappedStatus: Expedition['status'] =
    row.is_claimed || rawPhase === 'CLAIMED'
      ? 'CLAIMED'
      : rawPhase === 'RETURNING'
      ? 'RETURNING'
      : rawPhase === 'FINISHED' || rawPhase === 'COMPLETED'
      ? 'SUCCESS'
      : 'IN_TRANSIT';

  const shipIds = Array.isArray(row.ship_ids)
    ? row.ship_ids.map(String)
    : row.ship_ids
    ? [String(row.ship_ids)]
    : [];

  return {
    id: String(row.id),
    source_table: 'domination_expeditions',
    fleet_name: row.target_star_name || row.target_star_id || 'ASALTO DE DOMINACIÓN',
    sector_name: row.target_star_name || row.target_star_id || 'SECTOR DOMINACIÓN',
    galaxy_cluster: row.target_star_id || 'DOM',
    type: 'DOMINATION',
    action_type: row.action_type,
    status: mappedStatus,
    launch_time: row.created_at || new Date().toISOString(),
    created_at: row.created_at,
    travel_ends_at: row.travel_ends_at,
    domination_ends_at: row.domination_ends_at,
    return_ends_at: row.return_ends_at,
    estimated_return_time:
      row.return_ends_at || row.domination_ends_at || row.travel_ends_at || row.created_at,
    ship_ids: shipIds,
    equipped_assets: shipIds,
    calculated_min_metal: Number(row.loot_metal || 0),
    calculated_max_metal: Number(row.loot_metal || 0),
    calculated_min_crystal: Number(row.loot_crystal || 0),
    calculated_max_crystal: Number(row.loot_crystal || 0),
    combat_summary: row.combat_summary,
    captured_ships: Array.isArray(row.captured_ships) ? row.captured_ships : [],
    qmp_consumed: Boolean(row.qmp_consumed),
    expedition_snapshot: {
      ship_ids: shipIds,
      phase: row.phase,
      action_type: row.action_type,
      qmp_consumed: Boolean(row.qmp_consumed),
      captured_ships: row.captured_ships || [],
      combat_summary: row.combat_summary || null,
    },
  };
};

const resolveFlightTiming = (exp: Expedition, nowMs: number) => {
  const snap = parseSnapshot(exp);
  const launchMs =
    parseTimestampMs(exp.launch_time) ??
    parseTimestampMs(exp.started_at) ??
    parseTimestampMs(snap.launch_time) ??
    parseTimestampMs(exp.created_at);

  const returnMs =
    parseTimestampMs(exp.return_ends_at) ??
    parseTimestampMs(exp.estimated_return_time) ??
    parseTimestampMs(exp.return_time) ??
    parseTimestampMs(exp.ends_at) ??
    parseTimestampMs(snap.estimated_return_time);

  const snapEffMinutes = Number(snap.gc_effective_duration_minutes ?? 0);
  const explicitSec =
    snapEffMinutes > 0
      ? Math.round(snapEffMinutes * 60)
      : typeof exp.duration_seconds === 'number' && exp.duration_seconds > 0
      ? exp.duration_seconds
      : typeof snap.duration_seconds === 'number' && snap.duration_seconds > 0
      ? snap.duration_seconds
      : typeof exp.duration_minutes === 'number' && exp.duration_minutes > 0
      ? exp.duration_minutes * 60
      : typeof exp.duration_hours === 'number' && exp.duration_hours > 0
      ? exp.duration_hours * 3600
      : null;

  const hasValidTimestamps = launchMs !== null && returnMs !== null && returnMs > launchMs;
  const totalSec = hasValidTimestamps
    ? Math.max(1, Math.round((returnMs - launchMs) / 1000))
    : explicitSec
    ? Math.max(1, Math.round(explicitSec))
    : 0;

  const remainingSec =
    returnMs !== null
      ? Math.max(0, Math.round((returnMs - nowMs) / 1000))
      : launchMs !== null && totalSec > 0
      ? Math.max(0, totalSec - Math.max(0, Math.round((nowMs - launchMs) / 1000)))
      : 0;

  const elapsedSec =
    totalSec > 0 ? Math.max(0, Math.min(totalSec, totalSec - remainingSec)) : 0;

  const pct = totalSec > 0 ? Math.max(0, Math.min(100, (elapsedSec / totalSec) * 100)) : 0;

  let phaseLabel = remainingSec === 0 ? 'Lista para claim' : 'En ruta';
  if (exp.source_table === 'domination_expeditions') {
    const travelMs = parseTimestampMs(exp.travel_ends_at);
    const domMs = parseTimestampMs(exp.domination_ends_at);
    if (remainingSec === 0) phaseLabel = 'Operación finalizada';
    else if (travelMs && nowMs < travelMs) phaseLabel = 'Viajando al objetivo';
    else if (domMs && nowMs < domMs) phaseLabel = 'Dominando / En combate';
    else phaseLabel = 'Retornando de batalla';
  } else if (exp.status === 'RETURNING' && remainingSec > 0) {
    phaseLabel = 'Retornando a base';
  }

  return {
    launchMs,
    returnMs,
    totalSec,
    elapsedSec,
    remainingSec,
    pct,
    phaseLabel,
    hasValidTimestamps,
    isFinished: returnMs !== null ? remainingSec === 0 : false,
  };
};

const computeLiveMinedAmounts = (
  exp: Expedition,
  elapsedSec: number,
  totalSec: number,
  gcMaxMetal: number | null,
  gcMaxCrystal: number | null
) => {
  const snap = parseSnapshot(exp);
  const minM = Number(exp.calculated_min_metal ?? snap.base_metal_min ?? 0);
  const maxM = Number(exp.calculated_max_metal ?? snap.fleet_pool_metal ?? minM);
  const minC = Number(exp.calculated_min_crystal ?? snap.base_crystal_min ?? 0);
  const maxC = Number(exp.calculated_max_crystal ?? snap.fleet_pool_crystal ?? minC);

  const capM = gcMaxMetal !== null && gcMaxMetal > 0 ? Math.min(maxM, gcMaxMetal) : maxM;
  const capC = gcMaxCrystal !== null && gcMaxCrystal > 0 ? Math.min(maxC, gcMaxCrystal) : maxC;

  const ratio = totalSec > 0 ? Math.max(0, Math.min(1, elapsedSec / totalSec)) : 0;
  const curve = ratio <= 0 ? 0 : Math.min(1, 0.15 + ratio * 0.85);

  const liveMetal = Math.round(minM + (capM - minM) * curve);
  const liveCrystal = Math.round(minC + (capC - minC) * curve);

  return {
    liveMetal: Math.max(0, Math.min(capM || liveMetal, liveMetal)),
    liveCrystal: Math.max(0, Math.min(capC || liveCrystal, liveCrystal)),
    capMetal: capM,
    capCrystal: capC,
  };
};

const isShipAsset = (type: string) =>
  ['naves', 'ship', 'ships', 'nave'].includes(type.toLowerCase());
const isToolAsset = (type: string) =>
  ['tools', 'tool', 'herramientas', 'herramienta'].includes(type.toLowerCase());
const isLicenseAsset = (type: string) =>
  ['licencia', 'license', 'licenses'].includes(type.toLowerCase());

const inferAssetRoleTag = (asset: Asset): 'EXPLORER' | 'COMBAT' | 'CARGO' => {
  const rawRole = String(
    asset.raw_data?.ship_role ||
      asset.seed?.ship_role ||
      asset.raw_data?.role ||
      asset.seed?.role ||
      ''
  ).toUpperCase();
  if (rawRole.includes('EXPLOR') || rawRole.includes('RECON') || rawRole.includes('SCAN')) {
    return 'EXPLORER';
  }
  if (rawRole.includes('CARGO') || rawRole.includes('MIN') || rawRole.includes('TRANS')) {
    return 'CARGO';
  }
  if (rawRole.includes('COMB') || rawRole.includes('ATTACK') || rawRole.includes('FIGHT')) {
    return 'COMBAT';
  }
  const cargo = Number(asset.cargo || asset.cargo_capacity || 0);
  const atk = Number(asset.attack || 0);
  if (cargo >= 300 && cargo > atk * 2) return 'CARGO';
  if (atk >= 80) return 'COMBAT';
  return 'EXPLORER';
};

const resolveExpeditionType = (exp: Expedition): 'EXPLORATION' | 'MINING' | 'DOMINATION' => {
  if (exp.source_table === 'domination_expeditions' || isDominationExpeditionRow(exp)) {
    return 'DOMINATION';
  }
  const raw = String(exp.type || (exp as any).mission_type || '').toUpperCase();
  if (raw.includes('MIN')) return 'MINING';
  if (raw.includes('DOM')) return 'DOMINATION';
  return 'EXPLORATION';
};

export const ExpeditionView: React.FC<ExpeditionViewProps> = ({
  initialView = 'selection',
  onBack,
  triggerNotification,
}) => {
  const { t } = useTranslation();
  const { playSfx } = useAudioEngine();

  const triggerNotificationRef = useRef(triggerNotification);
  triggerNotificationRef.current = triggerNotification;

  const fetchInFlightRef = useRef<boolean>(false);
  const realtimeTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef<boolean>(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (realtimeTimerRef.current) window.clearTimeout(realtimeTimerRef.current);
    };
  }, []);

  const [viewMode, setViewMode] = useState<'expeditions' | 'mining' | 'domination'>(
    initialView === 'mining'
      ? 'mining'
      : initialView === 'domination'
      ? 'domination'
      : 'expeditions'
  );

  const [currentStep, setCurrentStep] = useState<SelectionStep>('GC');
  const [selectedGC, setSelectedGC] = useState<string | null>(null);
  const [selectedGAL, setSelectedGAL] = useState<string | null>(null);
  const [selectedSC, setSelectedSC] = useState<string | null>(null);
  const [selectedSS, setSelectedSS] = useState<string | null>(null);
  const [selectedPlanet, setSelectedPlanet] = useState<DiscoveredStar | null>(null);

  const [completedCountsByGC, setCompletedCountsByGC] = useState<Record<string, number>>({});
  const [, setCompletedHistory] = useState<ExpeditionHistoryRecord[]>([]);

  const [gcList, setGcList] = useState<GCClusterData[]>([]);
  const [dbGalaxies, setDbGalaxies] = useState<{ id: string; name: string }[]>([]);
  const [dbStarClusters, setDbStarClusters] = useState<{ id: string; name: string }[]>([]);
  const [dbStarSystems, setDbStarSystems] = useState<{ id: string; name: string }[]>([]);
  const [dbPlanets, setDbPlanets] = useState<DiscoveredStar[]>([]);

  const [isDispatchPanelActive, setIsDispatchPanelActive] = useState(false);
  const [isAdrift, setIsAdrift] = useState(false);
  const [now, setNow] = useState<number>(Date.now());

  const [currentLeftCategory, setCurrentLeftCategory] = useState<LeftMenuCategory>('Naves');
  const [inventoryAssets, setInventoryAssets] = useState<Asset[]>([]);
  const [selectedAssets, setSelectedAssets] = useState<Asset[]>([]);
  const [assetSearchQuery, setAssetSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<RoleFilterKey>('ALL');
  const [sortBy, setSortBy] = useState<'NAME' | 'RARITY' | 'POWER'>('NAME');

  const [globalPassiveBonus, setGlobalPassiveBonus] = useState<number>(0);
  const [externalBonuses, setExternalBonuses] = useState<{
    timeReductionPct: number;
    yieldBonusPct: number;
    sourcesCount: number;
  }>({ timeReductionPct: 0, yieldBonusPct: 0, sourcesCount: 0 });

  const [fleets, setFleets] = useState<Fleet[]>([]);
  const [selectedFleet, setSelectedFleet] = useState<Fleet | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isSaveFleetOpen, setIsSaveFleetOpen] = useState<boolean>(false);
  const [newFleetName, setNewFleetName] = useState<string>('');
  const [savingFleet, setSavingFleet] = useState<boolean>(false);
  const { hasLicense: hasFleetLicenseAccess } = useFleetLicense(currentUserId);
  const [activeExpeditions, setActiveExpeditions] = useState<Expedition[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [hudMetal, setHudMetal] = useState<number>(0);
  const [hudCrystal, setHudCrystal] = useState<number>(0);

  const [isStartJourneyOpen, setIsStartJourneyOpen] = useState(false);
  const [activeFlightCategory, setActiveFlightCategory] = useState<
    'ALL' | 'EXPLORATION' | 'MINING' | 'DOMINATION'
  >('ALL');
  const [openFlightIds, setOpenFlightIds] = useState<Record<string, boolean>>({});
  const [confirmRecallId, setConfirmRecallId] = useState<string | null>(null);
  const [claimAllRunning, setClaimAllRunning] = useState<boolean>(false);

  const [isRewardSummaryOpen, setIsRewardSummaryOpen] = useState(false);
  const [rewardSummaryData, setRewardSummaryData] = useState<{
    title: string;
    count: number;
    metal: number;
    crystal: number;
  } | null>(null);

  const [claimingExpeditionId, setClaimingExpeditionId] = useState<string | null>(null);
  const [recallingExpeditionId, setRecallingExpeditionId] = useState<string | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const [showToolRequiredModal, setShowToolRequiredModal] = useState<boolean>(false);
  const [economyTelemetry, setEconomyTelemetry] =
    useState<Block2EconomyAndTravelTelemetry | null>(null);
  const [resolvedBlock3Skills, setResolvedBlock3Skills] =
    useState<Block3ExpeditionSkillsResult | null>(null);
  const [isActiveSkillsModalOpen, setIsActiveSkillsModalOpen] = useState<boolean>(false);
  const [skillCatalogs, setSkillCatalogs] = useState<SkillCatalogsCache | null>(null);
  const [isLoadingSkillsModal, setIsLoadingSkillsModal] = useState<boolean>(false);

  const leftMenuOptions: LeftMenuCategory[] = [
    'Fleets',
    'Naves',
    'Astrobots',
    'Tools',
    'Licencia',
    'Consumibles',
  ];

  const gcByKey = useMemo(() => {
    const map = new Map<string, GCClusterData>();
    gcList.forEach((gc) => {
      if (gc.id) map.set(String(gc.id).toUpperCase(), gc);
      if (gc.name) map.set(String(gc.name).toUpperCase(), gc);
      if (gc.code) map.set(String(gc.code).toUpperCase(), gc);
    });
    return map;
  }, [gcList]);

  const resolveGcForExpedition = useCallback(
    (exp: Expedition): GCClusterData | null => {
      const snap = parseSnapshot(exp);
      const candidates = [
        exp.cluster_id,
        exp.gc_id,
        exp.galaxy_cluster,
        snap.cluster_id,
        snap.galaxy_cluster,
      ]
        .filter(Boolean)
        .map((v) => String(v).toUpperCase());
      for (const key of candidates) {
        const hit = gcByKey.get(key);
        if (hit) return hit;
      }
      return null;
    },
    [gcByKey]
  );

  const loadHudBalances = useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (!uid) return;
      const { data } = await supabase
        .from('user_profiles')
        .select('metal, crystal')
        .eq('id', uid)
        .maybeSingle();
      if (data && isMountedRef.current) {
        setHudMetal(Number(data.metal || 0));
        setHudCrystal(Number(data.crystal || 0));
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadHudBalances();
    const onRefresh = () => loadHudBalances();
    window.addEventListener('gd_refresh_profile', onRefresh);
    return () => window.removeEventListener('gd_refresh_profile', onRefresh);
  }, [loadHudBalances]);

  const { busyAssetIds } = useMemo(() => {
    const allIds = new Set<string>();
    activeExpeditions.forEach((exp: any) => {
      if (exp.status === 'CLAIMED') return;
      const snap = parseSnapshot(exp);
      const rawShipIds: string[] = exp.ship_ids
        ? Array.isArray(exp.ship_ids)
          ? exp.ship_ids
          : [exp.ship_ids]
        : exp.ship_id
        ? [exp.ship_id]
        : snap.ship_ids || [];
      const rawToolId: string | null = exp.tool_id || snap.tool_id || null;
      rawShipIds.forEach((id) => id && allIds.add(String(id)));
      if (rawToolId) allIds.add(String(rawToolId));
    });
    return { busyAssetIds: allIds };
  }, [activeExpeditions]);

  const selectedLeftGroup = useMemo(() => {
    const rawLeft = selectedAssets.filter(
      (a) => isShipAsset(a.type) || String(a.type || '').toLowerCase().includes('astrobot')
    );
    return stackAssets(rawLeft);
  }, [selectedAssets]);

  const selectedRightGroup = useMemo(() => {
    const rawRight = selectedAssets.filter(
      (a) =>
        isToolAsset(a.type) ||
        isLicenseAsset(a.type) ||
        String(a.type || '').toLowerCase().includes('consum')
    );
    return stackAssets(rawRight);
  }, [selectedAssets]);

  useEffect(() => {
    const tut = useTutorialStore.getState();
    if (!tut.isActive || tut.currentStep !== 2) return;
    const shipCount = selectedAssets.filter((a) => isShipAsset(a.type)).length;
    const toolCount = selectedAssets.filter((a) => isToolAsset(a.type)).length;
    useTutorialStore.getState().setExpedFleetCounts(shipCount, toolCount);
  }, [selectedAssets]);

  const activeGcObject = useMemo(
    () => gcList.find((g) => g.id === selectedGC) || null,
    [gcList, selectedGC]
  );

  const isInaraSelected = useMemo(() => Boolean(selectedGC), [selectedGC]);

  const totalExpeditionProbability = useMemo(() => {
    const baseClusterRate =
      activeGcObject?.ss_discovery_rate !== undefined
        ? Number(activeGcObject.ss_discovery_rate)
        : 0.5;
    let modifierSum = baseClusterRate + globalPassiveBonus + externalBonuses.yieldBonusPct;
    selectedAssets.forEach((asset: Asset) => {
      const effectVal =
        asset.effect !== undefined ? Number(asset.effect) : Number(asset.skill_bonus || 0);
      modifierSum += effectVal;
    });
    return Number(modifierSum.toFixed(2));
  }, [activeGcObject, selectedAssets, globalPassiveBonus, externalBonuses.yieldBonusPct]);

  const fleetTotalStats = useMemo(() => {
    return (selectedAssets || []).reduce(
      (acc, item: any) => {
        const raw = item.seed_ships || item.seed_data || item.raw_data || item || {};
        const stats = item.tactical_stats || {};
        const qty = Number(item.quantity || 1);
        const baseAtk = Number(
          raw.attack ?? item.attack ?? stats.attack ?? stats.kinetic_attack ?? 0
        );
        const hp = Number(raw.health ?? item.health ?? raw.hp ?? stats.hp ?? 0);
        const shd = Number(raw.shield ?? item.shield ?? stats.shield ?? 0);
        const def = Number(raw.defense ?? item.defense ?? stats.defense ?? 0);
        const spd = Number(raw.speed ?? item.speed ?? stats.speed ?? 0);
        const crg = Number(
          raw.cargo ?? raw.cargo_capacity ?? item.cargo ?? item.cargo_capacity ?? stats.cargo ?? 0
        );
        return {
          attack: acc.attack + baseAtk * qty,
          health: acc.health + hp * qty,
          shield: acc.shield + shd * qty,
          defense: acc.defense + def * qty,
          speed: acc.speed === 0 ? spd : spd > 0 ? Math.min(acc.speed, spd) : acc.speed,
          cargo: acc.cargo + crg * qty,
        };
      },
      { attack: 0, health: 0, shield: 0, defense: 0, speed: 0, cargo: 0 }
    );
  }, [selectedAssets]);

  const selectedTool = useMemo(
    () =>
      selectedAssets.find((a) => isToolAsset(a.type)) ??
      (selectedFleet?.tools?.[0] as Asset | undefined) ??
      null,
    [selectedAssets, selectedFleet]
  );

  const toolSkills = useMemo(() => selectedTool?.skills || [], [selectedTool]);

  const localBlock3Preview = useMemo(() => {
    const deployedTokens: string[] = [];
    const consumableTokens: string[] = [];
    const licenseTokens: string[] = [];
    const collectTokens = (a: Asset) => {
      const toks = [a.id, a.seed_id || '', a.name || ''].filter(Boolean).map(String);
      deployedTokens.push(...toks);
      const tLower = String(a.type || '').toLowerCase();
      if (tLower.includes('consum')) consumableTokens.push(...toks);
      else if (isLicenseAsset(a.type)) licenseTokens.push(...toks);
    };
    selectedAssets.forEach(collectTokens);
    return computeLocalExpeditionModifiers({
      toolSkills,
      toolName: selectedTool?.name || '',
      deployedAssetTokens: deployedTokens,
      consumableTokens,
      licenseTokens,
      economyTelemetry,
    });
  }, [selectedAssets, selectedTool, toolSkills, economyTelemetry]);

  const effectiveBlock3Skills = resolvedBlock3Skills || localBlock3Preview;

  useEffect(() => {
    if (isStartJourneyOpen) {
      setResolvedBlock3Skills(localBlock3Preview);
    }
  }, [isStartJourneyOpen, localBlock3Preview, externalBonuses]);

  const isSoloMetal =
    !effectiveBlock3Skills.allowed_resources.crystal &&
    effectiveBlock3Skills.allowed_resources.metal;
  const isSoloCrystal =
    !effectiveBlock3Skills.allowed_resources.metal &&
    effectiveBlock3Skills.allowed_resources.crystal;

  const dynamicMiningRanges = useMemo(() => {
    const baseMetalMin = Number(activeGcObject?.base_metal_min ?? activeGcObject?.min_metal ?? 0);
    const baseMetalMax = Number(activeGcObject?.base_metal_max ?? activeGcObject?.max_metal ?? 0);
    const baseCrystalMin = Number(
      activeGcObject?.base_crystal_min ?? activeGcObject?.min_crystal ?? 0
    );
    const baseCrystalMax = Number(
      activeGcObject?.base_crystal_max ?? activeGcObject?.max_crystal ?? 0
    );

    const shipCount = selectedAssets.filter((a) => isShipAsset(a.type)).length;
    const fleetScale = 1 + Math.max(0, shipCount - 1) * 0.15;
    const modifierMult = Math.max(0.1, 1 + totalExpeditionProbability / 100);

    const canMineMetal = effectiveBlock3Skills.allowed_resources.metal;
    const canMineCrystal = effectiveBlock3Skills.allowed_resources.crystal;

    const fleetMetalPool = !canMineMetal
      ? 0
      : Math.max(
          Math.floor(baseMetalMax * fleetScale * modifierMult),
          Number(fleetTotalStats.cargo || 0)
        );
    const fleetCrystalPool = !canMineCrystal
      ? 0
      : Math.max(
          Math.floor(baseCrystalMax * fleetScale * modifierMult),
          Math.round(Number(fleetTotalStats.cargo || 0) * 0.5)
        );

    const gcMaxMetal = Number(activeGcObject?.max_metal ?? 0);
    const gcMaxCrystal = Number(activeGcObject?.max_crystal ?? 0);

    const cappedMetal = gcMaxMetal > 0 ? Math.min(fleetMetalPool, gcMaxMetal) : fleetMetalPool;
    const cappedCrystal =
      gcMaxCrystal > 0 ? Math.min(fleetCrystalPool, gcMaxCrystal) : fleetCrystalPool;

    return {
      baseMetalMin,
      baseMetalMax,
      baseCrystalMin,
      baseCrystalMax,
      fleetMetalPool,
      fleetCrystalPool,
      gcMaxMetal,
      gcMaxCrystal,
      cappedMetal,
      cappedCrystal,
    };
  }, [
    activeGcObject,
    selectedAssets,
    totalExpeditionProbability,
    effectiveBlock3Skills,
    fleetTotalStats.cargo,
  ]);

  const deploymentTelemetry = useMemo(() => {
    const baseMinutes = Number(activeGcObject?.base_duration_minutes ?? 0);
    const baseSec =
      baseMinutes > 0
        ? Math.round(baseMinutes * 60)
        : selectedPlanet?.duration_hours
        ? Math.round(selectedPlanet.duration_hours * 3600)
        : null;

    const assetSpeedPct = Number(
      (effectiveBlock3Skills as any)?.speed_modifier_pct ??
        (effectiveBlock3Skills as any)?.travel_time_modifier_pct ??
        0
    );
    const combinedModPct = assetSpeedPct + externalBonuses.timeReductionPct;
    const clampedMult = Math.max(0.25, Math.min(1.5, 1 - combinedModPct / 100));
    const realSec = baseSec !== null ? Math.max(60, Math.round(baseSec * clampedMult)) : null;

    return {
      baseSec,
      realSec,
      combinedModPct,
    };
  }, [
    activeGcObject?.base_duration_minutes,
    selectedPlanet?.duration_hours,
    effectiveBlock3Skills,
    externalBonuses.timeReductionPct,
  ]);

  const activeSkillsModalData = useMemo(() => {
    const items: Array<{ id: string; skillName: string; sourceName: string }> = [];
    selectedAssets.forEach((asset, idx) => {
      (asset.skills || []).forEach((sk, sIdx) => {
        items.push({
          id: `${asset.id}-${idx}-${sIdx}`,
          skillName: String(sk),
          sourceName: asset.name,
        });
      });
    });
    return { skills: items };
  }, [selectedAssets]);

  const handleOpenActiveSkillsModal = async () => {
    playSfx(880);
    setIsActiveSkillsModalOpen(true);
    setIsLoadingSkillsModal(true);
    try {
      const [catalogs, tel] = await Promise.all([
        skillCatalogs
          ? Promise.resolve(skillCatalogs)
          : getCachedSkillCatalogs().catch(() => ({ registry: [], seeds: [] })),
        economyTelemetry
          ? Promise.resolve(economyTelemetry)
          : miningService.fetchEconomyAndTravelTelemetry().catch(() => null),
      ]);
      if (!skillCatalogs) setSkillCatalogs(catalogs);
      if (tel && !economyTelemetry) setEconomyTelemetry(tel);
    } finally {
      setIsLoadingSkillsModal(false);
    }
  };

  const formatBreadcrumbText = () => {
    const galObj = dbGalaxies.find((g) => g.id === selectedGAL);
    const scObj = dbStarClusters.find((s) => s.id === selectedSC);
    const ssObj = dbStarSystems.find((sys) => sys.id === selectedSS);
    return (
      [
        activeGcObject?.name || selectedGC,
        galObj ? galObj.name : selectedGAL ? 'GAL' : null,
        scObj ? scObj.name : selectedSC ? 'SC' : null,
        ssObj ? ssObj.name : selectedSS ? 'SS' : null,
        selectedPlanet?.name,
      ]
        .filter(Boolean)
        .join(' > ') || 'RECONOCIMIENTO'
    );
  };

  const resolveExpeditionAssets = useCallback(
    (exp: Expedition | ExpeditionHistoryRecord, catalog: Asset[] = []): Asset[] => {
      const catalogByKey = new Map<string, Asset>();
      catalog.forEach((item) => {
        catalogByKey.set(String(item.id), item);
        if (item.seed_id) catalogByKey.set(String(item.seed_id), item);
      });

      const snap = parseSnapshot(exp);
      const expShipId = (exp as Expedition).ship_id ?? snap.ship_id;
      const rawList: any[] =
        Array.isArray(exp.equipped_assets) && exp.equipped_assets.length > 0
          ? exp.equipped_assets
          : Array.isArray(snap.equipped_assets) && snap.equipped_assets.length > 0
          ? snap.equipped_assets
          : [
              ...(Array.isArray(snap.ship_ids) ? snap.ship_ids : []),
              expShipId,
              exp.tool_id || snap.tool_id,
            ].filter(Boolean);

      const seen = new Set<string>();
      const out: Asset[] = [];

      rawList.forEach((entry: any, idx: number) => {
        if (typeof entry === 'string' || typeof entry === 'number') {
          const key = String(entry);
          if (!key || seen.has(key)) return;
          seen.add(key);
          const found = catalogByKey.get(key);
          out.push({
            id: key,
            name: found?.name || `Activo #${key.slice(0, 6)}`,
            type: found?.type || 'Naves',
            rarity: found?.rarity || 'Common',
            collection: found?.collection || 'GD',
            image_url: resolveImageUrl(found?.image_url),
          });
          return;
        }

        const key = String(entry?.id ?? entry?.seed_id ?? `asset-${idx}`);
        if (!key || seen.has(key)) return;
        seen.add(key);
        const found = catalogByKey.get(key);
        out.push({
          id: key,
          name:
            entry?.name || entry?.title || entry?.ship_name || found?.name || 'Activo de Flota',
          type: entry?.type || found?.type || 'Naves',
          rarity: entry?.rarity || found?.rarity || 'Common',
          collection: entry?.collection || found?.collection || 'GD',
          image_url: resolveImageUrl(
            entry?.image_url || entry?.avatar_url || found?.image_url
          ),
        });
      });

      return out;
    },
    []
  );

  const handleStepBack = () => {
    playSfx(660);
    if (selectedPlanet || currentStep === 'PLANETA') {
      setSelectedPlanet(null);
      setCurrentStep('SS');
    } else if (selectedSS || currentStep === 'SS') {
      setSelectedSS(null);
      setCurrentStep('SC');
    } else if (selectedSC || currentStep === 'SC') {
      setSelectedSC(null);
      setCurrentStep('GAL');
    } else if (selectedGAL || currentStep === 'GAL') {
      setSelectedGAL(null);
      setCurrentStep('GC');
    } else {
      setSelectedGC(null);
      setCurrentStep('GC');
    }
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (initialView !== 'flights') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isRewardSummaryOpen) {
          setIsRewardSummaryOpen(false);
          setRewardSummaryData(null);
        } else if (onBack) {
          playSfx(440);
          onBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [initialView, isRewardSummaryOpen, onBack, playSfx]);

  useEffect(() => {
    if (!selectedGC) {
      setDbGalaxies([]);
      return;
    }
    supabase
      .from('seed_galaxies')
      .select('id, galaxy_number')
      .eq('cluster_id', selectedGC)
      .order('galaxy_number', { ascending: true })
      .then(({ data }) => {
        if (!isMountedRef.current) return;
        setDbGalaxies(
          (data || []).map((g: any) => ({ id: g.id, name: `GALAXY ${g.galaxy_number}` }))
        );
      });
    setSelectedGAL(null);
    setSelectedSC(null);
    setSelectedSS(null);
    setSelectedPlanet(null);
  }, [selectedGC]);

  useEffect(() => {
    if (!selectedGAL) {
      setDbStarClusters([]);
      return;
    }
    supabase
      .from('seed_star_clusters')
      .select('id, sc_number')
      .eq('galaxy_id', selectedGAL)
      .order('sc_number', { ascending: true })
      .then(({ data }) => {
        if (!isMountedRef.current) return;
        setDbStarClusters(
          (data || []).map((sc: any) => ({
            id: sc.id,
            name: `STARCLUSTER ${sc.sc_number}`,
          }))
        );
      });
    setSelectedSC(null);
    setSelectedSS(null);
    setSelectedPlanet(null);
  }, [selectedGAL]);

  useEffect(() => {
    if (!selectedSC) {
      setDbStarSystems([]);
      return;
    }
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !isMountedRef.current) {
        setDbStarSystems([]);
        return;
      }
      const { data: userDiscoveries } = await supabase
        .from('user_discovered_stars')
        .select('star_id')
        .eq('discoverer_id', user.id)
        .limit(200);
      const discoveredIds = (userDiscoveries || []).map((d: any) => d.star_id).filter(Boolean);
      if (discoveredIds.length === 0) {
        setDbStarSystems([]);
        return;
      }
      const { data } = await supabase
        .from('seed_star_systems')
        .select('id, name_code')
        .eq('sc_id', selectedSC)
        .in('id', discoveredIds);
      if (!isMountedRef.current) return;
      setDbStarSystems(
        (data || []).map((sys: any) => ({
          id: sys.id,
          name: sys.name_code || `SYS-${String(sys.id).slice(0, 4)}`,
        }))
      );
    })();
    setSelectedSS(null);
    setSelectedPlanet(null);
  }, [selectedSC]);

  useEffect(() => {
    if (!selectedSS) {
      setDbPlanets([]);
      return;
    }
    supabase
      .from('seed_locations')
      .select('*')
      .eq('system_id', selectedSS)
      .then(({ data }) => {
        if (!isMountedRef.current) return;
        setDbPlanets(
          (data || []).map((loc: any) => ({
            id: loc.id,
            name: `PLANETA ${loc.planet_star_number}`,
            type: loc.conditions?.body_type || 'planeta',
            isDiscovered: true,
            x: 0,
            y: 0,
            duration_hours: (loc.time_minutes || 60) / 60,
            risk_factor: 15,
          }))
        );
      });
    setSelectedPlanet(null);
  }, [selectedSS]);

  const fetchActiveFlightsOnly = useCallback(async (userId: string): Promise<Expedition[]> => {
    const [activeRes, domRes] = await Promise.all([
      supabase
        .from('active_expeditions')
        .select('*')
        .eq('user_id', userId)
        .neq('status', 'CLAIMED')
        .limit(50),
      supabase
        .from('domination_expeditions')
        .select('*')
        .eq('user_id', userId)
        .or('is_claimed.is.null,is_claimed.eq.false')
        .limit(50),
    ]);

    const activeRows: Expedition[] =
      !activeRes.error && Array.isArray(activeRes.data)
        ? (activeRes.data as Expedition[]).map((r) => ({
            ...r,
            source_table: 'active_expeditions' as const,
          }))
        : [];

    const domRows: Expedition[] =
      !domRes.error && Array.isArray(domRes.data)
        ? (domRes.data as any[])
            .filter((r) => !r.is_claimed && String(r.phase || '').toUpperCase() !== 'CLAIMED')
            .map(mapDominationRowToExpedition)
        : [];

    return [...activeRows, ...domRows];
  }, []);

  const fetchExternalBonuses = useCallback(async (userId: string) => {
    try {
      const { data, error } = await supabase.rpc('get_expedition_preview_modifiers', {
        p_user_id: userId,
      });
      if (!error && data && typeof data === 'object' && isMountedRef.current) {
        setExternalBonuses({
          timeReductionPct: Number(data.time_reduction_pct ?? data.time_modifier_pct ?? 0),
          yieldBonusPct: Number(data.yield_bonus_pct ?? 0),
          sourcesCount: Number(data.sources_count ?? 0),
        });
      }
    } catch {
      // RPC opcional
    }
  }, []);

  const loadUserAssetCatalog = useCallback(async (userId: string): Promise<Asset[]> => {
    const loadCategoryAssets = async (
      userTable: string,
      seedTable: string,
      categoryType: Asset['type'],
      possibleFkCols: string[],
      nameCols: string[] = ['ship_name', 'name_ship', 'name', 'title']
    ): Promise<Asset[]> => {
      const { data: userRows, error: uErr } = await supabase
        .from(userTable)
        .select('*')
        .eq('user_id', userId)
        .limit(100);
      if (uErr || !userRows || userRows.length === 0) return [];
      const { data: seedRows } = await supabase.from(seedTable).select('*').limit(200);
      const seedMap = new Map<string, any>();
      (seedRows || []).forEach((s: any) => {
        [
          s.id,
          s.ship_id,
          s.id_ship,
          s.tool_id,
          s.astrobot_id,
          s.license_id,
          s.consumable_id,
        ].forEach((k) => {
          if (k !== undefined && k !== null) seedMap.set(String(k), s);
        });
      });

      const list: Asset[] = [];
      userRows.forEach((row: any) => {
        let targetId: string | null = null;
        for (const col of possibleFkCols) {
          if (row[col] !== undefined && row[col] !== null) {
            targetId = String(row[col]);
            break;
          }
        }
        if (!targetId) return;
        const seed = seedMap.get(targetId);
        let realName = row.custom_name || row.name_ship || row.name;
        if (seed) {
          for (const col of nameCols) {
            if (seed[col]) {
              realName = seed[col];
              break;
            }
          }
        }
        const rawBonus =
          seed?.mining_bonus ??
          seed?.expedition_bonus ??
          seed?.success_bonus ??
          seed?.effect ??
          seed?.skill_bonus ??
          0;
        const rawExpImg = seed?.image_url || seed?.avatar_url || row.image_url;
        const isLicenseSeven =
          categoryType === 'Licencia' &&
          (String(row.license_id ?? '').trim() === '7' ||
            String(seed?.id ?? '').trim() === '7' ||
            String(targetId ?? '').trim() === '7');
        const isInvalidSevenExpImg =
          isLicenseSeven &&
          (!rawExpImg ||
            /pub-xxxx\.r2\.dev|\/seed_licenses\/7\.(png|jpg|jpeg|webp)$/i.test(
              String(rawExpImg)
            ));
        list.push({
          id: String(row.id ?? targetId),
          seed_id: targetId,
          name: realName || `${categoryType} #${targetId}`,
          type: categoryType,
          rarity: seed?.rarity || 'Common',
          collection: seed?.company || seed?.collection || 'GD',
          is_nft: Boolean(seed?.is_nft),
          image_url: isInvalidSevenExpImg
            ? 'https://pub-1bd09e3b60064904964a8775a482dc6d.r2.dev/seed_licenses/seed_licenses/33ade42a-17a7-4e53-8ced-0c7d70c597a9.webp'
            : resolveImageUrl(rawExpImg),
          quantity: Number(row.quantity || row.amount || 1),
          level: Number(row.current_level || row.level || 1),
          effect: typeof rawBonus === 'number' ? rawBonus : parseFloat(rawBonus) || 0,
          skills: Array.isArray(seed?.skills) ? seed.skills.map(String) : [],
          attack: Number(seed?.attack || seed?.power_score || seed?.power || 0),
          defense: Number(seed?.defense || seed?.shield || seed?.health || 0),
          cargo_capacity: Number(seed?.cargo_capacity || seed?.cargo || 0),
          speed: Number(seed?.speed || 0),
          seed_ships: seed,
          seed_data: seed,
          raw_data: { ...seed, ...row },
          seed,
        });
      });
      return list;
    };

    const [ships, tools, astrobots, consumables, licenses] = await Promise.all([
      loadCategoryAssets('user_ships', 'seed_ships', 'Naves', ['id_ship', 'ship_id', 'id']),
      loadCategoryAssets('user_tools', 'seed_tools', 'Tools', ['tool_id', 'id']),
      loadCategoryAssets('user_astrobots', 'seed_astrobots', 'Astrobots', ['astrobot_id', 'id']),
      loadCategoryAssets('user_consumibles', 'seed_consumables', 'Consumibles', [
        'consumable_id',
        'id',
      ]),
      loadCategoryAssets('user_licenses', 'seed_licenses', 'Licencia', ['license_id', 'id']),
    ]);

    return Array.from(
      new Map(
        [...ships, ...tools, ...astrobots, ...consumables, ...licenses].map((i) => [i.id, i])
      ).values()
    );
  }, []);

  const syncDatabaseData = useCallback(
    async (mode: 'full' | 'flights' = 'full') => {
      if (fetchInFlightRef.current) return;
      fetchInFlightRef.current = true;
      setLoading(true);
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user || !isMountedRef.current) return;
        const userId = user.id;
        setCurrentUserId(userId);

        const [flightsData, profileRes, realGCsRes, catalogAssets] = await Promise.all([
          fetchActiveFlightsOnly(userId),
          supabase.from('user_profiles').select('metal, crystal').eq('id', userId).maybeSingle(),
          supabase.from('seed_galaxy_clusters').select('*').limit(20),
          loadUserAssetCatalog(userId),
        ]);

        if (!isMountedRef.current) return;
        setActiveExpeditions(flightsData);
        setInventoryAssets(catalogAssets);

        if (profileRes.data) {
          setHudMetal(Number(profileRes.data.metal || 0));
          setHudCrystal(Number(profileRes.data.crystal || 0));
        }

        const realGCs = realGCsRes.data;
        if (realGCs && realGCs.length > 0) {
          const gcObjects: GCClusterData[] = realGCs.map((g: any) => ({
            id: g.id,
            name: g.name || g.id,
            code: g.code || g.cluster_code || undefined,
            entry_requirements: g.entry_requirements || {},
            base_duration_minutes: g.base_duration_minutes ?? null,
            base_duration_seconds: extractGcDurationSeconds(g),
            base_metal_min: g.base_metal_min ?? null,
            base_metal_max: g.base_metal_max ?? null,
            base_crystal_min: g.base_crystal_min ?? null,
            base_crystal_max: g.base_crystal_max ?? null,
            min_metal: g.min_metal ?? null,
            max_metal: g.max_metal ?? g.max_metal_per_trip ?? null,
            max_metal_per_fleet:
              g.max_metal_per_fleet ?? g.max_metal_per_trip ?? g.max_metal ?? null,
            min_crystal: g.min_crystal ?? null,
            max_crystal: g.max_crystal ?? g.max_crystal_per_trip ?? null,
            max_crystal_per_fleet:
              g.max_crystal_per_fleet ?? g.max_crystal_per_trip ?? g.max_crystal ?? null,
            ss_discovery_rate: g.ss_discovery_rate ?? 0.5,
          }));
          setGcList(gcObjects);
          setSelectedGC((prev) => prev ?? gcObjects[0].id);
        }

        if (mode === 'flights') return;

        await fetchExternalBonuses(userId);

        const [{ data: historyRows }, { data: fleetData }] = await Promise.all([
          supabase
            .from('expedition_history')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(20),
          supabase.from('fleets').select('*').eq('user_id', userId).limit(30),
        ]);

        if (!isMountedRef.current) return;

        const counts: Record<string, number> = {};
        (historyRows || []).forEach((row: any) => {
          const gc = row.galaxy_cluster || 'PELA';
          counts[gc] = (counts[gc] || 0) + 1;
        });
        setCompletedCountsByGC(counts);
        setCompletedHistory((historyRows || []).slice(0, 10) as ExpeditionHistoryRecord[]);

        setGlobalPassiveBonus(0);
        setFleets(
          (fleetData || []).map((f: any) => ({
            id: String(f.id),
            name: f.name || 'Flota Alpha',
            total_power_score: Number(f.total_power_score || 0),
            ships: f.ships || [],
            astrobots: f.astrobots || [],
            tools: f.tools || [],
            consumables: f.consumables || [],
            licenses: f.licenses || [],
          }))
        );
      } catch {
        triggerNotificationRef.current?.('⚠️ FALLO AL SINCRONIZAR INVENTARIO REAL');
      } finally {
        fetchInFlightRef.current = false;
        if (isMountedRef.current) setLoading(false);
      }
    },
    [fetchActiveFlightsOnly, fetchExternalBonuses, loadUserAssetCatalog]
  );

  const scheduleRealtimeSync = useCallback(
    (mode: 'full' | 'flights') => {
      if (realtimeTimerRef.current) window.clearTimeout(realtimeTimerRef.current);
      realtimeTimerRef.current = window.setTimeout(() => {
        syncDatabaseData(mode);
      }, 250);
    },
    [syncDatabaseData]
  );

  useEffect(() => {
    const baseMode = initialView === 'flights' ? 'flights' : 'full';
    syncDatabaseData(baseMode);

    let channel: any;
    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      const uid = session?.user?.id;
      if (!uid || !active) return;
      channel = supabase
        .channel(`exp_orchestrator_${uid}_${initialView}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'active_expeditions',
            filter: `user_id=eq.${uid}`,
          },
          () => scheduleRealtimeSync('flights')
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'domination_expeditions',
            filter: `user_id=eq.${uid}`,
          },
          () => scheduleRealtimeSync('flights')
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'seed_galaxy_clusters',
          },
          () => scheduleRealtimeSync('full')
        )
        .subscribe();
    });

    const onRefresh = () => scheduleRealtimeSync('flights');
    window.addEventListener('gd_refresh_profile', onRefresh);

    return () => {
      active = false;
      window.removeEventListener('gd_refresh_profile', onRefresh);
      if (channel) supabase.removeChannel(channel);
    };
  }, [initialView, syncDatabaseData, scheduleRealtimeSync]);

  const checkGCRequirements = (gcObj: GCClusterData): { allowed: boolean; reason?: string } => {
    const reqs = gcObj.entry_requirements || {};
    if (reqs.prev_gc) {
      const requiredCount = reqs.required_prev_count || 0;
      const prevCount = completedCountsByGC[reqs.prev_gc] || 0;
      if (prevCount < requiredCount) {
        return {
          allowed: false,
          reason: `REQUIERE ${requiredCount} EXPEDICIONES EN ${reqs.prev_gc} (${prevCount}/${requiredCount})`,
        };
      }
    }
    return { allowed: true };
  };

  const validateFleetComposition = (
    gcObj: GCClusterData | null,
    assets: Asset[],
    fleet: Fleet | null
  ): { valid: boolean; error?: string; missingTool?: boolean } => {
    const reqs = gcObj?.entry_requirements || {};
    const allShips = [
      ...assets.filter((a) => isShipAsset(a.type)),
      ...(fleet?.ships || []),
    ];
    const allTools = [
      ...assets.filter((a) => isToolAsset(a.type)),
      ...(fleet?.tools || []),
    ];
    const allLicenses = [
      ...assets.filter((a) => isLicenseAsset(a.type)),
      ...(fleet?.licenses || []),
    ];

    if (reqs.require_non_nft || isAdrift) {
      const hasNonNFT = allShips.some((s) => !s.is_nft);
      if (!hasNonNFT) {
        return {
          valid: false,
          error: 'REQUISITO: La flota debe incluir al menos UNA NAVE NO-NFT.',
        };
      }
    }
    if (reqs.require_ship && allShips.length === 0) {
      return { valid: false, error: 'REQUISITO: Debes incluir al menos UNA NAVE.' };
    }
    if (reqs.require_tool && allTools.length === 0) {
      return {
        valid: false,
        error: 'REQUISITO DE EXTRACCIÓN: Se requiere al menos una Herramienta (Tool).',
        missingTool: true,
      };
    }
    if (reqs.require_license && allLicenses.length === 0) {
      return {
        valid: false,
        error: 'REQUISITO: Debes incluir una LICENCIA espacial activa.',
      };
    }
    return { valid: true };
  };

  const toggleAssetSelection = (asset: Asset) => {
    if (busyAssetIds.has(asset.id)) {
      playSfx(300);
      triggerNotificationRef.current?.(
        '⛔ ESTE ACTIVO SE ENCUENTRA EN VUELO Y NO SE PUEDE SELECCIONAR'
      );
      return;
    }
    playSfx(660);
    setSelectedAssets((prev) =>
      prev.find((a) => a.id === asset.id)
        ? prev.filter((a) => a.id !== asset.id)
        : [...prev, asset]
    );
  };

  const handleAutoArmFleet = () => {
    playSfx(880);
    const chosen: Asset[] = [];
    const availableShips = inventoryAssets.filter(
      (a) => isShipAsset(a.type) && !busyAssetIds.has(a.id)
    );
    if (availableShips[0]) chosen.push(availableShips[0]);

    const availableAstro = inventoryAssets.filter(
      (a) => String(a.type || '').toLowerCase().includes('astrobot') && !busyAssetIds.has(a.id)
    );
    if (availableAstro[0]) chosen.push(availableAstro[0]);

    const availableTool = inventoryAssets.filter(
      (a) => isToolAsset(a.type) && !busyAssetIds.has(a.id)
    );
    if (availableTool[0]) chosen.push(availableTool[0]);

    setSelectedAssets(chosen);
  };

  const handleApplySavedFleet = (fleet: Fleet) => {
    if (selectedFleet?.id === fleet.id) {
      playSfx(660);
      setSelectedFleet(null);
      return;
    }

    const savedMembers = [
      ...(fleet.ships || []),
      ...(fleet.astrobots || []),
      ...(fleet.tools || []),
      ...(fleet.consumables || []),
      ...(fleet.licenses || []),
    ];

    const usedIds = new Set<string>();
    const resolvedAssets: Asset[] = [];
    let skippedCount = 0;

    for (const member of savedMembers) {
      const mId = String(member?.id || '').trim();
      const mSeedId = String(member?.seed_id || '').trim();
      const mName = String(member?.name || '').trim().toLowerCase();

      const match = inventoryAssets.find((inv) => {
        if (busyAssetIds.has(inv.id) || usedIds.has(inv.id)) return false;
        if (mId && inv.id === mId) return true;
        if (mSeedId && inv.seed_id && inv.seed_id === mSeedId) return true;
        if (mName && inv.name.trim().toLowerCase() === mName) return true;
        return false;
      });

      if (match) {
        usedIds.add(match.id);
        resolvedAssets.push(match);
      } else {
        skippedCount += 1;
      }
    }

    if (resolvedAssets.length === 0) {
      playSfx(300);
      triggerNotification?.(
        `⚠️ LOS ACTIVOS DE "${fleet.name.toUpperCase()}" ESTÁN EN VUELO O NO DISPONIBLES`
      );
      return;
    }

    playSfx(960);
    setSelectedAssets(resolvedAssets);
    setSelectedFleet(fleet);

    if (skippedCount > 0) {
      triggerNotification?.(
        `⚠️ FLOTA "${fleet.name.toUpperCase()}" CARGADA (${resolvedAssets.length} DISPONIBLES, ${skippedCount} EN VUELO O NO DISPONIBLES)`
      );
    } else {
      triggerNotification?.(
        `✅ FLOTA "${fleet.name.toUpperCase()}" CARGADA (${resolvedAssets.length} ACTIVOS)`
      );
    }
  };

  const handleOpenSaveFleet = async () => {
    const licensed = hasFleetLicenseAccess || (await hasFleetLicense(currentUserId));
    if (!licensed) {
      playSfx(300);
      triggerNotification?.(
        '🔒 REQUIERE LICENCIA DE FLOTA (ID #7). OBTENLA EN EL MARKETPLACE O CANJE PARA GUARDAR FLOTAS PREARMADAS.'
      );
      return;
    }
    if (!selectedAssets.some((a) => isShipAsset(a.type))) {
      playSfx(300);
      triggerNotification?.('⚠️ SELECCIONA AL MENOS UNA NAVE PARA GUARDAR LA FLOTA');
      return;
    }
    playSfx(660);
    setIsSaveFleetOpen((prev) => !prev);
  };

  const handleSaveCurrentFleet = async () => {
    if (savingFleet) return;
    const licensed = await hasFleetLicense(currentUserId);
    if (!licensed) {
      playSfx(300);
      setIsSaveFleetOpen(false);
      triggerNotification?.(
        '🔒 BLOQUEADO: NECESITAS LICENCIA DE FLOTA (ID #7) PARA GUARDAR FLOTAS PREARMADAS.'
      );
      return;
    }

    const cleanName = newFleetName.trim();
    if (cleanName.length < 3) {
      playSfx(300);
      triggerNotification?.('⚠️ EL NOMBRE DE LA FLOTA DEBE TENER AL MENOS 3 CARACTERES');
      return;
    }

    const ships = selectedAssets.filter((a) => isShipAsset(a.type));
    if (ships.length === 0) {
      playSfx(300);
      triggerNotification?.('⚠️ LA FLOTA DEBE INCLUIR AL MENOS UNA NAVE');
      return;
    }

    const astrobots = selectedAssets.filter((a) =>
      String(a.type || '').toLowerCase().includes('astrobot')
    );
    const tools = selectedAssets.filter((a) => isToolAsset(a.type));
    const consumables = selectedAssets.filter((a) =>
      String(a.type || '').toLowerCase().includes('consum')
    );

    setSavingFleet(true);
    try {
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        'create_custom_fleet_secure',
        {
          p_fleet_name: cleanName,
          p_ship_ids: ships.map((s) => s.id),
          p_astrobot_ids: astrobots.map((a) => a.id),
          p_tool_ids: tools.map((t) => t.id),
          p_consumable_ids: consumables.map((c) => c.id),
        }
      );

      if (rpcError) throw rpcError;
      if (rpcData && rpcData.success === false) {
        throw new Error(rpcData.error || 'No se pudo guardar la flota.');
      }

      playSfx(1200);
      triggerNotification?.(`✅ FLOTA PREARMADA "${cleanName.toUpperCase()}" GUARDADA`);
      setNewFleetName('');
      setIsSaveFleetOpen(false);
      await syncDatabaseData('full');
    } catch (err: any) {
      playSfx(300);
      triggerNotification?.(`⛔ ERROR AL GUARDAR FLOTA: ${err?.message || 'Error desconocido'}`);
    } finally {
      setSavingFleet(false);
    }
  };

  const handleOpenJourneyModal = async () => {
    playSfx(880);
    const compValidation = validateFleetComposition(activeGcObject, selectedAssets, selectedFleet);
    if (!compValidation.valid) {
      if (compValidation.missingTool) {
        playSfx(300);
        setShowToolRequiredModal(true);
        return;
      }
      setLaunchError(compValidation.error || 'Faltan componentes requeridos.');
      return;
    }
    setLaunchError(null);
    setIsStartJourneyOpen(true);

    const tel =
      economyTelemetry ||
      (await miningService.fetchEconomyAndTravelTelemetry().catch(() => null));
    if (tel && !economyTelemetry) setEconomyTelemetry(tel);

    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.user?.id) {
      await fetchExternalBonuses(session.user.id);
    }
    setResolvedBlock3Skills(localBlock3Preview);
  };

  const executeLaunchTransaction = async () => {
    if (loading) return;
    setLaunchError(null);
    playSfx(1200);

    const compValidation = validateFleetComposition(activeGcObject, selectedAssets, selectedFleet);
    if (!compValidation.valid) {
      if (compValidation.missingTool) {
        setIsStartJourneyOpen(false);
        setShowToolRequiredModal(true);
        return;
      }
      setLaunchError(compValidation.error || 'Validación fallida.');
      return;
    }

    setLoading(true);
    try {
      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser();
      if (!currentUser) throw new Error('Usuario no autenticado');

      const launchShipIds = selectedAssets
        .filter((a) => isShipAsset(a.type))
        .map((a) => a.id)
        .filter(Boolean);

      const { data: rpcData, error } = await supabase.rpc('launch_expedition_master_audit', {
        p_user_id: currentUser.id,
        p_cluster_id: selectedGC ?? 'INA',
        p_ship_ids: launchShipIds,
        p_tool_id: selectedTool?.id ?? selectedTool?.seed_id ?? null,
      });

      if (error) throw error;
      if (rpcData && rpcData.success === false) {
        throw new Error(rpcData.error || rpcData.message || 'Error al iniciar la expedición.');
      }

      setIsStartJourneyOpen(false);
      setSelectedAssets([]);
      setIsDispatchPanelActive(false);
      setCurrentStep('GC');
      setSelectedPlanet(null);
      await syncDatabaseData('full');
      window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
      triggerNotificationRef.current?.(
        `🚀 EXPEDICIÓN DESPLEGADA (${totalExpeditionProbability}% NETO)`
      );
    } catch (err: any) {
      setLaunchError(err.message || 'Error de comunicación');
    } finally {
      setLoading(false);
    }
  };

  const handleRecallExpedition = async (expeditionId: string) => {
    if (recallingExpeditionId) return;
    setRecallingExpeditionId(expeditionId);
    playSfx(880);
    try {
      const { data, error } = await supabase.rpc('cancel_recall_expedition', {
        p_expedition_id: expeditionId,
      });
      if (error) throw error;
      if (data?.success) {
        playSfx(1200);
        setConfirmRecallId(null);
        triggerNotificationRef.current?.('🚨 RETORNO DE EMERGENCIA ORDENADO.');
        await syncDatabaseData('flights');
        window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
      }
    } catch (err: any) {
      playSfx(300);
      triggerNotificationRef.current?.(`⛔ ERROR: ${err.message}`);
    } finally {
      setRecallingExpeditionId(null);
    }
  };

  const claimSingleExpedition = async (
    exp: Expedition
  ): Promise<{ metal: number; crystal: number }> => {
    const timing = resolveFlightTiming(exp, now);
    if (!timing.isFinished || !isValidUUID(exp.id)) {
      return { metal: 0, crystal: 0 };
    }
    setClaimingExpeditionId(exp.id);
    try {
      if (exp.source_table === 'domination_expeditions') {
        const { error: updErr } = await supabase
          .from('domination_expeditions')
          .update({ is_claimed: true, phase: 'CLAIMED', updated_at: new Date().toISOString() })
          .eq('id', exp.id);
        if (updErr) throw updErr;
        return {
          metal: Number(exp.calculated_max_metal || 0),
          crystal: Number(exp.calculated_max_crystal || 0),
        };
      }

      const { data, error } = await supabase.rpc('claim_expedition_secure', {
        p_expedition_id: exp.id,
      });
      if (error) throw error;
      if (data?.success) {
        return {
          metal: Number(data.metal_mined || 0),
          crystal: Number(data.crystal_mined || 0),
        };
      }
      return { metal: 0, crystal: 0 };
    } finally {
      setClaimingExpeditionId(null);
    }
  };

  const handleClaimExpeditionRewards = async (exp: Expedition) => {
    const timing = resolveFlightTiming(exp, now);
    if (!timing.isFinished || !isValidUUID(exp.id)) {
      playSfx(300);
      return;
    }
    playSfx(880);
    try {
      const gained = await claimSingleExpedition(exp);
      playSfx(1200);
      setRewardSummaryData({
        title: 'Recompensa reclamada',
        count: 1,
        metal: gained.metal,
        crystal: gained.crystal,
      });
      setIsRewardSummaryOpen(true);
      await syncDatabaseData('flights');
      window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
    } catch (err: any) {
      playSfx(300);
      triggerNotificationRef.current?.(`⛔ ERROR AL RECLAMAR: ${err.message}`);
    }
  };

  const visibleActiveFlights = useMemo(
    () => activeExpeditions.filter((exp) => exp.status !== 'CLAIMED'),
    [activeExpeditions]
  );

  const readyFlights = useMemo(
    () => visibleActiveFlights.filter((exp) => resolveFlightTiming(exp, now).isFinished),
    [visibleActiveFlights, now]
  );

  const filteredFlights = useMemo(() => {
    const list = visibleActiveFlights.filter((exp) => {
      if (activeFlightCategory === 'ALL') return true;
      return resolveExpeditionType(exp) === activeFlightCategory;
    });
    return [...list].sort((a, b) => {
      const aDone = resolveFlightTiming(a, now).isFinished ? 1 : 0;
      const bDone = resolveFlightTiming(b, now).isFinished ? 1 : 0;
      return bDone - aDone;
    });
  }, [visibleActiveFlights, activeFlightCategory, now]);

  const handleClaimAllFlights = async () => {
    if (!readyFlights.length || claimAllRunning) return;
    setClaimAllRunning(true);
    playSfx(880);
    let totalMetal = 0;
    let totalCrystal = 0;
    let claimedCount = 0;
    try {
      for (const exp of readyFlights) {
        const gained = await claimSingleExpedition(exp);
        totalMetal += gained.metal;
        totalCrystal += gained.crystal;
        claimedCount += 1;
      }
      playSfx(1200);
      setRewardSummaryData({
        title: 'Claim all completado',
        count: claimedCount,
        metal: totalMetal,
        crystal: totalCrystal,
      });
      setIsRewardSummaryOpen(true);
      await syncDatabaseData('flights');
      window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
    } catch (err: any) {
      playSfx(300);
      triggerNotificationRef.current?.(`⛔ ERROR EN CLAIM ALL: ${err.message}`);
    } finally {
      setClaimAllRunning(false);
    }
  };

  const categoryTotals = useMemo(() => {
    const countType = (matcher: (t: string) => boolean) =>
      inventoryAssets.filter((a) => matcher(a.type || '')).length;
    return {
      Fleets: fleets.length,
      Naves: countType((tType) => isShipAsset(tType)),
      Astrobots: countType((tType) => tType.toLowerCase().includes('astrobot')),
      Tools: countType((tType) => isToolAsset(tType)),
      Licencia: countType((tType) => isLicenseAsset(tType)),
      Consumibles: countType((tType) => tType.toLowerCase().includes('consum')),
    };
  }, [inventoryAssets, fleets.length]);

  const stackedInventory = useMemo(() => {
    if (currentLeftCategory === 'Fleets') return [];
    const list = inventoryAssets.filter((a) => {
      if (a.type.toLowerCase() !== currentLeftCategory.toLowerCase()) return false;
      if (
        assetSearchQuery.trim() !== '' &&
        !a.name.toLowerCase().includes(assetSearchQuery.toLowerCase())
      ) {
        return false;
      }
      if (roleFilter !== 'ALL' && isShipAsset(a.type)) {
        return inferAssetRoleTag(a) === roleFilter;
      }
      return true;
    });
    const stacked = stackAssets(list);
    if (sortBy === 'RARITY') {
      return [...stacked].sort((a, b) =>
        String(a.representative.rarity || '').localeCompare(String(b.representative.rarity || ''))
      );
    }
    if (sortBy === 'POWER') {
      return [...stacked].sort(
        (a, b) => Number(b.representative.attack || 0) - Number(a.representative.attack || 0)
      );
    }
    return [...stacked].sort((a, b) =>
      String(a.representative.name || '').localeCompare(String(b.representative.name || ''))
    );
  }, [inventoryAssets, currentLeftCategory, assetSearchQuery, roleFilter, sortBy]);

  const getCategoryIcon = (category: LeftMenuCategory) => {
    switch (category) {
      case 'Naves':
        return <Rocket className="w-3.5 h-3.5 text-cyan-400" />;
      case 'Tools':
        return <Wrench className="w-3.5 h-3.5 text-amber-400" />;
      case 'Astrobots':
        return <Bot className="w-3.5 h-3.5 text-emerald-400" />;
      case 'Licencia':
        return <FileText className="w-3.5 h-3.5 text-purple-400" />;
      case 'Consumibles':
        return <Package className="w-3.5 h-3.5 text-pink-400" />;
      default:
        return <Box className="w-3.5 h-3.5 text-cyan-400" />;
    }
  };

  if (viewMode === 'mining') {
    return (
      <MiningView
        onBack={() => {
          setViewMode('expeditions');
          if (initialView === 'flights' && onBack) onBack();
        }}
        triggerNotification={triggerNotification}
      />
    );
  }

  if (viewMode === 'domination') {
    return (
      <DominationView
        onBack={() => {
          setViewMode('expeditions');
          if (initialView === 'flights' && onBack) onBack();
        }}
        triggerNotification={triggerNotification}
      />
    );
  }

  if (initialView === 'flights') {
    const tabCounts = {
      ALL: visibleActiveFlights.length,
      EXPLORATION: visibleActiveFlights.filter((e) => resolveExpeditionType(e) === 'EXPLORATION')
        .length,
      MINING: visibleActiveFlights.filter((e) => resolveExpeditionType(e) === 'MINING').length,
      DOMINATION: visibleActiveFlights.filter((e) => resolveExpeditionType(e) === 'DOMINATION')
        .length,
    };

    return (
      <div
        style={{
          clipPath:
            'polygon(26px 0,calc(100% - 26px) 0,100% 26px,100% calc(100% - 26px),calc(100% - 26px) 100%,26px 100%,0 calc(100% - 26px),0 26px)',
        }}
        className="relative w-full h-[84dvh] min-h-[420px] max-h-full flex flex-col bg-gradient-to-b from-[#051221]/98 to-[#030812]/98 border-2 border-cyan-400/75 shadow-[0_0_70px_rgba(0,242,255,0.28)] font-mono text-cyan-50 overflow-hidden select-none"
      >
        <div className="flex flex-wrap items-center gap-2.5 px-5 py-3.5 border-b border-cyan-900/60 bg-gradient-to-r from-cyan-500/10 to-transparent shrink-0">
          <Radio className="w-5 h-5 text-cyan-400 shrink-0" />
          <h2 className="text-base sm:text-xl font-black tracking-[0.1em] uppercase text-white drop-shadow-[0_0_14px_rgba(0,242,255,0.45)]">
            Expedition in flight
          </h2>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 border border-cyan-400/60 text-cyan-300 text-[9px] font-extrabold tracking-[0.16em] uppercase">
            <i className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />
            TELEMETRÍA EN VIVO
          </span>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="hidden md:flex items-center gap-1.5 text-[9.5px] font-bold">
              <span className="px-2.5 py-1.5 border border-cyan-900/70 bg-[#040c16] text-cyan-300/75">
                METAL <strong className="text-amber-300 ml-1">{hudMetal.toLocaleString()}</strong>
              </span>
              <span className="px-2.5 py-1.5 border border-cyan-900/70 bg-[#040c16] text-cyan-300/75">
                CRISTAL <strong className="text-purple-300 ml-1">{hudCrystal.toLocaleString()}</strong>
              </span>
            </div>

            <button
              type="button"
              disabled={!readyFlights.length || claimAllRunning}
              onClick={handleClaimAllFlights}
              style={{
                clipPath:
                  'polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)',
              }}
              className="px-4 py-2 bg-gradient-to-r from-amber-400 to-orange-500 disabled:bg-none disabled:bg-[#0d2230] disabled:text-cyan-400/45 text-[#140c02] text-[10px] font-black tracking-[0.12em] uppercase flex items-center gap-2 cursor-pointer disabled:cursor-default"
            >
              <span>{t('expeditions.claim_all', 'Claim all')}</span>
              <em className="not-italic px-1.5 py-0.5 bg-[#140c02] text-amber-300 text-[9px]">
                {readyFlights.length}
              </em>
            </button>

            {onBack && (
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => {
                  playSfx(440);
                  onBack();
                }}
                className="w-8 h-8 rounded-full border-2 border-cyan-400/80 bg-cyan-500/10 hover:bg-cyan-400 hover:text-[#04080e] text-cyan-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 px-5 py-2.5 border-b border-cyan-900/60 shrink-0">
          {(
            [
              { key: 'ALL', label: 'Todas' },
              { key: 'EXPLORATION', label: 'Exploración' },
              { key: 'MINING', label: 'Minería' },
              { key: 'DOMINATION', label: 'Dominación' },
            ] as const
          ).map((tab) => {
            const active = activeFlightCategory === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  playSfx(660);
                  setActiveFlightCategory(tab.key);
                }}
                className={`px-3.5 py-2 border text-[10px] font-bold tracking-[0.14em] uppercase flex items-center gap-2 cursor-pointer ${
                  active
                    ? 'border-cyan-400 text-cyan-200 bg-cyan-500/15 shadow-[0_0_14px_rgba(0,242,255,0.25)]'
                    : 'border-cyan-950 bg-[#061423] text-cyan-300/60 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <em className="not-italic text-amber-300">{tabCounts[tab.key]}</em>
              </button>
            );
          })}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5 custom-scrollbar">
          {loading && filteredFlights.length === 0 ? (
            <div className="py-16 text-center text-xs tracking-[0.2em] text-cyan-300 uppercase">
              SINCRONIZANDO TELEMETRÍA DE VUELOS...
            </div>
          ) : filteredFlights.length === 0 ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-center text-cyan-300/60">
              <Radio className="w-11 h-11 text-cyan-400/50" />
              <span className="text-xs tracking-[0.22em] uppercase">
                NO HAY EXPEDICIONES EN VUELO
              </span>
            </div>
          ) : (
            filteredFlights.map((exp) => {
              const expType = resolveExpeditionType(exp);
              const timing = resolveFlightTiming(exp, now);
              const {
                totalSec,
                elapsedSec,
                remainingSec,
                pct,
                phaseLabel,
                isFinished,
                hasValidTimestamps,
              } = timing;
              const isOpen = openFlightIds[exp.id] ?? isFinished;
              const snap = parseSnapshot(exp);
              const eventsList: any[] = Array.isArray(snap.events) ? snap.events : [];
              const equippedList = resolveExpeditionAssets(exp, inventoryAssets);
              const matchedGc = resolveGcForExpedition(exp);

              const gcMaxMetal =
                snap.gc_max_metal !== undefined && snap.gc_max_metal !== null
                  ? Number(snap.gc_max_metal)
                  : matchedGc?.max_metal !== null && matchedGc?.max_metal !== undefined
                  ? Number(matchedGc.max_metal)
                  : null;
              const gcMaxCrystal =
                snap.gc_max_crystal !== undefined && snap.gc_max_crystal !== null
                  ? Number(snap.gc_max_crystal)
                  : matchedGc?.max_crystal !== null && matchedGc?.max_crystal !== undefined
                  ? Number(matchedGc.max_crystal)
                  : null;

              const minedNow = computeLiveMinedAmounts(
                exp,
                elapsedSec,
                totalSec,
                gcMaxMetal,
                gcMaxCrystal
              );

              const palette =
                expType === 'MINING'
                  ? {
                      border: 'border-amber-400/65',
                      bar: 'border-l-amber-400',
                      badge: 'border-amber-400 text-amber-300 bg-amber-500/15',
                      status: 'text-amber-300',
                      btn: 'bg-gradient-to-r from-amber-400 to-orange-400 text-[#140c02]',
                      label: 'MINERÍA',
                      midNode: 'YACIMIENTO',
                    }
                  : expType === 'DOMINATION'
                  ? {
                      border: 'border-rose-400/65',
                      bar: 'border-l-rose-400',
                      badge: 'border-rose-400 text-rose-300 bg-rose-500/15',
                      status: 'text-rose-300',
                      btn: 'bg-gradient-to-r from-rose-400 to-pink-400 text-[#14050a]',
                      label: 'DOMINACIÓN',
                      midNode: 'OBJETIVO',
                    }
                  : {
                      border: 'border-cyan-400/65',
                      bar: 'border-l-cyan-400',
                      badge: 'border-cyan-400 text-cyan-200 bg-cyan-500/15',
                      status: 'text-cyan-300',
                      btn: 'bg-gradient-to-r from-cyan-400 to-sky-400 text-[#04080e]',
                      label: 'EXPLORACIÓN',
                      midNode: 'DESTINO',
                    };

              const markerLeft =
                pct >= 100
                  ? 100
                  : pct < 40
                  ? (pct / 40) * 50
                  : pct < 60
                  ? 50
                  : 50 + ((pct - 60) / 40) * 50;

              return (
                <div
                  key={exp.id}
                  className={`border border-l-4 ${palette.border} ${palette.bar} bg-gradient-to-r from-cyan-500/5 to-[#040c16]/95 ${
                    isFinished ? 'shadow-[0_0_28px_rgba(0,242,255,0.22)]' : ''
                  }`}
                >
                  <div
                    onClick={() =>
                      setOpenFlightIds((prev) => ({ ...prev, [exp.id]: !isOpen }))
                    }
                    className="flex flex-wrap items-center gap-2.5 px-5 py-3 cursor-pointer"
                  >
                    <span
                      className={`px-2 py-0.5 border text-[9px] font-black tracking-[0.14em] uppercase ${palette.badge}`}
                    >
                      {palette.label}
                    </span>
                    <h3 className="text-sm sm:text-base font-black uppercase text-white tracking-wide">
                      {exp.fleet_name}
                    </h3>
                    <small className="text-[10px] text-cyan-300/60">
                      #{String(exp.id).slice(0, 8).toUpperCase()}
                    </small>
                    <span className="ml-auto flex items-center gap-2 text-[10px] font-black uppercase">
                      <i
                        className={`w-2 h-2 rounded-full ${
                          expType === 'MINING'
                            ? 'bg-amber-400'
                            : expType === 'DOMINATION'
                            ? 'bg-rose-400'
                            : 'bg-cyan-400'
                        }`}
                      />
                      <span className={palette.status}>{phaseLabel}</span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-cyan-300/70" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-cyan-300/70" />
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 px-5">
                    <div className="border border-cyan-950 bg-[#030a12]/80 px-3 py-1.5 flex items-center justify-between">
                      <small className="text-[8px] text-cyan-300/60 uppercase">Duración total</small>
                      <strong className="text-xs sm:text-sm text-white">
                        {totalSec > 0 ? formatDurationHms(totalSec) : 'SIN DATO'}
                      </strong>
                    </div>
                    <div className="border border-cyan-950 bg-[#030a12]/80 px-3 py-1.5 flex items-center justify-between">
                      <small className="text-[8px] text-cyan-300/60 uppercase">Transcurrido</small>
                      <strong className={`text-xs sm:text-sm ${palette.status}`}>
                        {formatDurationHms(elapsedSec)}
                      </strong>
                    </div>
                    <div className="border border-cyan-950 bg-[#030a12]/80 px-3 py-1.5 flex items-center justify-between">
                      <small className="text-[8px] text-cyan-300/60 uppercase">
                        Tiempo restante
                      </small>
                      <strong className="text-xs sm:text-sm text-white">
                        {formatDurationHms(remainingSec)}
                      </strong>
                    </div>
                  </div>

                  {!hasValidTimestamps && (
                    <div className="mx-5 mt-2 px-3 py-1.5 border border-amber-500/40 bg-amber-950/25 text-[8.5px] text-amber-200 uppercase">
                      Revisar marcas de tiempo en el vuelo (launch_time / estimated_return_time /
                      return_ends_at).
                    </div>
                  )}

                  <div className="relative mx-6 my-6 h-1.5 bg-[#071828] border border-cyan-900/60">
                    <div
                      className="h-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                    <div
                      style={{ left: '0%' }}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#040c16] border-2 border-cyan-400"
                    >
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[8px] text-cyan-300/70">
                        BASE
                      </span>
                    </div>
                    <div
                      style={{ left: '50%' }}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#040c16] border-2 border-cyan-400"
                    >
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[8px] text-cyan-300/70 whitespace-nowrap">
                        {palette.midNode}
                      </span>
                    </div>
                    <div
                      style={{ left: '100%' }}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#040c16] border-2 border-cyan-400"
                    >
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[8px] text-cyan-300/70">
                        BASE
                      </span>
                    </div>
                    <div
                      style={{ left: `${markerLeft}%` }}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-cyan-400 text-[#04080e] flex items-center justify-center shadow-[0_0_12px_#00f2ff]"
                    >
                      <Rocket className="w-3 h-3" />
                    </div>
                  </div>

                  {isFinished && (
                    <div className="mx-5 mb-2.5 px-3.5 py-2 border border-cyan-400/60 bg-cyan-500/10 text-[10px] font-black text-cyan-200 uppercase">
                      ¡La flota ha regresado! Reclama tu botín.
                    </div>
                  )}

                  {isOpen && (
                    <div className="px-5 pb-3 space-y-2.5 text-[10px]">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        <div className="border border-cyan-950 bg-[#030a12]/80 p-3 space-y-1">
                          <div className="text-[8.5px] font-black text-cyan-300 uppercase">
                            Destino y telemetría
                          </div>
                          <div className="text-cyan-100">
                            Sector: <strong>{exp.sector_name || 'SECTOR'}</strong> · Clúster:{' '}
                            <strong>{matchedGc?.name || exp.galaxy_cluster || 'GC'}</strong>
                          </div>
                          <div className="text-cyan-300/70">
                            {exp.source_table === 'domination_expeditions' ? (
                              <>
                                Acción: <strong>{exp.action_type || 'ATTACK'}</strong> · QMP:{' '}
                                <strong>{exp.qmp_consumed ? 'QUEMADO' : 'NO'}</strong>
                              </>
                            ) : (
                              <>
                                Base GC:{' '}
                                <strong>
                                  {snap.gc_base_duration_minutes ??
                                    matchedGc?.base_duration_minutes ??
                                    '—'}{' '}
                                  min
                                </strong>
                                {snap.gc_effective_duration_minutes ? (
                                  <span className="ml-2 text-cyan-200">
                                    · Efectivo:{' '}
                                    <strong>{snap.gc_effective_duration_minutes} min</strong>
                                  </span>
                                ) : null}
                                {gcMaxMetal !== null || gcMaxCrystal !== null ? (
                                  <span className="ml-2 text-amber-300/80">
                                    · Límite GC: {gcMaxMetal ?? '—'}M / {gcMaxCrystal ?? '—'}C
                                  </span>
                                ) : null}
                              </>
                            )}
                          </div>
                        </div>

                        <div className="border border-cyan-950 bg-[#030a12]/80 p-3 grid grid-cols-2 gap-2 items-center">
                          <div className="border border-cyan-950 bg-[#051220] px-3 py-2 flex items-center justify-between gap-2">
                            <span className="text-[8px] text-cyan-300/70">METAL</span>
                            <strong className="text-amber-300">
                              {minedNow.liveMetal.toLocaleString()}{' '}
                              <span className="text-[8px] text-cyan-300/60">
                                / ~{minedNow.capMetal.toLocaleString()}
                              </span>
                            </strong>
                          </div>
                          <div className="border border-cyan-950 bg-[#051220] px-3 py-2 flex items-center justify-between gap-2">
                            <span className="text-[8px] text-cyan-300/70">CRISTAL</span>
                            <strong className="text-purple-300">
                              {minedNow.liveCrystal.toLocaleString()}{' '}
                              <span className="text-[8px] text-cyan-300/60">
                                / ~{minedNow.capCrystal.toLocaleString()}
                              </span>
                            </strong>
                          </div>
                        </div>
                      </div>

                      {eventsList.length > 0 && (
                        <div className="border border-cyan-950 bg-[#030a12]/80 p-3 space-y-1.5">
                          <div className="text-[8.5px] font-black text-cyan-300 uppercase">
                            Expedition events ({eventsList.length})
                          </div>
                          {eventsList.map((ev: any, i: number) => (
                            <div
                              key={i}
                              className="border border-cyan-950 bg-[#051322] px-2.5 py-1.5 flex justify-between gap-2"
                            >
                              <span className="text-white font-bold">
                                {ev.title || ev.h || 'Evento'}
                              </span>
                              <span className="text-cyan-300">
                                {ev.reward || ev.r || 'REGISTRADO'}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {equippedList.length > 0 && (
                        <div className="border border-cyan-950 bg-[#030a12]/80 p-3 space-y-1.5">
                          <div className="text-[8.5px] font-black text-cyan-300 uppercase">
                            Assets equipados ({equippedList.length})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {equippedList.map((a) => (
                              <span
                                key={a.id}
                                className="px-2 py-1 border border-cyan-800/70 bg-[#061829] text-[8.5px] text-cyan-100 inline-flex items-center gap-1.5"
                              >
                                <img
                                  src={a.image_url}
                                  alt={a.name}
                                  className="w-5 h-5 object-contain rounded-sm bg-[#030a12] shrink-0"
                                />
                                <span>{a.name}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-cyan-950/80">
                    <span className="text-[9px] text-cyan-300/65 uppercase">
                      {isFinished ? 'REGRESÓ A BASE · LISTA' : 'FLOTA EN OPERACIÓN'}
                    </span>

                    {isFinished ? (
                      <button
                        type="button"
                        disabled={claimingExpeditionId === exp.id}
                        onClick={() => handleClaimExpeditionRewards(exp)}
                        style={{
                          clipPath:
                            'polygon(12px 0,100% 0,calc(100% - 12px) 100%,0 100%)',
                        }}
                        className={`px-6 py-2 text-[11px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-50 ${palette.btn}`}
                      >
                        CLAIM
                      </button>
                    ) : exp.source_table !== 'domination_expeditions' &&
                      exp.status !== 'RETURNING' ? (
                      <button
                        type="button"
                        disabled={recallingExpeditionId === exp.id}
                        onClick={() => {
                          if (confirmRecallId === exp.id) {
                            handleRecallExpedition(exp.id);
                          } else {
                            playSfx(440);
                            setConfirmRecallId(exp.id);
                            setTimeout(() => {
                              setConfirmRecallId((cur) => (cur === exp.id ? null : cur));
                            }, 3500);
                          }
                        }}
                        className={`px-4 py-2 border border-rose-500 text-[9.5px] font-black uppercase cursor-pointer ${
                          confirmRecallId === exp.id
                            ? 'bg-rose-500 text-white'
                            : 'bg-rose-950/40 text-rose-300 hover:bg-rose-500 hover:text-white'
                        }`}
                      >
                        {confirmRecallId === exp.id
                          ? '¿Confirmar retorno?'
                          : 'Retorno de emergencia'}
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {isRewardSummaryOpen && rewardSummaryData && (
          <div className="fixed inset-0 z-[140] bg-[#020810]/85 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-sm border-2 border-amber-400 bg-[#05111d] p-6 text-center space-y-3.5 shadow-[0_0_50px_rgba(255,185,56,0.35)]">
              <h3 className="text-base font-black tracking-[0.12em] uppercase text-amber-300">
                {rewardSummaryData.title}
              </h3>
              <div className="flex justify-between px-3.5 py-2.5 border border-cyan-900/70 bg-[#030a12] text-xs">
                <span className="text-cyan-300/70 uppercase">Flotas recuperadas</span>
                <strong className="text-white">{rewardSummaryData.count}</strong>
              </div>
              <div className="flex justify-between px-3.5 py-2.5 border border-cyan-900/70 bg-[#030a12] text-xs">
                <span className="text-cyan-300/70 uppercase">Metal</span>
                <strong className="text-amber-300">
                  +{rewardSummaryData.metal.toLocaleString()}
                </strong>
              </div>
              <div className="flex justify-between px-3.5 py-2.5 border border-cyan-900/70 bg-[#030a12] text-xs">
                <span className="text-cyan-300/70 uppercase">Cristal</span>
                <strong className="text-purple-300">
                  +{rewardSummaryData.crystal.toLocaleString()}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsRewardSummaryOpen(false);
                  setRewardSummaryData(null);
                }}
                className="w-full py-2.5 bg-gradient-to-r from-amber-400 to-orange-500 text-[#140c02] text-xs font-black uppercase cursor-pointer"
              >
                {t('expeditions.accept', 'Aceptar')}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const hasShipSelected = selectedAssets.some((a) => isShipAsset(a.type));
  const hasToolSelected = selectedAssets.some((a) => isToolAsset(a.type));
  const hasAstroSelected = selectedAssets.some((a) =>
    String(a.type || '').toLowerCase().includes('astrobot')
  );
  const currentStepIndex = selectedAssets.length === 0 ? 1 : !hasToolSelected ? 2 : 3;

  return (
    <div className="w-full h-full max-h-full flex flex-col overflow-hidden" id="swgoh-expedition-screen">
      <GalaxyFrame
        className="w-full max-w-7xl mx-auto h-full max-h-full flex flex-col min-h-0 font-mono text-left select-none text-white"
        innerPadding="p-2 sm:p-3 h-full flex flex-col min-h-0"
      >
        <div className="flex flex-col gap-1.5 h-full min-h-0 flex-1 overflow-hidden">
          {!isDispatchPanelActive ? (
            <>
              <div className="w-full bg-[#040a11]/95 border border-cyan-500/35 px-3.5 py-2.5 rounded-lg flex justify-between items-center shrink-0">
                <div className="border-l-2 border-cyan-400 pl-3 flex flex-col gap-0.5 text-left">
                  <span className="text-[8px] sm:text-[9px] tracking-[0.22em] text-cyan-300/75 uppercase">
                    COMANDO DE EXPEDICIONES • RED DE CLÚSTERES
                  </span>
                  <h1 className="text-sm sm:text-lg font-black tracking-[0.14em] text-cyan-200 uppercase leading-none">
                    MATRIZ DE EXPEDICIONES DE CLÚSTER
                  </h1>
                </div>

                <div className="flex items-center gap-2 text-[9px] tracking-[0.18em] text-zinc-400 uppercase">
                  <span>
                    {selectedSS ? `SECTOR FIJADO: ${selectedSS.slice(0, 8)}` : 'SECTOR FIJADO: —'}
                  </span>
                </div>
              </div>

              <div className="w-full flex-1 flex flex-col sm:flex-row gap-2 overflow-hidden items-stretch min-h-0">
                <div className="w-full sm:w-[300px] shrink-0 bg-[#040a11]/95 border border-cyan-500/30 rounded-lg p-2.5 flex flex-col justify-between h-full min-h-0">
                  <div className="flex flex-col gap-2 min-h-0 flex-1">
                    <div className="flex items-center justify-between border-b border-cyan-900/60 pb-2">
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                        <span className="text-[10px] font-black tracking-widest text-cyan-200 uppercase">
                          COORDENADAS GC
                        </span>
                      </div>
                      {(selectedGC || selectedGAL || selectedSC || selectedSS || selectedPlanet) && (
                        <button
                          onClick={handleStepBack}
                          className="flex items-center gap-1 px-2 py-0.5 border border-cyan-500/40 text-cyan-300 text-[8px] font-bold uppercase rounded bg-cyan-950/70 hover:border-cyan-300 cursor-pointer"
                        >
                          <CornerUpLeft className="w-3 h-3" /> VOLVER
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-5 gap-1 bg-black/60 p-1 rounded border border-cyan-950 text-[8px] font-bold text-center uppercase">
                      {(
                        [
                          { id: 'GC', label: 'GC', isUnlocked: true },
                          { id: 'GAL', label: 'GAL', isUnlocked: selectedGC !== null },
                          { id: 'SC', label: 'SC', isUnlocked: selectedGAL !== null },
                          { id: 'SS', label: 'SS', isUnlocked: selectedSC !== null },
                          {
                            id: 'PLANETA',
                            label: 'PLANETA',
                            isUnlocked: selectedSS !== null && dbPlanets.length > 0,
                          },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          disabled={!tab.isUnlocked}
                          onClick={() => {
                            playSfx(660);
                            setCurrentStep(tab.id);
                          }}
                          className={`py-1 rounded uppercase cursor-pointer flex items-center justify-center gap-0.5 border ${
                            currentStep === tab.id
                              ? 'bg-cyan-500 text-[#04080e] border-cyan-300 font-black'
                              : tab.isUnlocked
                              ? 'bg-[#06111b] text-cyan-200 border-cyan-900/60 hover:border-cyan-500'
                              : 'bg-black/30 text-zinc-700 border-zinc-900 cursor-not-allowed'
                          }`}
                        >
                          {!tab.isUnlocked && <Lock className="w-2.5 h-2.5" />}
                          <span className="truncate">{tab.label}</span>
                        </button>
                      ))}
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
                      {currentStep === 'GC' &&
                        gcList.map((gc) => {
                          const reqCheck = checkGCRequirements(gc);
                          const isSelected = selectedGC === gc.id;
                          return (
                            <div
                              key={gc.id}
                              onClick={() => {
                                if (!reqCheck.allowed) {
                                  playSfx(300);
                                  triggerNotificationRef.current?.(`🔒 ${reqCheck.reason}`);
                                  return;
                                }
                                playSfx(880);
                                setSelectedGC(gc.id);
                                setCurrentStep('GAL');
                              }}
                              className={`p-2 rounded border transition-all flex flex-col gap-1 cursor-pointer ${
                                isSelected
                                  ? 'bg-[#082234] border-cyan-400 text-cyan-100'
                                  : reqCheck.allowed
                                  ? 'bg-[#050d16] border-cyan-500/25 hover:border-cyan-400/60 text-zinc-200'
                                  : 'bg-black/70 border-zinc-900 text-zinc-600 cursor-not-allowed'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="px-1.5 py-0.5 rounded bg-cyan-950 border border-cyan-500/40 text-[7.5px] font-black text-cyan-300">
                                  GC
                                </span>
                                <span className="font-black text-white text-[9.5px] truncate flex-1">
                                  {gc.name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[7px] font-black uppercase border ${
                                    reqCheck.allowed
                                      ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-300'
                                      : 'bg-red-950/80 border-red-500/50 text-red-300'
                                  }`}
                                >
                                  {reqCheck.allowed ? 'LIBRE' : 'BLOQ'}
                                </span>
                              </div>
                              <div className="flex justify-between text-[7.5px] text-zinc-400">
                                <span>ID: {String(gc.id).slice(0, 10)}</span>
                                <span>
                                  SEÑAL: {Math.round((gc.ss_discovery_rate ?? 0.5) * 100)}%
                                </span>
                              </div>
                            </div>
                          );
                        })}

                      {currentStep === 'GAL' &&
                        dbGalaxies.map((gal, idx) => (
                          <button
                            key={gal.id}
                            data-tutorial-id={idx === 0 ? 'gd-tut-galaxy-1' : undefined}
                            onClick={() => {
                              playSfx(880);
                              setSelectedGAL(gal.id);
                              setCurrentStep('SC');
                            }}
                            className={`w-full p-2.5 rounded border text-[9.5px] font-bold uppercase cursor-pointer text-left ${
                              selectedGAL === gal.id
                                ? 'bg-[#082234] border-cyan-400 text-cyan-200'
                                : 'bg-[#050d16] border-cyan-500/20 text-zinc-300 hover:border-cyan-400/50'
                            }`}
                          >
                            {gal.name}
                          </button>
                        ))}

                      {currentStep === 'SC' &&
                        dbStarClusters.map((sc, idx) => (
                          <button
                            key={sc.id}
                            data-tutorial-id={idx === 0 ? 'gd-tut-starcluster-1' : undefined}
                            onClick={() => {
                              playSfx(880);
                              setSelectedSC(sc.id);
                              setCurrentStep('SS');
                            }}
                            className={`w-full p-2.5 rounded border text-[9.5px] font-bold uppercase cursor-pointer text-left ${
                              selectedSC === sc.id
                                ? 'bg-[#082234] border-cyan-400 text-cyan-200'
                                : 'bg-[#050d16] border-cyan-500/20 text-zinc-300 hover:border-cyan-400/50'
                            }`}
                          >
                            {sc.name}
                          </button>
                        ))}

                      {currentStep === 'SS' &&
                        (dbStarSystems.length === 0 ? (
                          <div className="p-3 bg-cyan-950/25 border border-cyan-800/50 rounded-lg text-center space-y-2">
                            <p className="text-[8px] text-zinc-300 uppercase">
                              Sin Star Systems descubiertos en este Star Cluster.
                            </p>
                            <button
                              data-tutorial-id="gd-tut-armar-flota"
                              onClick={() => {
                                playSfx(880);
                                setIsDispatchPanelActive(true);
                              }}
                              className="w-full py-2 bg-cyan-500 text-[#04080e] font-black text-[9px] uppercase rounded cursor-pointer"
                            >
                              ARMAR FLOTA
                            </button>
                          </div>
                        ) : (
                          dbStarSystems.map((ss) => (
                            <button
                              key={ss.id}
                              onClick={() => {
                                playSfx(880);
                                setSelectedSS(ss.id);
                                setCurrentStep('PLANETA');
                              }}
                              className={`w-full p-2.5 rounded border text-[9.5px] font-bold uppercase cursor-pointer text-left ${
                                selectedSS === ss.id
                                  ? 'bg-[#082234] border-cyan-400 text-cyan-200'
                                  : 'bg-[#050d16] border-cyan-500/20 text-zinc-300'
                              }`}
                            >
                              {ss.name}
                            </button>
                          ))
                        ))}

                      {currentStep === 'PLANETA' &&
                        (dbPlanets.length === 0 ? (
                          <div className="p-3 bg-cyan-950/25 border border-cyan-800/50 rounded-lg text-center space-y-2">
                            <p className="text-[8px] text-zinc-400 uppercase">
                              {t('expeditions.no_planets')}
                            </p>
                            <button
                              onClick={() => {
                                playSfx(880);
                                setIsAdrift(true);
                                setIsDispatchPanelActive(true);
                              }}
                              className="w-full py-2 bg-cyan-500 text-[#04080e] font-black text-[8.5px] uppercase rounded cursor-pointer"
                            >
                              {t('expeditions.config_adrift')}
                            </button>
                          </div>
                        ) : (
                          dbPlanets.map((planet) => (
                            <div
                              key={planet.id}
                              onClick={() => {
                                playSfx(880);
                                setSelectedPlanet(planet);
                                setIsAdrift(false);
                                setIsDispatchPanelActive(true);
                              }}
                              className="p-2 rounded border border-cyan-500/25 hover:border-cyan-400 bg-[#050d16] cursor-pointer space-y-1"
                            >
                              <div className="flex justify-between items-center">
                                <span className="text-[9px] font-black text-white uppercase">
                                  {planet.name}
                                </span>
                                <span className="text-[7px] bg-cyan-950 text-cyan-300 px-1.5 py-0.5 rounded uppercase">
                                  {planet.type}
                                </span>
                              </div>
                            </div>
                          ))
                        ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-cyan-900/60 flex justify-between text-[7.5px] text-zinc-400 uppercase shrink-0">
                    <span>SEL: {selectedGC ? String(selectedGC).slice(0, 8) : '—'}</span>
                    <span>{dbGalaxies.length} GALAXIAS</span>
                  </div>
                </div>

                <div className="flex-1 border border-cyan-500/30 bg-[#03070c] rounded-lg overflow-hidden flex flex-col h-full min-h-0">
                  <div className="flex-1 min-h-0 w-full relative overflow-hidden flex items-center justify-center bg-[#020509]">
                    {isInaraSelected && (
                      <video
                        key="gc-presentation-video-top"
                        src="https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/GCs,Galaxias%20y%20demas/GC1.webm"
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover pointer-events-none opacity-85"
                      />
                    )}
                    <div className="absolute top-2.5 left-2.5 bg-[#040a12]/90 border border-cyan-500/30 px-2.5 py-1.5 text-[7.5px] text-cyan-300/80 uppercase pointer-events-none">
                      <div className="font-bold">{activeGcObject?.name || 'CLUSTER'}</div>
                      <div className="text-zinc-500 text-[6.5px] mt-0.5">
                        {formatBreadcrumbText()}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 w-full border-t border-cyan-500/30 bg-[#03070c] p-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playSfx(660);
                        setViewMode('expeditions');
                      }}
                      className="rounded border border-cyan-400 bg-[#051824] hover:bg-[#072233] p-2.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-all"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded border border-cyan-400/70 bg-cyan-950/70 flex items-center justify-center text-cyan-300 shrink-0">
                          <Sparkles className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-black text-cyan-200 uppercase tracking-wider truncate">
                            EXPLORACIÓN Y CONQUISTA
                          </div>
                          <div className="text-[7.5px] text-cyan-400/75 uppercase truncate">
                            RUTAS ESTELARES Y CONQUISTA
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400 text-[6.5px] font-black text-cyan-200 uppercase">
                          ACTIVO
                        </span>
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            playSfx(880);
                            setIsDispatchPanelActive(true);
                          }}
                          className="text-[7.5px] font-black text-cyan-300 hover:text-white uppercase tracking-wider"
                        >
                          ENTRAR ›
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      data-tutorial-id="gd-tut-switch-mining"
                      onClick={() => {
                        playSfx(880);
                        setViewMode('mining');
                      }}
                      className="rounded border border-amber-500/45 hover:border-amber-400 bg-[#070d14] hover:bg-[#120e06] p-2.5 flex items-center gap-2.5 text-left cursor-pointer transition-all"
                    >
                      <div className="w-7 h-7 rounded border border-amber-500/50 bg-amber-950/40 flex items-center justify-center text-amber-300 shrink-0">
                        <Pickaxe className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-black text-amber-200 uppercase tracking-wider truncate">
                          MINERÍA ORBITAL
                        </div>
                        <div className="text-[7.5px] text-zinc-400 uppercase truncate">
                          EXTRACCIÓN DE METAL Y CRISTAL
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      data-tutorial-id="gd-tut-switch-domination"
                      onClick={() => {
                        playSfx(880);
                        setViewMode('domination');
                      }}
                      className="rounded border border-rose-500/45 hover:border-rose-400 bg-[#070d14] hover:bg-[#15060a] p-2.5 flex items-center gap-2.5 text-left cursor-pointer transition-all"
                    >
                      <div className="w-7 h-7 rounded border border-rose-500/50 bg-rose-950/40 flex items-center justify-center text-rose-300 shrink-0">
                        <Swords className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-black text-rose-200 uppercase tracking-wider truncate">
                          DOMINACIÓN & PVP
                        </div>
                        <div className="text-[7.5px] text-zinc-400 uppercase truncate">
                          COMBATE ESTELAR Y RANKINGS
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="h-full max-h-full flex flex-col gap-1.5 lg:gap-2 overflow-hidden flex-1 min-h-0">
              <div className="shrink-0 bg-[#040b13]/95 border border-cyan-500/35 rounded-lg px-2 py-1 lg:px-3 lg:py-2 flex flex-wrap items-center justify-between gap-1.5 lg:gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      playSfx(440);
                      setIsDispatchPanelActive(false);
                    }}
                    className="px-2.5 py-1 rounded bg-[#071522] hover:bg-[#0a2033] border border-cyan-500/45 text-cyan-200 text-[8.5px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <CornerUpLeft className="w-3 h-3" /> RETORNAR AL MAPA
                  </button>
                  <div className="min-w-0">
                    <div className="text-[7.5px] tracking-[0.18em] text-cyan-300/75 uppercase truncate">
                      {formatBreadcrumbText()}
                    </div>
                    <h2 className="text-xs sm:text-sm font-black tracking-[0.14em] text-cyan-200 uppercase leading-tight truncate">
                      MATRIZ DE EXPEDICIONES DE CLÚSTER
                    </h2>
                  </div>
                </div>

                <div className="hidden md:flex items-center gap-1.5 text-[8px] font-black uppercase shrink-0">
                  {[
                    { step: 1, label: '1 ELIGE NAVES' },
                    { step: 2, label: '2 EQUIPA' },
                    { step: 3, label: '3 CONFIRMA' },
                  ].map((s) => (
                    <span
                      key={s.step}
                      className={`px-2.5 py-1 rounded border ${
                        currentStepIndex === s.step
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-[#050d16] border-cyan-950 text-zinc-500'
                      }`}
                    >
                      {s.label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex-1 min-h-0 grid grid-cols-[180px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)] gap-1.5 lg:gap-2 overflow-hidden">
                <aside className="h-full min-h-0 bg-[#040b13]/95 border border-cyan-500/30 rounded-lg p-1.5 lg:p-2 flex flex-col justify-between gap-1.5 lg:gap-2 overflow-hidden">
                  <div className="space-y-1 lg:space-y-1.5 min-h-0 flex-1 overflow-y-auto custom-scrollbar">
                    <div className="text-[8px] lg:text-[8.5px] font-black tracking-[0.18em] text-cyan-300/85 uppercase px-1 pb-1 border-b border-cyan-950">
                      CATEGORÍA
                    </div>
                    {leftMenuOptions.map((opt) => {
                      const active = currentLeftCategory === opt;
                      const countVal = categoryTotals[opt] ?? 0;
                      const labelMap: Record<LeftMenuCategory, string> = {
                        Fleets: 'FLOTAS',
                        Naves: 'NAVES',
                        Astrobots: 'ASTROBOTS',
                        Tools: 'TOOLS',
                        Licencia: 'LICENCIAS',
                        Consumibles: 'CONSUMIBLES',
                      };
                      return (
                        <button
                          key={opt}
                          type="button"
                          data-tutorial-id={opt === 'Tools' ? 'gd-tut-exp-tab-tools' : undefined}
                          onClick={() => {
                            playSfx(660);
                            setCurrentLeftCategory(opt);
                          }}
                          className={`w-full px-1.5 lg:px-2 py-1 lg:py-1.5 rounded border text-[8px] lg:text-[8.5px] font-black uppercase flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#082234] border-cyan-400 text-cyan-200'
                              : 'bg-[#050d16] border-transparent text-zinc-400 hover:text-zinc-200 hover:border-cyan-900'
                          }`}
                        >
                          <span className="flex items-center gap-1 lg:gap-1.5 truncate">
                            {getCategoryIcon(opt)}
                            <span className="truncate">{labelMap[opt]}</span>
                          </span>
                          <span className="text-[7px] lg:text-[7.5px] text-cyan-300/80 shrink-0">{countVal}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="hidden lg:block shrink-0 bg-[#03080e] border border-cyan-900/60 rounded p-2 text-[7.5px] text-zinc-400 leading-relaxed">
                    <div className="text-[8px] font-black text-cyan-300 uppercase mb-0.5">
                      CÓMO FUNCIONA
                    </div>
                    Pulsa un activo disponible para añadirlo. Pulsa en la zona para quitarlo.
                  </div>
                </aside>

                <div className="h-full min-h-0 flex flex-col gap-1.5 lg:gap-2 overflow-hidden">
                  <div className="h-[52%] lg:h-[54%] min-h-0 bg-[#040b13]/95 border border-cyan-500/30 rounded-lg p-1.5 lg:p-2.5 flex flex-col gap-1 lg:gap-2 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 border-b border-cyan-950 pb-1.5">
                      <span className="text-[10px] font-black tracking-[0.16em] text-cyan-200 uppercase">
                        DISPONIBLES: {currentLeftCategory.toUpperCase()} (
                        {currentLeftCategory === 'Fleets'
                          ? fleets.length
                          : stackedInventory.length}
                        )
                      </span>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="relative w-36 sm:w-44">
                          <Search className="w-3 h-3 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={assetSearchQuery}
                            onChange={(e) => setAssetSearchQuery(e.target.value)}
                            placeholder="BUSCAR POR NOMBRE..."
                            className="w-full h-6 bg-[#03070d] border border-cyan-500/25 focus:border-cyan-400 rounded pl-6 pr-2 text-[8px] text-white placeholder-zinc-500 uppercase outline-none"
                          />
                        </div>

                        {(['ALL', 'EXPLORER', 'COMBAT', 'CARGO'] as const).map((rk) => (
                          <button
                            key={rk}
                            type="button"
                            onClick={() => setRoleFilter(rk)}
                            className={`px-2 py-0.5 rounded border text-[7.5px] font-black uppercase cursor-pointer ${
                              roleFilter === rk
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                : 'bg-[#03070d] border-cyan-950 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {rk === 'ALL' ? 'TODAS' : rk}
                          </button>
                        ))}

                        <select
                          value={sortBy}
                          onChange={(e) => setSortBy(e.target.value as any)}
                          className="h-6 bg-[#03070d] border border-cyan-500/25 rounded px-1.5 text-[7.5px] font-bold text-zinc-200 uppercase outline-none cursor-pointer"
                        >
                          <option value="NAME">NOMBRE</option>
                          <option value="RARITY">RAREZA</option>
                          <option value="POWER">ATAQUE</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 custom-scrollbar content-start">
                      {currentLeftCategory === 'Fleets' ? (
                        <>
                          <div className="col-span-full bg-[#06121f] border border-cyan-500/30 rounded p-2 flex flex-wrap items-center justify-between gap-2">
                            {!hasFleetLicenseAccess ? (
                              <>
                                <div className="flex items-center gap-1.5 text-[8px] font-bold text-amber-300 uppercase">
                                  <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  <span>
                                    REQUIERE LICENCIA DE FLOTA (ID #7) PARA CREAR/GUARDAR FLOTAS PREARMADAS
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playSfx(660);
                                    triggerNotification?.(
                                      '🛒 OBTÉN LA LICENCIA DE FLOTA (ID #7) EN EL MARKETPLACE O SECCIÓN DE CANJE.'
                                    );
                                  }}
                                  className="px-2 py-1 rounded bg-amber-500/20 border border-amber-400/60 text-amber-200 hover:bg-amber-500/30 text-[7.5px] font-black uppercase cursor-pointer"
                                >
                                  OBTENER LICENCIA DE FLOTA
                                </button>
                              </>
                            ) : (
                              <>
                                <span className="text-[8px] font-bold text-cyan-200 uppercase">
                                  LICENCIA DE FLOTA ACTIVA • HAZ CLIC EN UNA FLOTA PARA CARGARLA AL DESPACHO
                                </span>
                                <button
                                  type="button"
                                  onClick={handleOpenSaveFleet}
                                  className="px-2 py-1 rounded bg-cyan-500/20 border border-cyan-400/60 text-cyan-200 hover:bg-cyan-500/30 text-[7.5px] font-black uppercase cursor-pointer"
                                >
                                  {isSaveFleetOpen ? 'CERRAR GUARDADO' : '+ GUARDAR SELECCIÓN COMO FLOTA'}
                                </button>
                              </>
                            )}
                          </div>

                          {isSaveFleetOpen && hasFleetLicenseAccess && (
                            <div className="col-span-full bg-[#040d17] border border-cyan-400/50 rounded p-2 flex flex-wrap items-center gap-1.5">
                              <input
                                type="text"
                                value={newFleetName}
                                onChange={(e) => setNewFleetName(e.target.value)}
                                placeholder="NOMBRE DE FLOTA PREARMADA..."
                                className="flex-1 min-w-[150px] h-7 bg-[#03070d] border border-cyan-500/40 rounded px-2 text-[8.5px] text-white placeholder-zinc-500 uppercase outline-none focus:border-cyan-300"
                              />
                              <button
                                type="button"
                                disabled={savingFleet}
                                onClick={handleSaveCurrentFleet}
                                className="h-7 px-3 rounded bg-emerald-600/85 hover:bg-emerald-500 text-white text-[8px] font-black uppercase cursor-pointer disabled:opacity-50"
                              >
                                {savingFleet ? 'GUARDANDO...' : 'GUARDAR FLOTA'}
                              </button>
                            </div>
                          )}

                          {fleets.length === 0 ? (
                            <div className="col-span-full py-6 text-center text-[8.5px] text-zinc-400 uppercase">
                              NO TIENES FLOTAS PREARMADAS GUARDADAS.
                            </div>
                          ) : (
                            fleets.map((fleet) => {
                              const isSel = selectedFleet?.id === fleet.id;
                              const totalMembers =
                                (fleet.ships?.length || 0) +
                                (fleet.astrobots?.length || 0) +
                                (fleet.tools?.length || 0) +
                                (fleet.consumables?.length || 0);
                              return (
                                <div
                                  key={fleet.id}
                                  onClick={() => handleApplySavedFleet(fleet)}
                                  className={`p-2 rounded border cursor-pointer flex flex-col justify-between transition-colors ${
                                    isSel
                                      ? 'bg-[#082234] border-cyan-400'
                                      : 'bg-[#050d16] border-cyan-950 hover:border-cyan-700'
                                  }`}
                                >
                                  <span className="text-[8.5px] font-black text-white uppercase truncate">
                                    {fleet.name}
                                  </span>
                                  <div className="flex items-center justify-between text-[7px] text-cyan-300 mt-1">
                                    <span>PODER: {fleet.total_power_score} POW</span>
                                    {totalMembers > 0 && (
                                      <span className="text-emerald-300 font-bold">
                                        {totalMembers} ACT.
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </>
                      ) : (
                        stackedInventory.map((stack, stackIdx) => {
                            const asset = stack.representative;
                            const selectedRowIds = new Set(selectedAssets.map((a) => a.id));
                            const operableInstances = stack.instances.filter(
                              (inst) => !busyAssetIds.has(inst.rowId)
                            );
                            const availableInstances = operableInstances.filter(
                              (inst) => !selectedRowIds.has(inst.rowId)
                            );
                            const availableCount = availableInstances.reduce(
                              (acc, inst) => acc + (inst.quantity || 1),
                              0
                            );
                            const allInFlight =
                              operableInstances.length === 0 && stack.instances.length > 0;
                            const roleTag = inferAssetRoleTag(asset);

                            return (
                              <div
                                key={stack.stackKey}
                                data-tutorial-id={
                                  stackIdx === 0
                                    ? isToolAsset(asset.type)
                                      ? 'gd-tut-exp-first-tool'
                                      : 'gd-tut-exp-first-ship'
                                    : undefined
                                }
                                onClick={() => {
                                  if (allInFlight) {
                                    playSfx(300);
                                    triggerNotificationRef.current?.(
                                      '⛔ TODAS LAS UNIDADES DE ESTE ACTIVO ESTÁN EN VUELO'
                                    );
                                    return;
                                  }
                                  if (availableInstances.length > 0) {
                                    toggleAssetSelection(availableInstances[0].raw);
                                  }
                                }}
                                className={`rounded border p-2 flex flex-col justify-between gap-1.5 transition-all ${
                                  allInFlight
                                    ? 'bg-red-950/20 border-red-900/60 opacity-50 pointer-events-none'
                                    : 'bg-[#050d16] border-cyan-900/60 hover:border-cyan-400 cursor-pointer'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 text-[7px] font-black uppercase">
                                  <span className="px-1.5 py-0.2 rounded bg-cyan-950/80 border border-cyan-500/35 text-cyan-300 truncate">
                                    {roleTag}
                                  </span>
                                  <span className="text-zinc-400 shrink-0">
                                    LV {asset.level || 1} • x{availableCount}
                                  </span>
                                </div>

                                <div className="h-12 w-full rounded bg-[#03070d] border border-cyan-950/80 flex items-center justify-center overflow-hidden">
                                  <img
                                    src={asset.image_url}
                                    className="max-h-10 max-w-full object-contain"
                                    alt={asset.name}
                                  />
                                </div>

                                <div className="space-y-0.5">
                                  <div className="text-[8.5px] font-black text-white uppercase truncate">
                                    {asset.name}
                                  </div>
                                  <div className="flex items-center justify-between text-[6.5px] text-zinc-400 uppercase">
                                    <span>VEL {Number(asset.speed || 0)}</span>
                                    <span>
                                      CRG {Number(asset.cargo || asset.cargo_capacity || 0)}
                                    </span>
                                    <span>ESC {Number(asset.defense || 0)}</span>
                                  </div>
                                </div>
                              </div>
                            );
                          })
                      )}
                    </div>
                  </div>

                  <div className="h-[48%] lg:h-[46%] min-h-0 bg-[#040b13]/95 border border-cyan-500/30 rounded-lg p-1.5 lg:p-2.5 flex flex-col gap-1 lg:gap-1.5 overflow-hidden">
                    <div className="flex items-center justify-between gap-2 text-[9px] font-black tracking-wider uppercase shrink-0">
                      <span className="text-cyan-200 truncate">
                        ACTIVOS SELECCIONADOS PARA DESPLIEGUE (
                        {selectedAssets.length + (selectedFleet ? 1 : 0)})
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        {selectedAssets.length > 0 && (
                          <button
                            type="button"
                            onClick={handleOpenSaveFleet}
                            className={`px-2 py-0.5 rounded border text-[7.5px] font-black uppercase flex items-center gap-1 cursor-pointer ${
                              hasFleetLicenseAccess
                                ? 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200 hover:bg-cyan-500/25'
                                : 'bg-amber-500/15 border-amber-400/50 text-amber-200 hover:bg-amber-500/25'
                            }`}
                          >
                            {!hasFleetLicenseAccess && <Lock className="w-2.5 h-2.5" />}
                            {hasFleetLicenseAccess ? 'GUARDAR FLOTA' : 'LICENCIA #7'}
                          </button>
                        )}
                        <span className="text-[7.5px] text-zinc-500 hidden sm:inline">
                          SEGUIMIENTO EN EXPEDITIONS IN FLIGHT
                        </span>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 gap-2 overflow-hidden">
                      <div className="bg-[#03080e] border border-cyan-950 rounded p-2 flex flex-col gap-1.5 overflow-hidden">
                        <div className="flex items-center justify-between text-[7.5px] font-black text-cyan-300 uppercase shrink-0">
                          <span>NAVES Y ASTROBOTS</span>
                          <span>{Math.min(6, selectedLeftGroup.length)} / 6</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                          {Array.from({ length: 6 }).map((_, slotIdx) => {
                            const stack = selectedLeftGroup[slotIdx];
                            if (!stack) {
                              return (
                                <div
                                  key={`left-slot-${slotIdx}`}
                                  className="rounded border border-dashed border-cyan-950/90 bg-[#040a11]/60 flex items-center justify-center text-[9px] text-zinc-700"
                                >
                                  +
                                </div>
                              );
                            }
                            return (
                              <div
                                key={stack.stackKey}
                                onClick={() => {
                                  if (stack.instances.length > 0) {
                                    toggleAssetSelection(
                                      stack.instances[stack.instances.length - 1].raw
                                    );
                                  }
                                }}
                                className="rounded border border-cyan-400/60 bg-[#071926] p-1.5 flex flex-col justify-between cursor-pointer"
                              >
                                <span className="text-[7.5px] font-black text-white uppercase truncate">
                                  {stack.representative.name}
                                </span>
                                <span className="text-[7px] text-cyan-300 font-bold">
                                  x{stack.totalQuantity} • QUITAR
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="bg-[#03080e] border border-amber-950/70 rounded p-2 flex flex-col gap-1.5 overflow-hidden">
                        <div className="flex items-center justify-between text-[7.5px] font-black text-amber-300 uppercase shrink-0">
                          <span>TOOLS, CONSUMIBLES Y LICENCIAS</span>
                          <span>{Math.min(6, selectedRightGroup.length)} / 6</span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                          {Array.from({ length: 6 }).map((_, slotIdx) => {
                            const stack = selectedRightGroup[slotIdx];
                            if (!stack) {
                              return (
                                <div
                                  key={`right-slot-${slotIdx}`}
                                  className="rounded border border-dashed border-amber-950/70 bg-[#040a11]/60 flex items-center justify-center text-[9px] text-zinc-700"
                                >
                                  +
                                </div>
                              );
                            }
                            return (
                              <div
                                key={stack.stackKey}
                                onClick={() => {
                                  if (stack.instances.length > 0) {
                                    toggleAssetSelection(
                                      stack.instances[stack.instances.length - 1].raw
                                    );
                                  }
                                }}
                                className="rounded border border-amber-400/60 bg-[#181105] p-1.5 flex flex-col justify-between cursor-pointer"
                              >
                                <span className="text-[7.5px] font-black text-amber-200 uppercase truncate">
                                  {stack.representative.name}
                                </span>
                                <span className="text-[7px] text-amber-300 font-bold">
                                  x{stack.totalQuantity} • QUITAR
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <aside className="lg:col-span-3 h-full min-h-0 bg-[#040b13]/95 border border-cyan-500/35 rounded-lg p-2.5 flex flex-col justify-between gap-2 overflow-hidden">
                  <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-0.5 space-y-2">
                    <div className="text-[9.5px] font-black tracking-[0.16em] text-cyan-200 uppercase border-b border-cyan-950 pb-1">
                      RESUMEN DE DESPLIEGUE
                    </div>

                    <div className="bg-[#03080e] border border-cyan-900/60 rounded p-2 space-y-1.5 text-[8px]">
                      <div className="text-[7px] font-black text-cyan-300/80 uppercase">
                        EXTRACCIÓN (CÚMULO VS. LÍMITE GC)
                      </div>

                      <div className="space-y-0.5">
                        <div className="flex justify-between">
                          <span className="text-zinc-400">METAL · CÚMULO FLOTA</span>
                          <span className="text-cyan-200 font-bold">
                            {isSoloCrystal
                              ? 'DESACTIVADO'
                              : dynamicMiningRanges.fleetMetalPool.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between text-[7px]">
                          <span className="text-zinc-500">MÁX GC / VIAJE</span>
                          <span className="text-amber-300 font-bold">
                            {isSoloCrystal
                              ? '—'
                              : `${dynamicMiningRanges.cappedMetal.toLocaleString()} / ${
                                  dynamicMiningRanges.gcMaxMetal > 0
                                    ? dynamicMiningRanges.gcMaxMetal.toLocaleString()
                                    : 'SIN TOPE'
                                }`}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-0.5 pt-1 border-t border-cyan-950/70">
                        <div className="flex justify-between">
                          <span className="text-zinc-400">CRISTAL · CÚMULO FLOTA</span>
                          <span className="text-purple-200 font-bold">
                            {isSoloMetal
                              ? 'DESACTIVADO'
                              : dynamicMiningRanges.fleetCrystalPool.toLocaleString()}
                          </span>
                        </div>
                        <div className="flex justify-between text-[7px]">
                          <span className="text-zinc-500">MÁX GC / VIAJE</span>
                          <span className="text-purple-300 font-bold">
                            {isSoloMetal
                              ? '—'
                              : `${dynamicMiningRanges.cappedCrystal.toLocaleString()} / ${
                                  dynamicMiningRanges.gcMaxCrystal > 0
                                    ? dynamicMiningRanges.gcMaxCrystal.toLocaleString()
                                    : 'SIN TOPE'
                                }`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[7.5px]">
                      <div className="bg-[#03080e] border border-cyan-950 rounded p-1.5">
                        <div className="text-zinc-500 uppercase">BASE GC</div>
                        <div className="text-white font-bold mt-0.5">
                          {deploymentTelemetry.baseSec !== null
                            ? formatDurationHms(deploymentTelemetry.baseSec)
                            : 'SIN DATO'}
                        </div>
                      </div>
                      <div className="bg-[#03080e] border border-cyan-950 rounded p-1.5">
                        <div className="text-zinc-500 uppercase">TIEMPO REAL</div>
                        <div className="text-cyan-300 font-bold mt-0.5">
                          {deploymentTelemetry.realSec !== null
                            ? formatDurationHms(deploymentTelemetry.realSec)
                            : 'SIN DATO'}
                        </div>
                        {deploymentTelemetry.combinedModPct !== 0 && (
                          <div className="text-[6.5px] text-amber-300">
                            {deploymentTelemetry.combinedModPct > 0 ? '-' : '+'}
                            {Math.abs(deploymentTelemetry.combinedModPct)}% BONOS
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 text-[8px] px-0.5">
                      <div className="flex justify-between">
                        <span className="text-zinc-400 uppercase">VELOCIDAD</span>
                        <span className="text-white font-bold">{fleetTotalStats.speed}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400 uppercase">CARGA</span>
                        <span className="text-amber-300 font-bold">
                          {fleetTotalStats.cargo.toLocaleString()}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400 uppercase">ESCANEO</span>
                        <span className="text-cyan-300 font-bold">
                          {totalExpeditionProbability}%
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400 uppercase">DEFENSA</span>
                        <span className="text-white font-bold">{fleetTotalStats.defense}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400 uppercase">RIESGO</span>
                        <span className="text-emerald-300 font-bold">
                          {selectedPlanet?.risk_factor ?? 15}%
                        </span>
                      </div>
                    </div>

                    <div className="bg-[#03080e] border border-cyan-950 rounded p-2 space-y-1 text-[7.5px]">
                      <div className="text-[7px] font-black text-zinc-400 uppercase">
                        REQUISITOS
                      </div>
                      <div className={hasShipSelected ? 'text-emerald-300' : 'text-zinc-500'}>
                        {hasShipSelected ? '✓' : '☐'} Al menos 1 nave
                      </div>
                      <div className={hasAstroSelected ? 'text-emerald-300' : 'text-amber-300/80'}>
                        {hasAstroSelected ? '✓' : '!'} Astrobot a bordo (opcional)
                      </div>
                      <div className={hasToolSelected ? 'text-emerald-300' : 'text-amber-300/80'}>
                        {hasToolSelected ? '✓' : '!'} Una tool equipada
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 space-y-1.5 pt-1.5 border-t border-cyan-950">
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={handleAutoArmFleet}
                        className="py-1.5 px-2 rounded bg-[#071622] hover:bg-[#0a2233] border border-cyan-500/40 text-cyan-200 text-[7.5px] font-black uppercase flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Wand2 className="w-3 h-3" /> AUTO-ARMAR
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playSfx(440);
                          setSelectedAssets([]);
                          setSelectedFleet(null);
                        }}
                        className="py-1.5 px-2 rounded bg-[#071622] hover:bg-red-950/60 border border-cyan-950 hover:border-red-500/50 text-zinc-300 hover:text-red-200 text-[7.5px] font-black uppercase flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> LIMPIAR
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenActiveSkillsModal}
                      className="w-full py-1.5 px-2.5 bg-purple-950/75 hover:bg-purple-900/90 border border-purple-400/60 text-purple-200 text-[8.5px] font-black uppercase rounded cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>SKILLS ACTIVOS ({activeSkillsModalData.skills.length})</span>
                    </button>

                    <button
                      type="button"
                      data-tutorial-id="gd-tut-launch-expedition"
                      onClick={handleOpenJourneyModal}
                      className="w-full py-2 text-[9.5px] font-black bg-gradient-to-r from-cyan-500 to-teal-500 hover:brightness-110 text-[#04080e] uppercase rounded border border-cyan-300 cursor-pointer"
                    >
                      {selectedPlanet
                        ? t('expeditions.confirm_mining')
                        : t('expeditions.confirm_recon')}
                    </button>
                  </div>
                </aside>
              </div>
            </div>
          )}

          {showToolRequiredModal && (
            <div className="fixed inset-0 bg-black/90 z-[120] flex items-center justify-center p-4 font-mono">
              <div className="w-full max-w-md bg-[#080b0e] border-2 border-cyan-500/80 rounded-2xl p-6 text-center space-y-4">
                <h3 className="text-sm font-black text-white uppercase tracking-widest">
                  {t('expeditions.tool_required_title')}
                </h3>
                <p className="text-[9.5px] text-zinc-300">{t('expeditions.tool_requirement')}</p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => {
                      setShowToolRequiredModal(false);
                      setCurrentLeftCategory('Tools');
                    }}
                    className="py-2 bg-cyan-600 text-white text-[9px] font-black uppercase rounded-lg cursor-pointer"
                  >
                    {t('expeditions.select_tool')}
                  </button>
                  <button
                    onClick={() => setShowToolRequiredModal(false)}
                    className="py-2 bg-black border border-zinc-800 text-zinc-400 text-[9px] font-bold uppercase rounded-lg cursor-pointer"
                  >
                    {t('expeditions.understood')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {isActiveSkillsModalOpen && (
            <div className="fixed inset-0 bg-black/85 z-[110] flex items-center justify-center p-4 font-mono">
              <div className="w-full max-w-lg bg-[#05080c] border border-purple-500/50 rounded-2xl p-4 space-y-3">
                <div className="flex justify-between items-center border-b border-purple-950 pb-2">
                  <span className="text-xs font-black text-white uppercase">
                    SKILLS ACTIVOS ({activeSkillsModalData.skills.length})
                  </span>
                  <button
                    onClick={() => setIsActiveSkillsModalOpen(false)}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {isLoadingSkillsModal ? (
                  <div className="text-[9px] text-cyan-300 uppercase">SINCRONIZANDO...</div>
                ) : activeSkillsModalData.skills.length === 0 ? (
                  <div className="text-[9px] text-zinc-500 uppercase">
                    SIN SKILLS ACTIVOS EN LA SELECCIÓN ACTUAL
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {activeSkillsModalData.skills.map((sk) => (
                      <div
                        key={sk.id}
                        className="p-2 rounded bg-black/60 border border-purple-900/50 text-[9px] flex justify-between"
                      >
                        <span className="text-white font-bold">{sk.skillName}</span>
                        <span className="text-cyan-300">{sk.sourceName}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {isStartJourneyOpen && (
            <div className="fixed inset-0 bg-black/90 z-[100] flex items-center justify-center p-4 font-mono">
              <div className="w-full max-w-md bg-[#080b0e] border border-cyan-500/40 rounded-2xl p-6 text-center space-y-4">
                <h3 className="text-lg font-black text-white uppercase">
                  {t('expeditions.launch_title')}
                </h3>
                <p className="text-xs text-amber-400 font-bold">{totalExpeditionProbability}%</p>
                {launchError && (
                  <div className="p-2.5 bg-red-950/80 border border-red-500 text-red-300 text-[9px] uppercase rounded-lg">
                    {launchError}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <button
                    data-tutorial-id="gd-tut-confirm-voyage"
                    onClick={executeLaunchTransaction}
                    disabled={loading}
                    className="py-2.5 bg-cyan-950 border border-cyan-500 text-cyan-300 text-[10px] font-black uppercase rounded-lg cursor-pointer"
                  >
                    {t('expeditions.confirm_journey')}
                  </button>
                  <button
                    onClick={() => setIsStartJourneyOpen(false)}
                    className="py-2.5 bg-black border border-zinc-800 text-zinc-500 text-[10px] font-black uppercase rounded-lg cursor-pointer"
                  >
                    {t('expeditions.cancel')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </GalaxyFrame>
    </div>
  );
};

export const ExpeditionsView = ExpeditionView;
export default ExpeditionView;