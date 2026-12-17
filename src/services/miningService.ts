import { supabase } from '../lib/supabase';
import { isDevPreviewEnabled } from '../lib/devPreview';

// ============================================================================
// ESTRUCTURAS E INTERFACES DEL SERVICIO DE MINERÍA Y C.A.N.
// ============================================================================

export interface Block2SkillModifierSummary {
  id: string;
  key: string;
  category: string;
  target_stat: string;
  modifier_value: number;
  timing: string;
  description: string;
}

export interface Block2EconomyAndTravelTelemetry {
  source: 'RPC' | 'FALLBACK';
  production_per_hour: {
    metal: number;
    crystal: number;
    deuterium: number;
    dark_matter: number;
  };
  storage_caps: {
    metal: number;
    crystal: number;
    deuterium: number;
    dark_matter: number;
  };
  cargo_boost_rate: number;
  energy: {
    generated: number;
    required: number;
    balance: number;
    efficiency_factor: number;
  };
  travel: {
    travel_speed_boost_rate: number;
    travel_time_reduction_rate: number;
    timing_rule: string;
  };
  active_skill_modifiers: Block2SkillModifierSummary[];
}

export interface MiningDrop {
  type: 'RESOURCE' | 'CURRENCY' | 'BLUEPRINT' | 'ASTROBOT';
  name: string;
  amount: string;
  rarity: 'COMMON' | 'RARE' | 'LEGENDARY';
  icon: string;
  numericAmount?: number;
}

export interface StructureSkill {
  skill_code: string;
  stat_affected: string;
  operator: 'add' | 'multiply';
  modifier_value: number;
}

export interface UserStructureActive {
  id: string;
  user_id: string;
  structure_id: string;
  structure_name: string;
  is_active: boolean;
  skills: StructureSkill[];
}

export interface CANProductionReport {
  energyProduced: number;
  energyRequired: number;
  energyEfficiency: number; // Factor entre 0.0 (Sin energía) y 1.0 (100% Operativa)
  hourlyProduction: {
    metal: number;
    crystal: number;
    deuterium: number;
    dark_matter: number;
  };
  storageLimits: {
    metal: number;
    crystal: number;
    deuterium: number;
    dark_matter: number;
  };
}

// ============================================================================
// PROYECCIONES ESTRICTAS DE COLUMNAS REALES (CERO SELECT * / EVITA ERROR 400)
// ============================================================================

export const MINING_SECTOR_CONFIGS_COLUMNS =
  'id, sector_code, sector_name, gc, galaxy, star_cluster, star_system, is_minable, base_travel_seconds, base_mining_seconds, base_return_seconds, base_metal_per_cycle, base_crystal_per_cycle, production_boost_multiplier, production_boost_until';

export const USER_DISCOVERED_STARS_COLUMNS =
  'star_id, discoverer_id, user_id, star_name, sector_coordinates, cluster, discovery_order, discovered_at';

export const ACTIVE_EXPEDITIONS_MINING_COLUMNS =
  'id, user_id, fleet_name, sector_name, galaxy_cluster, status, expedition_mode, launch_time, started_at, mining_started_at, mining_ends_at, return_started_at, estimated_return_time, expires_at, ship_id, tool_id, equipped_assets, expedition_snapshot, calculated_min_metal, calculated_max_metal, calculated_min_crystal, calculated_max_crystal, pending_metal, pending_crystal, pending_drops, banked_metal, banked_crystal, banked_drops, extracted_metal, extracted_crystal, reward_details, is_claimed, recalled_at';

export interface MiningSectorConfig {
  id: string;
  sector_code: string;
  sector_name: string;
  gc?: string;
  galaxy?: string;
  star_cluster?: string;
  star_system?: string;
  is_minable: boolean;
  base_travel_seconds: number;
  base_mining_seconds: number;
  base_return_seconds: number;
  base_metal_per_cycle: number;
  base_crystal_per_cycle: number;
  production_boost_multiplier?: number;
  production_boost_until?: string | null;
}

