import React, { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

export type ParallaxTiltAccent = 'cyan' | 'amber' | 'red';

export interface ParallaxTiltCardProps {
  title: string;
  description: string;
  icon: React.ReactNode;
  accent: ParallaxTiltAccent;
  active?: boolean;
  onClick: () => void;
  dataTutorialId?: string;
  className?: string;
}

const ACCENT_STYLES: Record<
  ParallaxTiltAccent,
  {
    borderIdle: string;
    borderActive: string;
    bgIdle: string;
    bgActive: string;
    glow: string;
    iconBox: string;
    titleColor: string;
    badge: string;
  }
> = {
  cyan: {
    borderIdle: 'border-cyan-500/35 hover:border-cyan-400/80',
    borderActive: 'border-cyan-400 shadow-[0_0_20px_rgba(6,182,212,0.35)]',
    bgIdle: 'bg-[#05080c]/95 hover:bg-[#07131d]',
    bgActive: 'bg-gradient-to-br from-[#061826] via-[#050a11] to-[#020508]',
    glow: 'radial-gradient(circle at 50% 0%, rgba(6,182,212,0.22), transparent 70%)',
    iconBox: 'bg-cyan-950/80 border-cyan-400/50 text-cyan-300',
    titleColor: 'text-cyan-200',
    badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/50',
  },
  amber: {
    borderIdle: 'border-amber-500/35 hover:border-amber-400/85',
    borderActive: 'border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.35)]',
    bgIdle: 'bg-[#05080c]/95 hover:bg-[#140e05]',
    bgActive: 'bg-gradient-to-br from-[#1b1204] via-[#0a0805] to-[#020508]',
    glow: 'radial-gradient(circle at 50% 0%, rgba(245,158,11,0.22), transparent 70%)',
    iconBox: 'bg-amber-950/80 border-amber-400/50 text-amber-300',
    titleColor: 'text-amber-200',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-400/50',
  },
  red: {
    borderIdle: 'border-red-500/35 hover:border-red-400/85',
    borderActive: 'border-red-400 shadow-[0_0_20px_rgba(239,68,68,0.35)]',
    bgIdle: 'bg-[#05080c]/95 hover:bg-[#160609]',
    bgActive: 'bg-gradient-to-br from-[#1d060a] via-[#0c0507] to-[#020508]',
    glow: 'radial-gradient(circle at 50% 0%, rgba(239,68,68,0.22), transparent 70%)',
    iconBox: 'bg-red-950/80 border-red-400/50 text-red-300',
    titleColor: 'text-red-200',
    badge: 'bg-red-500/20 text-red-300 border-red-400/50',
  },
};

/**
 * Tarjeta-botón interactiva con inclinación 3D Parallax en Framer Motion.
 * Mantiene la estética Sci-Fi oscura del branding GalaxyDust.
 */
export const ParallaxTiltCard: React.FC<ParallaxTiltCardProps> = ({
  title,
  description,
  icon,
  accent,
  active = false,
  onClick,
  dataTutorialId,
  className = '',
}) => {
  const cardRef = useRef<HTMLButtonElement | null>(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springConfig = { stiffness: 260, damping: 22, mass: 0.6 };
  const smoothX = useSpring(mouseX, springConfig);
  const smoothY = useSpring(mouseY, springConfig);

  const rotateX = useTransform(smoothY, [-0.5, 0.5], [10, -10]);
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);

  const styleTokens = ACCENT_STYLES[accent];

  const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const normX = (e.clientX - rect.left) / rect.width - 0.5;
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(normX);
    mouseY.set(normY);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  return (
    <div style={{ perspective: 900 }} className={`flex-1 min-w-[185px] ${className}`}>
      <motion.button
        ref={cardRef}
        type="button"
        data-tutorial-id={dataTutorialId}
        onClick={onClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        whileTap={{ scale: 0.98 }}
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
        }}
        className={`relative w-full h-24 sm:h-28 rounded-xl border p-3 text-left font-mono cursor-pointer transition-colors overflow-hidden flex flex-col justify-between select-none ${
          active
            ? `${styleTokens.bgActive} ${styleTokens.borderActive}`
            : `${styleTokens.bgIdle} ${styleTokens.borderIdle}`
        }`}
      >
        {/* Capa trasera con brillo radial de acento */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-85"
          style={{
            background: styleTokens.glow,
            transform: 'translateZ(4px)',
          }}
        />

        {/* Cabecera 3D: icono + estado activo */}
        <div
          className="relative flex items-center justify-between gap-2 w-full"
          style={{ transform: 'translateZ(20px)' }}
        >
          <div
            className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${styleTokens.iconBox}`}
          >
            {icon}
          </div>
          {active && (
            <span
              className={`px-1.5 py-0.5 rounded border text-[7px] font-black uppercase tracking-widest ${styleTokens.badge}`}
            >
              ACTIVO
            </span>
          )}
        </div>

        {/* Texto 3D: título + descripción */}
        <div
          className="relative min-w-0 space-y-0.5"
          style={{ transform: 'translateZ(28px)' }}
        >
          <div className={`text-[10px] sm:text-[10.5px] font-black uppercase tracking-wider truncate ${styleTokens.titleColor}`}>
            {title}
          </div>
          <div className="text-[7.5px] sm:text-[8px] text-zinc-400 uppercase truncate">
            {description}
          </div>
        </div>
      </motion.button>
    </div>
  );
};
