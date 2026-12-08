import type { User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { friendlyRequestError } from '@/lib/requestErrors';
import { recordAppActivity } from '@/services/activityService';
import { touchUserPresence } from '@/services/presenceService';
import {
  getProfile,
  isOnboardingMarkedLocally,
  markOnboardingLocally,
  syncOnboardingCompletion,
  updateProfileName,
} from '@/services/profileService';
import type { Profile } from '@/types';

interface AuthContextValue {
  userId: string | null;
  supabaseUser: User | null;
  profile: Profile | null;
  loading: boolean;
  authError: string | null;
  isLocalFallback: boolean;
  onboardingDone: boolean;
  refreshProfile: () => Promise<void>;
  saveProfileName: (name: string) => Promise<void>;
  retryAuth: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, name?: string, referralToken?: string) => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
  requestPasswordRecovery: (email: string) => Promise<void>;
  updateEmail: (email: string) => Promise<boolean>;
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function errorMessage(error: unknown, fallback: string): string {
  return friendlyRequestError(error, fallback);
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const profileRequest = useRef(0);
  const authRevision = useRef(0);
  const authInitialization = useRef(0);
  const pendingProfileLoads = useRef(new Map<string, Promise<Profile | null>>());

  const loadProfileForUser = useCallback(async (uid: string, onboardingRequired = true) => {
    const request = ++profileRequest.current;
    let profilePromise = pendingProfileLoads.current.get(uid);
    if (!profilePromise) {
      profilePromise = getProfile(uid);
      pendingProfileLoads.current.set(uid, profilePromise);
    }
    let loaded: Profile | null;
    try {
      loaded = await profilePromise;
    } finally {
      if (pendingProfileLoads.current.get(uid) === profilePromise) {
        pendingProfileLoads.current.delete(uid);
      }
    }
    if (request !== profileRequest.current) return loaded;

    const locallyCompleted = isOnboardingMarkedLocally(uid);
    const completed = Boolean(
      locallyCompleted || loaded?.onboarding_done || loaded?.level || !onboardingRequired
    );
    setProfile(loaded && completed ? { ...loaded, onboarding_done: true } : loaded);

    if (completed) {
      markOnboardingLocally(uid);
      if (loaded && !loaded.onboarding_done && isSupabaseConfigured) {
        void syncOnboardingCompletion(uid, loaded.level).catch((error) => {
          console.warn('[e.fit] Não foi possível sincronizar a conclusão do onboarding:', error);
        });
      }
    }
    return loaded;
  }, []);

  const initializeAuth = useCallback(async () => {
    const initializationRun = ++authInitialization.current;
    const revisionAtStart = authRevision.current;
    const initializationRequest = ++profileRequest.current;
    setLoading(true);
    setAuthError(null);
    try {
      if (!supabase || !isSupabaseConfigured) {
        setUserId(null);
        setSupabaseUser(null);
        setProfile(null);
        setAuthError('O acesso ao e.fit exige uma sessão autenticada. A autenticação Supabase não está configurada neste ambiente.');
        return;
      }

      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (initializationRun !== authInitialization.current || initializationRequest !== profileRequest.current) return;
      const currentUser = data.session?.user ?? null;
      setSupabaseUser(currentUser);
      setUserId(currentUser?.id ?? null);
      if (currentUser) {
        await loadProfileForUser(
          currentUser.id,
          currentUser.user_metadata?.efit_onboarding_required === true
        );
        void recordAppActivity('access', currentUser.id, window.location.pathname).catch(() => undefined);
      } else {
        profileRequest.current += 1;
        setProfile(null);
      }
    } catch (error) {
      if (initializationRun !== authInitialization.current || revisionAtStart !== authRevision.current) return;
      setAuthError(
        errorMessage(error, 'Não foi possível verificar sua sessão e seu perfil.')
      );
    } finally {
      // StrictMode runs mount effects twice. An older getSession() must not
      // unlock protected routes while the newer initialization is loading.
      if (initializationRun === authInitialization.current && revisionAtStart === authRevision.current) setLoading(false);
    }
  }, [loadProfileForUser]);

  useEffect(() => {
    void initializeAuth();
    if (!supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      authRevision.current += 1;
      const currentUser = session?.user ?? null;
      setSupabaseUser(currentUser);
      setUserId(currentUser?.id ?? null);
      setAuthError(null);

      if (!currentUser) {
        setProfile(null);
        setLoading(false);
        return;
      }

      if (event === 'TOKEN_REFRESHED') return;
      setLoading(true);
      const eventRequest = ++profileRequest.current;
      // Supabase auth callbacks run under an internal lock; defer profile I/O.
      setTimeout(() => {
        if (eventRequest !== profileRequest.current) return;
        void loadProfileForUser(
          currentUser.id,
          currentUser.user_metadata?.efit_onboarding_required === true
        )
          .catch((error) => {
            setAuthError(
              errorMessage(error, 'Não foi possível carregar seu perfil.')
            );
          })
          .finally(() => setLoading(false));
        void recordAppActivity('access', currentUser.id, window.location.pathname).catch(() => undefined);
      }, 0);
    });

    return () => subscription.unsubscribe();
  }, [initializeAuth, loadProfileForUser]);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setAuthError(null);
    try {
      await loadProfileForUser(userId);
    } catch (error) {
      const message = errorMessage(error, 'Não foi possível carregar seu perfil.');
      setAuthError(message);
      throw error;
    } finally {
      setLoading(false);
    }
  }, [loadProfileForUser, userId]);

  const saveProfileName = useCallback(async (name: string) => {
    if (!userId) throw new Error('Entre na sua conta para atualizar o nome.');
    const previous = profile;
    const optimistic: Profile = {
      ...(previous ?? {
        id: userId,
        name: null,
        email: supabaseUser?.email ?? null,
        avatar_url: null,
        goal: null,
        level: null,
        sex: null,
        age_years: null,
        height_cm: null,
        weight_kg: null,
        activity_level: null,
        equipment: [],
        notification_preferences: { workout_reminders: false, rest_timer_sound: true },
        onboarding_done: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }),
      name: name.trim(),
      updated_at: new Date().toISOString(),
    };
    setProfile(optimistic);
    try {
      const saved = await updateProfileName(userId, name);
      setProfile(saved);
    } catch (error) {
      setProfile(previous);
      throw error;
    }
  }, [profile, supabaseUser?.email, userId]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!supabase) return;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    // Preserve the Supabase error metadata so AuthGate can translate it once.
    // Wrapping its already-friendly text in a plain Error loses the auth code
    // and turns invalid credentials into a generic message on the second pass.
    if (error) throw error;
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, name?: string, referralToken?: string) => {
      if (!supabase) return;
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: name?.trim() || email.split('@')[0],
            efit_onboarding_required: true,
            ...(referralToken ? { efit_referral_token: referralToken } : {}),
          },
        },
      });
      if (error) throw new Error(friendlyRequestError(error, 'Não foi possível criar sua conta. Tente novamente.'));
    },
    []
  );

  const resendConfirmation = useCallback(async (email: string) => {
    if (!supabase) throw new Error('Reenvio de confirmação exige uma conta Supabase.');
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    if (error) throw new Error(friendlyRequestError(error, 'Não foi possível reenviar a confirmação. Tente novamente.'));
  }, []);

  const requestPasswordRecovery = useCallback(async (email: string) => {
    if (!supabase) throw new Error('Recuperação de senha exige uma conta Supabase.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw new Error(friendlyRequestError(error, 'Não foi possível enviar o link de recuperação. Tente novamente.'));
  }, []);

  const updateEmail = useCallback(async (email: string) => {
    if (!supabase) throw new Error('Alteração de e-mail exige uma conta Supabase.');
    const { data, error } = await supabase.auth.updateUser(
      { email },
      { emailRedirectTo: `${window.location.origin}/profile` }
    );
    if (error) throw new Error(friendlyRequestError(error, 'Não foi possível solicitar a troca de e-mail.'));
    if (data.user) setSupabaseUser(data.user);
    return data.user?.email !== email;
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (!supabase) throw new Error('Alteração de senha exige uma conta Supabase.');
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(friendlyRequestError(error, 'Não foi possível alterar a senha.'));
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    profileRequest.current += 1;
    setSupabaseUser(null);
    setUserId(null);
    setProfile(null);
    setAuthError(null);
    setLoading(false);
  }, []);

  const onboardingDone = Boolean(
    userId &&
      (isOnboardingMarkedLocally(userId) ||
        profile?.onboarding_done ||
        profile?.level)
  );

  useEffect(() => {
    if (!userId || !supabase) return;
    const touchIfActive = () => {
      if (document.visibilityState !== 'visible') return;
      void touchUserPresence(userId).catch(() => undefined);
    };
    touchIfActive();
    const timer = window.setInterval(touchIfActive, 90_000);
    const onVisibility = () => { if (document.visibilityState === 'visible') touchIfActive(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', touchIfActive);
    window.addEventListener('pageshow', touchIfActive);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', touchIfActive);
      window.removeEventListener('pageshow', touchIfActive);
    };
  }, [userId]);

  return (
    <AuthContext.Provider
      value={{
        userId,
        supabaseUser,
        profile,
        loading,
        authError,
        isLocalFallback: !isSupabaseConfigured,
        onboardingDone,
        refreshProfile,
        saveProfileName,
        retryAuth: initializeAuth,
        signInWithEmail,
        signUpWithEmail,
        resendConfirmation,
        requestPasswordRecovery,
        updateEmail,
        updatePassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return ctx;
}
