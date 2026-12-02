import React, { useEffect, useState } from 'react';
import {
  Bell,
  Bookmark,
  Compass,
  Download,
  Film,
  Headphones,
  HelpCircle,
  Home,
  Info,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  PlaySquare,
  Plus,
  Settings,
  Shield,
  User,
  Users,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PersistentAudioPlayer } from './MediaPlayers';

export type AppRoute =
  | 'home'
  | 'scholars'
  | 'audios'
  | 'videos'
  | 'reels'
  | 'explore'
  | 'bookmarks'
  | 'downloads'
  | 'messages'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'help'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'admin';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;

export function Layout({
  route,
  onNavigate,
  onOpenUploadReel,
  children,
}: {
  route: AppRoute;
  onNavigate: (next: AppRoute) => void;
  onOpenUploadReel: () => void;
  children: React.ReactNode;
}) {
  const {
    user,
    profile,
    isAdmin,
    loadingAuth,
    authError,
    clearAuthError,
    signInWithGoogle,
    signOut,
    showAuthModal,
    setShowAuthModal,
    requireAuth,
    lang,
    t,
    pinRequired,
    pinUnlocked,
    unlockWithPin,
    recoverPinWithGoogle,
    maintenance,
    isOnline,
    unreadNotifications,
  } = useAuth();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [introVisible, setIntroVisible] = useState(true);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setIntroVisible(false), 700);
    return () => window.clearTimeout(timer);
  }, []);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    await signInWithGoogle();
    setSigningIn(false);
  };

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    const res = await unlockWithPin(pinInput);
    if (!res.valid) {
      setPinError(
        res.locked
          ? 'Too many failed attempts. Wait 15 minutes or verify with Google.'
          : t.auth.pinInvalid
      );
    } else {
      setPinInput('');
    }
  };

  // 1. Offline Gate
  if (!isOnline) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B0B0B] text-[#FFFFFF] px-6 text-center">
        <img src={LOGO_SRC} alt={t.brandName} className="h-24 w-auto object-contain mb-6" />
        <div className="h-14 w-14 rounded-full bg-[#171717] border border-[#333333] flex items-center justify-center mb-4">
          <WifiOff className="h-7 w-7 text-[#FFA500]" />
        </div>
        <h1 className="font-display text-2xl font-bold">{t.auth.offlineTitle}</h1>
        <p className="mt-2 max-w-md text-sm text-[#BDBDBD]">{t.auth.offlineDesc}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 rounded-xl bg-[#FFA500] px-8 py-3 text-sm font-bold text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer"
        >
          {t.auth.retry}
        </button>
      </div>
    );
  }

  // 2. Suspended Account Gate
  if (profile?.is_suspended) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B0B0B] text-[#FFFFFF] px-6 text-center">
        <img src={LOGO_SRC} alt={t.brandName} className="h-24 w-auto object-contain mb-6" />
        <div className="max-w-md w-full rounded-2xl border border-[#333333] bg-[#171717] p-8 space-y-4">
          <Shield className="h-10 w-10 text-[#FFA500] mx-auto" />
          <h1 className="font-display text-2xl font-bold">{t.auth.suspendedTitle}</h1>
          {profile.suspended_reason && (
            <p className="text-sm text-[#BDBDBD]">
              <strong className="text-[#FFFFFF]">{t.auth.suspendedReasonLabel}:</strong>{' '}
              {profile.suspended_reason}
            </p>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full rounded-xl bg-[#FFA500] px-5 py-3 text-sm font-bold text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer"
          >
            {t.nav.signOut}
          </button>
        </div>
      </div>
    );
  }

  // 3. Maintenance Mode Gate (Admins retain full access)
  if (maintenance?.is_maintenance_mode && !isAdmin) {
    const mTitle =
      (lang === 'ha' ? maintenance.title_ha : lang === 'ar' ? maintenance.title_ar : maintenance.title_en) ||
      maintenance.title_en;
    const mBody =
      (lang === 'ha'
        ? maintenance.message_ha
        : lang === 'ar'
          ? maintenance.message_ar
          : maintenance.message_en) || maintenance.message_en;

    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B0B0B] text-[#FFFFFF] px-6 text-center">
        <img src={LOGO_SRC} alt={t.brandName} className="h-24 w-auto object-contain mb-6" />
        <div className="max-w-lg w-full rounded-2xl border border-[#333333] bg-[#171717] p-8 space-y-4">
          <Wrench className="h-10 w-10 text-[#FFA500] mx-auto" />
          <h1 className="font-display text-2xl font-bold">{mTitle || t.auth.maintenanceTitle}</h1>
          <p className="text-sm text-[#BDBDBD] leading-relaxed">{mBody}</p>
          {!user && (
            <button
              type="button"
              onClick={() => void handleGoogleLogin()}
              className="mt-2 inline-flex items-center justify-center rounded-xl border border-[#333333] bg-[#0B0B0B] px-5 py-2.5 text-xs font-semibold text-[#FFFFFF] hover:border-[#FFA500] cursor-pointer"
            >
              {t.auth.adminAccessBtn}
            </button>
          )}
        </div>
      </div>
    );
  }

  // 4. Application PIN Lock Gate
  if (user && pinRequired && !pinUnlocked) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0B0B0B] text-[#FFFFFF] px-6">
        <img src={LOGO_SRC} alt={t.brandName} className="h-20 w-auto object-contain mb-6" />
        <form
          onSubmit={handlePinSubmit}
          className="max-w-sm w-full rounded-2xl border border-[#333333] bg-[#171717] p-6 space-y-4 text-center"
        >
          <Lock className="h-8 w-8 text-[#FFA500] mx-auto" />
          <h1 className="font-display text-xl font-bold">{t.auth.pinLockTitle}</h1>
          <p className="text-xs text-[#BDBDBD]">{t.auth.pinLockDesc}</p>
          <input
            type="password"
            inputMode="numeric"
            pattern="\d{4,8}"
            maxLength={8}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
            placeholder="••••"
            className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-4 py-3 text-center text-lg font-mono tracking-[0.4em] text-[#FFFFFF] focus:border-[#FFA500] focus:outline-none"
          />
          {pinError && <p className="text-xs text-[#FFA500]">{pinError}</p>}
          <button
            type="submit"
            disabled={pinInput.length < 4}
            className="w-full rounded-xl bg-[#FFA500] py-3 text-sm font-bold text-[#0B0B0B] hover:bg-[#F28C00] disabled:opacity-50 cursor-pointer"
          >
            {t.auth.pinUnlockBtn}
          </button>
          <button
            type="button"
            onClick={() => void recoverPinWithGoogle()}
            className="w-full text-xs text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer py-1"
          >
            {t.auth.pinForgotBtn}
          </button>
        </form>
      </div>
    );
  }

  const primaryNav: { id: AppRoute; label: string }[] = [
    { id: 'home', label: t.nav.home },
    { id: 'scholars', label: t.nav.scholars },
    { id: 'audios', label: t.nav.audios },
    { id: 'videos', label: t.nav.videos },
    { id: 'reels', label: t.nav.reels },
    { id: 'explore', label: t.nav.explore },
  ];

  const drawerLinks: { id: AppRoute; label: string; Icon: React.ComponentType<{ className?: string }>; badge?: number; protected?: boolean; adminOnly?: boolean }[] = [
    { id: 'home', label: t.nav.home, Icon: Home },
    { id: 'scholars', label: t.nav.scholars, Icon: Users },
    { id: 'audios', label: t.nav.audios, Icon: Headphones },
    { id: 'videos', label: t.nav.videos, Icon: PlaySquare },
    { id: 'reels', label: t.nav.reels, Icon: Film },
    { id: 'explore', label: t.nav.explore, Icon: Compass },
    { id: 'downloads', label: t.nav.downloads, Icon: Download },
    { id: 'bookmarks', label: t.nav.bookmarks, Icon: Bookmark, protected: true },
    { id: 'messages', label: t.nav.messages, Icon: MessageCircle, protected: true },
    { id: 'notifications', label: t.nav.notifications, Icon: Bell, badge: unreadNotifications, protected: true },
    { id: 'settings', label: t.nav.settings, Icon: Settings },
    { id: 'help', label: t.nav.help, Icon: HelpCircle },
    { id: 'about', label: t.nav.about, Icon: Info },
    { id: 'admin', label: t.nav.admin, Icon: Shield, adminOnly: true },
  ];

  const handleNavClick = (target: AppRoute, isProtected?: boolean) => {
    setDrawerOpen(false);
    if (isProtected && !requireAuth(() => onNavigate(target))) {
      return;
    }
    onNavigate(target);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5F5] text-[#0B0B0B] dark:bg-[#0B0B0B] dark:text-[#FFFFFF] pb-20 lg:pb-0">
      {/* Animated Website Entry Experience */}
      {(introVisible || loadingAuth) && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B0B0B] transition-opacity duration-500">
          <img
            src={LOGO_SRC}
            alt={t.brandName}
            className="h-28 w-auto object-contain animate-pulse"
          />
          <p className="mt-4 text-sm font-semibold tracking-wide text-[#FFA500]">
            {t.brandName}
          </p>
          <p className="mt-1 text-xs text-[#BDBDBD]">{t.tagline}</p>
        </div>
      )}

      {/* Top Bar (Clean 3-Zone Header) */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5E5] bg-[#FFFFFF]/95 backdrop-blur dark:border-[#333333] dark:bg-[#0B0B0B]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 h-14">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#0B0B0B] dark:text-[#FFFFFF] hover:text-[#FFA500] cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="flex items-center gap-2.5 text-base sm:text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img src={LOGO_SRC} alt={t.brandName} className="h-8 w-auto object-contain" />
              <span className="font-display">{t.brandName}</span>
            </button>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#525252] dark:text-[#BDBDBD]">
            {primaryNav.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
                  route === item.id
                    ? 'text-[#FFA500] font-semibold border-b-2 border-[#FFA500]'
                    : 'hover:text-[#0B0B0B] dark:hover:text-[#FFFFFF]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  route === 'admin'
                    ? 'border-[#FFA500] bg-[#FFA500]/15 text-[#FFA500]'
                    : 'border-[#E5E5E5] dark:border-[#333333] text-[#0B0B0B] dark:text-[#FFFFFF] hover:border-[#FFA500]'
                }`}
              >
                <Shield className="h-3.5 w-3.5 text-[#FFA500]" />
                <span className="hidden sm:inline">{t.nav.admin}</span>
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#FFA500] px-3.5 py-1.5 text-xs font-bold text-[#0B0B0B] hover:bg-[#F28C00] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <User className="h-3.5 w-3.5" />
                <span>{profile?.full_name?.split(' ')[0] || t.nav.profile}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="rounded-lg bg-[#FFA500] px-4 py-2 text-xs font-bold text-[#0B0B0B] hover:bg-[#F28C00] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.nav.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Auth Error Banner */}
      {authError && (
        <div className="mx-auto mt-3 w-full max-w-7xl px-4 sm:px-6">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#FFA500] bg-[#171717] px-4 py-3 text-xs text-[#FFFFFF]">
            <span>
              <strong className="text-[#FFA500]">{t.auth.authErrorTitle}:</strong> {authError}
            </span>
            <button
              type="button"
              onClick={clearAuthError}
              className="text-[#BDBDBD] hover:text-[#FFFFFF] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6">{children}</main>

      {/* Footer */}
      <footer className="hidden lg:block border-t border-[#E5E5E5] dark:border-[#333333] mt-12">
        <div className="mx-auto max-w-7xl px-6 py-8 flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img src={LOGO_SRC} alt={t.brandName} className="h-9 w-auto object-contain" />
            <div>
              <p className="text-sm font-bold font-display">{t.brandName}</p>
              <p className="text-xs text-[#525252] dark:text-[#BDBDBD]">{t.tagline}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#525252] dark:text-[#BDBDBD]">
            <button type="button" onClick={() => onNavigate('scholars')} className="hover:text-[#FFA500] cursor-pointer">
              {t.nav.scholars}
            </button>
            <button type="button" onClick={() => onNavigate('audios')} className="hover:text-[#FFA500] cursor-pointer">
              {t.nav.audios}
            </button>
            <button type="button" onClick={() => onNavigate('videos')} className="hover:text-[#FFA500] cursor-pointer">
              {t.nav.videos}
            </button>
            <button type="button" onClick={() => onNavigate('reels')} className="hover:text-[#FFA500] cursor-pointer">
              {t.nav.reels}
            </button>
            <button type="button" onClick={() => onNavigate('help')} className="hover:text-[#FFA500] cursor-pointer">
              {t.nav.help}
            </button>
            <button type="button" onClick={() => onNavigate('about')} className="hover:text-[#FFA500] cursor-pointer">
              {t.nav.about}
            </button>
            <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-[#FFA500] cursor-pointer">
              Privacy
            </button>
            <button type="button" onClick={() => onNavigate('terms')} className="hover:text-[#FFA500] cursor-pointer">
              Terms
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 lg:hidden border-t border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF]/95 dark:bg-[#0B0B0B]/95 backdrop-blur">
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              route === 'home' ? 'text-[#FFA500]' : 'text-[#525252] dark:text-[#BDBDBD]'
            }`}
          >
            <Home className="h-5 w-5" />
            <span>{t.nav.home}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('reels')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              route === 'reels' ? 'text-[#FFA500]' : 'text-[#525252] dark:text-[#BDBDBD]'
            }`}
          >
            <Film className="h-5 w-5" />
            <span>{t.nav.reels}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (requireAuth()) onOpenUploadReel();
            }}
            aria-label={t.nav.upload}
            className="flex items-center justify-center cursor-pointer"
          >
            <span className="h-10 w-10 rounded-full bg-[#FFA500] text-[#0B0B0B] flex items-center justify-center shadow">
              <Plus className="h-5 w-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('messages', true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              route === 'messages' ? 'text-[#FFA500]' : 'text-[#525252] dark:text-[#BDBDBD]'
            }`}
          >
            <MessageCircle className="h-5 w-5" />
            <span>{t.nav.messages}</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('profile', true)}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
              route === 'profile' ? 'text-[#FFA500]' : 'text-[#525252] dark:text-[#BDBDBD]'
            }`}
          >
            <User className="h-5 w-5" />
            <span>{t.nav.profile}</span>
          </button>
        </div>
      </nav>

      {/* Slide-out Navigation Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/70"
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#FFFFFF] dark:bg-[#0B0B0B] border-e border-[#E5E5E5] dark:border-[#333333] p-4 overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[#E5E5E5] dark:border-[#333333]">
              <div className="flex items-center gap-2.5">
                <img src={LOGO_SRC} alt={t.brandName} className="h-9 w-auto object-contain" />
                <div>
                  <p className="text-sm font-bold font-display">{t.brandName}</p>
                  <p className="text-[11px] text-[#525252] dark:text-[#BDBDBD]">{t.tagline}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525252] dark:text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-1">
              {drawerLinks
                .filter((item) => !item.adminOnly || isAdmin)
                .map(({ id, label, Icon, badge, protected: isProtected }) => {
                  const active = route === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNavClick(id, isProtected)}
                      className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#FFA500] text-[#0B0B0B] font-bold'
                          : 'text-[#0B0B0B] dark:text-[#FFFFFF] hover:bg-[#F0F0F0] dark:hover:bg-[#171717]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span>{label}</span>
                      </span>
                      {typeof badge === 'number' && badge > 0 && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[11px] font-mono font-bold tabular-nums ${
                            active ? 'bg-[#0B0B0B] text-[#FFA500]' : 'bg-[#FFA500] text-[#0B0B0B]'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>

            <div className="pt-4 mt-4 border-t border-[#E5E5E5] dark:border-[#333333]">
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    void signOut();
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#D4D4D4] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#171717] py-2.5 text-sm font-semibold text-[#0B0B0B] dark:text-[#FFFFFF] hover:border-[#FFA500] cursor-pointer"
                >
                  <LogOut className="h-4 w-4 text-[#FFA500]" />
                  <span>{t.nav.signOut}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setShowAuthModal(true);
                  }}
                  className="w-full rounded-xl bg-[#FFA500] py-2.5 text-sm font-bold text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer"
                >
                  {t.auth.signInWithGoogle}
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Google Sign-In Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-8 text-center space-y-5">
            <img src={LOGO_SRC} alt={t.brandName} className="h-20 w-auto object-contain mx-auto" />
            <div className="space-y-2">
              <h2 className="font-display text-xl font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
                {t.auth.signInRequiredTitle}
              </h2>
              <p className="text-sm text-[#525252] dark:text-[#BDBDBD] leading-relaxed">
                {t.auth.signInRequiredDesc}
              </p>
            </div>
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleLogin()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFA500] px-5 py-3 text-sm font-bold text-[#0B0B0B] hover:bg-[#F28C00] disabled:opacity-60 cursor-pointer"
            >
              <span>{signingIn ? t.auth.continuingWithGoogle : t.auth.signInWithGoogle}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] py-2.5 text-xs font-semibold text-[#525252] dark:text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
            >
              {t.auth.cancel}
            </button>
          </div>
        </div>
      )}

      {/* Persistent Global Audio Player */}
      <PersistentAudioPlayer />
    </div>
  );
}
