import type { User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { getOrCreateLocalUserId } from '@/services/localStore';
import {
  getProfile,
  isOnboardingMarkedLocally,
  markOnboardingLocally,
} from '@/services/profileService';
import type { Profile } from '@/types';

interface AuthContextValue {
  userId: string | null;
  supabaseUser: User | null;
  profile: Profile | null;
  loading: boolean;
  isLocalFallback: boolean;
  onboardingDone: boolean;
  refreshProfile: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, name?: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadProfileForUser = useCallback(async (uid: string) => {
    try {
      const loaded = await getProfile(uid);
      setProfile(loaded);
      if (loaded?.onboarding_done) {
        markOnboardingLocally(uid);
      }
    } catch (err) {
      console.warn('[e.fit] Falha ao carregar perfil:', err);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    async function init() {
      if (!supabase || !isSupabaseConfigured) {
        const localUid = getOrCreateLocalUserId();
        if (!mounted) return;
        setUserId(localUid);
        setSupabaseUser(null);
        await loadProfileForUser(localUid);
        if (mounted) setLoading(false);
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!mounted) return;

      const currentUser = session?.user ?? null;
      setSupabaseUser(currentUser);
      setUserId(currentUser?.id ?? null);

      if (currentUser?.id) {
        await loadProfileForUser(currentUser.id);
      } else {
        setProfile(null);
      }

      if (mounted) setLoading(false);
    }

    void init();

    if (!supabase) {
      return () => {
        mounted = false;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setSupabaseUser(currentUser);
      setUserId(currentUser?.id ?? null);
      if (currentUser?.id) {
        void loadProfileForUser(currentUser.id);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfileForUser]);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    await loadProfileForUser(userId);
  }, [loadProfileForUser, userId]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, name?: string) => {
      if (!supabase) return;
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { name: name?.trim() || email.split('@')[0] },
        },
      });
      if (error) throw error;
    },
    []
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setProfile(null);
  }, []);

  const onboardingDone = Boolean(
    userId && (isOnboardingMarkedLocally(userId) || profile?.onboarding_done)
  );

  return (
    <AuthContext.Provider
      value={{
        userId,
        supabaseUser,
        profile,
        loading,
        isLocalFallback: !isSupabaseConfigured,
        onboardingDone,
        refreshProfile,
        signInWithEmail,
        signUpWithEmail,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  }
  return ctx;
}
