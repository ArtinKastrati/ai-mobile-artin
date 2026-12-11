import React, { createContext, useContext, useState, useEffect } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { Alert } from '@/lib/alert';
import { redeemReferral, takePendingReferral } from '@/lib/referral';
import { usePreferences } from '@/context/PreferencesContext';
import { disablePush } from '@/lib/push';
import { setMonitoringUser } from '@/lib/monitoring';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

const GUEST_MODE_KEY = 'auth_guest_mode';

export type UserRole = 'client' | 'admin' | 'restaurant_admin' | 'employee' | 'driver';

export type Profile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: UserRole;
  created_at: string;
  restaurant_id?: string | null;
};

type AuthContextType = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  role: UserRole | null;
  loading: boolean;
  isGuestMode: boolean;
  setGuestMode: (value: boolean) => void;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isGuestMode, setIsGuestModeState] = useState(false);
  const { t } = usePreferences();

  const setGuestMode = (value: boolean) => {
    setIsGuestModeState(value);
    // Remember guest mode so a page refresh doesn't send guests back to sign-in
    (value ? AsyncStorage.setItem(GUEST_MODE_KEY, '1') : AsyncStorage.removeItem(GUEST_MODE_KEY)).catch(() => {});
  };

  const fetchProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();
      if (!error && data) {
        setProfile(data as Profile);
      } else {
        setProfile(null);
      }
    } catch {
      setProfile(null);
    }
  };

  const refreshProfile = async () => {
    if (user?.id) await fetchProfile(user.id);
  };

  useEffect(() => {
    Promise.all([
      supabase.auth.getSession(),
      AsyncStorage.getItem(GUEST_MODE_KEY).catch(() => null),
    ]).then(async ([{ data: { session } }, storedGuest]) => {
      setIsGuestModeState(storedGuest === '1');
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        await fetchProfile(session.user.id);
      }
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        await fetchProfile(session.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Signing in ends guest mode, so a guest who later signs in isn't still
  // treated as a guest (Orders page asking to sign in, order page redirecting).
  useEffect(() => {
    if (session && isGuestMode) setGuestMode(false);
  }, [session, isGuestMode]);

  // An invite code from sign-up or an invite link is used once signed in.
  const userId = session?.user?.id;
  // error reports carry the account id only (see lib/monitoring.ts)
  useEffect(() => setMonitoringUser(userId ?? null), [userId]);
  useEffect(() => {
    if (!userId) return;
    takePendingReferral().then(async (code) => {
      if (!code) return;
      const result = await redeemReferral(code);
      if (result === 'ok') Alert.alert(t('invite.welcomeTitle'), t('invite.welcomeBody'));
    });
  }, [userId]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (!error && data.user) {
      await supabase.from('profiles').upsert({
        id: data.user.id,
        full_name: fullName,
        email,
        role: 'client',
      });
    }
    return { error: error?.message ?? null };
  };

  const signOut = async () => {
    // this device stops getting the signed-out account's notifications
    await disablePush().catch(() => {});
    await supabase.auth.signOut();
    setProfile(null);
    setGuestMode(false);
  };

  return (
    <AuthContext.Provider value={{
      session,
      user,
      profile,
      role: profile?.role ?? null,
      loading,
      isGuestMode: isGuestMode && !session,
      setGuestMode,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
