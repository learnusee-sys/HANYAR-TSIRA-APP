import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  ExternalLink,
  Headphones,
  Play,
  PlaySquare,
  Search,
  Share2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { nativeShare, triggerHaptic } from '../lib/native';
import { formatCompactCount, formatDuration, isSafeHttpUrl, supabase } from '../lib/supabase';
import type { AudioItem, ReelItem, Scholar, ScholarProfile, VideoItem } from '../types/database';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;
const PAGE_SIZE = 12;

export function ScholarsPage({
  selectedScholarId,
  onSelectScholar,
  onSelectVideo,
}: {
  selectedScholarId: string | null;
  onSelectScholar: (id: string | null) => void;
  onSelectVideo: (videoId: string) => void;
}) {
  const { lang, t, user, requireAuth } = useAuth();
  const { playAudio } = usePlayer();

  const [scholars, setScholars] = useState<Scholar[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'featured' | 'followers' | 'name'>('featured');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [hasMore, setHasMore] = useState(false);

  // Detail state
  const [detailScholar, setDetailScholar] = useState<Scholar | null>(null);
  const [detailProfile, setDetailProfile] = useState<ScholarProfile | null>(null);
  const [detailAudios, setDetailAudios] = useState<AudioItem[]>([]);
  const [detailVideos, setDetailVideos] = useState<VideoItem[]>([]);
  const [detailReels, setDetailReels] = useState<ReelItem[]>([]);
  const [isFollowing, setIsFollowing] = useState(false);
  const [detailTab, setDetailTab] = useState<'bio' | 'audios' | 'videos' | 'reels'>('audios');
  const [detailLoading, setDetailLoading] = useState(false);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [copiedScholarShare, setCopiedScholarShare] = useState(false);

  useEffect(() => {
    if (selectedScholarId) return;
    let active = true;
    async function loadList() {
      setLoading(true);
      let query = supabase.from('scholars').select('*').eq('is_published', true);

      if (search.trim()) {
        const term = `%${search.trim()}%`;
        query = query.or(`full_name.ilike.${term},country.ilike.${term}`);
      }
      if (languageFilter !== 'all') {
        query = query.contains('languages', [languageFilter]);
      }

      if (sortBy === 'featured') {
        query = query
          .order('is_featured', { ascending: false })
          .order('followers_count', { ascending: false });
      } else if (sortBy === 'followers') {
        query = query.order('followers_count', { ascending: false });
      } else {
        query = query.order('full_name', { ascending: true });
      }

      const { data } = await query.range(0, limit);
      if (!active) return;
      const rows = (data as Scholar[]) || [];
      setHasMore(rows.length > limit);
      setScholars(rows.slice(0, limit));
      setLoading(false);
    }
    void loadList();
    return () => {
      active = false;
    };
  }, [selectedScholarId, search, languageFilter, sortBy, limit]);

  useEffect(() => {
    if (!selectedScholarId) {
      setDetailScholar(null);
      return;
    }
    let active = true;
    async function loadDetail() {
      setDetailLoading(true);
      const [scRes, spRes, auRes, vidRes, reelRes, followRes] = await Promise.all([
        supabase.from('scholars').select('*').eq('id', selectedScholarId).maybeSingle(),
        supabase.from('scholar_profiles').select('*').eq('scholar_id', selectedScholarId).maybeSingle(),
        supabase
          .from('audios')
          .select('*, scholar:scholars(*)')
          .eq('scholar_id', selectedScholarId)
          .eq('is_published', true)
          .order('published_at', { ascending: false }),
        supabase
          .from('videos')
          .select('*, scholar:scholars(*)')
          .eq('scholar_id', selectedScholarId)
          .eq('is_published', true)
          .order('published_at', { ascending: false }),
        supabase
          .from('reels')
          .select('*, author:profiles(*)')
          .eq('scholar_id', selectedScholarId)
          .eq('status', 'published')
          .eq('visibility', 'public')
          .order('created_at', { ascending: false }),
        user
          ? supabase
              .from('scholar_followers')
              .select('id')
              .eq('scholar_id', selectedScholarId)
              .eq('user_id', user.id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (!active) return;
      const loadedScholar = (scRes.data as Scholar) || null;
      const loadedAudios = (auRes.data as AudioItem[]) || [];
      const loadedVideos = (vidRes.data as VideoItem[]) || [];
      const loadedReels = (reelRes.data as ReelItem[]) || [];
      setDetailScholar(loadedScholar);
      setDetailProfile((spRes.data as ScholarProfile) || null);
      setDetailAudios(loadedAudios);
      setDetailVideos(loadedVideos);
      setDetailReels(loadedReels);
      setIsFollowing(Boolean(followRes.data));
      setBioExpanded(false);
      if (loadedAudios.length === 0 && loadedVideos.length === 0 && loadedReels.length === 0) {
        setDetailTab('bio');
      } else {
        setDetailTab('audios');
      }
      setDetailLoading(false);
    }
    void loadDetail();
    return () => {
      active = false;
    };
  }, [selectedScholarId, user]);

  const toggleFollowScholar = async () => {
    if (!detailScholar || !requireAuth() || !user) return;
    if (isFollowing) {
      await supabase
        .from('scholar_followers')
        .delete()
        .eq('scholar_id', detailScholar.id)
        .eq('user_id', user.id);
      setIsFollowing(false);
      setDetailScholar((prev) =>
        prev ? { ...prev, followers_count: Math.max(0, prev.followers_count - 1) } : prev
      );
    } else {
      await supabase.from('scholar_followers').insert({
        scholar_id: detailScholar.id,
        user_id: user.id,
      });
      setIsFollowing(true);
      setDetailScholar((prev) =>
        prev ? { ...prev, followers_count: prev.followers_count + 1 } : prev
      );
    }
  };

  if (selectedScholarId) {
    if (detailLoading) {
      return (
        <p className="py-12 text-center text-sm text-[#475569] dark:text-[#BDBDBD]">
          Loading scholar...
        </p>
      );
    }
    if (!detailScholar) {
      return (
        <div className="py-12 text-center space-y-4">
          <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.scholars.noScholars}</p>
          <button
            type="button"
            onClick={() => onSelectScholar(null)}
            className="rounded-xl bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B] px-4 py-2 text-xs font-bold cursor-pointer"
          >
            {t.scholars.backToScholars}
          </button>
        </div>
      );
    }

    const localizedBio =
      (lang === 'ha'
        ? detailScholar.biography_ha
        : lang === 'ar'
          ? detailScholar.biography_ar
          : detailScholar.biography) ||
      detailScholar.biography ||
      detailScholar.biography_ha ||
      detailScholar.short_description;

    const localizedQuote = detailProfile
      ? (lang === 'ha'
          ? detailProfile.featured_quote_ha
          : lang === 'ar'
            ? detailProfile.featured_quote_ar
            : detailProfile.featured_quote) || detailProfile.featured_quote
      : null;

    const handleShareScholar = async () => {
      void triggerHaptic('light');
      const baseUrl = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}?scholar=${encodeURIComponent(detailScholar.id)}`;
      const fullTitle = `${detailScholar.title_prefix ? `${detailScholar.title_prefix} ` : ''}${detailScholar.full_name}`;
      const res = await nativeShare({
        title: fullTitle,
        text: localizedBio ? `${fullTitle} — ${localizedBio.slice(0, 120)}` : fullTitle,
        url: baseUrl,
      });
      if (res === 'copied') {
        setCopiedScholarShare(true);
        window.setTimeout(() => setCopiedScholarShare(false), 1800);
      }
    };

    const isLongBio = Boolean(localizedBio && localizedBio.length > 260);
    const previewBioText =
      localizedBio && isLongBio && !bioExpanded
        ? `${localizedBio.slice(0, 260).trim()}...`
        : localizedBio;

    return (
      <div className="space-y-6 min-w-0">
        <button
          type="button"
          onClick={() => onSelectScholar(null)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.scholars.backToScholars}</span>
        </button>

        {/* Scholar Header + Immediate Biography */}
        <div className="overflow-hidden rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] shadow-sm">
          <div className="h-36 sm:h-48 w-full bg-gradient-to-r from-[#1E3A8A] via-[#1D4ED8] to-[#2563EB] dark:from-[#0B0B0B] dark:to-[#171717] relative">
            {detailScholar.banner_image_url && (
              <img
                src={detailScholar.banner_image_url}
                alt={detailScholar.full_name}
                decoding="async"
                className="h-full w-full object-cover opacity-75"
              />
            )}
          </div>
          <div className="px-4 sm:px-6 pb-5 sm:pb-6 space-y-4">
            <div className="-mt-10 sm:-mt-12 flex flex-wrap items-end justify-between gap-3 sm:gap-4">
              <div className="flex items-end gap-3 sm:gap-4 min-w-0 flex-1">
                <img
                  src={detailScholar.profile_image_url || LOGO_SRC}
                  alt={detailScholar.full_name}
                  decoding="async"
                  className="h-20 w-20 sm:h-24 sm:w-24 rounded-2xl border-4 border-[#FFFFFF] dark:border-[#171717] bg-[#EFF6FF] dark:bg-[#0B0B0B] object-cover relative z-10 shadow-md shrink-0"
                />
                <div className="pt-2 min-w-0 flex-1">
                  <h1 className="flex flex-wrap items-center gap-1.5 font-display text-lg sm:text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF] break-words">
                    <span>
                      {detailScholar.title_prefix ? `${detailScholar.title_prefix} ` : ''}
                      {detailScholar.full_name}
                    </span>
                    {detailScholar.is_verified && (
                      <BadgeCheck className="h-5 w-5 shrink-0 text-[#2563EB] dark:text-[#FFA500]" />
                    )}
                  </h1>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD] tabular-nums">
                    {detailScholar.country || 'Islamic Scholar'} ·{' '}
                    {formatCompactCount(detailScholar.followers_count)} {t.scholars.followers} ·{' '}
                    {detailAudios.length} {t.scholars.audios} · {detailVideos.length}{' '}
                    {t.scholars.videos}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleShareScholar()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3.5 py-2.5 text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer"
                >
                  {copiedScholarShare ? (
                    <Check className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
                  ) : (
                    <Share2 className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
                  )}
                  <span>{copiedScholarShare ? t.scholars.linkCopied : t.scholars.shareScholar}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleFollowScholar()}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold cursor-pointer ${
                    isFollowing
                      ? 'border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] text-[#1D4ED8] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500]'
                      : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B]'
                  }`}
                >
                  {isFollowing ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                  <span>{isFollowing ? t.scholars.following : t.scholars.follow}</span>
                </button>
              </div>
            </div>

            {/* Always-Visible Biography Preview on Scholar Profile */}
            {(previewBioText || localizedQuote) && (
              <div className="border-t border-[#E2E8F0] dark:border-[#333333] pt-3.5 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#FFA500]">
                  {t.scholars.biography}
                </p>
                {localizedQuote && (
                  <p className="text-xs italic text-[#1D4ED8] dark:text-[#FFA500]">
                    “{localizedQuote}”
                  </p>
                )}
                {previewBioText && (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#0F172A] dark:text-[#BDBDBD]">
                    {previewBioText}
                  </p>
                )}
                {isLongBio && (
                  <button
                    type="button"
                    onClick={() => setBioExpanded((prev) => !prev)}
                    className="text-xs font-bold text-[#2563EB] dark:text-[#FFA500] hover:underline cursor-pointer"
                  >
                    {bioExpanded ? t.scholars.showLess : t.scholars.readMore}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Scholar Tabs */}
        <div className="flex overflow-x-auto no-scrollbar gap-2 border-b border-[#E2E8F0] dark:border-[#333333] pb-3">
          {(
            [
              { id: 'audios', label: `${t.scholars.audios} (${detailAudios.length})` },
              { id: 'videos', label: `${t.scholars.videos} (${detailVideos.length})` },
              { id: 'reels', label: `${t.scholars.reels} (${detailReels.length})` },
              { id: 'bio', label: t.scholars.biography },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setDetailTab(tab.id)}
              className={`whitespace-nowrap shrink-0 min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
                detailTab === tab.id
                  ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
                  : 'bg-[#FFFFFF] dark:bg-[#171717] text-[#475569] dark:text-[#BDBDBD] border border-[#DBEAFE] dark:border-[#333333] hover:border-[#2563EB] dark:hover:border-[#FFA500]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {detailTab === 'bio' && (
          <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-6 space-y-4 shadow-sm">
            {localizedQuote && (
              <blockquote className="rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] p-4 text-sm italic text-[#1D4ED8] dark:text-[#FFA500]">
                “{localizedQuote}”
              </blockquote>
            )}
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#0F172A] dark:text-[#BDBDBD]">
              {localizedBio || 'No biography available yet.'}
            </p>
            {detailProfile && (
              <div className="grid gap-3 pt-4 border-t border-[#E2E8F0] dark:border-[#333333] sm:grid-cols-2 text-xs text-[#475569] dark:text-[#BDBDBD]">
                {detailProfile.institution && (
                  <p>
                    <strong className="text-[#0F172A] dark:text-[#FFFFFF]">Institution:</strong>{' '}
                    {detailProfile.institution}
                  </p>
                )}
                {detailProfile.specializations?.length > 0 && (
                  <p>
                    <strong className="text-[#0F172A] dark:text-[#FFFFFF]">
                      Specializations:
                    </strong>{' '}
                    {detailProfile.specializations.join(' · ')}
                  </p>
                )}
                {detailProfile.website_url && isSafeHttpUrl(detailProfile.website_url) && (
                  <a
                    href={detailProfile.website_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#FFA500] hover:underline"
                  >
                    <span>Official Website</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {detailTab === 'audios' && (
          <div className="space-y-2.5">
            {detailAudios.length === 0 ? (
              <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.media.noAudios}</p>
            ) : (
              detailAudios.map((audio) => (
                <div
                  key={audio.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3 sm:p-3.5 shadow-sm"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => playAudio(audio, detailAudios)}
                      className="h-10 w-10 shrink-0 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] flex items-center justify-center cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current ms-0.5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                        {audio.title}
                      </p>
                      <p className="truncate text-xs text-[#475569] dark:text-[#BDBDBD] tabular-nums">
                        {formatDuration(audio.duration_seconds)} ·{' '}
                        {formatCompactCount(audio.plays_count)} plays
                      </p>
                    </div>
                  </div>
                  <Headphones className="h-4 w-4 text-[#2563EB] dark:text-[#BDBDBD] shrink-0" />
                </div>
              ))
            )}
          </div>
        )}

        {detailTab === 'videos' && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {detailVideos.length === 0 ? (
              <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.media.noVideos}</p>
            ) : (
              detailVideos.map((vid) => (
                <button
                  key={vid.id}
                  type="button"
                  onClick={() => onSelectVideo(vid.id)}
                  className="overflow-hidden rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-start hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer shadow-sm"
                >
                  <div className="relative aspect-video bg-[#0F172A] dark:bg-[#0B0B0B]">
                    <img
                      src={vid.thumbnail_url || detailScholar.profile_image_url || LOGO_SRC}
                      alt={vid.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-2 end-2 rounded bg-[#0F172A]/85 dark:bg-[#0B0B0B]/85 px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-[#FFFFFF]">
                      {formatDuration(vid.duration_seconds)}
                    </span>
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF] line-clamp-2">
                      {vid.title}
                    </p>
                    <p className="mt-1 text-xs text-[#475569] dark:text-[#BDBDBD] tabular-nums">
                      {formatCompactCount(vid.views_count)} views
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        )}

        {detailTab === 'reels' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {detailReels.length === 0 ? (
              <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.reels.noReels}</p>
            ) : (
              detailReels.map((reel) => (
                <div
                  key={reel.id}
                  className="relative aspect-[9/16] overflow-hidden rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#0F172A] dark:bg-[#0B0B0B]"
                >
                  <video
                    src={reel.video_url}
                    poster={reel.thumbnail_url || undefined}
                    controls
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 min-w-0">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">
          {t.scholars.title}
        </h1>
        <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.scholars.subtitle}</p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto] min-w-0">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#BDBDBD]" />
          <input
            type="search"
            size={1}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.scholars.searchPlaceholder}
            className="w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] py-2.5 ps-10 pe-4 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none shadow-sm"
          />
        </div>

        <select
          value={languageFilter}
          onChange={(e) => setLanguageFilter(e.target.value)}
          className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none shadow-sm"
        >
          <option value="all">{t.scholars.allLanguages}</option>
          <option value="ha">Hausa</option>
          <option value="en">English</option>
          <option value="ar">Arabic</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'featured' | 'followers' | 'name')}
          className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none shadow-sm"
        >
          <option value="featured">{t.scholars.sortFeatured}</option>
          <option value="followers">{t.scholars.sortFollowers}</option>
          <option value="name">{t.scholars.sortName}</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-56 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] animate-pulse"
            />
          ))}
        </div>
      ) : scholars.length === 0 ? (
        <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-10 text-center shadow-sm">
          <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.scholars.noScholars}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {scholars.map((sc) => {
              const cardBio =
                sc.short_description ||
                (lang === 'ha' ? sc.biography_ha : lang === 'ar' ? sc.biography_ar : sc.biography) ||
                sc.biography ||
                sc.biography_ha;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScholar(sc.id)}
                  className="flex flex-col rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 text-start hover:border-[#2563EB] dark:hover:border-[#FFA500] transition-colors cursor-pointer shadow-sm min-w-0"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <img
                      src={sc.profile_image_url || LOGO_SRC}
                      alt={sc.full_name}
                      loading="lazy"
                      decoding="async"
                      className="h-16 w-16 rounded-xl object-cover bg-[#EFF6FF] dark:bg-[#0B0B0B] border border-[#BFDBFE] dark:border-[#333333] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="flex items-center gap-1 text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                        <span className="truncate">
                          {sc.title_prefix ? `${sc.title_prefix} ` : ''}
                          {sc.full_name}
                        </span>
                        {sc.is_verified && (
                          <BadgeCheck className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-[#FFA500]" />
                        )}
                      </h2>
                      <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
                        {sc.country || 'Scholar'}
                      </p>
                    </div>
                  </div>
                  {cardBio && (
                    <p className="mt-3 text-xs text-[#475569] dark:text-[#BDBDBD] line-clamp-2 break-words">
                      {cardBio}
                    </p>
                  )}
                  <div className="mt-auto pt-3 flex items-center gap-3 text-[11px] font-mono tabular-nums text-[#475569] dark:text-[#BDBDBD]">
                    <span className="inline-flex items-center gap-1">
                      <Headphones className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#FFA500]" />
                      {sc.audios_count}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <PlaySquare className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#FFA500]" />
                      {sc.videos_count}
                    </span>
                    <span className="ms-auto">
                      {formatCompactCount(sc.followers_count)} {t.scholars.followers}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setLimit((prev) => prev + PAGE_SIZE)}
                className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-6 py-2.5 text-xs font-bold text-[#2563EB] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer shadow-sm"
              >
                Load More
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
