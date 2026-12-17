import { supabase } from '../lib/supabase';
import { isDevPreviewEnabled } from '../lib/devPreview';
import { miningService, MiningHeartbeatResult } from './miningService';

export type DominationActionType = 'CLAIM' | 'ATTACK' | 'REINFORCE';

export interface DominationStarTarget {
  star_id: string;
  discoverer_id?: string | null;
  user_id?: string | null;
  star_name?: string;
  sector_coordinates?: any;
  cluster?: string;
  discovery_order?: number;
  created_at?: string;
}

export interface DominationShipAsset {
  id: string;
  seed_id: string;
  name: string;
  rarity: string;
  role: string;
  avatar_url: string;
  power: number;
  attack: number;
  defense: number;
  shield: number;
  health: number;
  max_health: number;
  percentage_health: number;
  on_air: boolean;
  id_destroyed: any;
  is_busy: boolean;
  is_available: boolean;
}

export interface UserQmpAsset {
  id: string;
  user_id?: string;
  id_user?: number | string | null;
  id_qmp: number | string;
  uses: number;
  on_air?: boolean;
  name: string;
}

export interface ActiveDominationExpedition {
  id: string;
  user_id: string;
  fleet_name?: string;
  sector_name: string;
  galaxy_cluster?: string;
  status: string;
  expedition_mode?: string;
  departure_time?: string;
  launch_time?: string;
  started_at?: string;
  estimated_return_time: string;
  duration_hours?: number;
  risk_factor?: number;
  fleet_composition?: any;
  rewards_claimed?: boolean;
  progress_percentage?: number;
  ship_id?: string;
  tool_id?: string;
  equipped_assets?: any[];
  expedition_snapshot?: any;
  reward_details?: any;
  is_claimed?: boolean;
  // Columnas reales de domination_expeditions
  phase?: string;
  target_star_id?: string;
  target_star_name?: string;
  action_type?: string;
  travel_ends_at?: string;
  domination_ends_at?: string;
  return_ends_at?: string;
  qmp_consumed?: boolean;
  loot_metal?: number;
  loot_crystal?: number;
  captured_ships?: any[];
  ship_ids?: string[];
  created_at?: string;
}

export interface PvpLeaderboardEntry {
  rank?: number;
  user_id: string;
  username?: string;
  avatar_url?: string | null;
  pvp_rating: number;
  wins: number;
  losses: number;
  stars_dominated: number;
  power_score?: number;
}

export interface DominationCombatResolution {
  success?: boolean;
  winner?: string;
  outcome?: string;
  victory?: boolean;
  is_victory?: boolean;
  attacker_wins?: boolean;
  action_type?: string;
  star_name?: string;
  star_id?: string;
  defense_status?: string;
  star_status?: string;
  control_status?: string;
  loot?: Record<string, number>;
  resources_looted?: Record<string, number>;
  loot_metal?: number;
  loot_crystal?: number;
  metal_looted?: number;
  crystal_looted?: number;
  deuterium_looted?: number;
  dark_matter_looted?: number;
  captured_ships?: any[];
  ships_captured?: any[];
  qmp_consumed?: boolean;
  losses?: any[];
  ships_destroyed?: number;
  rating_delta?: number;
  atk_power?: number;
  def_power?: number;
  atk_avg_speed?: number;
  def_avg_speed?: number;
  shield_absorbed?: number;
  hull_damage?: number;
  attacker_ships?: Array<{
    id?: string;
    name?: string;
    health?: number;
    remaining_health?: number;
    max_health?: number;
    percentage_health?: number;
    damage_taken?: number;
    hull_damage?: number;
    shield?: number;
    remaining_shield?: number;
    status?: string;
  }>;
  defender_ships?: Array<{
    id?: string;
    name?: string;
    health?: number;
    remaining_health?: number;
    max_health?: number;
    percentage_health?: number;
    damage_taken?: number;
    hull_damage?: number;
    shield?: number;
    remaining_shield?: number;
    status?: string;
  }>;
  active_skills?: Array<{
    skill_key?: string;
    name?: string;
    source?: string;
    bonus?: string | number;
    timing?: string;
    description?: string;
  } | string>;
  battle_log?: any[];
  combat_phases?: Array<{
    phase?: string;
    title?: string;
    detail?: string;
    description?: string;
    summary?: string;
  }>;
  initiative?: string;
  shield_damage?: number;
  is_npc_test?: boolean;
  grants_ranking_points?: boolean;
  attacker_name?: string;
  defender_name?: string;
  is_draw?: boolean;
  message?: string;
  error?: string;
}

