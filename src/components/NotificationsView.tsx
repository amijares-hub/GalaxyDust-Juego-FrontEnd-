import React, { useState, useMemo, useEffect } from 'react';
import {
  Bell,
  Rocket,
  ShoppingBag,
  Shield,
  Users,
  Cpu,
  AlertTriangle,
  Search,
  ChevronLeft,
  X,
  RefreshCw,
} from 'lucide-react';
import { useNotifications, NotificationRecord } from '../hooks/useNotifications';
import { useAudioEngine } from '../hooks/useAudioEngine';

interface NotificationsViewProps {
  onBack?: () => void;
  triggerNotification?: (text: string, e?: any) => void;
}

export type FeedTabKey = 'ALL' | 'EXPEDITION' | 'MARKET' | 'REQUEST' | 'ALLIANCE' | 'SYSTEM';

export type NotificationEntry = NotificationRecord & {
  id?: string | number;
  notification_id?: string | number;
  event_type?: string;
  type?: string;
  actions?: string[];
  metadata?: Record<string, any>;
};

const OFFICIAL_KEYWORDS = [
  'OFICIAL',
  'OFFICIAL',
  'THC-NET',
  'COMUNICADO',
  'SISTEMA',
  'SYSTEM',
  'ANUNCIO',
  'EVENTO',
  'MAINTENANCE',
  'MANTENIMIENTO',
  'UPDATE',
  'ACTUALIZACIÓN',
  'ERROR',
  'EXPEDITION',
  'EXPEDICIÓN',
  'DOMINATION',
  'DOMINACIÓN',
  'MARKET',
  'MERCADO',
  'AUCTION',
  'SUBASTA',
  'PHANTOM',
  'ALLIANCE',
  'ALIANZA',
  'FRIEND',
  'AMISTAD',
  'INVITE',
  'INVITACIÓN',
  'REQUEST',
  'SOLICITUD',
];

export const isOfficialComunicado = (item: any): boolean => {
  if (!item || typeof item !== 'object') return false;
  if (item.is_official === true || item.official === true) return true;
  const raw = `${item.category || ''} ${item.event_type || ''} ${item.type || ''} ${
    item.title || ''
  } ${item.source || ''}`.toUpperCase();
  if (!raw.trim()) return true;
  return OFFICIAL_KEYWORDS.some((kw) => raw.includes(kw));
};

const FEED_TABS: Array<{ key: FeedTabKey; label: string }> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'EXPEDITION', label: 'Expediciones' },
  { key: 'MARKET', label: 'Mercado / Phantom' },
  { key: 'REQUEST', label: 'Solicitudes' },
  { key: 'ALLIANCE', label: 'Alianza' },
  { key: 'SYSTEM', label: 'Sistema' },
];

const getNotificationId = (item: NotificationEntry, fallbackIndex = 0): string => {
  const raw = item.id ?? item.notification_id;
  if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
    return String(raw);
  }
  return `notif-${fallbackIndex}`;
};

const matchesAny = (haystack: string, tokens: string[]): boolean =>
  tokens.some((t) => haystack.includes(t));