export interface UserDiscoveredStar {
  star_id: string;
  discoverer_id?: string;
  user_id?: string;
  star_name?: string;
  sector_coordinates?: any;
  cluster?: string;
  discovery_order?: number;
  discovered_at?: string;
}

export interface ActiveMiningExpedition {
  id: string;
  user_id: string;
  fleet_name?: string;
  sector_name: string;
  galaxy_cluster?: string;
  status: string;
  expedition_mode?: string;
  launch_time?: string;
  started_at?: string;
  mining_started_at?: string;
  mining_ends_at?: string;
  return_started_at?: string;
  estimated_return_time: string;
  expires_at?: string;
  ship_id?: string;
  tool_id?: string;
  equipped_assets?: any[];
  expedition_snapshot?: any;
  calculated_min_metal?: number;
  calculated_max_metal?: number;
  calculated_min_crystal?: number;
  calculated_max_crystal?: number;
  pending_metal?: number;
  pending_crystal?: number;
  pending_drops?: any;
  banked_metal?: number;
  banked_crystal?: number;
  banked_drops?: any;
  extracted_metal?: number;
  extracted_crystal?: number;
  reward_details?: any;
  is_claimed?: boolean;
  recalled_at?: string;
}

export interface MiningHeartbeatResult {
  active_players_15m: number;
  server_time: string;
  server_time_ms: number;
}

// Configuración de almacenamiento base del jugador
const BASE_STORAGE = {
  metal: 10000,
  crystal: 5000,
  deuterium: 2500,
  dark_matter: 100
};

// ── CACHÉ EN MEMORIA PARA CATÁLOGOS SEMILLA (CERO EGRESS REPETIDO) ──
let seedShipsCache: Map<string, any> | null = null;
let seedToolsCache: Map<string, any> | null = null;
let miningExpColFallbackActive = false;
let userShipsColFallbackActive = false;
let block2SkillsUnavailable = false;
let block2SkillsCache: Block2SkillModifierSummary[] | null = null;

// ============================================================================
// MOTOR MAESTRO MINING SERVICE
// ============================================================================

