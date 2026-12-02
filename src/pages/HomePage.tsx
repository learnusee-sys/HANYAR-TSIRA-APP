import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Compass,
  Film,
  Headphones,
  ListMusic,
  Play,
  PlaySquare,
  Search,
  Shield,
  Volume2,
} from 'lucide-react';
import type { AppRoute } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { formatCompactCount, formatDuration, isSafeHttpUrl, supabase } from '../lib/supabase';
import type {
  Announcement,
  AudioItem,
  Category,
  HomepageBanner,
  Playlist,
  ReelItem,
  Scholar,
  VideoItem,
} from '../types/database';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;

export function HomePage({
  onNavigate,
  onSelectScholar,
  onSelectVideo,
  onGlobalSearch,
}: {
  onNavigate: (route: AppRoute) => void;
  onSelectScholar: (scholarId: string) => void;
  onSelectVideo: (videoId: string) => void;
  onGlobalSearch: (query: string) => void;
}) {
  const { lang, t, isAdmin } = useAuth();
  const { playAudio, currentAudio, isPlaying } = usePlayer();

  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [banners, setBanners] = useState<HomepageBanner[]>([]);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [scholars, setScholars] = useState<Scholar[]>([]);
  const [audios, setAudios] = useState<AudioItem[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const [
        bannerRes,
        annRes,
        catRes,
        scholarRes,
        audioRes,
        videoRes,
        reelRes,
        playlistRes,
      ] = await Promise.all([
        supabase
          .from('homepage_banners')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .limit(5),
        supabase
          .from('announcements')
          .select('*')
          .eq('is_active', true)
          .order('is_pinned', { ascending: false })
          .order('starts_at', { ascending: false })
          .limit(3),
        supabase
          .from('categories')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .limit(8),
        supabase
          .from('scholars')
          .select('*')
          .eq('is_published', true)
          .order('is_featured', { ascending: false })
          .order('followers_count', { ascending: false })
          .limit(8),
        supabase
          .from('audios')
          .select('*, scholar:scholars(*)')
          .eq('is_published', true)
          .order('is_featured', { ascending: false })
          .order('published_at', { ascending: false })
          .limit(6),
        supabase
          .from('videos')
          .select('*, scholar:scholars(*)')
          .eq('is_published', true)
          .order('is_featured', { ascending: false })
          .order('published_at', { ascending: false })
          .limit(6),
        supabase
          .from('reels')
          .select('*, author:profiles(*)')
          .eq('status', 'published')
          .eq('visibility', 'public')
          .order('is_featured', { ascending: false })
          .order('likes_count', { ascending: false })
          .limit(6),
        supabase
          .from('playlists')
          .select('*')
          .eq('is_public', true)
          .order('is_featured', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(6),
      ]);

      if (!active) return;
      setBanners((bannerRes.data as HomepageBanner[]) || []);
      setAnnouncements((annRes.data as Announcement[]) || []);
      setCategories((catRes.data as Category[]) || []);
      setScholars((scholarRes.data as Scholar[]) || []);
      setAudios((audioRes.data as AudioItem[]) || []);
      setVideos((videoRes.data as VideoItem[]) || []);
      setReels((reelRes.data as ReelItem[]) || []);
      setPlaylists((playlistRes.data as Playlist[]) || []);
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = window.setInterval(() => {
      setBannerIdx((prev) => (prev + 1) % banners.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [banners.length]);

  const activeBanner = banners[bannerIdx] || null;

  const localizedBannerTitle = activeBanner
    ? (lang === 'ha' ? activeBanner.title_ha : lang === 'ar' ? activeBanner.title_ar : activeBanner.title_en) ||
      activeBanner.title_en
    : t.home.welcomeHeadline;

  const localizedBannerSub = activeBanner
    ? (lang === 'ha'
        ? activeBanner.subtitle_ha
        : lang === 'ar'
          ? activeBanner.subtitle_ar
          : activeBanner.subtitle_en) || activeBanner.subtitle_en
    : t.home.welcomeSub;

  const localizedBannerCta = activeBanner
    ? (lang === 'ha'
        ? activeBanner.cta_label_ha
        : lang === 'ar'
          ? activeBanner.cta_label_ar
          : activeBanner.cta_label_en) ||
      activeBanner.cta_label_en ||
      t.home.watchNow
    : t.home.watchNow;

  const handleBannerAction = () => {
    if (!activeBanner) {
      onNavigate('videos');
      return;
    }
    if (activeBanner.target_type === 'scholar' && activeBanner.target_id) {
      onSelectScholar(activeBanner.target_id);
    } else if (activeBanner.target_type === 'video' && activeBanner.target_id) {
      onSelectVideo(activeBanner.target_id);
    } else if (activeBanner.target_type === 'reel') {
      onNavigate('reels');
    } else if (activeBanner.target_type === 'audio') {
      onNavigate('audios');
    } else if (activeBanner.target_type === 'playlist') {
      onNavigate('explore');
    } else if (activeBanner.cta_url && isSafeHttpUrl(activeBanner.cta_url)) {
      window.location.assign(activeBanner.cta_url);
    } else {
      onNavigate('videos');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    onGlobalSearch(searchTerm.trim());
  };

  const hasAnyLibraryContent =
    scholars.length > 0 || audios.length > 0 || videos.length > 0 || reels.length > 0;

  return (
    <div className="space-y-8">
      {/* Global Search Bar */}
      <form onSubmit={handleSearchSubmit} className="relative">
        <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737373] dark:text-[#BDBDBD]" />
        <input
          type="search"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder={t.home.searchPlaceholder}
          className="w-full rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] py-3 ps-11 pe-24 text-sm text-[#0B0B0B] dark:text-[#FFFFFF] placeholder:text-[#737373] dark:placeholder:text-[#BDBDBD] focus:border-[#FFA500] focus:outline-none"
        />
        <button
          type="submit"
          className="absolute end-2 top-1/2 -translate-y-1/2 rounded-lg bg-[#FFA500] px-4 py-1.5 text-xs font-bold text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer"
        >
          {t.nav.explore}
        </button>
      </form>

      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#171717] text-[#FFFFFF]">
        {activeBanner?.image_url && (
          <img
            src={activeBanner.image_url}
            alt={localizedBannerTitle}
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}
        <div className="relative z-10 grid gap-6 p-6 sm:p-10 lg:grid-cols-[1.35fr_0.65fr] lg:items-center bg-gradient-to-r from-[#0B0B0B]/95 via-[#0B0B0B]/80 to-[#0B0B0B]/40">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#FFA500]">
              {t.brandName} · {t.tagline}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-bold leading-tight text-[#FFFFFF]">
              {localizedBannerTitle}
            </h1>
            {localizedBannerSub && (
              <p className="max-w-xl text-sm sm:text-base text-[#BDBDBD] leading-relaxed">
                {localizedBannerSub}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleBannerAction}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFA500] px-5 py-2.5 text-sm font-bold text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{localizedBannerCta}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('audios')}
                className="inline-flex items-center gap-2 rounded-xl border border-[#333333] bg-[#0B0B0B]/80 px-5 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:border-[#FFA500] cursor-pointer"
              >
                <Headphones className="h-4 w-4 text-[#FFA500]" />
                <span>{t.home.exploreLibrary}</span>
              </button>
            </div>

            {banners.length > 1 && (
              <div className="flex items-center gap-2 pt-2">
                {banners.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-label={`Banner ${i + 1}`}
                    onClick={() => setBannerIdx(i)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      i === bannerIdx ? 'w-7 bg-[#FFA500]' : 'w-2 bg-[#BDBDBD]/40'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="hidden lg:flex justify-center">
            <img
              src={LOGO_SRC}
              alt={t.brandName}
              className="h-44 w-auto object-contain drop-shadow-2xl"
            />
          </div>
        </div>
      </section>

      {/* Quick Navigation Row (Matches Design Reference 4-Tile Strip) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { id: 'audios' as AppRoute, label: t.nav.audios, Icon: Headphones },
          { id: 'videos' as AppRoute, label: t.nav.videos, Icon: PlaySquare },
          { id: 'reels' as AppRoute, label: t.nav.reels, Icon: Film },
          { id: 'explore' as AppRoute, label: t.nav.explore, Icon: Compass },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onNavigate(id)}
            className="flex items-center gap-3 rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 text-start hover:border-[#FFA500] transition-colors cursor-pointer"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B0B0B] text-[#FFA500] border border-[#333333]">
              <Icon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">{label}</p>
              <p className="text-xs text-[#737373] dark:text-[#BDBDBD]">{t.home.seeAll}</p>
            </div>
          </button>
        ))}
      </section>

      {/* Announcements */}
      {announcements.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
            {t.home.announcements}
          </h2>
          <div className="grid gap-3 md:grid-cols-3">
            {announcements.map((ann) => {
              const title =
                (lang === 'ha' ? ann.title_ha : lang === 'ar' ? ann.title_ar : ann.title_en) ||
                ann.title_en;
              const body =
                (lang === 'ha' ? ann.body_ha : lang === 'ar' ? ann.body_ar : ann.body_en) ||
                ann.body_en;
              return (
                <div
                  key={ann.id}
                  className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FFA500]">
                      <Bell className="h-3.5 w-3.5" />
                      <span className="uppercase">{ann.priority}</span>
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">{title}</h3>
                  <p className="text-xs text-[#525252] dark:text-[#BDBDBD] line-clamp-2">{body}</p>
                  {ann.action_url && isSafeHttpUrl(ann.action_url) && (
                    <a
                      href={ann.action_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-[#FFA500] hover:underline"
                    >
                      <span>{t.home.seeAll}</span>
                      <ArrowRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Empty Library State (If Admin hasn't seeded yet) */}
      {!loading && !hasAnyLibraryContent && (
        <section className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-8 text-center space-y-4">
          <img src={LOGO_SRC} alt={t.brandName} className="h-16 w-auto object-contain mx-auto" />
          <h2 className="font-display text-lg font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
            {t.home.noContentTitle}
          </h2>
          <p className="mx-auto max-w-lg text-sm text-[#525252] dark:text-[#BDBDBD]">
            {t.home.noContentDesc}
          </p>
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FFA500] px-5 py-2.5 text-xs font-bold text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer"
            >
              <Shield className="h-4 w-4" />
              <span>{t.nav.admin}</span>
            </button>
          )}
        </section>
      )}

      {/* Featured Scholars */}
      {scholars.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
              {t.home.featuredScholars}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('scholars')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFA500] hover:text-[#F28C00] cursor-pointer"
            >
              <span>{t.home.seeAll}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
            {scholars.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScholar(sc.id)}
                className="group rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3 text-center hover:border-[#FFA500] transition-colors cursor-pointer"
              >
                <div className="relative mx-auto h-20 w-20 overflow-hidden rounded-xl bg-[#0B0B0B] border border-[#333333]">
                  <img
                    src={sc.profile_image_url || LOGO_SRC}
                    alt={sc.full_name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="mt-2.5 flex items-center justify-center gap-1 text-xs font-bold text-[#0B0B0B] dark:text-[#FFFFFF] line-clamp-1">
                  <span className="truncate">
                    {sc.title_prefix ? `${sc.title_prefix} ` : ''}
                    {sc.full_name}
                  </span>
                  {sc.is_verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#FFA500]" />}
                </p>
                <p className="mt-0.5 text-[11px] text-[#737373] dark:text-[#BDBDBD] tabular-nums">
                  {formatCompactCount(sc.followers_count)} {t.scholars.followers}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Featured Audios */}
      {audios.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
              {t.home.featuredAudios}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('audios')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFA500] hover:text-[#F28C00] cursor-pointer"
            >
              <span>{t.home.seeAll}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {audios.map((audio) => {
              const active = currentAudio?.id === audio.id && isPlaying;
              return (
                <div
                  key={audio.id}
                  className="flex items-center gap-3 rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3"
                >
                  <button
                    type="button"
                    onClick={() => playAudio(audio, audios)}
                    aria-label={t.media.play}
                    className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-[#0B0B0B] border border-[#333333] cursor-pointer group"
                  >
                    <img
                      src={audio.cover_image_url || audio.scholar?.profile_image_url || LOGO_SRC}
                      alt={audio.title}
                      className="h-full w-full object-cover opacity-80"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[#FFA500]">
                      {active ? <Volume2 className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current" />}
                    </span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => playAudio(audio, audios)}
                      className="block w-full truncate text-start text-sm font-bold text-[#0B0B0B] dark:text-[#FFFFFF] hover:text-[#FFA500] cursor-pointer"
                    >
                      {audio.title}
                    </button>
                    <p className="truncate text-xs text-[#525252] dark:text-[#BDBDBD]">
                      {audio.scholar?.full_name || t.brandName}
                    </p>
                    <p className="mt-1 text-[11px] font-mono tabular-nums text-[#737373] dark:text-[#BDBDBD]">
                      {formatDuration(audio.duration_seconds)} · {formatCompactCount(audio.plays_count)} plays
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Latest Videos */}
      {videos.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
              {t.home.latestVideos}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('videos')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFA500] hover:text-[#F28C00] cursor-pointer"
            >
              <span>{t.home.seeAll}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((vid) => (
              <button
                key={vid.id}
                type="button"
                onClick={() => onSelectVideo(vid.id)}
                className="group overflow-hidden rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-start hover:border-[#FFA500] transition-colors cursor-pointer"
              >
                <div className="relative aspect-video w-full bg-[#0B0B0B] overflow-hidden">
                  <img
                    src={vid.thumbnail_url || vid.scholar?.profile_image_url || LOGO_SRC}
                    alt={vid.title}
                    className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
                  />
                  <span className="absolute bottom-2 end-2 rounded bg-[#0B0B0B]/85 px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-[#FFFFFF]">
                    {formatDuration(vid.duration_seconds)}
                  </span>
                </div>
                <div className="p-3.5 space-y-1">
                  <h3 className="text-sm font-bold text-[#0B0B0B] dark:text-[#FFFFFF] line-clamp-2">
                    {vid.title}
                  </h3>
                  <p className="text-xs text-[#525252] dark:text-[#BDBDBD]">
                    {vid.scholar?.full_name || t.brandName} ·{' '}
                    <span className="tabular-nums">{formatCompactCount(vid.views_count)} views</span>
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Trending Reels */}
      {reels.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
              {t.home.trendingReels}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('reels')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#FFA500] hover:text-[#F28C00] cursor-pointer"
            >
              <span>{t.home.seeAll}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {reels.map((reel) => (
              <button
                key={reel.id}
                type="button"
                onClick={() => onNavigate('reels')}
                className="relative aspect-[9/16] overflow-hidden rounded-xl border border-[#333333] bg-[#0B0B0B] text-start hover:border-[#FFA500] cursor-pointer group"
              >
                {reel.thumbnail_url ? (
                  <img
                    src={reel.thumbnail_url}
                    alt={reel.caption || 'Reel'}
                    className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                ) : (
                  <video
                    src={reel.video_url}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent p-3 flex flex-col justify-end">
                  <p className="text-xs font-semibold text-[#FFFFFF] line-clamp-2">
                    {reel.caption || reel.audio_title || t.nav.reels}
                  </p>
                  <p className="mt-1 text-[11px] font-mono tabular-nums text-[#FFA500]">
                    {formatCompactCount(reel.likes_count)} likes
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Categories & Playlists */}
      {(categories.length > 0 || playlists.length > 0) && (
        <section className="grid gap-6 lg:grid-cols-2">
          {categories.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
                {t.home.categories}
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {categories.map((cat) => {
                  const name =
                    (lang === 'ha' ? cat.name_ha : lang === 'ar' ? cat.name_ar : cat.name_en) ||
                    cat.name_en;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => onNavigate('explore')}
                      className="rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-4 py-3 text-start text-sm font-semibold text-[#0B0B0B] dark:text-[#FFFFFF] hover:border-[#FFA500] cursor-pointer"
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {playlists.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
                {t.home.playlists}
              </h2>
              <div className="space-y-2.5">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => onNavigate('audios')}
                    className="w-full flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-4 py-3 text-start hover:border-[#FFA500] cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ListMusic className="h-5 w-5 text-[#FFA500] shrink-0" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
                          {pl.title}
                        </p>
                        <p className="text-xs text-[#737373] dark:text-[#BDBDBD] tabular-nums">
                          {pl.items_count} items · {pl.media_type}
                        </p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-[#BDBDBD] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
