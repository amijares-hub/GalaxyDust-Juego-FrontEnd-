import React, { useEffect, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronLeft,
  Crown,
  Loader2,
  Rocket,
  Swords,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useAudioEngine } from '../hooks/useAudioEngine';
import {
  GalaxyClusterSeed,
  GalaxyRankingRow,
  RankingCategory,
  rankingsService,
} from '../services/rankingsService';
import { supabase } from '../lib/supabase';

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
  accent: 'red' | 'cyan' | 'amber' | 'purple' | 'emerald';
  badge: string;
}

export const RankingsView: React.FC<RankingsViewProps> = ({
  onBack,
  triggerNotification,
}) => {
  const { playSfx } = useAudioEngine();

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [clusters, setClusters] = useState<GalaxyClusterSeed[]>([]);
  const [previewMap, setPreviewMap] = useState<Record<string, GalaxyRankingRow[]>>({});
  const [isLoadingCards, setIsLoadingCards] = useState(true);

  const [activeRanking, setActiveRanking] = useState<SelectedRankingSpec | null>(null);
  const [rankingRows, setRankingRows] = useState<GalaxyRankingRow[]>([]);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadRankingsOverview = useCallback(async () => {
    setIsLoadingCards(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id || null;
      setCurrentUserId(uid);

      const gcRows = await rankingsService.fetchAvailableGalaxyClusters();
      setClusters(gcRows);

      const baseSpecs: Array<{
        key: string;
        category: RankingCategory;
        gcId?: number | string | null;
      }> = [
        { key: 'DOMINATION_POINTS', category: 'DOMINATION_POINTS', gcId: null },
        ...(gcRows[0]
          ? [
              {
                key: `EXPEDITIONS_GC_${gcRows[0].id}`,
                category: 'EXPEDITIONS_GC' as RankingCategory,
                gcId: gcRows[0].id,
              },
            ]
          : []),
        { key: 'MOST_SHIPS', category: 'MOST_SHIPS', gcId: null },
        { key: 'COMMANDER_LEVEL', category: 'COMMANDER_LEVEL', gcId: null },
        { key: 'COMMANDER_POW', category: 'COMMANDER_POW', gcId: null },
      ];

      const settled = await Promise.allSettled(
        baseSpecs.map(async (spec) => {
          const res = await rankingsService.fetchGalaxyRankingsSecure(
            spec.category,
            spec.gcId ?? null,
            20
          );
          return { key: spec.key, rows: res.error ? [] : res.data };
        })
      );

      const nextMap: Record<string, GalaxyRankingRow[]> = {};
      settled.forEach((item) => {
        if (item.status === 'fulfilled') {
          nextMap[item.value.key] = item.value.rows;
        }
      });
      setPreviewMap(nextMap);
    } finally {
      setIsLoadingCards(false);
    }
  }, []);

  useEffect(() => {
    loadRankingsOverview();
  }, [loadRankingsOverview]);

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
      triggerNotification?.(`⛔ ${msg}`);
      return;
    }

    setRankingRows(data);
  };

  const primaryCluster = clusters[0];
  const cardSpecs: Array<
    SelectedRankingSpec & { subtitle: string; icon: React.ReactNode }
  > = [
    {
      id: 'DOMINATION_POINTS',
      category: 'DOMINATION_POINTS',
      title: 'DOMINATION POINTS',
      subtitle: 'CLASIFICACIÓN PVP Y PUNTOS DE SOBERANÍA ESTELAR',
      metricLabel: 'PUNTOS',
      accent: 'red',
      badge: 'PVP',
      icon: <Swords className="w-4 h-4" />,
    },
    ...(primaryCluster
      ? [
          {
            id: `EXPEDITIONS_GC_${primaryCluster.id}`,
            category: 'EXPEDITIONS_GC' as RankingCategory,
            gcId: primaryCluster.id,
            title: `EXPEDICIONES // ${String(primaryCluster.name).toUpperCase()}`,
            subtitle: `TOTAL DE EXPEDICIONES COMPLETADAS EN ${String(primaryCluster.name).toUpperCase()}`,
            metricLabel: 'EXPEDICIONES',
            accent: 'cyan' as const,
            badge: String(primaryCluster.name).slice(0, 2).toUpperCase(),
            icon: <Rocket className="w-4 h-4" />,
          },
        ]
      : []),
    {
      id: 'MOST_SHIPS',
      category: 'MOST_SHIPS',
      title: 'MÁS NAVES',
      subtitle: 'FLOTAS CON MAYOR CANTIDAD DE NAVES ACTIVAS EN HANGAR',
      metricLabel: 'NAVES',
      accent: 'amber',
      badge: 'FLOTA',
      icon: <Zap className="w-4 h-4" />,
    },
    {
      id: 'COMMANDER_LEVEL',
      category: 'COMMANDER_LEVEL',
      title: 'NIVEL DE COMANDANTE',
      subtitle: 'COMANDANTES CON MAYOR RANGO Y EXPERIENCIA ACUMULADA',
      metricLabel: 'NIVEL',
      accent: 'purple',
      badge: 'RANGO',
      icon: <Crown className="w-4 h-4" />,
    },
    {
      id: 'COMMANDER_POW',
      category: 'COMMANDER_POW',
      title: 'POW DEL COMANDANTE',
      subtitle: 'ÍNDICE TOTAL DE PODER MILITAR Y ECONÓMICO GALÁCTICO',
      metricLabel: 'POW',
      accent: 'emerald',
      badge: 'POWER',
      icon: <Trophy className="w-4 h-4" />,
    },
  ];

  const accentClasses = {
    red: {
      card: 'border-rose-500/45 bg-gradient-to-br from-[#230912]/90 via-[#080c14] to-[#04070d]',
      icon: 'border-rose-400/60 bg-rose-950/60 text-rose-300',
      title: 'text-rose-200',
      badge: 'border-rose-400/50 bg-rose-950/80 text-rose-200',
      bar: 'border-rose-500',
      link: 'text-rose-300',
    },
    cyan: {
      card: 'border-cyan-500/45 bg-gradient-to-br from-[#062229]/90 via-[#080c14] to-[#04070d]',
      icon: 'border-cyan-400/60 bg-cyan-950/60 text-cyan-300',
      title: 'text-cyan-200',
      badge: 'border-cyan-400/50 bg-cyan-950/80 text-cyan-200',
      bar: 'border-cyan-400',
      link: 'text-cyan-300',
    },
    amber: {
      card: 'border-amber-500/45 bg-gradient-to-br from-[#241907]/90 via-[#080c14] to-[#04070d]',
      icon: 'border-amber-400/60 bg-amber-950/60 text-amber-300',
      title: 'text-amber-200',
      badge: 'border-amber-400/50 bg-amber-950/80 text-amber-200',
      bar: 'border-amber-400',
      link: 'text-amber-300',
    },
    purple: {
      card: 'border-purple-500/45 bg-gradient-to-br from-[#190b29]/90 via-[#080c14] to-[#04070d]',
      icon: 'border-purple-400/60 bg-purple-950/60 text-purple-300',
      title: 'text-purple-200',
      badge: 'border-purple-400/50 bg-purple-950/80 text-purple-200',
      bar: 'border-purple-400',
      link: 'text-purple-300',
    },
    emerald: {
      card: 'border-emerald-500/45 bg-gradient-to-br from-[#06211a]/90 via-[#080c14] to-[#04070d]',
      icon: 'border-emerald-400/60 bg-emerald-950/60 text-emerald-300',
      title: 'text-emerald-200',
      badge: 'border-emerald-400/50 bg-emerald-950/80 text-emerald-200',
      bar: 'border-emerald-400',
      link: 'text-emerald-300',
    },
  };

  return (
    <div className="w-full h-full max-h-full flex flex-col overflow-y-auto p-2 sm:p-3 custom-scrollbar font-mono text-left select-none text-white bg-[#03070d]">
      {/* CABECERA ESTILO SEGUNDA IMAGEN */}
      <div className="bg-[#050c15] border border-cyan-500/35 rounded-lg p-3 mb-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                playSfx(440);
                onBack();
              }}
              className="w-7 h-7 rounded bg-[#071522] border border-amber-400/50 text-amber-300 hover:border-amber-300 flex items-center justify-center cursor-pointer shrink-0"
              title="Volver"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-8 h-8 rounded bg-amber-950/60 border border-amber-400/50 text-amber-300 flex items-center justify-center shrink-0">
            <Trophy className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[8px] tracking-[0.2em] text-zinc-400 uppercase leading-none">
              REGISTRO OFICIAL DE LA GALAXIA // CLASIFICACIÓN EN TIEMPO REAL
            </div>
            <h1 className="text-sm sm:text-base font-black tracking-[0.14em] text-cyan-200 uppercase mt-0.5 leading-tight">
              RANKINGS &amp; CLASIFICACIÓN GALÁCTICA
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            playSfx(660);
            loadRankingsOverview();
          }}
          className="px-3 py-1 rounded bg-[#071824] border border-cyan-400/50 text-[9px] font-black tracking-widest text-cyan-200 uppercase cursor-pointer hover:border-cyan-300 shrink-0"
        >
          {isLoadingCards ? 'SINCRONIZANDO...' : `${cardSpecs.length} CATEGORÍAS DISPONIBLES`}
        </button>
      </div>

      {/* GRILLA 3x2 CON 5 TARJETAS Y ESPACIO RESERVADO */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 flex-1">
        {cardSpecs.map((spec) => {
          const theme = accentClasses[spec.accent];
          const rows = previewMap[spec.id] || [];
          const myRow = currentUserId
            ? rows.find((r) => String(r.user_id) === String(currentUserId))
            : undefined;

          return (
            <div
              key={spec.id}
              onClick={() => handleOpenRanking(spec)}
              className={`rounded-lg border p-3.5 flex flex-col justify-between gap-2.5 cursor-pointer transition-all hover:brightness-110 ${theme.card}`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-7 h-7 rounded border flex items-center justify-center shrink-0 ${theme.icon}`}
                    >
                      {spec.icon}
                    </div>
                    <h2
                      className={`text-xs sm:text-sm font-black uppercase tracking-wider truncate ${theme.title}`}
                    >
                      {spec.title}
                    </h2>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded border text-[8px] font-black uppercase shrink-0 ${theme.badge}`}
                  >
                    {spec.badge}
                  </span>
                </div>

                <p className="text-[8px] text-zinc-400 uppercase truncate">
                  {spec.subtitle}
                </p>
              </div>

              <div className="space-y-1.5 my-1">
                {rows.length === 0 ? (
                  <div className="py-5 text-center text-[8.5px] text-zinc-500 uppercase bg-black/40 rounded border border-white/5">
                    {isLoadingCards ? 'CARGANDO...' : 'SIN REGISTROS EN SERVIDOR'}
                  </div>
                ) : (
                  rows.slice(0, 3).map((entry) => {
                    const rankBadgeColor =
                      entry.rank === 1
                        ? 'text-amber-300'
                        : entry.rank === 2
                        ? 'text-zinc-300'
                        : 'text-amber-500';
                    return (
                      <div
                        key={`${spec.id}-${entry.user_id}-${entry.rank}`}
                        className={`bg-black/65 border-l-2 ${theme.bar} px-2.5 py-1.5 rounded-r flex items-center justify-between gap-2 text-[9.5px]`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`font-black shrink-0 ${rankBadgeColor}`}>
                            #{entry.rank}
                          </span>
                          <span className="font-bold text-white uppercase truncate">
                            {entry.commander_name}
                          </span>
                        </div>
                        <span className="font-black text-white shrink-0">
                          {Number(entry.score || 0).toLocaleString()}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="pt-1.5 border-t border-white/10 flex items-center justify-between text-[8.5px] font-bold uppercase">
                <span className="text-zinc-400">
                  {myRow ? `TU POSICIÓN #${myRow.rank}` : 'CONSULTAR CLASIFICACIÓN'}
                </span>
                <span className={`font-black ${theme.link}`}>VER RANKING ›</span>
              </div>
            </div>
          );
        })}

        <div className="rounded-lg border border-white/10 bg-[#040911]/80 p-3.5 flex items-center justify-center text-[9px] tracking-[0.2em] text-zinc-600 uppercase">
          // PRÓXIMAMENTE
        </div>
      </div>

      {/* MODAL DE CLASIFICACIÓN COMPLETA */}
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
                  className="p-1.5 rounded-lg bg-zinc-900 hover:bg-red-950/70 border border-zinc-700 text-zinc-300 hover:text-red-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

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
                  rankingRows.map((entry) => (
                    <div
                      key={`${entry.user_id}-${entry.rank}`}
                      className="p-2.5 sm:p-3 rounded-lg border border-cyan-950/70 bg-black/60 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg border border-cyan-500/40 bg-cyan-950/50 text-cyan-200 flex items-center justify-center text-xs font-black shrink-0">
                          #{entry.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-black text-white uppercase truncate">
                            {entry.commander_name}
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
                          {Number(entry.score || 0).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="p-3 border-t border-cyan-950 bg-[#020508] flex justify-end shrink-0">
                <button
                  onClick={() => {
                    playSfx(440);
                    setActiveRanking(null);
                  }}
                  className="px-5 py-2 rounded-lg bg-cyan-950/80 hover:bg-cyan-900/90 border border-cyan-500/50 text-cyan-200 text-[10px] font-black uppercase tracking-wider cursor-pointer"
                >
                  CERRAR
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