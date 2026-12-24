import { supabase } from '../lib/supabase';
import { getCachedSkillCatalogs } from '../lib/gameCache';
import { isDevPreviewEnabled } from '../lib/devPreview';
import { Block2EconomyAndTravelTelemetry } from './miningService';

export interface Block3AllowedResources {
  metal: boolean;
  crystal: boolean;
  deuterium: boolean;
  dark_matter: boolean;
}

export interface Block3ExpeditionSkillsResult {
  source: 'RPC' | 'FALLBACK';
  allowed_resources: Block3AllowedResources;
  travel_speed_boost_rate: number;
  travel_time_reduction_rate: number;
  timing_rule: string;
  qmp_consumed: boolean;
  special_loot_permit: boolean;
  active_skill_keys: string[];
}

export interface ResolveExpeditionSkillsParams {
  userId?: string | null;
  clusterId?: string | null;
  shipIds?: string[];
  toolId?: string | null;
  deployedAssetIds?: string[];
  toolSkills?: string[];
  toolName?: string;
  deployedAssetTokens?: string[];
  consumableTokens?: string[];
  licenseTokens?: string[];
  economyTelemetry?: Block2EconomyAndTravelTelemetry | null;
}

let expeditionSkillsRpcUnavailable = false;
let registrySkillsUnavailable = false;
let registrySkillsCache: Array<{
  id: string;
  skill_key: string;
  category: string;
  target_stat: string;
  modifier_value: number;
  description: string;
}> | null = null;

const extractTimingFromDescription = (desc?: string | null): string => {
  const text = String(desc || '').trim();
  if (!text) return 'Al final';
  const lower = text.toLowerCase();
  if (lower.includes('al inicio') || lower.includes('inicio')) return 'Al inicio';
  if (lower.includes('por ciclo') || lower.includes('cada ciclo')) return 'Por ciclo';
  if (lower.includes('pasivo') || lower.includes('permanente')) return 'Permanente';
  return 'Al final';
};

/**
 * Helper puro para detectar exp_qmp_platform / exp_qmc_cube y allowed_resources sin llamadas a red.
 * Útil para tarjetas activas en vuelo y previsualizaciones síncronas.
 */
export function computeLocalExpeditionModifiers(params: {
  toolSkills?: string[];
  toolName?: string;
  deployedAssetTokens?: string[];
  consumableTokens?: string[];
  licenseTokens?: string[];
  economyTelemetry?: Block2EconomyAndTravelTelemetry | null;
}): Block3ExpeditionSkillsResult {
  const consumableToks = (params.consumableTokens || []).map((t) => String(t || '').toLowerCase());
  const skills = (params.toolSkills || []).map((s) => String(s || '').toUpperCase());
  const tName = String(params.toolName || '').toLowerCase();

  const isSoloMetal = skills.includes('TOOL_SOLO_METAL') || (tName.includes('metal') && !tName.includes('cristal') && !tName.includes('crystal'));
  const isSoloCrystal = skills.includes('TOOL_SOLO_CRYSTAL') || ((tName.includes('crystal') || tName.includes('cristal')) && !tName.includes('metal'));
  const canDarkMatter = skills.includes('MINE_DARK_MATTER') || tName.includes('dark') || tName.includes('oscura');

  // Solo detectar QMP/QMC desde consumibles válidos (sin falsos positivos de otras categorías)
  const qmpConsumed = consumableToks.some(
    (tok) => tok === 'exp_qmp_platform' || tok.includes('exp_qmp_platform') || tok.includes('qmp_platform')
  );
  const specialLootPermit = consumableToks.some(
    (tok) => tok === 'exp_qmc_cube' || tok.includes('exp_qmc_cube') || tok.includes('qmc_cube')
  );

  return {
    source: 'FALLBACK',
    allowed_resources: {
      metal: !(isSoloCrystal && !isSoloMetal),
      crystal: !(isSoloMetal && !isSoloCrystal),
      deuterium: true,
      dark_matter: canDarkMatter || specialLootPermit,
    },
    travel_speed_boost_rate: Number(params.economyTelemetry?.travel?.travel_speed_boost_rate ?? 0),
    travel_time_reduction_rate: Number(params.economyTelemetry?.travel?.travel_time_reduction_rate ?? 0),
    timing_rule: params.economyTelemetry?.travel?.timing_rule || 'Al final',
    qmp_consumed: qmpConsumed,
    special_loot_permit: specialLootPermit,
    active_skill_keys: [...skills],
  };
}