export const miningService = {
  /**
   * CÁLCULO DE ESTRUCTURAS, ENERGÍA SOLAR Y LÍMITES DE ALMACENAMIENTO C.A.N.
   * Audita estructuras activas, consumo de energía y producción por hora.
   */
  async calculateUserCANMetrics(userId: string): Promise<CANProductionReport> {
    try {
      const { data: userStructs } = await supabase
        .from('user_structures')
        .select(`
          id,
          user_id,
          structure_id,
          is_active,
          seed_structures!fk_user_structures_seed_structures (
            name,
            skills
          )
        `)
        .eq('user_id', userId)
        .eq('is_active', true);

      let energyProduced = 0;
      let energyRequired = 0;

      let rawMetalRates = 0;
      let rawCrystalRates = 0;
      let rawDeuteriumRates = 0;
      let rawDarkMatterRates = 0;

      let totalMineBoostPercent = 0;

      let storageAdditions = {
        metal: 0,
        crystal: 0,
        deuterium: 0,
        dark_matter: 0
      };

      if (userStructs && userStructs.length > 0) {
        for (const struct of userStructs) {
          const rawSkills = (struct.seed_structures as any)?.skills || [];
          let skillsList: StructureSkill[] = [];

          if (Array.isArray(rawSkills)) {
            skillsList = rawSkills;
          } else if (typeof rawSkills === 'string') {
            try { skillsList = JSON.parse(rawSkills); } catch { skillsList = []; }
          }

          for (const skill of skillsList) {
            const val = Number(skill.modifier_value || 0);

            switch (skill.stat_affected) {
              // 1. Energía Solar
              case 'energy_production':
                energyProduced += val;
                break;
              case 'energy_required':
                energyRequired += val;
                break;

              // 2. Extracción por Hora
              case 'metal_production':
                rawMetalRates += val;
                break;
              case 'crystal_production':
                rawCrystalRates += val;
                break;
              case 'deuterium_production':
                rawDeuteriumRates += val;
                break;
              case 'dark_matter_production':
                rawDarkMatterRates += val;
                break;

              // 3. Potenciador %
              case 'mine_boost':
                totalMineBoostPercent += val;
                break;

              // 4. Capacidad de Almacenamiento
              case 'metal_storage':
                storageAdditions.metal += val;
                break;
              case 'crystal_storage':
                storageAdditions.crystal += val;
                break;
              case 'deuterium_storage':
                storageAdditions.deuterium += val;
                break;
              case 'dark_matter_storage':
                storageAdditions.dark_matter += val;
                break;
            }
          }
        }
      }

      // 🛡️ Regla de Energía: Si la mina requiere energía y no hay Planta Solar activa, se apaga la producción (eficiencia 0.0)
      let energyEfficiency = 1.0;
      if (energyRequired > 0) {
        if (energyProduced === 0) {
          energyEfficiency = 0.0;
        } else {
          energyEfficiency = Math.min(1.0, energyProduced / energyRequired);
        }
      }

      const boostMultiplier = 1.0 + totalMineBoostPercent;

      return {
        energyProduced,
        energyRequired,
        energyEfficiency,
        hourlyProduction: {
          metal: Math.floor(rawMetalRates * boostMultiplier * energyEfficiency),
          crystal: Math.floor(rawCrystalRates * boostMultiplier * energyEfficiency),
          deuterium: Math.floor(rawDeuteriumRates * boostMultiplier * energyEfficiency),
          dark_matter: Math.floor(rawDarkMatterRates * boostMultiplier * energyEfficiency)
        },
        storageLimits: {
          metal: BASE_STORAGE.metal + storageAdditions.metal,
          crystal: BASE_STORAGE.crystal + storageAdditions.crystal,
          deuterium: BASE_STORAGE.deuterium + storageAdditions.deuterium,
          dark_matter: BASE_STORAGE.dark_matter + storageAdditions.dark_matter
        }
      };
    } catch (error) {
      console.error("Error al calcular métricas C.A.N.:", error);
      return {
        energyProduced: 0,
        energyRequired: 0,
        energyEfficiency: 0,
        hourlyProduction: { metal: 0, crystal: 0, deuterium: 0, dark_matter: 0 },
        storageLimits: BASE_STORAGE
      };
    }
  },

  /**
   * Comprueba si el jugador tiene expediciones de minería en curso
   * para bloquear cambios de tecnología en inventario (Página 1, Req 4)
   */
  async hasActiveMiningExpeditions(): Promise<boolean> {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) return false;

      const { count, error } = await supabase
        .from('active_expeditions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('type', 'MINING')
        .in('status', ['LAUNCHED', 'TRAVELING', 'MINING', 'RETURNING']);

      if (error) return true; // Por seguridad bloquea si hay fallo de red
      return (count || 0) > 0;
    } catch (err) {
      return false;
    }
  },

  /**
   * Calcula un Drop Aleatorio para Minería basado en tablas de probabilidad (Página 1, Req 2)
   * Acepta modificadores de riqueza estelar y bonos de rareza de la C.A.N.
   */
  calculateMiningDrop(starRichnessMultiplier: number = 1.0, userRarityBonusPct: number = 0): MiningDrop {
    const roll = Math.random() * 100;
    const effectiveRoll = Math.max(0, roll - userRarityBonusPct);

    if (effectiveRoll < 5) {
      // 5% Probabilidad: Drop Legendario (Blueprint de Nave o Astrobot Autónomo)
      const isAstrobot = Math.random() > 0.5;
      if (isAstrobot) {
        return {
          type: 'ASTROBOT',
          name: 'ASTROBOT EXTRACCIÓN OMEGA X-1',
          amount: '1 UNIDAD',
          rarity: 'LEGENDARY',
          icon: '🤖',
          numericAmount: 1
        };
      }
      return {
        type: 'BLUEPRINT',
        name: 'BLUEPRINT TOX-SYNDICATE MK-II',
        amount: '1 UNIDAD',
        rarity: 'LEGENDARY',
        icon: '📜',
        numericAmount: 1
      };
    } else if (effectiveRoll < 25) {
      // 20% Probabilidad: Drop Raro (Dark Matter & Phantom Coins)
      const dmAmount = Math.floor((Math.random() * 300 + 200) * starRichnessMultiplier);
      const phAmount = Math.floor(Math.random() * 15 + 10);
      return {
        type: 'CURRENCY',
        name: 'DARK MATTER & PHANTOM COINS',
        amount: `+${dmAmount} DM & +${phAmount} PH`,
        rarity: 'RARE',
        icon: '🔮',
        numericAmount: dmAmount
      };
    } else {
      // 75% Probabilidad: Drop Común de Recursos Extra
      const baseResource = Math.floor((Math.random() * 15000 + 5000) * starRichnessMultiplier);
      return {
        type: 'RESOURCE',
        name: 'PACK DE RECURSOS EXTRAÍDOS',
        amount: `+${baseResource.toLocaleString()} CRISTAL / METAL`,
        rarity: 'COMMON',
        icon: '💎',
        numericAmount: baseResource
      };
    }
  },

  /**
   * Aplica la regla del tope máximo para Boost de Producción
   * "El Boost de producción es acumulable hasta un máximo de 1 día (24 horas)" (Página 1, Req 6)
   */
  calculateProductionBoost(accumulatedHours: number, boostPercentagePerHour: number): {
    cappedHours: number;
    totalBoostPercentage: number;
    isCapped: boolean;
  } {
    const MAX_BOOST_HOURS = 24; // 1 día límite máximo estricto
    const cappedHours = Math.min(accumulatedHours, MAX_BOOST_HOURS);
    const totalBoostPercentage = cappedHours * boostPercentagePerHour;

    return {
      cappedHours,
      totalBoostPercentage,
      isCapped: accumulatedHours >= MAX_BOOST_HOURS
    };
  },

  /**
   * Rastrea y devuelve el número de jugadores activos en línea en tiempo real (Página 1, Req 5 - KPI Backend)
   */
  async getActivePlayersCount(): Promise<number> {
    try {
      const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();

      const { count, error } = await supabase
        .from('user_profiles')
        .select('id', { count: 'exact', head: true })
        .gte('updated_at', fifteenMinutesAgo);

      if (error || count === null) {
        const { count: expCount } = await supabase
          .from('active_expeditions')
          .select('user_id', { count: 'exact', head: true })
          .eq('status', 'LAUNCHED');
        
        return expCount || 1;
      }

      return Math.max(1, count);
    } catch (err) {
      return 1;
    }
  },

  /**
   * Guarda y acredita el Drop Raro de Minería en la base de datos de Supabase
   */
  async saveMiningDropReward(userId: string, drop: MiningDrop): Promise<boolean> {
    try {
      if (drop.type === 'RESOURCE' || drop.type === 'CURRENCY') {
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('metal, crystal, dark_matter')
          .eq('id', userId)
          .maybeSingle();

        if (profile) {
          const currentMetal = parseFloat(profile.metal || 0);
          const currentCrystal = parseFloat(profile.crystal || 0);
          const currentDM = parseFloat(profile.dark_matter || 0);

          const addedAmount = drop.numericAmount || 1000;

          await supabase
            .from('user_profiles')
            .update({
              metal: drop.type === 'RESOURCE' ? currentMetal + addedAmount : currentMetal,
              crystal: drop.type === 'RESOURCE' ? currentCrystal + Math.floor(addedAmount * 0.5) : currentCrystal,
              dark_matter: drop.type === 'CURRENCY' ? currentDM + addedAmount : currentDM,
              updated_at: new Date().toISOString()
            })
            .eq('id', userId);
        }
      } else {
        await supabase.from('user_inventory').insert({
          user_id: userId,
          title: drop.name,
          category: drop.type === 'BLUEPRINT' ? 'BLUEPRINTS' : 'ASTROBOTS',
          rarity: drop.rarity,
          quantity: 1,
          created_at: new Date().toISOString()
        });
      }

      return true;
    } catch (err) {
      console.error("Error al acreditar drop de minería:", err);
      return false;
    }
  },

  /**
   * Formatea la fecha y hora actual a estándar UTC (Página 2, Req 4)
   */
  getFormattedUtcTime(): string {
    const now = new Date();
    const hours = String(now.getUTCHours()).padStart(2, '0');
    const minutes = String(now.getUTCMinutes()).padStart(2, '0');
    const seconds = String(now.getUTCSeconds()).padStart(2, '0');
    return `${hours}:${minutes}:${seconds} UTC`;
  },

  /**
   * 📡 Obtiene la configuración de sectores minables con proyección estricta de columnas
   */
  async fetchMiningSectorConfigs(): Promise<MiningSectorConfig[]> {
    try {
      const { data, error } = await supabase
        .from('mining_sector_configs')
        .select(MINING_SECTOR_CONFIGS_COLUMNS)
        .order('sector_name', { ascending: true });

      if (error) {
        console.warn('[MINING] Aviso al consultar mining_sector_configs:', error.message);
        return [];
      }
      return (data as MiningSectorConfig[]) || [];
    } catch (err) {
      console.warn('[MINING] Excepción en fetchMiningSectorConfigs:', err);
      return [];
    }
  },

  /**
   * 🌟 Obtiene estrellas descubiertas por el jugador con proyección estricta y fallback
   */
  async fetchUserDiscoveredStars(userId: string): Promise<UserDiscoveredStar[]> {
    if (!userId) return [];
    try {
      const { data, error } = await supabase
        .from('user_discovered_stars')
        .select(USER_DISCOVERED_STARS_COLUMNS)
        .or(`discoverer_id.eq.${userId},user_id.eq.${userId}`)
        .order('discovery_order', { ascending: true });

      if (!error && Array.isArray(data)) {
        return data as UserDiscoveredStar[];
      }

      console.warn('[MINING] Aviso al consultar user_discovered_stars, usando fallback:', error?.message);

      // Fallback a columnas esenciales si falla alguna columna extendida
      const { data: fallbackData } = await supabase
        .from('user_discovered_stars')
        .select('star_id, discoverer_id, user_id, star_name, cluster')
        .or(`discoverer_id.eq.${userId},user_id.eq.${userId}`);

      return (fallbackData as UserDiscoveredStar[]) || [];
    } catch (err) {
      console.warn('[MINING] Excepción en fetchUserDiscoveredStars:', err);
      return [];
    }
  },

  /**
   * 🚀 Obtiene expediciones de minería activas con fallback limpio y sin bucles ante errores 400
   */
  async fetchActiveMiningExpeditions(userId: string): Promise<ActiveMiningExpedition[]> {
    if (!userId) return [];
    try {
      // 1. Intento con proyección extendida (solo si no falló previamente en esta sesión)
      if (!miningExpColFallbackActive) {
        const { data, error } = await supabase
          .from('active_expeditions')
          .select(ACTIVE_EXPEDITIONS_MINING_COLUMNS)
          .eq('user_id', userId)
          .neq('status', 'CLAIMED')
          .order('launch_time', { ascending: false });

        if (!error && Array.isArray(data)) {
          return data as ActiveMiningExpedition[];
        }
        miningExpColFallbackActive = true;
      }

      // 2. Fallback limpio y sin bucles con columnas básicas
      const BASIC_COLS = 'id, user_id, fleet_name, sector_name, galaxy_cluster, status, launch_time, estimated_return_time, ship_id, tool_id, equipped_assets, is_claimed';
      const { data: fallbackData, error: fallbackError } = await supabase
        .from('active_expeditions')
        .select(BASIC_COLS)
        .eq('user_id', userId)
        .neq('status', 'CLAIMED');

      if (!fallbackError && Array.isArray(fallbackData)) {
        return [...fallbackData].sort((a: any, b: any) =>
          new Date(b?.launch_time || b?.estimated_return_time || 0).getTime() -
          new Date(a?.launch_time || a?.estimated_return_time || 0).getTime()
        ) as ActiveMiningExpedition[];
      }

      // 3. Fallback núcleo mínimo garantizado por la migración base
      const CORE_COLS = 'id, user_id, sector_name, status, estimated_return_time';
      const { data: coreData } = await supabase
        .from('active_expeditions')
        .select(CORE_COLS)
        .eq('user_id', userId);

      return ((coreData as ActiveMiningExpedition[]) || []).filter(
        (exp: any) => String(exp?.status || '').toUpperCase() !== 'CLAIMED'
      );
    } catch (err) {
      console.warn('[MINING] Excepción en fetchActiveMiningExpeditions:', err);
      return [];
    }
  },

  /**
   * 🛸 Obtiene y cachea el catálogo semilla de naves en memoria (0 egress repetido)
   */
  async getOrFetchSeedShips(): Promise<Map<string, any>> {
    if (seedShipsCache && seedShipsCache.size > 0) {
      return seedShipsCache;
    }
    const map = new Map<string, any>();
    try {
      const { data, error } = await supabase.from('seed_ships').select('*');
      if (!error && Array.isArray(data)) {
        data.forEach((s: any) => {
          [s.id, s.ship_id, s.id_ship].forEach((k) => {
            if (k !== undefined && k !== null) map.set(String(k), s);
          });
        });
        seedShipsCache = map;
      }
    } catch (e) {
      console.warn('[MINING] Error al cachear seed_ships:', e);
    }
    return map;
  },

  /**
   * 🛠️ Obtiene y cachea el catálogo semilla de herramientas en memoria (0 egress repetido)
   */
  async getOrFetchSeedTools(): Promise<Map<string, any>> {
    if (seedToolsCache && seedToolsCache.size > 0) {
      return seedToolsCache;
    }
    const map = new Map<string, any>();
    try {
      const { data, error } = await supabase.from('seed_tools').select('*');
      if (!error && Array.isArray(data)) {
        data.forEach((t: any) => {
          [t.id, t.tool_id, t.id_tool].forEach((k) => {
            if (k !== undefined && k !== null) map.set(String(k), t);
          });
        });
        seedToolsCache = map;
      }
    } catch (e) {
      console.warn('[MINING] Error al cachear seed_tools:', e);
    }
    return map;
  },

  /**
   * 🚀 Consulta naves del usuario proyectando columnas verificadas sin join de PostgREST
   */
  async fetchUserShipsRaw(userId: string): Promise<any[]> {
    if (!userId) return [];
    try {
      if (!userShipsColFallbackActive) {
        const SAFE_SHIP_COLS =
          'id, user_id, ship_id, id_ship, on_air, health, current_level, id_destroyed';
        const { data, error } = await supabase
          .from('user_ships')
          .select(SAFE_SHIP_COLS)
          .eq('user_id', userId);

        if (!error && Array.isArray(data)) {
          return data;
        }
        userShipsColFallbackActive = true;
      }

      // Fallback a columnas mínimas garantizadas
      const { data: fallbackData } = await supabase
        .from('user_ships')
        .select('id, user_id, ship_id, id_ship, on_air')
        .eq('user_id', userId);

      return fallbackData || [];
    } catch (err) {
      console.warn('[MINING] Error al consultar user_ships:', err);
      return [];
    }
  },

  /**
   * ⛏️ Consulta herramientas del usuario sin filtros ciegos en cliente
   */
  async fetchUserToolsRaw(userId: string): Promise<any[]> {
    if (!userId) return [];
    try {
      const { data, error } = await supabase
        .from('user_tools')
        .select('id, user_id, tool_id, level, quantity')
        .eq('user_id', userId);

      if (!error && Array.isArray(data)) {
        return data;
      }

      const { data: fallbackData } = await supabase
        .from('user_tools')
        .select('*')
        .eq('user_id', userId);

      return fallbackData || [];
    } catch (err) {
      console.warn('[MINING] Error al consultar user_tools:', err);
      return [];
    }
  },

  /**
   * ❤️ Heartbeat del jugador y KPI de usuarios activos (máximo 1 vez cada 60s)
   */
  async heartbeatActivePlayer(): Promise<MiningHeartbeatResult> {
    try {
      const { data, error } = await supabase.rpc('heartbeat_active_player');
      if (!error && data !== null && data !== undefined) {
        const count = typeof data === 'number'
          ? data
          : (data.active_players_15m ?? data.active_players ?? 1);
        const serverTime = (typeof data === 'object' && data.server_time)
          ? data.server_time
          : new Date().toISOString();
        const serverTimeMs = new Date(serverTime).getTime();

        return {
          active_players_15m: Number(count) || 1,
          server_time: serverTime,
          server_time_ms: isNaN(serverTimeMs) ? Date.now() : serverTimeMs,
        };
      }
    } catch (e) {
      // Fallback
    }

    const fallbackCount = await miningService.getActivePlayersCount();
    return {
      active_players_15m: fallbackCount,
      server_time: new Date().toISOString(),
      server_time_ms: Date.now(),
    };
  },

  /**
   * 🛡️ RPC Anti-Exploit: Lanzamiento de expedición de minería
   */
  async launchMiningExpeditionSecure(
    sectorCode: string,
    shipIds: string[],
    toolId: string | null
  ) {
    return await supabase.rpc('launch_mining_expedition_secure', {
      p_sector_code: sectorCode,
      p_ship_ids: shipIds,
      p_tool_id: toolId || null,
    });
  },

  /**
   * 🛡️ RPC Anti-Exploit: Retorno anticipado de expedición de minería
   */
  async recallMiningExpeditionSecure(expeditionId: string) {
    return await supabase.rpc('recall_mining_expedition_secure', {
      p_expedition_id: expeditionId,
    });
  },

  /**
   * 🛡️ RPC Anti-Exploit: Consolidación y sincronización de estado de expedición
   */
  async syncMiningExpeditionState(expeditionId: string) {
    return await supabase.rpc('sync_mining_expedition_state', {
      p_expedition_id: expeditionId,
    });
  },

  /**
   * 🛡️ RPC Anti-Exploit: Reclamo seguro de expedición de minería
   */
  async claimMiningExpeditionSecure(expeditionId: string) {
    return await supabase.rpc('claim_mining_expedition_secure', {
      p_expedition_id: expeditionId,
    });
  },

  /**
   * ⚡ Bloque 2: Telemetría económica, almacén, energía y viaje (_gd_compute_economy_and_travel + matrix_skills_registry/seed_skills)
   */
  async fetchEconomyAndTravelTelemetry(
    userId?: string | null
  ): Promise<Block2EconomyAndTravelTelemetry> {
    const defaultTelemetry: Block2EconomyAndTravelTelemetry = {
      source: 'FALLBACK',
      production_per_hour: { metal: 0, crystal: 0, deuterium: 0, dark_matter: 0 },
      storage_caps: { metal: 10000, crystal: 10000, deuterium: 5000, dark_matter: 1000 },
      cargo_boost_rate: 0,
      energy: { generated: 0, required: 0, balance: 0, efficiency_factor: 1 },
      travel: {
        travel_speed_boost_rate: 0,
        travel_time_reduction_rate: 0,
        timing_rule: 'Al final',
      },
      active_skill_modifiers: [],
    };

    if (isDevPreviewEnabled()) {
      return defaultTelemetry;
    }

    let resolvedUserId = userId || null;
    if (!resolvedUserId) {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        resolvedUserId = session?.user?.id || null;
      } catch {
        resolvedUserId = null;
      }
    }

    if (!resolvedUserId) {
      return defaultTelemetry;
    }

    const extractTimingFromDescription = (desc?: string | null): string => {
      const text = String(desc || '').trim();
      if (!text) return 'Al final';
      const lower = text.toLowerCase();
      if (lower.includes('al inicio') || lower.includes('inicio')) return 'Al inicio';
      if (lower.includes('por ciclo') || lower.includes('cada ciclo')) return 'Por ciclo';
      if (lower.includes('pasivo') || lower.includes('permanente')) return 'Permanente';
      return 'Al final';
    };

    // 1. Cargar y cachear modificadores relevantes del Bloque 2 desde matrix_skills_registry / seed_skills
    let skillModifiers: Block2SkillModifierSummary[] = block2SkillsCache || [];
    if (!block2SkillsCache && !block2SkillsUnavailable) {
      try {
        const collected: Block2SkillModifierSummary[] = [];
        const isBlock2Relevant = (cat: string, stat: string, desc: string) => {
          const hay = `${cat} ${stat} ${desc}`.toLowerCase();
          return (
            hay.includes('min') ||
            hay.includes('prod') ||
            hay.includes('metal') ||
            hay.includes('crystal') ||
            hay.includes('cristal') ||
            hay.includes('deuter') ||
            hay.includes('dark') ||
            hay.includes('storage') ||
            hay.includes('almacen') ||
            hay.includes('cargo') ||
            hay.includes('carga') ||
            hay.includes('energ') ||
            hay.includes('travel') ||
            hay.includes('viaje') ||
            hay.includes('speed') ||
            hay.includes('velocidad')
          );
        };

        const { data: regData, error: regErr } = await supabase
          .from('matrix_skills_registry')
          .select('id, skill_key, category, target_stat, modifier_value, description')
          .limit(100);

        if (!regErr && Array.isArray(regData)) {
          regData.forEach((r: any) => {
            const cat = String(r?.category || '');
            const stat = String(r?.target_stat || '');
            const desc = String(r?.description || '');
            if (isBlock2Relevant(cat, stat, desc)) {
              collected.push({
                id: String(r.id),
                key: String(r.skill_key || r.id),
                category: cat,
                target_stat: stat,
                modifier_value: Number(r?.modifier_value ?? 0),
                timing: extractTimingFromDescription(desc),
                description: desc,
              });
            }
          });
        } else {
          const { data: seedData, error: seedErr } = await supabase
            .from('seed_skills')
            .select('id, code, name, category, effect_type, effect_value, description')
            .limit(100);

          if (!seedErr && Array.isArray(seedData)) {
            seedData.forEach((s: any) => {
              const cat = String(s?.category || '');
              const stat = String(s?.effect_type || s?.name || '');
              const desc = String(s?.description || '');
              if (isBlock2Relevant(cat, stat, desc)) {
                collected.push({
                  id: String(s.id),
                  key: String(s.code || s.name || s.id),
                  category: cat,
                  target_stat: stat,
                  modifier_value: Number(s?.effect_value ?? 0),
                  timing: extractTimingFromDescription(desc),
                  description: desc,
                });
              }
            });
          } else if (regErr && seedErr) {
            block2SkillsUnavailable = true;
          }
        }

        block2SkillsCache = collected;
        skillModifiers = collected;
      } catch {
        block2SkillsUnavailable = true;
      }
    }

    // 2. Calcular telemetría económica/viaje en memoria desde modificadores de matrix_skills_registry / seed_skills (sin RPC 404)
    let travelSpeedBoostRate = 0;
    let travelTimeReductionRate = 0;
    let cargoBoostRate = 0;

    skillModifiers.forEach((m) => {
      const hay = `${m.key} ${m.category} ${m.target_stat} ${m.description}`.toLowerCase();
      const val = Number(m.modifier_value || 0);
      if (val <= 0) return;
      const rate = val > 1 ? val / 100 : val;
      if (hay.includes('speed') || hay.includes('velocidad')) {
        travelSpeedBoostRate += rate;
      } else if (hay.includes('travel') || hay.includes('viaje') || hay.includes('time')) {
        travelTimeReductionRate += rate;
      } else if (hay.includes('cargo') || hay.includes('carga') || hay.includes('storage') || hay.includes('almacen')) {
        cargoBoostRate += rate;
      }
    });

    return {
      ...defaultTelemetry,
      cargo_boost_rate: cargoBoostRate,
      travel: {
        travel_speed_boost_rate: travelSpeedBoostRate,
        travel_time_reduction_rate: Math.min(0.75, travelTimeReductionRate),
        timing_rule: 'Al final',
      },
      active_skill_modifiers: skillModifiers,
    };
  }
};