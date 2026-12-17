import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  expeditionsSkillService,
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
  tools?: Asset[];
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
  fleet_name: string;
  sector_name: string;
  galaxy_cluster: string;
  star_cluster?: string;
  sc_id?: string;
  applied_success_rate?: number;
  progress?: number;
  status: 'LAUNCHED' | 'IN_TRANSIT' | 'RETURNING' | 'SUCCESS' | 'FAILED' | 'CLAIMED';
  estimated_return_time: string;
  launch_time: string;
  is_adrift?: boolean;
  type?: 'EXPLORATION' | 'MINING' | 'DOMINATION';
  equipped_assets?: Asset[];
  calculated_min_metal?: number;
  calculated_max_metal?: number;
  calculated_min_crystal?: number;
  calculated_max_crystal?: number;
  expedition_snapshot?: any;
  fleet_id?: string;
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
  equipped_assets?: Asset[];
  expedition_snapshot?: any;
  ship_ids?: string[];
  tool_id?: string;
  fleet_id?: string;
}

export interface MiningDrop {
  name: string;
  amount: number;
  rarity: string;
  icon: string;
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
  entry_requirements?: GCEntryRequirements;
  min_metal?: number;
  max_metal?: number;
  min_crystal?: number;
  max_crystal?: number;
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

const formatSeconds = (totalSec: number): string => {
  if (totalSec <= 0) return '00:00';
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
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

export const ExpeditionView: React.FC<ExpeditionViewProps> = ({
  initialView = 'selection',
  onBack,
  triggerNotification,
}) => {
  const { t } = useTranslation();
  const { playSfx } = useAudioEngine();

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
  const [completedHistory, setCompletedHistory] = useState<ExpeditionHistoryRecord[]>([]);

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

  const [fleets, setFleets] = useState<Fleet[]>([]);
  const [selectedFleet, setSelectedFleet] = useState<Fleet | null>(null);
  const [activeExpeditions, setActiveExpeditions] = useState<Expedition[]>([]);
  const [loading, setLoading] = useState(false);

  const [isStartJourneyOpen, setIsStartJourneyOpen] = useState(false);
  const [activeFlightCategory] = useState<string>('ALL');
  const [flightSearchQuery] = useState('');
  const [isRewardSummaryOpen, setIsRewardSummaryOpen] = useState(false);
  const [claimingExpeditionId, setClaimingExpeditionId] = useState<string | null>(null);
  const [recallingExpeditionId, setRecallingExpeditionId] = useState<string | null>(null);
  const [currentRewardDrop, setCurrentRewardDrop] = useState<MiningDrop | null>(null);
  const [launchError, setLaunchError] = useState<string | null>(null);

  const [showToolRequiredModal, setShowToolRequiredModal] = useState<boolean>(false);
  const [expandedExpeditionId, setExpandedExpeditionId] = useState<string | null>(null);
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

  const { busyAssetIds } = useMemo(() => {
    const allIds = new Set<string>();

    activeExpeditions.forEach((exp: any) => {
      if (exp.status === 'CLAIMED') return;
      let snap: any = {};
      try {
        if (typeof exp.expedition_snapshot === 'string')
          snap = JSON.parse(exp.expedition_snapshot);
        else if (exp.expedition_snapshot) snap = exp.expedition_snapshot;
      } catch {}

      const rawShipIds: string[] = exp.ship_ids
        ? Array.isArray(exp.ship_ids)
          ? exp.ship_ids
          : [exp.ship_ids]
        : exp.ship_id
        ? [exp.ship_id]
        : snap.ship_ids || [];
      const rawToolId: string | null = exp.tool_id || snap.tool_id || null;

      rawShipIds.forEach((id) => {
        if (id) allIds.add(String(id));
      });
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
    let modifierSum = baseClusterRate + globalPassiveBonus;
    selectedAssets.forEach((asset: Asset) => {
      const effectVal =
        asset.effect !== undefined ? Number(asset.effect) : Number(asset.skill_bonus || 0);
      modifierSum += effectVal;
    });
    return Number(modifierSum.toFixed(2));
  }, [activeGcObject, selectedAssets, globalPassiveBonus]);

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
      {
        attack: 0,
        health: 0,
        shield: 0,
        defense: 0,
        speed: 0,
        cargo: 0,
      }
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
  const isSoloMetal =
    !effectiveBlock3Skills.allowed_resources.crystal &&
    effectiveBlock3Skills.allowed_resources.metal;
  const isSoloCrystal =
    !effectiveBlock3Skills.allowed_resources.metal &&
    effectiveBlock3Skills.allowed_resources.crystal;

  const dynamicMiningRanges = useMemo(() => {
    const minMetal = Number(activeGcObject?.min_metal || 300);
    const maxMetal = Number(activeGcObject?.max_metal || 1200);
    const minCrystal = Number(activeGcObject?.min_crystal || 150);
    const maxCrystal = Number(activeGcObject?.max_crystal || 600);
    const modifierMult = 1.0 + totalExpeditionProbability / 100.0;
    const canMineMetal = effectiveBlock3Skills.allowed_resources.metal;
    const canMineCrystal = effectiveBlock3Skills.allowed_resources.crystal;

    return {
      minMetal: !canMineMetal ? 0 : Math.max(100, Math.floor(minMetal * modifierMult)),
      maxMetal: !canMineMetal ? 0 : Math.max(300, Math.floor(maxMetal * modifierMult)),
      minCrystal: !canMineCrystal ? 0 : Math.max(50, Math.floor(minCrystal * modifierMult)),
      maxCrystal: !canMineCrystal ? 0 : Math.max(150, Math.floor(maxCrystal * modifierMult)),
    };
  }, [activeGcObject, totalExpeditionProbability, effectiveBlock3Skills]);

  const activeSkillsModalData = useMemo(() => {
    const items: Array<{
      id: string;
      skillName: string;
      sourceName: string;
    }> = [];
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

  const resolveExpeditionAssets = (exp: Expedition | ExpeditionHistoryRecord): Asset[] => {
    if (Array.isArray(exp.equipped_assets) && exp.equipped_assets.length > 0) {
      return exp.equipped_assets.map((a: any) => ({
        id: String(a.id || Math.random()),
        name: a.name || a.title || a.ship_name || 'Activo de Flota',
        type: a.type || 'Naves',
        rarity: a.rarity || 'Common',
        collection: a.collection || 'GD',
        image_url: resolveImageUrl(a.image_url || a.avatar_url),
      }));
    }
    return [];
  };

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
      if (!user) {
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

  const syncDatabaseData = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const userId = user.id;

      const [{ data: realGCs }, { data: historyRows }, { data: expData }, { data: fleetData }] =
        await Promise.all([
          supabase.from('seed_galaxy_clusters').select('*').limit(20),
          supabase
            .from('expedition_history')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(20),
          supabase
            .from('active_expeditions')
            .select('*')
            .eq('user_id', userId)
            .neq('status', 'CLAIMED')
            .limit(50),
          supabase.from('fleets').select('*').eq('user_id', userId).limit(30),
        ]);

      if (realGCs && realGCs.length > 0) {
        const gcObjects: GCClusterData[] = realGCs.map((g: any) => ({
          id: g.id,
          name: g.name || g.id,
          entry_requirements: g.entry_requirements || {},
          min_metal: g.min_metal ?? 300,
          max_metal: g.max_metal ?? 1200,
          min_crystal: g.min_crystal ?? 150,
          max_crystal: g.max_crystal ?? 600,
          ss_discovery_rate: g.ss_discovery_rate ?? 0.5,
        }));
        setGcList(gcObjects);
        setSelectedGC((prev) => prev ?? gcObjects[0].id);
      }

      const counts: Record<string, number> = {};
      (historyRows || []).forEach((row: any) => {
        const gc = row.galaxy_cluster || 'PELA';
        counts[gc] = (counts[gc] || 0) + 1;
      });
      setCompletedCountsByGC(counts);
      setCompletedHistory((historyRows || []).slice(0, 10) as ExpeditionHistoryRecord[]);

      const loadCategoryAssets = async (
        userTable: string,
        seedTable: string,
        categoryType: Asset['type'],
        possibleFkCols: string[],
        nameCols: string[] = ['ship_name', 'name_ship', 'name', 'title']
      ): Promise<Asset[]> => {
        const { data: userRows } = await supabase
          .from(userTable)
          .select('*')
          .eq('user_id', userId)
          .limit(100);
        if (!userRows || userRows.length === 0) return [];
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
          list.push({
            id: String(row.id ?? targetId),
            seed_id: targetId,
            name: realName || `${categoryType} #${targetId}`,
            type: categoryType,
            rarity: seed?.rarity || 'Common',
            collection: seed?.company || seed?.collection || 'GD',
            is_nft: Boolean(seed?.is_nft),
            image_url: resolveImageUrl(seed?.image_url || seed?.avatar_url || row.image_url),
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

      setInventoryAssets(
        Array.from(
          new Map(
            [...ships, ...tools, ...astrobots, ...consumables, ...licenses].map((i) => [i.id, i])
          ).values()
        )
      );

      setGlobalPassiveBonus(0);
      setFleets(
        (fleetData || []).map((f: any) => ({
          id: String(f.id),
          name: f.name || 'Flota Alpha',
          total_power_score: Number(f.total_power_score || 0),
          ships: f.ships || [],
          tools: f.tools || [],
          licenses: f.licenses || [],
        }))
      );
      setActiveExpeditions((expData || []) as Expedition[]);
    } catch {
      triggerNotification?.('⚠️ FALLO AL SINCRONIZAR INVENTARIO REAL');
    } finally {
      setLoading(false);
    }
  }, [triggerNotification]);

  useEffect(() => {
    syncDatabaseData();
  }, [syncDatabaseData]);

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
      triggerNotification?.('⛔ ESTE ACTIVO SE ENCUENTRA EN VUELO Y NO SE PUEDE SELECCIONAR');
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

    const shipIds = selectedAssets
      .filter((a) => isShipAsset(a.type))
      .map((a) => a.id)
      .filter(Boolean);
    const res = await expeditionsSkillService.resolveExpeditionSkillsSecure({
      clusterId: selectedGC ?? 'STAR CLUSTER',
      shipIds,
      toolId: selectedTool?.id ?? selectedTool?.seed_id ?? null,
      deployedAssetIds: selectedAssets.map((a) => a.id).filter(Boolean),
      toolSkills,
      toolName: selectedTool?.name || '',
      deployedAssetTokens: selectedAssets.flatMap((a) => [a.id, a.name || '']).filter(Boolean),
      consumableTokens: [],
      licenseTokens: [],
      economyTelemetry: tel,
    });
    setResolvedBlock3Skills(res);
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
        p_cluster_id: selectedGC ?? 'STAR CLUSTER',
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
      await syncDatabaseData();
      triggerNotification?.(`🚀 EXPEDICIÓN DESPLEGADA (${totalExpeditionProbability}% NETO)`);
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
        triggerNotification?.('🚨 RETORNO TRANSMITIDO.');
        await syncDatabaseData();
      }
    } catch (err: any) {
      playSfx(300);
      triggerNotification?.(`⛔ ERROR: ${err.message}`);
    } finally {
      setRecallingExpeditionId(null);
    }
  };

  const handleClaimExpeditionRewards = async (exp: Expedition) => {
    if (now < new Date(exp.estimated_return_time).getTime() || !isValidUUID(exp.id)) {
      playSfx(300);
      return;
    }
    setClaimingExpeditionId(exp.id);
    playSfx(880);
    try {
      const { data, error } = await supabase.rpc('claim_expedition_secure', {
        p_expedition_id: exp.id,
      });
      if (error) throw error;
      if (data?.success) {
        playSfx(1200);
        const metalMined = Number(data.metal_mined || 0);
        const crystalMined = Number(data.crystal_mined || 0);
        setCurrentRewardDrop({
          name: `METAL: +${metalMined.toLocaleString()} | CRISTAL: +${crystalMined.toLocaleString()}`,
          amount: 1,
          rarity: 'EPIC',
          icon: '💎',
        });
        setIsRewardSummaryOpen(true);
        await syncDatabaseData();
      }
    } catch (err: any) {
      playSfx(300);
      triggerNotification?.(`⛔ ERROR AL RECLAMAR: ${err.message}`);
    } finally {
      setClaimingExpeditionId(null);
    }
  };

  const getFilteredFlights = () =>
    activeExpeditions.filter((exp) => {
      if (exp.status === 'CLAIMED') return false;
      const expType = isDominationExpeditionRow(exp)
        ? 'DOMINATION'
        : exp.type || 'EXPLORATION';
      if (
        activeFlightCategory !== 'ALL' &&
        activeFlightCategory !== 'HISTORIAL' &&
        expType !== activeFlightCategory
      )
        return false;
      if (flightSearchQuery.trim() !== '') {
        const q = flightSearchQuery.toLowerCase();
        return (
          exp.fleet_name.toLowerCase().includes(q) ||
          exp.sector_name.toLowerCase().includes(q)
        );
      }
      return true;
    });

  const hasFinishedFlights = useMemo(
    () =>
      getFilteredFlights().some(
        (exp) => new Date(exp.estimated_return_time).getTime() <= now
      ),
    [activeExpeditions, activeFlightCategory, flightSearchQuery, now]
  );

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
    return (
      <div className="w-full h-full max-h-full flex flex-col overflow-hidden py-1">
        <GalaxyFrame
          className="w-full max-w-7xl mx-auto h-full max-h-full flex flex-col min-h-0 font-mono text-left select-none text-white"
          innerPadding="p-2 sm:p-3 h-full flex flex-col min-h-0"
        >
          <div className="flex flex-col gap-2 h-full min-h-0 flex-1 overflow-hidden">
            <div className="w-full bg-[#05070a] border border-cyan-500/30 p-2.5 sm:p-3.5 rounded-xl flex justify-between items-center shrink-0">
              <h1 className="text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
                <Radio className="w-4 h-4 text-cyan-400 animate-pulse" /> EXPEDITIONS IN FLIGHT
              </h1>
              <div className="flex items-center gap-2">
                <button
                  onClick={async () => {
                    for (const f of getFilteredFlights().filter(
                      (e) => new Date(e.estimated_return_time).getTime() <= now
                    )) {
                      await handleClaimExpeditionRewards(f);
                    }
                  }}
                  disabled={!hasFinishedFlights}
                  className="px-4 py-1.5 bg-gradient-to-r from-amber-600 to-amber-500 disabled:opacity-40 text-white text-[9.5px] font-black uppercase rounded-lg cursor-pointer"
                >
                  {t('expeditions.claim_all')}
                </button>
                <button
                  onClick={onBack}
                  className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar">
              {getFilteredFlights().map((exp) => {
                const remainingSec = Math.max(
                  0,
                  Math.floor((new Date(exp.estimated_return_time).getTime() - now) / 1000)
                );
                const isFinished = remainingSec === 0;
                const isExpanded = expandedExpeditionId === exp.id;
                const deployedAssets = resolveExpeditionAssets(exp);

                return (
                  <div
                    key={exp.id}
                    className="p-3 rounded-xl bg-[#050910] border border-cyan-500/30 flex flex-col gap-2 text-[10px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-white uppercase">
                        {exp.fleet_name} — {exp.sector_name} ({formatSeconds(remainingSec)})
                      </span>
                      <div className="flex items-center gap-2">
                        {isFinished && (
                          <button
                            onClick={() => handleClaimExpeditionRewards(exp)}
                            disabled={claimingExpeditionId === exp.id}
                            className="px-3 py-1 bg-emerald-600 text-white font-black text-[9px] uppercase rounded cursor-pointer"
                          >
                            CLAIM
                          </button>
                        )}
                        {!isFinished && exp.status !== 'RETURNING' && (
                          <button
                            onClick={() => handleRecallExpedition(exp.id)}
                            disabled={recallingExpeditionId === exp.id}
                            className="px-3 py-1 bg-red-600 text-white font-black text-[9px] uppercase rounded cursor-pointer"
                          >
                            RETURN
                          </button>
                        )}
                        <button
                          onClick={() => setExpandedExpeditionId(isExpanded ? null : exp.id)}
                          className="px-2.5 py-1 bg-cyan-950 text-cyan-300 border border-cyan-700 text-[8.5px] font-bold uppercase rounded cursor-pointer flex items-center gap-1"
                        >
                          <span>MORE INFO</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </div>
                    {isExpanded && (
                      <div className="pt-2 border-t border-cyan-950 text-[8.5px] text-zinc-300">
                        Activos registrados: {deployedAssets.length}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </GalaxyFrame>
      </div>
    );
  }

  const hasShipSelected = selectedAssets.some((a) => isShipAsset(a.type));
  const hasToolSelected = selectedAssets.some((a) => isToolAsset(a.type));
  const hasAstroSelected = selectedAssets.some((a) =>
    String(a.type || '').toLowerCase().includes('astrobot')
  );
  const currentStepIndex =
    selectedAssets.length === 0 ? 1 : !hasToolSelected ? 2 : 3;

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
                                  triggerNotification?.(`🔒 ${reqCheck.reason}`);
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
                                <span>SEÑAL: {Math.round((gc.ss_discovery_rate ?? 0.5) * 100)}%</span>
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
                    <div className="absolute top-2.5 left-2.5 border-t border-l border-cyan-400/60 w-5 h-5 pointer-events-none" />
                    <div className="absolute top-2.5 right-2.5 border-t border-r border-cyan-400/60 w-5 h-5 pointer-events-none" />
                    <div className="absolute bottom-2.5 left-2.5 border-b border-l border-cyan-400/60 w-5 h-5 pointer-events-none" />
                    <div className="absolute bottom-2.5 right-2.5 border-b border-r border-cyan-400/60 w-5 h-5 pointer-events-none" />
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
            /* ── LAYOUT DE ARMADO DE FLOTA ESTILO IMAGEN ── */
            <div className="h-full max-h-full flex flex-col gap-2 overflow-hidden flex-1 min-h-0">
              {/* CABECERA SUPERIOR CON PASOS 1, 2, 3 */}
              <div className="shrink-0 bg-[#040b13]/95 border border-cyan-500/35 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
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

              {/* CUERPO PRINCIPAL DE 3 COLUMNAS */}
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 overflow-hidden">
                {/* COLUMNA IZQUIERDA (2 COLS / ~17-22%): CATEGORÍA */}
                <aside className="lg:col-span-2 h-full min-h-0 bg-[#040b13]/95 border border-cyan-500/30 rounded-lg p-2 flex flex-col justify-between gap-2 overflow-hidden">
                  <div className="space-y-1.5 min-h-0 flex-1 overflow-y-auto custom-scrollbar">
                    <div className="text-[8.5px] font-black tracking-[0.18em] text-cyan-300/85 uppercase px-1 pb-1 border-b border-cyan-950">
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
                          className={`w-full px-2 py-1.5 rounded border text-[8.5px] font-black uppercase flex items-center justify-between gap-1 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#082234] border-cyan-400 text-cyan-200'
                              : 'bg-[#050d16] border-transparent text-zinc-400 hover:text-zinc-200 hover:border-cyan-900'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 truncate">
                            {getCategoryIcon(opt)}
                            <span className="truncate">{labelMap[opt]}</span>
                          </span>
                          <span className="text-[7.5px] text-cyan-300/80 shrink-0">{countVal}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="shrink-0 bg-[#03080e] border border-cyan-900/60 rounded p-2 text-[7.5px] text-zinc-400 leading-relaxed">
                    <div className="text-[8px] font-black text-cyan-300 uppercase mb-0.5">
                      CÓMO FUNCIONA
                    </div>
                    Pulsa un activo disponible para añadirlo a la zona de despliegue. Pulsa en la
                    zona para quitarlo.
                  </div>
                </aside>

                {/* COLUMNA CENTRAL (7 COLS): DISPONIBLES ARRIBA + SELECCIONADOS ABAJO */}
                <div className="lg:col-span-7 h-full min-h-0 flex flex-col gap-2 overflow-hidden">
                  {/* DISPONIBLES */}
                  <div className="h-[54%] min-h-[160px] bg-[#040b13]/95 border border-cyan-500/30 rounded-lg p-2.5 flex flex-col gap-2 overflow-hidden">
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
                      {currentLeftCategory === 'Fleets'
                        ? fleets.map((fleet) => {
                            const isSel = selectedFleet?.id === fleet.id;
                            return (
                              <div
                                key={fleet.id}
                                onClick={() => {
                                  playSfx(880);
                                  setSelectedFleet(isSel ? null : fleet);
                                }}
                                className={`p-2 rounded border cursor-pointer flex flex-col justify-between ${
                                  isSel
                                    ? 'bg-[#082234] border-cyan-400'
                                    : 'bg-[#050d16] border-cyan-950 hover:border-cyan-700'
                                }`}
                              >
                                <span className="text-[8.5px] font-black text-white uppercase truncate">
                                  {fleet.name}
                                </span>
                                <span className="text-[7px] text-cyan-300 mt-1">
                                  PODER: {fleet.total_power_score} POW
                                </span>
                              </div>
                            );
                          })
                        : stackedInventory.map((stack, stackIdx) => {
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
                                    triggerNotification?.(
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
                          })}
                    </div>
                  </div>

                  {/* ACTIVOS SELECCIONADOS PARA DESPLIEGUE (6 RANURAS POR GRUPO) */}
                  <div className="h-[46%] min-h-[145px] bg-[#040b13]/95 border border-cyan-500/30 rounded-lg p-2.5 flex flex-col gap-1.5 overflow-hidden">
                    <div className="flex items-center justify-between text-[9px] font-black tracking-wider uppercase shrink-0">
                      <span className="text-cyan-200">
                        ACTIVOS SELECCIONADOS PARA DESPLIEGUE (
                        {selectedAssets.length + (selectedFleet ? 1 : 0)})
                      </span>
                      <span className="text-[7.5px] text-zinc-500">
                        SEGUIMIENTO EN EXPEDITIONS IN FLIGHT
                      </span>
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

                {/* COLUMNA DERECHA (3 COLS): RESUMEN DE DESPLIEGUE */}
                <aside className="lg:col-span-3 h-full min-h-0 bg-[#040b13]/95 border border-cyan-500/35 rounded-lg p-2.5 flex flex-col justify-between gap-2 overflow-y-auto custom-scrollbar">
                  <div className="space-y-2">
                    <div className="text-[9.5px] font-black tracking-[0.16em] text-cyan-200 uppercase border-b border-cyan-950 pb-1">
                      RESUMEN DE DESPLIEGUE
                    </div>

                    <div className="bg-[#03080e] border border-cyan-900/60 rounded p-2 space-y-1 text-[8px]">
                      <div className="text-[7px] font-black text-cyan-300/80 uppercase">
                        RANGO ESTIMADO DE EXTRACCIÓN
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">METAL</span>
                        {isSoloCrystal ? (
                          <span className="text-red-400 font-black">DESACTIVADO</span>
                        ) : (
                          <span className="text-cyan-300 font-bold">
                            {dynamicMiningRanges.minMetal.toLocaleString()} ~{' '}
                            {dynamicMiningRanges.maxMetal.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">CRISTAL</span>
                        {isSoloMetal ? (
                          <span className="text-red-400 font-black">DESACTIVADO</span>
                        ) : (
                          <span className="text-purple-300 font-bold">
                            {dynamicMiningRanges.minCrystal.toLocaleString()} ~{' '}
                            {dynamicMiningRanges.maxCrystal.toLocaleString()}
                          </span>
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

                    <div className="grid grid-cols-2 gap-1.5 text-[7.5px]">
                      <div className="bg-[#03080e] border border-cyan-950 rounded p-1.5">
                        <div className="text-zinc-500 uppercase">DURACIÓN</div>
                        <div className="text-white font-bold mt-0.5">
                          {selectedPlanet?.duration_hours
                            ? `${selectedPlanet.duration_hours}H`
                            : 'ESTÁNDAR'}
                        </div>
                      </div>
                      <div className="bg-[#03080e] border border-cyan-950 rounded p-1.5">
                        <div className="text-zinc-500 uppercase">PROBABILIDAD</div>
                        <div className="text-amber-300 font-bold mt-0.5">
                          {totalExpeditionProbability}%
                        </div>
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

                  <div className="space-y-1.5 pt-1 border-t border-cyan-950">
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
                <p className="text-[9.5px] text-zinc-300">
                  {t('expeditions.tool_requirement')}
                </p>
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
                <p className="text-xs text-amber-400 font-bold">
                  {totalExpeditionProbability}%
                </p>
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

          {isRewardSummaryOpen && currentRewardDrop && (
            <div className="fixed inset-0 bg-black/90 z-[60] flex items-center justify-center p-4 font-mono">
              <div className="w-full max-w-sm bg-[#080b0e] border border-cyan-500/40 rounded-xl p-5 text-center space-y-4">
                <div className="text-3xl">{currentRewardDrop.icon}</div>
                <div className="text-[10px] font-bold text-white uppercase">
                  {currentRewardDrop.name}
                </div>
                <button
                  onClick={() => {
                    setIsRewardSummaryOpen(false);
                    setCurrentRewardDrop(null);
                  }}
                  className="w-full py-2 bg-cyan-950 text-cyan-300 text-[10px] font-black uppercase rounded-lg cursor-pointer"
                >
                  {t('expeditions.accept')}
                </button>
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