import React, { useState, useEffect, useCallback } from 'react';
import {
  RotateCcw,
  Users,
  ShieldAlert,
  Wifi,
  ChevronRight,
  UserCheck,
  Send,
  MessageSquare,
  Shield,
  Activity,
  ArrowUpCircle,
} from 'lucide-react';
import { Button } from './ui/joly-button';
import { supabase } from '../lib/supabase';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { GalaxyFrame } from './CanView';

interface Member {
  id: string;
  name: string;
  role: 'Comandante' | 'Oficial' | 'Piloto';
  level: number;
  power: number;
  status: 'online' | 'offline';
  avatar: string;
}

interface LogEntry {
  id: string | number;
  author: string;
  message: string;
  type: 'chat' | 'system' | 'combat';
  time: string;
}

interface AllianceViewProps {
  playerGems: number;
  setPlayerGems: React.Dispatch<React.SetStateAction<number>>;
  playerPower: number;
  setPlayerPower: React.Dispatch<React.SetStateAction<number>>;
  onBack: () => void;
  triggerNotification: (text: string, e?: any) => void;
}

const DEFAULT_MEMBER_AVATAR =
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=150';

export const AllianceView: React.FC<AllianceViewProps> = ({
  playerGems,
  setPlayerGems,
  setPlayerPower,
  onBack,
  triggerNotification,
}) => {
  const { playSfx } = useAudioEngine();

  const [allianceTechLevel, setAllianceTechLevel] = useState(1);
  const [techProgress, setTechProgress] = useState(0);
  const [chatInput, setChatInput] = useState('');
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [allianceName, setAllianceName] = useState<string>('VANGUARDIA GALÁCTICA');
  const [isDonating, setIsDonating] = useState(false);
  const [isSendingChat, setIsSendingChat] = useState(false);

  const [members, setMembers] = useState<Member[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const fetchAllianceData = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      setCurrentUserId(user.id);

      const { data: memberRecord } = await supabase
        .from('alliance_members')
        .select('alliance_id, role')
        .eq('user_id', user.id)
        .maybeSingle();

      const targetAllianceId = memberRecord?.alliance_id;

      if (targetAllianceId) {
        const [{ data: alliance }, { data: teamData }, { data: chatData }] = await Promise.all([
          supabase
            .from('alliances')
            .select('id, name, level')
            .eq('id', targetAllianceId)
            .maybeSingle(),
          supabase
            .from('alliance_members')
            .select(
              `
              id, role, user_id,
              user_profiles:user_id (id, username, level, power_score, avatar_url)
            `
            )
            .eq('alliance_id', targetAllianceId)
            .limit(50),
          supabase
            .from('alliance_chat_messages')
            .select('id, author_name, message, message_type, created_at')
            .eq('alliance_id', targetAllianceId)
            .order('created_at', { ascending: true })
            .limit(30),
        ]);

        if (alliance) {
          setAllianceName(alliance.name || 'VANGUARDIA GALÁCTICA');
          setAllianceTechLevel(Number(alliance.level || 1));
        }

        if (teamData && teamData.length > 0) {
          const mappedMembers: Member[] = teamData.map((m: any) => {
            const p = m.user_profiles || {};
            return {
              id: p.id || m.id,
              name: p.username || 'Comandante',
              role:
                m.role === 'LEADER'
                  ? 'Comandante'
                  : m.role === 'OFFICER'
                  ? 'Oficial'
                  : 'Piloto',
              level: Number(p.level || 1),
              power: Number(p.power_score || 0),
              status: 'online',
              avatar: p.avatar_url || DEFAULT_MEMBER_AVATAR,
            };
          });
          setMembers(mappedMembers);
        } else {
          setMembers([]);
        }

        setLogs(
          (chatData || []).map((c: any) => ({
            id: c.id,
            author: c.author_name || 'SYSTEM',
            message: c.message,
            type: (c.message_type as any) || 'chat',
            time: new Date(c.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            }),
          }))
        );
      } else {
        setMembers([]);
        setLogs([]);
      }
    } catch (err) {
      console.error('Error al cargar datos de la alianza:', err);
    }
  }, []);

  useEffect(() => {
    fetchAllianceData();
  }, [fetchAllianceData]);

  const handleDonateTech = async (e: React.MouseEvent) => {
    if (isDonating) return;
    if (playerGems < 50) {
      triggerNotification('⚠️ CRISTALES INSUFICIENTES (REQUERIDO: 50💎)', e);
      playSfx(300);
      return;
    }

    setIsDonating(true);
    try {
      const uid = currentUserId || (await supabase.auth.getUser()).data.user?.id;
      if (!uid) return;

      const { data, error } = await supabase.rpc('donate_alliance_tech_secure', {
        p_user_id: uid,
      });

      if (error) throw error;
      if (data && data.success === false) {
        throw new Error(data.error || data.message || 'Donación rechazada por el servidor.');
      }

      if (data && typeof data.new_crystals === 'number') {
        setPlayerGems(data.new_crystals);
      }
      if (data && typeof data.new_power === 'number') {
        setPlayerPower(data.new_power);
      }

      playSfx(880);
      triggerNotification('🔋 APORTE TECNOLÓGICO REGISTRADO EN SERVIDOR', e);
      await fetchAllianceData();
    } catch (err: any) {
      console.error('Error durante donación:', err);
      playSfx(300);
      triggerNotification(`⛔ ERROR EN DONACIÓN: ${err.message}`, e);
    } finally {
      setIsDonating(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMsg = chatInput.trim();
    if (!cleanMsg || isSendingChat) return;

    setIsSendingChat(true);
    try {
      const uid = currentUserId || (await supabase.auth.getUser()).data.user?.id;
      if (!uid) return;

      const { error } = await supabase.rpc('send_alliance_chat_secure', {
        p_user_id: uid,
        p_message: cleanMsg.slice(0, 400),
      });

      if (error) throw error;

      setChatInput('');
      playSfx(660);
      await fetchAllianceData();
    } catch (err) {
      console.error('Error al enviar mensaje:', err);
      playSfx(300);
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleInspectMember = (member: Member, e: React.MouseEvent) => {
    playSfx(660);
    setChatInput((prev) => (prev ? `${prev} @${member.name} ` : `@${member.name} `));
    triggerNotification(
      `📡 PILOTO ${member.name.toUpperCase()} (${member.role.toUpperCase()} • LVL ${member.level})`,
      e
    );
  };

  return (
    <GalaxyFrame
      className="w-full max-w-6xl mx-auto my-2 text-white font-mono select-none"
      innerPadding="p-5 sm:p-7"
    >
      <div className="w-full flex flex-col items-center relative">
        <div className="absolute top-0 right-0 z-20">
          <Button
            variant="secondary"
            size="sm"
            onClick={onBack}
            className="text-[8.5px] font-mono tracking-widest border border-cyan-500/30 hover:border-red-400/60 text-cyan-200 hover:text-red-300 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3 mr-1" />
            REGRESAR A BASE
          </Button>
        </div>

        <div className="text-center mb-4">
          <h2 className="text-sm font-mono tracking-[0.25em] text-red-400 font-black uppercase flex items-center justify-center gap-2">
            <ShieldAlert className="w-5 h-5" />
            RED DE ALIANZA // VANGUARDIA
          </h2>
          <p className="text-[9.5px] font-mono tracking-widest text-cyan-300/65 uppercase mt-1">
            Canal criptográfico seguro conectado al sector exterior
          </p>
        </div>

        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-5 mt-2">
          <div className="lg:col-span-8 flex flex-col gap-4">
            <div className="aaa-card border-cyan-500/30 p-5 rounded-2xl backdrop-blur-md relative overflow-hidden flex flex-col sm:flex-row items-center justify-between shadow-[0_0_30px_rgba(0,242,255,0.08)]">
              <div className="flex items-center gap-4 z-10 w-full sm:w-auto">
                <div className="w-16 h-16 rounded-xl bg-[#04080e] border border-cyan-400/50 p-1 flex items-center justify-center shadow-[0_0_15px_rgba(0,242,255,0.18)]">
                  <Shield className="w-8 h-8 text-cyan-300" />
                </div>
                <div className="text-left">
                  <h3 className="text-lg font-black tracking-widest text-white uppercase font-sans">
                    {allianceName}
                  </h3>
                  <div className="flex items-center gap-3 mt-1">
                    <div className="flex items-center gap-1 text-[9px] font-mono text-cyan-300 bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-500/30">
                      <Users className="w-3 h-3" />
                      <span>MIEMBROS: {members.length}/50</span>
                    </div>
                    <div className="flex items-center gap-1 text-[9px] font-mono text-emerald-300 bg-emerald-950/45 px-2 py-0.5 rounded border border-emerald-500/35">
                      <Activity className="w-3 h-3" />
                      <span>NIVEL DEL NÚCLEO: {allianceTechLevel}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 sm:mt-0 flex flex-col items-center sm:items-end w-full sm:w-auto z-10">
                <span className="text-[8px] font-mono tracking-widest text-zinc-400 uppercase mb-1.5">
                  PROGRESO TECNOLÓGICO
                </span>
                <div className="w-full sm:w-40 h-2 aaa-progress-track rounded-full overflow-hidden mb-2">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(0, techProgress))}%` }}
                  />
                </div>
                <button
                  onClick={handleDonateTech}
                  disabled={isDonating}
                  className="flex items-center gap-1.5 bg-red-950/45 hover:bg-red-900/60 disabled:opacity-50 border border-red-400/50 text-red-300 hover:text-white px-3 py-1.5 rounded transition-all text-[9px] font-mono font-bold tracking-widest cursor-pointer active:scale-95"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  {isDonating ? 'PROCESANDO...' : 'DONAR (50💎)'}
                </button>
              </div>
            </div>

            <div className="aaa-surface border-cyan-500/25 p-4 rounded-2xl backdrop-blur-md flex-1 overflow-hidden flex flex-col min-h-[350px]">
              <h4 className="text-[10px] font-mono tracking-[0.2em] text-cyan-300/80 uppercase border-b border-cyan-500/20 pb-2 mb-3 flex items-center gap-2 text-left">
                <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                REGISTRO DE PERSONAL ACTIVO
              </h4>

              <div className="flex-1 overflow-y-auto scrollbar-none space-y-2 pr-1">
                {members.length === 0 ? (
                  <span className="text-zinc-500 italic text-[9px] text-center my-auto block py-8">
                    Sin miembros registrados o no perteneces a una alianza activa.
                  </span>
                ) : (
                  members.map((member) => (
                    <div
                      key={member.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between p-3 bg-[#04080e]/85 border border-cyan-500/15 hover:border-cyan-400/40 transition-colors rounded-xl"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <img
                            src={member.avatar}
                            alt={member.name}
                            className="w-10 h-10 rounded-full object-cover border border-cyan-500/40"
                          />
                          <div
                            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#04080e] ${
                              member.status === 'online' ? 'bg-emerald-400' : 'bg-zinc-600'
                            }`}
                          />
                        </div>
                        <div className="flex flex-col text-left">
                          <span className="text-[11px] font-bold text-white font-sans">
                            {member.name}
                          </span>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span
                              className={`text-[8.5px] font-mono px-1.5 py-0.5 rounded border ${
                                member.role === 'Comandante'
                                  ? 'bg-amber-950/60 text-amber-300 border-amber-500/35'
                                  : member.role === 'Oficial'
                                  ? 'bg-cyan-950/60 text-cyan-300 border-cyan-500/35'
                                  : 'bg-[#07111a] text-zinc-400 border-cyan-900/40'
                              }`}
                            >
                              {member.role.toUpperCase()}
                            </span>
                            <span className="text-[9px] font-mono text-zinc-400">
                              NIVEL {member.level}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-2 sm:mt-0 flex items-center gap-4 border-t sm:border-t-0 sm:border-l border-cyan-500/15 pt-2 sm:pt-0 sm:pl-4">
                        <div className="flex flex-col sm:items-end">
                          <span className="text-[7.5px] font-mono text-zinc-400 tracking-widest uppercase">
                            Poder Táctico
                          </span>
                          <span className="text-[10px] font-mono text-cyan-300 font-bold">
                            {member.power.toLocaleString()}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleInspectMember(member, e)}
                          className="p-1.5 rounded bg-[#07111a] hover:bg-cyan-950/80 text-cyan-300 hover:text-white transition-colors border border-cyan-500/30 cursor-pointer"
                          title={`Mencionar a ${member.name}`}
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 flex flex-col aaa-card border-cyan-500/30 rounded-2xl backdrop-blur-md overflow-hidden min-h-[400px] shadow-[0_0_24px_rgba(0,242,255,0.08)] relative">
            <div className="px-4 py-3 border-b border-cyan-500/25 bg-[#07111a]/90 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-emerald-400" />
                <span className="text-[10px] font-mono tracking-widest font-black text-white uppercase">
                  COM-LINK CIFRADO
                </span>
              </div>
              <div className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-none flex flex-col font-mono text-[9.5px]">
              {logs.length === 0 ? (
                <span className="text-zinc-500 italic text-[9px] text-center my-auto">
                  Sin transmisiones recientes.
                </span>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className={`p-2 rounded-lg border text-left ${
                      log.type === 'system'
                        ? 'bg-cyan-950/35 border-cyan-500/30 text-cyan-200'
                        : log.type === 'combat'
                        ? 'bg-amber-950/35 border-amber-500/30 text-amber-200'
                        : 'bg-[#07111a]/80 border-cyan-500/15 text-zinc-200'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-1 opacity-75 text-[7.5px] uppercase tracking-wider">
                      <span
                        className={`font-black ${
                          log.author === 'SYSTEM' ? 'text-amber-300' : 'text-cyan-300'
                        }`}
                      >
                        {log.author}
                      </span>
                      <span>{log.time}</span>
                    </div>
                    <div className="leading-relaxed">{log.message}</div>
                  </div>
                ))
              )}
            </div>

            <div className="p-3 border-t border-cyan-500/25 bg-[#04080e]/90 relative z-10">
              <form onSubmit={handleSendMessage} className="flex gap-2">
                <div className="relative flex-1">
                  <MessageSquare className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-cyan-400/60" />
                  <input
                    type="text"
                    maxLength={400}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Transmitir mensaje..."
                    className="w-full bg-[#07111a] border border-cyan-500/30 rounded-lg py-2 pl-8 pr-3 text-[10px] font-mono text-white placeholder-zinc-500 focus:outline-none focus:border-cyan-400 transition-colors uppercase"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!chatInput.trim() || isSendingChat}
                  className="bg-gradient-to-r from-cyan-500 to-emerald-500 hover:brightness-110 disabled:opacity-40 disabled:from-zinc-800 disabled:to-zinc-800 text-[#04080e] disabled:text-zinc-500 p-2 rounded-lg transition-colors cursor-pointer font-bold"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </GalaxyFrame>
  );
};