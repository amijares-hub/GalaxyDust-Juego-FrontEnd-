import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Target,
  CheckCircle2,
  Clock,
  Sparkles,
  ChevronLeft,
  Zap,
  Gift,
  RefreshCw,
} from 'lucide-react';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { supabase } from '../lib/supabase';

export type MissionCategoryKey = 'DAILY' | 'WEEKLY' | 'EPIC';

export interface Mission {
  id: string;
  category: MissionCategoryKey;
  title: string;
  description: string;
  progress: number;
  maxProgress: number;
  rewardLabel: string;
  claimed: boolean;
}

interface MissionViewProps {
  triggerNotification?: (text: string, e?: any) => void;
  onBack?: () => void;
}

const normalizeMissionCategory = (raw: any): MissionCategoryKey => {
  const u = String(raw || 'DAILY').toUpperCase();
  if (u.includes('WEEK') || u.includes('SEM')) return 'WEEKLY';
  if (u.includes('EPIC') || u.includes('ÉPIC') || u.includes('MONTH') || u.includes('EVENT')) {
    return 'EPIC';
  }
  return 'DAILY';
};

export const MissionView: React.FC<MissionViewProps> = ({
  triggerNotification,
  onBack,
}) => {
  const { playSfx } = useAudioEngine();
  const [activeTab, setActiveTab] = useState<MissionCategoryKey>('DAILY');
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const fetchMissions = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) {
        setMissions([]);
        return;
      }

      const { data: rows, error } = await supabase
        .from('user_missions')
        .select('*')
        .eq('user_id', user.id)
        .limit(100);

      if (error || !Array.isArray(rows)) {
        setMissions([]);
        return;
      }

      const mapped: Mission[] = rows.map((row: any, idx: number) => {
        const progress = Number(row.progress ?? row.current_progress ?? 0) || 0;
        const maxProgress = Math.max(
          1,
          Number(row.max_progress ?? row.target_progress ?? row.goal ?? 1) || 1
        );
        const rewardParts: string[] = [];
        if (Number(row.reward_metal || 0) > 0) {
          rewardParts.push(`+${Number(row.reward_metal).toLocaleString()} METAL`);
        }
        if (Number(row.reward_crystal || 0) > 0) {
          rewardParts.push(`+${Number(row.reward_crystal).toLocaleString()} CRISTAL`);
        }
        if (Number(row.reward_xp || row.reward_exp || 0) > 0) {
          rewardParts.push(`+${Number(row.reward_xp || row.reward_exp).toLocaleString()} XP`);
        }
        if (row.reward_label || row.reward) {
          rewardParts.push(String(row.reward_label || row.reward));
        }

        return {
          id: String(row.id ?? row.mission_id ?? `mission-${idx}`),
          category: normalizeMissionCategory(row.category || row.mission_type || row.type),
          title: String(row.title || row.name || `MISIÓN #${idx + 1}`).toUpperCase(),
          description: String(row.description || ''),
          progress,
          maxProgress,
          rewardLabel: rewardParts.join(' • ') || 'RECOMPENSA',
          claimed: Boolean(row.claimed ?? row.is_claimed ?? false),
        };
      });

      setMissions(mapped);
    } catch (err) {
      console.error('[MISSIONS] Error al cargar misiones:', err);
      setMissions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMissions();
  }, [fetchMissions]);

  const handleClaimMission = async (mission: Mission) => {
    if (claimingId || mission.claimed || mission.progress < mission.maxProgress) return;
    setClaimingId(mission.id);
    playSfx(1200);

    try {
      const { error } = await supabase.rpc('claim_mission_reward_secure', {
        p_mission_id: mission.id,
      });

      if (error) {
        triggerNotification?.(`⛔ ERROR AL RECLAMAR: ${error.message}`);
        return;
      }

      setMissions((prev) =>
        prev.map((m) => (m.id === mission.id ? { ...m, claimed: true } : m))
      );
      window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
      triggerNotification?.(`🎉 RECOMPENSA RECLAMADA: ${mission.rewardLabel}`);
    } catch (err: any) {
      triggerNotification?.(`⛔ ERROR AL RECLAMAR: ${err?.message || 'Error'}`);
    } finally {
      setClaimingId(null);
    }
  };

  const visibleMissions = missions.filter((m) => m.category === activeTab);
  const completedCount = missions.filter((m) => m.progress >= m.maxProgress).length;
  const claimedCount = missions.filter((m) => m.claimed).length;
  const claimableCount = missions.filter(
    (m) => !m.claimed && m.progress >= m.maxProgress
  ).length;

  return (
    <div className="w-full h-full max-h-full flex flex-col overflow-y-auto p-2 sm:p-3 custom-scrollbar font-mono text-left select-none text-white bg-[#03070d] gap-2.5">
      <div className="bg-[#050c15] border border-cyan-500/35 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          {onBack && (
            <button
              type="button"
              onClick={() => {
                playSfx(440);
                onBack();
              }}
              className="w-7 h-7 rounded bg-[#071522] border border-cyan-400/50 text-cyan-300 hover:border-cyan-300 flex items-center justify-center cursor-pointer shrink-0"
              title="Volver"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-8 h-8 rounded bg-cyan-950/60 border border-cyan-400/50 text-cyan-300 flex items-center justify-center shrink-0">
            <Target className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[8px] tracking-[0.2em] text-cyan-300/75 uppercase leading-none">
              CENTRO DE OPERACIONES // OBJETIVOS ACTIVOS
            </div>
            <h1 className="text-sm sm:text-base font-black tracking-[0.14em] text-cyan-200 uppercase mt-0.5 leading-tight">
              MISIONES DEL COMANDANTE
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              playSfx(660);
              fetchMissions();
            }}
            className="p-1.5 rounded bg-[#071824] border border-cyan-400/40 text-cyan-200 hover:border-cyan-300 cursor-pointer"
            title="Sincronizar misiones"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <div className="px-3 py-1 rounded bg-[#071824] border border-cyan-400/45 text-[9px] font-black tracking-widest text-cyan-200 uppercase">
            {claimableCount} LISTAS PARA RECLAMAR
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-900/50 pb-2 shrink-0 text-[9px] font-bold uppercase">
        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'DAILY', label: 'DIARIAS' },
              { id: 'WEEKLY', label: 'SEMANALES' },
              { id: 'EPIC', label: 'ÉPICAS' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            const readyInTab = missions.filter(
              (m) => m.category === tab.id && m.progress >= m.maxProgress && !m.claimed
            ).length;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playSfx(660);
                  setActiveTab(tab.id);
                }}
                className={`px-3 py-1.5 rounded border cursor-pointer transition-all flex items-center gap-1.5 ${
                  active
                    ? 'bg-cyan-950 text-cyan-200 border-cyan-400 font-black'
                    : 'bg-[#050d16] text-zinc-400 border-cyan-950 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {readyInTab > 0 && (
                  <span className="px-1.5 py-0.2 rounded bg-cyan-500 text-[#04080e] text-[7.5px] font-black">
                    +{readyInTab}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-8 flex flex-col gap-2.5 overflow-y-auto pr-0.5 custom-scrollbar">
          <div className="flex items-center justify-between text-[8.5px] text-zinc-400 uppercase">
            <span>MISIONES {activeTab}</span>
            <span>
              {claimedCount} / {visibleMissions.length} RECLAMADAS
            </span>
          </div>

          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key={`loading-${activeTab}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 min-h-[240px] rounded-lg border border-cyan-500/25 bg-[#050c15] p-8 flex items-center justify-center text-xs text-cyan-300 uppercase"
              >
                SINCRONIZANDO MISIONES...
              </motion.div>
            ) : visibleMissions.length === 0 ? (
              <motion.div
                key={`empty-${activeTab}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex-1 min-h-[240px] rounded-lg border border-cyan-500/25 bg-[#050c15] p-8 flex flex-col items-center justify-center text-center gap-2"
              >
                <Target className="w-7 h-7 text-cyan-400/70" />
                <div className="text-xs font-black text-white uppercase tracking-wider">
                  SIN MISIONES EN ESTA CATEGORÍA
                </div>
                <p className="text-[9px] text-zinc-400 max-w-sm">
                  No hay misiones activas en este canal para tu cuenta en este momento.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key={`list-${activeTab}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-2.5"
              >
                {visibleMissions.map((mission) => {
                  const isComplete = mission.progress >= mission.maxProgress;
                  const pct = Math.min(
                    100,
                    Math.max(
                      0,
                      Math.round((mission.progress / (mission.maxProgress || 1)) * 100)
                    )
                  );
                  return (
                    <div
                      key={mission.id}
                      className="rounded-lg border border-cyan-500/40 bg-[#050f19] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-lg border border-cyan-400/50 bg-cyan-950/60 text-cyan-300 flex items-center justify-center shrink-0">
                          <Zap className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="text-xs font-black text-white uppercase tracking-wider truncate">
                            {mission.title}
                          </div>
                          {mission.description && (
                            <div className="text-[9px] text-zinc-400 truncate">
                              {mission.description}
                            </div>
                          )}
                          <div className="w-full h-2 rounded-full bg-black/80 border border-cyan-950 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-cyan-400 to-teal-300 transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <span className="text-[9px] text-zinc-300 font-bold">
                          {mission.progress} / {mission.maxProgress}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-500/35 text-[8px] font-bold text-cyan-200 uppercase">
                          {mission.rewardLabel}
                        </span>
                        {mission.claimed ? (
                          <span className="px-2.5 py-1 rounded bg-emerald-950/70 border border-emerald-500/50 text-[8px] font-black text-emerald-300 uppercase flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> RECLAMADA
                          </span>
                        ) : isComplete ? (
                          <button
                            type="button"
                            disabled={claimingId === mission.id}
                            onClick={() => handleClaimMission(mission)}
                            className="px-3 py-1 rounded bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-[#04080e] text-[8.5px] font-black uppercase cursor-pointer flex items-center gap-1"
                          >
                            <Sparkles className="w-3 h-3" /> RECLAMAR
                          </button>
                        ) : (
                          <span className="px-2.5 py-1 rounded bg-black/60 border border-zinc-800 text-[8px] font-bold text-zinc-500 uppercase flex items-center gap-1">
                            <Clock className="w-3 h-3" /> EN PROGRESO
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-2.5">
          <div className="rounded-lg border border-amber-500/35 bg-[#050d16] p-3 space-y-2">
            <div className="text-[8.5px] font-black tracking-widest text-amber-300 uppercase">
              RACHA DE CONEXIÓN
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-black text-amber-400">0</span>
              <span className="text-[8px] text-zinc-400 uppercase leading-tight">
                DÍAS CONSECUTIVOS
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1 pt-1">
              {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                <div
                  key={day}
                  className="h-6 rounded border border-zinc-800 bg-black/60 text-zinc-500 text-[8px] font-bold flex items-center justify-center"
                >
                  {day}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-purple-500/35 bg-[#050d16] p-3 flex flex-col items-center text-center gap-2">
            <span className="text-[8.5px] font-black tracking-widest text-purple-300 uppercase self-start">
              COFRE DE MISIONES
            </span>
            <div className="w-12 h-12 rounded-lg border border-purple-400/50 bg-purple-950/40 text-purple-300 flex items-center justify-center">
              <Gift className="w-6 h-6" />
            </div>
            <span className="text-[8px] text-zinc-400 uppercase">
              RECLAMA {claimedCount} / {missions.length} MISIONES
            </span>
          </div>

          <div className="rounded-lg border border-cyan-500/30 bg-[#050d16] p-3 space-y-2 flex-1">
            <span className="text-[8.5px] font-black tracking-widest text-cyan-300 uppercase block">
              RESUMEN
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded border border-cyan-950 bg-black/60 p-2">
                <div className="text-[7px] text-zinc-500 uppercase">COMPLETADAS</div>
                <div className="text-sm font-black text-cyan-300 mt-0.5">{completedCount}</div>
              </div>
              <div className="rounded border border-cyan-950 bg-black/60 p-2">
                <div className="text-[7px] text-zinc-500 uppercase">RECLAMADAS</div>
                <div className="text-sm font-black text-emerald-300 mt-0.5">{claimedCount}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MissionView;