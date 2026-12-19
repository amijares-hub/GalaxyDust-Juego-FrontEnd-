import React, { useEffect, useState, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTutorialStore } from '../store/useTutorialStore';
import { useAudioEngine } from '../hooks/useAudioEngine';
import { CachedImage } from './CachedImage';

const NPC_AVATAR_URL =
  'https://qldjeysusithpblfrmtq.supabase.co/storage/v1/object/public/Assets%20para%20la%20Pagina%20Web/Avatares%20de%20Comandantes/13.png';

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

type ActionHandlerKey =
  | 'CONFIRMAR_ARSENAL'
  | 'CONTINUAR_PHANTOM'
  | 'FINALIZAR_TUTORIAL'
  | 'SINC_CAN'
  | 'IR_A_MINERIA'
  | 'IR_A_DOMINACION'
  | 'AVANZAR_PASO_ACTUAL'
  | null;

interface ActiveStepState {
  targetId: string | null;
  phaseBadge: string;
  title: string;
  instructions: string;
  rewardBadge: string;
  actionButtonLabel?: string | null;
  actionButtonHandler?: ActionHandlerKey;
}

const VoiceWave: React.FC = () => (
  <div className="flex items-end gap-[2px] shrink-0 h-3.5">
    {[0.5, 1.0, 0.8, 0.45].map((scale, i) => (
      <motion.span
        key={i}
        className="w-0.5 rounded-full bg-cyan-400"
        animate={{ scaleY: [scale, 1, scale] }}
        transition={{
          duration: 0.5 + i * 0.12,
          repeat: Infinity,
          ease: 'easeInOut',
          delay: i * 0.08,
        }}
        style={{ height: '14px', originY: 1 }}
      />
    ))}
  </div>
);

function detectIsInInventoryView(): boolean {
  if (document.querySelector('[data-tutorial-id="gd-tut-inv-tools"]')) {
    return true;
  }
  const headings = Array.from(document.querySelectorAll('h1, h2, h3, span, div'));
  const hasInvTitle = headings.some((el) => {
    const txt = (el.textContent || '').trim().toUpperCase();
    return txt === 'INVENTARIO' || txt.includes('PODER DE ACTIVOS');
  });
  const hasToolsButton = Array.from(document.querySelectorAll('button')).some((btn) =>
    (btn.textContent || '').trim().toUpperCase().includes('TOOLS')
  );
  return hasInvTitle && hasToolsButton;
}

function detectActiveLeftCategory(): string {
  const toolsTab = document.querySelector('[data-tutorial-id="gd-tut-exp-tab-tools"]');
  if (
    toolsTab?.classList.contains('bg-cyan-950') ||
    toolsTab?.classList.contains('text-cyan-300') ||
    toolsTab?.getAttribute('aria-selected') === 'true'
  ) {
    return 'Tools';
  }
  return 'Naves';
}

