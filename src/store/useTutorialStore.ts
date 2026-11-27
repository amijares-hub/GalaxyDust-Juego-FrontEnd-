import { create } from 'zustand';
import { supabase } from '../lib/supabase';

const TUTORIAL_DISMISSED_KEY = 'gd_tut_paused_session';
const TUTORIAL_SUPPLY_CLAIMED_KEY = 'gd_tut_supply_drop_claimed';

let toastTimer: any = null;

export interface TutorialReward {
  metal?: number;
  crystal?: number;
  ships?: string[];
  tools?: string[];
  description?: string;
}

export interface TutorialState {
  currentStep: number; // 0 a 5
  isCompleted: boolean;
  isActive: boolean;
  isReplay: boolean;
  isLoading: boolean;
  isAdvancing: boolean;
  supplyClaimed: boolean;
  recursosChecked: boolean;
  lastRewardToast: string | null;
  showGraduationModal: boolean;
  /** Conteos en tiempo real de la selección de flota en ExpeditionsView (Fase 2) */
  expedFleetShipCount: number;
  expedFleetToolCount: number;
  /** Ciclo de vida de la estrella temporal de minería */
  tutorialStarCode: string | null;
  isProvisioningStar: boolean;
  isMiningCompleted: boolean;
  phantomChecked: boolean;

  initTutorial: (step?: number, completed?: boolean, supplyAlreadyClaimed?: boolean) => void;
  setSupplyClaimed: (claimed: boolean) => void;
  setRecursosChecked: (checked: boolean) => void;
  setShowGraduationModal: (show: boolean) => void;
  setExpedFleetCounts: (ships: number, tools: number) => void;
  setPhantomChecked: (checked: boolean) => void;
  setIsMiningCompleted: (completed: boolean) => void;
  provisionTutorialStar: () => Promise<string | null>;
  cleanupTutorialStar: () => Promise<void>;
  completeCurrentStep: (expectedStep: number) => Promise<boolean>;
  startReplay: () => void;
  dismissTutorial: () => void;
  resumeTutorial: () => void;
  setLastRewardToast: (toast: string | null) => void;
}

