import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import type { Session, User } from '@supabase/supabase-js';
import { isNativeMobileApp, syncNativeStatusBar } from '../lib/native';
import { supabase } from '../lib/supabase';
import { TRANSLATIONS, type Translations } from '../i18n/translations';
import type {
  LanguageCode,
  MaintenanceSettings,
  Profile,
  ThemePreference,
} from '../types/database';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isAdmin: boolean;
  adminRoleName: string | null;
  loadingAuth: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  showAuthModal: boolean;
  setShowAuthModal: (open: boolean) => void;
  requireAuth: (onAuthed?: () => void) => boolean;
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  t: Translations;
  theme: ThemePreference;
  setTheme: (theme: ThemePreference) => void;
  pinRequired: boolean;
  pinUnlocked: boolean;
  unlockWithPin: (pin: string) => Promise<{ valid: boolean; locked?: boolean; attemptsRemaining?: number }>;
  recoverPinWithGoogle: () => Promise<void>;
  refreshSecurityState: () => Promise<void>;
  maintenance: MaintenanceSettings | null;
  refreshMaintenance: () => Promise<void>;
  isOnline: boolean;
  unreadNotifications: number;
  refreshCounts: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRoleName, setAdminRoleName] = useState<string | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [pinRequired, setPinRequired] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(true);
  const [maintenance, setMaintenance] = useState<MaintenanceSettings | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [lang, setLangState] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem('ht_lang');
    return saved === 'ha' || saved === 'ar' ? saved : 'en';
  });

  const [theme, setThemeState] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem('ht_theme');
    return saved === 'light' || saved === 'system' ? saved : 'dark';
  });

  const applyLanguage = useCallback((nextLang: LanguageCode) => {
    setLangState(nextLang);
    localStorage.setItem('ht_lang', nextLang);
    document.documentElement.lang = nextLang;
    document.documentElement.dir = nextLang === 'ar' ? 'rtl' : 'ltr';
  }, []);

  const syncThemeMeta = useCallback((isDark: boolean) => {
    void syncNativeStatusBar(isDark);
  }, []);

  const applyTheme = useCallback(
    (nextTheme: ThemePreference) => {
      setThemeState(nextTheme);
      localStorage.setItem('ht_theme', nextTheme);
      const root = document.documentElement;
      let isDark = true;
      if (nextTheme === 'dark') {
        root.classList.add('dark');
        isDark = true;
      } else if (nextTheme === 'light') {
        root.classList.remove('dark');
        isDark = false;
      } else {
        isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.classList.toggle('dark', isDark);
      }
      syncThemeMeta(isDark);
    },
    [syncThemeMeta]
  );

  useEffect(() => {
    applyLanguage(lang);
    applyTheme(theme);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = () => {
      if (theme === 'system') {
        document.documentElement.classList.toggle('dark', media.matches);
        syncThemeMeta(media.matches);
      }
    };
    media.addEventListener('change', onSystemChange);
    return () => media.removeEventListener('change', onSystemChange);
  }, [lang, theme, applyLanguage, applyTheme, syncThemeMeta]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshMaintenance = useCallback(async () => {
    const { data } = await supabase
      .from('maintenance_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();
    if (data) {
      setMaintenance(data as MaintenanceSettings);
    }
  }, []);

  const refreshCounts = useCallback(async () => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('is_read', false);
    setUnreadNotifications(count || 0);
  }, [user]);

  const refreshSecurityState = useCallback(async () => {
    if (!user) {
      setPinRequired(false);
      setPinUnlocked(true);
      return;
    }
    const { data } = await supabase
      .from('user_security_settings')
      .select('pin_enabled')
      .eq('user_id', user.id)
      .maybeSingle();
    const enabled = Boolean(data?.pin_enabled);
    setPinRequired(enabled);
    if (!enabled) {
      setPinUnlocked(true);
    }
  }, [user]);

  const loadUserContext = useCallback(
    async (activeUser: User | null) => {
      if (!activeUser) {
        setProfile(null);
        setIsAdmin(false);
        setAdminRoleName(null);
        setPinRequired(false);
        setPinUnlocked(true);
        setUnreadNotifications(0);
        return;
      }

      const [profileRes, adminRes, secRes, notifRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', activeUser.id).maybeSingle(),
        supabase
          .from('admin_users')
          .select('is_active, admin_roles(name)')
          .eq('user_id', activeUser.id)
          .eq('is_active', true)
          .maybeSingle(),
        supabase
          .from('user_security_settings')
          .select('pin_enabled')
          .eq('user_id', activeUser.id)
          .maybeSingle(),
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', activeUser.id)
          .eq('is_read', false),
      ]);

      if (profileRes.data) {
        const p = profileRes.data as Profile;
        setProfile(p);
        if (p.preferred_language && !localStorage.getItem('ht_lang_manual')) {
          applyLanguage(p.preferred_language);
        }
      } else {
        // Fallback if profile trigger wasn't yet visible
        const { data: created } = await supabase
          .from('profiles')
          .upsert(
            {
              id: activeUser.id,
              full_name:
                (activeUser.user_metadata?.full_name as string | undefined) ||
                (activeUser.user_metadata?.name as string | undefined) ||
                activeUser.email?.split('@')[0] ||
                'Member',
              avatar_url:
                (activeUser.user_metadata?.avatar_url as string | undefined) ||
                (activeUser.user_metadata?.picture as string | undefined) ||
                null,
            },
            { onConflict: 'id' }
          )
          .select('*')
          .maybeSingle();
        if (created) setProfile(created as Profile);
      }

      const adminActive = Boolean(adminRes.data?.is_active);
      setIsAdmin(adminActive);
      const roleObj = adminRes.data?.admin_roles as unknown as { name?: string } | null;
      setAdminRoleName(roleObj?.name || null);

      const hasPin = Boolean(secRes.data?.pin_enabled);
      setPinRequired(hasPin);
      if (hasPin) {
        const sessionPinKey = `ht_pin_ok_${activeUser.id}`;
        setPinUnlocked(sessionStorage.getItem(sessionPinKey) === '1');
      } else {
        setPinUnlocked(true);
      }

      setUnreadNotifications(notifRes.count || 0);
    },
    [applyLanguage]
  );

  const refreshProfile = useCallback(async () => {
    await loadUserContext(user);
  }, [loadUserContext, user]);

  useEffect(() => {
    let mounted = true;

    async function init() {
      try {
        const params = new URLSearchParams(window.location.search);
        const oauthErr = params.get('error_description') || params.get('error');
        if (oauthErr) {
          setAuthError(decodeURIComponent(oauthErr));
          window.history.replaceState({}, document.title, window.location.pathname);
        }

        const [{ data: sessionData }] = await Promise.all([
          supabase.auth.getSession(),
          refreshMaintenance(),
        ]);

        if (!mounted) return;
        const currentSession = sessionData.session;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        await loadUserContext(currentSession?.user ?? null);
      } catch (err) {
        if (mounted) {
          setAuthError(err instanceof Error ? err.message : 'Failed to initialize session');
        }
      } finally {
        if (mounted) setLoadingAuth(false);
      }
    }

    init();

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      void loadUserContext(nextSession?.user ?? null);
      if (nextSession) {
        setShowAuthModal(false);
        setAuthError(null);
      }
    });

    const maintenanceSub = supabase
      .channel('ht_maintenance_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'maintenance_settings' },
        (payload) => {
          if (payload.new) {
            setMaintenance(payload.new as MaintenanceSettings);
          }
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      authSub.subscription.unsubscribe();
      void supabase.removeChannel(maintenanceSub);
    };
  }, [loadUserContext, refreshMaintenance]);

  useEffect(() => {
    if (!user) return;
    const notifSub = supabase
      .channel(`ht_notif_${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          void refreshCounts();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(notifSub);
    };
  }, [user, refreshCounts]);

  useEffect(() => {
    if (!isNativeMobileApp()) return;
    let handlePromise = CapApp.addListener('appUrlOpen', async ({ url }) => {
      try {
        const parsed = new URL(url);
        const code = parsed.searchParams.get('code');
        if (code) {
          await supabase.auth.exchangeCodeForSession(code);
        }
      } catch {
        // Ignore malformed deep link
      }
    });
    return () => {
      void handlePromise.then((h) => h.remove());
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    const redirectUrl = isNativeMobileApp()
      ? 'com.hanyartsira.app://auth/callback'
      : `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      setAuthError(error.message);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (user) {
      sessionStorage.removeItem(`ht_pin_ok_${user.id}`);
    }
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
    setAdminRoleName(null);
    setPinRequired(false);
    setPinUnlocked(true);
  }, [user]);

  const requireAuth = useCallback(
    (onAuthed?: () => void) => {
      if (user && !profile?.is_suspended) {
        onAuthed?.();
        return true;
      }
      setShowAuthModal(true);
      return false;
    },
    [user, profile]
  );

  const setLang = useCallback(
    (nextLang: LanguageCode) => {
      localStorage.setItem('ht_lang_manual', '1');
      applyLanguage(nextLang);
      if (user) {
        void supabase
          .from('profiles')
          .update({ preferred_language: nextLang })
          .eq('id', user.id);
      }
    },
    [applyLanguage, user]
  );

  const setTheme = useCallback(
    (nextTheme: ThemePreference) => {
      applyTheme(nextTheme);
      if (user) {
        void supabase
          .from('profiles')
          .update({ theme_preference: nextTheme })
          .eq('id', user.id);
      }
    },
    [applyTheme, user]
  );

  const unlockWithPin = useCallback(
    async (pin: string) => {
      const { data, error } = await supabase.rpc('verify_application_pin', { p_pin: pin });
      if (error || !data) {
        return { valid: false };
      }
      const res = data as { valid: boolean; locked?: boolean; attempts_remaining?: number };
      if (res.valid && user) {
        sessionStorage.setItem(`ht_pin_ok_${user.id}`, '1');
        setPinUnlocked(true);
      }
      return {
        valid: Boolean(res.valid),
        locked: res.locked,
        attemptsRemaining: res.attempts_remaining,
      };
    },
    [user]
  );

  const recoverPinWithGoogle = useCallback(async () => {
    await supabase.rpc('disable_application_pin');
    if (user) {
      sessionStorage.removeItem(`ht_pin_ok_${user.id}`);
    }
    setPinRequired(false);
    setPinUnlocked(true);
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        isAdmin,
        adminRoleName,
        loadingAuth,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signOut,
        refreshProfile,
        showAuthModal,
        setShowAuthModal,
        requireAuth,
        lang,
        setLang,
        t: TRANSLATIONS[lang],
        theme,
        setTheme,
        pinRequired,
        pinUnlocked,
        unlockWithPin,
        recoverPinWithGoogle,
        refreshSecurityState,
        maintenance,
        refreshMaintenance,
        isOnline,
        unreadNotifications,
        refreshCounts,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
