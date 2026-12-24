import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { isDevPreviewEnabled } from '../lib/devPreview';

export const FLEET_LICENSE_SEED_ID = '7';

function matchesFleetLicenseRow(row: any): boolean {
  if (!row) return false;
  return String(row.license_id ?? '').trim() === FLEET_LICENSE_SEED_ID;
}

export async function getFleetLicenseStatus(
  userId?: string | null
): Promise<{ hasLicense: boolean; licenseCount: number }> {
  if (!userId) return { hasLicense: false, licenseCount: 0 };
  if (isDevPreviewEnabled()) return { hasLicense: true, licenseCount: 1 };

  try {
    const { data, error } = await supabase
      .from('user_licenses')
      .select('id, license_id')
      .eq('user_id', userId)
      .limit(100);

    if (error || !Array.isArray(data)) {
      return { hasLicense: false, licenseCount: 0 };
    }

    const matching = data.filter(matchesFleetLicenseRow);
    return {
      hasLicense: matching.length > 0,
      licenseCount: matching.length,
    };
  } catch {
    return { hasLicense: false, licenseCount: 0 };
  }
}

/**
 * Checks whether a user owns "LICENCIA DE FLOTA" (license_id::text = '7').
 * Validates user_id + license_id::text === '7' without depending on quantity/is_active columns.
 */
export async function hasFleetLicense(userId?: string | null): Promise<boolean> {
  const { hasLicense } = await getFleetLicenseStatus(userId);
  return hasLicense;
}

export function useFleetLicense(userId?: string | null) {
  const [hasLicense, setHasLicense] = useState<boolean>(false);
  const [licenseCount, setLicenseCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);

  const refresh = useCallback(async () => {
    if (!userId) {
      setHasLicense(false);
      setLicenseCount(0);
      setLoading(false);
      return false;
    }

    setLoading(true);
    const status = await getFleetLicenseStatus(userId);
    setHasLicense(status.hasLicense);
    setLicenseCount(status.licenseCount);
    setLoading(false);
    return status.hasLicense;
  }, [userId]);

  useEffect(() => {
    let active = true;
    if (!userId) {
      setHasLicense(false);
      setLicenseCount(0);
      setLoading(false);
      return;
    }

    setLoading(true);
    getFleetLicenseStatus(userId).then((status) => {
      if (!active) return;
      setHasLicense(status.hasLicense);
      setLicenseCount(status.licenseCount);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [userId]);

  return { hasLicense, licenseCount, loading, refresh };
}
