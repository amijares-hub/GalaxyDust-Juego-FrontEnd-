import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useTutorialStore } from '../store/useTutorialStore';

interface HeaderProps {
  userProfile?: any;
  activeTab?: string;
  onSelectTab?: (tab: string) => void;
  unreadNotificationsCount?: number;
  onOpenNotifications?: () => void;
  onOpenSettings?: () => void;
  onOpenProfile?: () => void;
  utcTime?: string;
}

const SAFE_FALLBACK_AVATAR =
  'https://images.unsplash.com/photo-1566492031773-4f4e44671857?q=80&w=200&auto=format&fit=crop';

const resolveAvatarUrl = (rawUrl?: string): string => {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.trim() === '') {
    return SAFE_FALLBACK_AVATAR;
  }
  const clean = rawUrl.trim();
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean;
  }
  return `https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/galaxy-assets/${clean.replace(
    /^\/+/,
    ''
  )}`;
};

const isTabActive = (currentActive: string = '', tabId: string): boolean => {
  const cleanActive = currentActive.trim().toUpperCase();
  const cleanTab = tabId.trim().toUpperCase();

  if (cleanActive === cleanTab) return true;

  if (cleanTab === 'MARKET') {
    return ['MARKET', 'MARKETPLACE', 'MARKETPLACE_P2P', 'P2P'].includes(cleanActive);
  }
  if (cleanTab === 'EXPEDITIONS' || cleanTab === 'EXPEDITION') {
    return ['EXPEDITION', 'EXPEDITIONS', 'FLIGHTS', 'EXPEDICION', 'EXPEDICIONES'].includes(
      cleanActive
    );
  }
  if (cleanTab === 'CAN') {
    return ['CAN', 'C.A.N.', 'C.A.N'].includes(cleanActive);
  }
  if (cleanTab === 'INVENTORY') {
    return ['INVENTORY', 'INVENTARIO'].includes(cleanActive);
  }
  if (cleanTab === 'MISSION') {
    return ['MISSION', 'MISSIONS', 'MISION', 'MISIONES'].includes(cleanActive);
  }
  if (cleanTab === 'RANKINGS') {
    return ['RANKING', 'RANKINGS', 'CLASIFICACION'].includes(cleanActive);
  }
  if (cleanTab === 'MAIN') {
    return ['MAIN', 'HOME', 'INICIO'].includes(cleanActive);
  }
  if (cleanTab === 'PHANTOM') {
    return ['PHANTOM', 'PHANTOM_STATION'].includes(cleanActive);
  }

  return false;
};

