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

interface ActiveStepState {
  targetId: string | null;
  phaseBadge: string;
  title: string;
  instructions: string;
  rewardBadge: string;
  actionButtonLabel?: string | null;
  actionButtonHandler?: 'CONFIRMAR_ARSENAL' | 'CONTINUAR_PHANTOM' | 'FINALIZAR_TUTORIAL' | 'SINC_CAN' | 'IR_A_MINERIA' | null;
}

// ── INDICADOR DE ONDA DE VOZ ANIMADO (4 barras verticales Framer Motion) ──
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

// ── LÓGICA DE RESOLUCIÓN DE PASO ACTIVO ──
function resolveActiveStep(
  currentStep: number,
  recursosChecked: boolean,
  expedFleetShipCount: number,
  expedFleetToolCount: number,
  currentLeftCategory: string,
  phantomChecked: boolean = false,
  isMiningCompleted: boolean = false,
): ActiveStepState {
  switch (currentStep) {
    case 0:
      return {
        targetId: 'gd-tut-supply-drop',
        phaseBadge: 'FASE 01/06 // PUENTE DE MANDO',
        title: 'SUMINISTROS TÁCTICOS INICIALES',
        instructions: 'Pulsa SUPPLY DROP #01 en el panel principal para reclamar tu primera nave espacial y combustible de inicio.',
        rewardBadge: '1x Light Hunter (360d) + 1,000 Metal + 1,000 Crystal',
      };

    case 1: {
      const isInInventory = !!document.querySelector('[data-tutorial-id="gd-tut-inv-tools"]');
      if (isInInventory) {
        return {
          targetId: 'gd-tut-inv-tools',
          phaseBadge: 'FASE 02/06 // ARSENAL Y APILADO',
          title: 'VERIFICACIÓN DE HERRAMIENTAS',
          instructions: 'Pulsa TOOLS en el panel izquierdo para inspeccionar tus extractores de Metal y Cristal.',
          rewardBadge: '1x Tool Metal (360d) + 1x Tool Cristal (360d) + 1x Light Hunter',
        };
      }
      return {
        targetId: 'gd-tut-nav-inventario',
        phaseBadge: 'FASE 02/06 // ARSENAL Y APILADO',
        title: 'ACCESO AL INVENTARIO',
        instructions: 'Pulsa INVENTARIO en la barra de navegación superior para auditar tu hangar y arsenal de herramientas.',
        rewardBadge: '1x Tool Metal (360d) + 1x Tool Cristal (360d) + 1x Light Hunter',
      };
    }

    case 2: {
      if (document.querySelector('[data-tutorial-id="gd-tut-confirm-voyage"]')) {
        return {
          targetId: 'gd-tut-confirm-voyage',
          phaseBadge: 'FASE 03/06 // MATRIZ DE DESPLIEGUE',
          title: 'ORDEN DE VUELO DE CALIBRACIÓN',
          instructions: 'Pulsa CONFIRMAR VIAJE para iniciar el vuelo de calibración acelerado de 15 segundos.',
          rewardBadge: 'Vuelo Acelerado de Calibración (15s)',
        };
      }

      const hasDispatchPanel = !!document.querySelector('[data-tutorial-id="gd-tut-launch-expedition"]');

      if (hasDispatchPanel) {
        if (expedFleetShipCount > 0 && expedFleetToolCount > 0) {
          return {
            targetId: 'gd-tut-launch-expedition',
            phaseBadge: 'FASE 03/06 // MATRIZ DE DESPLIEGUE',
            title: 'CONFIRMACIÓN DE RECONOCIMIENTO',
            instructions: 'Nave y extractor asignados. Pulsa CONFIRMAR RECONOCIMIENTO para preparar el viaje.',
            rewardBadge: 'Vuelo Acelerado de Calibración (15s)',
          };
        }
        if (expedFleetShipCount > 0 && expedFleetToolCount === 0) {
          if (currentLeftCategory === 'Tools' && document.querySelector('[data-tutorial-id="gd-tut-exp-first-tool"]')) {
            return {
              targetId: 'gd-tut-exp-first-tool',
              phaseBadge: 'FASE 03/06 // MATRIZ DE DESPLIEGUE',
              title: 'EQUIPAR EXTRACTOR',
              instructions: 'Selecciona tu Tool de extracción en el catálogo para equiparla al escuadrón.',
              rewardBadge: 'Vuelo Acelerado de Calibración (15s)',
            };
          }
          if (document.querySelector('[data-tutorial-id="gd-tut-exp-tab-tools"]')) {
            return {
              targetId: 'gd-tut-exp-tab-tools',
              phaseBadge: 'FASE 03/06 // MATRIZ DE DESPLIEGUE',
              title: 'SELECCIÓN DE EXTRACTOR',
              instructions: 'Abre la pestaña TOOLS para equipar tu extractor de recursos al escuadrón.',
              rewardBadge: 'Vuelo Acelerado de Calibración (15s)',
            };
          }
        }
        if (expedFleetShipCount === 0 && document.querySelector('[data-tutorial-id="gd-tut-exp-first-ship"]')) {
          return {
            targetId: 'gd-tut-exp-first-ship',
            phaseBadge: 'FASE 03/06 // MATRIZ DE DESPLIEGUE',
            title: 'ASIGNACIÓN DE NAVE',
            instructions: 'Selecciona una nave de tu hangar para asignarla al escuadrón de despliegue.',
            rewardBadge: 'Vuelo Acelerado de Calibración (15s)',
          };
        }
      }

      if (document.querySelector('[data-tutorial-id="gd-tut-armar-flota"]')) {
        return {
          targetId: 'gd-tut-armar-flota',
          phaseBadge: 'FASE 03/06 // MATRIZ DE DESPLIEGUE',
          title: 'CONFIGURACIÓN DE ESCUADRÓN',
          instructions: 'Pulsa ARMAR FLOTA para abrir la matriz táctica de selección de naves.',
          rewardBadge: 'Vuelo Acelerado de Calibración (15s)',
        };
      }
      if (document.querySelector('[data-tutorial-id="gd-tut-starcluster-1"]')) {
        return {
          targetId: 'gd-tut-starcluster-1',
          phaseBadge: 'FASE 03/06 // MATRIZ DE DESPLIEGUE',
          title: 'SELECCIÓN DE STAR CLUSTER',
          instructions: 'Selecciona STARCLUSTER 1 para fijar el punto de inserción orbital.',
          rewardBadge: 'Vuelo Acelerado de Calibración (15s)',
        };
      }
      if (document.querySelector('[data-tutorial-id="gd-tut-galaxy-1"]')) {
        return {
          targetId: 'gd-tut-galaxy-1',
          phaseBadge: 'FASE 03/06 // MATRIZ DE DESPLIEGUE',
          title: 'SELECCIÓN DE COORDENADAS',
          instructions: 'Selecciona GALAXY 1 para fijar las coordenadas de navegación del sector.',
          rewardBadge: 'Vuelo Acelerado de Calibración (15s)',
        };
      }
      return {
        targetId: 'gd-tut-nav-expedicion',
        phaseBadge: 'FASE 03/06 // MATRIZ DE DESPLIEGUE',
        title: 'DESPLIEGUE A EXPEDICIÓN',
        instructions: 'Entra en EXPEDICIÓN desde la barra superior para acceder a la matriz orbital de lanzamiento.',
        rewardBadge: 'Vuelo Acelerado de Calibración (15s)',
      };
    }

    case 3: {
      if (document.querySelector('[data-tutorial-id="gd-tut-claim-expedition"]')) {
        return {
          targetId: 'gd-tut-claim-expedition',
          phaseBadge: 'FASE 04/06 // EXTRACCIÓN ORBITAL',
          title: 'RECLAMO DE BOTÍN MINERO',
          instructions: 'Extracción completada. Pulsa CLAIM para depositar el Metal y Crystal extraídos en tu almacén.',
          rewardBadge: '+2.000 Metal / +2.000 Crystal',
        };
      }
      if (document.querySelector('[data-tutorial-id="gd-tut-open-flights"]')) {
        return {
          targetId: 'gd-tut-open-flights',
          phaseBadge: 'FASE 04/06 // EXTRACCIÓN ORBITAL',
          title: 'TELEMETRÍA EN VUELO',
          instructions: 'Pulsa el radar de vuelos en la barra superior derecha para abrir el panel de telemetría orbital.',
          rewardBadge: '+2.000 Metal / +2.000 Crystal',
        };
      }
      return {
        targetId: null,
        phaseBadge: 'FASE 04/06 // EXTRACCIÓN ORBITAL',
        title: 'VUELO DE CALIBRACIÓN EN CURSO',
        instructions: 'Vuelo orbital en curso (15 segundos). Espera a que el cronómetro llegue a 00:00 para reclamar tu botín.',
        rewardBadge: '+2.000 Metal / +2.000 Crystal',
      };
    }

    case 4: {
      if (!recursosChecked) {
        return {
          targetId: 'gd-tut-nav-recursos',
          phaseBadge: 'FASE 05/06 // BÓVEDA & TELEMETRÍA',
          title: 'AUDITORÍA DE BÓVEDA',
          instructions: 'Abre el menú RECURSOS en la barra superior para verificar tus 3,000 Metal y 3,000 Crystal acumulados.',
          rewardBadge: '+1x Light Hunter (360d) [Escuadrón x3]',
        };
      }
      if (!document.querySelector('[data-tutorial-id="gd-tut-can-core"]')) {
        return {
          targetId: 'gd-tut-nav-can',
          phaseBadge: 'FASE 05/06 // BÓVEDA & TELEMETRÍA',
          title: 'EXPEDIENTE C.A.N.',
          instructions: 'Has verificado tus recursos. Ahora entra en C.A.N. en el menú superior para inspeccionar tu estación orbital.',
          rewardBadge: '+1x Light Hunter (360d) [Escuadrón x3]',
        };
      }
      return {
        targetId: 'gd-tut-can-core',
        phaseBadge: 'FASE 05/06 // BÓVEDA & TELEMETRÍA',
        title: 'ESTACIÓN C.A.N. OPERATIVA',
        instructions: 'Pulsa el Núcleo C.A.N. para registrar tu escuadrón completo y recibir tu 3er Light Hunter.',
        rewardBadge: '+1x Light Hunter (360d) [Escuadrón x3]',
        actionButtonLabel: 'SINCRONIZAR NÚCLEO C.A.N. >',
        actionButtonHandler: 'SINC_CAN',
      };
    }

    case 5: {
      // 1. Verificación previa de Phantom Station
      const isInMining = !!document.querySelector('[data-tutorial-id="gd-tut-mining-sector-tutorial"]') ||
                         !!document.querySelector('[data-tutorial-id="gd-tut-mining-launch"]') ||
                         !!document.querySelector('[data-tutorial-id="gd-tut-mining-active-card"]');

      if (!phantomChecked && !isInMining) {
        if (document.querySelector('[data-tutorial-id="gd-tut-phantom-offer"]')) {
          return {
            targetId: null,
            phaseBadge: 'FASE 06/06 // PHANTOM STATION',
            title: 'MERCADO DE VANGUARDIA',
            instructions: 'Revisa los planos y suministros tácticos de rotación. Cuando estés listo, continuaremos a la calibración de Minería Orbital.',
            rewardBadge: 'Certificación de Comandante Galáctico',
            actionButtonLabel: 'IR A MINERÍA ORBITAL >',
            actionButtonHandler: 'IR_A_MINERIA',
          };
        }
        if (document.querySelector('[data-tutorial-id="gd-tut-nav-phantom"]')) {
          return {
            targetId: 'gd-tut-nav-phantom',
            phaseBadge: 'FASE 06/06 // PHANTOM STATION',
            title: 'ACCESO A PHANTOM STATION',
            instructions: 'Accede a ESTACIÓN PHANTOM para conocer el mercado de rotación del mercado negro galáctico.',
            rewardBadge: 'Certificación de Comandante Galáctico',
            actionButtonLabel: 'SALTAR A MINERÍA >',
            actionButtonHandler: 'IR_A_MINERIA',
          };
        }
      }

      // 2. FASE DE MINERÍA ORBITAL: Si la expedición minera ya fue completada (claim o recall)
      if (isMiningCompleted) {
        return {
          targetId: null,
          phaseBadge: 'FASE 06/06 // CERTIFICACIÓN FINAL',
          title: 'CALIBRACIÓN MINERA COMPLETADA',
          instructions: '¡Excelente maniobra! Has dominado el ciclo completo de Minería Orbital. Todos tus sistemas están calibrados. Pulsa COMPLETAR CALIBRACIÓN para recibir tu graduación.',
          rewardBadge: 'Certificación de Comandante Galáctico',
          actionButtonLabel: 'COMPLETAR CALIBRACIÓN >',
          actionButtonHandler: 'FINALIZAR_TUTORIAL',
        };
      }

      // 2.A: Si el botín de minería de prueba está listo para reclamar
      if (document.querySelector('[data-tutorial-id="gd-tut-mining-claim-btn"]')) {
        return {
          targetId: 'gd-tut-mining-claim-btn',
          phaseBadge: 'FASE 06/06 // BOTÍN MINERO',
          title: 'RECLAMO DE BOTÍN DE PRUEBA',
          instructions: 'Tu flota de minería ha retornado a la base. Pulsa RECLAMAR BOTÍN para asegurar los recursos extraídos.',
          rewardBadge: 'Certificación de Comandante Galáctico',
          actionButtonLabel: 'COMPLETAR CALIBRACIÓN >',
          actionButtonHandler: 'FINALIZAR_TUTORIAL',
        };
      }

      // 2.B: Si hay una expedición de tutorial activa en curso
      if (document.querySelector('[data-tutorial-id="gd-tut-mining-active-card"]')) {
        return {
          targetId: 'gd-tut-mining-active-card',
          phaseBadge: 'FASE 06/06 // TELEMETRÍA EN VIVO',
          title: 'CICLO DE MINERÍA EN VIVO',
          instructions: 'Observa las fases en tiempo real: VIAJANDO ➔ MINANDO ➔ RETORNANDO. Puedes probar RETORNO (RECALL) o esperar a que finalice para reclamar.',
          rewardBadge: 'Certificación de Comandante Galáctico',
          actionButtonLabel: 'COMPLETAR CALIBRACIÓN >',
          actionButtonHandler: 'FINALIZAR_TUTORIAL',
        };
      }

      // 2.C: Si la flota está asignada y el botón de lanzamiento está listo
      const launchBtn = document.querySelector('[data-tutorial-id="gd-tut-mining-launch"]') as HTMLButtonElement | null;
      if (launchBtn && !launchBtn.disabled) {
        return {
          targetId: 'gd-tut-mining-launch',
          phaseBadge: 'FASE 06/06 // MATRIZ DE MINERÍA',
          title: 'ORDEN DE EXTRACCIÓN',
          instructions: 'Flota asignada. Pulsa DESPLEGAR FLOTA DE MINERÍA para iniciar la extracción en la estrella de prueba.',
          rewardBadge: 'Certificación de Comandante Galáctico',
        };
      }

      // 2.D: Si la estrella de calibración ya está seleccionada y solicita asignar nave
      if (document.querySelector('[data-tutorial-id="gd-tut-mining-first-ship"]')) {
        return {
          targetId: 'gd-tut-mining-first-ship',
          phaseBadge: 'FASE 06/06 // MATRIZ DE MINERÍA',
          title: 'ASIGNACIÓN DE NAVE DE PRUEBA',
          instructions: 'Selecciona una nave espacial disponible para asignarla a la estrella de calibración.',
          rewardBadge: 'Certificación de Comandante Galáctico',
        };
      }

      // 2.E: Si está en MiningView pero aún no ha seleccionado la estrella de prueba
      if (document.querySelector('[data-tutorial-id="gd-tut-mining-sector-tutorial"]')) {
        return {
          targetId: 'gd-tut-mining-sector-tutorial',
          phaseBadge: 'FASE 06/06 // MINERÍA ORBITAL',
          title: 'SELECCIÓN DE ESTRELLA DE PRUEBA',
          instructions: 'Selecciona la estrella temporal SIM-ALPHA [TUTORIAL] para fijar las coordenadas de extracción.',
          rewardBadge: 'Certificación de Comandante Galáctico',
          actionButtonLabel: 'COMPLETAR CALIBRACIÓN >',
          actionButtonHandler: 'FINALIZAR_TUTORIAL',
        };
      }

      // 2.F: Si está en Expediciones pero aún en el modo de Exploración
      if (document.querySelector('[data-tutorial-id="gd-tut-switch-mining"]')) {
        return {
          targetId: 'gd-tut-switch-mining',
          phaseBadge: 'FASE 06/06 // MINERÍA ORBITAL',
          title: 'SELECTOR DE MINERÍA ORBITAL',
          instructions: 'Pulsa [ ⛏️ MINERÍA ORBITAL ] en la cabecera para cambiar al centro de extracción.',
          rewardBadge: 'Certificación de Comandante Galáctico',
          actionButtonLabel: 'COMPLETAR CALIBRACIÓN >',
          actionButtonHandler: 'FINALIZAR_TUTORIAL',
        };
      }

      // 2.G: Si está en otra pantalla, dirigir hacia Expediciones
      if (document.querySelector('[data-tutorial-id="gd-tut-nav-expedicion"]')) {
        return {
          targetId: 'gd-tut-nav-expedicion',
          phaseBadge: 'FASE 06/06 // MINERÍA ORBITAL',
          title: 'CENTRO DE EXPEDICIONES',
          instructions: 'Pulsa EXPEDICIÓN en el menú superior para acceder al selector de Minería Orbital.',
          rewardBadge: 'Certificación de Comandante Galáctico',
          actionButtonLabel: 'COMPLETAR CALIBRACIÓN >',
          actionButtonHandler: 'FINALIZAR_TUTORIAL',
        };
      }

      return {
        targetId: 'gd-tut-nav-principal',
        phaseBadge: 'FASE 06/06 // RETORNO AL PUENTE',
        title: 'REGRESO AL HUB CENTRAL',
        instructions: 'Pulsa PRINCIPAL en el menú superior para regresar al Hub Central.',
        rewardBadge: 'Certificación de Comandante Galáctico',
        actionButtonLabel: 'COMPLETAR CALIBRACIÓN >',
        actionButtonHandler: 'FINALIZAR_TUTORIAL',
      };
    }

    default:
      return { targetId: null, phaseBadge: '', title: '', instructions: '', rewardBadge: '' };
  }
}

