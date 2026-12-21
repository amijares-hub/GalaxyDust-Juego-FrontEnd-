import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  BarChart2,
  Globe,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Shield,
  Info,
  BatteryCharging,
  CheckSquare,
  Square,
  Cpu,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { CanAssetsModal, CanAssetItem, CanAssetCategory } from './CanAssetsModal';
import { miningService, CANProductionReport } from '../services/miningService';
import {
  SciFiCraftingIcon,
  SciFiSpeedIcon,
  SciFiWeaponIcon,
  SciFiNodeIcon,
  SciFiAtomIcon,
  SciFiLaserIcon,
  SciFiTimerIcon,
} from './SciFiIcons';
import { useTutorialStore } from '../store/useTutorialStore';
import { getCachedSkillCatalogs } from '../lib/gameCache';
import { isDevPreviewEnabled } from '../lib/devPreview';

let canModifiersRpcUnavailable = false;

interface CanViewProps {
  triggerNotification?: (text: string, e?: any) => void;
}

interface ExtendedCanAssetItem extends CanAssetItem {
  bonusValue: number;
  bonusLabel: string;
  slotGroup: 'ESTRUCTURAS' | 'TECNOLOGÍAS' | 'ARMAMENTO';
}

interface ActiveSkillItem {
  id: string;
  source: 'CAN' | 'STRUCTURE' | 'TECH' | 'BADGE';
  assetName: string;
  assetImageUrl?: string;
  level?: number;
  rarity?: 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
  effectTitle: string;
  effectDescription: string;
}

interface DiscoveredStar {
  id: string;
  star_id: string;
  star_name: string;
  cluster: string;
  discovery_order: number;
  reward_details?: {
    gd_coin?: number;
    dark_matter?: number;
    title?: string;
  };
  discovered_at: string;
}

export const GalaxyFrame: React.FC<{
  children: React.ReactNode;
  className?: string;
  innerPadding?: string;
}> = ({ children, className = '', innerPadding = 'p-3 sm:p-4' }) => {
  return (
    <div
      className={`relative bg-[#050c14]/95 border border-cyan-500/30 rounded-lg transition-colors duration-200 text-white shadow-[inset_0_1px_0_rgba(0,242,255,0.08)] ${className}`}
    >
      <div className={`relative z-10 h-full w-full ${innerPadding}`}>{children}</div>
    </div>
  );
};

const SKILLS_PER_PAGE = 5;