export const Header: React.FC<HeaderProps> = ({
  userProfile,
  activeTab = 'MAIN',
  onSelectTab,
  onOpenProfile,
  utcTime,
}) => {
  const { t } = useTranslation();

  const [openDropdown, setOpenDropdown] = useState<'MONEDA' | 'RECURSOS' | null>(null);

  const currencyRef = useRef<HTMLDivElement>(null);
  const resourceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        currencyRef.current &&
        !currencyRef.current.contains(event.target as Node) &&
        resourceRef.current &&
        !resourceRef.current.contains(event.target as Node)
      ) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const toggleDropdown = (type: 'MONEDA' | 'RECURSOS') => {
    setOpenDropdown((prev) => (prev === type ? null : type));
  };

  const currencies = [
    {
      label: 'GD COIN',
      value: userProfile?.gd_coin ?? userProfile?.gd_coins ?? userProfile?.gd_balance ?? 0,
      color: 'text-amber-300',
    },
    {
      label: 'QUANTUM CREDIT',
      value: userProfile?.quantum_credits ?? userProfile?.quantum_credit ?? 0,
      color: 'text-cyan-300',
    },
    {
      label: 'PHANTOM COIN',
      value: userProfile?.phantom_coin ?? userProfile?.phantom_coins ?? 0,
      color: 'text-purple-300',
    },
    {
      label: 'HALLOWEEN COIN',
      value: userProfile?.halloween_coins ?? userProfile?.halloween_coin ?? 0,
      color: 'text-orange-400',
    },
    {
      label: 'XMAS COIN',
      value: userProfile?.xmas_coins ?? userProfile?.xmas_coin ?? 0,
      color: 'text-red-400',
    },
    {
      label: 'VALENTINE COIN',
      value: userProfile?.valentine_coins ?? userProfile?.valentine_coin ?? 0,
      color: 'text-pink-400',
    },
  ];

  const resources = [
    { label: 'METAL', value: userProfile?.metal ?? 0, color: 'text-cyan-200' },
    { label: 'CRISTAL', value: userProfile?.crystal ?? 0, color: 'text-purple-200' },
    { label: 'DEUTERIO', value: userProfile?.deuterium ?? 0, color: 'text-blue-300' },
    { label: 'MATERIA OSCURA', value: userProfile?.dark_matter ?? 0, color: 'text-indigo-400' },
    { label: 'OMNIPLATE', value: userProfile?.omniplate ?? 0, color: 'text-emerald-300' },
    { label: 'ORICHALTRON', value: userProfile?.orichaltron ?? 0, color: 'text-yellow-300' },
    { label: 'LUNAR FIBER', value: userProfile?.lunar_fiber ?? 0, color: 'text-slate-200' },
    {
      label: 'INFINITE CORE',
      value: userProfile?.infinite_core ?? userProfile?.infinity_core ?? 0,
      color: 'text-teal-300',
    },
    { label: 'PRIMAL TOKEN', value: userProfile?.primal_token ?? 0, color: 'text-amber-400' },
    { label: 'XENOPLASM', value: userProfile?.xenoplasm ?? 0, color: 'text-green-400' },
    { label: 'ORGANIUM', value: userProfile?.organium ?? 0, color: 'text-lime-300' },
    { label: 'MANA', value: userProfile?.mana ?? 0, color: 'text-blue-400' },
    { label: 'WOOD', value: userProfile?.wood ?? 0, color: 'text-amber-600' },
  ];

  const tabs = [
    { id: 'MAIN', label: t('nav.main') },
    { id: 'CAN', label: t('nav.can') },
    { id: 'EXPEDITIONS', label: t('nav.expedition') },
    { id: 'INVENTORY', label: t('nav.inventory') },
    { id: 'MISSION', label: t('nav.mission') },
    { id: 'RANKINGS', label: 'RANKINGS' },
  ];

  return (
    <header
      className="w-full h-11 sm:h-12 bg-gradient-to-b from-[#060d15]/98 to-[#03070b]/98 border-b border-cyan-400/35 flex items-center justify-between gap-1.5 sm:gap-2 shrink-0 select-none z-50 font-mono backdrop-blur-md sticky top-0 shadow-[0_6px_26px_rgba(0,0,0,0.85)]"
      style={{
        paddingLeft: 'max(10px, env(safe-area-inset-left))',
        paddingRight: 'max(10px, env(safe-area-inset-right))',
      }}
    >
      <button
        type="button"
        onClick={() => onOpenProfile && onOpenProfile()}
        className="flex items-center gap-2 shrink-0 select-none cursor-pointer rounded-lg pr-1.5 py-0.5 hover:bg-cyan-500/10 transition-colors text-left"
        title="Abrir perfil del comandante"
      >
        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-black border-2 border-cyan-400 flex items-center justify-center text-cyan-300 font-bold shadow-[0_0_10px_rgba(34,211,238,0.5)] overflow-hidden shrink-0">
          <img
            src={resolveAvatarUrl(userProfile?.avatar_url)}
            alt="Piloto Avatar"
            className="w-full h-full object-cover"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              if (target.src !== SAFE_FALLBACK_AVATAR) {
                target.src = SAFE_FALLBACK_AVATAR;
              }
            }}
          />
        </div>
        <div className="flex flex-col text-left leading-tight">
          <span className="text-xs sm:text-sm font-bold font-mono tracking-wider text-white uppercase truncate max-w-[85px] sm:max-w-[140px]">
            {userProfile?.username || 'COMANDANTE'}
          </span>
          <div className="flex items-center gap-1.5 text-[10px] text-cyan-400 font-mono font-bold">
            <span>LVL {userProfile?.level ?? 1}</span>
            {utcTime && <span className="text-zinc-500 hidden md:inline">| {utcTime}</span>}
          </div>
        </div>
      </button>

      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-1 shrink min-w-0 h-full flex-1">
        {tabs.map((tab) => {
          const isActive = isTabActive(activeTab, tab.id);
          const tutorialMap: Record<string, string> = {
            MAIN: 'gd-tut-nav-principal',
            CAN: 'gd-tut-nav-can',
            EXPEDITIONS: 'gd-tut-nav-expedicion',
            INVENTORY: 'gd-tut-nav-inventario',
            MISSION: 'gd-tut-nav-misiones',
          };
          const tutorialId = tutorialMap[tab.id];

          return (
            <button
              key={tab.id}
              data-tutorial-id={tutorialId}
              onClick={() => onSelectTab && onSelectTab(tab.id)}
              className={`relative text-xs sm:text-sm font-bold tracking-wider px-3 sm:px-4 py-1.5 rounded-md uppercase transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/70 shadow-[0_0_14px_rgba(0,242,255,0.3)] font-black'
                  : 'bg-[#040910]/70 text-zinc-400 border border-transparent hover:text-white hover:bg-cyan-950/40 hover:border-cyan-800/40'
              }`}
            >
              <span>{tab.label}</span>
              {isActive && (
                <span className="absolute inset-x-2 -bottom-[1px] h-[2px] bg-[#00f2ff] shadow-[0_0_8px_#00f2ff] rounded-full" />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="relative" ref={currencyRef}>
          <button
            onClick={() => toggleDropdown('MONEDA')}
            className={`px-2.5 py-1 rounded text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer border ${
              openDropdown === 'MONEDA'
                ? 'bg-amber-950/90 text-amber-300 border-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.3)]'
                : 'bg-black/60 text-amber-400 border-amber-900/60 hover:border-amber-500/80 hover:bg-amber-950/30'
            }`}
          >
            {t('nav.currency')}
          </button>

          {openDropdown === 'MONEDA' && (
            <div className="absolute right-0 mt-1.5 w-48 sm:w-60 bg-[#05080c]/98 border border-amber-500/50 rounded-xl p-2 shadow-[0_0_20px_rgba(0,0,0,0.9)] z-50 backdrop-blur-md space-y-1">
              <div className="space-y-1 max-h-60 overflow-y-auto custom-scrollbar">
                {currencies.map((curr, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between items-center px-2 py-1 bg-black/60 rounded border border-amber-950/60 text-[8.5px] sm:text-[9.5px]"
                  >
                    <span className="text-zinc-400 uppercase font-bold">{curr.label}</span>
                    <span className={`font-mono font-bold ${curr.color}`}>
                      {Number(curr.value || 0).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="relative" ref={resourceRef}>
          <button
            data-tutorial-id="gd-tut-nav-recursos"
            onClick={() => {
              toggleDropdown('RECURSOS');
              const tut = useTutorialStore.getState();
              if (tut.isActive && tut.currentStep === 4 && !tut.recursosChecked) {
                tut.setRecursosChecked(true);
              }
            }}
            className={`px-2.5 py-1 rounded text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer border ${
              openDropdown === 'RECURSOS'
                ? 'bg-cyan-950/90 text-cyan-300 border-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.3)]'
                : 'bg-black/60 text-cyan-300 border-cyan-900/60 hover:border-cyan-500/80 hover:bg-cyan-950/30'
            }`}
          >
            {t('nav.resources')}
          </button>

          {openDropdown === 'RECURSOS' && (
            <div className="absolute right-0 mt-1.5 w-52 sm:w-64 bg-[#05080c]/98 border border-cyan-500/50 rounded-xl p-2 shadow-[0_0_20px_rgba(0,0,0,0.9)] z-50 backdrop-blur-md space-y-1">
              <div className="space-y-1 max-h-64 overflow-y-auto custom-scrollbar">
                {resources.map((res, idx) => (
                  <div
                    key={idx}
                    className="flex justify-between items-center px-2 py-1 bg-black/60 rounded border border-cyan-950/60 text-[8.5px] sm:text-[9.5px]"
                  >
                    <span className="text-zinc-400 uppercase font-bold">{res.label}</span>
                    <span className={`font-mono font-bold ${res.color}`}>
                      {Number(res.value || 0).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;