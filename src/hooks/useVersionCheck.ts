import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';

// Versión actual del cliente — sincronizada con package.json / tauri.conf.json
export const CLIENT_VERSION = '1.1.8';
const OPTIONAL_DISMISS_KEY = 'gd_optional_update_dismissed_version';

/**
 * Compara dos strings SemVer (MAJOR.MINOR.PATCH).
 * Retorna -1 si a < b, 0 si a === b, 1 si a > b.
 */
function compareSemVer(a: string, b: string): number {
  if (!b || typeof b !== 'string') return 0;
  const cleanA = String(a || '').trim().replace(/^v/i, '');
  const cleanB = String(b || '').trim().replace(/^v/i, '');
  if (!cleanA || !cleanB) return 0;
  const pa = cleanA.split('.').map((s) => parseInt(s, 10) || 0);
  const pb = cleanB.split('.').map((s) => parseInt(s, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na < nb) return -1;
    if (na > nb) return 1;
  }
  return 0;
}

interface VersionCheckResult {
  showUpdateModal: boolean;
  latestVersion: string;
  isMandatoryUpdate: boolean;
  isOptionalUpdate: boolean;
  dismissOptionalUpdate: () => void;
  isMaintenance: boolean;
  maintenanceMessage: string;
}

export function useVersionCheck(): VersionCheckResult {
  const [isMandatoryUpdate, setIsMandatoryUpdate] = useState(false);
  const [isOptionalUpdate, setIsOptionalUpdate] = useState(false);
  const [dismissedOptional, setDismissedOptional] = useState(false);
  const [latestVersion, setLatestVersion] = useState('');
  const [isMaintenance, setIsMaintenance] = useState(false);
  const [maintenanceMessage, setMaintenanceMessage] = useState('');

  useEffect(() => {
    let active = true;

    const checkVersion = async () => {
      const { data, error } = await supabase
        .from('app_system_config')
        .select('min_required_version, current_latest_version, is_maintenance, maintenance_message')
        .eq('id', 1)
        .maybeSingle();

      if (!active) return;

      if (error) {
        console.error('[useVersionCheck] Error consultando app_system_config:', error);
        return;
      }
      if (!data) return;

      const targetLatest = String(data.current_latest_version ?? data.min_required_version ?? '').trim();
      setLatestVersion(targetLatest);
      setIsMaintenance(Boolean(data.is_maintenance));
      setMaintenanceMessage(String(data.maintenance_message ?? ''));

      const mandatory =
        Boolean(data.min_required_version) &&
        compareSemVer(CLIENT_VERSION, data.min_required_version) < 0;

      const optional =
        !mandatory &&
        Boolean(targetLatest) &&
        compareSemVer(CLIENT_VERSION, targetLatest) < 0;

      if (mandatory) {
        console.warn(
          `[useVersionCheck] Versión obsoleta: cliente=${CLIENT_VERSION}, mínima requerida=${data.min_required_version}`
        );
      }

      let wasDismissed = false;
      try {
        wasDismissed =
          Boolean(targetLatest) &&
          sessionStorage.getItem(OPTIONAL_DISMISS_KEY) === targetLatest;
      } catch {}

      setIsMandatoryUpdate(mandatory);
      setIsOptionalUpdate(optional);
      setDismissedOptional(wasDismissed);
    };

    void checkVersion();
    return () => {
      active = false;
    };
  }, []);

  const dismissOptionalUpdate = useCallback(() => {
    if (isMandatoryUpdate) return;
    setDismissedOptional(true);
    try {
      if (latestVersion) {
        sessionStorage.setItem(OPTIONAL_DISMISS_KEY, latestVersion);
      }
    } catch {}
  }, [isMandatoryUpdate, latestVersion]);

  const showUpdateModal = isMandatoryUpdate || (isOptionalUpdate && !dismissedOptional);

  return {
    showUpdateModal,
    latestVersion,
    isMandatoryUpdate,
    isOptionalUpdate,
    dismissOptionalUpdate,
    isMaintenance,
    maintenanceMessage,
  };
}
