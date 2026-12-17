import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Swords,
  Trophy,
  RefreshCw,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Search,
  Sparkles,
  Rocket,
  Bot,
  Layers,
  Shield,
  Package,
  Wrench,
  PackageCheck,
  Zap,
  Heart,
  Gauge,
  GripHorizontal,
  X
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import {
  dominationService,
  DominationActionType,
  DominationStarTarget,
  ActiveDominationExpedition,
  PvpLeaderboardEntry,
  DominationCombatResolution,
  normalizeDominationActionType,
  isValidUuid
} from '../services/dominationService';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { CachedImage } from './CachedImage';
import { FALLBACK_HOLOGRAM_SVG } from '../hooks/useInventory';
import { normalizeStorageUrl } from '../lib/assetCache';
import { useTutorialStore } from '../store/useTutorialStore';
import { upperSafe, lowerSafe } from './MiningView';

export interface DominationViewProps {
  onBack?: () => void;
  triggerNotification?: (text: string, payload?: any) => void;
}

type AssetCategoryTab = 'FLOTA' | 'NAVES' | 'ASTROBOTS' | 'TOOLS' | 'CONSUMIBLES';
type PopupDisplayMode = 'AUTO' | 'PINNED' | 'OFF';

interface RealCategoryAsset {
  id: string;
  seed_id?: string;
  name: string;
  category: AssetCategoryTab;
  rarity: string;
  role: string;
  avatar_url: string;
  power: number;
  attack: number;
  laser_attack: number;
  plasma_attack: number;
  ion_attack: number;
  graviton_attack: number;
  health: number;
  shield: number;
  defense: number;
  speed: number;
  cargo: number;
  quantity: number;
  skills: string[];
  on_air: boolean;
  is_destroyed: boolean;
  is_available: boolean;
  raw?: any;
}

interface RealFleetRow {
  id: string;
  name: string;
  total_power_score: number;
  ship_ids: string[];
  raw?: any;
}

interface SectorDisplayCard {
  star: DominationStarTarget;
  codeLabel: string;
  titleLabel: string;
  classificationLabel: string;
  orbitNumber: number;
  defensePower: number;
  shieldsValue: number;
  metalReward: number;
  crystalReward: number;
  probabilityPct: number;
  riskPct: number;
}

interface HoveredAssetInfo {
  title: string;
  subtitle: string;
  stats: Array<{ label: string; value: string | number }>;
  skills: string[];
}

interface ParsedSkillBreakdown {
  badgeLabel: string;
  badgeTone: 'condition' | 'buff' | 'debuff' | 'status';
  affectedEffects: string[];
  numericMentions: string[];
  description: string;
}

const MAX_RESOURCE_REWARD_PER_TYPE = 100;

const isTruthyFlag = (val: any): boolean => {
  if (val === true || val === 1) return true;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    return clean === 'true' || clean === '1' || clean === 'yes';
  }
  return false;
};

const isDestroyedFlag = (val: any): boolean => {
  if (val === null || val === undefined || val === false || val === 0) return false;
  if (typeof val === 'string') {
    const clean = val.trim().toLowerCase();
    return clean !== '' && clean !== '0' && clean !== 'false' && clean !== 'null';
  }
  return Boolean(val);
};

const resolveAssetImage = (rawUrl?: string) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const clean = rawUrl.trim();
  if (!clean || clean.includes('global_hud_config') || clean.includes('undefined')) return '';
  if (clean.startsWith('http://') || clean.startsWith('https://')) return clean;
  return normalizeStorageUrl(clean);
};

const parseSkillsList = (rawSkills: any, rawReqs?: any): string[] => {
  const out: string[] = [];
  const pushFrom = (val: any) => {
    if (!val) return;
    if (Array.isArray(val)) {
      val.forEach(item => {
        if (typeof item === 'string' && item.trim()) {
          out.push(item.trim());
        } else if (item && typeof item === 'object') {
          const name = String(item.name || item.skill_name || item.skill_key || item.key || '').trim();
          const desc = String(item.description || item.effect || item.bonus || item.value || '').trim();
          const combined = name && desc && !desc.toLowerCase().includes(name.toLowerCase())
            ? `${name}: ${desc}`
            : (desc || name);
          if (combined) out.push(combined);
        }
      });
    } else if (typeof val === 'object') {
      Object.entries(val).forEach(([k, v]) => {
        const keyStr = String(k || '').trim();
        if (!keyStr) return;
        if (v !== null && v !== undefined && typeof v !== 'boolean' && String(v).trim() !== '') {
          out.push(`${keyStr} (${String(v).trim()})`);
        } else {
          out.push(keyStr);
        }
      });
    } else if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        try {
          pushFrom(JSON.parse(trimmed));
          return;
        } catch {}
      }
      trimmed.split(/\s*\|\s*|;\s*|\r?\n+/).forEach(s => {
        if (s.trim()) out.push(s.trim());
      });
    }
  };
  pushFrom(rawSkills);
  pushFrom(rawReqs);
  return Array.from(new Set(out));
};

const analyzeSkillText = (rawSkill: string): ParsedSkillBreakdown => {
  const clean = String(rawSkill || '').trim();
  const lower = clean.toLowerCase();

  const numericMatches = clean.match(/[+-]?\d+(?:[.,]\d+)?\s*%?/g) || [];
  const numericMentions = Array.from(new Set(numericMatches.map(m => m.trim())));

  const affectedEffects: string[] = [];
  const hasLeadingNumber = (pattern: RegExp) => {
    const m = clean.match(pattern);
    return m ? m[0].trim() : null;
  };

  if (/\b(graviton|gravitón)\b/i.test(lower)) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:graviton|gravitón)/i);
    affectedEffects.push(num ? `${num} Graviton Atk` : 'Graviton Atk');
  }
  if (/\b(laser|láser)\b/i.test(lower)) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:laser|láser)/i);
    affectedEffects.push(num ? `${num} Laser Atk` : 'Laser Atk');
  }
  if (/\b(plasma)\b/i.test(lower)) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:plasma)/i);
    affectedEffects.push(num ? `${num} Plasma Atk` : 'Plasma Atk');
  }
  if (/\b(ion|ionic|iónico)\b/i.test(lower)) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:ion|ionic|iónico)/i);
    affectedEffects.push(num ? `${num} Ion Atk` : 'Ion Atk');
  }
  if (/\b(attack|atk|dmg|damage|daño|ataque)\b/i.test(lower) && affectedEffects.length === 0) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:attack|atk|dmg|damage|daño|ataque)/i);
    affectedEffects.push(num ? `${num} Atk / DMG` : 'Atk / DMG');
  }
  if (/\b(cargo|shipment|hold|carga|bodega)\b/i.test(lower)) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:cargo|shipment|hold|carga|bodega)/i);
    affectedEffects.push(num ? `${num} Cargo` : 'Cargo');
  }
  if (/\b(shield|shd|escudo)\b/i.test(lower)) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:shield|shd|escudo)/i);
    affectedEffects.push(num ? `${num} Shield (SHD)` : 'Shield (SHD)');
  }
  if (/\b(defense|def|defensa)\b/i.test(lower)) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:defense|def|defensa)/i);
    affectedEffects.push(num ? `${num} Defense (DEF)` : 'Defense (DEF)');
  }
  if (/\b(health|hp|hull|salud|casco)\b/i.test(lower)) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:health|hp|hull|salud|casco)/i);
    affectedEffects.push(num ? `${num} HP` : 'HP');
  }
  if (/\b(speed|spd|velocidad)\b/i.test(lower)) {
    const num = hasLeadingNumber(/([+-]?\d+(?:[.,]\d+)?\s*%?)\s*(?:speed|spd|velocidad)/i);
    affectedEffects.push(num ? `${num} Speed (SPD)` : 'Speed (SPD)');
  }
  if (/\b(first strike|hit first|golpear primero|iniciativa)\b/i.test(lower)) {
    affectedEffects.push('Iniciativa / Golpear primero');
  }
  if (/\b(fleet|ships?|must be|only|type|command|requisito|flota|nave)\b/i.test(lower)) {
    affectedEffects.push('Composición de Flota');
  }
  if (/\b(voyage|adventure|coming soon|comming soon|próximamente)\b/i.test(lower)) {
    affectedEffects.push('Modo Voyage / Próximamente');
  }

  let badgeLabel = 'EFECTO TÁCTICO';
  let badgeTone: ParsedSkillBreakdown['badgeTone'] = 'buff';

  if (/\b(coming soon|comming soon|próximamente)\b/i.test(lower)) {
    badgeLabel = 'PRÓXIMAMENTE';
    badgeTone = 'status';
  } else if (/\b(must be|only|requires|requisito)\b/i.test(lower)) {
    badgeLabel = 'REGLA / CONDICIÓN';
    badgeTone = 'condition';
  } else if (/-\s*\d+|reduc|debuff|penal|bajar/i.test(lower)) {
    badgeLabel = 'AJUSTE / DESVENTAJA';
    badgeTone = 'debuff';
  } else if (/\+\s*\d+|boost|bonus|aument|benef/i.test(lower)) {
    badgeLabel = 'BENEFICIO';
    badgeTone = 'buff';
  }

  return {
    badgeLabel,
    badgeTone,
    affectedEffects: Array.from(new Set(affectedEffects)),
    numericMentions,
    description: clean,
  };
};

const getAssetCargo = (asset: any): number => {
  const rawCargo = Number(asset?.cargo ?? asset?.cargo_capacity ?? 0);
  if (rawCargo > 0) return rawCargo;
  const fallback = Number(asset?.power ?? asset?.attack ?? 0);
  return fallback > 0 ? fallback : 60;
};

const computeCargoResourceReward = (totalCargo: number, resourceScaleFactor = 1): number => {
  const safeCargo = Math.max(0, Number(totalCargo) || 0);
  if (safeCargo <= 0) return 0;
  const scaled = Math.round((safeCargo / 200) * MAX_RESOURCE_REWARD_PER_TYPE * resourceScaleFactor);
  return Math.min(MAX_RESOURCE_REWARD_PER_TYPE, Math.max(10, scaled));
};

