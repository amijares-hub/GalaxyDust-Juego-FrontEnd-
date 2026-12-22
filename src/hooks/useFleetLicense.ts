import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { isDevPreviewEnabled } from '../lib/devPreview';

export const FLEET_LICENSE_SEED_ID = '7';

function matchesFleetLicenseRow(row: any): boolean {
  if (!row || row.is_active === false) return false;
  if (row.quantity !== undefined && row.quantity !== null && Number(row.quantity) <= 0) {
    return false;
  }

  const licIdStr = String(row.license_id ?? '').trim();
  const seedObj = Array.isArray(row.seed_licenses) ? row.seed_licenses[0] : row.seed_licenses;
  const seedIdStr = String(seedObj?.id ?? '').trim();

  return licIdStr === FLEET_LICENSE_SEED_ID || seedIdStr === FLEET_LICENSE_SEED_ID;
}

/**
 * Checks whether a user owns an active "LICENCIA DE FLOTA" (seed_licenses.id = 7).
 * Normalizes both `user_licenses.license_id` (text/int) and `seed_licenses.id` to string.
 */
export async function hasFleetLicense(userId?: string | null): Promise<boolean> {
  if (!userId) return false;
  if (isDevPreviewEnabled()) return true;

  try {
    const { data, error } = await supabase
      .from('user_licenses')
      .select('id, license_id, is_active, quantity, seed_licenses(id, name)')
      .eq('user_id', userId)
      .limit(100);

    if (error || !Array.isArray(data)) {
      return false;
    }

    return data.some(matchesFleetLicenseRow);
  } catch {
    return false;
  }
}

export function useFleetLicense(userId?: string | null) {
  const [hasLicense, setHasLicense] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);

  const refresh = useCallback(async () => {
    if (!userId) {
      setHasLicense(false);
      setLoading(false);
      return false;
    }

    setLoading(true);
    const result = await hasFleetLicense(userId);
    setHasLicense(result);
    setLoading(false);
    return result;
  }, [userId]);

  useEffect(() => {
    let active = true;
    if (!userId) {
      setHasLicense(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    hasFleetLicense(userId).then((result) => {
      if (!active) return;
      setHasLicense(result);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [userId]);

  return { hasLicense, loading, refresh };
}
