import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, Terminal, Radio, ShieldX, Sparkles, Coins, Skull, RefreshCw } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface ExpeditionLog {
  id: string;
  expedition_id: string;
  event_type: string;
  title: string;
  message: string;
  rewards_looted: {
    metal?: number;
    crystal?: number;
    dark_matter?: number;
    phantom_coins?: number;
  };
  damage_sustained: number;
  created_at: string;
}

const EXPEDITION_LOG_COLUMNS =
  'id, expedition_id, event_type, title, message, rewards_looted, damage_sustained, created_at';

export const ExpeditionLogsView: React.FC = () => {
  const [logs, setLogs] = useState<ExpeditionLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    let channel: any;

    const fetchBitacoras = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        if (isMounted) setLoading(false);
        return;
      }

      // 🎯 CORRECCIÓN ZERO-TRUST: Filtrado obligatorio por user.id y columnas explícitas
      const { data, error } = await supabase
        .from('expedition_logs')
        .select(EXPEDITION_LOG_COLUMNS)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (!error && data && isMounted) {
        setLogs(data as ExpeditionLog[]);
      }
      if (isMounted) {
        setLoading(false);
      }
    };

    fetchBitacoras();

    // 🛰️ TRANSMISIÓN EN TIEMPO REAL: Listener filtrado por usuario
    const listenToIncomingEvents = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      channel = supabase
        .channel(`cinematic_logs_channel_${user.id}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'expedition_logs', filter: `user_id=eq.${user.id}` },
          (payload) => {
            if (isMounted) {
              setLogs(prev => [payload.new as ExpeditionLog, ...prev]);
            }
          }
        )
        .subscribe();
    };

    listenToIncomingEvents();

    return () => {
      isMounted = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  const getEventCosmetics = (type?: string) => {
    const normalized = String(type || '').toLowerCase();
    if (normalized.includes('hostile') || normalized.includes('combat') || normalized.includes('destruct')) {
      return {
        icon: <Skull className="w-4 h-4 text-red-400" />,
        border: 'border-red-500/35 bg-red-950/10',
        text: 'text-red-400',
        bar: 'bg-red-500',
      };
    }
    if (normalized.includes('anomaly') || normalized.includes('warn') || normalized.includes('alert')) {
      return {
        icon: <ShieldAlert className="w-4 h-4 text-amber-400" />,
        border: 'border-amber-500/35 bg-amber-950/10',
        text: 'text-amber-400',
        bar: 'bg-amber-500',
      };
    }
    if (normalized.includes('discovery') || normalized.includes('claim') || normalized.includes('reward')) {
      return {
        icon: <Sparkles className="w-4 h-4 text-emerald-400" />,
        border: 'border-emerald-500/35 bg-emerald-950/10',
        text: 'text-emerald-400',
        bar: 'bg-emerald-500',
      };
    }
    if (normalized.includes('rescue') || normalized.includes('expedition') || normalized.includes('radio')) {
      return {
        icon: <Radio className="w-4 h-4 text-cyan-400" />,
        border: 'border-cyan-500/35 bg-cyan-950/10',
        text: 'text-cyan-400',
        bar: 'bg-cyan-400',
      };
    }
    return {
      icon: <Terminal className="w-4 h-4 text-cyan-300" />,
      border: 'border-cyan-500/20 bg-[#07111a]/80',
      text: 'text-cyan-200',
      bar: 'bg-cyan-500/60',
    };
  };

  if (loading) {
    return (
      <div className="w-full h-full bg-[#04080e] flex flex-col items-center justify-center gap-2 font-mono text-xs text-cyan-400">
        <RefreshCw className="w-5 h-5 animate-spin" />
        <span className="tracking-widest uppercase">Abriendo canales de telemetría...</span>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-[#04080e] text-white p-6 sm:p-8 font-sans select-none overflow-y-auto flex flex-col gap-6">
      {/* Cabecera Táctica */}
      <div className="aaa-card rounded-xl px-4 py-3.5 flex items-center justify-between gap-4 border border-cyan-500/30">
        <div className="flex items-center gap-3.5">
          <div className="p-2.5 bg-cyan-500/10 border border-cyan-400/35 rounded-xl text-cyan-300">
            <Radio className="w-5 h-5" />
          </div>
          <div className="text-left">
            <h1 className="text-lg sm:text-xl font-black tracking-widest uppercase text-white">
              Canal de Comunicaciones
            </h1>
            <p className="text-[11px] text-cyan-300/75 font-mono uppercase">
              FEED CRONOLÓGICO DE INCIDENTES EN FLOTA
            </p>
          </div>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-950/50 border border-emerald-500/35 font-mono text-[10px] font-bold text-emerald-300 uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          EN LÍNEA
        </span>
      </div>

      {/* Listado de Bitácoras Cinemáticas */}
      <div className="w-full max-w-4xl flex flex-col gap-3.5 font-mono">
        <AnimatePresence initial={false}>
          {logs.length === 0 ? (
            <div className="aaa-empty-state text-center py-16 px-6 text-cyan-200/60 text-xs rounded-2xl uppercase tracking-widest">
              Canal limpio. Sin transmisiones de radio de flotas exteriores.
            </div>
          ) : (
            logs.map((log) => {
              const style = getEventCosmetics(log.event_type);
              const hasRewards = Object.values(log.rewards_looted || {}).some(v => Number(v) > 0);

              return (
                <motion.div
                  key={log.id}
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className={`w-full border rounded-xl p-4 sm:p-5 flex flex-col gap-3 relative overflow-hidden transition-all duration-200 hover:border-cyan-400/45 text-left ${style.border}`}
                >
                  <div className="flex justify-between items-start text-[11px] font-black tracking-wide">
                    <div className="flex items-center gap-2">
                      {style.icon}
                      <span className={`uppercase ${style.text}`}>{log.title}</span>
                    </div>
                    <span className="text-zinc-400 text-[10px]">
                      {new Date(log.created_at).toLocaleTimeString()}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-200 leading-relaxed font-sans font-medium pl-6">
                    {log.message}
                  </p>

                  {(log.damage_sustained > 0 || hasRewards) && (
                    <div className="ml-6 flex flex-wrap items-center gap-2.5 text-[10px] font-bold uppercase select-none mt-1">
                      {log.damage_sustained > 0 && (
                        <div className="flex items-center gap-1.5 bg-red-950/50 border border-red-500/40 text-red-300 px-2.5 py-1 rounded">
                          <ShieldX className="w-3.5 h-3.5" />
                          Daño Casco: -{log.damage_sustained} HP
                        </div>
                      )}

                      {log.rewards_looted?.metal ? (
                        <div className="flex items-center gap-1.5 bg-amber-950/35 border border-amber-500/35 text-amber-300 px-2.5 py-1 rounded">
                          Metal: +{log.rewards_looted.metal}
                        </div>
                      ) : null}

                      {log.rewards_looted?.crystal ? (
                        <div className="flex items-center gap-1.5 bg-cyan-950/40 border border-cyan-500/30 text-cyan-300 px-2.5 py-1 rounded">
                          Cristal: +{log.rewards_looted.crystal}
                        </div>
                      ) : null}

                      {log.rewards_looted?.dark_matter ? (
                        <div className="flex items-center gap-1.5 bg-purple-950/35 border border-purple-500/30 text-purple-300 px-2.5 py-1 rounded">
                          Materia Oscura: +{log.rewards_looted.dark_matter}
                        </div>
                      ) : null}

                      {log.rewards_looted?.phantom_coins ? (
                        <div className="flex items-center gap-1.5 bg-amber-950/35 border border-amber-500/35 text-amber-300 px-2.5 py-1 rounded">
                          <Coins className="w-3.5 h-3.5" />
                          Phantom: +{log.rewards_looted.phantom_coins}
                        </div>
                      ) : null}
                    </div>
                  )}

                  <div className={`absolute top-0 left-0 w-[3px] h-full ${style.bar}`} />
                </motion.div>
              );
            })
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default ExpeditionLogsView;
