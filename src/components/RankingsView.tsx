import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Crown,
  Loader2,
  Rocket,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { GalaxyFrame } from './CanView';
import { useAudioEngine } from '../hooks/useAudioEngine';
import {
  GalaxyClusterSeed,
  GalaxyRankingRow,
  RankingCategory,
  rankingsService,
} from '../services/rankingsService';
import { ResourceCardItem, ResourceCardsGrid } from './ui/resource-cards-grid';

interface RankingsViewProps {
  onBack?: () => void;
  triggerNotification?: (msg: string) => void;
}

interface SelectedRankingSpec {
  id: string;
  category: RankingCategory;
  gcId?: number | string | null;
  title: string;
  metricLabel: string;
}

export const RankingsView: React.FC<RankingsViewProps> = ({
  onBack,
  triggerNotification,
}) => {
  const { playSfx } = useAudioEngine();

  const [clusters, setClusters] = useState<GalaxyClusterSeed[]>([]);
  const [isLoadingClusters, setIsLoadingClusters] = useState(true);

  // Estado del modal de detalle (carga bajo demanda, cero polling)
  const [activeRanking, setActiveRanking] = useState<SelectedRankingSpec | null>(null);
  const [rankingRows, setRankingRows] = useState<GalaxyRankingRow[]>([]);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const loadClusters = async () => {
      setIsLoadingClusters(true);
      const rows = await rankingsService.fetchAvailableGalaxyClusters();
      if (mounted) {
        setClusters(rows);
        setIsLoadingClusters(false);
      }
    };
    loadClusters();
    return () => {
      mounted = false;
    };
  }, []);

  const handleOpenRanking = async (spec: SelectedRankingSpec) => {
    playSfx(880);
    setActiveRanking(spec);
    setRankingRows([]);
    setDetailError(null);
    setIsLoadingDetail(true);

    const { data, error } = await rankingsService.fetchGalaxyRankingsSecure(
      spec.category,
      spec.gcId ?? null,
      50
    );

    setIsLoadingDetail(false);
    if (error) {
      const msg = error?.message || 'No se pudo cargar este ranking.';
      setDetailError(msg);
      if (triggerNotification) {
        triggerNotification(`⛔ ${msg}`);
      }
      return;
    }

    setRankingRows(data);
  };

  const cards = useMemo<ResourceCardItem[]>(() => {
    const list: ResourceCardItem[] = [
      {
        id: 'DOMINATION_POINTS',
        title: 'DOMINATION POINTS',
        subtitle: 'Clasificación PvP y puntos de soberanía estelar',
        badge: 'PVP',
        accent: 'red',
        icon: <Swords className="w-5 h-5" />,
        onClick: () =>
          handleOpenRanking({
            id: 'DOMINATION_POINTS',
            category: 'DOMINATION_POINTS',
            title: 'RANKING // DOMINATION POINTS',
            metricLabel: 'PUNTOS',
          }),
      },
      ...clusters.map((gc) => ({
        id: `EXPEDITIONS_GC_${gc.id}`,
        title: `EXPEDICIONES // ${String(gc.name).toUpperCase()}`,
        subtitle: `Total de expediciones completadas en ${gc.name}`,
        badge: 'GC',
        accent: 'cyan' as const,
        icon: <Rocket className="w-5 h-5" />,
        onClick: () =>
          handleOpenRanking({
            id: `EXPEDITIONS_GC_${gc.id}`,
            category: 'EXPEDITIONS_GC',
            gcId: gc.id,
            title: `RANKING EXPEDICIONES // ${String(gc.name).toUpperCase()}`,
            metricLabel: 'EXPEDICIONES',
          }),
      })),
      {
        id: 'MOST_SHIPS',
        title: 'MÁS NAVES',
        subtitle: 'Flotas con mayor cantidad de naves activas en hangar',
        badge: 'FLOTA',
        accent: 'amber',
        icon: <Zap className="w-5 h-5" />,
        onClick: () =>
          handleOpenRanking({
            id: 'MOST_SHIPS',
            category: 'MOST_SHIPS',
            title: 'RANKING // MÁS NAVES',
            metricLabel: 'NAVES',
          }),
      },
      {
        id: 'COMMANDER_LEVEL',
        title: 'NIVEL DE COMANDANTE',
        subtitle: 'Comandantes con mayor rango y experiencia acumulada',
        badge: 'RANGO',
        accent: 'purple',
        icon: <Crown className="w-5 h-5" />,
        onClick: () =>
          handleOpenRanking({
            id: 'COMMANDER_LEVEL',
            category: 'COMMANDER_LEVEL',
            title: 'RANKING // NIVEL DE COMANDANTE',
            metricLabel: 'NIVEL',
          }),
      },
      {
        id: 'COMMANDER_POW',
        title: 'POW DEL COMANDANTE',
        subtitle: 'Índice total de poder militar y económico galáctico',
        badge: 'POWER',
        accent: 'emerald',
        icon: <Trophy className="w-5 h-5" />,
        onClick: () =>
          handleOpenRanking({
            id: 'COMMANDER_POW',
            category: 'COMMANDER_POW',
            title: 'RANKING // POW DEL COMANDANTE',
            metricLabel: 'POW',
          }),
      },
    ];

    return list;
  }, [clusters]);

  return (
    <div className="w-full h-full max-h-full flex flex-col overflow-hidden">
      <GalaxyFrame
        className="w-full max-w-7xl mx-auto h-full max-h-full flex flex-col min-h-0 font-mono text-left select-none text-white"
        innerPadding="p-2.5 sm:p-4 h-full flex flex-col min-h-0"
      >
        <div className="flex flex-col gap-3 h-full min-h-0 flex-1 overflow-hidden">
          {/* CABECERA */}
          <div className="w-full bg-[#05080c]/95 border border-amber-500/35 p-3 rounded-xl flex flex-wrap items-center justify-between gap-2 shrink-0 shadow-[0_0_20px_rgba(245,158,11,0.12)]">
            <div className="flex items-center gap-3">
              {onBack && (
                <button
                  onClick={() => {
                    playSfx(440);
                    onBack();
                  }}
                  className="p-1.5 bg-cyan-950/60 hover:bg-cyan-900/70 border border-cyan-500/40 text-cyan-300 rounded-lg cursor-pointer transition-all active:scale-95"
                  title="Volver al Hub Central"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="p-2 rounded-lg bg-amber-500/15 border border-amber-400/50 text-amber-300">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[8px] text-amber-400 font-bold tracking-widest uppercase block">
                  REGISTRO OFICIAL DE LA GALAXIA // CARGA BAJO DEMANDA
                </span>
                <h1 className="text-sm sm:text-base font-black tracking-widest text-white uppercase">
                  RANKINGS & CLASIFICACIÓN GALÁCTICA
                </h1>
              </div>
            </div>

            <div className="text-[8.5px] text-zinc-400 uppercase bg-black/60 border border-cyan-950 px-3 py-1.5 rounded-lg">
              {isLoadingClusters ? 'CARGANDO CLÚSTERES...' : `${cards.length} CATEGORÍAS DISPONIBLES`}
            </div>
          </div>

          {/* GRILLA DE TARJETAS DE RANKINGS */}
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 custom-scrollbar">
            <ResourceCardsGrid items={cards} className="pb-2" />
          </div>
        </div>
      </GalaxyFrame>

      {/* MODAL DE DETALLE DEL RANKING */}
      <AnimatePresence>
        {activeRanking && (
          <div className="fixed inset-0 z-[10000] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 font-mono">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              className="w-full max-w-2xl max-h-[85vh] bg-[#05080c] border border-cyan-500/50 rounded-xl shadow-[0_0_40px_rgba(6,182,212,0.22)] flex flex-col overflow-hidden"
            >
              {/* Header del Modal */}
              <div className="p-3 sm:p-4 border-b border-cyan-950 bg-[#020508] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
                  <h2 className="text-xs sm:text-sm font-black text-white uppercase tracking-wider truncate">
                    {activeRanking.title}
                  </h2>
                </div>
                <button
                  onClick={() => {
                    playSfx(440);
                    setActiveRanking(null);
                  }}
                  className="p-1.5 rounded-lg bg-zinc-900 hover:bg-red-950/70 border border-zinc-700 hover:border-red-500/60 text-zinc-300 hover:text-red-300 cursor-pointer transition-all"
                  title="Cerrar"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Cuerpo del Modal */}
              <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-2 custom-scrollbar">
                {isLoadingDetail ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2 text-cyan-300 text-xs uppercase">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span>CONSULTANDO CLASIFICACIÓN EN SERVIDOR...</span>
                  </div>
                ) : detailError ? (
                  <div className="p-4 rounded-lg bg-red-950/40 border border-red-500/50 text-red-200 text-xs uppercase text-center">
                    {detailError}
                  </div>
                ) : rankingRows.length === 0 ? (
                  <div className="py-12 text-center text-zinc-500 text-xs uppercase">
                    NO HAY REGISTROS DISPONIBLES PARA ESTA CATEGORÍA TODAVÍA
                  </div>
                ) : (
                  rankingRows.map((entry) => {
                    const isTop1 = entry.rank === 1;
                    const isTop2 = entry.rank === 2;
                    const isTop3 = entry.rank === 3;
                    const rankColor = isTop1
                      ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                      : isTop2
                      ? 'bg-slate-400/20 border-slate-300 text-slate-200'
                      : isTop3
                      ? 'bg-orange-500/20 border-orange-400 text-orange-300'
                      : 'bg-zinc-900/90 border-zinc-700 text-zinc-400';

                    return (
                      <div
                        key={`${entry.user_id}-${entry.rank}`}
                        className={`p-2.5 sm:p-3 rounded-lg border flex items-center justify-between gap-3 ${
                          isTop1
                            ? 'bg-amber-950/20 border-amber-500/50'
                            : isTop2
                            ? 'bg-slate-900/35 border-slate-500/40'
                            : isTop3
                            ? 'bg-orange-950/20 border-orange-500/40'
                            : 'bg-black/60 border-cyan-950/70'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center text-xs font-black shrink-0 ${rankColor}`}
                          >
                            #{entry.rank}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black text-white uppercase truncate flex items-center gap-1.5">
                              {isTop1 && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                              <span className="truncate">{entry.commander_name}</span>
                            </div>
                            {entry.secondary_label && (
                              <div className="text-[8.5px] text-zinc-400 uppercase truncate">
                                {entry.secondary_label}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-[7.5px] text-zinc-500 uppercase block">
                            {activeRanking.metricLabel}
                          </span>
                          <span className="text-xs sm:text-sm font-black text-cyan-300">
                            {entry.score.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Footer del Modal */}
              <div className="p-3 border-t border-cyan-950 bg-[#020508] flex justify-end shrink-0">
                <button
                  onClick={() => {
                    playSfx(440);
                    setActiveRanking(null);
                  }}
                  className="px-5 py-2 rounded-lg bg-cyan-950/80 hover:bg-cyan-900/90 border border-cyan-500/50 text-cyan-200 text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all"
                >
                  VOLVER A LAS TARJETAS
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default RankingsView;