// ── PANTALLA CINEMATOGRÁFICA DE GRADUACIÓN FINAL ──
const GraduationModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { playSfx } = useAudioEngine();
  const cleanupTutorialStar = useTutorialStore((s) => s.cleanupTutorialStar);
  useEffect(() => {
    playSfx(1400);
    cleanupTutorialStar();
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
        <div className="absolute inset-x-0 h-[2px] top-0 bg-gradient-to-r from-transparent via-[#00f2ff] to-transparent shadow-[0_0_15px_#00f2ff] animate-[bounce_3s_ease-in-out_infinite] pointer-events-none" />

        <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#00f2ff]/10 border border-[#00f2ff]/50 rounded-full text-[8px] sm:text-[9px] text-[#00f2ff] font-black tracking-widest uppercase shadow-[0_0_10px_rgba(0,242,255,0.3)]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00f2ff] animate-ping" />
          SASORI AEROSPACE // CERTIFICACIÓN OFICIAL
        </div>

        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-black text-white uppercase tracking-wider">CALIBRACIÓN COMPLETADA</h2>
          <p className="text-[10px] sm:text-xs text-[#00f2ff] font-bold tracking-widest uppercase">// COMANDANTE OPERATIVO ACREDITADO</p>
        </div>

        <p className="text-[9.5px] sm:text-[11px] text-zinc-300 max-w-md mx-auto leading-relaxed uppercase">
          Todos los sistemas de navegación, extracción y comercio han sido validados exitosamente en tu perfil.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left py-2">
          {[
            { label: 'FLOTA DE COMBATE', value: '3x Light Hunter', sub: 'Licencia 360 Días', color: 'text-[#00f2ff]' },
            { label: 'HERRAMIENTAS', value: '2x Extractores', sub: 'Metal & Cristal (360d)', color: 'text-amber-400' },
            { label: 'BÓVEDA DE RECURSOS', value: '3,000 M / 3,000 C', sub: 'Disponibles en Almacén', color: 'text-emerald-400' },
          ].map(({ label, value, sub, color }) => (
            <div key={label} className="p-3 bg-black/70 border border-zinc-800 rounded-lg">
              <span className="text-[7.5px] text-zinc-400 font-bold block uppercase tracking-wider">{label}</span>
              <span className={`text-[10.5px] font-black uppercase block mt-1 ${color}`}>{value}</span>
              <span className="text-[7.5px] text-zinc-500 uppercase">{sub}</span>
            </div>
          ))}
        </div>

        <div className="pt-2">
          <button
            onClick={() => { playSfx(1200); onClose(); }}
            className="w-full sm:w-auto px-8 py-2.5 bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-500 hover:from-cyan-400 hover:to-teal-300 text-black font-black text-xs uppercase tracking-widest rounded-lg border border-[#00f2ff] shadow-[0_0_20px_rgba(0,242,255,0.7)] cursor-pointer transition-all active:scale-95"
          >
            {"[ ENTRAR AL SECTOR GALAXY DUST > ]"}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

// ── COMPONENTE PRINCIPAL DEL TUTORIAL ──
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
  } = useTutorialStore();
  const { playSfx } = useAudioEngine();

  const [currentLeftCat, setCurrentLeftCat] = useState('Naves');

  // Guardia de seguridad: Si está en Fase 0 pero Supply Drop ya fue reclamado, saltar a Fase 1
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

  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [stepInfo, setStepInfo] = useState<ActiveStepState>(() => {
    const { phantomChecked: pc, isMiningCompleted: mc } = useTutorialStore.getState();
    return resolveActiveStep(currentStep, recursosChecked, expedFleetShipCount, expedFleetToolCount, currentLeftCat, pc, mc);
  });
  const prevRectRef = useRef<SpotlightRect | null>(null);
  const rafRef = useRef<number | null>(null);

  const updateRect = useCallback(() => {
    const toolsTab = document.querySelector('[data-tutorial-id="gd-tut-exp-tab-tools"]');
    const isToolsActive = toolsTab?.classList.contains('bg-cyan-950') || toolsTab?.classList.contains('text-cyan-300');
    const resolvedCat = isToolsActive ? 'Tools' : 'Naves';
    setCurrentLeftCat(resolvedCat);

    const {
      expedFleetShipCount: sc,
      expedFleetToolCount: tc,
      recursosChecked: rc,
      phantomChecked: pc,
      isMiningCompleted: mc
    } = useTutorialStore.getState();
    const activeInfo = resolveActiveStep(currentStep, rc, sc, tc, resolvedCat, pc, mc);

    setStepInfo((prev) => {
      if (
        prev.targetId === activeInfo.targetId &&
        prev.instructions === activeInfo.instructions &&
        prev.title === activeInfo.title &&
        prev.phaseBadge === activeInfo.phaseBadge &&
        prev.actionButtonLabel === activeInfo.actionButtonLabel
      ) return prev;
      return activeInfo;
    });

    if (!activeInfo.targetId) {
      if (prevRectRef.current !== null) { prevRectRef.current = null; setRect(null); }
      return;
    }

    const el = document.querySelector(`[data-tutorial-id="${activeInfo.targetId}"]`) as HTMLElement | null;
    if (!el) {
      if (prevRectRef.current !== null) { prevRectRef.current = null; setRect(null); }
      return;
    }

    const b = el.getBoundingClientRect();
    if (b.width === 0 && b.height === 0) {
      if (prevRectRef.current !== null) { prevRectRef.current = null; setRect(null); }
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
    const changed = !prev ||
      Math.abs(prev.left - next.left) > 1 || Math.abs(prev.top - next.top) > 1 ||
      Math.abs(prev.width - next.width) > 1 || Math.abs(prev.height - next.height) > 1;

    if (changed) { prevRectRef.current = next; setRect(next); }
  }, [currentStep]);

  const startRaf = useCallback(() => {
    const loop = () => { updateRect(); rafRef.current = requestAnimationFrame(loop); };
    rafRef.current = requestAnimationFrame(loop);
  }, [updateRect]);

  useEffect(() => {
    if (!isActive) { if (rafRef.current) cancelAnimationFrame(rafRef.current); return; }
    startRaf();
    const h = () => updateRect();
    window.addEventListener('resize', h, { passive: true });
    window.addEventListener('scroll', h, { passive: true, capture: true });
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', h);
      window.removeEventListener('scroll', h, { capture: true });
    };
  }, [isActive, currentStep, startRaf, updateRect]);

  useEffect(() => {
    if (isActive && (currentStep === 2 || currentStep === 5)) updateRect();
  }, [isActive, currentStep, expedFleetShipCount, expedFleetToolCount, phantomChecked, isMiningCompleted, updateRect]);

  const handleActionClick = async () => {
    if (!stepInfo.actionButtonHandler) return;
    playSfx(1200);
    switch (stepInfo.actionButtonHandler) {
      case 'CONFIRMAR_ARSENAL':  await completeCurrentStep(1); break;
      case 'SINC_CAN':           await completeCurrentStep(4); break;
      case 'CONTINUAR_PHANTOM':  await completeCurrentStep(4); break;
      case 'IR_A_MINERIA': {
        useTutorialStore.getState().setPhantomChecked(true);
        const expedNav = document.querySelector('[data-tutorial-id="gd-tut-nav-expedicion"]') as HTMLElement | null;
        if (expedNav) {
          expedNav.click();
        } else {
          const switchMining = document.querySelector('[data-tutorial-id="gd-tut-switch-mining"]') as HTMLElement | null;
          if (switchMining) switchMining.click();
        }
        break;
      }
      case 'FINALIZAR_TUTORIAL': await completeCurrentStep(5); break;
    }
  };

  return (
    <>
      {/* ── MODAL DE GRADUACIÓN CINEMATOGRÁFICO FINAL ── */}
      <AnimatePresence>
        {showGraduationModal && (
          <GraduationModal onClose={() => setShowGraduationModal(false)} />
        )}
      </AnimatePresence>

      {isActive && (
        <div className="fixed inset-0 z-[9999] pointer-events-none font-mono select-none">

          {/* ── 1. RETÍCULA TÁCTICA HOLOGRÁFICA (spring 60fps, pointer-events-none) ── */}
          <AnimatePresence>
            {rect && (
              <motion.div
                key="tut-reticle"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1, top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 240, damping: 28, mass: 0.85 }}
                className="fixed pointer-events-none z-[9999]"
              >
                <div className="w-full h-full rounded border-2 border-[#00f2ff] shadow-[0_0_18px_rgba(0,242,255,0.65),inset_0_0_10px_rgba(0,242,255,0.2)] animate-pulse" />
                <div className="absolute -top-1.5 -left-1.5 w-3 h-3 border-t-2 border-l-2 border-[#00f2ff] shadow-[0_0_6px_#00f2ff]" />
                <div className="absolute -top-1.5 -right-1.5 w-3 h-3 border-t-2 border-r-2 border-[#00f2ff] shadow-[0_0_6px_#00f2ff]" />
                <div className="absolute -bottom-1.5 -left-1.5 w-3 h-3 border-b-2 border-l-2 border-[#00f2ff] shadow-[0_0_6px_#00f2ff]" />
                <div className="absolute -bottom-1.5 -right-1.5 w-3 h-3 border-b-2 border-r-2 border-[#00f2ff] shadow-[0_0_6px_#00f2ff]" />
                <div className="absolute -top-5 left-0 px-1.5 py-0.5 bg-black/95 border border-[#00f2ff]/60 text-[7px] text-[#00f2ff] tracking-widest uppercase font-bold whitespace-nowrap">
                  TARGET // LOCK [{Math.round(rect.left)}:{Math.round(rect.top)}]
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── 2. CONTENEDOR PRINCIPAL DEL PANEL HUD (2 COLUMNAS INTEGRADA) ── */}
          <div
            className="fixed bottom-3 inset-x-3 sm:bottom-7 sm:right-7 sm:left-auto sm:w-[540px] lg:w-[600px] max-w-[calc(100vw-2rem)] z-[9999] pointer-events-auto"
            style={{
              filter:
                'drop-shadow(0 12px 32px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 22px rgba(0, 242, 255, 0.22))',
            }}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep}
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ duration: 0.22, ease: 'easeOut' }}
                className="flex flex-row items-stretch bg-[#050b14]/95 backdrop-blur-xl border border-cyan-400/45 overflow-hidden"
                style={{
                  clipPath:
                    'polygon(18px 0, 100% 0, 100% calc(100% - 18px), calc(100% - 18px) 100%, 0 100%, 0 18px)',
                }}
              >
                {/* ── COLUMNA IZQUIERDA — CÁMARA HOLOGRÁFICA (AVATAR DE CUERPO COMPLETO COMPACTO) ── */}
                <div className="w-32 sm:w-40 md:w-44 shrink-0 relative flex items-end justify-center p-2 pb-6 overflow-hidden bg-gradient-to-b from-[#071c2c] via-[#04101a] to-[#02060b] border-r border-cyan-400/30">
                  {/* Luz trasera radial cian */}
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(0,242,255,0.22),transparent_70%)] pointer-events-none z-10" />

                  {/* Scanlines horizontales sutiles */}
                  <div className="absolute inset-0 opacity-20 pointer-events-none z-10 bg-[repeating-linear-gradient(0deg,transparent,transparent_2px,rgba(0,242,255,0.35)_3px)]" />

                  {/* Línea de escaneo holográfico vertical */}
                  <motion.div
                    animate={{ y: ['-100%', '220%'] }}
                    transition={{
                      duration: 4.2,
                      repeat: Infinity,
                      ease: 'linear',
                      repeatDelay: 1.5,
                    }}
                    className="absolute inset-x-0 h-8 bg-gradient-to-b from-transparent via-cyan-400/20 to-transparent pointer-events-none z-20"
                  />

                  {/* Disco proyector holográfico debajo de los pies */}
                  <div className="absolute bottom-5 w-24 h-3 rounded-full bg-cyan-400/25 border border-cyan-300/60 blur-[1px] shadow-[0_0_18px_#00f2ff] z-10 pointer-events-none" />

                  {/* Contenedor animado del NPC (micro-pulso en cambio de paso + respiración orgánica) */}
                  <motion.div
                    key={stepInfo.title}
                    initial={{ scale: 0.97, filter: 'brightness(1.4)' }}
                    animate={{ scale: 1, filter: 'brightness(1)' }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                    className="relative z-10 w-full h-full flex items-end justify-center"
                  >
                    <motion.div
                      animate={{
                        y: [0, -4, 0],
                        scaleY: [1, 1.018, 1],
                        scaleX: [1, 0.994, 1],
                        rotate: [-0.6, 0.6, -0.6],
                      }}
                      transition={{
                        duration: 3.6,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      className="w-full h-full flex items-end justify-center"
                    >
                      <CachedImage
                        src={NPC_AVATAR_URL}
                        alt="Comandante Vex"
                        className="relative z-10 w-full h-full max-h-[185px] sm:max-h-[210px] object-contain object-bottom select-none pointer-events-none drop-shadow-[0_0_16px_rgba(0,242,255,0.45)]"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.opacity = '0';
                        }}
                      />
                    </motion.div>
                  </motion.div>

                  {/* Etiqueta inferior COMMS // LIVE */}
                  <div className="absolute bottom-1 inset-x-0 flex justify-center z-30 pointer-events-none">
                    <span className="text-[8.5px] font-mono font-bold tracking-[0.2em] text-cyan-300/90 uppercase bg-black/70 px-2 py-0.5 rounded-full border border-cyan-400/30 shadow-[0_0_8px_rgba(0,242,255,0.2)]">
                      COMMS // LIVE
                    </span>
                  </div>
                </div>

                {/* ── COLUMNA DERECHA — BRIEFING TÁCTICO Y PROGRESO LIMPIO ── */}
                <div className="flex-1 min-w-0 p-3.5 sm:p-4 md:p-5 flex flex-col justify-between gap-3">
                  {/* Fila superior (Header de transmisión) */}
                  <div className="flex items-center justify-between gap-2 border-b border-cyan-400/20 pb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <VoiceWave />
                      <span className="text-[10px] sm:text-[11px] font-mono font-bold tracking-widest text-cyan-400 uppercase truncate">
                        COMANDANTE VEX // INSTRUCTOR{isReplay ? ' // SIMULACIÓN' : ''}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        playSfx(440);
                        dismissTutorial();
                      }}
                      className="text-[10px] font-mono text-zinc-400 hover:text-cyan-300 transition-colors cursor-pointer shrink-0 tracking-wider"
                      title="Pausar Calibración"
                    >
                      [ PAUSAR ]
                    </button>
                  </div>

                  {/* Bloque central (Subtítulo de fase + Título principal + Instrucción) */}
                  <div className="flex-1 min-h-[64px] sm:min-h-[72px] flex flex-col justify-center">
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={stepInfo.title + stepInfo.instructions}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                        className="space-y-1"
                      >
                        <p className="text-[10px] font-mono text-amber-400/90 tracking-wider uppercase">
                          {stepInfo.phaseBadge}
                        </p>
                        <h4 className="text-sm sm:text-base font-black text-white uppercase tracking-wide">
                          {stepInfo.title}
                        </h4>
                        <p className="text-xs sm:text-[13px] text-zinc-200 leading-relaxed font-sans mt-1">
                          {stepInfo.instructions}
                        </p>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* Fila inferior (Botón contextual cuando corresponda + Barra limpia de 6 segmentos) */}
                  <div className="space-y-2.5">
                    <AnimatePresence mode="wait">
                      {stepInfo.actionButtonLabel && (
                        <motion.button
                          key="action-btn"
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          onClick={handleActionClick}
                          className="w-full py-2 bg-gradient-to-r from-cyan-500 via-teal-400 to-cyan-500 hover:brightness-110 text-black font-black text-[11px] uppercase tracking-widest border border-[#00f2ff] shadow-[0_0_15px_rgba(0,242,255,0.55)] cursor-pointer transition-all active:scale-[0.98]"
                          style={{
                            clipPath:
                              'polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px)',
                          }}
                        >
                          {stepInfo.actionButtonLabel}
                        </motion.button>
                      )}
                    </AnimatePresence>

                    {/* Barra de progreso inferior con 6 segmentos horizontales limpia */}
                    <div className="flex items-center gap-1.5 pt-1 border-t border-cyan-400/10">
                      {[0, 1, 2, 3, 4, 5].map((idx) => (
                        <div
                          key={idx}
                          className={`h-1.5 flex-1 rounded-sm transition-all duration-300 ${
                            idx < currentStep
                              ? 'bg-cyan-400 shadow-[0_0_6px_rgba(0,242,255,0.7)]'
                              : idx === currentStep
                              ? 'bg-cyan-400 shadow-[0_0_10px_#00f2ff] animate-pulse'
                              : 'bg-zinc-800'
                          }`}
                        />
                      ))}
                      <span className="text-[9px] text-zinc-400 font-mono font-bold ml-1 shrink-0">
                        0{currentStep + 1}/06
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
