import React from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';

export type ResourceCardAccent = 'cyan' | 'amber' | 'red' | 'purple' | 'emerald';

export interface ResourceCardItem {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  accent: ResourceCardAccent;
  icon: React.ReactNode;
  onClick: () => void;
}

const ACCENT_MAP: Record<
  ResourceCardAccent,
  {
    border: string;
    glow: string;
    iconBox: string;
    badge: string;
    title: string;
    arrow: string;
  }
> = {
  cyan: {
    border: 'border-cyan-500/35 hover:border-cyan-400',
    glow: 'radial-gradient(circle at 85% 15%, rgba(6,182,212,0.18), transparent 65%)',
    iconBox: 'bg-cyan-950/80 border-cyan-400/50 text-cyan-300',
    badge: 'bg-cyan-950/90 border-cyan-500/50 text-cyan-300',
    title: 'text-cyan-100 group-hover:text-cyan-300',
    arrow: 'text-cyan-400',
  },
  amber: {
    border: 'border-amber-500/35 hover:border-amber-400',
    glow: 'radial-gradient(circle at 85% 15%, rgba(245,158,11,0.18), transparent 65%)',
    iconBox: 'bg-amber-950/80 border-amber-400/50 text-amber-300',
    badge: 'bg-amber-950/90 border-amber-500/50 text-amber-300',
    title: 'text-amber-100 group-hover:text-amber-300',
    arrow: 'text-amber-400',
  },
  red: {
    border: 'border-red-500/35 hover:border-red-400',
    glow: 'radial-gradient(circle at 85% 15%, rgba(239,68,68,0.18), transparent 65%)',
    iconBox: 'bg-red-950/80 border-red-400/50 text-red-300',
    badge: 'bg-red-950/90 border-red-500/50 text-red-300',
    title: 'text-red-100 group-hover:text-red-300',
    arrow: 'text-red-400',
  },
  purple: {
    border: 'border-purple-500/35 hover:border-purple-400',
    glow: 'radial-gradient(circle at 85% 15%, rgba(168,85,247,0.18), transparent 65%)',
    iconBox: 'bg-purple-950/80 border-purple-400/50 text-purple-300',
    badge: 'bg-purple-950/90 border-purple-500/50 text-purple-300',
    title: 'text-purple-100 group-hover:text-purple-300',
    arrow: 'text-purple-400',
  },
  emerald: {
    border: 'border-emerald-500/35 hover:border-emerald-400',
    glow: 'radial-gradient(circle at 85% 15%, rgba(16,185,129,0.18), transparent 65%)',
    iconBox: 'bg-emerald-950/80 border-emerald-400/50 text-emerald-300',
    badge: 'bg-emerald-950/90 border-emerald-500/50 text-emerald-300',
    title: 'text-emerald-100 group-hover:text-emerald-300',
    arrow: 'text-emerald-400',
  },
};

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.24, ease: 'easeOut' as const },
  },
};

export const ResourceCardsGrid: React.FC<{
  items: ResourceCardItem[];
  className?: string;
}> = ({ items, className = '' }) => {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 auto-rows-fr ${className}`}
    >
      {items.map((item) => {
        const theme = ACCENT_MAP[item.accent];
        return (
          <motion.button
            key={item.id}
            type="button"
            variants={itemVariants}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.98 }}
            onClick={item.onClick}
            className={`group relative rounded-xl border bg-gradient-to-br from-[#05080c] via-[#04070b] to-[#020508] p-3.5 sm:p-4 text-left font-mono cursor-pointer overflow-hidden transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.65)] h-full min-h-[112px] flex flex-col justify-between gap-2.5 ${theme.border}`}
          >
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{ background: theme.glow }}
            />

            <div className="relative flex items-start justify-between gap-2">
              <div className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${theme.iconBox}`}>
                {item.icon}
              </div>
              <div className="flex items-center gap-1.5">
                {item.badge && (
                  <span className={`px-2 py-0.5 rounded border text-[7.5px] font-black uppercase tracking-wider ${theme.badge}`}>
                    {item.badge}
                  </span>
                )}
                <ArrowUpRight className={`w-4 h-4 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${theme.arrow}`} />
              </div>
            </div>

            <div className="relative space-y-1 min-w-0">
              <h3 className={`text-xs sm:text-sm font-black uppercase tracking-wider truncate transition-colors ${theme.title}`}>
                {item.title}
              </h3>
              <p className="text-[9px] sm:text-[10px] text-zinc-400 uppercase leading-snug line-clamp-2">
                {item.subtitle}
              </p>
            </div>
          </motion.button>
        );
      })}
    </motion.div>
  );
};
