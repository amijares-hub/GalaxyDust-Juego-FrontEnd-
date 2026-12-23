import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { isDevPreviewEnabled } from '../lib/devPreview';

export const FLEET_LICENSE_SEED_ID = '7';

function matchesFleetLicenseRow(row: any): boolean {
  if (!row) return false;
  return String(row.license_id ?? '').trim() === FLEET_LICENSE_SEED_ID;
}

/**
 * Checks whether a user owns "LICENCIA DE FLOTA" (license_id::text = '7').
 * Validates user_id + license_id::text === '7' without depending on quantity/is_active columns.
 */
export async function hasFleetLicense(userId?: string | null): Promise<boolean> {
  if (!userId) return false;
  if (isDevPreviewEnabled()) return true;

  try {
    const { data, error } = await supabase
      .from('user_licenses')
      .select('id, license_id')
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
