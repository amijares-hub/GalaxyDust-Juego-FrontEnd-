import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  CheckSquare,
  Square,
  X,
  Check,
  Sparkles,
  Package,
  Shield,
  Plus,
  Lock,
  Flame,
  Rocket,
  Bot,
  Wrench,
  Star,
  Pencil,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { useFleetLicense, hasFleetLicense } from '../hooks/useFleetLicense';
import { CachedImage } from './CachedImage';
import { FALLBACK_HOLOGRAM_SVG, resolveImageUrl } from '../hooks/useInventory';
import { normalizeStorageUrl } from '../lib/assetCache';

export type InventoryCategoryKey =
  | 'ALL'
  | 'FLEETS'
  | 'SHIPS'
  | 'STRUCTURES'
  | 'DEFENSES'
  | 'ASTROBOTS'
  | 'TECHNOLOGIES'
  | 'BLUEPRINTS'
  | 'BADGES'
  | 'LICENSES'
  | 'TOOLS'
  | 'CONSUMIBLES'
  | 'QMPS'
  | 'MATERIALICERS'
  | 'BAGS'
  | 'REPAIR_KITS';

export interface InventoryAssetRecord {
  id: string;
  rawId: string;
  sourceTable: string;
  category: Exclude<InventoryCategoryKey, 'ALL'>;
  name: string;
  rarityLabel: string;
  rarityClass: 'EXCLUSIVE' | 'STANDARD' | 'RARE' | 'EPIC';
  quantity: number;
  level: number;
  inUse: boolean;
  description: string;
  imageUrl: string;
  cargo: number;
  power: number;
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
}

interface InventoryViewProps {
  triggerNotification?: (text: string, e?: any) => void;
}

const SIDEBAR_CATEGORIES: { key: InventoryCategoryKey; label: string }[] = [
  { key: 'ALL', label: 'TODOS LOS ACTIVOS' },
  { key: 'FLEETS', label: 'FLEETS' },
  { key: 'SHIPS', label: 'SHIPS' },
  { key: 'STRUCTURES', label: 'STRUCTURES' },
  { key: 'DEFENSES', label: 'DEFENSES' },
  { key: 'ASTROBOTS', label: 'ASTROBOTS' },
  { key: 'TECHNOLOGIES', label: 'TECHNOLOGIES' },
  { key: 'BLUEPRINTS', label: 'BLUEPRINTS' },
  { key: 'BADGES', label: 'BADGES' },
  { key: 'LICENSES', label: 'LICENSES' },
  { key: 'TOOLS', label: 'TOOLS' },
  { key: 'CONSUMIBLES', label: 'CONSUMIBLES' },
  { key: 'QMPS', label: 'QMPS' },
  { key: 'MATERIALICERS', label: 'MATERIALICERS' },
  { key: 'BAGS', label: 'BAGS' },
  { key: 'REPAIR_KITS', label: 'REPAIR KITS' },
];

interface CategorySourceSpec {
  userTable: string;
  seedTable?: string;
  category: Exclude<InventoryCategoryKey, 'ALL' | 'FLEETS'>;
  fkCols: string[];
  nameCols: string[];
}

const CATEGORY_SOURCES: CategorySourceSpec[] = [
  {
    userTable: 'user_ships',
    seedTable: 'seed_ships',
    category: 'SHIPS',
    fkCols: ['ship_id', 'id_ship', 'id'],
    nameCols: ['ship_name', 'name_ship', 'name', 'title'],
  },
  {
    userTable: 'user_structures',
    seedTable: 'seed_structures',
    category: 'STRUCTURES',
    fkCols: ['structure_id', 'building_id', 'id'],
    nameCols: ['structure_name', 'name', 'title'],
  },
  {
    userTable: 'user_defenses',
    seedTable: 'seed_defenses',
    category: 'DEFENSES',
    fkCols: ['defense_id', 'id'],
    nameCols: ['defense_name', 'name', 'title'],
  },
  {
    userTable: 'user_astrobots',
    seedTable: 'seed_astrobots',
    category: 'ASTROBOTS',
    fkCols: ['astrobot_id', 'id'],
    nameCols: ['astrobot_name', 'name', 'title'],
  },
  {
    userTable: 'user_technologies',
    seedTable: 'seed_technologies',
    category: 'TECHNOLOGIES',
    fkCols: ['technology_id', 'tech_id', 'id'],
    nameCols: ['technology_name', 'name', 'title'],
  },
  {
    userTable: 'user_blueprints',
    seedTable: 'seed_blueprints',
    category: 'BLUEPRINTS',
    fkCols: ['blueprint_id', 'id'],
    nameCols: ['blueprint_name', 'name', 'title'],
  },
  {
    userTable: 'user_badges',
    seedTable: 'seed_badges',
    category: 'BADGES',
    fkCols: ['badge_id', 'id'],
    nameCols: ['badge_name', 'name', 'title'],
  },
  {
    userTable: 'user_licenses',
    seedTable: 'seed_licenses',
    category: 'LICENSES',
    fkCols: ['license_id', 'id'],
    nameCols: ['license_name', 'name', 'title'],
  },
  {
    userTable: 'user_tools',
    seedTable: 'seed_tools',
    category: 'TOOLS',
    fkCols: ['tool_id', 'id'],
    nameCols: ['tool_name', 'name', 'title'],
  },
  {
    userTable: 'user_consumibles',
    seedTable: 'seed_consumables',
    category: 'CONSUMIBLES',
    fkCols: ['consumable_id', 'id'],
    nameCols: ['consumable_name', 'name', 'title'],
  },
  {
    userTable: 'user_qmps',
    category: 'QMPS',
    fkCols: ['qmp_id', 'id'],
    nameCols: ['qmp_name', 'name', 'title'],
  },
  {
    userTable: 'user_materialicers',
    category: 'MATERIALICERS',
    fkCols: ['materialicer_id', 'id'],
    nameCols: ['materialicer_name', 'name', 'title'],
  },
  {
    userTable: 'user_bags',
    category: 'BAGS',
    fkCols: ['bag_id', 'id'],
    nameCols: ['bag_name', 'name', 'title'],
  },
  {
    userTable: 'user_repair_kits',
    category: 'REPAIR_KITS',
    fkCols: ['repair_kit_id', 'kit_id', 'id'],
    nameCols: ['name', 'title'],
  },
];

const PAGE_SIZE = 24;

const CUTOUT_MASK_STYLE: React.CSSProperties = {
  WebkitMaskImage:
    'radial-gradient(ellipse 70% 68% at 50% 50%, #000 56%, rgba(0,0,0,0.45) 78%, transparent 100%)',
  maskImage:
    'radial-gradient(ellipse 70% 68% at 50% 50%, #000 56%, rgba(0,0,0,0.45) 78%, transparent 100%)',
};

const toNum = (...vals: any[]): number => {
  for (const v of vals) {
    if (v !== undefined && v !== null && v !== '') {
      const n = Number(v);
      if (!Number.isNaN(n)) return n;
    }
  }
  return 0;
};

