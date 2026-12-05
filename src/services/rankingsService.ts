import { supabase } from '../lib/supabase';
import { isDevPreviewEnabled } from '../lib/devPreview';

export type RankingCategory =
  | 'DOMINATION_POINTS'
  | 'EXPEDITIONS_GC'
  | 'MOST_SHIPS'
  | 'COMMANDER_LEVEL'
  | 'COMMANDER_POW';

export interface GalaxyClusterSeed {
  id: number | string;
  name: string;
}

export interface GalaxyRankingRow {
  rank: number;
  user_id: string;
  commander_name: string;
  avatar_url?: string | null;
  score: number;
  secondary_label?: string | null;
}

let cachedClusters: GalaxyClusterSeed[] | null = null;

export const rankingsService = {
  /**
   * Consulta los Galaxy Clusters disponibles con proyección explícita (sin SELECT *).
   */
  async fetchAvailableGalaxyClusters(): Promise<GalaxyClusterSeed[]> {
    if (isDevPreviewEnabled()) {
      return [];
    }
    if (cachedClusters) {
      return cachedClusters;
    }

    try {
      const { data, error } = await supabase
        .from('seed_galaxy_clusters')
        .select('id, name')
        .order('id', { ascending: true });

      if (error) {
        console.warn('[RANKINGS] Aviso al consultar seed_galaxy_clusters:', error.message);
        return [];
      }

      const rows = Array.isArray(data)
        ? data.map((row: any) => ({
            id: row.id,
            name: String(row.name || `GC-${row.id}`),
          }))
        : [];

      cachedClusters = rows;
      return rows;
    } catch (err) {
      console.warn('[RANKINGS] Error al consultar seed_galaxy_clusters:', err);
      return [];
    }
  },

  /**
   * Carga bajo demanda el ranking galáctico desde Supabase RPC (cero polling).
   */
  async fetchGalaxyRankingsSecure(
    category: RankingCategory,
    gcId?: number | string | null,
    limit: number = 50
  ): Promise<{ data: GalaxyRankingRow[]; error: any }> {
    if (isDevPreviewEnabled()) {
      return { data: [], error: null };
    }

    try {
      const { data, error } = await supabase.rpc('get_galaxy_rankings_secure', {
        p_category: category,
        p_gc_id: gcId ?? null,
        p_limit: limit,
      });

      if (error) {
        return { data: [], error };
      }

      let rawList: any[] = [];
      if (Array.isArray(data)) {
        rawList = data;
      } else if (data && typeof data === 'object' && Array.isArray((data as any).entries)) {
        rawList = (data as any).entries;
      } else if (data && typeof data === 'object' && Array.isArray((data as any).rankings)) {
        rawList = (data as any).rankings;
      } else if (typeof data === 'string') {
        try {
          const parsed = JSON.parse(data);
          rawList = Array.isArray(parsed) ? parsed : [];
        } catch {
          rawList = [];
        }
      }

      const normalized: GalaxyRankingRow[] = rawList.map((row: any, idx: number) => ({
        rank: Number(row?.rank ?? row?.position ?? idx + 1),
        user_id: String(row?.user_id ?? row?.id ?? ''),
        commander_name: String(
          row?.commander_name ??
            row?.username ??
            row?.display_name ??
            row?.email?.split('@')?.[0] ??
            `PILOTO #${String(row?.user_id || idx + 1).slice(0, 6)}`
        ),
        avatar_url: row?.avatar_url ?? null,
        score: Number(
          row?.score ??
            row?.metric_value ??
            row?.value ??
            row?.points ??
            row?.domination_points ??
            row?.pvp_rating ??
            row?.expeditions_count ??
            row?.ships_count ??
            row?.level ??
            row?.power_score ??
            0
        ),
        secondary_label: row?.secondary_label ?? row?.detail ?? null,
      }));

      return { data: normalized, error: null };
    } catch (err) {
      return { data: [], error: err };
    }
  },
};
