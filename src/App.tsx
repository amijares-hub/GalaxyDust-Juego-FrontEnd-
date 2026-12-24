import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AuthView } from './components/AuthView';
import { Homepage } from './pages/Homepage';
import { RefreshCw, Shield } from 'lucide-react';

import { GamePreloader } from './components/GamePreloader';
import { useUpdater } from './hooks/useUpdater';
import { useAudioEngine } from './hooks/useAudioEngine';
import { useVersionCheck } from './hooks/useVersionCheck';
import { ForceUpdateModal } from './components/ForceUpdateModal';
import { ErrorBoundary } from './components/ErrorBoundary';

function AppContent() {
  // 1. Motor de audio global
  useAudioEngine();

  // 2. Auto-updater silencioso en background (siempre activo en Tauri Desktop)
  useUpdater();

  const { user, logout, isInitializing, screen, showNewPasswordModal } = useAuth();

  // 3. Verificación de versión del cliente contra Supabase (app_system_config)
  const {
    showUpdateModal,
    latestVersion,
    isMandatoryUpdate,
    dismissOptionalUpdate,
  } = useVersionCheck();
  const [isPreloaderFinished, setIsPreloaderFinished] = useState(false);
  const [initTimeout, setInitTimeout] = useState(false);

  // TIMEOUT DE SEGURIDAD: Máximo 2 segundos en inicialización; si no responde, desbloquea la pantalla
  useEffect(() => {
    const timer = setTimeout(() => {
      setInitTimeout(true);
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  // 1. PRIORIDAD ABSOLUTA: SI ES RECUPERACIÓN DE CONTRASEÑA, RENDERIZAR AuthView DE INMEDIATO
  const isRecoveryMode =
    typeof window !== 'undefined' &&
    (window.location.search.includes('code=') ||
      window.location.search.includes('recovery=true') ||
      window.location.hash.includes('type=recovery') ||
      window.location.hash.includes('access_token') ||
      screen === 'reset_password' ||
      showNewPasswordModal === true ||
      Boolean(user?.mustResetPassword));

  // Intentar bloqueo de orientación horizontal en dispositivos compatibles sin generar ruido en consola
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const tryLandscapeLock = () => {
      try {
        (window.screen?.orientation as any)?.lock?.('landscape')?.catch?.(() => {});
      } catch {
        // Ignorado de forma segura en navegadores o entornos restringidos
      }
    };

    tryLandscapeLock();

    const handleFirstInteraction = () => {
      tryLandscapeLock();
    };

    window.addEventListener('pointerdown', handleFirstInteraction, { once: true, passive: true });
    window.addEventListener('touchstart', handleFirstInteraction, { once: true, passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
    };
  }, []);

  // Activar música ambiental en pantalla de inicio / sesión activa
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!showNewPasswordModal && screen !== 'reset_password' && !isRecoveryMode) {
      window.dispatchEvent(new CustomEvent('gd_play_bg_music'));
    }
  }, [user, showNewPasswordModal, screen, isRecoveryMode, isPreloaderFinished]);

  // 0. PRIORIDAD MÁXIMA: Versión obsoleta — bloquear TODO el juego y mostrar modal (después de todos los hooks)
  if (showUpdateModal) {
    return (
      <ErrorBoundary>
        <ForceUpdateModal
          latestVersion={latestVersion}
          isMandatory={isMandatoryUpdate}
          onDismiss={!isMandatoryUpdate ? dismissOptionalUpdate : undefined}
        />
      </ErrorBoundary>
    );
  }

  // Si es recuperación de contraseña
  if (isRecoveryMode) {
    return <AuthView initialScreen="reset_password" />;
  }

  // Pantalla de carga mientras se sincroniza la sesión
  if (isInitializing && !initTimeout) {
    return (
      <div className="w-screen h-screen bg-[#04080e] flex flex-col items-center justify-center text-cyan-400 font-mono space-y-4 select-none relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,242,255,0.12),transparent_65%)] pointer-events-none" />
        <div className="relative flex items-center justify-center">
          <div className="w-12 h-12 rounded-full border border-cyan-500/30 border-t-cyan-400 animate-spin" />
          <Shield className="w-5 h-5 text-cyan-300 absolute" />
        </div>
        <div className="flex items-center gap-2 text-[10px] tracking-[0.28em] uppercase font-bold text-cyan-300">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />
          <span>Sincronizando Estado C.A.N...</span>
        </div>
      </div>
    );
  }

  // Usuario conectado
  if (user) {
    if (!isPreloaderFinished) {
      return <GamePreloader onComplete={() => setIsPreloaderFinished(true)} />;
    }
    return <Homepage user={user as any} onLogout={logout} />;
  }

  // Usuario no conectado
  return <AuthView />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ErrorBoundary>
  );
}