const classifyNotification = (n: NotificationEntry): {
  tab: Exclude<FeedTabKey, 'ALL'>;
  tag: string;
  accent: string;
  badgeBg: string;
  border: string;
} => {
  const raw = `${n.category || ''} ${n.event_type || ''} ${n.type || ''} ${n.title || ''} ${
    n.message || ''
  }`.toUpperCase();

  if (
    matchesAny(raw, [
      'FRIEND_REQUEST',
      'SOLICITUD_AMISTAD',
      'AMISTAD',
      'FRIEND',
      'ALLIANCE_REQUEST',
      'SOLICITUD_ALIANZA',
      'INVITE',
      'INVITACION',
      'INVITACIÓN',
      'REQUEST',
      'SOLICIT',
      'RECLUT',
    ])
  ) {
    return {
      tab: 'REQUEST',
      tag: 'Solicitud',
      accent: 'text-sky-300',
      badgeBg: 'bg-sky-950/60 border-sky-400/60',
      border: 'border-l-sky-400',
    };
  }

  if (
    matchesAny(raw, [
      'PHANTOM',
      'OFFER',
      'OFERTA',
      'MARKET',
      'MERCADO',
      'AUCTION',
      'SUBASTA',
      'BUY',
      'COMPRA',
      'SELL',
      'VENTA',
      'LISTING',
      'PUBLICA',
      'WITHDRAW',
      'RETIR',
      'TRADE',
      'P2P',
    ])
  ) {
    const isPhantom = raw.includes('PHANTOM') || raw.includes('OFERTA') || raw.includes('OFFER');
    return {
      tab: 'MARKET',
      tag: isPhantom ? 'Phantom' : 'Mercado',
      accent: isPhantom ? 'text-purple-300' : 'text-amber-300',
      badgeBg: isPhantom
        ? 'bg-purple-950/60 border-purple-400/60'
        : 'bg-amber-950/60 border-amber-400/60',
      border: isPhantom ? 'border-l-purple-400' : 'border-l-amber-400',
    };
  }

  if (
    matchesAny(raw, [
      'STAR_UNDER_ATTACK',
      'ESTRELLA_ATACADA',
      'DOMINATION_ATTACK',
      'DOMINATION',
      'DOMINACION',
      'DOMINACIÓN',
      'EXPEDITION',
      'EXPEDICION',
      'EXPEDICIÓN',
      'DISPATCH',
      'LAUNCH',
      'RETURN',
      'REGRES',
      'ANOMALY',
      'ANOMALÍA',
      'EXP_EVENT',
      'EVENTO_EXPEDICION',
      'MINING_RUN',
    ])
  ) {
    return {
      tab: 'EXPEDITION',
      tag: 'Expedición',
      accent: 'text-cyan-300',
      badgeBg: 'bg-cyan-950/60 border-cyan-400/60',
      border: 'border-l-cyan-400',
    };
  }

  if (
    matchesAny(raw, [
      'ALLIANCE',
      'ALIANZA',
      'GUILD',
      'CLAN',
      'DEPOT',
      'WAR',
      'GUERRA',
      'PACT',
      'PACTO',
      'ALLIANCE_CHAT',
      'ALIANZA_MSG',
    ])
  ) {
    return {
      tab: 'ALLIANCE',
      tag: 'Alianza',
      accent: 'text-blue-300',
      badgeBg: 'bg-blue-950/60 border-blue-400/60',
      border: 'border-l-blue-400',
    };
  }

  return {
    tab: 'SYSTEM',
    tag: 'Sistema',
    accent: 'text-rose-400',
    badgeBg: 'bg-rose-950/60 border-rose-500/60',
    border: 'border-l-rose-400',
  };
};

const formatRelativeTime = (isoDate?: string): string => {
  if (!isoDate) return 'AHORA';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'AHORA';
  if (mins < 60) return `HACE ${mins} MIN`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `HACE ${hours} H`;
  return `HACE ${Math.floor(hours / 24)} D`;
};