export const expeditionsSkillService = {
  /**
   * Resuelve skills de expedición (Bloque 3): resolve_expedition_skills_secure + matrix_skills_registry + QMP/QMC.
   */
  async resolveExpeditionSkillsSecure(
    params: ResolveExpeditionSkillsParams
  ): Promise<Block3ExpeditionSkillsResult> {
    const localBase = computeLocalExpeditionModifiers({
      toolSkills: params.toolSkills,
      toolName: params.toolName,
      deployedAssetTokens: params.deployedAssetTokens,
      consumableTokens: params.consumableTokens,
      licenseTokens: params.licenseTokens,
      economyTelemetry: params.economyTelemetry,
    });

    if (isDevPreviewEnabled()) {
      return localBase;
    }

    let resolvedUserId = params.userId || null;
    if (!resolvedUserId) {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        resolvedUserId = session?.user?.id || null;
      } catch {
        resolvedUserId = null;
      }
    }

    if (!resolvedUserId) {
      return localBase;
    }

    // 1. Consultar y cachear matrix_skills_registry desde getCachedSkillCatalogs (sin 400 por columnas)
    let regRows = registrySkillsCache || [];
    if (!registrySkillsCache && !registrySkillsUnavailable) {
      try {
        const catalogs = await getCachedSkillCatalogs();
        const data = catalogs?.registry || [];
        if (Array.isArray(data) && data.length > 0) {
          regRows = data.map((r: any) => ({
            id: String(r.id),
            skill_key: String(r.skill_key || r.code || ''),
            category: String(r.category || ''),
            target_stat: String(r.target_stat || r.effect_type || ''),
            modifier_value: Number(r.modifier_value ?? r.effect_value ?? 0),
            description: String(r.description || ''),
          }));
          registrySkillsCache = regRows;
        } else {
          registrySkillsUnavailable = true;
        }
      } catch {
        registrySkillsUnavailable = true;
      }
    }

    // Cruzar timing y allowed_resources con matrix_skills_registry validando categoría autorizada
    const activeUpper = new Set(localBase.active_skill_keys.map((k) => k.toUpperCase()));
    const hasConsumables = (params.consumableTokens || []).length > 0;
    const hasLicenses = (params.licenseTokens || []).length > 0;
    const matchedRegistry = regRows.filter((r) => {
      if (!activeUpper.has(r.skill_key.toUpperCase())) return false;
      const catUpper = r.category.toUpperCase();
      if (catUpper.includes('CONSUM') && !hasConsumables) return false;
      if (catUpper.includes('LICEN') && !hasLicenses) return false;
      return true;
    });
    const timingRule =
      matchedRegistry.length > 0
        ? extractTimingFromDescription(matchedRegistry[0].description)
        : localBase.timing_rule || 'Al final';

    // 2. Invocar RPC autoritativa resolve_expedition_skills_secure (con fallback seguro si no está desplegada)
    if (!expeditionSkillsRpcUnavailable) {
      try {
        const { data, error } = await supabase.rpc('resolve_expedition_skills_secure', {
          p_user_id: resolvedUserId,
          p_cluster_id: params.clusterId ?? null,
          p_ship_ids: params.shipIds || [],
          p_tool_id: params.toolId ?? null,
          p_deployed_asset_ids: params.deployedAssetIds || [],
        });

        if (error) {
          const msg = String(error.message || '').toLowerCase();
          if (msg.includes('could not find') || msg.includes('does not exist') || error.code === '42883') {
            expeditionSkillsRpcUnavailable = true;
          }
        } else if (data && typeof data === 'object') {
          const allowed = (data as any).allowed_resources || {};
          const qmpFlag = Boolean(
            (data as any).qmp_consumed ??
              (data as any).has_qmp ??
              localBase.qmp_consumed
          );
          const qmcFlag = Boolean(
            (data as any).special_loot_permit ??
              (data as any).has_qmc ??
              localBase.special_loot_permit
          );

          return {
            source: 'RPC',
            allowed_resources: {
              metal: allowed.metal !== undefined ? Boolean(allowed.metal) : localBase.allowed_resources.metal,
              crystal: allowed.crystal !== undefined ? Boolean(allowed.crystal) : localBase.allowed_resources.crystal,
              deuterium: allowed.deuterium !== undefined ? Boolean(allowed.deuterium) : localBase.allowed_resources.deuterium,
              dark_matter:
                allowed.dark_matter !== undefined
                  ? Boolean(allowed.dark_matter)
                  : localBase.allowed_resources.dark_matter,
            },
            travel_speed_boost_rate: Number(
              (data as any).travel_speed_boost_rate ?? localBase.travel_speed_boost_rate
            ),
            travel_time_reduction_rate: Number(
              (data as any).travel_time_reduction_rate ?? localBase.travel_time_reduction_rate
            ),
            timing_rule: String((data as any).timing_rule || timingRule || 'Al final'),
            qmp_consumed: qmpFlag,
            special_loot_permit: qmcFlag,
            active_skill_keys: Array.isArray((data as any).active_skill_keys)
              ? (data as any).active_skill_keys.map(String)
              : localBase.active_skill_keys,
          };
        }
      } catch {
        expeditionSkillsRpcUnavailable = true;
      }
    }

    return {
      ...localBase,
      timing_rule: timingRule || 'Al final',
    };
  },
};
