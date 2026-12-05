import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { type AppRoute, Layout } from './components/Layout';
import { QuickPlaylistModal } from './components/QuickPlaylistModal';
import { UploadReelModal } from './components/UploadReelModal';
import { AuthProvider, POST_AUTH_ACTION_KEY, POST_AUTH_VIEW_KEY, useAuth } from './context/AuthContext';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import { isNativeMobileApp } from './lib/native';
import { HomePage } from './pages/HomePage';

const ScholarsPage = lazy(() =>
  import('./pages/ScholarsPage').then((m) => ({ default: m.ScholarsPage }))
);
const MediaLibraryPage = lazy(() =>
  import('./pages/MediaLibraryPage').then((m) => ({ default: m.MediaLibraryPage }))
);
const ReelsPage = lazy(() =>
  import('./pages/ReelsPage').then((m) => ({ default: m.ReelsPage }))
);
const ExplorePage = lazy(() =>
  import('./pages/ExplorePage').then((m) => ({ default: m.ExplorePage }))
);
const AdhkarPage = lazy(() =>
  import('./pages/AdhkarPage').then((m) => ({ default: m.AdhkarPage }))
);
const MessagesPage = lazy(() =>
  import('./pages/MessagesPage').then((m) => ({ default: m.MessagesPage }))
);
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const BookmarksAndDownloadsPage = lazy(() =>
  import('./pages/SettingsAndInfoPages').then((m) => ({ default: m.BookmarksAndDownloadsPage }))
);
const HelpAndAboutPages = lazy(() =>
  import('./pages/SettingsAndInfoPages').then((m) => ({ default: m.HelpAndAboutPages }))
);
const NotificationsPage = lazy(() =>
  import('./pages/SettingsAndInfoPages').then((m) => ({ default: m.NotificationsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsAndInfoPages').then((m) => ({ default: m.SettingsPage }))
);

function RouteLoadingFallback() {
  return (
    <div className="space-y-4 py-6">
      <div className="h-8 w-44 rounded-xl bg-[#E2E8F0] dark:bg-[#1F1F1F] animate-pulse" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="h-36 rounded-2xl bg-[#E2E8F0] dark:bg-[#1F1F1F] animate-pulse" />
        <div className="h-36 rounded-2xl bg-[#E2E8F0] dark:bg-[#1F1F1F] animate-pulse" />
      </div>
    </div>
  );
}

interface NavSnapshot {
  htRoute: AppRoute;
  scholarId: string | null;
  videoId: string | null;
  profileId: string | null;
  conversationId: string | null;
}

const VALID_VIEWS = new Set<AppRoute>([
  'home',
  'scholars',
  'audios',
  'videos',
  'reels',
  'explore',
  'adhkar',
  'bookmarks',
  'downloads',
  'messages',
  'notifications',
  'profile',
  'settings',
  'help',
  'about',
  'privacy',
  'terms',
  'admin',
]);

function getInitialRouteFromQuery(): {
  route: AppRoute;
  scholarId: string | null;
  videoId: string | null;
} {
  if (typeof window === 'undefined') {
    return { route: 'home', scholarId: null, videoId: null };
  }
  const params = new URLSearchParams(window.location.search);
  if (params.get('code') || params.get('error')) {
    return { route: 'home', scholarId: null, videoId: null };
  }
  const vid = params.get('video');
  if (vid) return { route: 'videos', scholarId: null, videoId: vid };
  const sch = params.get('scholar');
  if (sch) return { route: 'scholars', scholarId: sch, videoId: null };
  if (params.get('reel')) return { route: 'reels', scholarId: null, videoId: null };
  const view = params.get('view') as AppRoute | null;
  if (view && VALID_VIEWS.has(view)) {
    return { route: view, scholarId: null, videoId: null };
  }
  return { route: 'home', scholarId: null, videoId: null };
}

function HanyarTsiraApp() {
  const initial = getInitialRouteFromQuery();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [selectedScholarId, setSelectedScholarId] = useState<string | null>(initial.scholarId);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(initial.videoId);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadReelOpen, setUploadReelOpen] = useState(false);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [reelsRefreshKey, setReelsRefreshKey] = useState(0);
  const [adhkarTab, setAdhkarTab] = useState<'tasbih' | 'asma' | 'prayer' | 'quiz'>('tasbih');
  const { isFullPlayerOpen, setIsFullPlayerOpen } = usePlayer();
  const { user, loadingAuth, checkingAdmin } = useAuth();

  useEffect(() => {
    if (!user || loadingAuth || checkingAdmin) return;
    try {
      const pending = sessionStorage.getItem(POST_AUTH_VIEW_KEY) as AppRoute | null;
      if (pending && VALID_VIEWS.has(pending)) {
        sessionStorage.removeItem(POST_AUTH_VIEW_KEY);
        setRoute(pending);
      }
      const pendingAction = sessionStorage.getItem(POST_AUTH_ACTION_KEY);
      if (pendingAction === 'open_upload_reel') {
        sessionStorage.removeItem(POST_AUTH_ACTION_KEY);
        setUploadReelOpen(true);
      } else if (pendingAction === 'open_create_playlist') {
        sessionStorage.removeItem(POST_AUTH_ACTION_KEY);
        setCreatePlaylistOpen(true);
      }
    } catch {
      // Ignore storage error
    }
  }, [user, loadingAuth, checkingAdmin]);

  const historyDepthRef = useRef(0);
  const stateRef = useRef<NavSnapshot>({
    htRoute: initial.route,
    scholarId: initial.scholarId,
    videoId: initial.videoId,
    profileId: null,
    conversationId: null,
  });
  stateRef.current = {
    htRoute: route,
    scholarId: selectedScholarId,
    videoId: selectedVideoId,
    profileId: selectedProfileId,
    conversationId: selectedConversationId,
  };

  const commitNavigation = useCallback((next: NavSnapshot, push = true) => {
    setSelectedScholarId(next.scholarId);
    setSelectedVideoId(next.videoId);
    setSelectedProfileId(next.profileId);
    setSelectedConversationId(next.conversationId);
    setRoute(next.htRoute);
    if (push) {
      historyDepthRef.current += 1;
      window.history.pushState(next, '');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (!window.history.state?.htRoute) {
      window.history.replaceState(stateRef.current, '');
    }

    const onPopState = (e: PopStateEvent) => {
      const snap = e.state as NavSnapshot | null;
      if (snap && snap.htRoute) {
        historyDepthRef.current = Math.max(0, historyDepthRef.current - 1);
        setSelectedScholarId(snap.scholarId ?? null);
        setSelectedVideoId(snap.videoId ?? null);
        setSelectedProfileId(snap.profileId ?? null);
        setSelectedConversationId(snap.conversationId ?? null);
        setRoute(snap.htRoute);
      } else {
        setSelectedScholarId(null);
        setSelectedVideoId(null);
        setSelectedProfileId(null);
        setRoute('home');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!isNativeMobileApp()) return;
    const listenerPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (uploadReelOpen) {
        setUploadReelOpen(false);
        return;
      }
      if (createPlaylistOpen) {
        setCreatePlaylistOpen(false);
        return;
      }
      if (isFullPlayerOpen) {
        setIsFullPlayerOpen(false);
        return;
      }
      if (historyDepthRef.current > 0 || canGoBack) {
        window.history.back();
        return;
      }
      if (stateRef.current.htRoute !== 'home') {
        commitNavigation(
          {
            htRoute: 'home',
            scholarId: null,
            videoId: null,
            profileId: null,
            conversationId: null,
          },
          false
        );
        return;
      }
      void CapApp.exitApp();
    });
    return () => {
      void listenerPromise.then((h) => h.remove());
    };
  }, [uploadReelOpen, createPlaylistOpen, isFullPlayerOpen, setIsFullPlayerOpen, commitNavigation]);

  const navigate = (next: AppRoute) => {
    commitNavigation({
      htRoute: next,
      scholarId: next === 'scholars' ? selectedScholarId : null,
      videoId: next === 'videos' ? selectedVideoId : null,
      profileId: next === 'profile' ? selectedProfileId : null,
      conversationId: selectedConversationId,
    });
  };

  const openScholar = (scholarId: string) => {
    commitNavigation({
      htRoute: 'scholars',
      scholarId,
      videoId: null,
      profileId: null,
      conversationId: selectedConversationId,
    });
  };

  const openVideo = (videoId: string | null) => {
    commitNavigation({
      htRoute: 'videos',
      scholarId: null,
      videoId,
      profileId: null,
      conversationId: selectedConversationId,
    });
  };

  const openProfile = (userId: string) => {
    commitNavigation({
      htRoute: 'profile',
      scholarId: null,
      videoId: null,
      profileId: userId,
      conversationId: selectedConversationId,
    });
  };

  const openConversation = (conversationId: string) => {
    commitNavigation({
      htRoute: 'messages',
      scholarId: null,
      videoId: null,
      profileId: null,
      conversationId,
    });
  };

  const handleGlobalSearch = (q: string) => {
    setSearchQuery(q);
    commitNavigation({
      htRoute: 'explore',
      scholarId: null,
      videoId: null,
      profileId: null,
      conversationId: selectedConversationId,
    });
  };

  return (
    <Layout
      route={route}
      onNavigate={navigate}
      onOpenUploadReel={() => setUploadReelOpen(true)}
      onOpenCreatePlaylist={() => setCreatePlaylistOpen(true)}
      onOpenAdhkarTab={(tab) => {
        setAdhkarTab(tab);
        navigate('adhkar');
      }}
      onSelectScholar={openScholar}
    >
      <Suspense fallback={<RouteLoadingFallback />}>
        {route === 'home' && (
          <HomePage
            onNavigate={navigate}
            onOpenAdhkarTab={(tab) => {
              setAdhkarTab(tab);
              navigate('adhkar');
            }}
            onSelectScholar={openScholar}
            onSelectVideo={openVideo}
            onGlobalSearch={handleGlobalSearch}
          />
        )}

        {route === 'scholars' && (
          <ScholarsPage
            selectedScholarId={selectedScholarId}
            onSelectScholar={(id) => setSelectedScholarId(id)}
            onSelectVideo={openVideo}
          />
        )}

        {route === 'audios' && (
          <MediaLibraryPage
            mode="audios"
            selectedVideoId={null}
            onSelectVideo={openVideo}
            onSelectScholar={openScholar}
          />
        )}

        {route === 'videos' && (
          <MediaLibraryPage
            mode="videos"
            selectedVideoId={selectedVideoId}
            onSelectVideo={(id) => setSelectedVideoId(id)}
            onSelectScholar={openScholar}
          />
        )}

        {route === 'reels' && (
          <ReelsPage
            key={reelsRefreshKey}
            onSelectProfile={openProfile}
            onOpenUploadReel={() => setUploadReelOpen(true)}
          />
        )}

        {route === 'explore' && (
          <ExplorePage
            initialQuery={searchQuery}
            onNavigate={navigate}
            onSelectScholar={openScholar}
            onSelectVideo={openVideo}
            onSelectProfile={openProfile}
          />
        )}

        {route === 'adhkar' && (
          <AdhkarPage activeMode={adhkarTab} onModeChange={setAdhkarTab} />
        )}

        {route === 'messages' && (
          <MessagesPage initialConversationId={selectedConversationId} />
        )}

        {route === 'notifications' && <NotificationsPage />}

        {route === 'profile' && (
          <ProfilePage
            viewedUserId={selectedProfileId}
            onNavigate={navigate}
            onOpenConversation={openConversation}
            onSelectProfile={openProfile}
            onSelectScholar={openScholar}
          />
        )}

        {route === 'bookmarks' && (
          <BookmarksAndDownloadsPage mode="bookmarks" onSelectVideo={openVideo} />
        )}

        {route === 'downloads' && (
          <BookmarksAndDownloadsPage mode="downloads" onSelectVideo={openVideo} />
        )}

        {route === 'settings' && <SettingsPage onNavigate={navigate} />}
        {route === 'help' && <HelpAndAboutPages mode="help" />}
        {route === 'about' && <HelpAndAboutPages mode="about" />}
        {route === 'privacy' && <HelpAndAboutPages mode="privacy" />}
        {route === 'terms' && <HelpAndAboutPages mode="terms" />}
        {route === 'admin' && <AdminPage />}
      </Suspense>

      {uploadReelOpen && (
        <UploadReelModal
          onClose={() => setUploadReelOpen(false)}
          onUploaded={() => {
            setReelsRefreshKey((k) => k + 1);
            setRoute('reels');
          }}
        />
      )}

      {createPlaylistOpen && (
        <QuickPlaylistModal
          onClose={() => setCreatePlaylistOpen(false)}
          onCreated={(mediaType) => {
            navigate(mediaType === 'video' ? 'videos' : 'audios');
          }}
        />
      )}
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PlayerProvider>
        <HanyarTsiraApp />
      </PlayerProvider>
    </AuthProvider>
  );
}
