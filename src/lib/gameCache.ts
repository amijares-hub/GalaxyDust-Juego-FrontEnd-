import { supabase } from './supabase';

const CACHE_KEY_PREFIX = 'GD_GAME_CACHE_';
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutos de validez en memoria local
const CATALOGS_CACHE_KEY = 'gd_catalogs_v1';
const SKILL_CATALOGS_CACHE_KEY = 'gd_skill_catalogs_v1';
const CATALOGS_TTL_MS = 1000 * 60 * 60 * 24; // 24 horas de validez para catálogos estáticos

export interface SkillCatalogsCache {
    registry: any[];
    seeds: any[];
}

let memorySkillCatalogs: SkillCatalogsCache | null = null;
let skillCatalogsUnavailable = false;

// Assets multimedia críticos que se precargarán en RAM
const CRITICAL_ASSETS = [
    "https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/phantom%20station.png",
    "https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Monedas%20y%20Recursos/Phantom%20Coin.png",
    "https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Monedas%20y%20Recursos/GD%20Coin.png",
    "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=300",
    "https://images.unsplash.com/photo-1541185933-ef5d8ed016c2?q=80&w=300"
];

export const getCachedData = (key: string) => {
    try {
        const raw = localStorage.getItem(CACHE_KEY_PREFIX + key);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (Date.now() - parsed.timestamp > CACHE_TTL_MS) {
            localStorage.removeItem(CACHE_KEY_PREFIX + key);
            return null;
        }
        return parsed.data;
    } catch (e) {
        return null;
    }
};

export const setCachedData = (key: string, data: any) => {
    try {
        localStorage.setItem(
            CACHE_KEY_PREFIX + key,
            JSON.stringify({ timestamp: Date.now(), data })
        );
    } catch (e) {
        console.warn("No se pudo guardar en caché local:", e);
    }
};

export interface GameCatalogs {
    ships?: any[];
    tools?: any[];
    [key: string]: any;
}

/**
 * 📦 Caché local de catálogos estáticos (seed_ships, seed_tools) con TTL de 24 horas
 * Intenta invocar la RPC compacta 'get_game_catalogs_compact'.
 * Si no existe o falla, ejecuta fallback a seed_ships y seed_tools en paralelo.
 */
export const getCachedCatalogs = async (): Promise<GameCatalogs> => {
    try {
        const raw = localStorage.getItem(CATALOGS_CACHE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Date.now() - parsed.timestamp < CATALOGS_TTL_MS && parsed.data) {
                return parsed.data;
            }
        }
    } catch (e) {
        console.warn("[GD_GAME_CACHE] Error al leer gd_catalogs_v1:", e);
    }

    // Si expiró o no está en caché, intentar RPC compacta
    try {
        const { data: rpcData, error } = await supabase.rpc('get_game_catalogs_compact');
        if (!error && rpcData) {
            try {
                localStorage.setItem(
                    CATALOGS_CACHE_KEY,
                    JSON.stringify({ timestamp: Date.now(), data: rpcData })
                );
            } catch {}
            return rpcData;
        }
    } catch (err) {
        console.warn("[GD_GAME_CACHE] RPC get_game_catalogs_compact no disponible, usando fallback:", err);
    }

    // Fallback: descargar seed_ships y seed_tools en paralelo
    try {
        const [{ data: ships }, { data: tools }] = await Promise.all([
            supabase.from('seed_ships').select('*'),
            supabase.from('seed_tools').select('*')
        ]);
        const fallbackData: GameCatalogs = {
            ships: ships || [],
            tools: tools || []
        };
        try {
            localStorage.setItem(
                CATALOGS_CACHE_KEY,
                JSON.stringify({ timestamp: Date.now(), data: fallbackData })
            );
        } catch {}
        return fallbackData;
    } catch (err) {
        console.error("[GD_GAME_CACHE] Error en fallback de catálogos:", err);
        return {};
    }
};

export const preloadGameDataAndAssets = async (
    onProgress: (pct: number, status: string) => void
): Promise<void> => {
    try {
        // 1. Sincronizar catálogo semilla de Clústeres (20%)
        onProgress(15, "CONECTANDO CON LA MATRIZ DE DATOS C.A.N...");
        let clusters = getCachedData('GALAXY_CLUSTERS');
        if (!clusters) {
            const { data } = await supabase.from('seed_galaxy_clusters').select('*');
            if (data) {
                clusters = data;
                setCachedData('GALAXY_CLUSTERS', data);
            }
        }

        // 2. Sincronizar Herramientas y Semillas (40%)
        onProgress(40, "SINCRONIZANDO CATÁLOGOS DE HERRAMIENTAS Y NAVES...");
        let tools = getCachedData('SEED_TOOLS');
        if (!tools) {
            const { data } = await supabase.from('seed_tools').select('*');
            if (data) {
                tools = data;
                setCachedData('SEED_TOOLS', data);
            }
        }

        // 3. Precargar Multimedia en memoria RAM (80%)
        onProgress(65, "CARGANDO TEXTURAS MULTIMEDIA Y INTERFAZ...");
        const imagePromises = CRITICAL_ASSETS.map((src) => {
            return new Promise<void>((resolve) => {
                const img = new Image();
                img.src = src;
                img.onload = () => resolve();
                img.onerror = () => resolve(); // Previene bloqueos por fallos de imagen
            });
        });

        await Promise.all(imagePromises);

        // 4. Finalizar precarga (100%)
        onProgress(100, "SISTEMAS ONLINE. ACCEDIENDO A LA DAPP...");
    } catch (error) {
        console.error("Error durante el Preloader:", error);
        onProgress(100, "INICIANDO EN MODO DIRECTO...");
    }
};

/**
 * 🧠 Caché local de catálogos de skills (matrix_skills_registry y seed_skills) con TTL 24h y proyecciones explícitas (sin SELECT *)
 */
export const getCachedSkillCatalogs = async (): Promise<SkillCatalogsCache> => {
    if (memorySkillCatalogs) {
        return memorySkillCatalogs;
    }

    try {
        const raw = localStorage.getItem(SKILL_CATALOGS_CACHE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Date.now() - parsed.timestamp < CATALOGS_TTL_MS && parsed.data) {
                memorySkillCatalogs = parsed.data;
                return parsed.data;
            }
        }
    } catch {}

    if (skillCatalogsUnavailable) {
        return { registry: [], seeds: [] };
    }

    try {
        const [regRes, seedRes] = await Promise.all([
            supabase
                .from('matrix_skills_registry')
                .select('id, skill_key, category, target_stat, modifier_value, description')
                .limit(200),
            supabase
                .from('seed_skills')
                .select('id, code, name, category, effect_type, effect_value, description')
                .limit(200),
        ]);

        const registry = !regRes.error && Array.isArray(regRes.data) ? regRes.data : [];
        const seeds = !seedRes.error && Array.isArray(seedRes.data) ? seedRes.data : [];

        if (regRes.error && seedRes.error) {
            skillCatalogsUnavailable = true;
        }

        const result: SkillCatalogsCache = { registry, seeds };
        memorySkillCatalogs = result;
        try {
            localStorage.setItem(
                SKILL_CATALOGS_CACHE_KEY,
                JSON.stringify({ timestamp: Date.now(), data: result })
            );
        } catch {}
        return result;
    } catch {
        skillCatalogsUnavailable = true;
        return { registry: [], seeds: [] };
    }
};
