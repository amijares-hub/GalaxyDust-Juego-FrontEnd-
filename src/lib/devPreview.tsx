import React from 'react';
import { MiningSectorConfig, UserDiscoveredStar, ActiveMiningExpedition } from '../services/miningService';

/**
 * 🛡️ SEGURIDAD ESTRICTA:
 * El modo preview EXCLUSIVAMENTE funciona en entorno de desarrollo local
 * y cuando la variable VITE_UI_PREVIEW está explícitamente configurada en 'true'.
 * En compilación de producción (npm run build), import.meta.env.DEV es false
 * y este método retorna incondicionalmente false.
 */
export const isDevPreviewEnabled = (): boolean => {
  return Boolean(import.meta.env.DEV && import.meta.env.VITE_UI_PREVIEW === 'true');
};

/**
 * Detecta si un error devuelto por Supabase o la red corresponde a
 * agotamiento de cuota (HTTP 402, EXCEED_CACHED_EGRESS_QUOTA o similares).
 */
export const isQuotaExceededError = (err: any): boolean => {
  if (!err) return false;
  const msg = String(err?.message || err?.error_description || err?.details || err?.code || '').toLowerCase();
  const status = Number(err?.status || err?.statusCode || 0);
  return (
    status === 402 ||
    msg.includes('402') ||
    msg.includes('exceed_cached_egress_quota') ||
    msg.includes('quota') ||
    msg.includes('payment required')
  );
};

// ── PERFIL DE USUARIO MOCK PARA DEV PREVIEW ──
export const DEV_MOCK_USER_PROFILE = {
  id: 'dev-preview-user-001',
  user_id: 'dev-preview-user-001',
  power_score: '185420',
  gd_coin: '1250000',
  quantum_credit: '45000',
  phantom_coin: '3200',
  halloween_coin: '550',
  xmas_coin: '420',
  valentine_coin: '150',
  metal: '854000',
  crystal: '412000',
  deuterium: '198000',
  dark_matter: '12450',
  omniplate: '340',
  orichaltron: '180',
  lunar_fiber: '95',
  infinite_core: '12',
  primal_token: '5',
  xenoplasm: '32',
  organium: '68',
  mana: '500',
  wood: '1200',
  avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png',
  tutorial_step: 6,
  tutorial_completed: true
};

// ── SECTORES MINABLES MOCK ──
export const DEV_MOCK_MINING_SECTORS: MiningSectorConfig[] = [
  {
    id: 'sec-alpha-01',
    sector_code: 'INARA-01',
    sector_name: 'Inara Prime Core',
    gc: '1',
    galaxy: 'Vía Láctea',
    star_cluster: 'Inara',
    star_system: 'Sistema Centauri',
    is_minable: true,
    base_travel_seconds: 120,
    base_mining_seconds: 600,
    base_return_seconds: 120,
    base_metal_per_cycle: 1500,
    base_crystal_per_cycle: 800,
    production_boost_multiplier: 1.5,
    production_boost_until: new Date(Date.now() + 18 * 3600 * 1000).toISOString()
  },
  {
    id: 'sec-beta-02',
    sector_code: 'ORION-09',
    sector_name: 'Cinturón de Asteroides Betelgeuse',
    gc: '1',
    galaxy: 'Vía Láctea',
    star_cluster: 'Orión',
    star_system: 'Sistema Betelgeuse',
    is_minable: true,
    base_travel_seconds: 240,
    base_mining_seconds: 900,
    base_return_seconds: 240,
    base_metal_per_cycle: 2800,
    base_crystal_per_cycle: 1400,
    production_boost_multiplier: 1.0,
    production_boost_until: null
  },
  {
    id: 'sec-gamma-03',
    sector_code: 'KEPLER-442',
    sector_name: 'Kepler Abisal',
    gc: '2',
    galaxy: 'Andrómeda',
    star_cluster: 'Kepler',
    star_system: 'Kepler-442',
    is_minable: true,
    base_travel_seconds: 360,
    base_mining_seconds: 1200,
    base_return_seconds: 360,
    base_metal_per_cycle: 4200,
    base_crystal_per_cycle: 2300,
    production_boost_multiplier: 2.0,
    production_boost_until: new Date(Date.now() + 12 * 3600 * 1000).toISOString()
  }
];

