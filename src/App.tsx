import { useState } from 'react';
import { type AppRoute, Layout } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { PlayerProvider } from './context/PlayerContext';
import { AdminPage } from './pages/AdminPage';
import { AdhkarPage } from './pages/AdhkarPage';
import { ExplorePage } from './pages/ExplorePage';
import { HomePage } from './pages/HomePage';
import { MediaLibraryPage } from './pages/MediaLibraryPage';
import { MessagesPage } from './pages/MessagesPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReelsPage, UploadReelModal } from './pages/ReelsPage';
import { ScholarsPage } from './pages/ScholarsPage';
import {
  BookmarksAndDownloadsPage,
  HelpAndAboutPages,
  NotificationsPage,
  SettingsPage,
} from './pages/SettingsAndInfoPages';

function HanyarTsiraApp() {
  const [route, setRoute] = useState<AppRoute>('home');
  const [selectedScholarId, setSelectedScholarId] = useState<string | null>(null);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadReelOpen, setUploadReelOpen] = useState(false);
  const [reelsRefreshKey, setReelsRefreshKey] = useState(0);

  const navigate = (next: AppRoute) => {
    if (next !== 'scholars') setSelectedScholarId(null);
    if (next !== 'videos') setSelectedVideoId(null);
    if (next !== 'profile') setSelectedProfileId(null);
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openScholar = (scholarId: string) => {
    setSelectedScholarId(scholarId);
    setRoute('scholars');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openVideo = (videoId: string | null) => {
    setSelectedVideoId(videoId);
    setRoute('videos');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openProfile = (userId: string) => {
    setSelectedProfileId(userId);
    setRoute('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openConversation = (conversationId: string) => {
    setSelectedConversationId(conversationId);
    setRoute('messages');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGlobalSearch = (q: string) => {
    setSearchQuery(q);
    setRoute('explore');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <Layout
      route={route}
      onNavigate={navigate}
      onOpenUploadReel={() => setUploadReelOpen(true)}
    >
      {route === 'home' && (
        <HomePage
          onNavigate={navigate}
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

      {route === 'adhkar' && <AdhkarPage />}

      {route === 'messages' && (
        <MessagesPage initialConversationId={selectedConversationId} />
      )}

      {route === 'notifications' && <NotificationsPage />}

      {route === 'profile' && (
        <ProfilePage
          viewedUserId={selectedProfileId}
          onNavigate={navigate}
          onOpenConversation={openConversation}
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

      {uploadReelOpen && (
        <UploadReelModal
          onClose={() => setUploadReelOpen(false)}
          onUploaded={() => {
            setReelsRefreshKey((k) => k + 1);
            setRoute('reels');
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