const TUTORIAL_NPC_STAR_ID = 'TUT-STAR-NPC';
const TUTORIAL_NPC_STAR: DominationStarTarget = {
  star_id: TUTORIAL_NPC_STAR_ID,
  star_name: 'SECTOR SIM-ALPHA [TUTORIAL]',
  cluster: 'TUTORIAL-SIM',
  discoverer_id: 'NPC-CMD-VEX9',
  discovery_order: 0,
};

const NPC_DOMINATION_STARS: DominationStarTarget[] = [
  {
    star_id: 'NPC-DOM-01',
    star_name: 'SECTOR NPC-DOM-01 (GUARNICIÓN 3x LIGHT HUNTER)',
    cluster: 'NPC-SECTOR',
    discoverer_id: 'NPC-DOMINATION',
    discovery_order: 1,
  },
];

export const DominationView: React.FC<DominationViewProps> = ({
  onBack,
  triggerNotification
}) => {
  const { playSfx } = useAudioEngine();
  const { isActive: isTutActive, setIsDominationTutCompleted, claimTutorialExpeditionRewardOnce } = useTutorialStore();

  const [activeSubTab, setActiveSubTab] = useState<'OPERATIONS' | 'RANKINGS'>('OPERATIONS');
  const [selectedCategory, setSelectedCategory] = useState<AssetCategoryTab>('NAVES');

  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [commanderName, setCommanderName] = useState<string>('AMIJARES');
  const [stars, setStars] = useState<DominationStarTarget[]>([]);
  const [userFleets, setUserFleets] = useState<RealFleetRow[]>([]);
  const [ships, setShips] = useState<RealCategoryAsset[]>([]);
  const [astrobots, setAstrobots] = useState<RealCategoryAsset[]>([]);
  const [tools, setTools] = useState<RealCategoryAsset[]>([]);
  const [consumables, setConsumables] = useState<RealCategoryAsset[]>([]);
  const [, setActiveExpeditions] = useState<ActiveDominationExpedition[]>([]);

  const [selectedStar, setSelectedStar] = useState<DominationStarTarget | null>(NPC_DOMINATION_STARS[0]);
  const [selectedAction] = useState<DominationActionType>('ATTACK');
  const [selectedFleetId, setSelectedFleetId] = useState<string | null>(null);
  const [selectedShipIds, setSelectedShipIds] = useState<string[]>([]);
  const [selectedAstrobotIds, setSelectedAstrobotIds] = useState<string[]>([]);
  const [selectedToolIds, setSelectedToolIds] = useState<string[]>([]);
  const [selectedConsumableId, setSelectedConsumableId] = useState<string | null>(null);
  const [searchAssetQuery, setSearchAssetQuery] = useState('');

  // Modo del popup de stats: 'AUTO' (hover), 'PINNED' (click en asset y abierto hasta cerrar manualmente), 'OFF' (deshabilitado)
  const [popupMode, setPopupMode] = useState<PopupDisplayMode>('AUTO');
  const [hoveredAsset, setHoveredAsset] = useState<HoveredAssetInfo | null>(null);
  const [showHoveredSkills, setShowHoveredSkills] = useState(false);

  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartRef = useRef<{ pointerX: number; pointerY: number; originX: number; originY: number } | null>(null);

  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const lastSyncTimestampRef = useRef<number>(0);

  const [isLoading, setIsLoading] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [combatReport, setCombatReport] = useState<DominationCombatResolution | null>(null);
  const [showCombatDetails, setShowCombatDetails] = useState(false);
  const [atkAssetOffset, setAtkAssetOffset] = useState(0);
  const [defAssetOffset, setDefAssetOffset] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [, setTutorialNpcExp] = useState<ActiveDominationExpedition | null>(null);

  useEffect(() => {
    if (!isTutActive) {
      setTutorialNpcExp(null);
      setSelectedStar(prev => (prev?.star_id === TUTORIAL_NPC_STAR_ID ? NPC_DOMINATION_STARS[0] : prev));
    }
  }, [isTutActive]);

  const [leaderboard, setLeaderboard] = useState<PvpLeaderboardEntry[]>([]);
  const [isLoadingLeaderboard, setIsLoadingLeaderboard] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const leaderboardLoadedRef = useRef(false);
  const lastLeaderboardRefreshRef = useRef<number>(0);

  const handleCyclePopupMode = () => {
    playSfx(660);
    setPopupMode(prev => {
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
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setDragOffset({
      x: dragStartRef.current.originX + dx,
      y: dragStartRef.current.originY + dy,
    });
  };

  const handlePopupPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const loadCategoryFromDb = useCallback(async (
    userId: string,
    userTable: string,
    seedTable: string,
    category: AssetCategoryTab,
    fkCols: string[],
    busyIds: Set<string>
  ): Promise<RealCategoryAsset[]> => {
    try {
      const { data: userRows, error: userErr } = await supabase
        .from(userTable)
        .select('*')
        .eq('user_id', userId);

      if (userErr || !Array.isArray(userRows) || userRows.length === 0) {
        return [];
      }

      const { data: seedRows } = await supabase
        .from(seedTable)
        .select('*');

      const seedMap = new Map<string, any>();
      (seedRows || []).forEach((s: any) => {
        [s.id, s.ship_id, s.id_ship, s.astrobot_id, s.tool_id, s.consumable_id].forEach(k => {
          if (k !== undefined && k !== null && String(k).trim() !== '') {
            seedMap.set(String(k).trim(), s);
          }
        });
      });

      const items: RealCategoryAsset[] = [];
      userRows.forEach((row: any, index: number) => {
        const fallbackKey = `${category}-${index}`;
        const rawId = row?.id ?? row?.ship_id ?? row?.id_ship ?? fallbackKey;
        const rowId = String(rawId).trim() || fallbackKey;

        let fkVal: string | null = null;
        for (const col of fkCols) {
          if (row[col] !== undefined && row[col] !== null && String(row[col]).trim() !== '') {
            fkVal = String(row[col]).trim();
            break;
          }
        }
        const seed =
          (fkVal && seedMap.get(fkVal)) ||
          (row?.ship_id && seedMap.get(String(row.ship_id).trim())) ||
          (row?.id_ship && seedMap.get(String(row.id_ship).trim())) ||
          seedMap.get(rowId) ||
          {};

        const isDestroyed = isDestroyedFlag(row.id_destroyed);
        const onAir = isTruthyFlag(row.on_air);
        const rawQty = Number(row.quantity ?? row.amount ?? row.uses ?? 1);
        const qty = Number.isNaN(rawQty) || rawQty <= 0 ? 1 : rawQty;
        const isBusy = busyIds.has(rowId) || (fkVal ? busyIds.has(fkVal) : false);
        const isAvailable = !isDestroyed && !isBusy;

        const atk = Number(seed.attack ?? row.attack ?? 0);
        const las = Number(seed.laser_attack ?? seed.laserAttack ?? row.laser_attack ?? 0);
        const pls = Number(seed.plasma_attack ?? seed.plasmaAttack ?? row.plasma_attack ?? 0);
        const ion = Number(seed.ion_attack ?? seed.ionAttack ?? row.ion_attack ?? 0);
        const grv = Number(seed.graviton_attack ?? seed.gravitonAttack ?? row.graviton_attack ?? 0);
        const hp = Number(row.health ?? seed.health ?? seed.hp ?? row.hp ?? 100);
        const shd = Number(seed.shield ?? row.shield ?? 0);
        const def = Number(seed.defense ?? row.defense ?? 0);
        const spd = Number(seed.speed ?? seed.ship_speed ?? row.speed ?? 10);
        const cargo = Number(seed.cargo ?? seed.cargo_capacity ?? row.cargo ?? row.cargo_capacity ?? 0);
        const pwr = Number(seed.combat_power ?? seed.power_score ?? seed.power ?? atk ?? 0);

        const displayName =
          row.custom_name ||
          seed.ship_name ||
          seed.name_ship ||
          seed.name ||
          seed.title ||
          `${category} #${fkVal || rowId.slice(0, 6)}`;

        items.push({
          id: rowId,
          seed_id: fkVal || undefined,
          name: String(displayName),
          category,
          rarity: String(seed.rarity || 'Common'),
          role: String(seed.ship_role || seed.role || category),
          avatar_url: resolveAssetImage(seed.image_url || seed.avatar_url || seed.image || row.image_url),
          power: pwr,
          attack: atk,
          laser_attack: las,
          plasma_attack: pls,
          ion_attack: ion,
          graviton_attack: grv,
          health: hp,
          shield: shd,
          defense: def,
          speed: spd,
          cargo,
          quantity: qty,
          skills: parseSkillsList(seed.skills ?? row.skills, seed.skill_requirements ?? row.skill_requirements),
          on_air: onAir,
          is_destroyed: isDestroyed,
          is_available: isAvailable,
          raw: { ...seed, ...row },
        });
      });

      return items;
    } catch (err) {
      console.warn(`[DOMINATION] Error cargando ${category} desde ${userTable}:`, err);
      return [];
    }
  }, []);

  const syncDominationData = useCallback(async () => {
    setIsLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !isValidUuid(user.id)) {
        setIsLoading(false);
        return;
      }
      setCurrentUserId(user.id);

      const [{ data: profile }, starsData, activeExpData, clockData, fleetsRes] = await Promise.all([
        supabase.from('user_profiles').select('username').eq('id', user.id).maybeSingle(),
        dominationService.fetchDominationStars(user.id).catch(() => []),
        dominationService.fetchActiveDominationExpeditions(user.id).catch(() => []),
        dominationService.syncServerClockOffset().catch(() => null),
        supabase.from('fleets').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
      ]);

      if (profile?.username) {
        setCommanderName(upperSafe(profile.username));
      } else if (user.email) {
        setCommanderName(upperSafe(user.email.split('@')[0]));
      }

      if (clockData) {
        setServerOffsetMs(clockData.server_time_ms - Date.now());
      }

      const unresolvedExpData = activeExpData.filter(exp => {
        const expAny = exp as any;
        const phaseUpper = upperSafe(expAny.phase || exp.status);
        const isFinishedPhase = ['RESOLVED', 'CLAIMED', 'COMPLETED'].includes(phaseUpper);
        return expAny.is_claimed !== true && !isFinishedPhase;
      });

      const busyIds = new Set<string>();
      unresolvedExpData.forEach(exp => {
        const expAny = exp as any;
        if (Array.isArray(expAny.ship_ids)) {
          expAny.ship_ids.forEach((sid: any) => sid && busyIds.add(String(sid)));
        }
        if (expAny.ship_id) busyIds.add(String(expAny.ship_id));
      });

      const [shipsData, astrobotsData, toolsData, consumablesData] = await Promise.all([
        loadCategoryFromDb(user.id, 'user_ships', 'seed_ships', 'NAVES', ['ship_id', 'id_ship', 'id'], busyIds),
        loadCategoryFromDb(user.id, 'user_astrobots', 'seed_astrobots', 'ASTROBOTS', ['astrobot_id', 'id'], busyIds),
        loadCategoryFromDb(user.id, 'user_tools', 'seed_tools', 'TOOLS', ['tool_id', 'id'], busyIds),
        loadCategoryFromDb(user.id, 'user_consumibles', 'seed_consumables', 'CONSUMIBLES', ['consumable_id', 'id'], busyIds),
      ]);

      const parsedFleets: RealFleetRow[] = Array.isArray(fleetsRes.data)
        ? fleetsRes.data.map((f: any) => ({
            id: String(f.id),
            name: String(f.name || 'Flota'),
            total_power_score: Number(f.total_power_score ?? 0),
            ship_ids: Array.isArray(f.ship_ids)
              ? f.ship_ids.map(String)
              : Array.isArray(f.ships)
              ? f.ships.map((s: any) => String(typeof s === 'object' ? s?.id : s)).filter(Boolean)
              : [],
            raw: f,
          }))
        : [];

      setStars(starsData);
      setActiveExpeditions(unresolvedExpData);
      setUserFleets(parsedFleets);
      setShips(shipsData);
      setAstrobots(astrobotsData);
      setTools(toolsData);
      setConsumables(consumablesData);

      setSelectedShipIds(prev => prev.filter(id => shipsData.some(s => s.id === id && s.is_available)));
      setSelectedAstrobotIds(prev => prev.filter(id => astrobotsData.some(a => a.id === id && a.is_available)));
      setSelectedToolIds(prev => prev.filter(id => toolsData.some(t => t.id === id && t.is_available)));
      setSelectedConsumableId(prev => (prev && consumablesData.some(c => c.id === prev && c.is_available) ? prev : null));

      lastSyncTimestampRef.current = Date.now();
    } catch (err) {
      console.error('[DOMINATION] Error al sincronizar módulo PvP:', err);
    } finally {
      setIsLoading(false);
    }
  }, [loadCategoryFromDb]);

  useEffect(() => {
    syncDominationData();
  }, [syncDominationData]);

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

  const filteredStars = useMemo(() => {
    const visible = (stars || []).filter(star => {
      const starAny = star as any;
      const codeUpper = upperSafe(star.star_id);
      const nameUpper = upperSafe(star.star_name);
      const clusterUpper = upperSafe(starAny.cluster);

      if (codeUpper.startsWith('NPC-DOM-02') || codeUpper.startsWith('NPC-DOM-03') || codeUpper.startsWith('NPC-DOM-04')) {
        return false;
      }

      const isTutStar =
        codeUpper.startsWith('TUT-STAR-') ||
        clusterUpper === 'TUTORIAL-SIM' ||
        nameUpper.includes('[TUTORIAL]');

      return !isTutStar;
    });

    const existingIds = new Set(visible.map(s => upperSafe(s.star_id)));
    const ensuredNpcStars = NPC_DOMINATION_STARS.filter(npc => !existingIds.has(upperSafe(npc.star_id)));
    const combinedWithNpc = [...ensuredNpcStars, ...visible];

    return isTutActive ? [TUTORIAL_NPC_STAR, ...combinedWithNpc] : combinedWithNpc;
  }, [stars, isTutActive]);

  const allSelectableUnits = useMemo(
    () => [...ships, ...astrobots],
    [ships, astrobots]
  );

  const selectedUnitsList = useMemo(() => {
    const unitIds = new Set([...selectedShipIds, ...selectedAstrobotIds]);
    return allSelectableUnits.filter(u => unitIds.has(u.id));
  }, [allSelectableUnits, selectedShipIds, selectedAstrobotIds]);

  const selectedToolsList = useMemo(
    () => tools.filter(t => selectedToolIds.includes(t.id)),
    [tools, selectedToolIds]
  );

  const selectedConsumableObj = useMemo(
    () => (selectedConsumableId ? consumables.find(c => c.id === selectedConsumableId) || null : null),
    [consumables, selectedConsumableId]
  );

  const selectedExtrasList = useMemo(
    () => [...selectedToolsList, ...(selectedConsumableObj ? [selectedConsumableObj] : [])],
    [selectedToolsList, selectedConsumableObj]
  );

  const selectedFleetStats = useMemo(() => {
    return selectedUnitsList.reduce(
      (acc, sh) => {
        const dmg = Number(sh.attack || sh.power || 0);
        const las = Number(sh.laser_attack || 0);
        const ion = Number(sh.ion_attack || 0);
        const hp = Number(sh.health || 100);
        const shd = Number(sh.shield || 0);
        const def = Number(sh.defense || 0);
        const spd = Number(sh.speed || 10);
        const cargo = getAssetCargo(sh);
        return {
          dmg: acc.dmg + dmg,
          las: acc.las + las,
          ion: acc.ion + ion,
          hp: acc.hp + hp,
          shd: acc.shd + shd,
          def: acc.def + def,
          spd: acc.spd + spd,
          cargo: acc.cargo + cargo,
          power: acc.power + Number(sh.power || sh.attack || 100),
        };
      },
      { dmg: 0, las: 0, ion: 0, hp: 0, shd: 0, def: 0, spd: 0, cargo: 0, power: 0 }
    );
  }, [selectedUnitsList]);

  const fleetPower = selectedFleetStats.power;
  const totalFleetCargo = selectedFleetStats.cargo;

  const sectorCards = useMemo<SectorDisplayCard[]>(() => {
    return filteredStars.map((star, idx) => {
      const starAny = star as any;
      const isNpcLightHunter = upperSafe(star.star_id) === 'NPC-DOM-01';
      const isTut = upperSafe(star.star_id) === TUTORIAL_NPC_STAR_ID;

      const defensePower = isNpcLightHunter ? 330 : isTut ? 240 : 420 + idx * 90;
      const shieldsValue = selectedFleetStats.shd > 0 ? selectedFleetStats.shd : (isNpcLightHunter ? 180 : isTut ? 120 : 220 + idx * 45);
      const metalReward = computeCargoResourceReward(totalFleetCargo, 1);
      const crystalReward = computeCargoResourceReward(totalFleetCargo, 0.85);

      const effectiveAtk = fleetPower > 0 ? fleetPower : 100;
      const totalPower = Math.max(1, effectiveAtk + defensePower);
      const probabilityPct = Math.min(95, Math.max(15, Math.round((effectiveAtk / totalPower) * 100)));
      const riskPct = Math.max(5, 100 - probabilityPct);

      return {
        star,
        codeLabel: upperSafe(star.star_id).slice(0, 10),
        titleLabel: upperSafe(star.star_name || 'SISTEMA ESTELAR'),
        classificationLabel: upperSafe(starAny.cluster || (isNpcLightHunter ? '3x LIGHT HUNTER' : 'INARA')),
        orbitNumber: starAny.discovery_order ?? idx + 1,
        defensePower,
        shieldsValue,
        metalReward,
        crystalReward,
        probabilityPct,
        riskPct,
      };
    });
  }, [filteredStars, fleetPower, selectedFleetStats.shd, totalFleetCargo]);

  const activeSectorCard = useMemo<SectorDisplayCard | null>(() => {
    if (!selectedStar) return sectorCards[0] || null;
    return sectorCards.find(c => c.star.star_id === selectedStar.star_id) || sectorCards[0] || null;
  }, [sectorCards, selectedStar]);

  const buildAssetHoverInfo = (item: RealCategoryAsset): HoveredAssetInfo => ({
    title: item.name,
    subtitle: `${upperSafe(item.rarity)} • ${upperSafe(item.category)} • ${upperSafe(item.role)}`,
    stats: [
      { label: 'PWR', value: item.power },
      { label: 'DMG', value: item.attack },
      { label: 'LAS', value: item.laser_attack },
      { label: 'PLS', value: item.plasma_attack },
      { label: 'ION', value: item.ion_attack },
      { label: 'GRV', value: item.graviton_attack },
      { label: 'HP', value: item.health },
      { label: 'SHD', value: item.shield },
      { label: 'DEF', value: item.defense },
      { label: 'SPD', value: item.speed },
      { label: 'CARGO', value: `${getAssetCargo(item)} U` },
      { label: 'CANT.', value: `x${item.quantity}` },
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

  const toggleAssetByCategory = (item: RealCategoryAsset) => {
    if (!item.is_available) {
      playSfx(300);
      return;
    }
    playSfx(660);
    setActionError(null);
    handleClickAssetPopup(buildAssetHoverInfo(item));

    if (item.category === 'NAVES') {
      setSelectedShipIds(prev => (prev.includes(item.id) ? prev.filter(id => id !== item.id) : [...prev, item.id]));
    } else if (item.category === 'ASTROBOTS') {
      setSelectedAstrobotIds(prev => (prev.includes(item.id) ? prev.filter(id => id !== item.id) : [...prev, item.id]));
    } else if (item.category === 'TOOLS') {
      setSelectedToolIds(prev => (prev.includes(item.id) ? prev.filter(id => id !== item.id) : [...prev, item.id]));
    } else if (item.category === 'CONSUMIBLES') {
      setSelectedConsumableId(prev => (prev === item.id ? null : item.id));
    }
  };

  const handleSelectFleetPreset = (fleet: RealFleetRow) => {
    playSfx(660);
    setActionError(null);
    if (selectedFleetId === fleet.id) {
      setSelectedFleetId(null);
      setSelectedShipIds([]);
      return;
    }
    setSelectedFleetId(fleet.id);
    const matchingShipIds = fleet.ship_ids.filter(id =>
      ships.some(s => (s.id === id || s.seed_id === id) && s.is_available)
    );
    setSelectedShipIds(matchingShipIds);
  };

  const filteredFleets = useMemo(() => {
    if (!searchAssetQuery.trim()) return userFleets;
    const q = lowerSafe(searchAssetQuery);
    return userFleets.filter(f => lowerSafe(f.name).includes(q));
  }, [userFleets, searchAssetQuery]);

  const filteredCategoryItems = useMemo(() => {
    const source =
      selectedCategory === 'NAVES'
        ? ships
        : selectedCategory === 'ASTROBOTS'
        ? astrobots
        : selectedCategory === 'TOOLS'
        ? tools
        : consumables;

    if (!searchAssetQuery.trim()) return source;
    const q = lowerSafe(searchAssetQuery);
    return source.filter(
      item =>
        lowerSafe(item.name).includes(q) ||
        lowerSafe(item.rarity).includes(q) ||
        lowerSafe(item.role).includes(q)
    );
  }, [selectedCategory, ships, astrobots, tools, consumables, searchAssetQuery]);

  const handleLaunchDomination = async () => {
    setActionError(null);
    const card = activeSectorCard || sectorCards[0];
    const targetStar = selectedStar || card?.star;
    if (!targetStar || !card) {
      const msg = 'SELECCIONA UNA ESTRELLA OBJETIVO';
      setActionError(msg);
      if (triggerNotification) triggerNotification(`⛔ ${msg}`);
      return;
    }

    const validShipIds = selectedShipIds.filter(id =>
      ships.some(s => s.id === id && s.is_available)
    );

    if (isTutActive && targetStar.star_id === TUTORIAL_NPC_STAR_ID) {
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
      setSelectedAstrobotIds([]);
      setSelectedToolIds([]);
      setSelectedConsumableId(null);
      setSelectedFleetId(null);
      if (triggerNotification) {
        triggerNotification('⚔️ SIMULACIÓN PVP LANZADA • REVISA EXPEDITIONS IN FLIGHT');
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gd_refresh_expeditions'));
      }
      return;
    }

    if (validShipIds.length === 0) {
      const msg = 'SELECCIONA AL MENOS UNA NAVE DISPONIBLE PARA ENVIAR';
      setActionError(msg);
      if (triggerNotification) triggerNotification(`⛔ ${msg}`);
      return;
    }

    setIsLaunching(true);
    playSfx(1200);

    try {
      const normalizedAction = normalizeDominationActionType(selectedAction);
      const { data, error } = await dominationService.launchDominationExpeditionSecure(
        targetStar.star_id,
        validShipIds,
        normalizedAction,
        selectedConsumableId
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

      if (!parsedData || parsedData.success === false) {
        const exactError =
          parsedData?.error ||
          parsedData?.message ||
          parsedData?.detail ||
          'El servidor no confirmó el envío de la flota.';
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
          `⚔️ FLOTA (${validShipIds.length} NAVES) ENVIADA • REVISA EXPEDITIONS IN FLIGHT`
        );
      }

      setSelectedShipIds([]);
      setSelectedAstrobotIds([]);
      setSelectedToolIds([]);
      setSelectedConsumableId(null);
      setSelectedFleetId(null);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
        window.dispatchEvent(new CustomEvent('gd_refresh_expeditions'));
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

  const renderCombatReportModal = () => {
    if (!combatReport) return null;

    const reportAny = combatReport as any;
    const rawLoot = reportAny.loot || reportAny.resources_looted || {};
    const rawMetal = Number(reportAny.loot_metal ?? reportAny.metal_looted ?? rawLoot.metal ?? 0);
    const rawCrystal = Number(reportAny.loot_crystal ?? reportAny.crystal_looted ?? rawLoot.crystal ?? 0);

    const hasExplicitAttackerWins = typeof reportAny.attacker_wins === 'boolean';
    const isDraw = Boolean(reportAny.is_draw);
    const isVictory =
      !isDraw &&
      (hasExplicitAttackerWins
        ? reportAny.attacker_wins === true
        : Boolean(reportAny.victory || reportAny.is_victory));

    const outcomeText = isDraw ? 'EMPATE TÁCTICO' : isVictory ? 'VICTORIA TÁCTICA' : 'DERROTA TÁCTICA';
    const defenseText =
      reportAny.defense_status ||
      reportAny.star_status ||
      reportAny.control_status ||
      (isVictory ? 'Defensa enemiga vulnerada • Soberanía disputada.' : 'La defensa del sector repelió la incursión.');

    const isNoRankingPoints = reportAny.grants_ranking_points === false || reportAny.is_npc_test === true;

    const attackerShips =
      Array.isArray(reportAny.attacker_ships) && reportAny.attacker_ships.length > 0
        ? reportAny.attacker_ships
        : [{ id: 'atk-1', name: 'Flota Atacante', percentage_health: isVictory ? 92 : 20, status: isVictory ? 'OPERATIVA' : 'CRÍTICA' }];

    const defenderShips =
      Array.isArray(reportAny.defender_ships) && reportAny.defender_ships.length > 0
        ? reportAny.defender_ships
        : [
            { id: 'npc-lh-1', name: 'Light Hunter #1', percentage_health: isVictory ? 15 : 92, status: isVictory ? 'CRÍTICA' : 'OPERATIVA' },
            { id: 'npc-lh-2', name: 'Light Hunter #2', percentage_health: isVictory ? 10 : 90, status: isVictory ? 'CRÍTICA' : 'OPERATIVA' },
            { id: 'npc-lh-3', name: 'Light Hunter #3', percentage_health: isVictory ? 5 : 95, status: isVictory ? 'CRÍTICA' : 'OPERATIVA' },
          ];

    const reportCargoCapacity = attackerShips.reduce((sum: number, s: any) => sum + getAssetCargo(s), 0);
    const metal = isVictory
      ? Math.min(MAX_RESOURCE_REWARD_PER_TYPE, rawMetal > 0 ? rawMetal : computeCargoResourceReward(reportCargoCapacity, 1))
      : 0;
    const crystal = isVictory
      ? Math.min(MAX_RESOURCE_REWARD_PER_TYPE, rawCrystal > 0 ? rawCrystal : computeCargoResourceReward(reportCargoCapacity, 0.85))
      : 0;

    const getShipIntegrityPct = (ship: any, isAttackerSide: boolean) => {
      const explicitPct = ship?.percentage_health ?? ship?.hp_pct ?? ship?.integrity_pct ?? ship?.integrity;
      if (explicitPct !== undefined && explicitPct !== null && !Number.isNaN(Number(explicitPct))) {
        const num = Number(explicitPct);
        if (isAttackerSide && isVictory && num <= 0 && !ship?.is_destroyed && !ship?.destroyed) return 88;
        return Math.max(0, Math.min(100, Math.round(num)));
      }
      const rem = ship?.remaining_health ?? ship?.remaining_hp ?? ship?.current_hp ?? ship?.hp ?? ship?.health;
      const max = ship?.max_health ?? ship?.max_hp ?? ship?.total_hp ?? 100;
      if (rem !== undefined && rem !== null && !Number.isNaN(Number(rem)) && Number(max) > 0) {
        const pct = (Number(rem) / Number(max)) * 100;
        if (isAttackerSide && isVictory && pct <= 0 && !ship?.is_destroyed && !ship?.destroyed) return 88;
        return Math.max(0, Math.min(100, Math.round(pct)));
      }
      return isAttackerSide ? (isVictory ? 90 : 25) : (isVictory ? 12 : 90);
    };

    const getShipDamageValue = (ship: any, hpPct: number, isAttackerSide: boolean) => {
      const explicitDmg = ship?.hull_damage ?? ship?.hull_damage_taken ?? ship?.damage_taken ?? ship?.damage ?? ship?.dmg;
      if (explicitDmg !== undefined && explicitDmg !== null && !Number.isNaN(Number(explicitDmg)) && Number(explicitDmg) > 0) {
        return Math.round(Number(explicitDmg));
      }
      const lostPct = Math.max(0, 100 - hpPct);
      const basePool = isAttackerSide ? Number(ship?.attack ?? ship?.power ?? 120) : Number(ship?.defense ?? ship?.power ?? 100);
      return Math.round((basePool * lostPct) / 100);
    };

    const classifyShipStatus = (ship: any, hpPct: number, isAttackerSide: boolean) => {
      const explicit = upperSafe(ship?.status);
      if (ship?.is_destroyed === true || ship?.destroyed === true || explicit === 'DESTROYED' || explicit === 'DESTRUIDA') {
        return 'NEUTRALIZADA';
      }
      if (['OPERATIVA', 'DAÑADA', 'CRÍTICA', 'CRITICA', 'NEUTRALIZADA'].includes(explicit)) {
        const normalized = explicit === 'CRITICA' ? 'CRÍTICA' : explicit;
        if (isAttackerSide && isVictory && normalized === 'NEUTRALIZADA') return 'DAÑADA';
        return normalized;
      }
      if (hpPct <= 0) return isAttackerSide && isVictory ? 'DAÑADA' : 'NEUTRALIZADA';
      if (hpPct <= 25) return 'CRÍTICA';
      if (hpPct < 92) return 'DAÑADA';
      return 'OPERATIVA';
    };

    const computedAtkPower =
      Number(reportAny.atk_power ?? 0) ||
      attackerShips.reduce((acc: number, s: any) => acc + Number(s?.power ?? s?.attack ?? 150), 0);
    const computedDefPower =
      Number(reportAny.def_power ?? 0) ||
      defenderShips.reduce((acc: number, s: any) => acc + Number(s?.power ?? s?.defense ?? 110), 0);
    const atkAvgSpeed =
      Number(reportAny.atk_avg_speed ?? 0) ||
      Math.round(attackerShips.reduce((acc: number, s: any) => acc + Number(s?.speed ?? 120), 0) / Math.max(1, attackerShips.length));
    const defAvgSpeed =
      Number(reportAny.def_avg_speed ?? 0) ||
      Math.round(defenderShips.reduce((acc: number, s: any) => acc + Number(s?.speed ?? 95), 0) / Math.max(1, defenderShips.length));

    const summedAtkDamage = attackerShips.reduce((acc: number, s: any) => acc + getShipDamageValue(s, getShipIntegrityPct(s, true), true), 0);
    const summedDefDamage = defenderShips.reduce((acc: number, s: any) => acc + getShipDamageValue(s, getShipIntegrityPct(s, false), false), 0);

    const shieldAbsorbed =
      Number(reportAny.shield_absorbed ?? reportAny.shield_damage ?? 0) ||
      Math.round((summedAtkDamage + summedDefDamage) * 0.35);
    const hullDamageTotal = Number(reportAny.hull_damage ?? 0) || summedAtkDamage + summedDefDamage;

    const activeSkillsList = Array.isArray(reportAny.active_skills) ? reportAny.active_skills : [];
    const attackerName = reportAny.attacker_name || commanderName || 'Comandante Atacante';
    const defenderName = reportAny.defender_name || 'Guarnición NPC (3x Light Hunter)';

    const atkWindow = [
      attackerShips[atkAssetOffset % attackerShips.length],
      attackerShips.length > 1 ? attackerShips[(atkAssetOffset + 1) % attackerShips.length] : null,
    ].filter(Boolean);

    const defWindow = [
      defenderShips[defAssetOffset % defenderShips.length],
      defenderShips.length > 1 ? defenderShips[(defAssetOffset + 1) % defenderShips.length] : null,
    ].filter(Boolean);

    const statusBadgeClass = (st: string) => {
      if (st === 'OPERATIVA') return 'bg-emerald-950/80 border-emerald-500/60 text-emerald-300';
      if (st === 'DAÑADA') return 'bg-amber-950/80 border-amber-500/60 text-amber-300';
      if (st === 'CRÍTICA') return 'bg-orange-950/80 border-orange-500/70 text-orange-300';
      return 'bg-red-950/90 border-red-500/70 text-red-300';
    };

    const phases =
      Array.isArray(reportAny.combat_phases) && reportAny.combat_phases.length > 0
        ? reportAny.combat_phases.map((p: any, i: number) => ({
            step: `FASE 0${i + 1}`,
            title: String(p?.title || p?.phase || `FASE TÁCTICA ${i + 1}`),
            detail: String(p?.summary ?? p?.detail ?? p?.description ?? ''),
            accent:
              i === 0
                ? 'border-cyan-500/45 text-cyan-300'
                : i === 1
                ? 'border-amber-500/45 text-amber-300'
                : isVictory
                ? 'border-emerald-500/50 text-emerald-300'
                : 'border-red-500/50 text-red-300',
          }))
        : [
            {
              step: 'FASE 01',
              title: 'VELOCIDAD E INICIATIVA',
              detail: reportAny.initiative || `Velocidad de combate: Atacante ${atkAvgSpeed.toFixed(0)} vs Defensor ${defAvgSpeed.toFixed(0)}.`,
              accent: 'border-cyan-500/45 text-cyan-300',
            },
            {
              step: 'FASE 02',
              title: 'CHOQUE DE ESCUDOS Y DAÑO A CASCO',
              detail: `Escudos absorbieron ${shieldAbsorbed.toLocaleString()} de impacto • Daño al casco: ${hullDamageTotal.toLocaleString()}.`,
              accent: 'border-amber-500/45 text-amber-300',
            },
            {
              step: 'FASE 03',
              title: 'RESOLUCIÓN FINAL',
              detail: `${outcomeText} // ${String(defenseText)}`,
              accent: isVictory ? 'border-emerald-500/50 text-emerald-300' : 'border-red-500/50 text-red-300',
            },
          ];

    return (
      <div className="fixed inset-0 bg-[#02050a]/90 backdrop-blur-md z-[10000] flex items-center justify-center p-3 sm:p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
          className="w-full max-w-3xl max-h-[92vh] bg-gradient-to-b from-[#061018] via-[#040a10] to-[#020509] border border-cyan-400/50 rounded-2xl p-4 sm:p-6 text-center font-mono text-white shadow-[0_0_60px_rgba(0,242,255,0.2)] flex flex-col gap-3 overflow-hidden"
        >
          <div className="shrink-0 space-y-1 pb-1">
            <span className="text-xs tracking-[0.26em] text-zinc-400 uppercase font-bold block">
              INFORME OFICIAL DE COMBATE PVP
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto pr-1 custom-scrollbar space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-0 relative">
              <div className="hidden md:block absolute left-1/2 top-2 bottom-2 w-px bg-gradient-to-b from-cyan-500/30 via-red-500/50 to-transparent" />

              <div className="md:pr-5 flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-xl bg-[#04111a] border border-cyan-400/60 flex items-center justify-center shadow-[0_0_20px_rgba(0,242,255,0.2)]">
                  <Sparkles className="w-8 h-8 text-cyan-300" />
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 tracking-[0.2em] uppercase block">ATACANTE</span>
                  <h4 className="text-base font-black text-cyan-300 tracking-wide">{attackerName}</h4>
                </div>

                <div className="w-full border-t border-cyan-950/80 pt-2.5 space-y-1.5 text-xs">
                  <span className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase block mb-1">STATS DE FLOTA</span>
                  <div className="flex justify-between">
                    <span className="text-zinc-400 uppercase">NAVES</span>
                    <strong className="text-white font-black">{attackerShips.length}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400 uppercase">POTENCIA</span>
                    <strong className="text-white font-black">{computedAtkPower.toLocaleString()}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400 uppercase">VELOCIDAD DE COMBATE</span>
                    <strong className="text-white font-black">{atkAvgSpeed.toFixed(0)}</strong>
                  </div>
                </div>

                <div className="w-full border-t border-cyan-950/80 pt-2.5 space-y-1.5">
                  <span className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase block">
                    {isVictory ? 'RECURSOS ROBADOS' : 'RECURSOS OBTENIDOS'}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 rounded bg-[#03080e] border border-cyan-900/50">
                      <span className="text-[10px] text-zinc-400 block">METAL</span>
                      <span className="text-sm font-black text-amber-400">+{isVictory ? metal.toLocaleString() : 0}</span>
                    </div>
                    <div className="p-2 rounded bg-[#03080e] border border-cyan-900/50">
                      <span className="text-[10px] text-zinc-400 block">CRISTAL</span>
                      <span className="text-sm font-black text-purple-400">+{isVictory ? crystal.toLocaleString() : 0}</span>
                    </div>
                  </div>
                </div>

                <div className="w-full border-t border-cyan-950/80 pt-2.5 space-y-1.5">
                  <span className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase block">ASSETS USADOS</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAtkAssetOffset((o) => (o - 1 + attackerShips.length) % attackerShips.length)}
                      className="p-1.5 rounded bg-[#050d14] border border-cyan-900/60 text-cyan-300 hover:border-cyan-400 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex-1 grid grid-cols-2 gap-1.5">
                      {atkWindow.map((s: any, idx: number) => (
                        <div key={s?.id || idx} className="p-2 rounded bg-[#03080e] border border-cyan-500/40 text-left truncate">
                          <div className="text-[10.5px] font-bold text-white truncate">{s?.name || `Unidad #${idx + 1}`}</div>
                          <div className="h-[2px] w-full bg-cyan-400/80 mt-1 rounded-full" />
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setAtkAssetOffset((o) => (o + 1) % attackerShips.length)}
                      className="p-1.5 rounded bg-[#050d14] border border-cyan-900/60 text-cyan-300 hover:border-cyan-400 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="pt-1">
                  <div className={`text-xl font-black tracking-widest uppercase ${isDraw ? 'text-cyan-300' : isVictory ? 'text-amber-400' : 'text-red-400'}`}>
                    {isDraw ? 'EMPATE' : isVictory ? 'GANADOR' : 'PERDEDOR'}
                  </div>
                  {isNoRankingPoints && (
                    <span className="text-[10px] text-zinc-400 tracking-widest uppercase block">
                      SIN PUNTOS DE RANKING
                    </span>
                  )}
                </div>
              </div>

              <div className="md:pl-5 flex flex-col items-center gap-3">
                <div className="w-16 h-16 rounded-xl bg-[#140509] border border-red-400/60 flex items-center justify-center shadow-[0_0_20px_rgba(239,68,68,0.2)]">
                  <Swords className="w-8 h-8 text-red-400" />
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 tracking-[0.2em] uppercase block">DEFENSOR</span>
                  <h4 className="text-base font-black text-red-400 tracking-wide">{defenderName}</h4>
                </div>

                <div className="w-full border-t border-red-950/60 pt-2.5 space-y-1.5 text-xs">
                  <span className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase block mb-1">STATS DE FLOTA</span>
                  <div className="flex justify-between">
                    <span className="text-zinc-400 uppercase">NAVES</span>
                    <strong className="text-white font-black">{defenderShips.length}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400 uppercase">POTENCIA</span>
                    <strong className="text-white font-black">{computedDefPower.toLocaleString()}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400 uppercase">VELOCIDAD DE COMBATE</span>
                    <strong className="text-white font-black">{defAvgSpeed.toFixed(0)}</strong>
                  </div>
                </div>

                <div className="w-full border-t border-red-950/60 pt-2.5 space-y-1.5">
                  <span className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase block">RECURSOS PERDIDOS</span>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 rounded bg-[#03080e] border border-red-950/60">
                      <span className="text-[10px] text-zinc-400 block">METAL</span>
                      <span className="text-sm font-black text-amber-400">-{isVictory ? metal.toLocaleString() : 0}</span>
                    </div>
                    <div className="p-2 rounded bg-[#03080e] border border-red-950/60">
                      <span className="text-[10px] text-zinc-400 block">CRISTAL</span>
                      <span className="text-sm font-black text-purple-400">-{isVictory ? crystal.toLocaleString() : 0}</span>
                    </div>
                  </div>
                </div>

                <div className="w-full border-t border-red-950/60 pt-2.5 space-y-1.5">
                  <span className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase block">ASSETS USADOS</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDefAssetOffset((o) => (o - 1 + defenderShips.length) % defenderShips.length)}
                      className="p-1.5 rounded bg-[#050d14] border border-red-900/60 text-red-300 hover:border-red-400 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex-1 grid grid-cols-2 gap-1.5">
                      {defWindow.map((s: any, idx: number) => (
                        <div key={s?.id || idx} className="p-2 rounded bg-[#03080e] border border-red-500/40 text-left truncate">
                          <div className="text-[10.5px] font-bold text-white truncate">{s?.name || `Light Hunter #${idx + 1}`}</div>
                          <div className="h-[2px] w-full bg-red-400/80 mt-1 rounded-full" />
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDefAssetOffset((o) => (o + 1) % defenderShips.length)}
                      className="p-1.5 rounded bg-[#050d14] border border-red-900/60 text-red-300 hover:border-red-400 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="pt-1">
                  <div className={`text-xl font-black tracking-widest uppercase ${isDraw ? 'text-cyan-300' : isVictory ? 'text-red-400' : 'text-amber-400'}`}>
                    {isDraw ? 'EMPATE' : isVictory ? 'PERDEDOR' : 'GANADOR'}
                  </div>
                  {isNoRankingPoints && (
                    <span className="text-[10px] text-zinc-400 tracking-widest uppercase block">
                      SIN PUNTOS DE RANKING
                    </span>
                  )}
                </div>
              </div>
            </div>

            <AnimatePresence>
              {showCombatDetails && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden border-t border-cyan-900/60 pt-3 space-y-3 text-left"
                >
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2 rounded-lg bg-black/60 border border-cyan-950 flex justify-between">
                      <span className="text-zinc-400">ESCUDOS ABSORBIDOS</span>
                      <strong className="text-cyan-300">{shieldAbsorbed.toLocaleString()}</strong>
                    </div>
                    <div className="p-2 rounded-lg bg-black/60 border border-red-950 flex justify-between">
                      <span className="text-zinc-400">DAÑO A CASCO</span>
                      <strong className="text-amber-300">{hullDamageTotal.toLocaleString()}</strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    {[
                      { title: 'FLOTA ATACANTE', list: attackerShips, isAttackerSide: true, border: 'border-cyan-900/60' },
                      { title: 'FLOTA DEFENSORA (NPC PROTEGIDA)', list: defenderShips, isAttackerSide: false, border: 'border-red-900/60' },
                    ].map((side) => (
                      <div key={side.title} className={`p-2.5 rounded-xl bg-black/65 border ${side.border} space-y-1.5`}>
                        <span className="text-[10px] font-black text-zinc-300 uppercase block">{side.title}</span>
                        {side.list.map((s: any, idx: number) => {
                          const hpPct = getShipIntegrityPct(s, side.isAttackerSide);
                          const st = classifyShipStatus(s, hpPct, side.isAttackerSide);
                          const dmg = getShipDamageValue(s, hpPct, side.isAttackerSide);
                          return (
                            <div key={s?.id || idx} className="p-1.5 rounded bg-[#04070b] border border-zinc-800 space-y-1">
                              <div className="flex justify-between items-center gap-1">
                                <span className="font-bold text-white truncate">{s?.name || `Nave #${idx + 1}`}</span>
                                <span className={`px-1.5 py-0.5 rounded border text-[9px] font-black ${statusBadgeClass(st)}`}>{st}</span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-zinc-900 overflow-hidden">
                                <div className={`h-full ${hpPct > 60 ? 'bg-emerald-400' : hpPct > 25 ? 'bg-amber-400' : 'bg-red-500'}`} style={{ width: `${hpPct}%` }} />
                              </div>
                              <div className="flex justify-between text-[9.5px] text-zinc-400">
                                <span>INTEGRIDAD: {hpPct}%</span>
                                <span>DAÑO: {dmg.toLocaleString()}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  {activeSkillsList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {activeSkillsList.map((sk: any, idx: number) => (
                        <span key={idx} className="px-2 py-0.5 rounded bg-purple-950/60 border border-purple-500/40 text-[10px] text-purple-200 font-bold uppercase">
                          {typeof sk === 'string' ? sk : `${sk?.name || sk?.skill_key}${sk?.bonus != null ? ` (${sk.bonus})` : ''}`}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {phases.map((ph) => (
                      <div key={ph.step} className={`p-2 rounded-lg bg-black/65 border ${ph.accent.split(' ')[0]} text-[10.5px]`}>
                        <span className={`font-black uppercase block ${ph.accent.split(' ')[1]}`}>{ph.step} // {ph.title}</span>
                        <p className="text-zinc-300 uppercase">{ph.detail}</p>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="shrink-0 flex flex-col items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => { playSfx(880); setShowCombatDetails((v) => !v); }}
              className="px-8 py-2 bg-gradient-to-r from-[#00d2ff] to-[#3a7bd5] hover:brightness-110 text-[#020810] font-black text-xs tracking-[0.2em] uppercase cursor-pointer transition-all hud-chamfer-sm shadow-[0_0_20px_rgba(0,210,255,0.4)]"
            >
              {showCombatDetails ? 'OCULTAR DETALLES' : 'MÁS DETALLES'}
            </button>
            <button
              data-tutorial-id="gd-tut-domination-report-close"
              onClick={() => {
                if (isTutActive) {
                  setIsDominationTutCompleted(true);
                  void claimTutorialExpeditionRewardOnce();
                }
                setCombatReport(null);
              }}
              className="text-[11px] text-zinc-400 hover:text-white tracking-[0.25em] uppercase font-bold cursor-pointer py-1 transition-colors"
            >
              CERRAR INFORME
            </button>
          </div>
        </motion.div>
      </div>
    );
  };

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
      {/* POPUP ARRASTRABLE ("DRAG AND MOVE") DE STATS Y SKILLS */}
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
          className="fixed z-[9999] w-[27rem] max-h-[84vh] overflow-y-auto bg-[#05101a]/98 border border-cyan-400/75 rounded-lg p-3 shadow-[0_0_25px_rgba(0,242,255,0.25)] text-left"
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-cyan-500/20 cursor-grab active:cursor-grabbing">
            <div className="flex items-center gap-1.5 text-[9px] font-black text-cyan-300 uppercase">
              <GripHorizontal className="w-3.5 h-3.5 text-cyan-400" />
              <span>{popupMode === 'PINNED' ? 'FICHA FIJADA (CLICK EN ASSET) • ARRASTRAR' : 'ARRASTRAR FICHA'}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setHoveredAsset(null);
                setShowHoveredSkills(false);
              }}
              className="p-0.5 rounded text-zinc-400 hover:text-white cursor-pointer shrink-0"
              title="Cerrar ficha"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="min-w-0">
            <div className="text-xs font-black text-cyan-200 uppercase whitespace-normal break-words">
              {hoveredAsset.title}
            </div>
            <div className="text-[9.5px] text-zinc-400 uppercase whitespace-normal break-words">
              {hoveredAsset.subtitle}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 text-[10px] my-2">
            {hoveredAsset.stats.map(st => (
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
                setShowHoveredSkills(v => !v);
              }}
              className="px-2 py-0.5 rounded bg-purple-950/80 hover:bg-purple-900 border border-purple-400/60 text-[9px] font-black text-purple-200 uppercase cursor-pointer"
            >
              {showHoveredSkills ? 'OCULTAR SKILLS' : 'VER SKILLS'}
            </button>
          </div>

          {showHoveredSkills && (
            <div className="mt-2 pt-1.5 border-t border-purple-500/20 space-y-2">
              {hoveredAsset.skills.length === 0 ? (
                <span className="text-[9.5px] text-zinc-500 uppercase">SIN SKILLS REGISTRADAS</span>
              ) : (
                hoveredAsset.skills.map((sk, idx) => {
                  const info = analyzeSkillText(sk);
                  const badgeStyle =
                    info.badgeTone === 'condition'
                      ? 'bg-cyan-950/90 border-cyan-500/60 text-cyan-200'
                      : info.badgeTone === 'debuff'
                      ? 'bg-rose-950/90 border-rose-500/60 text-rose-200'
                      : info.badgeTone === 'status'
                      ? 'bg-zinc-900 border-zinc-600 text-zinc-300'
                      : 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200';

                  return (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-purple-950/65 border border-purple-500/45 space-y-1.5 text-left"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className={`px-1.5 py-0.5 rounded border text-[8.5px] font-black uppercase ${badgeStyle}`}>
                          {info.badgeLabel}
                        </span>
                        {info.numericMentions.length > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-500/50 text-[8.5px] font-black text-amber-200 uppercase">
                            VALOR: {info.numericMentions.join(' • ')}
                          </span>
                        )}
                      </div>

                      <p className="text-[9.5px] text-white uppercase whitespace-normal break-words leading-relaxed">
                        {info.description}
                      </p>

                      <div className="flex flex-wrap items-center gap-1 pt-0.5 border-t border-purple-500/25 text-[8px] uppercase">
                        <span className="text-purple-300 font-bold">AFECTA A:</span>
                        {info.affectedEffects.length === 0 ? (
                          <span className="text-zinc-300">REGLA / DESCRIPCIÓN GENERAL</span>
                        ) : (
                          info.affectedEffects.map(eff => (
                            <span
                              key={eff}
                              className="px-1.5 py-0.5 rounded bg-black/65 border border-purple-400/35 text-purple-200 font-bold"
                            >
                              {eff}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* HEADER */}
      <div className="min-h-[48px] shrink-0 bg-[#050d16] border border-cyan-500/30 rounded px-3 py-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={() => { playSfx(440); onBack(); }}
              className="w-7 h-7 rounded bg-[#040910] border border-cyan-500/25 hover:border-cyan-300 flex items-center justify-center text-cyan-300 cursor-pointer shrink-0"
              title="Volver"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <div className="text-[10px] tracking-[0.18em] text-cyan-300/80 uppercase leading-none truncate">
              COMANDO DE OPERACIONES • SECTOR 3 • DOMINACIÓN ESTELAR
            </div>
            <h1 className="text-sm sm:text-base font-black tracking-[0.12em] text-cyan-200 uppercase mt-0.5 leading-tight truncate">
              DOMINACIÓN, COMBATE PVP Y RANKINGS
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => { playSfx(660); setActiveSubTab('OPERATIONS'); }}
            className={`px-3 py-1.5 rounded text-[10px] font-black tracking-wider uppercase cursor-pointer border transition-colors ${
              activeSubTab === 'OPERATIONS'
                ? 'bg-[#082030] border-cyan-400 text-cyan-200'
                : 'bg-[#040910] border-cyan-500/25 text-zinc-400 hover:text-white'
            }`}
          >
            A OPERACIONES PVP
          </button>

          <button
            type="button"
            onClick={handleCyclePopupMode}
            title="Alternar modo de ficha: AUTO (hover), FIJADA (click en asset y abierta hasta cerrar manualmente) o OFF (deshabilitada)"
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
            onClick={handleOpenRankingsTab}
            className={`px-3 py-1.5 rounded text-[10px] font-bold tracking-wider uppercase cursor-pointer border transition-colors ${
              activeSubTab === 'RANKINGS'
                ? 'bg-amber-950/70 border-amber-400 text-amber-300'
                : 'bg-[#040910] border-cyan-500/25 text-zinc-300 hover:text-white'
            }`}
          >
            RANKINGS
          </button>

          <button
            type="button"
            onClick={() => {
              playSfx(660);
              if (activeSubTab === 'RANKINGS') {
                loadLeaderboardOnce(true);
              } else {
                syncDominationData();
              }
            }}
            disabled={isLoading || isLoadingLeaderboard}
            className="p-1.5 rounded bg-[#040910] border border-cyan-500/25 text-cyan-300 hover:border-cyan-300 cursor-pointer disabled:opacity-40"
            title="Sincronizar"
          >
            <RefreshCw className={`w-4 h-4 ${(isLoading || isLoadingLeaderboard) ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {activeSubTab === 'RANKINGS' ? (
        <div className="flex-1 min-h-0 flex flex-col bg-[#050d16] border border-amber-500/30 rounded p-3 overflow-hidden">
          <div className="flex items-center justify-between border-b border-cyan-500/20 pb-2 mb-2 shrink-0">
            <span className="text-xs font-black text-amber-300 uppercase tracking-widest flex items-center gap-1.5">
              <Trophy className="w-4 h-4" /> CLASIFICACIÓN GLOBAL PVP Y DOMINACIÓN (TOP 50)
            </span>
            <span className="text-[10px] text-zinc-400 uppercase">CARGA BAJO DEMANDA</span>
          </div>

          {leaderboardError && (
            <div className="p-2 bg-red-950/50 border border-red-500/60 rounded text-xs text-red-300 uppercase mb-2">
              {leaderboardError}
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-1.5">
            {isLoadingLeaderboard ? (
              <div className="p-8 text-center text-cyan-300 text-xs uppercase">
                SINCRONIZANDO CLASIFICACIÓN...
              </div>
            ) : leaderboard.length === 0 ? (
              <div className="p-8 text-center text-zinc-500 text-xs uppercase">
                SIN REGISTROS EN LA CLASIFICACIÓN
              </div>
            ) : (
              leaderboard.map((entry, idx) => {
                const rankNum = entry.rank || idx + 1;
                const isMe = currentUserId && entry.user_id === currentUserId;
                return (
                  <div
                    key={`${entry.user_id}-${idx}`}
                    className={`px-3 py-2 rounded border flex items-center justify-between gap-2 text-xs ${
                      isMe
                        ? 'bg-[#081c2b] border-cyan-400'
                        : 'bg-[#040910] border-cyan-500/15'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-black text-amber-300">#{rankNum}</span>
                      <div className="w-6 h-6 rounded bg-[#050d16] border border-cyan-500/25 overflow-hidden shrink-0">
                        <CachedImage
                          src={normalizeStorageUrl(entry.avatar_url || '')}
                          fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                          alt={entry.username || 'Comandante'}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="font-bold text-white uppercase truncate">{entry.username}</span>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="text-amber-300 font-black">{entry.pvp_rating.toLocaleString()} PTS</span>
                      <span className="text-emerald-400">{entry.wins}V</span>
                      <span className="text-rose-400">{entry.losses}D</span>
                      <span className="text-cyan-300">{entry.stars_dominated} ★</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2 overflow-hidden">
          {/* IZQUIERDA (3 cols): CATEGORÍAS REALES + OBJETIVO + RECOMPENSA + DESPLEGAR */}
          <div className="lg:col-span-3 h-full min-h-0 bg-[#050d16] border border-cyan-500/30 rounded p-2.5 flex flex-col justify-between gap-2 overflow-hidden">
            <div className="space-y-1.5 shrink-0">
              <div className="text-[10px] font-black tracking-[0.16em] text-cyan-300 uppercase">
                SELECCIONAR CATEGORÍA
              </div>

              <div className="space-y-1">
                {(
                  [
                    { id: 'FLOTA', label: 'FLOTA', icon: Layers },
                    { id: 'NAVES', label: 'NAVES', icon: Rocket },
                    { id: 'ASTROBOTS', label: 'ASTROBOTS', icon: Bot },
                    { id: 'TOOLS', label: 'TOOLS', icon: Wrench },
                    { id: 'CONSUMIBLES', label: 'CONSUMIBLES', icon: PackageCheck },
                  ] as const
                ).map(cat => {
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
                      className={`w-full rounded border px-2.5 py-1.5 flex items-center gap-2 text-[10px] font-black uppercase cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#082234] border-cyan-400 text-cyan-200'
                          : 'bg-[#040910] border-cyan-500/15 text-zinc-300 hover:border-cyan-400/40'
                      }`}
                    >
                      <IconComp className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                      <span className="truncate">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selector de objetivo estelar */}
            <div className="flex-1 min-h-0 flex flex-col gap-1 overflow-hidden">
              <span className="text-[9.5px] font-black tracking-[0.14em] text-cyan-300/85 uppercase shrink-0">
                OBJETIVO ({sectorCards.length})
              </span>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5 custom-scrollbar">
                {sectorCards.map(card => {
                  const isPicked = activeSectorCard?.star.star_id === card.star.star_id;
                  return (
                    <button
                      key={card.star.star_id}
                      type="button"
                      data-tutorial-id={isTutActive && card.star.star_id === TUTORIAL_NPC_STAR_ID ? 'gd-tut-domination-npc-star' : undefined}
                      onClick={() => {
                        playSfx(660);
                        setSelectedStar(card.star);
                      }}
                      className={`w-full rounded border px-2 py-1.5 text-left cursor-pointer transition-colors ${
                        isPicked
                          ? 'bg-[#082234] border-cyan-400 text-white'
                          : 'bg-[#040910] border-cyan-500/15 text-zinc-300 hover:border-cyan-400/40'
                      }`}
                    >
                      <div className="text-[10px] font-black truncate">{card.titleLabel}</div>
                      <div className="flex justify-between text-[8.5px] text-zinc-400 mt-0.5">
                        <span>DEF: {card.defensePower}</span>
                        <span className="text-emerald-300">PROB: {card.probabilityPct}%</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recompensa por carga (máx 100) y botón de despliegue */}
            <div className="shrink-0 space-y-1.5 border-t border-cyan-500/20 pt-2">
              <div className="bg-[#040910] border border-cyan-500/15 rounded p-2 space-y-1 text-[10px]">
                <div className="text-[8.5px] font-black tracking-[0.14em] text-cyan-300/80 uppercase">
                  RECOMPENSA (CARGA: {totalFleetCargo.toLocaleString()})
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Metal (máx 100):</span>
                  <strong className="text-amber-300">
                    +{activeSectorCard?.metalReward ?? computeCargoResourceReward(totalFleetCargo, 1)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Cristal (máx 100):</span>
                  <strong className="text-purple-300">
                    +{activeSectorCard?.crystalReward ?? computeCargoResourceReward(totalFleetCargo, 0.85)}
                  </strong>
                </div>
              </div>

              {actionError && (
                <div className="px-2 py-1 bg-red-950/70 border border-red-500/70 rounded flex items-center gap-1 text-[9px] text-red-200 uppercase">
                  <AlertTriangle className="w-3 h-3 text-red-400 shrink-0" />
                  <span className="truncate">{actionError}</span>
                </div>
              )}

              <button
                type="button"
                data-tutorial-id="gd-tut-domination-launch"
                disabled={isLaunching}
                onClick={handleLaunchDomination}
                className="w-full py-2.5 rounded bg-gradient-to-r from-teal-400 to-sky-500 hover:brightness-110 disabled:opacity-50 text-[#04080e] font-black text-[10.5px] tracking-[0.16em] uppercase cursor-pointer transition-all"
              >
                {isLaunching
                  ? 'DESPLEGANDO...'
                  : `DESPLEGAR COMBATE (${selectedShipIds.length})`}
              </button>
            </div>
          </div>

          {/* DERECHA (9 cols): DISPONIBLES + ACTIVOS SELECCIONADOS + STATS TOTALES */}
          <div className="lg:col-span-9 h-full min-h-0 flex flex-col gap-2 pr-10 sm:pr-12 overflow-hidden">
            {/* PANEL SUPERIOR: DISPONIBLES POR CATEGORÍA */}
            <div className="h-[52%] min-h-[165px] bg-[#050d16] border border-cyan-500/30 rounded p-2.5 flex flex-col gap-2 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black tracking-[0.14em] text-cyan-300 uppercase">
                    DISPONIBLES: {selectedCategory} ({currentCategoryCount})
                  </span>
                  <span className="text-[9.5px] text-zinc-400 uppercase hidden sm:inline">
                    • PODER: <strong className="text-cyan-200">{fleetPower.toLocaleString()}</strong>
                  </span>
                </div>

                <div className="relative w-44 sm:w-56">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchAssetQuery}
                    onChange={(e) => setSearchAssetQuery(e.target.value)}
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
                      {filteredFleets.map(fleet => {
                        const isPicked = selectedFleetId === fleet.id;
                        return (
                          <button
                            key={fleet.id}
                            type="button"
                            onClick={() => handleSelectFleetPreset(fleet)}
                            className={`rounded border px-3 py-2 flex flex-col justify-between gap-1 text-left cursor-pointer transition-all ${
                              isPicked
                                ? 'bg-[#082234] border-cyan-400 shadow-[inset_0_0_10px_rgba(0,242,255,0.18)]'
                                : 'bg-[#040910] border-cyan-500/15 hover:border-cyan-400/45'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-black text-white uppercase truncate">
                                {fleet.name}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#071521] border border-cyan-500/25 text-[8.5px] font-black text-cyan-200 shrink-0">
                                {fleet.ship_ids.length} NAVES
                              </span>
                            </div>
                            <span className="text-[9px] text-cyan-300 font-bold uppercase">
                              PODER: {fleet.total_power_score.toLocaleString()} POW
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )
                ) : filteredCategoryItems.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-[10.5px] text-zinc-500 uppercase">
                    NO HAY ACTIVOS EN {selectedCategory}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2">
                    {filteredCategoryItems.map(item => {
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
                          disabled={!item.is_available}
                          onMouseEnter={() => handleHoverAsset(buildAssetHoverInfo(item))}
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
                              <div className="text-[8.5px] text-zinc-400 uppercase truncate flex items-center gap-1">
                                <span>{upperSafe(item.rarity)}</span>
                                {item.power > 0 && (
                                  <>
                                    <span>•</span>
                                    <span className="text-cyan-300 font-bold flex items-center gap-0.5">
                                      <Layers className="w-2.5 h-2.5" /> {item.power}
                                    </span>
                                  </>
                                )}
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
                            {isPicked ? '✓' : `x${item.quantity}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* PANEL INFERIOR: ACTIVOS SELECCIONADOS + STATS TOTALES DE LA FLOTA */}
            <div className="flex-1 min-h-[165px] bg-[#050d16] border border-cyan-500/30 rounded p-2.5 flex flex-col gap-2 overflow-hidden">
              <div className="flex items-center justify-between text-[10.5px] font-black tracking-[0.14em] uppercase leading-none shrink-0">
                <span className="text-cyan-300">
                  ACTIVOS SELECCIONADOS PARA DESPLIEGUE (
                  {selectedUnitsList.length + selectedExtrasList.length})
                </span>
                <span className="text-[9.5px] text-zinc-400">
                  SEGUIMIENTO EN EXPEDITIONS IN FLIGHT
                </span>
              </div>

              <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 gap-2 overflow-hidden">
                {/* CUADROS / TARJETAS DE UNIDADES SELECCIONADAS (8 cols) */}
                <div className="md:col-span-8 bg-[#040910] border border-cyan-500/20 rounded p-2 flex flex-col overflow-hidden">
                  <span className="text-[9.5px] font-black text-cyan-300/90 uppercase mb-1.5 shrink-0">
                    UNIDADES SELECCIONADAS ({selectedUnitsList.length})
                  </span>
                  <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 custom-scrollbar">
                    {selectedUnitsList.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-[10px] text-zinc-500 uppercase">
                        SIN UNIDADES SELECCIONADAS
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                        {selectedUnitsList.map(unit => (
                          <div
                            key={unit.id}
                            onMouseEnter={() => handleHoverAsset(buildAssetHoverInfo(unit))}
                            onClick={() => handleClickAssetPopup(buildAssetHoverInfo(unit))}
                            className="rounded border border-cyan-400/50 bg-[#071826] p-2 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-8 h-8 rounded bg-[#040910] border border-cyan-500/30 overflow-hidden shrink-0 flex items-center justify-center">
                                <CachedImage
                                  src={unit.avatar_url}
                                  fallbackSrc={FALLBACK_HOLOGRAM_SVG}
                                  alt={unit.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="text-[10.5px] font-black text-white truncate">
                                  {unit.name}
                                </div>
                                <div className="text-[8.5px] text-cyan-200/80 uppercase truncate flex items-center gap-1.5 mt-0.5">
                                  <span className="flex items-center gap-0.5">
                                    <Layers className="w-2.5 h-2.5 text-cyan-300" /> {unit.power}
                                  </span>
                                  <span className="flex items-center gap-0.5">
                                    <Shield className="w-2.5 h-2.5 text-sky-300" /> {unit.shield}
                                  </span>
                                  <span className="flex items-center gap-0.5 text-amber-300">
                                    <Package className="w-2.5 h-2.5" /> {getAssetCargo(unit)}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleAssetByCategory(unit);
                              }}
                              className="p-1 rounded bg-[#040910] border border-cyan-500/25 hover:border-rose-400 text-zinc-300 hover:text-rose-300 cursor-pointer shrink-0"
                              title="Quitar unidad"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* TOOLS & CONSUMIBLES SELECCIONADOS (4 cols) */}
                <div className="md:col-span-4 bg-[#040910] border border-amber-500/20 rounded p-2 flex flex-col overflow-hidden">
                  <span className="text-[9.5px] font-black text-amber-300/90 uppercase mb-1.5 shrink-0">
                    TOOLS &amp; CONSUMIBLES ({selectedExtrasList.length})
                  </span>
                  <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5 custom-scrollbar">
                    {selectedExtrasList.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-[10px] text-zinc-500 uppercase text-center">
                        SIN TOOLS NI CONSUMIBLES
                      </div>
                    ) : (
                      selectedExtrasList.map(ext => (
                        <div
                          key={ext.id}
                          onMouseEnter={() => handleHoverAsset(buildAssetHoverInfo(ext))}
                          onClick={() => handleClickAssetPopup(buildAssetHoverInfo(ext))}
                          className="w-full rounded border border-amber-400/60 bg-[#171105] p-2 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-[10.5px] font-black text-amber-200 truncate">
                              {ext.name}
                            </div>
                            <div className="text-[8.5px] text-amber-300/75 uppercase">
                              {ext.category} • x{ext.quantity}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleAssetByCategory(ext);
                            }}
                            className="p-1 rounded bg-[#040910] border border-amber-500/30 hover:border-rose-400 text-amber-200 hover:text-rose-300 cursor-pointer shrink-0"
                            title="Quitar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* FRANJA DE STATS TOTALES DE LA FLOTA SELECCIONADA */}
              <div className="shrink-0 bg-[#040910] border border-cyan-500/25 rounded px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[9.5px] font-black uppercase">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-rose-950/70 border border-rose-500/40 text-rose-300">
                    OFENSIVA
                  </span>
                  <span className="text-zinc-300 flex items-center gap-0.5">
                    <Swords className="w-3 h-3 text-zinc-400" /> {selectedFleetStats.dmg} <span className="text-zinc-500">DMG</span>
                  </span>
                  <span className="text-amber-300 flex items-center gap-0.5">
                    <Zap className="w-3 h-3 text-amber-400" /> {selectedFleetStats.las} <span className="text-zinc-500">LAS</span>
                  </span>
                  <span className="text-sky-300">
                    ◆ {selectedFleetStats.ion} <span className="text-zinc-500">ION</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-1.5 py-0.5 rounded bg-cyan-950/70 border border-cyan-500/40 text-cyan-300">
                    DEFENSIVO
                  </span>
                  <span className="text-emerald-300 flex items-center gap-0.5">
                    <Heart className="w-3 h-3 text-emerald-400" /> {selectedFleetStats.hp} <span className="text-zinc-500">HP</span>
                  </span>
                  <span className="text-purple-300 flex items-center gap-0.5">
                    <Shield className="w-3 h-3 text-purple-400" /> {selectedFleetStats.shd} <span className="text-zinc-500">SHD</span>
                  </span>
                  <span className="text-cyan-200">
                    {selectedFleetStats.def} <span className="text-zinc-500">DEF</span>
                  </span>
                  <span className="text-amber-300 flex items-center gap-0.5">
                    <Gauge className="w-3 h-3 text-amber-400" /> {selectedFleetStats.spd} <span className="text-zinc-500">SPD</span>
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-500/40 text-amber-300">
                    LOGÍSTICA
                  </span>
                  <span className="text-amber-200 flex items-center gap-0.5">
                    <Package className="w-3 h-3 text-amber-400" /> {selectedFleetStats.cargo} <span className="text-zinc-500">U</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>{renderCombatReportModal()}</AnimatePresence>
    </div>
  );
};

export default DominationView;