const renderCategoryIcon = (tab: Exclude<FeedTabKey, 'ALL'>, className: string) => {
  switch (tab) {
    case 'EXPEDITION':
      return <Rocket className={className} />;
    case 'MARKET':
      return <ShoppingBag className={className} />;
    case 'REQUEST':
      return <Users className={className} />;
    case 'ALLIANCE':
      return <Shield className={className} />;
    case 'SYSTEM':
      return <AlertTriangle className={className} />;
    default:
      return <Cpu className={className} />;
  }
};

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  onBack,
  triggerNotification,
}) => {
  const { playSfx } = useAudioEngine();
  const {
    notifications,
    unreadCount,
    loading,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    refresh,
  } = useNotifications();

  const items = useMemo(
    () => (Array.isArray(notifications) ? (notifications as NotificationEntry[]) : []),
    [notifications]
  );

  const [activeTab, setActiveTab] = useState<FeedTabKey>('ALL');
  const [onlyUnread, setOnlyUnread] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onBack) {
        playSfx(440);
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, playSfx]);

  const tabUnreadCounts = useMemo(() => {
    const counts: Record<FeedTabKey, number> = {
      ALL: 0,
      EXPEDITION: 0,
      MARKET: 0,
      REQUEST: 0,
      ALLIANCE: 0,
      SYSTEM: 0,
    };
    items.forEach((n) => {
      if (!n.is_read) {
        counts.ALL += 1;
        const meta = classifyNotification(n);
        counts[meta.tab] += 1;
      }
    });
    return counts;
  }, [items]);

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .map((item, idx) => ({ item, id: getNotificationId(item, idx) }))
      .filter(({ item }) => {
        const meta = classifyNotification(item);
        if (activeTab !== 'ALL' && meta.tab !== activeTab) return false;
        if (onlyUnread && item.is_read) return false;
        if (q) {
          const haystack = `${item.title || ''} ${item.message || ''} ${meta.tag}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });
  }, [items, activeTab, onlyUnread, searchQuery]);

  const handleToggleItem = async (entryId: string, item: NotificationEntry) => {
    if (!item.is_read) {
      await markAsRead(entryId);
    }
    setOpenId((prev) => (prev === entryId ? null : entryId));
  };

  const handleActionClick = (item: NotificationEntry, actionLabel: string) => {
    playSfx(880);
    triggerNotification?.(`${actionLabel.toUpperCase()} · ${item.title}`);
    window.dispatchEvent(
      new CustomEvent('gd_notification_action', {
        detail: { notification: item, action: actionLabel },
      })
    );
  };

  return (
    <div
      style={{
        clipPath:
          'polygon(24px 0,calc(100% - 24px) 0,100% 24px,100% calc(100% - 24px),calc(100% - 24px) 100%,24px 100%,0 calc(100% - 24px),0 24px)',
      }}
      className="relative w-full max-h-[82dvh] flex flex-col bg-gradient-to-b from-[#051221]/98 to-[#030812]/98 border-2 border-cyan-400/75 shadow-[0_0_60px_rgba(0,242,255,0.24)] font-mono text-cyan-50 overflow-hidden select-none"
    >
      <div className="flex flex-wrap items-center gap-3 px-5 pt-4 pb-3 shrink-0">
        {onBack && (
          <button
            type="button"
            aria-label="Volver"
            onClick={() => {
              playSfx(440);
              onBack();
            }}
            className="w-9 h-9 rounded-full border-2 border-cyan-400/80 bg-cyan-500/10 hover:bg-cyan-400 hover:text-[#04080e] text-cyan-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}

        <h2 className="text-base sm:text-xl font-black tracking-[0.08em] uppercase text-white drop-shadow-[0_0_12px_rgba(0,242,255,0.5)]">
          Comunicados oficiales
        </h2>

        <span className="px-2.5 py-1 border border-cyan-400/75 bg-cyan-500/10 text-cyan-300 text-[9px] font-extrabold tracking-[0.14em] uppercase flex items-center gap-2">
          <i className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#00f2ff] animate-pulse" />
          THC-NET FEED
        </span>

        <button
          type="button"
          onClick={() => {
            playSfx(660);
            refresh();
          }}
          className="ml-auto p-1.5 border border-cyan-900/80 hover:border-cyan-400 text-cyan-300 bg-[#061526] cursor-pointer"
          title="Sincronizar comunicados"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 px-5 pb-2.5 shrink-0">
        {FEED_TABS.map((t) => {
          const active = activeTab === t.key;
          const unreadInTab = tabUnreadCounts[t.key];
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                playSfx(660);
                setActiveTab(t.key);
              }}
              className={`px-3 py-2 border text-[10px] font-bold tracking-[0.14em] uppercase flex items-center gap-2 transition-all cursor-pointer ${
                active
                  ? 'border-cyan-400 text-cyan-200 bg-cyan-500/15 shadow-[0_0_14px_rgba(0,242,255,0.28)]'
                  : 'border-cyan-950 bg-[#061423] text-cyan-300/60 hover:text-cyan-100 hover:border-cyan-700/70'
              }`}
            >
              <span>{t.label}</span>
              {unreadInTab > 0 && (
                <em className="not-italic bg-amber-400 text-[#1a0f00] text-[9px] font-black px-1.5 min-w-[18px] text-center">
                  {unreadInTab}
                </em>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pb-3 border-b border-cyan-900/60 shrink-0">
        <div className="flex items-center border border-cyan-900/80 focus-within:border-cyan-400 bg-[#040c17]/90 flex-1 max-w-[260px]">
          <Search className="w-3.5 h-3.5 ml-2.5 text-cyan-400/60 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="BUSCAR COMUNICADO…"
            className="w-full bg-transparent px-2.5 py-2 text-[11px] text-cyan-50 placeholder-cyan-400/45 outline-none uppercase"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setOnlyUnread(false)}
            className={`px-3 py-2 border text-[9px] font-extrabold tracking-[0.14em] uppercase cursor-pointer ${
              !onlyUnread
                ? 'border-cyan-400 text-cyan-200 bg-cyan-500/15'
                : 'border-cyan-950 text-cyan-300/60 hover:border-cyan-400 hover:text-cyan-200'
            }`}
          >
            Ver todas
          </button>
          <button
            type="button"
            onClick={() => setOnlyUnread(true)}
            className={`px-3 py-2 border text-[9px] font-extrabold tracking-[0.14em] uppercase cursor-pointer ${
              onlyUnread
                ? 'border-cyan-400 text-cyan-200 bg-cyan-500/15'
                : 'border-cyan-950 text-cyan-300/60 hover:border-cyan-400 hover:text-cyan-200'
            }`}
          >
            No leídas
          </button>
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={() => {
              playSfx(660);
              markAllAsRead();
              triggerNotification?.('TODOS MARCADOS COMO LEÍDOS');
            }}
            className="px-3 py-2 border border-cyan-950 text-cyan-300/60 hover:border-cyan-400 hover:text-cyan-200 disabled:opacity-35 disabled:cursor-default text-[9px] font-extrabold tracking-[0.14em] uppercase cursor-pointer"
          >
            Marcar leídas
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3 space-y-2 custom-scrollbar relative">
        {loading && items.length === 0 ? (
          <div className="py-12 text-center text-[11px] tracking-[0.2em] text-cyan-300 uppercase">
            SINCRONIZANDO COMUNICADOS...
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-center text-cyan-300/65">
            <Bell className="w-11 h-11 opacity-60 text-cyan-400" />
            <span className="text-[11px] tracking-[0.22em] uppercase">
              NO HAY COMUNICADOS OFICIALES REGISTRADOS
            </span>
          </div>
        ) : (
          filteredNotifications.map(({ item, id: entryId }) => {
            const meta = classifyNotification(item);
            const isOpen = openId === entryId;
            const isUnread = !item.is_read;
            const actions: string[] = Array.isArray(item.actions)
              ? item.actions
              : meta.tab === 'EXPEDITION'
              ? ['Ver expedición']
              : meta.tab === 'MARKET'
              ? ['Ver mercado']
              : meta.tab === 'REQUEST'
              ? ['Aceptar', 'Rechazar']
              : meta.tab === 'ALLIANCE'
              ? ['Ver alianza']
              : ['Ver informe'];

            return (
              <div
                key={entryId}
                role="button"
                tabIndex={0}
                onClick={() => handleToggleItem(entryId, item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleToggleItem(entryId, item);
                  }
                }}
                className={`relative grid grid-cols-[40px_minmax(0,1fr)_auto] gap-3.5 items-start border border-l-[3px] ${meta.border} p-3 text-left cursor-pointer transition-colors ${
                  isUnread
                    ? 'border-cyan-400/65 bg-[#071f33]'
                    : 'border-cyan-950 bg-[#061423]/75 hover:border-cyan-700/80'
                }`}
              >
                <div
                  className={`w-10 h-10 border flex items-center justify-center shrink-0 ${meta.badgeBg}`}
                >
                  {renderCategoryIcon(meta.tab, `w-5 h-5 ${meta.accent}`)}
                </div>

                <div className="min-w-0">
                  <div
                    className={`text-[8px] font-extrabold tracking-[0.18em] uppercase ${meta.accent}`}
                  >
                    {meta.tag}
                  </div>
                  <h3 className="text-[13px] font-bold tracking-[0.04em] uppercase text-white mt-0.5 truncate">
                    {item.title}
                  </h3>
                  <p
                    className={`text-[11px] leading-relaxed mt-0.5 ${
                      isOpen ? 'text-cyan-50' : 'text-cyan-300/60 line-clamp-1'
                    }`}
                  >
                    {item.message}
                  </p>

                  {isOpen && (
                    <div
                      className="mt-2.5 flex flex-wrap gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {actions.map((act) => (
                        <button
                          key={act}
                          type="button"
                          onClick={() => handleActionClick(item, act)}
                          className={`px-3 py-1.5 border text-[9px] font-black tracking-[0.12em] uppercase cursor-pointer hover:brightness-110 ${meta.badgeBg} ${meta.accent}`}
                        >
                          {act}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2 text-[9px] tracking-[0.1em] text-cyan-300/60 shrink-0">
                  <span className="whitespace-nowrap">{formatRelativeTime(item.created_at)}</span>
                  <div className="flex items-center gap-2">
                    {isUnread && (
                      <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#00f2ff]" />
                    )}
                    <button
                      type="button"
                      aria-label="Eliminar comunicado"
                      onClick={(e) => {
                        e.stopPropagation();
                        playSfx(440);
                        deleteNotification(entryId);
                        if (openId === entryId) setOpenId(null);
                      }}
                      className="w-6 h-6 border border-cyan-950 hover:border-rose-400 hover:text-rose-400 text-cyan-300/60 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-cyan-900/60 bg-[#040c16]/95 text-[10px] tracking-[0.14em] text-cyan-300/70 shrink-0">
        <span>
          COMUNICADOS TOTALES: <strong className="text-white">{items.length}</strong>{' '}
           |  SIN LEER: <strong className="text-white">{unreadCount}</strong>
        </span>

        {onBack && (
          <button
            type="button"
            onClick={() => {
              playSfx(440);
              onBack();
            }}
            className="px-5 py-2 border border-cyan-400 bg-cyan-500/15 hover:bg-cyan-400 hover:text-[#04080e] text-cyan-300 text-[11px] font-black tracking-[0.14em] uppercase cursor-pointer transition-colors"
          >
            Volver
          </button>
        )}
      </div>
    </div>
  );
};

export default NotificationsView;