function resolveActiveStep(
  currentStep: number,
  recursosChecked: boolean,
  expedFleetShipCount: number,
  expedFleetToolCount: number,
  currentLeftCategory: string,
  isMiningCompleted: boolean,
  isDominationTutCompleted: boolean
): ActiveStepState {
  switch (currentStep) {
    case 0: {
      const hasSupplyBtn = !!document.querySelector('[data-tutorial-id="gd-tut-supply-drop"]');
      return {
        targetId: hasSupplyBtn ? 'gd-tut-supply-drop' : null,
        phaseBadge: 'FASE 01/08 // PUENTE DE MANDO',
        title: 'SUMINISTROS TÁCTICOS INICIALES',
        instructions: hasSupplyBtn
          ? 'Pulsa SUPPLY DROP #01 en el panel principal para reclamar tu nave inicial y suministros.'
          : 'Suministros verificados. Pulsa CONTINUAR para avanzar a la auditoría del inventario.',
        rewardBadge: '1x Light Hunter (360d) + 1,000 Metal + 1,000 Crystal',
        actionButtonLabel: hasSupplyBtn ? null : 'CONTINUAR FASE 02 >',
        actionButtonHandler: hasSupplyBtn ? null : 'AVANZAR_PASO_ACTUAL',
      };
    }

    case 1: {
      const inInventory = detectIsInInventoryView();
      if (inInventory) {
        const hasToolsTarget = !!document.querySelector('[data-tutorial-id="gd-tut-inv-tools"]');
        return {
          targetId: hasToolsTarget ? 'gd-tut-inv-tools' : null,
          phaseBadge: 'FASE 02/08 // ARSENAL Y APILADO',
          title: 'VERIFICACIÓN DE HERRAMIENTAS',
          instructions:
            'Estás en Inventario. Pulsa TOOLS en el panel izquierdo para revisar tus extractores o confirma el arsenal.',
          rewardBadge: '1x Tool Metal (360d) + 1x Tool Cristal (360d) + 1x Light Hunter',
          actionButtonLabel: 'CONFIRMAR ARSENAL >',
          actionButtonHandler: 'CONFIRMAR_ARSENAL',
        };
      }
      const hasNavInv = !!document.querySelector('[data-tutorial-id="gd-tut-nav-inventario"]');
      return {
        targetId: hasNavInv ? 'gd-tut-nav-inventario' : null,
        phaseBadge: 'FASE 02/08 // ARSENAL Y APILADO',
        title: 'ACCESO AL INVENTARIO',
        instructions:
          'Pulsa INVENTARIO en la barra superior para auditar tu hangar y arsenal de herramientas.',
        rewardBadge: '1x Tool Metal (360d) + 1x Tool Cristal (360d) + 1x Light Hunter',
        actionButtonLabel: hasNavInv ? null : 'CONTINUAR >',
        actionButtonHandler: hasNavInv ? null : 'AVANZAR_PASO_ACTUAL',
      };
    }

    case 2: {
      if (document.querySelector('[data-tutorial-id="gd-tut-confirm-voyage"]')) {
        return {
          targetId: 'gd-tut-confirm-voyage',
          phaseBadge: 'FASE 03/08 // MATRIZ DE DESPLIEGUE',
          title: 'ORDEN DE VUELO DE CALIBRACIÓN',
          instructions:
            'Pulsa CONFIRMAR VIAJE para iniciar el vuelo de calibración acelerado.',
          rewardBadge: 'Vuelo Acelerado de Calibración',
        };
      }

      const hasDispatchPanel = !!document.querySelector(
        '[data-tutorial-id="gd-tut-launch-expedition"]'
      );

      if (hasDispatchPanel) {
        if (expedFleetShipCount > 0 && expedFleetToolCount > 0) {
          return {
            targetId: 'gd-tut-launch-expedition',
            phaseBadge: 'FASE 03/08 // MATRIZ DE DESPLIEGUE',
            title: 'CONFIRMACIÓN DE RECONOCIMIENTO',
            instructions:
              'Nave y extractor asignados. Pulsa CONFIRMAR RECONOCIMIENTO para preparar el viaje.',
            rewardBadge: 'Vuelo Acelerado de Calibración',
          };
        }
        if (expedFleetShipCount > 0 && expedFleetToolCount === 0) {
          if (
            currentLeftCategory === 'Tools' &&
            document.querySelector('[data-tutorial-id="gd-tut-exp-first-tool"]')
          ) {
            return {
              targetId: 'gd-tut-exp-first-tool',
              phaseBadge: 'FASE 03/08 // MATRIZ DE DESPLIEGUE',
              title: 'EQUIPAR EXTRACTOR',
              instructions: 'Selecciona tu Tool de extracción para equiparla al escuadrón.',
              rewardBadge: 'Vuelo Acelerado de Calibración',
            };
          }
          if (document.querySelector('[data-tutorial-id="gd-tut-exp-tab-tools"]')) {
            return {
              targetId: 'gd-tut-exp-tab-tools',
              phaseBadge: 'FASE 03/08 // MATRIZ DE DESPLIEGUE',
              title: 'SELECCIÓN DE EXTRACTOR',
              instructions: 'Abre la pestaña TOOLS para equipar tu extractor de recursos.',
              rewardBadge: 'Vuelo Acelerado de Calibración',
            };
          }
        }
        if (
          expedFleetShipCount === 0 &&
          document.querySelector('[data-tutorial-id="gd-tut-exp-first-ship"]')
        ) {
          return {
            targetId: 'gd-tut-exp-first-ship',
            phaseBadge: 'FASE 03/08 // MATRIZ DE DESPLIEGUE',
            title: 'ASIGNACIÓN DE NAVE',
            instructions: 'Selecciona una nave disponible para asignarla al despliegue.',
            rewardBadge: 'Vuelo Acelerado de Calibración',
          };
        }
      }

      if (document.querySelector('[data-tutorial-id="gd-tut-armar-flota"]')) {
        return {
          targetId: 'gd-tut-armar-flota',
          phaseBadge: 'FASE 03/08 // MATRIZ DE DESPLIEGUE',
          title: 'CONFIGURACIÓN DE ESCUADRÓN',
          instructions: 'Pulsa ARMAR FLOTA para abrir la selección de naves.',
          rewardBadge: 'Vuelo Acelerado de Calibración',
        };
      }
      if (document.querySelector('[data-tutorial-id="gd-tut-starcluster-1"]')) {
        return {
          targetId: 'gd-tut-starcluster-1',
          phaseBadge: 'FASE 03/08 // MATRIZ DE DESPLIEGUE',
          title: 'SELECCIÓN DE STAR CLUSTER',
          instructions: 'Selecciona STARCLUSTER 1 para fijar la inserción orbital.',
          rewardBadge: 'Vuelo Acelerado de Calibración',
        };
      }
      if (document.querySelector('[data-tutorial-id="gd-tut-galaxy-1"]')) {
        return {
          targetId: 'gd-tut-galaxy-1',
          phaseBadge: 'FASE 03/08 // MATRIZ DE DESPLIEGUE',
          title: 'SELECCIÓN DE COORDENADAS',
          instructions: 'Selecciona GALAXY 1 para fijar las coordenadas del sector.',
          rewardBadge: 'Vuelo Acelerado de Calibración',
        };
      }

      const hasNavExp = !!document.querySelector('[data-tutorial-id="gd-tut-nav-expedicion"]');
      return {
        targetId: hasNavExp ? 'gd-tut-nav-expedicion' : null,
        phaseBadge: 'FASE 03/08 // MATRIZ DE DESPLIEGUE',
        title: 'DESPLIEGUE A EXPEDICIÓN',
        instructions:
          'Entra en EXPEDICIÓN desde la barra superior o continúa a la siguiente fase.',
        rewardBadge: 'Vuelo Acelerado de Calibración',
        actionButtonLabel: 'CONTINUAR FASE 04 >',
        actionButtonHandler: 'AVANZAR_PASO_ACTUAL',
      };
    }

    case 3: {
      if (document.querySelector('[data-tutorial-id="gd-tut-claim-expedition"]')) {
        return {
          targetId: 'gd-tut-claim-expedition',
          phaseBadge: 'FASE 04/08 // EXTRACCIÓN ORBITAL',
          title: 'RECLAMO DE BOTÍN MINERO',
          instructions: 'Extracción completada. Pulsa CLAIM para depositar el botín.',
          rewardBadge: '+2.000 Metal / +2.000 Crystal',
        };
      }
      if (document.querySelector('[data-tutorial-id="gd-tut-open-flights"]')) {
        return {
          targetId: 'gd-tut-open-flights',
          phaseBadge: 'FASE 04/08 // EXTRACCIÓN ORBITAL',
          title: 'TELEMETRÍA EN VUELO',
          instructions:
            'Abre el panel de vuelos en vuelo para revisar el progreso o continuar.',
          rewardBadge: '+2.000 Metal / +2.000 Crystal',
          actionButtonLabel: 'CONTINUAR FASE 05 >',
          actionButtonHandler: 'AVANZAR_PASO_ACTUAL',
        };
      }
      return {
        targetId: null,
        phaseBadge: 'FASE 04/08 // EXTRACCIÓN ORBITAL',
        title: 'VUELO DE CALIBRACIÓN EN CURSO',
        instructions:
          'Revisa el estado de tu vuelo o pulsa CONTINUAR para avanzar a bóveda y C.A.N.',
        rewardBadge: '+2.000 Metal / +2.000 Crystal',
        actionButtonLabel: 'CONTINUAR FASE 05 >',
        actionButtonHandler: 'AVANZAR_PASO_ACTUAL',
      };
    }

    case 4: {
      if (!recursosChecked && document.querySelector('[data-tutorial-id="gd-tut-nav-recursos"]')) {
        return {
          targetId: 'gd-tut-nav-recursos',
          phaseBadge: 'FASE 05/08 // BÓVEDA & TELEMETRÍA',
          title: 'AUDITORÍA DE BÓVEDA',
          instructions:
            'Abre RECURSOS para verificar tus balances o sincroniza el Núcleo C.A.N.',
          rewardBadge: '+1x Light Hunter (360d) [Escuadrón x3]',
          actionButtonLabel: 'SINCRONIZAR NÚCLEO C.A.N. >',
          actionButtonHandler: 'SINC_CAN',
        };
      }
      if (document.querySelector('[data-tutorial-id="gd-tut-can-core"]')) {
        return {
          targetId: 'gd-tut-can-core',
          phaseBadge: 'FASE 05/08 // BÓVEDA & TELEMETRÍA',
          title: 'ESTACIÓN C.A.N. OPERATIVA',
          instructions: 'Pulsa el Núcleo C.A.N. para registrar tu escuadrón.',
          rewardBadge: '+1x Light Hunter (360d) [Escuadrón x3]',
          actionButtonLabel: 'SINCRONIZAR NÚCLEO C.A.N. >',
          actionButtonHandler: 'SINC_CAN',
        };
      }
      return {
        targetId: document.querySelector('[data-tutorial-id="gd-tut-nav-can"]')
          ? 'gd-tut-nav-can'
          : null,
        phaseBadge: 'FASE 05/08 // BÓVEDA & TELEMETRÍA',
        title: 'EXPEDIENTE C.A.N.',
        instructions: 'Entra en C.A.N. o continúa a Phantom Station / Minería.',
        rewardBadge: '+1x Light Hunter (360d) [Escuadrón x3]',
        actionButtonLabel: 'SINCRONIZAR NÚCLEO C.A.N. >',
        actionButtonHandler: 'SINC_CAN',
      };
    }

    case 5: {
      return {
        targetId: document.querySelector('[data-tutorial-id="gd-tut-nav-phantom"]')
          ? 'gd-tut-nav-phantom'
          : null,
        phaseBadge: 'FASE 06/08 // PHANTOM STATION',
        title: 'MERCADO DE VANGUARDIA',
        instructions:
          'Revisa Phantom Station o pulsa IR A MINERÍA ORBITAL para iniciar la práctica NPC.',
        rewardBadge: 'Siguiente: Minería Orbital NPC',
        actionButtonLabel: 'IR A MINERÍA ORBITAL >',
        actionButtonHandler: 'IR_A_MINERIA',
      };
    }

    case 6: {
      if (isMiningCompleted) {
        return {
          targetId: null,
          phaseBadge: 'FASE 07/08 // MINERÍA ORBITAL',
          title: 'CALIBRACIÓN MINERA COMPLETADA',
          instructions:
            'Ciclo de Minería Orbital completado. Continúa hacia Dominación & PvP.',
          rewardBadge: 'Siguiente: Simulación Dominación & PvP NPC',
          actionButtonLabel: 'IR A DOMINACIÓN & PVP >',
          actionButtonHandler: 'IR_A_DOMINACION',
        };
      }
      const target = document.querySelector('[data-tutorial-id="gd-tut-mining-launch"]')
        ? 'gd-tut-mining-launch'
        : document.querySelector('[data-tutorial-id="gd-tut-mining-first-ship"]')
        ? 'gd-tut-mining-first-ship'
        : document.querySelector('[data-tutorial-id="gd-tut-switch-mining"]')
        ? 'gd-tut-switch-mining'
        : null;
      return {
        targetId: target,
        phaseBadge: 'FASE 07/08 // MINERÍA ORBITAL',
        title: 'PRÁCTICA DE MINERÍA NPC',
        instructions:
          'Despliega tu flota en un sector minable o avanza a Dominación & PvP.',
        rewardBadge: 'Práctica de Minería NPC',
        actionButtonLabel: 'IR A DOMINACIÓN & PVP >',
        actionButtonHandler: 'IR_A_DOMINACION',
      };
    }

    case 7: {
      if (document.querySelector('[data-tutorial-id="gd-tut-domination-report-close"]')) {
        return {
          targetId: 'gd-tut-domination-report-close',
          phaseBadge: 'FASE 08/08 // INFORME PVP NPC',
          title: 'INFORME DE COMBATE TÁCTICO',
          instructions: 'Revisa el informe y cierra para certificar tu calibración.',
          rewardBadge: 'Certificación de Comandante Galáctico',
        };
      }
      const domTarget = document.querySelector('[data-tutorial-id="gd-tut-domination-launch"]')
        ? 'gd-tut-domination-launch'
        : document.querySelector('[data-tutorial-id="gd-tut-switch-domination"]')
        ? 'gd-tut-switch-domination'
        : null;
      return {
        targetId: domTarget,
        phaseBadge: 'FASE 08/08 // DOMINACIÓN & PVP NPC',
        title: isDominationTutCompleted
          ? 'COMBATE PVP NPC COMPLETADO'
          : 'CERTIFICACIÓN FINAL',
        instructions:
          'Completa el combate simulado o pulsa COMPLETAR CALIBRACIÓN para graduarte.',
        rewardBadge: 'Certificación de Comandante Galáctico',
        actionButtonLabel: 'COMPLETAR CALIBRACIÓN >',
        actionButtonHandler: 'FINALIZAR_TUTORIAL',
      };
    }

    default:
      return { targetId: null, phaseBadge: '', title: '', instructions: '', rewardBadge: '' };
  }
}

const GraduationModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { playSfx } = useAudioEngine();
  const cleanupTutorialStar = useTutorialStore((s) => s.cleanupTutorialStar);

  useEffect(() => {
    playSfx(1400);
    void cleanupTutorialStar();
  }, [playSfx, cleanupTutorialStar]);

  return (
    <div className="fixed inset-0 z-[10001] bg-black/92 backdrop-blur-xl flex items-center justify-center p-4 font-mono select-none pointer-events-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: -12 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="w-full max-w-xl bg-[#04070b] border-2 border-[#00f2ff] rounded-xl p-5 sm:p-7 relative overflow-hidden shadow-[0_0_50px_rgba(0,242,255,0.45)] text-center space-y-4"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#00f2ff]/10 border border-[#00f2ff]/50 rounded-full text-[8px] sm:text-[9px] text-[#00f2ff] font-black tracking-widest uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00f2ff] animate-ping" />
          SASORI AEROSPACE // CERTIFICACIÓN OFICIAL
        </div>

        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-wider">
            CALIBRACIÓN COMPLETADA
          </h2>
          <p className="text-[10px] sm:text-xs text-[#00f2ff] font-bold tracking-widest uppercase">
            // COMANDANTE OPERATIVO ACREDITADO
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left py-2">
          {[
            {
              label: 'FLOTA DE COMBATE',
              value: '3x Light Hunter',
              sub: 'Licencia 360 Días',
              color: 'text-[#00f2ff]',
            },
            {
              label: 'HERRAMIENTAS',
              value: '2x Extractores',
              sub: 'Metal & Cristal (360d)',
              color: 'text-amber-400',
            },
            {
              label: 'BÓVEDA DE RECURSOS',
              value: '3,000 M / 3,000 C',
              sub: 'Disponibles en Almacén',
              color: 'text-emerald-400',
            },
          ].map(({ label, value, sub, color }) => (
            <div key={label} className="p-3 bg-black/70 border border-zinc-800 rounded-lg">
              <span className="text-[7.5px] text-zinc-400 font-bold block uppercase tracking-wider">
                {label}
              </span>
              <span className={`text-[10.5px] font-black uppercase block mt-1 ${color}`}>
                {value}
              </span>
              <span className="text-[7.5px] text-zinc-500 uppercase">{sub}</span>
            </div>
          ))}
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => {
              playSfx(1200);
              onClose();
            }}
            className="w-full sm:w-auto px-8 py-2.5 bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-500 text-black font-black text-xs uppercase tracking-widest rounded-lg border border-[#00f2ff] cursor-pointer"
          >
            {'[ ENTRAR AL SECTOR GALAXY DUST > ]'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export const GDTutorialOverlay: React.FC = () => {
  const {
    currentStep,
    isActive,
    isReplay,
    supplyClaimed,
    recursosChecked,
    showGraduationModal,
    setShowGraduationModal,
    completeCurrentStep,
    dismissTutorial,
    expedFleetShipCount,
    expedFleetToolCount,
    phantomChecked,
    isMiningCompleted,
    isDominationTutCompleted,
  } = useTutorialStore();
  const { playSfx } = useAudioEngine();

  const lastCatRef = useRef('Naves');
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [stepInfo, setStepInfo] = useState<ActiveStepState>(() =>
    resolveActiveStep(
      currentStep,
      recursosChecked,
      expedFleetShipCount,
      expedFleetToolCount,
      lastCatRef.current,
      isMiningCompleted,
      isDominationTutCompleted
    )
  );
  const prevRectRef = useRef<SpotlightRect | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (isActive && currentStep === 0 && supplyClaimed) {
      useTutorialStore.setState({ currentStep: 1 });
      return;
    }
    if (isActive && currentStep === 0) {
      const timer = setTimeout(() => {
        if (!document.querySelector('[data-tutorial-id="gd-tut-supply-drop"]')) {
          useTutorialStore.setState({ currentStep: 1, supplyClaimed: true });
        }
      }, 600);
      return () => clearTimeout(timer);
    }
  }, [isActive, currentStep, supplyClaimed]);

  const updateRect = useCallback(() => {
    const resolvedCat = detectActiveLeftCategory();
    lastCatRef.current = resolvedCat;

    const state = useTutorialStore.getState();
    const activeInfo = resolveActiveStep(
      state.currentStep,
      state.recursosChecked,
      state.expedFleetShipCount,
      state.expedFleetToolCount,
      resolvedCat,
      state.isMiningCompleted,
      state.isDominationTutCompleted
    );

    setStepInfo((prev) => {
      if (
        prev.targetId === activeInfo.targetId &&
        prev.instructions === activeInfo.instructions &&
        prev.title === activeInfo.title &&
        prev.phaseBadge === activeInfo.phaseBadge &&
        prev.actionButtonLabel === activeInfo.actionButtonLabel &&
        prev.actionButtonHandler === activeInfo.actionButtonHandler
      ) {
        return prev;
      }
      return activeInfo;
    });

    if (!activeInfo.targetId) {
      if (prevRectRef.current !== null) {
        prevRectRef.current = null;
        setRect(null);
      }
      return;
    }

    const el = document.querySelector(
      `[data-tutorial-id="${activeInfo.targetId}"]`
    ) as HTMLElement | null;
    if (!el) {
      if (prevRectRef.current !== null) {
        prevRectRef.current = null;
        setRect(null);
      }
      return;
    }

    const b = el.getBoundingClientRect();
    if (b.width === 0 && b.height === 0) {
      if (prevRectRef.current !== null) {
        prevRectRef.current = null;
        setRect(null);
      }
      return;
    }

    const pad = 6;
    const next: SpotlightRect = {
      top: Math.max(0, b.top - pad),
      left: Math.max(0, b.left - pad),
      width: b.width + pad * 2,
      height: b.height + pad * 2,
    };

    const prev = prevRectRef.current;
    const changed =
      !prev ||
      Math.abs(prev.left - next.left) > 1 ||
      Math.abs(prev.top - next.top) > 1 ||
      Math.abs(prev.width - next.width) > 1 ||
      Math.abs(prev.height - next.height) > 1;

    if (changed) {
      prevRectRef.current = next;
      setRect(next);
    }
  }, []);

  const startRaf = useCallback(() => {
    const loop = () => {
      updateRect();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [updateRect]);

  useEffect(() => {
    if (!isActive) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    startRaf();
    const onResizeOrScroll = () => updateRect();
    window.addEventListener('resize', onResizeOrScroll, { passive: true });
    window.addEventListener('scroll', onResizeOrScroll, { passive: true, capture: true });
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, { capture: true });
    };
  }, [isActive, currentStep, startRaf, updateRect]);

  useEffect(() => {
    if (isActive) updateRect();
  }, [
    isActive,
    currentStep,
    recursosChecked,
    expedFleetShipCount,
    expedFleetToolCount,
    phantomChecked,
    isMiningCompleted,
    isDominationTutCompleted,
    updateRect,
  ]);

  const handleActionClick = async () => {
    if (!stepInfo.actionButtonHandler) return;
    playSfx(1200);
    const stepNow = useTutorialStore.getState().currentStep;

    switch (stepInfo.actionButtonHandler) {
      case 'AVANZAR_PASO_ACTUAL':
        await completeCurrentStep(stepNow);
        break;
      case 'CONFIRMAR_ARSENAL':
        await completeCurrentStep(1);
        break;
      case 'SINC_CAN':
        await completeCurrentStep(4);
        break;
      case 'CONTINUAR_PHANTOM':
        await completeCurrentStep(5);
        break;
      case 'IR_A_MINERIA': {
        useTutorialStore.getState().setPhantomChecked(true);
        await completeCurrentStep(5);
        const switchMining = document.querySelector(
          '[data-tutorial-id="gd-tut-switch-mining"]'
        ) as HTMLElement | null;
        if (switchMining) {
          switchMining.click();
        } else {
          const expedNav = document.querySelector(
            '[data-tutorial-id="gd-tut-nav-expedicion"]'
          ) as HTMLElement | null;
          if (expedNav) expedNav.click();
        }
        break;
      }
      case 'IR_A_DOMINACION': {
        await completeCurrentStep(6);
        const switchDom = document.querySelector(
          '[data-tutorial-id="gd-tut-switch-domination"]'
        ) as HTMLElement | null;
        if (switchDom) {
          switchDom.click();
        } else {
          const expedNav = document.querySelector(
            '[data-tutorial-id="gd-tut-nav-expedicion"]'
          ) as HTMLElement | null;
          if (expedNav) expedNav.click();
        }
        break;
      }
      case 'FINALIZAR_TUTORIAL':
        await completeCurrentStep(7);
        break;
    }
  };

  return (
    <>
      <AnimatePresence>
        {showGraduationModal && (
          <GraduationModal onClose={() => setShowGraduationModal(false)} />
        )}
      </AnimatePresence>

      {isActive && (
        <div className="fixed inset-0 z-[9999] pointer-events-none font-mono select-none">
          <AnimatePresence>
            {rect && (
              <motion.div
                key="tut-reticle"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  top: rect.top,
                  left: rect.left,
                  width: rect.width,
                  height: rect.height,
                }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 240, damping: 28, mass: 0.85 }}
                className="fixed pointer-events-none z-[9999]"
              >
                <div className="w-full h-full rounded border-2 border-[#00f2ff] shadow-[0_0_18px_rgba(0,242,255,0.65),inset_0_0_10px_rgba(0,242,255,0.2)] animate-pulse" />
                <div className="absolute -top-5 left-0 px-1.5 py-0.5 bg-black/95 border border-[#00f2ff]/60 text-[7px] text-[#00f2ff] tracking-widest uppercase font-bold whitespace-nowrap">
                  TARGET // LOCK [{Math.round(rect.left)}:{Math.round(rect.top)}]
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div
            className="fixed bottom-2.5 right-2.5 sm:bottom-4 sm:right-4 w-[calc(100vw-1.25rem)] max-w-[340px] sm:max-w-[390px] z-[9999] pointer-events-auto"
            style={{
              filter:
                'drop-shadow(0 10px 24px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 16px rgba(0, 242, 255, 0.18))',
            }}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep}
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="flex flex-row items-stretch bg-[#050b14]/95 backdrop-blur-xl border border-cyan-400/45 overflow-hidden rounded-xl"
              >
                <div className="w-20 sm:w-24 shrink-0 relative flex items-end justify-center p-1.5 pb-4 overflow-hidden bg-gradient-to-b from-[#071c2c] via-[#04101a] to-[#02060b] border-r border-cyan-400/30">
                  <CachedImage
                    src={NPC_AVATAR_URL}
                    alt="Comandante Vex"
                    className="relative z-10 w-full h-full max-h-[105px] sm:max-h-[120px] object-contain object-bottom select-none pointer-events-none"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.opacity = '0';
                    }}
                  />
                  <div className="absolute bottom-1 inset-x-0 flex justify-center z-30 pointer-events-none">
                    <span className="text-[7px] font-mono font-bold tracking-[0.16em] text-cyan-300/90 uppercase bg-black/75 px-1.5 py-0.5 rounded-full border border-cyan-400/30">
                      LIVE
                    </span>
                  </div>
                </div>

                <div className="flex-1 min-w-0 p-2.5 sm:p-3 flex flex-col justify-between gap-1.5">
                  <div className="flex items-center justify-between gap-1.5 border-b border-cyan-400/20 pb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <VoiceWave />
                      <span className="text-[8.5px] sm:text-[9px] font-mono font-bold tracking-wider text-cyan-400 uppercase truncate">
                        CMD. VEX{isReplay ? ' // SIM' : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playSfx(440);
                        dismissTutorial();
                      }}
                      className="text-[8.5px] font-mono text-zinc-400 hover:text-cyan-300 transition-colors cursor-pointer shrink-0 tracking-wider"
                      title="Pausar Calibración"
                    >
                      [ PAUSAR ]
                    </button>
                  </div>

                  <div className="flex-1 min-h-[44px] flex flex-col justify-center">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={stepInfo.title + stepInfo.instructions}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                        className="space-y-0.5"
                      >
                        <p className="text-[8px] font-mono text-amber-400/90 tracking-wider uppercase truncate">
                          {stepInfo.phaseBadge}
                        </p>
                        <h4 className="text-[11px] sm:text-xs font-black text-white uppercase tracking-wide leading-tight">
                          {stepInfo.title}
                        </h4>
                        <p className="text-[10px] sm:text-[11px] text-zinc-200 leading-snug font-sans">
                          {stepInfo.instructions}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <div className="space-y-1.5">
                    <AnimatePresence mode="wait">
                      {stepInfo.actionButtonLabel && (
                        <motion.button
                          key="action-btn"
                          type="button"
                          initial={{ opacity: 0, y: 3 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -3 }}
                          onClick={handleActionClick}
                          className="w-full py-1.5 px-2.5 bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-500 hover:brightness-110 text-black font-black text-[9.5px] uppercase tracking-wider rounded border border-[#00f2ff] cursor-pointer"
                        >
                          {stepInfo.actionButtonLabel}
                        </motion.button>
                      )}
                    </AnimatePresence>

                    <div className="flex items-center gap-1 pt-1 border-t border-cyan-400/10">
                      {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
                        <div
                          key={idx}
                          className={`h-1 flex-1 rounded-sm transition-all duration-300 ${
                            idx < currentStep
                              ? 'bg-cyan-400 shadow-[0_0_5px_rgba(0,242,255,0.7)]'
                              : idx === currentStep
                              ? 'bg-cyan-400 shadow-[0_0_8px_#00f2ff] animate-pulse'
                              : 'bg-zinc-800'
                          }`}
                        />
                      ))}
                      <span className="text-[8px] text-zinc-400 font-mono font-bold ml-1 shrink-0">
                        0{Math.min(8, currentStep + 1)}/08
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      )}
    </>
  );
};

export default GDTutorialOverlay;