export const useTutorialStore = create<TutorialState>((set, get) => ({
  currentStep: 0,
  isCompleted: false,
  isActive: false,
  isReplay: false,
  isLoading: false,
  isAdvancing: false,
  supplyClaimed: false,
  recursosChecked: false,
  lastRewardToast: null,
  showGraduationModal: false,
  expedFleetShipCount: 0,
  expedFleetToolCount: 0,
  tutorialStarCode: null,
  isProvisioningStar: false,
  isMiningCompleted: false,
  phantomChecked: false,

  setExpedFleetCounts: (ships: number, tools: number) => {
    set({ expedFleetShipCount: ships, expedFleetToolCount: tools });
  },

  setPhantomChecked: (checked: boolean) => {
    set({ phantomChecked: checked });
  },

  setIsMiningCompleted: (completed: boolean) => {
    set({ isMiningCompleted: completed });
  },

  provisionTutorialStar: async () => {
    const { tutorialStarCode, isProvisioningStar, isActive } = get();
    // 🛡️ Regla 2: Guard anti-duplicados para ahorrar llamadas a Supabase
    if (tutorialStarCode) return tutorialStarCode;
    if (isProvisioningStar) return null;
    if (!isActive) return null;

    set({ isProvisioningStar: true });
    try {
      const { data, error } = await supabase.rpc('provision_tutorial_mining_star');
      if (error) {
        console.warn('[GD_TUTORIAL] Advertencia al aprovisionar estrella:', error.message);
      }
      let code: string | null = null;
      if (typeof data === 'string') {
        code = data;
      } else if (typeof data === 'object' && data !== null) {
        code = (data as any).sector_code || (data as any).star_code || (data as any).code || null;
      }
      if (!code) {
        code = 'TUT-STAR-ALPHA';
      }
      set({ tutorialStarCode: code, isProvisioningStar: false });
      return code;
    } catch (err) {
      console.warn('[GD_TUTORIAL] Error en provisionTutorialStar:', err);
      set({ tutorialStarCode: 'TUT-STAR-ALPHA', isProvisioningStar: false });
      return 'TUT-STAR-ALPHA';
    }
  },

  cleanupTutorialStar: async () => {
    const { tutorialStarCode, isActive } = get();
    // 🛡️ Regla 2: Limpia el estado local y llama al RPC solo si había sesión/estrella de tutorial activa
    const hadStarOrActive = Boolean(tutorialStarCode || isActive);
    set({ tutorialStarCode: null, isMiningCompleted: false, isProvisioningStar: false });

    if (hadStarOrActive) {
      try {
        await supabase.rpc('cleanup_tutorial_mining_star');
      } catch (err) {
        console.warn('[GD_TUTORIAL] Error en cleanupTutorialStar:', err);
      }
    }
  },

  setSupplyClaimed: (claimed: boolean) => {
    try {
      if (claimed) {
        localStorage.setItem(TUTORIAL_SUPPLY_CLAIMED_KEY, 'true');
      }
    } catch {}
    set({ supplyClaimed: claimed });
  },

  setRecursosChecked: (checked: boolean) => {
    set({ recursosChecked: checked });
  },

  setShowGraduationModal: (show: boolean) => {
    set({ showGraduationModal: show });
  },

  setLastRewardToast: (toast: string | null) => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ lastRewardToast: toast });
    if (toast) {
      toastTimer = setTimeout(() => {
        set({ lastRewardToast: null });
        toastTimer = null;
      }, 3500);
    }
  },

  initTutorial: (step = 0, completed = false, supplyAlreadyClaimed = false) => {
    const { isReplay, isAdvancing } = get();
    // 🛡️ BLINDAJE: Si se está ejecutando una simulación o hay un avance RPC en curso, no sobreescribir el estado
    if (isReplay || isAdvancing) {
      return;
    }

    let safeStep = typeof step === 'number' && step >= 0 ? step : 0;
    const isComp = Boolean(completed);

    // Evitar que un refresco del perfil con desfase revierta un paso ya avanzado
    if (get().isActive && !get().isCompleted && safeStep < get().currentStep) {
      safeStep = get().currentStep;
    }

    // Determinar si el Supply Drop ya fue reclamado previamente
    let wasSupplyClaimed = Boolean(supplyAlreadyClaimed);
    if (!wasSupplyClaimed) {
      try {
        wasSupplyClaimed = localStorage.getItem(TUTORIAL_SUPPLY_CLAIMED_KEY) === 'true';
      } catch {}
    }
    // Si la DB ya tenía tutorial_step > 0 o tutorial_completed, el supply drop ya fue reclamado
    if (safeStep > 0 || isComp) {
      wasSupplyClaimed = true;
    }

    // Si el jugador está en Fase 0 pero el Supply Drop ya fue reclamado, saltar automáticamente a Fase 1
    if (!isComp && safeStep === 0 && wasSupplyClaimed) {
      safeStep = 1;
      // Sincronizar en background en user_profiles si corresponde
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user?.id) {
          supabase
            .from('user_profiles')
            .update({ tutorial_step: 1 })
            .eq('id', session.user.id)
            .then(() => {});
        }
      });
    }

    // Revisar si el jugador pausó la calibración explícitamente en la sesión actual
    let isPausedLocally = false;
    try {
      isPausedLocally = sessionStorage.getItem(TUTORIAL_DISMISSED_KEY) === 'true';
    } catch {}

    const willBeActive = !isComp && safeStep <= 5 && !isPausedLocally;
    set({
      currentStep: safeStep,
      isCompleted: isComp,
      supplyClaimed: wasSupplyClaimed,
      isActive: willBeActive,
      isReplay: false,
    });
    if (willBeActive) {
      get().provisionTutorialStar();
    }
  },

  completeCurrentStep: async (expectedStep: number) => {
    const { isReplay, currentStep, isLoading, isAdvancing } = get();
    if (isLoading || isAdvancing) return false;
    if (expectedStep !== currentStep) return false;

    set({ isLoading: true, isAdvancing: true });

    // Si completa la Fase 0, marcar supplyClaimed = true
    if (expectedStep === 0) {
      try {
        localStorage.setItem(TUTORIAL_SUPPLY_CLAIMED_KEY, 'true');
      } catch {}
      set({ supplyClaimed: true });
    }

    try {
      // 1. Llamar a la RPC oficial de Supabase
      const { data, error } = await supabase.rpc('advance_gd_tutorial_step', {
        p_expected_step: expectedStep,
        p_is_replay: isReplay,
      });

      if (error) {
        console.warn('[GD_TUTORIAL] Advertencia RPC:', error.message);
      }

      const nextStep = (data && typeof data.next_step === 'number')
        ? data.next_step
        : expectedStep + 1;

      const isCompleted = (data && typeof data.completed === 'boolean')
        ? data.completed
        : nextStep >= 6;

      // Resumen del botín entregado
      let rewardText: string | null = null;
      if (data?.reward) {
        rewardText = typeof data.reward === 'string'
          ? data.reward
          : data.reward.description || JSON.stringify(data.reward);
      } else {
        // Fallback descriptivo según la fase completada
        switch (expectedStep) {
          case 0:
            rewardText = '1x Light Hunter (360d) + 1,000 Metal + 1,000 Crystal';
            break;
          case 1:
            rewardText = '1x Tool Metal (360d) + 1x Tool Cristal (360d) + 1x Light Hunter (360d)';
            break;
          case 2:
            rewardText = 'Calibración de Despliegue Iniciada (Vuelo 15s)';
            break;
          case 3:
            rewardText = 'Botín de expedición + Suministro de Calibración (+2.000 Metal / +2.000 Crystal)';
            break;
          case 4:
            rewardText = '+1x Light Hunter (360d) [Escuadrón x3 Completado]';
            break;
          case 5:
            rewardText = 'CALIBRACIÓN COMPLETADA // COMANDANTE OPERATIVO';
            break;
        }
      }

      // Al completar un paso, limpiamos la pausa de sesión para que continúe el flujo
      try {
        sessionStorage.removeItem(TUTORIAL_DISMISSED_KEY);
      } catch {}

      // Activar auto-fadeout del toast
      get().setLastRewardToast(rewardText);

      // Si es el cierre de la Fase 5, mostramos modal de graduación y cerramos
      if (expectedStep === 5 || nextStep >= 6) {
        set({
          currentStep: 6,
          isCompleted: true,
          isActive: false,
          isReplay: false,
          showGraduationModal: true,
          isLoading: false,
          isAdvancing: false,
        });
        get().cleanupTutorialStar();
      } else {
        set({
          currentStep: nextStep,
          isCompleted: isCompleted,
          isActive: !isCompleted,
          isLoading: false,
          isAdvancing: false,
        });
      }

      // Disparar eventos para refrescar balances, inventario y expediciones
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gd_tutorial_step_advanced', {
          detail: { step: nextStep, isCompleted, reward: rewardText }
        }));
        window.dispatchEvent(new CustomEvent('gd_refresh_inventory'));
        window.dispatchEvent(new CustomEvent('gd_refresh_profile'));
      }

      return true;
    } catch (err: any) {
      console.error('[GD_TUTORIAL] Error al avanzar paso:', err);
      const nextStep = expectedStep + 1;
      const isCompleted = nextStep >= 6;
      set({
        currentStep: nextStep,
        isCompleted,
        isActive: !isCompleted,
        showGraduationModal: expectedStep === 5,
        isLoading: false,
        isAdvancing: false,
      });
      if (expectedStep === 5 || nextStep >= 6) {
        get().cleanupTutorialStar();
      }
      return true;
    }
  },

  startReplay: () => {
    try {
      sessionStorage.removeItem(TUTORIAL_DISMISSED_KEY);
    } catch {}

    get().cleanupTutorialStar();

    const { supplyClaimed, isCompleted } = get();
    // Como el botón de Supply Drop solo aparece una vez por cuenta, si ya fue reclamado o completado, iniciar en Fase 1
    const replayStartStep = (supplyClaimed || isCompleted) ? 1 : 0;

    set({
      currentStep: replayStartStep,
      isActive: true,
      isReplay: true,
      isAdvancing: false,
      recursosChecked: false,
      showGraduationModal: false,
      lastRewardToast: replayStartStep === 1
        ? 'MODO SIMULACIÓN INICIADO // FASE 02: ARSENAL'
        : 'MODO SIMULACIÓN INICIADO // REPASO DE CALIBRACIÓN',
    });

    get().provisionTutorialStar();
  },

  dismissTutorial: () => {
    try {
      sessionStorage.setItem(TUTORIAL_DISMISSED_KEY, 'true');
    } catch {}

    get().cleanupTutorialStar();
    set({ isActive: false });
  },

  resumeTutorial: () => {
    try {
      sessionStorage.removeItem(TUTORIAL_DISMISSED_KEY);
    } catch {}

    const { currentStep, supplyClaimed } = get();
    // Si estaba en 0 pero el supply ya está reclamado, reanudar en 1
    const targetStep = (currentStep === 0 && supplyClaimed) ? 1 : currentStep;

    set({
      currentStep: targetStep,
      isActive: true,
    });

    get().provisionTutorialStar();
  },
}));