// ── ESTRELLAS DESCUBIERTAS MOCK ──
export const DEV_MOCK_DISCOVERED_STARS: UserDiscoveredStar[] = [
  {
    star_id: 'star-001',
    discoverer_id: 'dev-preview-user-001',
    user_id: 'dev-preview-user-001',
    star_name: 'Inara Prime Core',
    sector_coordinates: 'GC-1 [12:44:09]',
    cluster: 'Inara',
    discovery_order: 1,
    discovered_at: new Date(Date.now() - 7 * 86400 * 1000).toISOString()
  },
  {
    star_id: 'star-002',
    discoverer_id: 'dev-preview-user-001',
    user_id: 'dev-preview-user-001',
    star_name: 'Cinturón de Asteroides Betelgeuse',
    sector_coordinates: 'GC-1 [88:12:30]',
    cluster: 'Orión',
    discovery_order: 2,
    discovered_at: new Date(Date.now() - 3 * 86400 * 1000).toISOString()
  },
  {
    star_id: 'star-003',
    discoverer_id: 'dev-preview-user-001',
    user_id: 'dev-preview-user-001',
    star_name: 'Kepler Abisal',
    sector_coordinates: 'GC-2 [04:19:82]',
    cluster: 'Kepler',
    discovery_order: 3,
    discovered_at: new Date(Date.now() - 1 * 86400 * 1000).toISOString()
  }
];