const DOMINATION_STARS_COLS =
  'star_id, discoverer_id, star_name, sector_coordinates, cluster, discovery_order';

const USER_SHIPS_DOMINATION_COLS =
  'id, user_id, ship_id, id_ship, on_air, id_destroyed, current_level';

const USER_SHIPS_MINIMAL_COLS = 'id, user_id, id_ship, on_air';

const USER_QMPS_COLS = 'id, user_id, id_qmp, uses';

const DOMINATION_EXPEDITIONS_COLS =
  'id, user_id, target_star_id, target_star_name, action_type, phase, travel_ends_at, domination_ends_at, return_ends_at, qmp_consumed, loot_metal, loot_crystal, captured_ships, is_claimed, ship_ids, created_at';

const ACTIVE_EXPEDITIONS_HUD_COLS =
  'id, user_id, fleet_name, sector_name, status, launch_time, estimated_return_time, fleet_composition, is_claimed';

const ACTIVE_EXPEDITIONS_MINIMAL_COLS =
  'id, user_id, fleet_name, sector_name, status, estimated_return_time';

let shipsColFallbackActive = false;
let expColFallbackActive = false;
let dominationTableUnavailable = false;
let clockRpcUnavailable = false;
let lastClockSyncAttemptMs = 0;
let cachedClockOffsetMs = 0;

export const isValidUuid = (val?: string | null): boolean => {
  if (!val || typeof val !== 'string') return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val.trim());
};

/**
 * Normaliza acciones de UI hacia los valores aceptados por la RPC de servidor:
 * 'CLAIM' | 'ATTACK' | 'REINFORCE'
 */
export const normalizeDominationActionType = (action: string): DominationActionType => {
  const upper = String(action || 'ATTACK').trim().toUpperCase();
  if (upper === 'CLAIM' || upper === 'CONQUER' || upper === 'CAPTURE') {
    return 'CLAIM';
  }
  if (upper === 'REINFORCE' || upper === 'DEFEND' || upper === 'DEFENSE') {
    return 'REINFORCE';
  }
  if (upper === 'RAID' || upper === 'ATTACK') {
    return 'ATTACK';
  }
  return 'ATTACK';
};

/**
 * Determina si una fila de active_expeditions pertenece a Dominación/PvP
 */
export const isDominationExpeditionRow = (exp: any): boolean => {
  if (!exp) return false;
  const mode = String(exp.expedition_mode || exp.type || '').toUpperCase();
  const cluster = String(exp.galaxy_cluster || '').toUpperCase();
  const fleet = String(exp.fleet_name || '').toUpperCase();
  let snapMode = '';
  try {
    const rawMeta = exp.fleet_composition ?? exp.expedition_snapshot;
    const snap = typeof rawMeta === 'string' ? JSON.parse(rawMeta) : rawMeta;
    snapMode = String(snap?.expedition_mode || snap?.mode || snap?.action_type || snap?.p_action_type || '').toUpperCase();
  } catch {
    snapMode = '';
  }

  return (
    mode === 'DOMINATION' ||
    mode === 'PVP' ||
    cluster === 'DOMINATION' ||
    fleet.includes('DOMINAT') ||
    fleet.includes('PVP') ||
    ['CLAIM', 'ATTACK', 'REINFORCE', 'DOMINATION'].includes(snapMode)
  );
};