export const CanView: React.FC<CanViewProps> = ({ triggerNotification }) => {
  const { t } = useTranslation();
  const { playSfx } = useAudioEngine();

  const isTutActive = useTutorialStore((s) => s.isActive);
  const tutStep = useTutorialStore((s) => s.currentStep);
  const tutAdvancing = useTutorialStore((s) => s.isAdvancing);

  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [commanderName, setCommanderName] = useState<string>('AMIJARES');
  const [canLevel, setCanLevel] = useState<number>(1);
  const [galacticPower, setGalacticPower] = useState<number>(0);
  const [requiredFundsPsm, setRequiredFundsPsm] = useState<number>(12000);
  const [stationOperational, setStationOperational] = useState<boolean>(true);
  const [hideUnequipped, setHideUnequipped] = useState<boolean>(false);
  const [isUpgrading, setIsUpgrading] = useState<boolean>(false);
  const [, setLoading] = useState<boolean>(true);

  const [activeModalCategory, setActiveModalCategory] = useState<CanAssetCategory | null>(null);
  const [showAmiModal, setShowAmiModal] = useState<boolean>(false);
  const [showStatsModal, setShowStatsModal] = useState<boolean>(false);
  const [showSkillsModal, setShowSkillsModal] = useState<boolean>(false);
  const [skillsModalFilter, setSkillsModalFilter] = useState<
    'ALL' | 'CAN' | 'STRUCTURE' | 'TECH' | 'BADGE'
  >('ALL');
  const [skillsPage, setSkillsPage] = useState<number>(1);

  const [hoveredAsset, setHoveredAsset] = useState<ExtendedCanAssetItem | null>(null);
  const [activeFlightsCount, setActiveFlightsCount] = useState<number>(0);
  const [canAssetsList, setCanAssetsList] = useState<ExtendedCanAssetItem[]>([]);
  const [totalDiscoveredStars, setTotalDiscoveredStars] = useState<number>(0);
  const [activeSkills, setActiveSkills] = useState<ActiveSkillItem[]>([]);
  const [discoveredStars, setDiscoveredStars] = useState<DiscoveredStar[]>([]);

  const [canMetrics, setCanMetrics] = useState<CANProductionReport>({
    energyProduced: 0,
    energyRequired: 0,
    energyEfficiency: 1.0,
    hourlyProduction: { metal: 0, crystal: 0, deuterium: 0, dark_matter: 0 },
    storageLimits: { metal: 10000, crystal: 5000, deuterium: 2500, dark_matter: 100 },
  });

  const getSkillIcon = (source: string, desc: string = '') => {
    const lower = desc.toLowerCase();
    if (lower.includes('escudo') || lower.includes('defensa') || lower.includes('shield')) {
      return <Shield className="w-3.5 h-3.5 text-cyan-300 shrink-0" />;
    }
    if (lower.includes('ataque') || lower.includes('arma') || lower.includes('daño')) {
      return <SciFiWeaponIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    }
    if (lower.includes('velocidad') || lower.includes('flota') || lower.includes('tránsito')) {
      return <SciFiSpeedIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    }
    if (
      lower.includes('extracción') ||
      lower.includes('minado') ||
      lower.includes('metal') ||
      lower.includes('cristal')
    ) {
      return <SciFiCraftingIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" />;
    }
    if (lower.includes('láser') || lower.includes('energía')) {
      return <SciFiLaserIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    }
    if (lower.includes('tiempo')) {
      return <SciFiTimerIcon className="w-3.5 h-3.5 text-indigo-400 shrink-0" />;
    }

    switch (source) {
      case 'CAN':
        return <SciFiNodeIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
      case 'STRUCTURE':
        return <SciFiCraftingIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      case 'TECH':
        return <SciFiAtomIcon className="w-3.5 h-3.5 text-purple-400 shrink-0" />;
      case 'BADGE':
        return <SciFiLaserIcon className="w-3.5 h-3.5 text-cyan-300 shrink-0" />;
      default:
        return <SciFiNodeIcon className="w-3.5 h-3.5 text-cyan-400 shrink-0" />;
    }
  };

  const parseSkillsFromSeed = (
    seed: any,
    defaultType: string,
    defaultBonus: number
  ): string[] => {
    if (!seed) return [`Efecto pasivo de ${defaultType} (+${defaultBonus}%)`];

    if (seed.skills) {
      if (Array.isArray(seed.skills) && seed.skills.length > 0) return seed.skills.map(String);
      if (typeof seed.skills === 'object' && seed.skills !== null) {
        const entries = Object.entries(seed.skills);
        if (entries.length > 0) {
          return entries.map(([k, v]) => `${k.toUpperCase().replace(/_/g, ' ')}: +${v}`);
        }
      }
      if (typeof seed.skills === 'string' && seed.skills.trim() !== '') {
        try {
          const parsed = JSON.parse(seed.skills);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(String);
          if (typeof parsed === 'object' && parsed !== null) {
            return Object.entries(parsed).map(
              ([k, v]) => `${k.toUpperCase().replace(/_/g, ' ')}: +${v}`
            );
          }
        } catch {
          return [seed.skills];
        }
      }
    }

    const bonus = seed.power_score_base || seed.mining_bonus || seed.effect || defaultBonus;
    const desc = seed.description || 'Efecto táctico activo en red';
    return [`${desc} (+${bonus}%)`];
  };

  const fetchCanData = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) return;

      setCurrentUserId(user.id);

      const [
        calculatedMetrics,
        { data: profile },
        { count: flights },
        { data: strFallback },
        { data: seedStr },
        { data: techFallback },
        { data: seedTech },
        { data: bUnlockedData, error: bUnlockedErr },
        { count: starsCount },
        { data: starsData },
      ] = await Promise.all([
        miningService.calculateUserCANMetrics(user.id),
        supabase
          .from('user_profiles')
          .select('id, username, level, power_score')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('active_expeditions')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .neq('status', 'CLAIMED'),
        supabase.from('user_structures').select('*').eq('user_id', user.id).limit(100),
        supabase.from('seed_structures').select('*').limit(200),
        supabase.from('user_technologies').select('*').eq('user_id', user.id).limit(100),
        supabase.from('seed_technologies').select('*').limit(200),
        supabase
          .from('user_badges_unlocked')
          .select('*, seed_badges(*)')
          .eq('user_id', user.id)
          .limit(100),
        supabase
          .from('user_discovered_stars')
          .select('star_id', { count: 'exact', head: true })
          .eq('discoverer_id', user.id),
        supabase
          .from('user_discovered_stars')
          .select('*')
          .eq('discoverer_id', user.id)
          .order('created_at', { ascending: false })
          .limit(50),
      ]);

      setCanMetrics(calculatedMetrics);

      const resolvedName =
        (profile as any)?.username ||
        user.user_metadata?.username ||
        user.email?.split('@')[0] ||
        'AMIJARES';
      setCommanderName(String(resolvedName).toUpperCase());

      const lvl = Number((profile as any)?.level || 1);
      setCanLevel(lvl);
      setRequiredFundsPsm(lvl * 12000);
      setActiveFlightsCount(flights || 0);

      const unifiedAssets: ExtendedCanAssetItem[] = [];

      const seedMap = new Map((seedStr || []).map((s: any) => [String(s.id), s]));
      const rawStructures = (strFallback || []).map((row: any) => ({
        ...row,
        seed_structures: seedMap.get(String(row.structure_id || row.building_id)),
      }));

      rawStructures.forEach((s: any) => {
        const seed = s.seed_structures;
        const bonus = Number(seed?.power_score_base || 10);
        const name = seed?.structure_name || seed?.name || `Estructura #${s.id}`;
        unifiedAssets.push({
          id: String(s.id),
          name,
          category: 'STRUCTURES',
          sourceTable: 'user_structures',
          rarity: seed?.rarity || 'COMÚN',
          level: s.current_level || 1,
          effect:
            seed?.description || `Bonificación activa: +${bonus}% a la producción de la base.`,
          image_url: seed?.image_url,
          equipped: s.is_equipped === true,
          bonusValue: bonus,
          bonusLabel:
            seed?.description || `Bonificación activa: +${bonus}% a la producción de la base.`,
          slotGroup: 'ESTRUCTURAS',
        });
      });

      const seedTechMap = new Map((seedTech || []).map((s: any) => [String(s.id), s]));
      const rawTech = (techFallback || []).map((row: any) => ({
        ...row,
        seed_technologies: seedTechMap.get(String(row.technology_id)),
      }));

      rawTech.forEach((tRow: any) => {
        const seed = tRow.seed_technologies;
        const bonus = Number(seed?.power_score_base || 15);
        const name = seed?.technology_name || seed?.name || `Tecnología #${tRow.id}`;
        unifiedAssets.push({
          id: String(tRow.id),
          name,
          category: 'TECH',
          sourceTable: 'user_technologies',
          rarity: seed?.rarity || 'RARO',
          level: tRow.current_level || 1,
          effect:
            seed?.description || `Bonificación activa: +${bonus}% en investigación y sistemas.`,
          image_url: seed?.image_url,
          equipped: tRow.is_equipped === true,
          bonusValue: bonus,
          bonusLabel:
            seed?.description || `Bonificación activa: +${bonus}% en investigación y sistemas.`,
          slotGroup: 'TECNOLOGÍAS',
        });
      });

      let rawBadges: any[] = [];
      if (!bUnlockedErr && Array.isArray(bUnlockedData) && bUnlockedData.length > 0) {
        rawBadges = bUnlockedData;
      } else {
        const { data: bData } = await supabase
          .from('user_badges')
          .select('*, seed_badges(*)')
          .eq('user_id', user.id)
          .limit(100);
        rawBadges = bData || [];
      }

      rawBadges.forEach((b: any) => {
        const seed = b.seed_badges;
        const bonus = Number(seed?.mining_bonus || 20);
        const name = seed?.name || `Insignia #${b.badge_id}`;
        const catLower = String(seed?.category || seed?.slot || name).toLowerCase();
        const isArmament = catLower.includes('laser') || catLower.includes('arm');
        unifiedAssets.push({
          id: String(b.id),
          name,
          category: 'BADGES',
          sourceTable: bUnlockedErr ? 'user_badges' : 'user_badges_unlocked',
          rarity: seed?.rarity || 'ÉPICO',
          level: b.current_level || 1,
          effect: seed?.description || `Bonificación activa: +${bonus}% en rendimiento táctico.`,
          image_url: seed?.image_url,
          equipped: b.is_equipped === true,
          bonusValue: bonus,
          bonusLabel: seed?.description || `Bonificación activa: +${bonus}% en rendimiento táctico.`,
          slotGroup: isArmament ? 'ARMAMENTO' : 'TECNOLOGÍAS',
        });
      });

      setCanAssetsList(unifiedAssets);

      let calculatedPower = lvl * 1000;
      unifiedAssets
        .filter((a) => a.equipped)
        .forEach((a) => {
          calculatedPower += Number(a.bonusValue || 150) * 10;
        });
      if ((profile as any)?.power_score && Number((profile as any).power_score) > calculatedPower) {
        calculatedPower = Number((profile as any).power_score);
      }
      setGalacticPower(calculatedPower);

      setTotalDiscoveredStars(starsCount || 0);
      setDiscoveredStars(
        Array.isArray(starsData) && starsData.length > 0
          ? starsData.map((s: any) => ({
              id: s.id,
              star_id: s.star_id || s.id,
              star_name: s.star_name || 'SISTEMA SOLAR',
              cluster: s.cluster || 'INARA',
              discovery_order: Number(s.discovery_order || 1),
              reward_details: s.reward_details || {},
              discovered_at: new Date(s.created_at || Date.now()).toLocaleDateString(),
            }))
          : []
      );

      const skillsToParse: ActiveSkillItem[] = [
        {
          id: 'sk-can-1',
          source: 'CAN',
          assetName: 'C.A.N. MATRIX LEVEL',
          effectTitle: 'Producción Global',
          effectDescription: `+${lvl * 5}% Producción Diaria de Recursos`,
        },
        {
          id: 'sk-can-2',
          source: 'CAN',
          assetName: 'C.A.N. MATRIX LEVEL',
          effectTitle: 'Slots Tácticos Adicionales',
          effectDescription: `+${lvl * 2} Espacios de Almacenamiento Táctico`,
        },
      ];

      rawStructures
        .filter((s: any) => s.is_equipped === true)
        .forEach((item: any) => {
          const seed = item.seed_structures || {};
          const parsed = parseSkillsFromSeed(seed, 'Estructura', 10);
          parsed.forEach((skText, idx) => {
            skillsToParse.push({
              id: `sk-str-${item.id}-${idx}`,
              source: 'STRUCTURE',
              assetName: seed.structure_name || seed.name || `Estructura #${item.id}`,
              assetImageUrl: seed.image_url,
              rarity: 'EPIC',
              level: item.current_level || 1,
              effectTitle: seed.structure_name || 'Estructura Activa',
              effectDescription: skText,
            });
          });
        });

      rawTech
        .filter((tRow: any) => tRow.is_equipped === true)
        .forEach((item: any) => {
          const seed = item.seed_technologies || {};
          const parsed = parseSkillsFromSeed(seed, 'Tecnología', 15);
          parsed.forEach((skText, idx) => {
            skillsToParse.push({
              id: `sk-tech-${item.id}-${idx}`,
              source: 'TECH',
              assetName: seed.technology_name || seed.name || `Tecnología #${item.id}`,
              assetImageUrl: seed.image_url,
              rarity: 'RARE',
              level: item.current_level || 1,
              effectTitle: seed.technology_name || 'Tecnología Activa',
              effectDescription: skText,
            });
          });
        });

      rawBadges
        .filter((b: any) => b.is_equipped === true)
        .forEach((item: any) => {
          const seed = item.seed_badges || {};
          const parsed = parseSkillsFromSeed(seed, 'Insignia', 20);
          parsed.forEach((skText, idx) => {
            skillsToParse.push({
              id: `sk-bdg-${item.id}-${idx}`,
              source: 'BADGE',
              assetName: seed.name || `Insignia #${item.badge_id || item.id}`,
              assetImageUrl: seed.image_url,
              rarity: 'LEGENDARY',
              effectTitle: seed.name || 'Insignia Activa',
              effectDescription: skText,
            });
          });
        });

      try {
        const [skillCatalogs, licRes] = await Promise.all([
          getCachedSkillCatalogs(),
          isDevPreviewEnabled()
            ? Promise.resolve({ data: [] as any[], error: null })
            : supabase
                .from('user_licenses')
                .select('id, license_id, is_active')
                .eq('user_id', user.id)
                .limit(50),
        ]);

        const regByKey = new Map<string, any>();
        (skillCatalogs.registry || []).forEach((r: any) => {
          if (r?.skill_key) regByKey.set(String(r.skill_key).toUpperCase(), r);
        });
        (skillCatalogs.seeds || []).forEach((s: any) => {
          if (s?.code) regByKey.set(String(s.code).toUpperCase(), s);
        });

        const userLicenses = Array.isArray(licRes?.data)
          ? licRes.data.filter((l: any) => l?.is_active !== false)
          : [];
        if (userLicenses.length > 0) {
          const hasRefineryT1 = userLicenses.some((l: any) =>
            String(l?.license_id || l?.id || '')
              .toLowerCase()
              .includes('lic_refinery_permit_t1')
          );
          if (hasRefineryT1) {
            const regMeta = regByKey.get('LIC_REFINERY_PERMIT_T1');
            skillsToParse.push({
              id: 'sk-lic-refinery-t1',
              source: 'TECH',
              assetName: 'LICENCIA // REFINERY PERMIT T1',
              rarity: 'RARE',
              effectTitle: regMeta?.name || 'Permiso de Refinería T1 (license_group)',
              effectDescription:
                regMeta?.description ||
                'Desbloquea bonificaciones de refinado y procesamiento T1 (Al final)',
            });
          }
        }

        if (!canModifiersRpcUnavailable && !isDevPreviewEnabled()) {
          const { data: modData, error: modErr } = await supabase.rpc(
            'compute_can_and_license_modifiers',
            {
              p_user_id: user.id,
            }
          );

          if (modErr) {
            const msg = String(modErr.message || '').toLowerCase();
            if (
              msg.includes('could not find') ||
              msg.includes('does not exist') ||
              modErr.code === '42883'
            ) {
              canModifiersRpcUnavailable = true;
            }
          } else if (modData && typeof modData === 'object') {
            const modList: any[] = Array.isArray((modData as any).modifiers)
              ? (modData as any).modifiers
              : Array.isArray(modData)
              ? (modData as any)
              : [];
            modList.forEach((m: any, idx: number) => {
              const key = String(m?.skill_key || m?.code || `MOD-${idx}`);
              const keyLower = key.toLowerCase();
              const isLicenseMod = Boolean(m?.license_group) || keyLower.startsWith('lic_');
              if (isLicenseMod && userLicenses.length === 0) return;

              const regMeta = regByKey.get(key.toUpperCase());
              const desc = String(
                m?.description || regMeta?.description || 'Modificador activo C.A.N. / Licencia'
              );
              const timing = desc.toLowerCase().includes('inicio')
                ? 'Al inicio'
                : desc.toLowerCase().includes('ciclo')
                ? 'Por ciclo'
                : 'Al final';
              skillsToParse.push({
                id: `sk-can-mod-${idx}-${key}`,
                source: isLicenseMod ? 'TECH' : 'CAN',
                assetName: isLicenseMod
                  ? `LICENCIA [${m?.license_group || 'ACTIVA'}]`
                  : 'MODIFICADOR C.A.N.',
                rarity: 'EPIC',
                effectTitle: `${key} (${timing})`,
                effectDescription: desc,
              });
            });
          }
        }
      } catch (block4Err) {
        console.warn('[CAN] Aviso al cruzar modificadores Bloque 4:', block4Err);
      }

      setActiveSkills(skillsToParse);
    } catch (err) {
      console.error('Error al cargar C.A.N.:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCanData();
  }, [fetchCanData]);

  const handleToggleAssetEquip = async (asset: CanAssetItem, nextEquipped: boolean) => {
    const uid = currentUserId || (await supabase.auth.getUser()).data.user?.id;
    if (!uid) return;

    const tableName =
      asset.sourceTable ||
      (asset.category === 'STRUCTURES'
        ? 'user_structures'
        : asset.category === 'TECH'
        ? 'user_technologies'
        : 'user_badges_unlocked');

    const { data, error } = await supabase.rpc('toggle_can_asset_equip_secure', {
      p_user_id: uid,
      p_table_name: tableName,
      p_asset_id: asset.id,
      p_equip_status: nextEquipped,
    });

    if (error) {
      playSfx(300);
      triggerNotification?.(`⛔ ERROR AL ACTUALIZAR ACTIVO: ${error.message}`);
      return;
    }

    if (data && data.success === false) {
      playSfx(300);
      triggerNotification?.(`⛔ ${data.error || 'No se pudo cambiar el estado del activo.'}`);
      return;
    }

    playSfx(880);
    triggerNotification?.(
      nextEquipped ? `✅ ${asset.name} EQUIPADO` : `↩️ ${asset.name} DESEQUIPADO`
    );
    await fetchCanData();
  };

  const handleUpgradeCan = async () => {
    if (isUpgrading) return;
    setIsUpgrading(true);
    playSfx(880);

    try {
      const { data, error } = await supabase.rpc('upgrade_can_node_secure');
      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(data.error || 'No se pudo elevar el nodo C.A.N.');
      }

      playSfx(1200);
      setCanLevel(Number(data.new_level || canLevel + 1));
      setGalacticPower(Number(data.new_power || galacticPower));
      setRequiredFundsPsm(Number(data.new_level || canLevel + 1) * 12000);

      triggerNotification?.(`⚡ NODO C.A.N. ELEVADO A NIVEL ${data.new_level} CON ÉXITO`);
      await fetchCanData();
    } catch (err: any) {
      console.error('Error al subir nivel C.A.N.:', err);
      playSfx(300);
      triggerNotification?.(`⛔ ERROR AL ELEVAR NODO: ${err.message}`);
    } finally {
      setIsUpgrading(false);
    }
  };

  const equippedStructures = useMemo(
    () => canAssetsList.filter((a) => a.category === 'STRUCTURES' && a.equipped),
    [canAssetsList]
  );
  const equippedTech = useMemo(
    () => canAssetsList.filter((a) => a.category === 'TECH' && a.equipped),
    [canAssetsList]
  );
  const equippedBadges = useMemo(
    () => canAssetsList.filter((a) => a.category === 'BADGES' && a.equipped),
    [canAssetsList]
  );

  const galleryStructures = useMemo(
    () =>
      canAssetsList.filter(
        (a) => a.slotGroup === 'ESTRUCTURAS' && (!hideUnequipped || a.equipped)
      ),
    [canAssetsList, hideUnequipped]
  );
  const galleryTech = useMemo(
    () =>
      canAssetsList.filter(
        (a) => a.slotGroup === 'TECNOLOGÍAS' && (!hideUnequipped || a.equipped)
      ),
    [canAssetsList, hideUnequipped]
  );
  const galleryArmament = useMemo(
    () =>
      canAssetsList.filter(
        (a) => a.slotGroup === 'ARMAMENTO' && (!hideUnequipped || a.equipped)
      ),
    [canAssetsList, hideUnequipped]
  );

  const totalEquippedCount =
    equippedStructures.length + equippedTech.length + equippedBadges.length;

  const filteredSkillsForModal = useMemo(() => {
    if (skillsModalFilter === 'ALL') return activeSkills;
    return activeSkills.filter((s) => s.source === skillsModalFilter);
  }, [activeSkills, skillsModalFilter]);

  const totalSkillsPages = useMemo(() => {
    return Math.ceil(filteredSkillsForModal.length / SKILLS_PER_PAGE) || 1;
  }, [filteredSkillsForModal]);

  const currentSkillsPage = useMemo(() => {
    return Math.min(Math.max(1, skillsPage), totalSkillsPages);
  }, [skillsPage, totalSkillsPages]);

  const paginatedSkillsForModal = useMemo(() => {
    const start = (currentSkillsPage - 1) * SKILLS_PER_PAGE;
    return filteredSkillsForModal.slice(start, start + SKILLS_PER_PAGE);
  }, [filteredSkillsForModal, currentSkillsPage]);

  const handleFilterChange = (tabId: 'ALL' | 'CAN' | 'STRUCTURE' | 'TECH' | 'BADGE') => {
    playSfx(660);
    setSkillsModalFilter(tabId);
    setSkillsPage(1);
  };

  const dailyMetal = Math.round((canMetrics.hourlyProduction.metal || 0) * 24);
  const dailyCrystal = Math.round((canMetrics.hourlyProduction.crystal || 0) * 24);
  const dailyEnergy = Math.round((canMetrics.energyProduced || 0) * 24);

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringRatio = Math.min(1, Math.max(0.22, canLevel / 10));
  const ringDashoffset = ringCircumference * (1 - ringRatio);

  const renderSlotCard = (asset: ExtendedCanAssetItem, accent: 'amber' | 'purple' | 'cyan') => {
    const isSelected = hoveredAsset?.id === asset.id;
    const badgeTone =
      accent === 'purple'
        ? 'bg-purple-950/80 border-purple-400/50 text-purple-300'
        : accent === 'cyan'
        ? 'bg-cyan-950/80 border-cyan-400/50 text-cyan-300'
        : 'bg-cyan-950/70 border-cyan-500/40 text-cyan-200';

    return (
      <button
        key={asset.id}
        type="button"
        onMouseEnter={() => setHoveredAsset(asset)}
        onClick={() => {
          playSfx(660);
          setHoveredAsset(asset);
        }}
        className={`w-[114px] shrink-0 rounded-lg border p-2 flex flex-col justify-between transition-colors cursor-pointer text-left ${
          isSelected
            ? 'bg-[#0a1d2b] border-cyan-300 shadow-[0_0_12px_rgba(0,242,255,0.22)]'
            : asset.equipped
            ? 'bg-[#07111a]/95 border-cyan-500/20 hover:border-cyan-400/50'
            : 'bg-[#04080e]/70 border-slate-700/40 opacity-60 hover:opacity-90'
        }`}
      >
        <div className="flex items-center justify-between w-full text-[8px] font-bold">
          <span className={`px-1 py-0.2 rounded border ${badgeTone}`}>
            {String(asset.rarity || 'C').charAt(0).toUpperCase()}
          </span>
          <span className="px-1.5 py-0.2 rounded bg-amber-950/75 border border-amber-400/50 text-amber-300 font-black">
            LV {asset.level || 1}
          </span>
        </div>

        <div className="my-2 h-8 w-full rounded bg-[#04080e]/90 border border-cyan-500/15 flex items-center justify-center overflow-hidden">
          {asset.image_url ? (
            <img
              src={asset.image_url}
              alt={asset.name}
              className="max-h-full max-w-full object-contain p-0.5"
            />
          ) : (
            <span className="text-amber-300 text-sm font-black">◈</span>
          )}
        </div>

        <div className="w-full">
          <div className="text-[10px] font-black text-white truncate">{asset.name}</div>
          <div className="text-[7.5px] text-zinc-400 uppercase truncate mt-0.5">
            {asset.equipped ? asset.rarity || 'COMÚN' : 'SIN EQUIPAR'}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="w-full h-full max-h-full font-mono text-left select-none text-white flex flex-col min-h-0 overflow-y-auto custom-scrollbar p-1.5 sm:p-2.5 pb-16 lg:pb-2.5 gap-2">
      <div className="shrink-0 bg-[#050c14]/95 border border-cyan-500/35 rounded-lg px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[8px] tracking-[0.22em] text-cyan-300/75 uppercase">
            COMANDANTE ACTIVO: {commanderName}
          </div>
          <div className="flex items-center gap-2.5 mt-0.5">
            <h2 className="text-sm sm:text-base font-black tracking-[0.18em] text-cyan-300 uppercase leading-none">
              {t('can.can_station')}
            </h2>
            <span className="text-[8px] text-zinc-500 uppercase hidden md:inline">
              // {t('can.command_action_node')} • {galacticPower.toLocaleString()} POW
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playSfx(660);
              setStationOperational((prev) => !prev);
            }}
            className="px-3 py-1 rounded bg-[#04080e] border border-cyan-500/40 text-[8.5px] font-bold tracking-widest text-cyan-300 uppercase cursor-pointer hover:border-cyan-300 transition-colors"
          >
            {stationOperational ? 'ESTACIÓN OPERATIVA' : 'ESTACIÓN EN ESPERA'}
          </button>
          <button
            type="button"
            onClick={() => {
              playSfx(660);
              fetchCanData();
            }}
            className="p-1.5 rounded bg-[#04080e] border border-cyan-500/35 text-cyan-300 hover:border-cyan-300 cursor-pointer transition-colors"
            title="Sincronizar"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {activeFlightsCount > 0 && (
        <div className="shrink-0 px-3 py-1.5 bg-red-950/45 border border-red-500/60 rounded-lg flex items-center justify-between gap-2 text-red-300 text-[8px]">
          <div className="flex items-center gap-1.5 overflow-hidden">
            <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
            <span className="font-bold uppercase tracking-wider truncate">
              {t('can.flight_restriction', { count: activeFlightsCount })}
            </span>
          </div>
          <span className="text-[7px] bg-red-950/90 px-1.5 py-0.5 rounded font-black border border-red-500/50 uppercase shrink-0">
            {t('can.locked')}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 flex-1 min-h-0 items-stretch">
        <GalaxyFrame
          className="lg:col-span-3 flex flex-col justify-between min-h-[380px]"
          innerPadding="p-3.5 flex flex-col justify-between h-full"
        >
          <div className="text-[8.5px] font-bold tracking-[0.2em] text-cyan-300/80 uppercase border-b border-cyan-500/20 pb-1.5">
            {t('can.level')}
          </div>

          <div className="my-auto py-4 flex flex-col items-center justify-center relative">
            <div
              data-tutorial-id="gd-tut-can-core"
              onClick={() => {
                const tut = useTutorialStore.getState();
                if (tut.isActive && tut.currentStep === 4 && !tut.isAdvancing) {
                  tut.completeCurrentStep(4);
                }
              }}
              className="relative w-24 h-24 flex items-center justify-center cursor-pointer"
            >
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 92 92">
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(6,182,212,0.16)"
                  strokeWidth="4"
                />
                <circle
                  cx="46"
                  cy="46"
                  r={ringRadius}
                  fill="none"
                  stroke="#00f2ff"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashoffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl font-black text-cyan-300 leading-none">{canLevel}</span>
                <span className="text-[7px] tracking-widest text-zinc-400 uppercase mt-1">
                  NIVEL
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="bg-[#04080e]/90 border border-cyan-500/25 rounded-lg p-2.5">
              <div className="text-[7.5px] tracking-widest text-zinc-400 uppercase">
                FONDOS REQUERIDOS
              </div>
              <div className="text-base font-black text-purple-300 mt-0.5">
                {requiredFundsPsm.toLocaleString()}{' '}
                <span className="text-[10px] text-purple-400">PSM</span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleUpgradeCan}
              disabled={isUpgrading}
              className="w-full py-2.5 bg-gradient-to-r from-cyan-400 to-sky-500 hover:brightness-110 text-[#04080e] text-[9px] font-black uppercase tracking-[0.18em] rounded-lg cursor-pointer transition-all disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {isUpgrading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : 'MEJORAR BASE'}
            </button>

            {isTutActive && tutStep === 4 && (
              <button
                type="button"
                onClick={() => {
                  if (!tutAdvancing) {
                    useTutorialStore.getState().completeCurrentStep(4);
                  }
                }}
                disabled={tutAdvancing}
                className="w-full py-1.5 bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-400/60 text-cyan-300 text-[7.5px] font-black uppercase tracking-widest rounded-lg cursor-pointer transition-colors disabled:opacity-40"
              >
                SINCRONIZAR NÚCLEO C.A.N. {'›'}
              </button>
            )}
          </div>
        </GalaxyFrame>

        <GalaxyFrame
          className="lg:col-span-6 flex flex-col justify-between min-h-0"
          innerPadding="p-3.5 flex flex-col justify-between h-full gap-2.5"
        >
          <div className="flex items-center justify-between text-[8.5px] font-bold tracking-[0.2em] text-cyan-300/80 uppercase border-b border-cyan-500/20 pb-1.5">
            <span>{t('can.activated_assets')}</span>
            <span className="text-emerald-300">ACTIVOS: {totalEquippedCount}</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                playSfx(660);
                setActiveModalCategory('STRUCTURES');
              }}
              className="bg-[#04080e]/90 border border-cyan-500/25 hover:border-cyan-400 rounded-lg py-2 px-2 text-center cursor-pointer transition-colors"
            >
              <div className="text-[7px] font-bold text-zinc-400 uppercase tracking-wider">
                ESTRUCTURAS
              </div>
              <div className="text-sm font-black text-amber-300 mt-0.5">
                {equippedStructures.length}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                playSfx(660);
                setActiveModalCategory('TECH');
              }}
              className="bg-[#04080e]/90 border border-cyan-500/25 hover:border-cyan-400 rounded-lg py-2 px-2 text-center cursor-pointer transition-colors flex flex-col items-center justify-center"
            >
              <div className="text-[7px] font-bold text-zinc-400 uppercase tracking-wider flex items-center justify-center gap-1">
                <span>BSQ</span>
              </div>
              <div className="text-sm font-black text-cyan-300 mt-0.5">{equippedTech.length}</div>
            </button>

            <button
              type="button"
              onClick={() => {
                playSfx(660);
                setActiveModalCategory('BADGES');
              }}
              className="bg-[#04080e]/90 border border-cyan-500/25 hover:border-cyan-400 rounded-lg py-2 px-2 text-center cursor-pointer transition-colors"
            >
              <div className="text-[7px] font-bold text-zinc-400 uppercase tracking-wider">
                ESCUDOS
              </div>
              <div className="text-sm font-black text-amber-400 mt-0.5">
                {equippedBadges.length} / 5
              </div>
            </button>
          </div>

          <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-y-auto pr-0.5 custom-scrollbar">
            <div className="text-[7.5px] font-bold tracking-[0.18em] text-zinc-400 uppercase">
              {t('can.equipped_hardware_title', 'HARDWARE TÁCTICO EQUIPADO')}
            </div>

            <div className="bg-[#04080e]/85 border border-cyan-500/20 rounded-lg p-2 space-y-1.5">
              <div className="flex items-center justify-between text-[8px] font-bold uppercase">
                <span className="text-amber-300 tracking-wider">ESTRUCTURAS</span>
                <span className="text-cyan-300">ACTIVOS: {equippedStructures.length}</span>
              </div>
              {galleryStructures.length === 0 ? (
                <div className="py-3 text-center text-[8px] text-zinc-500 uppercase">
                  {t('can.no_assets_equipped', 'SIN ACTIVOS EQUIPADOS')}
                </div>
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
                  {galleryStructures.map((item) => renderSlotCard(item, 'amber'))}
                </div>
              )}
            </div>

            <div className="bg-[#04080e]/85 border border-purple-500/25 rounded-lg p-2 space-y-1.5">
              <div className="flex items-center justify-between text-[8px] font-bold uppercase">
                <span className="text-purple-300 tracking-wider">TECNOLOGÍAS</span>
                <span className="text-purple-300">ACTIVOS: {equippedTech.length}</span>
              </div>
              {galleryTech.length === 0 ? (
                <div className="py-3 text-center text-[8px] text-zinc-500 uppercase tracking-widest">
                  SIN ACTIVOS EQUIPADOS
                </div>
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
                  {galleryTech.map((item) => renderSlotCard(item, 'purple'))}
                </div>
              )}
            </div>

            <div className="bg-[#04080e]/85 border border-cyan-500/20 rounded-lg p-2 space-y-1.5">
              <div className="flex items-center justify-between text-[8px] font-bold uppercase">
                <span className="text-cyan-300 tracking-wider">ARMAMENTO</span>
                <span className="text-cyan-300">ACTIVOS: {equippedBadges.length}</span>
              </div>
              {galleryArmament.length === 0 ? (
                <div className="py-3 text-center text-[8px] text-zinc-500 uppercase">
                  {t('can.no_assets_equipped', 'SIN ACTIVOS EQUIPADOS')}
                </div>
              ) : (
                <div className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
                  {galleryArmament.map((item) => renderSlotCard(item, 'cyan'))}
                </div>
              )}
            </div>
          </div>

          <div className="shrink-0 space-y-2 pt-1 border-t border-cyan-500/20">
            <div className="bg-[#04080e]/90 border border-cyan-500/20 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-[7.5px]">
              <Info className="w-3 h-3 text-cyan-400 shrink-0" />
              {hoveredAsset ? (
                <span className="text-cyan-200 truncate">
                  <strong className="text-white uppercase">{hoveredAsset.name}</strong> • RAREZA{' '}
                  {hoveredAsset.rarity || 'COMÚN'} • NIVEL {hoveredAsset.level || 1} —{' '}
                  {hoveredAsset.bonusLabel}
                </span>
              ) : (
                <span className="text-zinc-500 uppercase truncate">
                  {t('can.hover_hardware_hint', 'SELECCIONA UN HARDWARE PARA VER DETALLES')}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setHideUnequipped((prev) => !prev)}
                className="flex items-center gap-1.5 text-[8.5px] text-zinc-300 hover:text-white cursor-pointer"
              >
                {hideUnequipped ? (
                  <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
                ) : (
                  <Square className="w-3.5 h-3.5 text-zinc-500" />
                )}
                <span>Ocultar assets sin equipar</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playSfx(660);
                  setSkillsPage(1);
                  setShowSkillsModal(true);
                }}
                className="px-3 py-1.5 bg-[#07111a] hover:bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 text-[8px] font-black uppercase tracking-widest rounded-lg cursor-pointer transition-colors"
              >
                {t('can.full_skills_btn', 'VER DETALLES COMPLETOS DE SKILLS')}
              </button>
            </div>
          </div>
        </GalaxyFrame>

        <div className="lg:col-span-3 flex flex-col gap-2.5 min-h-0">
          <GalaxyFrame
            className="flex-1 min-h-[175px] flex flex-col justify-between"
            innerPadding="p-3.5 flex flex-col justify-between h-full"
          >
            <div className="text-[8.5px] font-bold tracking-[0.2em] text-cyan-300/80 uppercase border-b border-cyan-500/20 pb-1.5">
              {t('can.ami_title', 'A.M.I.')}
            </div>

            <div
              onClick={() => {
                playSfx(660);
                setShowAmiModal(true);
              }}
              className="my-auto py-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer group"
            >
              <div className="w-10 h-10 rounded-full bg-cyan-950/60 border border-cyan-400/50 flex items-center justify-center text-cyan-300 group-hover:border-cyan-200 transition-colors">
                <Globe className="w-5 h-5" />
              </div>
              <div className="text-xs font-black tracking-[0.22em] text-white uppercase">
                {t('can.ami_title', 'A.M.I.')}
              </div>
              <div className="text-[8.5px] text-cyan-300 font-bold">
                {totalDiscoveredStars.toLocaleString()} {t('can.mapped_stars')}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playSfx(660);
                setShowAmiModal(true);
              }}
              className="w-full py-1.5 rounded-lg bg-[#04080e]/90 hover:bg-cyan-950/70 border border-cyan-500/25 text-[8px] font-bold tracking-widest text-cyan-300 uppercase cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
            >
              <Cpu className="w-3 h-3" />
              <span>ESTUDIOS ACTIVOS</span>
            </button>
          </GalaxyFrame>

          <GalaxyFrame className="flex flex-col justify-between" innerPadding="p-3.5 space-y-2.5">
            <div
              onClick={() => {
                playSfx(660);
                setShowStatsModal(true);
              }}
              className="text-[8.5px] font-bold tracking-[0.2em] text-cyan-300/80 uppercase border-b border-cyan-500/20 pb-1.5 cursor-pointer hover:text-cyan-200"
            >
              {t('can.stats_title')}
            </div>

            <div className="space-y-2 text-[8.5px] uppercase">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-zinc-300">{t('can.stats_modal.metal')}</span>
                  <span className="text-amber-300 font-bold">+{dailyMetal.toLocaleString()}</span>
                </div>
                <div className="h-1.5 w-full bg-[#04080e] rounded-full overflow-hidden">
                  <div className="h-full w-4/5 bg-amber-400 rounded-full" />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-zinc-300">{t('can.stats_modal.crystal')}</span>
                  <span className="text-purple-300 font-bold">
                    +{dailyCrystal.toLocaleString()}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[#04080e] rounded-full overflow-hidden">
                  <div className="h-full w-3/5 bg-purple-400 rounded-full" />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-zinc-300">ENERGÍA</span>
                  <span className="text-cyan-300 font-bold">+{dailyEnergy.toLocaleString()}</span>
                </div>
                <div className="h-1.5 w-full bg-[#04080e] rounded-full overflow-hidden">
                  <div className="h-full w-4/5 bg-cyan-400 rounded-full" />
                </div>
              </div>
            </div>

            <div className="text-[7px] text-center tracking-widest text-zinc-500 uppercase pt-0.5">
              ESTIMACIÓN CADA 24 H
            </div>
          </GalaxyFrame>
        </div>
      </div>

      <CanAssetsModal
        isOpen={activeModalCategory !== null}
        onClose={() => {
          setActiveModalCategory(null);
          fetchCanData();
        }}
        category={activeModalCategory || 'STRUCTURES'}
        assets={canAssetsList.filter(
          (a) => !activeModalCategory || a.category === activeModalCategory
        )}
        onEquip={(asset) => handleToggleAssetEquip(asset, true)}
        onUnequip={(asset) => handleToggleAssetEquip(asset, false)}
      />

      {showAmiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#04080e]/85 backdrop-blur-sm">
          <div className="w-full max-w-xl sm:max-w-2xl max-h-[88dvh] flex flex-col bg-[#050c14] border border-cyan-500/40 rounded-lg shadow-[0_0_30px_rgba(6,182,212,0.25)] overflow-hidden font-mono text-white">
            <div className="shrink-0 px-3 py-2 border-b border-cyan-500/30 flex items-center justify-between bg-[#07111a]">
              <div className="flex items-center gap-2 overflow-hidden">
                <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="text-cyan-400 text-xs sm:text-sm font-bold tracking-wider uppercase truncate">
                  {t('can.ami_modal.title')}
                </span>
              </div>
              <button
                onClick={() => {
                  playSfx(440);
                  setShowAmiModal(false);
                }}
                className="p-1 rounded text-cyan-400 hover:text-white hover:bg-cyan-500/20 text-sm font-bold transition-colors cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
            <div className="shrink-0 px-3 py-1.5 border-b border-cyan-500/20 bg-[#04080e] text-[7.5px] sm:text-[8px] text-zinc-400 uppercase">
              {t('can.ami_modal.subtitle')}
            </div>
            <div className="flex-1 overflow-y-auto p-2 sm:p-3 overscroll-contain grid grid-cols-1 sm:grid-cols-2 gap-2 custom-scrollbar">
              {discoveredStars.length === 0 ? (
                <div className="col-span-full my-auto text-center text-zinc-500 text-[9px] py-10 uppercase font-bold bg-[#07111a]/60 rounded-xl border border-cyan-500/20">
                  {t('can.ami_modal.empty')}
                </div>
              ) : (
                discoveredStars.map((star) => {
                  const rank = star.discovery_order;
                  const reward = star.reward_details || {};
                  const coinReward = Number(reward.gd_coin || 0);
                  const dynamicTitle = reward.title || t('can.ami_modal.native_record', { rank });

                  let badgeColor = 'bg-cyan-950/80 text-cyan-300 border-cyan-800';
                  let badgeIcon = '📡';

                  if (rank === 1) {
                    badgeColor = 'bg-amber-950/80 text-amber-300 border-amber-500/80';
                    badgeIcon = '🥇';
                  } else if (rank === 2) {
                    badgeColor = 'bg-slate-900/80 text-slate-200 border-slate-400/80';
                    badgeIcon = '🥈';
                  } else if (rank === 3) {
                    badgeColor = 'bg-amber-950/50 text-amber-500 border-amber-700/80';
                    badgeIcon = '🥉';
                  }

                  return (
                    <div
                      key={star.id}
                      className="bg-[#07111a] border border-cyan-500/30 rounded-lg p-2.5 flex flex-col justify-between gap-1.5 relative overflow-hidden"
                    >
                      <div className="flex justify-between items-start gap-1">
                        <div className="flex flex-col text-left overflow-hidden">
                          <span
                            className="text-[9px] font-black text-white uppercase truncate"
                            title={star.star_name}
                          >
                            {star.star_name}
                          </span>
                          <span className="text-[7px] text-cyan-400 font-bold uppercase truncate">
                            {t('can.ami_modal.cluster')}: {star.cluster}
                          </span>
                        </div>
                        <span className="text-[6.5px] text-zinc-500 font-mono shrink-0">
                          {star.discovered_at}
                        </span>
                      </div>
                      <div
                        className={`px-2 py-1 rounded border flex items-center justify-between text-[7.5px] font-bold ${badgeColor}`}
                      >
                        <span className="flex items-center gap-1 uppercase truncate">
                          <span>{badgeIcon}</span>
                          <span className="truncate">{dynamicTitle}</span>
                        </span>
                      </div>
                      <div className="bg-[#04080e] px-2 py-1 rounded border border-cyan-500/20 text-[7px] font-mono flex justify-between items-center">
                        <span className="text-zinc-400 uppercase">
                          {t('can.ami_modal.loot_recorded')}
                        </span>
                        {coinReward > 0 ? (
                          <span className="text-amber-400 font-bold">
                            +{coinReward.toLocaleString()} GD
                          </span>
                        ) : (
                          <span className="text-zinc-500 uppercase font-bold">
                            {t('can.ami_modal.no_extra_loot')}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <div className="shrink-0 p-2 border-t border-cyan-500/30 bg-[#07111a] flex justify-end">
              <button
                onClick={() => {
                  playSfx(440);
                  setShowAmiModal(false);
                }}
                className="px-4 py-1.5 bg-cyan-950 hover:bg-cyan-900 border border-cyan-500/50 hover:border-cyan-400 text-cyan-300 hover:text-white text-[8.5px] font-bold uppercase rounded-lg cursor-pointer transition-colors"
              >
                {t('can.ami_modal.accept')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showStatsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#04080e]/85 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[88dvh] flex flex-col bg-[#050c14] border border-cyan-500/40 rounded-lg shadow-[0_0_30px_rgba(6,182,212,0.25)] overflow-hidden font-mono text-white">
            <div className="shrink-0 px-3 py-2 border-b border-cyan-500/30 flex items-center justify-between bg-[#07111a]">
              <div className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-purple-400 shrink-0" />
                <span className="text-cyan-400 text-xs font-black uppercase tracking-widest truncate">
                  {t('can.stats_modal.title')}
                </span>
              </div>
              <button
                onClick={() => {
                  playSfx(440);
                  setShowStatsModal(false);
                }}
                className="p-1 rounded text-cyan-400 hover:text-white hover:bg-cyan-500/20 text-sm font-bold transition-colors cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-3 text-[8.5px] sm:text-[9px] overscroll-contain custom-scrollbar">
              <div
                className={`p-2.5 bg-[#07111a] border rounded-xl space-y-1 ${
                  canMetrics.energyRequired > 0 && canMetrics.energyProduced === 0
                    ? 'border-red-500/80'
                    : 'border-cyan-500/30'
                }`}
              >
                <div className="flex justify-between items-center text-cyan-400 font-bold uppercase">
                  <span className="flex items-center gap-1.5">
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" />
                    {t('can.stats_modal.solar_supply')}
                  </span>
                  <span className="text-white font-mono font-black">
                    {canMetrics.energyProduced} / {canMetrics.energyRequired}{' '}
                    {t('can.stats_modal.units')}
                  </span>
                </div>
                {canMetrics.energyRequired > 0 && canMetrics.energyProduced === 0 ? (
                  <p className="text-[7.5px] text-red-400 font-bold uppercase flex items-center gap-1 pt-1">
                    <AlertTriangle className="w-3 h-3 text-red-500 shrink-0" />
                    {t('can.stats_modal.solar_offline')}
                  </p>
                ) : (
                  <div className="flex justify-between items-center text-[7.5px] text-zinc-400 pt-0.5 font-mono">
                    <span>{t('can.stats_modal.efficiency')}</span>
                    <span className="text-emerald-400 font-black text-[8.5px]">
                      {(canMetrics.energyEfficiency * 100).toFixed(0)}%
                    </span>
                  </div>
                )}
              </div>
              <span className="text-cyan-400 font-bold uppercase block border-b border-cyan-500/20 pb-1">
                {t('can.stats_modal.extraction_capacity')}
              </span>
              <div className="grid grid-cols-2 gap-2 font-mono">
                <div className="p-2.5 bg-[#07111a] border border-cyan-500/25 rounded-lg flex flex-col justify-between gap-1">
                  <span className="text-zinc-400 uppercase font-bold">
                    {t('can.stats_modal.metal')}
                  </span>
                  <span className="text-cyan-300 font-black text-[10px]">
                    +{canMetrics.hourlyProduction.metal.toLocaleString()}{' '}
                    <span className="text-[7px] text-zinc-500">
                      {t('can.stats_modal.per_hour')}
                    </span>
                  </span>
                  <span className="text-[7px] text-zinc-400 border-t border-cyan-500/15 pt-0.5">
                    {t('can.stats_modal.storage')}:{' '}
                    {canMetrics.storageLimits.metal.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 bg-[#07111a] border border-purple-500/25 rounded-lg flex flex-col justify-between gap-1">
                  <span className="text-zinc-400 uppercase font-bold">
                    {t('can.stats_modal.crystal')}
                  </span>
                  <span className="text-purple-300 font-black text-[10px]">
                    +{canMetrics.hourlyProduction.crystal.toLocaleString()}{' '}
                    <span className="text-[7px] text-zinc-500">
                      {t('can.stats_modal.per_hour')}
                    </span>
                  </span>
                  <span className="text-[7px] text-zinc-400 border-t border-purple-500/15 pt-0.5">
                    {t('can.stats_modal.storage')}:{' '}
                    {canMetrics.storageLimits.crystal.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 bg-[#07111a] border border-cyan-500/25 rounded-lg flex flex-col justify-between gap-1">
                  <span className="text-zinc-400 uppercase font-bold">
                    {t('can.stats_modal.deuterium')}
                  </span>
                  <span className="text-blue-300 font-black text-[10px]">
                    +{canMetrics.hourlyProduction.deuterium.toLocaleString()}{' '}
                    <span className="text-[7px] text-zinc-500">
                      {t('can.stats_modal.per_hour')}
                    </span>
                  </span>
                  <span className="text-[7px] text-zinc-400 border-t border-cyan-500/15 pt-0.5">
                    {t('can.stats_modal.storage')}:{' '}
                    {canMetrics.storageLimits.deuterium.toLocaleString()}
                  </span>
                </div>
                <div className="p-2.5 bg-[#07111a] border border-emerald-500/25 rounded-lg flex flex-col justify-between gap-1">
                  <span className="text-zinc-400 uppercase font-bold">
                    {t('can.stats_modal.dark_matter')}
                  </span>
                  <span className="text-emerald-400 font-black text-[10px]">
                    +{canMetrics.hourlyProduction.dark_matter.toLocaleString()}{' '}
                    <span className="text-[7px] text-zinc-500">
                      {t('can.stats_modal.per_hour')}
                    </span>
                  </span>
                  <span className="text-[7px] text-zinc-400 border-t border-emerald-500/15 pt-0.5">
                    {t('can.stats_modal.storage')}:{' '}
                    {canMetrics.storageLimits.dark_matter.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
            <div className="shrink-0 p-2 border-t border-cyan-500/30 bg-[#07111a] flex justify-end">
              <button
                onClick={() => {
                  playSfx(440);
                  setShowStatsModal(false);
                }}
                className="px-4 py-1.5 bg-cyan-950 hover:bg-cyan-900 border border-cyan-500/50 hover:border-cyan-400 text-cyan-300 text-[8.5px] font-bold uppercase rounded-lg cursor-pointer transition-colors"
              >
                {t('can.stats_modal.accept')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSkillsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-[#04080e]/85 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[88dvh] flex flex-col bg-[#050c14] border border-cyan-500/40 rounded-lg shadow-[0_0_30px_rgba(6,182,212,0.25)] overflow-hidden font-mono text-white">
            <div className="shrink-0 px-3 py-2 border-b border-cyan-500/30 flex items-center justify-between bg-[#07111a]">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="text-cyan-400 text-xs sm:text-sm font-bold tracking-wider uppercase">
                  {t('skills.modal_title')} ({filteredSkillsForModal.length})
                </span>
              </div>
              <button
                onClick={() => {
                  playSfx(440);
                  setShowSkillsModal(false);
                }}
                className="p-1 rounded text-cyan-400 hover:text-white hover:bg-cyan-500/20 text-sm font-bold transition-colors cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
            <div className="shrink-0 px-3 py-1.5 border-b border-cyan-500/20 flex gap-1.5 overflow-x-auto no-scrollbar bg-[#04080e]">
              {[
                { id: 'ALL', label: `${t('skills.filter_all')} (${activeSkills.length})` },
                {
                  id: 'CAN',
                  label: `${t('skills.filter_node')} (${
                    activeSkills.filter((s) => s.source === 'CAN').length
                  })`,
                },
                {
                  id: 'STRUCTURE',
                  label: `${t('skills.filter_structures')} (${
                    activeSkills.filter((s) => s.source === 'STRUCTURE').length
                  })`,
                },
                {
                  id: 'TECH',
                  label: `${t('skills.filter_tech')} (${
                    activeSkills.filter((s) => s.source === 'TECH').length
                  })`,
                },
                {
                  id: 'BADGE',
                  label: `${t('skills.filter_badges')} (${
                    activeSkills.filter((s) => s.source === 'BADGE').length
                  })`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => handleFilterChange(tab.id as any)}
                  className={`text-[10px] py-0.5 px-2 rounded font-bold uppercase transition-all border whitespace-nowrap cursor-pointer shrink-0 ${
                    skillsModalFilter === tab.id
                      ? 'bg-cyan-950 text-cyan-300 border-cyan-400'
                      : 'bg-[#07111a] text-zinc-400 border-cyan-500/20 hover:text-white hover:border-cyan-500/40'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto p-2 sm:p-3 space-y-2 overscroll-contain custom-scrollbar">
              {paginatedSkillsForModal.length === 0 ? (
                <div className="w-full my-auto text-center py-6 text-zinc-500 text-[9px] uppercase tracking-widest font-bold bg-[#07111a]/60 rounded-xl border border-cyan-500/20">
                  {t('can.no_skills_category')}
                </div>
              ) : (
                paginatedSkillsForModal.map((sk) => {
                  const isCanon = sk.source === 'CAN';
                  const isStruct = sk.source === 'STRUCTURE';
                  const isTech = sk.source === 'TECH';
                  return (
                    <div
                      key={sk.id}
                      className={`p-1.5 sm:p-2 rounded-lg border flex items-center gap-2.5 transition-all shrink-0 ${
                        isCanon
                          ? 'bg-cyan-950/30 border-cyan-500/60 text-cyan-200'
                          : isStruct
                          ? 'bg-amber-950/20 border-amber-500/40 text-amber-200'
                          : isTech
                          ? 'bg-purple-950/20 border-purple-500/40 text-purple-200'
                          : 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-md bg-[#04080e] border border-cyan-500/25 overflow-hidden shrink-0 flex items-center justify-center p-0.5 relative">
                        {sk.assetImageUrl ? (
                          <img
                            src={sk.assetImageUrl}
                            alt={sk.assetName}
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          getSkillIcon(sk.source, sk.effectDescription)
                        )}
                      </div>
                      <div className="flex-1 flex flex-col gap-0.5 text-left overflow-hidden">
                        <div className="flex justify-between items-center border-b border-cyan-500/15 pb-0.5">
                          <span className="font-black text-white text-[9px] sm:text-[10px] uppercase truncate">
                            {sk.assetName}
                          </span>
                          <span className="text-[7px] font-black uppercase px-1.5 py-0.2 rounded border bg-[#04080e] border-cyan-500/25 text-cyan-400 shrink-0">
                            {sk.source} {sk.level ? `• LVL ${sk.level}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 pt-0.5">
                          <ChevronRight className="w-3 h-3 text-cyan-400 shrink-0" />
                          <span className="text-[10px] font-bold text-zinc-200 leading-tight truncate">
                            {sk.effectDescription}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <div className="shrink-0 flex items-center justify-between bg-[#07111a] border-t border-cyan-500/30 p-2 text-[8px] sm:text-[8.5px]">
              <button
                disabled={currentSkillsPage === 1}
                onClick={() => {
                  playSfx(660);
                  setSkillsPage((p) => Math.max(1, p - 1));
                }}
                className="flex items-center gap-1 px-2.5 py-1 bg-cyan-950 border border-cyan-500/50 hover:border-cyan-400 disabled:opacity-30 disabled:pointer-events-none text-cyan-300 font-bold uppercase rounded-md cursor-pointer transition-all shrink-0"
              >
                <ChevronLeft className="w-3 h-3" /> {t('can.prev')}
              </button>
              <span className="font-mono font-black text-cyan-400 uppercase tracking-widest text-[8px]">
                {t('can.page')} <span className="text-white">{currentSkillsPage}</span>{' '}
                {t('can.of')} <span className="text-white">{totalSkillsPages}</span>
              </span>
              <button
                disabled={currentSkillsPage >= totalSkillsPages}
                onClick={() => {
                  playSfx(660);
                  setSkillsPage((p) => Math.min(totalSkillsPages, p + 1));
                }}
                className="flex items-center gap-1 px-2.5 py-1 bg-cyan-950 border border-cyan-500/50 hover:border-cyan-400 disabled:opacity-30 disabled:pointer-events-none text-cyan-300 font-bold uppercase rounded-md cursor-pointer transition-all shrink-0"
              >
                {t('can.next')} <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CanView;