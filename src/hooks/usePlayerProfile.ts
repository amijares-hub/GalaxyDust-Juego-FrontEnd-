import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';

export function usePlayerProfile() {
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const inFlightRef = useRef<boolean>(false);
  const fetchedUserIdRef = useRef<string | null>(null);
  const retryCountRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Obtener el UUID real de Supabase Auth
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mountedRef.current) setUserId(session?.user?.id ?? null);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mountedRef.current) setUserId(session?.user?.id ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const fetchProfile = useCallback(async (force = false) => {
    if (!userId) {
      if (mountedRef.current) {
        setProfile(null);
        setLoading(false);
      }
      return;
    }

    if (inFlightRef.current) return;
    if (!force && fetchedUserIdRef.current === userId) return;
    if (!force && retryCountRef.current >= 2) return;

    inFlightRef.current = true;
    try {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (error) {
        retryCountRef.current += 1;
        return;
      }

      fetchedUserIdRef.current = userId;
      retryCountRef.current = 0;
      if (data && mountedRef.current) {
        setProfile(data);
      }
    } catch (err) {
      retryCountRef.current += 1;
      console.error("Error al cargar perfil de usuario:", err);
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    retryCountRef.current = 0;
    fetchProfile();

    if (!userId) return;

    const channel = supabase
      .channel(`profile_rt_${userId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'user_profiles', filter: `id=eq.${userId}` }, (payload) => {
        if (mountedRef.current && payload.new) {
          setProfile(payload.new);
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, fetchProfile]);

  return { profile, loading, refreshProfile: () => fetchProfile(true) };
}