export const dominationService = {
  /**
   * Estrellas descubiertas disponibles para operaciones de Dominación / PvP (sin SELECT *)
   */
  async fetchDominationStars(userId: string): Promise<DominationStarTarget[]> {
    if (isDevPreviewEnabled()) {
      return [];
    }
    if (!isValidUuid(userId)) return [];

    try {
      const { data, error } = await supabase
        .from('user_discovered_stars')
        .select(DOMINATION_STARS_COLS)
        .limit(100);

      if (!error && Array.isArray(data)) {
        return [...data].sort(
          (a: any, b: any) => Number(a?.discovery_order ?? 999999) - Number(b?.discovery_order ?? 999999)
        ) as DominationStarTarget[];
      }

      // Fallback de una sola pasada si falta alguna columna opcional
      const { data: fallbackData } = await supabase
        .from('user_discovered_stars')
        .select('star_id, discoverer_id, star_name, cluster')
        .limit(100);

      return (fallbackData as DominationStarTarget[]) || [];
    } catch (err) {
      console.warn('[DOMINATION] Error al consultar user_discovered_stars:', err);
      return [];
    }
  },

  /**
   * Naves del usuario con proyección explícita (sin SELECT *, sin join implícito)
   * Filtra on_air !== true y sin id_destroyed.
   */
  async fetchAvailableShips(
    userId: string,
    busyShipIds: Set<string> = new Set()
  ): Promise<DominationShipAsset[]> {
    if (!isValidUuid(userId)) return [];

    let rawShips: any[] = [];
    try {
      if (!shipsColFallbackActive) {
        const { data, error } = await supabase
          .from('user_ships')
          .select(USER_SHIPS_DOMINATION_COLS)
          .eq('user_id', userId);

        if (!error && Array.isArray(data)) {
          rawShips = data;
        } else {
          shipsColFallbackActive = true;
          const { data: fallbackData } = await supabase
            .from('user_ships')
            .select(USER_SHIPS_MINIMAL_COLS)
            .eq('user_id', userId);
          rawShips = fallbackData || [];
        }
      } else {
        const { data: fallbackData } = await supabase
          .from('user_ships')
          .select(USER_SHIPS_MINIMAL_COLS)
          .eq('user_id', userId);
        rawShips = fallbackData || [];
      }
    } catch (err) {
      console.warn('[DOMINATION] Error al consultar user_ships:', err);
      return [];
    }

    const seedShipsMap = await miningService.getOrFetchSeedShips().catch(() => new Map());
    const result: DominationShipAsset[] = [];

    rawShips.forEach((row: any) => {
      if (row?.id == null || String(row.id).trim() === '') return;

      const idStr = String(row.id).trim();
      const fk = String(row.ship_id || row.id_ship || row.id || '');
      const seed = seedShipsMap.get(fk) || seedShipsMap.get(idStr) || {};

      const isDestroyed = Boolean(row.id_destroyed);
      const onAir = row.on_air === true || row.on_air === 1 || String(row.on_air).toLowerCase() === 'true';
      if (isDestroyed) {
        return;
      }

      const isBusy = busyShipIds.has(idStr) || onAir;
      const isAvailable = !isBusy && !isDestroyed && !onAir;

      const maxHp = Number(seed.health ?? 100) || 100;
      const currentHp = Number(row.health ?? maxHp);
      const hpPercent = Math.max(0, Math.min(100, (currentHp / maxHp) * 100));

      const shipName =
        seed.ship_name ||
        seed.name ||
        `Nave #${row.ship_id || row.id_ship || row.id}`;

      const rawImg = seed.image_url || seed.avatar_url || '';

      result.push({
        id: idStr,
        seed_id: fk,
        name: String(shipName),
        rarity: String(seed.rarity || 'Common'),
        role: String(seed.ship_role || seed.role || 'Combate Táctico'),
        avatar_url: String(rawImg),
        power: Number(seed.combat_power || seed.power_score || seed.attack || 100),
        attack: Number(seed.attack ?? 0),
        defense: Number(seed.defense ?? 0),
        shield: Number(seed.shield ?? 0),
        health: currentHp,
        max_health: maxHp,
        percentage_health: hpPercent,
        on_air: onAir,
        id_destroyed: row.id_destroyed ?? null,
        is_busy: isBusy,
        is_available: isAvailable
      });
    });

    return result;
  },

  /**
   * Módulos QMP del usuario (proyección mínima verificada sin SELECT *)
   */
  async fetchUserQmps(userId: string): Promise<UserQmpAsset[]> {
    if (!isValidUuid(userId)) return [];

    try {
      const { data, error } = await supabase
        .from('user_qmps')
        .select(USER_QMPS_COLS)
        .eq('user_id', userId);

      if (error || !Array.isArray(data)) {
        return [];
      }

      return data
        .filter((r: any) => r?.id != null && Number(r.uses ?? 1) > 0)
        .map((r: any) => {
          const code = r.id_qmp ?? 1;
          return {
            id: String(r.id),
            user_id: r.user_id,
            id_qmp: code,
            uses: Number(r.uses ?? 1),
            name: `Módulo QMP #${code}`
          };
        });
    } catch (err) {
      console.warn('[DOMINATION] Error al consultar user_qmps:', err);
      return [];
    }
  },

  /**
   * Expediciones activas de Dominación/PvP usando las columnas reales de domination_expeditions (con fallback seguro a active_expeditions)
   */
  async fetchActiveDominationExpeditions(userId: string): Promise<ActiveDominationExpedition[]> {
    if (!isValidUuid(userId)) return [];
    try {
      if (!dominationTableUnavailable) {
        const { data: domRows, error: domErr } = await supabase
          .from('domination_expeditions')
          .select(DOMINATION_EXPEDITIONS_COLS)
          .eq('user_id', userId)
          .eq('is_claimed', false)
          .limit(50);

        if (!domErr && Array.isArray(domRows)) {
          return [...domRows]
            .sort((a: any, b: any) => {
              const ta = new Date(a?.created_at || a?.travel_ends_at || a?.return_ends_at || 0).getTime();
              const tb = new Date(b?.created_at || b?.travel_ends_at || b?.return_ends_at || 0).getTime();
              return tb - ta;
            })
            .map((r: any): ActiveDominationExpedition => {
              const normalizedPhase = String(r.phase || r.status || 'IN_PROGRESS');
              const normalizedStarName = String(r.target_star_name || r.sector_name || r.target_star_id || 'SECTOR');
              const normalizedEndTime = String(
                r.return_ends_at || r.domination_ends_at || r.travel_ends_at || r.estimated_return_time || new Date().toISOString()
              );
              return {
                ...r,
                id: String(r.id),
                user_id: String(r.user_id || userId),
                sector_name: normalizedStarName,
                status: normalizedPhase,
                phase: normalizedPhase,
                target_star_name: normalizedStarName,
                estimated_return_time: normalizedEndTime,
                qmp_consumed: Boolean(r.qmp_consumed),
                loot_metal: Number(r.loot_metal ?? 0),
                loot_crystal: Number(r.loot_crystal ?? 0),
                captured_ships: Array.isArray(r.captured_ships) ? r.captured_ships : [],
                is_claimed: Boolean(r.is_claimed),
                ship_ids: Array.isArray(r.ship_ids) ? r.ship_ids.map(String) : [],
              };
            });
        }

        const errMsg = String(domErr?.message || '').toLowerCase();
        if (errMsg.includes('does not exist') || errMsg.includes('could not find') || domErr?.code === '42P01') {
          dominationTableUnavailable = true;
        }
      }

      let rows: any[] = [];
      if (!expColFallbackActive) {
        const { data, error } = await supabase
          .from('active_expeditions')
          .select(ACTIVE_EXPEDITIONS_HUD_COLS)
          .eq('user_id', userId)
          .neq('status', 'CLAIMED');

        if (!error && Array.isArray(data)) {
          rows = data;
        } else {
          expColFallbackActive = true;
          const { data: coreData } = await supabase
            .from('active_expeditions')
            .select(ACTIVE_EXPEDITIONS_MINIMAL_COLS)
            .eq('user_id', userId)
            .neq('status', 'CLAIMED');
          rows = coreData || [];
        }
      } else {
        const { data: coreData } = await supabase
          .from('active_expeditions')
          .select(ACTIVE_EXPEDITIONS_MINIMAL_COLS)
          .eq('user_id', userId)
          .neq('status', 'CLAIMED');
        rows = coreData || [];
      }

      return [...rows]
        .sort((a: any, b: any) => {
          const ta = new Date(a?.departure_time || a?.launch_time || a?.estimated_return_time || 0).getTime();
          const tb = new Date(b?.departure_time || b?.launch_time || b?.estimated_return_time || 0).getTime();
          return tb - ta;
        })
        .filter(isDominationExpeditionRow)
        .map((r: any) => ({
          ...r,
          sector_name: String(r.target_star_name || r.sector_name || 'SECTOR'),
          estimated_return_time: String(
            r.return_ends_at || r.domination_ends_at || r.travel_ends_at || r.estimated_return_time || new Date().toISOString()
          ),
          status: String(r.phase || r.status || 'IN_PROGRESS'),
        })) as ActiveDominationExpedition[];
    } catch (err) {
      console.warn('[DOMINATION] Error en fetchActiveDominationExpeditions:', err);
      return [];
    }
  },

  /**
   * Sincronización opcional de reloj de servidor (desacoplada de user_profiles.updated_at).
   * Cachea indisponibilidad en memoria si la RPC opcional no existe (400/404) y cae limpiamente a Date.now().
   */
  async syncServerClockOffset(): Promise<MiningHeartbeatResult> {
    const nowMs = Date.now();
    if (clockRpcUnavailable || nowMs - lastClockSyncAttemptMs < 60000) {
      const serverMs = nowMs + cachedClockOffsetMs;
      return {
        active_players_15m: 1,
        server_time: new Date(serverMs).toISOString(),
        server_time_ms: serverMs
      };
    }

    lastClockSyncAttemptMs = nowMs;
    try {
      const { data, error } = await supabase.rpc('heartbeat_active_player');
      if (error || data === null || data === undefined) {
        clockRpcUnavailable = true;
        return {
          active_players_15m: 1,
          server_time: new Date(nowMs).toISOString(),
          server_time_ms: nowMs
        };
      }

      const count = typeof data === 'number'
        ? data
        : (data.active_players_15m ?? data.active_players ?? 1);
      const serverTime = typeof data === 'object' && data.server_time
        ? data.server_time
        : new Date(nowMs).toISOString();
      const parsedMs = new Date(serverTime).getTime();
      const validServerMs = isNaN(parsedMs) ? nowMs : parsedMs;
      cachedClockOffsetMs = validServerMs - nowMs;

      return {
        active_players_15m: Number(count) || 1,
        server_time: new Date(validServerMs).toISOString(),
        server_time_ms: validServerMs
      };
    } catch {
      clockRpcUnavailable = true;
      return {
        active_players_15m: 1,
        server_time: new Date(nowMs).toISOString(),
        server_time_ms: nowMs
      };
    }
  },

  /**
   * 🛡️ RPC SECURITY DEFINER: Lanzamiento de expedición de Dominación / PvP (consume QMP si se equipa)
   */
  async launchDominationExpeditionSecure(
    starId: string,
    shipIds: string[],
    actionType: string,
    qmpId: string | null
  ) {
    const cleanStarId = String(starId ?? '').trim();
    const cleanShipIds = (shipIds || [])
      .map(id => String(id ?? '').trim())
      .filter(Boolean);
    const cleanQmpId = qmpId != null && String(qmpId).trim() !== '' ? String(qmpId).trim() : null;
    const normalizedAction = normalizeDominationActionType(actionType);

    if (!cleanStarId) {
      return { data: null, error: new Error('ID de estrella inválido.') };
    }
    if (cleanShipIds.length === 0) {
      return { data: null, error: new Error('Debes asignar al menos una nave válida.') };
    }

    return await supabase.rpc('launch_domination_expedition_secure', {
      p_star_id: cleanStarId,
      p_ship_ids: cleanShipIds,
      p_action_type: normalizedAction,
      p_qmp_id: cleanQmpId
    });
  },

  /**
   * 🛡️ RPC SECURITY DEFINER: Resolución autoritativa de combate PvP y captura
   */
  async resolveDominationCombatSecure(expeditionId: string) {
    if (!isValidUuid(expeditionId)) {
      return { data: null, error: new Error('Identificador de expedición inválido.') };
    }
    return await supabase.rpc('resolve_domination_combat_secure', {
      p_expedition_id: expeditionId.trim()
    });
  },

  /**
   * 🏆 RPC: Tabla de clasificación PvP y Dominación (1 llamada bajo demanda)
   */
  async getPvpAndDominationLeaderboard(limit = 50): Promise<{
    data: PvpLeaderboardEntry[];
    error: any;
  }> {
    try {
      const { data, error } = await supabase.rpc('get_pvp_and_domination_leaderboard', {
        p_limit: limit
      });

      if (error) {
        return { data: [], error };
      }

      const rawList = Array.isArray(data)
        ? data
        : Array.isArray((data as any)?.leaderboard)
        ? (data as any).leaderboard
        : [];

      const mapped: PvpLeaderboardEntry[] = rawList.map((row: any, idx: number) => ({
        rank: Number(row.rank ?? idx + 1),
        user_id: String(row.user_id || row.id || idx),
        username: String(row.username || row.commander_name || `Comandante #${idx + 1}`),
        avatar_url: row.avatar_url ?? null,
        pvp_rating: Number(row.pvp_rating ?? row.rating ?? row.elo ?? 1000),
        wins: Number(row.wins ?? row.pvp_wins ?? 0),
        losses: Number(row.losses ?? row.pvp_losses ?? 0),
        stars_dominated: Number(row.stars_dominated ?? row.dominated_stars ?? row.stars_count ?? 0),
        power_score: row.power_score != null ? Number(row.power_score) : undefined
      }));

      return { data: mapped, error: null };
    } catch (err) {
      return { data: [], error: err };
    }
  }
};