// ── EXPEDICIONES MINERAS ACTIVAS MOCK (DIFERENTES FASES) ──
const now = Date.now();
export const DEV_MOCK_MINING_EXPEDITIONS: ActiveMiningExpedition[] = [
  // 1. En fase de tránsito de ida (TRAVELING / VIAJANDO)
  {
    id: 'mock-exp-001',
    user_id: 'dev-preview-user-001',
    fleet_name: 'Escuadrón Taladro Alfa',
    sector_name: 'Inara Prime Core',
    galaxy_cluster: 'Inara',
    status: 'IN_TRANSIT',
    expedition_mode: 'MINING',
    launch_time: new Date(now - 30 * 1000).toISOString(),
    started_at: new Date(now - 30 * 1000).toISOString(),
    mining_started_at: null,
    mining_ends_at: null,
    return_started_at: null,
    estimated_return_time: new Date(now + (90 + 600 + 120) * 1000).toISOString(),
    expires_at: null,
    ship_id: 'ship-mock-1',
    tool_id: 'tool-mock-1',
    equipped_assets: [
      { id: 'ship-mock-1', name: 'Fragata Minera Titán', type: 'Naves', avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png' },
      { id: 'tool-mock-1', name: 'Láser de Plasma Mk-II', type: 'Tools', avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png' }
    ],
    expedition_snapshot: { travel_time_seconds: 120, mining_duration_seconds: 600, return_time_seconds: 120 },
    calculated_min_metal: 1800,
    calculated_max_metal: 2600,
    calculated_min_crystal: 900,
    calculated_max_crystal: 1400,
    pending_metal: 0,
    pending_crystal: 0,
    pending_drops: null,
    banked_metal: 0,
    banked_crystal: 0,
    banked_drops: null,
    extracted_metal: 0,
    extracted_crystal: 0,
    reward_details: null,
    is_claimed: false,
    recalled_at: null
  },
  // 2. En fase de extracción activa (MINING / MINANDO)
  {
    id: 'mock-exp-002',
    user_id: 'dev-preview-user-001',
    fleet_name: 'Flota Martillo Estelar',
    sector_name: 'Cinturón de Asteroides Betelgeuse',
    galaxy_cluster: 'Orión',
    status: 'MINING',
    expedition_mode: 'MINING',
    launch_time: new Date(now - (240 + 350) * 1000).toISOString(),
    started_at: new Date(now - (240 + 350) * 1000).toISOString(),
    mining_started_at: new Date(now - 350 * 1000).toISOString(),
    mining_ends_at: new Date(now + 550 * 1000).toISOString(),
    return_started_at: null,
    estimated_return_time: new Date(now + (550 + 240) * 1000).toISOString(),
    expires_at: null,
    ship_id: 'ship-mock-2',
    tool_id: 'tool-mock-2',
    equipped_assets: [
      { id: 'ship-mock-2', name: 'Nave de Carga Clase Orión', type: 'Naves', avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png' },
      { id: 'tool-mock-2', name: 'Extractor Sónico Pesado', type: 'Tools', avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png' }
    ],
    expedition_snapshot: { travel_time_seconds: 240, mining_duration_seconds: 900, return_time_seconds: 240 },
    calculated_min_metal: 3200,
    calculated_max_metal: 4800,
    calculated_min_crystal: 1600,
    calculated_max_crystal: 2400,
    pending_metal: 1250,
    pending_crystal: 620,
    pending_drops: null,
    banked_metal: 0,
    banked_crystal: 0,
    banked_drops: null,
    extracted_metal: 0,
    extracted_crystal: 0,
    reward_details: null,
    is_claimed: false,
    recalled_at: null
  },
  // 3. Completada y lista para reclamar (FINISHED / CLAIM READY)
  {
    id: 'mock-exp-003',
    user_id: 'dev-preview-user-001',
    fleet_name: 'Cosechador Cuántico 7',
    sector_name: 'Kepler Abisal',
    galaxy_cluster: 'Kepler',
    status: 'FINISHED',
    expedition_mode: 'MINING',
    launch_time: new Date(now - (360 + 1200 + 360 + 100) * 1000).toISOString(),
    started_at: new Date(now - (360 + 1200 + 360 + 100) * 1000).toISOString(),
    mining_started_at: new Date(now - (1200 + 360 + 100) * 1000).toISOString(),
    mining_ends_at: new Date(now - (360 + 100) * 1000).toISOString(),
    return_started_at: new Date(now - (360 + 100) * 1000).toISOString(),
    estimated_return_time: new Date(now - 100 * 1000).toISOString(),
    expires_at: null,
    ship_id: 'ship-mock-3',
    tool_id: 'tool-mock-3',
    equipped_assets: [
      { id: 'ship-mock-3', name: 'Acorazado Abisal Leviatán', type: 'Naves', avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png' },
      { id: 'tool-mock-3', name: 'Taladro de Taquiones', type: 'Tools', avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png' }
    ],
    expedition_snapshot: { travel_time_seconds: 360, mining_duration_seconds: 1200, return_time_seconds: 360 },
    calculated_min_metal: 8400,
    calculated_max_metal: 11500,
    calculated_min_crystal: 4600,
    calculated_max_crystal: 6200,
    pending_metal: 0,
    pending_crystal: 0,
    pending_drops: null,
    banked_metal: 9800,
    banked_crystal: 5400,
    banked_drops: { dark_matter: 250 },
    extracted_metal: 9800,
    extracted_crystal: 5400,
    reward_details: { metal: 9800, crystal: 5400, dark_matter: 250 },
    is_claimed: false,
    recalled_at: null
  }
];

// ── NAVES Y HERRAMIENTAS DISPONIBLES EN INVENTARIO MOCK ──
export const DEV_MOCK_SHIPS = [
  {
    id: 'ship-mock-avail-1',
    seed_id: '101',
    name: 'Interceptor Sombra Solar',
    type: 'Naves',
    rarity: 'Rare',
    avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png',
    power: 1450,
    quantity: 1
  },
  {
    id: 'ship-mock-avail-2',
    seed_id: '102',
    name: 'Crucero Pesado Dragón del Vacío',
    type: 'Naves',
    rarity: 'Epic',
    avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png',
    power: 3200,
    quantity: 1
  },
  {
    id: 'ship-mock-avail-3',
    seed_id: '103',
    name: 'Explorador Neutrino v4',
    type: 'Naves',
    rarity: 'Legendary',
    avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png',
    power: 4900,
    quantity: 1
  }
];

export const DEV_MOCK_TOOLS = [
  {
    id: 'tool-mock-avail-1',
    seed_id: '201',
    name: 'Desintegrador Iónico Portátil',
    type: 'Tools',
    rarity: 'Rare',
    avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png',
    quantity: 1
  },
  {
    id: 'tool-mock-avail-2',
    seed_id: '202',
    name: 'Taladro Gravitatorio Cuántico',
    type: 'Tools',
    rarity: 'Legendary',
    avatar_url: 'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Phatom%20Station/Skin%20Original/image%20(18).png',
    quantity: 1
  }
];

// ── VUELOS ACTIVOS MOCK PARA HOMEPAGE Y EXPEDITIONSVIEW ──
export const DEV_MOCK_ACTIVE_FLIGHTS = [
  {
    id: 'flight-mock-01',
    user_id: 'dev-preview-user-001',
    fleet_name: 'Vanguardia Nebular',
    sector_name: 'Inara Prime Core',
    status: 'IN_TRANSIT',
    departure_time: new Date(now - 120 * 1000).toISOString(),
    estimated_return_time: new Date(now + 480 * 1000).toISOString(),
    duration_hours: 0.16,
    risk_factor: 0.1,
    fleet_composition: [{ ship_name: 'Interceptor Sombra Solar', count: 1 }],
    rewards_claimed: false,
    progress_percentage: 20
  },
  {
    id: 'flight-mock-02',
    user_id: 'dev-preview-user-001',
    fleet_name: 'Flota Minera Titán',
    sector_name: 'Cinturón Betelgeuse',
    status: 'MINING',
    departure_time: new Date(now - 300 * 1000).toISOString(),
    estimated_return_time: new Date(now + 600 * 1000).toISOString(),
    duration_hours: 0.25,
    risk_factor: 0.2,
    fleet_composition: [{ ship_name: 'Fragata Minera Titán', count: 1 }],
    rewards_claimed: false,
    progress_percentage: 50
  }
];

// ── CLUSTERS Y SECTORES MOCK PARA EXPEDITIONSVIEW ──
export const DEV_MOCK_GC_LIST = [
  {
    id: 1,
    name: 'INARA PRIME',
    description: 'Sector rico en asteroides metálicos y cristales de alta densidad.',
    sectors: [
      { id: 'inara-sec-1', name: 'Inara Alfa', level: 1, min_power: 1000, risk: 'BAJO' },
      { id: 'inara-sec-2', name: 'Inara Beta', level: 2, min_power: 2500, risk: 'MEDIO' },
      { id: 'inara-sec-3', name: 'Inara Gamma', level: 3, min_power: 5000, risk: 'ALTO' }
    ]
  },
  {
    id: 2,
    name: 'ORION DEEP REACH',
    description: 'Frontera exterior de Betelgeuse con reservas raras de materia oscura.',
    sectors: [
      { id: 'orion-sec-1', name: 'Nebulosa Orion', level: 4, min_power: 8000, risk: 'EXTREMO' }
    ]
  }
];

/**
 * 🟡 BANNER HUD VISUAL PARA IDENTIFICAR EL MODO PREVIEW
 * Se renderiza sólo en desarrollo si VITE_UI_PREVIEW === 'true'
 */
export const DevPreviewBanner: React.FC<{ viewName?: string }> = ({ viewName }) => {
  if (!isDevPreviewEnabled()) return null;

  return (
    <div className="w-full bg-gradient-to-r from-amber-950/90 via-amber-900/90 to-yellow-950/90 border-b border-amber-500/50 px-4 py-1.5 flex items-center justify-between text-[10px] font-mono text-amber-200 shadow-lg relative z-50">
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping inline-block" />
        <span className="font-bold tracking-wider text-amber-300 uppercase">
          MODO PREVIEW DEV ACTIVO {viewName ? `[${viewName}]` : ''}
        </span>
        <span className="hidden sm:inline text-amber-400/80">
          | Datos en memoria activos por restricción de cuota Supabase (RPCs desactivados)
        </span>
      </div>
      <div className="flex items-center gap-2 text-[9px] text-amber-300/70">
        <span className="bg-amber-950/80 px-2 py-0.5 rounded border border-amber-600/40">
          VITE_UI_PREVIEW=true
        </span>
      </div>
    </div>
  );
};