const parseSkillsList = (rawSkills: any): string[] => {
  if (!rawSkills) return [];
  if (Array.isArray(rawSkills)) {
    return rawSkills
      .map((s) =>
        typeof s === 'string'
          ? s.trim()
          : typeof s === 'object' && s !== null
          ? String((s as any).name || (s as any).title || (s as any).skill || JSON.stringify(s))
          : String(s)
      )
      .filter(Boolean);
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

const safeAssetImage = (rawImg: any): string => {
  if (!rawImg || typeof rawImg !== 'string' || !rawImg.trim()) {
    return FALLBACK_HOLOGRAM_SVG;
  }
  const normalized = normalizeStorageUrl(resolveImageUrl(rawImg.trim()));
  if (!normalized || normalized.includes('undefined') || normalized.includes('[object Object]')) {
    return FALLBACK_HOLOGRAM_SVG;
  }
  return normalized;
};

const normalizeRarity = (
  raw: any
): { label: string; kind: InventoryAssetRecord['rarityClass'] } => {
  const upper = String(raw || 'STANDARD').toUpperCase();
  if (upper.includes('EXCL') || upper.includes('LEG')) {
    return { label: 'EXCLUSIVO', kind: 'EXCLUSIVE' };
  }
  if (upper.includes('RARE') || upper.includes('RARO')) {
    return { label: 'RARO', kind: 'RARE' };
  }
  if (upper.includes('EPIC') || upper.includes('ÉPICO')) {
    return { label: 'ÉPICO', kind: 'EPIC' };
  }
  return { label: 'ESTÁNDAR', kind: 'STANDARD' };
};

const getRarityStyle = (kind: InventoryAssetRecord['rarityClass']) => {
  switch (kind) {
    case 'EXCLUSIVE':
      return {
        border: 'border-amber-400/55 hover:border-amber-300',
        selectedBorder: 'border-amber-300 ring-2 ring-amber-400/40',
        glow: 'from-amber-500/20 via-orange-500/10 to-transparent',
        badge: 'text-amber-300 bg-amber-950/60 border-amber-500/40',
        shadow: 'hover:shadow-[0_6px_20px_rgba(251,191,36,0.2)]',
      };
    case 'EPIC':
      return {
        border: 'border-fuchsia-400/50 hover:border-fuchsia-300',
        selectedBorder: 'border-fuchsia-300 ring-2 ring-fuchsia-400/40',
        glow: 'from-fuchsia-500/20 via-purple-500/10 to-transparent',
        badge: 'text-fuchsia-300 bg-fuchsia-950/60 border-fuchsia-500/40',
        shadow: 'hover:shadow-[0_6px_20px_rgba(217,70,239,0.2)]',
      };
    case 'RARE':
      return {
        border: 'border-sky-400/50 hover:border-sky-300',
        selectedBorder: 'border-sky-300 ring-2 ring-sky-400/40',
        glow: 'from-sky-500/20 via-cyan-500/10 to-transparent',
        badge: 'text-sky-300 bg-sky-950/60 border-sky-500/40',
        shadow: 'hover:shadow-[0_6px_20px_rgba(56,189,248,0.2)]',
      };
    default:
      return {
        border: 'border-cyan-500/30 hover:border-cyan-300/80',
        selectedBorder: 'border-cyan-300 ring-2 ring-cyan-400/40',
        glow: 'from-cyan-500/15 via-teal-500/5 to-transparent',
        badge: 'text-cyan-300 bg-cyan-950/60 border-cyan-500/35',
        shadow: 'hover:shadow-[0_6px_20px_rgba(34,211,238,0.18)]',
      };
  }
};

export const InventoryView: React.FC<InventoryViewProps> = ({ triggerNotification }) => {
  const { playSfx } = useAudioEngine();
  const notifyRef = useRef(triggerNotification);
  notifyRef.current = triggerNotification;

  const [assetsPowerTotal, setAssetsPowerTotal] = useState<number>(0);
  const [items, setItems] = useState<InventoryAssetRecord[]>([]);
  const [fleetCount, setFleetCount] = useState<number>(0);
  const [fleetRows, setFleetRows] = useState<any[]>([]);
  const [busyAssetIds, setBusyAssetIds] = useState<Set<string>>(new Set());
  const [activeFlightByFleetId, setActiveFlightByFleetId] = useState<
    Record<string, { returnAtMs: number | null }>
  >({});
  const [fleetStatusFilter, setFleetStatusFilter] = useState<
    'ALL' | 'READY' | 'INCOMPLETE' | 'IN_FLIGHT'
  >('ALL');
  const [favoriteFleetIds, setFavoriteFleetIds] = useState<Record<string, boolean>>({});
  const [inspectedFleet, setInspectedFleet] = useState<any | null>(null);
  const [fleetClockNow, setFleetClockNow] = useState<number>(() => Date.now());
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const { hasLicense: hasFleetLicenseAccess, refresh: refreshFleetLicense } =
    useFleetLicense(currentUserId);

  const [isCreateFleetOpen, setIsCreateFleetOpen] = useState<boolean>(false);
  const [fleetNameInput, setFleetNameInput] = useState<string>('');
  const [fleetBuilderTab, setFleetBuilderTab] = useState<
    'SHIPS' | 'ASTROBOTS' | 'TOOLS' | 'CONSUMIBLES'
  >('SHIPS');
  const [fleetSelectedIds, setFleetSelectedIds] = useState<{
    SHIPS: string[];
    ASTROBOTS: string[];
    TOOLS: string[];
    CONSUMIBLES: string[];
  }>({
    SHIPS: [],
    ASTROBOTS: [],
    TOOLS: [],
    CONSUMIBLES: [],
  });
  const [fleetSubmitError, setFleetSubmitError] = useState<string | null>(null);
  const [isCreatingFleet, setIsCreatingFleet] = useState<boolean>(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const isFetchingRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);

  const [selectedCategory, setSelectedCategory] = useState<InventoryCategoryKey>('ALL');
  const [rarityFilter, setRarityFilter] = useState<'ALL' | 'EXCLUSIVE' | 'STANDARD'>('ALL');
  const [sortOrStateFilter, setSortOrStateFilter] = useState<'ALL' | 'IN_USE' | 'HIGH_QTY'>(
    'ALL'
  );
  const [hideInUse, setHideInUse] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [inspectedItem, setInspectedItem] = useState<InventoryAssetRecord | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchUserRowsByOwner = useCallback(
    async (tableName: string, userId: string): Promise<any[]> => {
      const byUserId = await supabase
        .from(tableName)
        .select('*')
        .eq('user_id', userId)
        .limit(150);
      if (!byUserId.error && Array.isArray(byUserId.data)) {
        return byUserId.data;
      }

      const byIdUser = await supabase
        .from(tableName)
        .select('*')
        .eq('id_user', userId)
        .limit(150);
      if (!byIdUser.error && Array.isArray(byIdUser.data)) {
        return byIdUser.data;
      }

      return [];
    },
    []
  );

  const loadInventoryData = useCallback(async () => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (mountedRef.current) setIsLoading(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) {
        if (mountedRef.current) {
          setCurrentUserId(null);
          setItems([]);
          setFleetRows([]);
          setFleetCount(0);
        }
        return;
      }
      if (mountedRef.current) setCurrentUserId(user.id);

      const [fleetsRows, activeExpRes] = await Promise.all([
        fetchUserRowsByOwner('fleets', user.id),
        supabase
          .from('active_expeditions')
          .select('*')
          .eq('user_id', user.id)
          .neq('status', 'CLAIMED'),
      ]);

      const inFlightSet = new Set<string>();
      const flightFleetMap: Record<string, { returnAtMs: number | null }> = {};
      (activeExpRes.data || []).forEach((exp: any) => {
        const rawEnd =
          exp?.end_time ??
          exp?.arrival_time ??
          exp?.estimated_return_at ??
          exp?.return_time ??
          null;
        const parsedMs = rawEnd ? new Date(rawEnd).getTime() : NaN;
        const returnAtMs = Number.isFinite(parsedMs) ? parsedMs : null;

        if (exp?.fleet_id) {
          flightFleetMap[String(exp.fleet_id).trim()] = { returnAtMs };
        }
        if (exp?.ship_id) inFlightSet.add(String(exp.ship_id).trim());
        if (exp?.tool_id) inFlightSet.add(String(exp.tool_id).trim());
        if (Array.isArray(exp?.ship_ids)) {
          exp.ship_ids.forEach((sid: any) => sid && inFlightSet.add(String(sid).trim()));
        }
        [exp?.equipped_assets, exp?.assets, exp?.ships].forEach((arr) => {
          if (Array.isArray(arr)) {
            arr.forEach((a: any) => {
              if (a?.id) inFlightSet.add(String(a.id).trim());
              if (Array.isArray(a?.stacked_ids)) {
                a.stacked_ids.forEach((sid: any) => sid && inFlightSet.add(String(sid).trim()));
              }
            });
          }
        });
      });

      const favMap: Record<string, boolean> = {};
      fleetsRows.forEach((f: any) => {
        if (f?.id && f?.favorite) favMap[String(f.id)] = true;
      });

      if (mountedRef.current) {
        setFleetRows(fleetsRows);
        setFleetCount(fleetsRows.length);
        setBusyAssetIds(inFlightSet);
        setActiveFlightByFleetId(flightFleetMap);
        setFavoriteFleetIds((prev) => ({ ...favMap, ...prev }));
      }

      const results = await Promise.allSettled(
        CATEGORY_SOURCES.map(async (src) => {
          const userRows = await fetchUserRowsByOwner(src.userTable, user.id);
          if (userRows.length === 0) return [] as InventoryAssetRecord[];

          let seedRows: any[] = [];
          if (src.seedTable) {
            const seedRes = await supabase.from(src.seedTable).select('*').limit(300);
            if (!seedRes.error && Array.isArray(seedRes.data)) {
              seedRows = seedRes.data;
            }
          }

          const seedMap = new Map<string, any>();
          seedRows.forEach((s: any) => {
            [
              s.id,
              s.ship_id,
              s.id_ship,
              s.structure_id,
              s.defense_id,
              s.astrobot_id,
              s.technology_id,
              s.blueprint_id,
              s.badge_id,
              s.license_id,
              s.tool_id,
              s.consumable_id,
            ].forEach((k) => {
              if (k !== undefined && k !== null && String(k).trim() !== '') {
                seedMap.set(String(k).trim(), s);
              }
            });
          });

          const list: InventoryAssetRecord[] = [];
          userRows.forEach((row: any, idx: number) => {
            let fkVal: string | null = null;
            for (const col of src.fkCols) {
              if (row[col] !== undefined && row[col] !== null && String(row[col]).trim() !== '') {
                fkVal = String(row[col]).trim();
                break;
              }
            }
            const seed = (fkVal && seedMap.get(fkVal)) || seedMap.get(String(row.id)) || {};

            let realName = row.custom_name || row.name_ship || row.ship_name || row.name;
            for (const col of src.nameCols) {
              if (seed[col]) {
                realName = seed[col];
                break;
              }
            }
            if (!realName) {
              realName = `${src.category} #${fkVal || row.id || idx + 1}`;
            }

            const rawImg =
              row.image_url ||
              row.avatar_url ||
              row.image ||
              seed.image_url ||
              seed.avatar_url ||
              seed.image;
            const resolvedImg = safeAssetImage(rawImg);

            const rar = normalizeRarity(row.rarity || seed.rarity);
            const qty = Math.max(1, toNum(row.quantity, row.count, row.amount, 1));
            const usedRaw = Boolean(
              row.is_equipped ?? row.equipped ?? row.in_use ?? row.on_air ?? false
            );

            const cargo = toNum(
              row.cargo,
              row.cargo_capacity,
              row.storage_capacity,
              row.capacity,
              seed.cargo,
              seed.cargo_capacity,
              seed.storage_capacity,
              seed.capacity
            );
            const power = toNum(
              row.combat_power,
              row.power_score,
              row.power,
              seed.combat_power,
              seed.power_score,
              seed.power
            );
            const attack = toNum(
              row.attack,
              row.attack_standard,
              seed.attack,
              seed.attack_standard
            );
            const laserAttack = toNum(
              row.laser_attack,
              row.attack_laser,
              seed.laser_attack,
              seed.attack_laser
            );
            const plasmaAttack = toNum(
              row.plasma_attack,
              row.attack_plasma,
              seed.plasma_attack,
              seed.attack_plasma
            );
            const ionAttack = toNum(
              row.ion_attack,
              row.attack_ionic,
              seed.ion_attack,
              seed.attack_ionic
            );
            const gravitonAttack = toNum(
              row.graviton_attack,
              row.attack_graviton,
              seed.graviton_attack,
              seed.attack_graviton
            );
            const health = toNum(
              row.health,
              row.max_health,
              row.hp,
              seed.health,
              seed.max_health,
              seed.hp
            );
            const shield = toNum(row.shield, seed.shield);
            const defense = toNum(row.defense, seed.defense);
            const speed = toNum(row.speed, seed.speed);
            const skills = parseSkillsList(row.skills ?? seed.skills);

            list.push({
              id: `${src.userTable}-${String(row.id ?? idx)}`,
              rawId: String(row.id ?? idx),
              sourceTable: src.userTable,
              category: src.category,
              name: String(realName).toUpperCase(),
              rarityLabel: rar.label,
              rarityClass: rar.kind,
              quantity: qty,
              level: Math.max(1, toNum(row.current_level, row.level, 1)),
              inUse: usedRaw,
              description: String(
                row.description ||
                  seed.description ||
                  `Activo de ${src.userTable} en el hangar.`
              ),
              imageUrl: resolvedImg,
              cargo,
              power,
              attack,
              laserAttack,
              plasmaAttack,
              ionAttack,
              gravitonAttack,
              health,
              shield,
              defense,
              speed,
              skills,
            });
          });

          return list;
        })
      );

      const merged: InventoryAssetRecord[] = [];
      for (const res of results) {
        if (res.status === 'fulfilled' && Array.isArray(res.value)) {
          merged.push(...res.value);
        }
      }

      if (mountedRef.current) {
        setItems(merged);
        setAssetsPowerTotal(
          merged.reduce((acc, it) => acc + Math.max(0, it.power) * Math.max(1, it.quantity), 0)
        );
      }
    } catch (err) {
      console.error('[INVENTORY_VIEW] Error al cargar inventario:', err);
      notifyRef.current?.('⛔ ERROR AL SINCRONIZAR INVENTARIO');
    } finally {
      isFetchingRef.current = false;
      if (mountedRef.current) setIsLoading(false);
    }
  }, [fetchUserRowsByOwner]);

  useEffect(() => {
    loadInventoryData();
  }, [loadInventoryData]);

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    );
  };

  const selectedTotals = useMemo(() => {
    const safeItems = Array.isArray(items) ? items : [];
    const safeSelectedIds = Array.isArray(selectedIds) ? selectedIds : [];
    const selected = safeItems.filter((it) => safeSelectedIds.includes(it.id));
    return selected.reduce(
      (acc, it) => {
        const mult = Math.max(1, toNum(it.quantity, 1));
        return {
          count: acc.count + mult,
          cargo: acc.cargo + toNum(it.cargo) * mult,
          power: acc.power + toNum(it.power) * mult,
          attack: acc.attack + toNum(it.attack) * mult,
          laserAttack: acc.laserAttack + toNum(it.laserAttack) * mult,
          plasmaAttack: acc.plasmaAttack + toNum(it.plasmaAttack) * mult,
          ionAttack: acc.ionAttack + toNum(it.ionAttack) * mult,
          gravitonAttack: acc.gravitonAttack + toNum(it.gravitonAttack) * mult,
          health: acc.health + toNum(it.health) * mult,
          shield: acc.shield + toNum(it.shield) * mult,
          defense: acc.defense + toNum(it.defense) * mult,
          speed: acc.speed + toNum(it.speed) * mult,
        };
      },
      {
        count: 0,
        cargo: 0,
        power: 0,
        attack: 0,
        laserAttack: 0,
        plasmaAttack: 0,
        ionAttack: 0,
        gravitonAttack: 0,
        health: 0,
        shield: 0,
        defense: 0,
        speed: 0,
      }
    );
  }, [items, selectedIds]);

  const categoryCounts = useMemo(() => {
    const safeItems = Array.isArray(items) ? items : [];
    const counts: Record<InventoryCategoryKey, number> = {
      ALL: safeItems.length + fleetCount,
      FLEETS: fleetCount,
      SHIPS: 0,
      STRUCTURES: 0,
      DEFENSES: 0,
      ASTROBOTS: 0,
      TECHNOLOGIES: 0,
      BLUEPRINTS: 0,
      BADGES: 0,
      LICENSES: 0,
      TOOLS: 0,
      CONSUMIBLES: 0,
      QMPS: 0,
      MATERIALICERS: 0,
      BAGS: 0,
      REPAIR_KITS: 0,
    };
    for (const item of safeItems) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [items, fleetCount]);

  const filteredItems = useMemo(() => {
    const safeItems = Array.isArray(items) ? items : [];
    const q = searchQuery.trim().toLowerCase();
    return safeItems.filter((item) => {
      if (selectedCategory !== 'ALL' && item.category !== selectedCategory) return false;
      if (rarityFilter !== 'ALL' && item.rarityClass !== rarityFilter) return false;
      if (hideInUse && item.inUse) return false;
      if (sortOrStateFilter === 'IN_USE' && !item.inUse) return false;
      if (
        q &&
        !String(item.name || '').toLowerCase().includes(q) &&
        !String(item.category || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, selectedCategory, rarityFilter, hideInUse, sortOrStateFilter, searchQuery]);

  const sortedItems = useMemo(() => {
    if (sortOrStateFilter === 'HIGH_QTY') {
      return [...filteredItems].sort((a, b) => toNum(b.quantity) - toNum(a.quantity));
    }
    return filteredItems;
  }, [filteredItems, sortOrStateFilter]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;
  const pageItems = useMemo(
    () => sortedItems.slice(startIdx, startIdx + PAGE_SIZE),
    [sortedItems, startIdx]
  );

  const availableAssetsByTab = useMemo(() => {
    const isAvailable = (item: InventoryAssetRecord) =>
      !item.inUse && !busyAssetIds.has(item.rawId);
    const safeItems = Array.isArray(items) ? items : [];
    return {
      SHIPS: safeItems.filter((i) => i.category === 'SHIPS' && isAvailable(i)),
      ASTROBOTS: safeItems.filter((i) => i.category === 'ASTROBOTS' && isAvailable(i)),
      TOOLS: safeItems.filter((i) => i.category === 'TOOLS' && isAvailable(i)),
      CONSUMIBLES: safeItems.filter((i) => i.category === 'CONSUMIBLES' && isAvailable(i)),
    };
  }, [items, busyAssetIds]);

  const fleetBuilderSummary = useMemo(() => {
    const selectedRawIds = new Set([
      ...fleetSelectedIds.SHIPS,
      ...fleetSelectedIds.ASTROBOTS,
      ...fleetSelectedIds.TOOLS,
      ...fleetSelectedIds.CONSUMIBLES,
    ]);
    let power = 0;
    let cargo = 0;
    items.forEach((item) => {
      if (selectedRawIds.has(item.rawId)) {
        power += toNum(item.power);
        cargo += toNum(item.cargo);
      }
    });
    return {
      totalSelected: selectedRawIds.size,
      power,
      cargo,
    };
  }, [items, fleetSelectedIds]);

  useEffect(() => {
    if (selectedCategory !== 'FLEETS' || Object.keys(activeFlightByFleetId).length === 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setFleetClockNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [selectedCategory, activeFlightByFleetId]);

  const formatCountdown = (returnAtMs: number | null): string => {
    if (!returnAtMs) return 'EN CURSO';
    const diffSec = Math.max(0, Math.floor((returnAtMs - fleetClockNow) / 1000));
    const hrs = Math.floor(diffSec / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    const secs = diffSec % 60;
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const fleetCards = useMemo(() => {
    const itemByRawId = new Map<string, InventoryAssetRecord>();
    const itemByName = new Map<string, InventoryAssetRecord>();
    items.forEach((it) => {
      if (it.rawId) itemByRawId.set(it.rawId, it);
      if (it.name) itemByName.set(it.name.trim().toLowerCase(), it);
    });

    const normalizeArray = (val: any): any[] => (Array.isArray(val) ? val : []);
    const isMiningToolAsset = (name: string, skills: string[], desc: string): boolean => {
      const hay = `${name} ${skills.join(' ')} ${desc}`.toLowerCase();
      return /miner|mineria|minería|mining|metal|cristal|crystal|drill|extract/i.test(hay);
    };

    return fleetRows.map((fleet: any) => {
      const fleetId = String(fleet?.id ?? '');
      const meta = fleet?.metadata || fleet?.raw_data || {};

      const rawShips = normalizeArray(fleet?.ships ?? meta?.ships);
      const rawAstrobots = normalizeArray(fleet?.astrobots ?? meta?.astrobots);
      const rawTools = normalizeArray(fleet?.tools ?? meta?.tools);
      const rawConsumables = normalizeArray(fleet?.consumables ?? meta?.consumables);

      const resolveSlot = (
        entry: any,
        slotKind: 'NAVE' | 'ASTRO' | 'TOOL' | 'CONSUM.'
      ) => {
        const entryRawId = String(entry?.rawId ?? entry?.id ?? entry ?? '').trim();
        const entryName = String(entry?.name ?? '').trim();
        const inv =
          (entryRawId && itemByRawId.get(entryRawId)) ||
          (entryName && itemByName.get(entryName.toLowerCase())) ||
          null;

        const name = inv?.name || (entryName ? entryName.toUpperCase() : slotKind);
        const level = inv?.level || Math.max(1, toNum(entry?.level, entry?.current_level, 1));
        const imageUrl =
          inv?.imageUrl ||
          resolveImageUrl(entry?.image_url || entry?.avatar_url) ||
          FALLBACK_HOLOGRAM_SVG;
        const power = inv ? toNum(inv.power) : toNum(entry?.power, entry?.power_score);
        const speed = inv ? toNum(inv.speed) : toNum(entry?.speed);
        const cargo = inv ? toNum(inv.cargo) : toNum(entry?.cargo, entry?.cargo_capacity);
        const skills = inv?.skills || parseSkillsList(entry?.skills);
        const desc = inv?.description || String(entry?.description || '');
        const rarityClass = inv?.rarityClass || 'STANDARD';
        const isMiningTool =
          slotKind === 'TOOL' && isMiningToolAsset(name, skills, desc);

        return {
          rawId: inv?.rawId || entryRawId,
          slotKind,
          name,
          level,
          imageUrl,
          power,
          speed,
          cargo,
          rarityClass,
          isMiningTool,
        };
      };

      const shipSlots = rawShips.map((s) => resolveSlot(s, 'NAVE'));
      const astroSlots = rawAstrobots.map((a) => resolveSlot(a, 'ASTRO'));
      const toolSlots = rawTools.map((t) => resolveSlot(t, 'TOOL'));
      const consSlots = rawConsumables.map((c) => resolveSlot(c, 'CONSUM.'));
      const allSlots = [...shipSlots, ...astroSlots, ...toolSlots, ...consSlots];

      const flightInfo = activeFlightByFleetId[fleetId];
      const anyMemberBusy = allSlots.some((s) => s.rawId && busyAssetIds.has(s.rawId));
      const isInFlight = Boolean(flightInfo) || anyMemberBusy;
      const hasMinShip = shipSlots.length >= 1;
      const hasMiningTool = toolSlots.some((t) => t.isMiningTool);
      const status: 'IN_FLIGHT' | 'READY' | 'INCOMPLETE' = isInFlight
        ? 'IN_FLIGHT'
        : hasMinShip && hasMiningTool
        ? 'READY'
        : 'INCOMPLETE';

      const computedPower = allSlots.reduce((acc, s) => acc + s.power, 0);
      const power = toNum(fleet?.total_power_score) || computedPower;
      const positiveSpeeds = (shipSlots.length > 0 ? shipSlots : allSlots)
        .map((s) => s.speed)
        .filter((sp) => sp > 0);
      const speed =
        positiveSpeeds.length > 0
          ? Math.min(...positiveSpeeds)
          : toNum(fleet?.speed, meta?.speed);
      const cargo =
        allSlots.reduce((acc, s) => acc + s.cargo, 0) ||
        toNum(fleet?.total_cargo, meta?.cargo);

      return {
        id: fleetId,
        raw: fleet,
        name: String(fleet?.name || 'FLOTA PREARMADA').toUpperCase(),
        isFavorite: Boolean(favoriteFleetIds[fleetId]),
        status,
        returnAtMs: flightInfo?.returnAtMs ?? null,
        counts: {
          ships: shipSlots.length,
          astrobots: astroSlots.length,
          tools: toolSlots.length,
          consumables: consSlots.length,
        },
        slots: allSlots.slice(0, 8),
        allSlots,
        power,
        speed,
        cargo,
        hasMinShip,
        hasMiningTool,
      };
    });
  }, [fleetRows, items, activeFlightByFleetId, busyAssetIds, favoriteFleetIds]);

  const fleetStatusCounts = useMemo(() => {
    let ready = 0;
    let incomplete = 0;
    let inFlight = 0;
    fleetCards.forEach((f) => {
      if (f.status === 'IN_FLIGHT') inFlight += 1;
      else if (f.status === 'READY') ready += 1;
      else incomplete += 1;
    });
    return {
      ALL: fleetCards.length,
      READY: ready,
      INCOMPLETE: incomplete,
      IN_FLIGHT: inFlight,
    };
  }, [fleetCards]);

  const filteredFleets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return fleetCards.filter((f) => {
      if (fleetStatusFilter !== 'ALL' && f.status !== fleetStatusFilter) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [fleetCards, fleetStatusFilter, searchQuery]);

  const toggleFleetFavorite = async (fleetId: string) => {
    playSfx(660);
    const nextVal = !favoriteFleetIds[fleetId];
    setFavoriteFleetIds((prev) => ({ ...prev, [fleetId]: nextVal }));
    try {
      await supabase.from('fleets').update({ favorite: nextVal }).eq('id', fleetId);
    } catch {
      // Silencioso si la columna favorite aún no existe en tablas legacy
    }
  };

  const handleOpenCreateFleetModal = async () => {
    const licensed = hasFleetLicenseAccess || (await hasFleetLicense(currentUserId));
    if (!licensed) {
      playSfx(300);
      notifyRef.current?.(
        '🔒 REQUIERE LICENCIA DE FLOTA (ID #7). OBTENLA EN EL MARKETPLACE O CANJE.'
      );
      return;
    }
    playSfx(880);
    setFleetNameInput('');
    setFleetBuilderTab('SHIPS');
    setFleetSelectedIds({ SHIPS: [], ASTROBOTS: [], TOOLS: [], CONSUMIBLES: [] });
    setFleetSubmitError(null);
    setIsCreateFleetOpen(true);
  };

  const toggleFleetBuilderAsset = (
    tab: 'SHIPS' | 'ASTROBOTS' | 'TOOLS' | 'CONSUMIBLES',
    rawId: string
  ) => {
    playSfx(660);
    setFleetSelectedIds((prev) => {
      const current = prev[tab];
      const exists = current.includes(rawId);
      return {
        ...prev,
        [tab]: exists ? current.filter((id) => id !== rawId) : [...current, rawId],
      };
    });
  };

  const handleConfirmCreateFleet = async () => {
    if (isCreatingFleet) return;
    setFleetSubmitError(null);

    const cleanName = fleetNameInput.trim();
    if (cleanName.length < 3) {
      playSfx(300);
      setFleetSubmitError('El nombre de la flota debe tener al menos 3 caracteres.');
      return;
    }

    if (fleetSelectedIds.SHIPS.length === 0) {
      playSfx(300);
      setFleetSubmitError('Debes seleccionar al menos 1 nave para armar la flota.');
      return;
    }

    const licensed = await hasFleetLicense(currentUserId);
    if (!licensed) {
      playSfx(300);
      setFleetSubmitError(
        'No posees una LICENCIA DE FLOTA (ID #7) activa. Adquiérela antes de crear una flota.'
      );
      return;
    }

    setIsCreatingFleet(true);
    try {
      const { data, error } = await supabase.rpc('create_custom_fleet_secure', {
        p_fleet_name: cleanName,
        p_ship_ids: fleetSelectedIds.SHIPS,
        p_astrobot_ids: fleetSelectedIds.ASTROBOTS,
        p_tool_ids: fleetSelectedIds.TOOLS,
        p_consumable_ids: fleetSelectedIds.CONSUMIBLES,
      });

      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(
          data.error || data.message || 'No se pudo crear la flota (licencia requerida).'
        );
      }

      playSfx(1200);
      setIsCreateFleetOpen(false);
      setFleetNameInput('');
      setFleetSelectedIds({ SHIPS: [], ASTROBOTS: [], TOOLS: [], CONSUMIBLES: [] });
      await refreshFleetLicense();
      await loadInventoryData();
      notifyRef.current?.(
        `✅ FLOTA "${cleanName.toUpperCase()}" CREADA. SE CONSUMIÓ 1 LICENCIA DE FLOTA (ID #7).`
      );
    } catch (err: any) {
      playSfx(300);
      setFleetSubmitError(
        err?.message || 'Error al crear la flota. Verifica tu Licencia de Flota (ID #7).'
      );
    } finally {
      setIsCreatingFleet(false);
    }
  };

  const inspectedSkills = useMemo(
    () => (Array.isArray(inspectedItem?.skills) ? inspectedItem.skills : []),
    [inspectedItem]
  );

  return (
    <div className="w-full h-full max-h-full font-mono text-left select-none text-white flex flex-col min-h-0 overflow-hidden p-1.5 sm:p-2.5 gap-2">
      <div className="flex flex-col lg:grid lg:grid-cols-12 gap-2 lg:gap-2.5 flex-1 min-h-0 items-stretch">
        <aside className="lg:col-span-3 bg-[#050c14]/95 border border-cyan-500/30 rounded-lg p-1 lg:p-3 flex flex-row lg:flex-col items-center lg:items-stretch gap-1.5 lg:gap-2.5 shrink-0 max-h-[42px] lg:max-h-none">
          <div className="hidden lg:flex items-center justify-between border-b border-cyan-500/20 pb-1.5">
            <span className="text-[9.5px] font-black tracking-[0.22em] text-cyan-300 uppercase">
              INVENTARIO
            </span>
            <button
              type="button"
              onClick={() => {
                playSfx(660);
                loadInventoryData();
              }}
              className="p-1 rounded bg-[#04080e] border border-cyan-500/30 text-cyan-300 hover:border-cyan-300 cursor-pointer transition-colors"
              title="Actualizar inventario"
            >
              <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="hidden lg:block bg-[#071521] border border-cyan-500/35 rounded-lg px-3 py-2">
            <div className="text-[7.5px] tracking-[0.18em] text-cyan-300/75 uppercase">
              PODER DE ACTIVOS
            </div>
            <div className="text-base font-black text-cyan-300 tracking-wider mt-0.5">
              {assetsPowerTotal.toLocaleString()}
            </div>
          </div>

          <div className="flex lg:hidden items-center gap-1.5 px-2 py-1 rounded bg-[#071521] border border-cyan-500/35 shrink-0">
            <span className="text-[7px] text-cyan-300/80 uppercase font-bold">POW</span>
            <span className="text-[10px] font-black text-cyan-300">{assetsPowerTotal.toLocaleString()}</span>
          </div>

          <nav className="flex-1 min-w-0 flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible lg:overflow-y-auto no-scrollbar pr-0.5 lg:custom-scrollbar">
            {SIDEBAR_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.key;
              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => {
                    playSfx(660);
                    setSelectedCategory(cat.key);
                    setCurrentPage(1);
                  }}
                  className={`shrink-0 lg:w-full px-2.5 py-1 lg:py-1.5 rounded text-[8px] lg:text-[8.5px] font-bold tracking-wider uppercase flex items-center justify-between gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#0b2333] border border-cyan-400/70 text-cyan-200'
                      : 'bg-[#04080e]/60 lg:bg-transparent border border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-[#07111a]/70'
                  }`}
                >
                  <span className="truncate">{cat.label}</span>
                  <span className={active ? 'text-cyan-300 font-black' : 'text-zinc-500'}>
                    {categoryCounts[cat.key] ?? 0}
                  </span>
                </button>
              );
            })}
          </nav>
        </aside>

        <section className="lg:col-span-9 bg-[#050c14]/95 border border-cyan-500/30 rounded-lg p-1.5 lg:p-3 pb-11 lg:pb-3 flex flex-col justify-between gap-1.5 lg:gap-2.5 flex-1 min-h-0 lg:min-h-[460px] overflow-hidden">
          <div className="shrink-0 flex flex-wrap items-center gap-1.5 lg:gap-2 border-b border-cyan-500/20 pb-1.5 lg:pb-2">
            <select
              value={rarityFilter}
              onChange={(e) => {
                setRarityFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="bg-[#04080e] border border-cyan-500/30 rounded px-2 lg:px-2.5 py-1 lg:py-1.5 text-[8px] font-bold text-zinc-200 uppercase outline-none focus:border-cyan-400 cursor-pointer"
            >
              <option value="ALL">TODAS LAS CLASES</option>
              <option value="EXCLUSIVE">EXCLUSIVO</option>
              <option value="STANDARD">ESTÁNDAR</option>
            </select>

            <select
              value={sortOrStateFilter}
              onChange={(e) => {
                setSortOrStateFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="bg-[#04080e] border border-cyan-500/30 rounded px-2 lg:px-2.5 py-1 lg:py-1.5 text-[8px] font-bold text-zinc-200 uppercase outline-none focus:border-cyan-400 cursor-pointer"
            >
              <option value="ALL">TODOS LOS FILTROS</option>
              <option value="IN_USE">SOLO EN USO</option>
              <option value="HIGH_QTY">MAYOR CANTIDAD</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setHideInUse((prev) => !prev);
                setCurrentPage(1);
              }}
              className="flex items-center gap-1.5 px-2 py-1 text-[8px] text-zinc-300 hover:text-white cursor-pointer"
            >
              {hideInUse ? (
                <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
              ) : (
                <Square className="w-3.5 h-3.5 text-zinc-500" />
              )}
              <span>Ocultar en uso</span>
            </button>

            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3 h-3 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="BUSCAR ACTIVO..."
                className="w-full bg-[#04080e] border border-cyan-500/30 focus:border-cyan-400 rounded py-1.5 pl-7 pr-2.5 text-[8px] text-white placeholder-zinc-500 uppercase outline-none transition-colors"
              />
            </div>

            <div className="flex items-center gap-1 bg-[#04080e] border border-cyan-500/25 rounded p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1 rounded cursor-pointer transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-emerald-500/25 text-emerald-300'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="Vista cuadrícula"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1 rounded cursor-pointer transition-colors ${
                  viewMode === 'list'
                    ? 'bg-cyan-500/25 text-cyan-300'
                    : 'text-zinc-400 hover:text-white'
                }`}
                title="Vista lista"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {selectedIds.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="shrink-0 bg-gradient-to-r from-[#071a29] via-[#061522] to-[#081c2c] border border-cyan-400/60 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[8.5px]"
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-black text-cyan-200 uppercase flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-cyan-300" />
                  SELECCIONADOS: {selectedTotals.count}
                </span>
                <span className="text-amber-300 font-bold">
                  CARGA TOTAL: {selectedTotals.cargo.toLocaleString()} U
                </span>
                <span className="text-cyan-300 font-bold">
                  PWR: {selectedTotals.power.toLocaleString()}
                </span>
                <span className="text-zinc-200">
                  ATK: {selectedTotals.attack.toLocaleString()} • LÁSER:{' '}
                  {selectedTotals.laserAttack.toLocaleString()} • PLASMA:{' '}
                  {selectedTotals.plasmaAttack.toLocaleString()} • IÓN:{' '}
                  {selectedTotals.ionAttack.toLocaleString()} • GRAV:{' '}
                  {selectedTotals.gravitonAttack.toLocaleString()}
                </span>
                <span className="text-emerald-300">
                  HP: {selectedTotals.health.toLocaleString()} • SHD:{' '}
                  {selectedTotals.shield.toLocaleString()} • DEF:{' '}
                  {selectedTotals.defense.toLocaleString()} • VEL:{' '}
                  {selectedTotals.speed.toLocaleString()}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-0.5 rounded bg-black/60 border border-cyan-500/30 text-zinc-300 hover:text-white text-[7.5px] font-bold uppercase cursor-pointer"
              >
                LIMPIAR
              </button>
            </motion.div>
          )}

          {isLoading ? (
            <div className="flex-1 flex items-center justify-center bg-[#04080e]/70 border border-cyan-500/20 rounded-lg p-8 text-[9px] text-cyan-300 uppercase tracking-widest">
              SINCRONIZANDO INVENTARIO...
            </div>
          ) : selectedCategory === 'FLEETS' ? (
            <div className="flex-1 flex flex-col gap-2.5 overflow-hidden min-h-0">
              <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: 'ALL', label: 'TODAS', count: fleetStatusCounts.ALL },
                      { key: 'READY', label: 'LISTAS', count: fleetStatusCounts.READY },
                      {
                        key: 'INCOMPLETE',
                        label: 'INCOMPLETAS',
                        count: fleetStatusCounts.INCOMPLETE,
                      },
                      {
                        key: 'IN_FLIGHT',
                        label: 'EN VUELO',
                        count: fleetStatusCounts.IN_FLIGHT,
                      },
                    ] as const
                  ).map((fTab) => {
                    const active = fleetStatusFilter === fTab.key;
                    return (
                      <button
                        key={fTab.key}
                        type="button"
                        onClick={() => {
                          playSfx(660);
                          setFleetStatusFilter(fTab.key);
                        }}
                        className={`px-2.5 py-1 rounded border text-[8.5px] font-black uppercase tracking-wider cursor-pointer transition-colors flex items-center gap-1.5 ${
                          active
                            ? 'bg-[#082230] border-cyan-400 text-emerald-300 shadow-[0_0_10px_rgba(34,211,238,0.2)]'
                            : 'bg-[#040a11] border-cyan-900/60 text-zinc-400 hover:text-white hover:border-cyan-700'
                        }`}
                      >
                        <span>{fTab.label}</span>
                        <span className={active ? 'text-cyan-300' : 'text-zinc-500'}>
                          {fTab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {hasFleetLicenseAccess ? (
                  <button
                    type="button"
                    onClick={handleOpenCreateFleetModal}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 text-[#04080e] text-[8.5px] font-black uppercase tracking-wider cursor-pointer hover:brightness-110 transition-all"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[3]" />
                    + CREAR FLOTA
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenCreateFleetModal}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[8.5px] font-black uppercase tracking-wider cursor-pointer hover:bg-amber-500/30 transition-all"
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-300" />
                    OBTENER LICENCIA DE FLOTA (ID #7)
                  </button>
                )}
              </div>

              {!hasFleetLicenseAccess && (
                <div className="shrink-0 bg-amber-950/35 border border-amber-500/40 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[8.5px] font-bold text-amber-200 uppercase">
                    <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>
                      CREACIÓN BLOQUEADA: NECESITAS UNA LICENCIA DE FLOTA (ID #7) EN TU INVENTARIO.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playSfx(660);
                      notifyRef.current?.(
                        '🛒 OBTÉN LA LICENCIA DE FLOTA (ID #7) EN EL MARKETPLACE O SECCIÓN DE CANJE.'
                      );
                    }}
                    className="px-2.5 py-1 rounded bg-amber-500/25 border border-amber-400/60 text-amber-100 text-[8px] font-black uppercase cursor-pointer hover:bg-amber-500/35"
                  >
                    OBTENER LICENCIA DE FLOTA
                  </button>
                </div>
              )}

              {filteredFleets.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[#04080e]/70 border border-cyan-500/20 rounded-lg p-6 text-center">
                  <div className="text-[9.5px] text-zinc-400 uppercase tracking-widest">
                    NO HAY FLOTAS PREARMADAS REGISTRADAS EN ESTA CATEGORÍA
                  </div>
                  {hasFleetLicenseAccess ? (
                    <button
                      type="button"
                      onClick={handleOpenCreateFleetModal}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-emerald-500 text-[#04080e] text-[9px] font-black uppercase tracking-wider cursor-pointer hover:brightness-110 transition-all shadow-[0_0_18px_rgba(34,211,238,0.28)]"
                    >
                      <Plus className="w-4 h-4 stroke-[3]" />
                      + CREAR FLOTA
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleOpenCreateFleetModal}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[9px] font-black uppercase tracking-wider cursor-pointer hover:bg-amber-500/30 transition-all"
                    >
                      <Lock className="w-3.5 h-3.5 text-amber-300" />
                      REQUIERE LICENCIA DE FLOTA (ID #7)
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 content-start overflow-y-auto p-1 custom-scrollbar">
                  {filteredFleets.map((fleet) => {
                    const cardBorder =
                      fleet.status === 'READY'
                        ? 'border-emerald-400/70 shadow-[0_0_20px_rgba(16,185,129,0.12)]'
                        : fleet.status === 'IN_FLIGHT'
                        ? 'border-sky-400/75 shadow-[0_0_20px_rgba(56,189,248,0.14)]'
                        : 'border-amber-500/45';

                    const badgeStyle =
                      fleet.status === 'READY'
                        ? 'bg-emerald-950/70 border-emerald-400/60 text-emerald-300'
                        : fleet.status === 'IN_FLIGHT'
                        ? 'bg-sky-950/70 border-sky-400/60 text-sky-300'
                        : 'bg-amber-950/70 border-amber-400/50 text-amber-300';

                    const badgeDot =
                      fleet.status === 'READY'
                        ? 'bg-emerald-400'
                        : fleet.status === 'IN_FLIGHT'
                        ? 'bg-sky-400'
                        : 'bg-amber-400';

                    const badgeText =
                      fleet.status === 'READY'
                        ? 'LISTA'
                        : fleet.status === 'IN_FLIGHT'
                        ? 'EN VUELO'
                        : 'INCOMPLETA';

                    return (
                      <div
                        key={fleet.id}
                        className={`bg-gradient-to-b from-[#07131e] via-[#050d15] to-[#03070c] border rounded-xl p-2.5 flex flex-col gap-2 ${cardBorder}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-[11px] font-black text-white uppercase tracking-wide truncate">
                            {fleet.name}
                          </h4>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded border text-[7.5px] font-black uppercase flex items-center gap-1 ${badgeStyle}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${badgeDot}`} />
                              {badgeText}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleFleetFavorite(fleet.id)}
                              className={`p-1 rounded border cursor-pointer transition-colors ${
                                fleet.isFavorite
                                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                                  : 'bg-[#040a11] border-cyan-900/60 text-zinc-500 hover:text-amber-300'
                              }`}
                              title="Marcar flota favorita"
                            >
                              <Star
                                className={`w-3 h-3 ${fleet.isFavorite ? 'fill-amber-300' : ''}`}
                              />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          <span className="px-1.5 py-0.5 rounded bg-[#07131e] border border-cyan-900/70 text-[7.5px] text-zinc-300 font-bold uppercase flex items-center gap-1">
                            <Rocket className="w-2.5 h-2.5 text-cyan-400" />
                            NAVES <strong className="text-white">{fleet.counts.ships}</strong>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#07131e] border border-cyan-900/70 text-[7.5px] text-zinc-300 font-bold uppercase flex items-center gap-1">
                            <Users className="w-2.5 h-2.5 text-purple-300" />
                            ASTRONAUTAS{' '}
                            <strong className="text-white">{fleet.counts.astrobots}</strong>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#07131e] border border-cyan-900/70 text-[7.5px] text-zinc-300 font-bold uppercase flex items-center gap-1">
                            <Wrench className="w-2.5 h-2.5 text-amber-300" />
                            TOOLS <strong className="text-white">{fleet.counts.tools}</strong>
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#07131e] border border-cyan-900/70 text-[7.5px] text-zinc-300 font-bold uppercase flex items-center gap-1">
                            <Package className="w-2.5 h-2.5 text-emerald-300" />
                            CONSUMIBLES{' '}
                            <strong className="text-white">{fleet.counts.consumables}</strong>
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5">
                          {Array.from({ length: 8 }).map((_, slotIdx) => {
                            const slot = fleet.slots[slotIdx];
                            if (!slot) {
                              return (
                                <div
                                  key={`${fleet.id}-empty-${slotIdx}`}
                                  className="h-[74px] rounded border border-dashed border-cyan-950/90 bg-[#03080e]/60 flex flex-col items-center justify-center text-[7px] text-zinc-600 uppercase font-bold"
                                >
                                  <span className="text-[10px] leading-none mb-0.5">+</span>
                                  <span>LIBRE</span>
                                </div>
                              );
                            }

                            const slotBadgeClass =
                              slot.slotKind === 'NAVE'
                                ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/50'
                                : slot.slotKind === 'ASTRO'
                                ? 'bg-purple-500/25 text-purple-200 border-purple-400/50'
                                : slot.slotKind === 'TOOL'
                                ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                                : 'bg-teal-500/25 text-teal-200 border-teal-400/50';

                            const slotBorderClass =
                              slot.rarityClass === 'EXCLUSIVE'
                                ? 'border-amber-400/65 bg-[#121007]'
                                : slot.slotKind === 'ASTRO'
                                ? 'border-purple-400/45 bg-[#0c0a18]'
                                : 'border-cyan-400/45 bg-[#05121d]';

                            return (
                              <div
                                key={`${fleet.id}-slot-${slotIdx}`}
                                className={`relative h-[74px] rounded border p-1 flex flex-col justify-between overflow-hidden ${slotBorderClass}`}
                              >
                                <div className="flex items-center justify-between gap-0.5 text-[6.5px] font-black uppercase">
                                  <span className={`px-1 rounded border ${slotBadgeClass}`}>
                                    {slot.slotKind}
                                  </span>
                                  <span className="text-zinc-300">Nv.{slot.level}</span>
                                </div>

                                <div className="flex-1 min-h-0 flex items-center justify-center relative">
                                  <CachedImage
                                    src={slot.imageUrl}
                                    fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                                    alt={slot.name}
                                    className="max-h-7 max-w-full object-contain"
                                  />
                                  {slot.isMiningTool && (
                                    <span className="absolute bottom-0 right-0 px-1 py-0.2 rounded bg-amber-500/90 text-[#04080e] text-[5.5px] font-black uppercase leading-tight">
                                      MINERÍA
                                    </span>
                                  )}
                                </div>

                                <div className="text-[6.5px] font-bold text-white uppercase truncate text-center border-t border-white/10 pt-0.5">
                                  {slot.name}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          <div className="bg-[#040a12] border border-cyan-950 rounded px-2 py-1">
                            <div className="text-[6.5px] text-zinc-400 uppercase font-bold">
                              POTENCIA
                            </div>
                            <div className="text-[11px] font-black text-rose-400">
                              {fleet.power.toLocaleString()}
                            </div>
                          </div>
                          <div className="bg-[#040a12] border border-cyan-950 rounded px-2 py-1">
                            <div className="text-[6.5px] text-zinc-400 uppercase font-bold">
                              VELOCIDAD
                            </div>
                            <div className="text-[11px] font-black text-cyan-300">
                              {fleet.speed.toLocaleString()}
                            </div>
                          </div>
                          <div className="bg-[#040a12] border border-cyan-950 rounded px-2 py-1">
                            <div className="text-[6.5px] text-zinc-400 uppercase font-bold">
                              CARGA
                            </div>
                            <div className="text-[11px] font-black text-amber-300">
                              {fleet.cargo.toLocaleString()}
                            </div>
                          </div>
                        </div>

                        <div className="space-y-0.5 text-[7.5px] font-bold uppercase">
                          <div
                            className={`flex items-center gap-1 ${
                              fleet.hasMinShip ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {fleet.hasMinShip ? (
                              <Check className="w-3 h-3 stroke-[3]" />
                            ) : (
                              <X className="w-3 h-3 stroke-[3]" />
                            )}
                            <span>MÍNIMO 1 NAVE</span>
                          </div>
                          <div
                            className={`flex items-center gap-1 ${
                              fleet.hasMiningTool ? 'text-emerald-300' : 'text-amber-300'
                            }`}
                          >
                            {fleet.hasMiningTool ? (
                              <Check className="w-3 h-3 stroke-[3]" />
                            ) : (
                              <X className="w-3 h-3 stroke-[3]" />
                            )}
                            <span>
                              {fleet.hasMiningTool
                                ? 'TOOL DE MINERÍA EQUIPADA'
                                : 'FALTA UNA TOOL DE MINERÍA'}
                            </span>
                          </div>
                        </div>

                        <div className="pt-1 border-t border-cyan-950/70 flex items-center justify-between gap-1.5">
                          {fleet.status === 'IN_FLIGHT' ? (
                            <>
                              <div className="text-[8px] font-bold text-zinc-400 uppercase truncate">
                                REGRESA EN{' '}
                                <span className="text-sky-300 font-black">
                                  {formatCountdown(fleet.returnAtMs)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  playSfx(660);
                                  setInspectedFleet(fleet);
                                }}
                                className="px-2.5 py-1.5 rounded bg-[#071926] border border-emerald-400/50 text-emerald-200 hover:bg-[#0b273a] text-[8px] font-black uppercase cursor-pointer shrink-0"
                              >
                                VER ASSETS
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={fleet.status !== 'READY'}
                                onClick={() => {
                                  if (fleet.status !== 'READY') return;
                                  playSfx(880);
                                  notifyRef.current?.(
                                    `🚀 FLOTA "${fleet.name}" LISTA PARA DESPACHO EN EXPEDICIONES.`
                                  );
                                }}
                                className={`flex-1 py-1.5 px-2.5 rounded text-[8.5px] font-black uppercase tracking-wider transition-all ${
                                  fleet.status === 'READY'
                                    ? 'bg-gradient-to-r from-cyan-400 to-sky-400 text-[#04080e] cursor-pointer hover:brightness-110 shadow-[0_0_14px_rgba(34,211,238,0.28)]'
                                    : 'bg-zinc-800/80 text-zinc-500 border border-zinc-700/60 cursor-not-allowed'
                                }`}
                              >
                                ENVIAR A EXPEDICIÓN
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playSfx(660);
                                  setInspectedFleet(fleet);
                                }}
                                className="p-1.5 rounded bg-[#040a12] border border-cyan-900/70 text-zinc-300 hover:text-cyan-200 hover:border-cyan-500/60 cursor-pointer"
                                title="Ver assets de la flota"
                              >
                                <LayoutGrid className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playSfx(660);
                                  setInspectedFleet(fleet);
                                }}
                                className="p-1.5 rounded bg-[#040a12] border border-cyan-900/70 text-zinc-300 hover:text-amber-200 hover:border-amber-500/60 cursor-pointer"
                                title="Inspeccionar flota"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : pageItems.length === 0 ? (
            <div className="flex-1 flex items-center justify-center bg-[#04080e]/70 border border-cyan-500/20 rounded-lg p-8 text-[9px] text-zinc-500 uppercase tracking-widest">
              NO HAY ACTIVOS REGISTRADOS EN ESTA CATEGORÍA
            </div>
          ) : viewMode === 'grid' ? (
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-2.5 content-start overflow-y-auto p-1.5 custom-scrollbar">
              {pageItems.map((item, idx) => {
                const isSelected = selectedIds.includes(item.id);
                const rStyle = getRarityStyle(item.rarityClass);
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, delay: Math.min(idx * 0.01, 0.2) }}
                    whileHover={{ y: -2, scale: 1.008 }}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => {
                      playSfx(660);
                      setInspectedItem(item);
                    }}
                    className={`group relative overflow-hidden bg-gradient-to-b from-[#091624] via-[#060f19] to-[#04080e] border rounded-xl p-2 flex flex-col justify-between min-h-[152px] lg:min-h-[146px] cursor-pointer transition-shadow duration-200 ${
                      isSelected ? rStyle.selectedBorder : rStyle.border
                    } ${rStyle.shadow}`}
                  >
                    <div
                      className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${rStyle.glow} opacity-60 group-hover:opacity-100 transition-opacity`}
                    />
                    <div className="pointer-events-none absolute -inset-y-6 -left-24 w-10 rotate-20 bg-gradient-to-r from-transparent via-cyan-300/15 to-transparent group-hover:translate-x-[240px] transition-transform duration-500 ease-out" />

                    <div className="relative z-10 flex items-center justify-between text-[7.5px] font-bold uppercase gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playSfx(660);
                          toggleSelectItem(item.id);
                        }}
                        className={`w-4 h-4 rounded border flex items-center justify-center cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-cyan-400 border-cyan-300 text-[#04080e]'
                            : 'bg-[#04080e]/90 border-cyan-500/40 text-zinc-400 hover:border-cyan-300'
                        }`}
                        title="Seleccionar para calcular totales"
                      >
                        {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </button>

                      <span className="text-amber-300 font-black truncate flex items-center gap-0.5">
                        <Package className="w-2.5 h-2.5 shrink-0" />
                        {toNum(item.cargo).toLocaleString()}
                      </span>

                      <span className="px-1.5 py-0.2 rounded bg-black/75 border border-white/10 text-cyan-200 font-black shrink-0">
                        x{toNum(item.quantity, 1)}
                      </span>
                    </div>

                    <div className="relative z-10 my-auto py-1.5 flex items-center justify-center h-16 w-full">
                      <div className="absolute inset-x-5 bottom-1 h-3 rounded-full bg-cyan-400/15 blur-md group-hover:bg-cyan-300/25 transition-colors" />
                      <div
                        style={CUTOUT_MASK_STYLE}
                        className="relative z-10 h-14 w-full flex items-center justify-center"
                      >
                        <CachedImage
                          src={item.imageUrl}
                          fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                          alt={item.name}
                          className="max-h-14 max-w-full object-contain mix-blend-screen contrast-125 group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                    </div>

                    <div className="relative z-10 space-y-0.5 pt-1 border-t border-white/10">
                      <div className="text-[9px] font-black text-white uppercase truncate tracking-wide group-hover:text-cyan-200 transition-colors">
                        {item.name}
                      </div>
                      <div className="flex items-center justify-between text-[7px] uppercase gap-1">
                        <span className={`px-1.5 py-0.2 rounded border font-bold ${rStyle.badge}`}>
                          {item.rarityLabel}
                        </span>
                        {item.inUse ? (
                          <span className="text-emerald-300 font-black flex items-center gap-0.5">
                            <Shield className="w-2.5 h-2.5" /> EN USO
                          </span>
                        ) : (
                          <span className="text-zinc-500 font-bold">HANGAR</span>
                        )}
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-1.5 overflow-y-auto p-1 custom-scrollbar">
              {pageItems.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const rStyle = getRarityStyle(item.rarityClass);
                return (
                  <motion.div
                    key={item.id}
                    whileHover={{ x: 2 }}
                    onClick={() => {
                      playSfx(660);
                      setInspectedItem(item);
                    }}
                    className={`bg-[#060f19] border rounded-lg px-3 py-2 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      isSelected ? rStyle.selectedBorder : rStyle.border
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playSfx(660);
                          toggleSelectItem(item.id);
                        }}
                        className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-400 border-cyan-300 text-[#04080e]'
                            : 'bg-[#04080e] border-cyan-500/40 text-zinc-400'
                        }`}
                      >
                        {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </button>
                      <div
                        style={CUTOUT_MASK_STYLE}
                        className="w-12 h-10 flex items-center justify-center shrink-0 p-0.5"
                      >
                        <CachedImage
                          src={item.imageUrl}
                          fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                          alt={item.name}
                          className="max-h-full max-w-full object-contain mix-blend-screen contrast-125"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-black text-white uppercase truncate">
                          {item.name}
                        </div>
                        <div className="text-[7.5px] text-zinc-400 uppercase">
                          {item.category} • {item.rarityLabel} • CARGA:{' '}
                          {toNum(item.cargo).toLocaleString()} U
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-[8.5px]">
                      <span className="text-cyan-300 font-black">x{toNum(item.quantity, 1)}</span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[7px] font-black uppercase ${
                          item.inUse
                            ? 'bg-emerald-950/70 border-emerald-400/60 text-emerald-300'
                            : 'bg-[#04080e] border-cyan-500/25 text-zinc-400'
                        }`}
                      >
                        {item.inUse ? 'EN USO' : 'DISPONIBLE'}
                      </span>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          <div className="shrink-0 pt-1.5 lg:pt-2 border-t border-cyan-500/20 flex items-center justify-between gap-2 text-[8px] text-zinc-400 uppercase whitespace-nowrap">
            <span>
              MOSTRANDO {sortedItems.length === 0 ? 0 : startIdx + 1} -{' '}
              {Math.min(startIdx + PAGE_SIZE, sortedItems.length)} / {sortedItems.length}
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="p-1 rounded bg-[#04080e] border border-cyan-500/30 text-zinc-300 hover:text-white disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 py-0.5 rounded bg-[#07111a] border border-cyan-500/25 text-white font-bold">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="p-1 rounded bg-[#04080e] border border-cyan-500/30 text-zinc-300 hover:text-white disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>

      <AnimatePresence>
        {isCreateFleetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isCreatingFleet && setIsCreateFleetOpen(false)}
            className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[88vh] bg-[#060f19] border border-cyan-400/50 rounded-xl p-4 flex flex-col gap-3 shadow-[0_0_40px_rgba(6,182,212,0.22)] font-mono overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-cyan-500/25 pb-2.5 shrink-0">
                <div>
                  <h3 className="text-xs font-black text-white uppercase tracking-wider">
                    CREAR FLOTA PREARMADA
                  </h3>
                  <p className="text-[8.5px] text-cyan-300 uppercase">
                    SELECCIONA ACTIVOS DISPONIBLES EN HANGAR (EXCLUYE ACTIVOS EN VUELO)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isCreatingFleet}
                  onClick={() => setIsCreateFleetOpen(false)}
                  className="p-1.5 rounded bg-[#0a1826] border border-cyan-500/30 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="shrink-0">
                <label className="block text-[8px] font-bold text-cyan-300 uppercase mb-1">
                  NOMBRE DE LA FLOTA
                </label>
                <input
                  type="text"
                  value={fleetNameInput}
                  onChange={(e) => setFleetNameInput(e.target.value)}
                  placeholder="EJ: FLOTA ALPHA DE EXTRACCIÓN..."
                  className="w-full bg-[#03080e] border border-cyan-500/40 focus:border-cyan-300 rounded-lg px-3 py-2 text-[10px] text-white placeholder-zinc-500 uppercase outline-none"
                />
              </div>

              <div className="shrink-0 flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'SHIPS', label: 'NAVES', icon: Rocket },
                    { key: 'ASTROBOTS', label: 'ASTROBOTS', icon: Bot },
                    { key: 'TOOLS', label: 'TOOLS', icon: Wrench },
                    { key: 'CONSUMIBLES', label: 'CONSUMIBLES', icon: Package },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = fleetBuilderTab === tab.key;
                  const selCount = fleetSelectedIds[tab.key].length;
                  const availCount = availableAssetsByTab[tab.key].length;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        playSfx(660);
                        setFleetBuilderTab(tab.key);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border text-[8.5px] font-black uppercase flex items-center gap-1.5 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0b2333] border-cyan-400 text-cyan-200'
                          : 'bg-[#04080e] border-cyan-500/25 text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                      <span className="text-cyan-300">
                        ({selCount}/{availCount})
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex-1 min-h-[160px] overflow-y-auto custom-scrollbar grid grid-cols-2 sm:grid-cols-3 gap-2 p-1 bg-[#03080e]/80 border border-cyan-500/20 rounded-lg content-start">
                {availableAssetsByTab[fleetBuilderTab].length === 0 ? (
                  <div className="col-span-full py-10 text-center text-[9px] text-zinc-500 uppercase">
                    NO HAY ACTIVOS DISPONIBLES EN ESTA CATEGORÍA (O ESTÁN EN VUELO).
                  </div>
                ) : (
                  availableAssetsByTab[fleetBuilderTab].map((asset) => {
                    const isSel = fleetSelectedIds[fleetBuilderTab].includes(asset.rawId);
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        onClick={() => toggleFleetBuilderAsset(fleetBuilderTab, asset.rawId)}
                        className={`p-2 rounded-lg border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                          isSel
                            ? 'bg-[#0b2436] border-cyan-400 text-white'
                            : 'bg-[#050d16] border-cyan-950 hover:border-cyan-700 text-zinc-200'
                        }`}
                      >
                        <div className="w-9 h-9 rounded bg-black/60 border border-cyan-500/25 flex items-center justify-center shrink-0 overflow-hidden">
                          <CachedImage
                            src={asset.imageUrl}
                            fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                            alt={asset.name}
                            className="max-h-full max-w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[8.5px] font-black uppercase truncate">
                            {asset.name}
                          </div>
                          <div className="text-[7.5px] text-cyan-300 uppercase">
                            PWR {toNum(asset.power).toLocaleString()} • CARGA{' '}
                            {toNum(asset.cargo).toLocaleString()}
                          </div>
                        </div>
                        {isSel && <Check className="w-3.5 h-3.5 text-cyan-300 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>

              <div className="shrink-0 bg-[#040d17] border border-cyan-500/25 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[8.5px] uppercase">
                <span className="text-cyan-200 font-black">
                  SELECCIONADOS: {fleetBuilderSummary.totalSelected}
                </span>
                <span className="text-emerald-300 font-bold">
                  PODER ESTIMADO: {fleetBuilderSummary.power.toLocaleString()} POW
                </span>
                <span className="text-amber-300 font-bold">
                  CARGA ESTIMADA: {fleetBuilderSummary.cargo.toLocaleString()} U
                </span>
              </div>

              <div className="shrink-0 bg-amber-950/40 border border-amber-500/50 rounded-lg px-3 py-2 flex items-center gap-2 text-[8.5px] text-amber-200 font-bold uppercase">
                <Flame className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Al crear la flota se CONSUMIRÁ y QUEMARÁ 1 Licencia de Flota (ID #7)
                </span>
              </div>

              {fleetSubmitError && (
                <div className="shrink-0 bg-red-950/50 border border-red-500/60 rounded-lg px-3 py-2 text-[8.5px] text-red-200 font-bold uppercase">
                  ⚠️ {fleetSubmitError}
                </div>
              )}

              <div className="shrink-0 flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={isCreatingFleet}
                  onClick={() => setIsCreateFleetOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0a1826] border border-cyan-500/30 text-zinc-300 text-[8.5px] font-black uppercase cursor-pointer"
                >
                  CANCELAR
                </button>
                <button
                  type="button"
                  disabled={isCreatingFleet}
                  onClick={handleConfirmCreateFleet}
                  className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-emerald-400 text-[#04080e] text-[8.5px] font-black uppercase cursor-pointer disabled:opacity-50"
                >
                  {isCreatingFleet ? 'CREANDO FLOTA...' : 'CONFIRMAR Y QUEMAR LICENCIA'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {inspectedFleet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectedFleet(null)}
            className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[85vh] bg-[#060f19] border border-cyan-400/50 rounded-xl p-4 flex flex-col gap-3 font-mono overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-cyan-500/25 pb-2">
                <div>
                  <h3 className="text-xs font-black text-white uppercase">
                    {inspectedFleet.name}
                  </h3>
                  <p className="text-[8.5px] text-cyan-300 uppercase">
                    ACTIVOS ASIGNADOS ({inspectedFleet.allSlots.length}) • POTENCIA{' '}
                    {inspectedFleet.power.toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedFleet(null)}
                  className="p-1.5 rounded bg-[#0a1826] border border-cyan-500/30 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar grid grid-cols-2 gap-2">
                {inspectedFleet.allSlots.map((slot: any, idx: number) => (
                  <div
                    key={`${inspectedFleet.id}-detail-${idx}`}
                    className="bg-[#040a12] border border-cyan-900/60 rounded-lg p-2 flex items-center gap-2"
                  >
                    <div className="w-9 h-9 rounded bg-black/60 border border-cyan-500/25 flex items-center justify-center shrink-0">
                      <CachedImage
                        src={slot.imageUrl}
                        fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                        alt={slot.name}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[8.5px] font-black text-white uppercase truncate">
                        {slot.name}
                      </div>
                      <div className="text-[7.5px] text-cyan-300 uppercase">
                        {slot.slotKind} • Nv.{slot.level}
                        {slot.isMiningTool ? ' • MINERÍA' : ''}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setInspectedFleet(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-emerald-400 text-[#04080e] text-[8.5px] font-black uppercase cursor-pointer"
                >
                  CERRAR
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {inspectedItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#04080e]/85 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.96, y: 8 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: 8 }}
              className="w-full max-w-lg max-h-[88dvh] overflow-y-auto custom-scrollbar bg-[#050c14] border border-cyan-400/60 rounded-xl p-4 text-white space-y-3 shadow-[0_0_30px_rgba(0,242,255,0.2)]"
            >
              <div className="flex items-center justify-between border-b border-cyan-500/25 pb-2">
                <div>
                  <div className="text-[7.5px] text-cyan-400 uppercase">
                    {inspectedItem.category} • {inspectedItem.rarityLabel} • NIVEL{' '}
                    {toNum(inspectedItem.level, 1)}
                  </div>
                  <h3 className="text-xs font-black text-white uppercase mt-0.5">
                    {inspectedItem.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedItem(null)}
                  className="p-1 rounded text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="bg-[#04080e] border border-cyan-500/20 rounded-lg py-4 flex items-center justify-center h-28">
                <div
                  style={CUTOUT_MASK_STYLE}
                  className="h-24 w-full flex items-center justify-center"
                >
                  <CachedImage
                    src={inspectedItem.imageUrl}
                    fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                    alt={inspectedItem.name}
                    className="max-h-24 max-w-full object-contain mix-blend-screen contrast-125"
                  />
                </div>
              </div>

              <p className="text-[9px] text-zinc-300 leading-relaxed">
                {inspectedItem.description}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-[8.5px]">
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">CARGA</span>
                  <span className="text-amber-300 font-black">
                    {toNum(inspectedItem.cargo).toLocaleString()} U
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">CANTIDAD</span>
                  <span className="text-cyan-300 font-black">
                    x{toNum(inspectedItem.quantity, 1)}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">PODER</span>
                  <span className="text-cyan-200 font-bold">
                    {toNum(inspectedItem.power).toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">ATAQUE</span>
                  <span className="text-white font-bold">
                    {toNum(inspectedItem.attack).toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">LÁSER</span>
                  <span className="text-cyan-300 font-bold">
                    {toNum(inspectedItem.laserAttack).toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">PLASMA</span>
                  <span className="text-amber-300 font-bold">
                    {toNum(inspectedItem.plasmaAttack).toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">IÓN</span>
                  <span className="text-sky-300 font-bold">
                    {toNum(inspectedItem.ionAttack).toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">GRAVITÓN</span>
                  <span className="text-purple-300 font-bold">
                    {toNum(inspectedItem.gravitonAttack).toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">VIDA</span>
                  <span className="text-emerald-300 font-bold">
                    {toNum(inspectedItem.health).toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">ESCUDO</span>
                  <span className="text-cyan-300 font-bold">
                    {toNum(inspectedItem.shield).toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">DEFENSA</span>
                  <span className="text-zinc-200 font-bold">
                    {toNum(inspectedItem.defense).toLocaleString()}
                  </span>
                </div>
                <div className="bg-[#07111a] border border-cyan-500/20 rounded px-2.5 py-1.5 flex justify-between">
                  <span className="text-zinc-400 uppercase">VELOCIDAD</span>
                  <span className="text-emerald-200 font-bold">
                    {toNum(inspectedItem.speed).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="bg-[#07111a] border border-purple-500/25 rounded-lg p-2.5 space-y-1.5">
                <div className="text-[8px] font-black text-purple-300 uppercase tracking-wider">
                  SKILLS ({inspectedSkills.length})
                </div>
                {inspectedSkills.length === 0 ? (
                  <div className="text-[8px] text-zinc-500 uppercase">
                    SIN SKILLS REGISTRADAS PARA ESTE ACTIVO
                  </div>
                ) : (
                  <div className="space-y-1">
                    {inspectedSkills.map((sk, sIdx) => (
                      <div
                        key={sIdx}
                        className="text-[8.5px] text-purple-100 bg-purple-950/40 border border-purple-500/30 rounded px-2 py-1 uppercase"
                      >
                        {sk}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setInspectedItem(null)}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-emerald-400 text-[#04080e] text-[8.5px] font-black uppercase cursor-pointer"
                >
                  CERRAR
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default InventoryView;