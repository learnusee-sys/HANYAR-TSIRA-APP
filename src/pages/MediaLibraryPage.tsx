import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  Check,
  Download,
  Heart,
  ListMusic,
  NotebookPen,
  Play,
  Plus,
  Search,
  Send,
  Share2,
  Volume2,
} from 'lucide-react';
import { AddToPlaylistModal, CustomVideoPlayer } from '../components/MediaPlayers';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { nativeShare, triggerHaptic } from '../lib/native';
import { formatCompactCount, formatDuration, supabase } from '../lib/supabase';
import type { AudioItem, Category, Playlist, VideoItem } from '../types/database';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;

interface MediaCommentRow {
  id: string;
  user_id: string;
  content: string;
  created_at: string;
  author?: { full_name: string | null; username: string | null; avatar_url: string | null } | null;
}

export function MediaLibraryPage({
  mode,
  selectedVideoId,
  onSelectVideo,
  onSelectScholar,
}: {
  mode: 'audios' | 'videos';
  selectedVideoId: string | null;
  onSelectVideo: (id: string | null) => void;
  onSelectScholar: (scholarId: string) => void;
}) {
  const { lang, t, user, requireAuth } = useAuth();
  const { playAudio, currentAudio, isPlaying } = usePlayer();

  const [tab, setTab] = useState<'all' | 'featured' | 'playlists' | 'recent' | 'favorites'>('all');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [categories, setCategories] = useState<Category[]>([]);
  const [audios, setAudios] = useState<AudioItem[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [playlistAudios, setPlaylistAudios] = useState<AudioItem[]>([]);
  const [playlistVideos, setPlaylistVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [playlistTarget, setPlaylistTarget] = useState<{ type: 'audio' | 'video'; id: string } | null>(
    null
  );

  // Video Detail state
  const [videoDetail, setVideoDetail] = useState<VideoItem | null>(null);
  const [videoComments, setVideoComments] = useState<MediaCommentRow[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isVideoFav, setIsVideoFav] = useState(false);
  const [isVideoBookmarked, setIsVideoBookmarked] = useState(false);
  const [isScholarFollowed, setIsScholarFollowed] = useState(false);
  const [videoNote, setVideoNote] = useState('');
  const [copiedShare, setCopiedShare] = useState(false);
  const [copiedAudioId, setCopiedAudioId] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .then(({ data }) => {
        setCategories((data as Category[]) || []);
      });
  }, []);

  useEffect(() => {
    if (selectedVideoId) return;
    let active = true;
    async function load() {
      setLoading(true);
      setSelectedPlaylist(null);

      if (tab === 'playlists') {
        const { data } = await supabase
          .from('playlists')
          .select('*')
          .or(`is_public.eq.true${user ? `,owner_id.eq.${user.id}` : ''}`)
          .in('media_type', [mode === 'audios' ? 'audio' : 'video', 'mixed'])
          .order('is_featured', { ascending: false })
          .order('created_at', { ascending: false });
        if (active) {
          setPlaylists((data as Playlist[]) || []);
          setLoading(false);
        }
        return;
      }

      if ((tab === 'recent' || tab === 'favorites') && !user) {
        if (active) {
          setAudios([]);
          setVideos([]);
          setLoading(false);
        }
        return;
      }

      if (mode === 'audios') {
        if (tab === 'recent' && user) {
          const { data } = await supabase
            .from('recently_played')
            .select('audio:audios(*, scholar:scholars(*))')
            .eq('user_id', user.id)
            .eq('media_type', 'audio')
            .not('audio_id', 'is', null)
            .order('last_played_at', { ascending: false })
            .limit(40);
          if (active) {
            const list = ((data || []) as unknown as { audio: AudioItem | null }[])
              .map((r) => r.audio)
              .filter(Boolean) as AudioItem[];
            setAudios(list);
            setLoading(false);
          }
          return;
        }
        if (tab === 'favorites' && user) {
          const { data } = await supabase
            .from('media_favorites')
            .select('audio:audios(*, scholar:scholars(*))')
            .eq('user_id', user.id)
            .eq('media_type', 'audio')
            .not('audio_id', 'is', null)
            .order('created_at', { ascending: false });
          if (active) {
            const list = ((data || []) as unknown as { audio: AudioItem | null }[])
              .map((r) => r.audio)
              .filter(Boolean) as AudioItem[];
            setAudios(list);
            setLoading(false);
          }
          return;
        }

        let q = supabase.from('audios').select('*, scholar:scholars(*)').eq('is_published', true);
        if (tab === 'featured') q = q.eq('is_featured', true);
        if (categoryId !== 'all') q = q.eq('category_id', categoryId);
        if (search.trim()) q = q.ilike('title', `%${search.trim()}%`);
        const { data } = await q.order('published_at', { ascending: false }).limit(60);
        if (active) {
          setAudios((data as AudioItem[]) || []);
          setLoading(false);
        }
      } else {
        if (tab === 'recent' && user) {
          const { data } = await supabase
            .from('recently_played')
            .select('video:videos(*, scholar:scholars(*))')
            .eq('user_id', user.id)
            .eq('media_type', 'video')
            .not('video_id', 'is', null)
            .order('last_played_at', { ascending: false })
            .limit(40);
          if (active) {
            const list = ((data || []) as unknown as { video: VideoItem | null }[])
              .map((r) => r.video)
              .filter(Boolean) as VideoItem[];
            setVideos(list);
            setLoading(false);
          }
          return;
        }
        if (tab === 'favorites' && user) {
          const { data } = await supabase
            .from('media_favorites')
            .select('video:videos(*, scholar:scholars(*))')
            .eq('user_id', user.id)
            .eq('media_type', 'video')
            .not('video_id', 'is', null)
            .order('created_at', { ascending: false });
          if (active) {
            const list = ((data || []) as unknown as { video: VideoItem | null }[])
              .map((r) => r.video)
              .filter(Boolean) as VideoItem[];
            setVideos(list);
            setLoading(false);
          }
          return;
        }

        let q = supabase.from('videos').select('*, scholar:scholars(*)').eq('is_published', true);
        if (tab === 'featured') q = q.eq('is_featured', true);
        if (categoryId !== 'all') q = q.eq('category_id', categoryId);
        if (search.trim()) q = q.ilike('title', `%${search.trim()}%`);
        const { data } = await q.order('published_at', { ascending: false }).limit(60);
        if (active) {
          setVideos((data as VideoItem[]) || []);
          setLoading(false);
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [mode, tab, search, categoryId, user, selectedVideoId]);

  useEffect(() => {
    if (!selectedVideoId) {
      setVideoDetail(null);
      setVideoNote('');
      return;
    }
    setVideoNote(localStorage.getItem(`ht_notes_video_${selectedVideoId}`) || '');
    let active = true;
    async function loadVideoDetail() {
      const [vidRes, comRes] = await Promise.all([
        supabase
          .from('videos')
          .select('*, scholar:scholars(*)')
          .eq('id', selectedVideoId)
          .maybeSingle(),
        supabase
          .from('media_comments')
          .select('id, user_id, content, created_at, author:profiles(full_name, username, avatar_url)')
          .eq('video_id', selectedVideoId)
          .order('created_at', { ascending: false }),
      ]);
      if (!active) return;
      const vid = (vidRes.data as VideoItem) || null;
      setVideoDetail(vid);
      setVideoComments((comRes.data as unknown as MediaCommentRow[]) || []);

      if (vid) {
        void supabase.rpc('increment_media_counter', {
          p_entity_type: 'video',
          p_entity_id: vid.id,
        });
        if (user) {
          void supabase.from('recently_played').upsert(
            {
              user_id: user.id,
              media_type: 'video',
              video_id: vid.id,
              duration_seconds: vid.duration_seconds || 0,
              last_played_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,video_id' }
          );

          const [fav, bm, fol] = await Promise.all([
            supabase
              .from('media_favorites')
              .select('id')
              .eq('user_id', user.id)
              .eq('video_id', vid.id)
              .maybeSingle(),
            supabase
              .from('bookmarks')
              .select('id')
              .eq('user_id', user.id)
              .eq('video_id', vid.id)
              .maybeSingle(),
            vid.scholar_id
              ? supabase
                  .from('scholar_followers')
                  .select('id')
                  .eq('user_id', user.id)
                  .eq('scholar_id', vid.scholar_id)
                  .maybeSingle()
              : Promise.resolve({ data: null }),
          ]);
          if (active) {
            setIsVideoFav(Boolean(fav.data));
            setIsVideoBookmarked(Boolean(bm.data));
            setIsScholarFollowed(Boolean(fol.data));
          }
        }
      }
    }
    void loadVideoDetail();
    return () => {
      active = false;
    };
  }, [selectedVideoId, user]);

  const openPlaylist = async (pl: Playlist) => {
    setSelectedPlaylist(pl);
    const { data } = await supabase
      .from('playlist_items')
      .select('audio:audios(*, scholar:scholars(*)), video:videos(*, scholar:scholars(*))')
      .eq('playlist_id', pl.id)
      .order('position', { ascending: true });
    const rows = (data || []) as unknown as {
      audio: AudioItem | null;
      video: VideoItem | null;
    }[];
    setPlaylistAudios(rows.map((r) => r.audio).filter(Boolean) as AudioItem[]);
    setPlaylistVideos(rows.map((r) => r.video).filter(Boolean) as VideoItem[]);
  };

  const toggleVideoFav = async () => {
    if (!videoDetail || !requireAuth() || !user) return;
    if (isVideoFav) {
      await supabase.from('media_favorites').delete().eq('user_id', user.id).eq('video_id', videoDetail.id);
      setIsVideoFav(false);
      setVideoDetail((v) => (v ? { ...v, likes_count: Math.max(0, v.likes_count - 1) } : v));
    } else {
      await supabase
        .from('media_favorites')
        .insert({ user_id: user.id, media_type: 'video', video_id: videoDetail.id });
      setIsVideoFav(true);
      setVideoDetail((v) => (v ? { ...v, likes_count: v.likes_count + 1 } : v));
    }
  };

  const toggleVideoBookmark = async () => {
    if (!videoDetail || !requireAuth() || !user) return;
    if (isVideoBookmarked) {
      await supabase.from('bookmarks').delete().eq('user_id', user.id).eq('video_id', videoDetail.id);
      setIsVideoBookmarked(false);
    } else {
      await supabase
        .from('bookmarks')
        .insert({ user_id: user.id, item_type: 'video', video_id: videoDetail.id });
      setIsVideoBookmarked(true);
    }
  };

  const toggleScholarFollow = async () => {
    if (!videoDetail?.scholar_id || !requireAuth() || !user) return;
    if (isScholarFollowed) {
      await supabase
        .from('scholar_followers')
        .delete()
        .eq('user_id', user.id)
        .eq('scholar_id', videoDetail.scholar_id);
      setIsScholarFollowed(false);
    } else {
      await supabase
        .from('scholar_followers')
        .insert({ user_id: user.id, scholar_id: videoDetail.scholar_id });
      setIsScholarFollowed(true);
    }
  };

  const handleShareVideo = async () => {
    if (!videoDetail) return;
    void triggerHaptic('light');
    const baseUrl = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}?view=videos&video=${encodeURIComponent(videoDetail.id)}`;
    const text = `${videoDetail.title}${videoDetail.scholar?.full_name ? ` — ${videoDetail.scholar.full_name}` : ''}`;
    const result = await nativeShare({ title: videoDetail.title, text, url: baseUrl });
    if (result === 'copied') {
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 1800);
    }
  };

  const handleShareAudio = async (audio: AudioItem) => {
    void triggerHaptic('light');
    const baseUrl = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}?view=audios`;
    const text = `${audio.title}${audio.scholar?.full_name ? ` — ${audio.scholar.full_name}` : ''}`;
    const result = await nativeShare({ title: audio.title, text, url: baseUrl });
    if (result === 'copied') {
      setCopiedAudioId(audio.id);
      window.setTimeout(() => setCopiedAudioId(null), 1800);
    }
  };

  const postVideoComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!videoDetail || !newComment.trim() || !requireAuth() || !user) return;
    const { data } = await supabase
      .from('media_comments')
      .insert({
        media_type: 'video',
        video_id: videoDetail.id,
        user_id: user.id,
        content: newComment.trim(),
      })
      .select('id, user_id, content, created_at, author:profiles(full_name, username, avatar_url)')
      .single();
    if (data) {
      setVideoComments((prev) => [data as unknown as MediaCommentRow, ...prev]);
      setNewComment('');
    }
  };

  // Video Detail Player Screen
  if (mode === 'videos' && selectedVideoId && videoDetail) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onSelectVideo(null)}
          className="inline-flex items-center gap-2 text-xs font-semibold text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{t.media.videosTitle}</span>
        </button>

        <CustomVideoPlayer
          src={videoDetail.video_url}
          poster={videoDetail.thumbnail_url}
          resolution={videoDetail.resolution}
        />

        <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-5 space-y-4 shadow-sm">
          <div className="space-y-1">
            <h1 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FFFFFF] break-words">
              {videoDetail.title}
            </h1>
            <p className="text-xs text-[#475569] dark:text-[#BDBDBD] tabular-nums">
              {formatCompactCount(videoDetail.views_count)} views ·{' '}
              {formatDuration(videoDetail.duration_seconds)}
            </p>
          </div>

          {videoDetail.scholar && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0] dark:border-[#333333]">
              <button
                type="button"
                onClick={() => onSelectScholar(videoDetail.scholar!.id)}
                className="flex items-center gap-3 text-start cursor-pointer"
              >
                <img
                  src={videoDetail.scholar.profile_image_url || LOGO_SRC}
                  alt={videoDetail.scholar.full_name}
                  className="h-11 w-11 rounded-full object-cover bg-[#EFF6FF] dark:bg-[#0B0B0B]"
                />
                <div>
                  <p className="flex items-center gap-1 text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    <span>{videoDetail.scholar.full_name}</span>
                    {videoDetail.scholar.is_verified && (
                      <BadgeCheck className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
                    )}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD] tabular-nums">
                    {formatCompactCount(videoDetail.scholar.followers_count)} {t.scholars.followers}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void toggleScholarFollow()}
                className={`rounded-xl px-5 py-2 text-xs font-bold cursor-pointer ${
                  isScholarFollowed
                    ? 'border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] text-[#1D4ED8] dark:text-[#FFFFFF]'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B]'
                }`}
              >
                {isScholarFollowed ? t.scholars.following : t.scholars.follow}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E2E8F0] dark:border-[#333333]">
            <button
              type="button"
              onClick={() => void toggleVideoFav()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                isVideoFav
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:border-[#FFA500] dark:bg-[#FFA500]/15 dark:text-[#FFA500]'
                  : 'border-[#DBEAFE] dark:border-[#333333] text-[#475569] dark:text-[#BDBDBD]'
              }`}
            >
              <Heart
                className={`h-4 w-4 ${isVideoFav ? 'fill-[#2563EB] dark:fill-[#FFA500]' : ''}`}
              />
              <span className="tabular-nums">{formatCompactCount(videoDetail.likes_count)}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleVideoBookmark()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                isVideoBookmarked
                  ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:border-[#FFA500] dark:bg-[#FFA500]/15 dark:text-[#FFA500]'
                  : 'border-[#DBEAFE] dark:border-[#333333] text-[#475569] dark:text-[#BDBDBD]'
              }`}
            >
              <Bookmark
                className={`h-4 w-4 ${
                  isVideoBookmarked ? 'fill-[#2563EB] dark:fill-[#FFA500]' : ''
                }`}
              />
              <span>{isVideoBookmarked ? t.media.bookmarked : t.media.bookmark}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (requireAuth()) setPlaylistTarget({ type: 'video', id: videoDetail.id });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBEAFE] dark:border-[#333333] px-3.5 py-2 text-xs font-semibold text-[#475569] dark:text-[#BDBDBD] hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer"
            >
              <Plus className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
              <span>{t.media.addToPlaylist}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareVideo()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBEAFE] dark:border-[#333333] px-3.5 py-2 text-xs font-semibold text-[#475569] dark:text-[#BDBDBD] hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer"
            >
              {copiedShare ? (
                <Check className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
              ) : (
                <Share2 className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
              )}
              <span>{copiedShare ? t.media.linkCopied : t.media.share}</span>
            </button>
          </div>

          {videoDetail.description && (
            <p className="text-sm text-[#475569] dark:text-[#BDBDBD] whitespace-pre-line">
              {videoDetail.description}
            </p>
          )}
        </div>

        {/* Personal Lecture Study Notes (Offline LocalStorage) */}
        <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              <NotebookPen className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
              <span>{t.media.studyNotes}</span>
            </span>
            <span className="text-[11px] text-[#475569] dark:text-[#BDBDBD]">
              {t.media.notesSaved}
            </span>
          </div>
          <textarea
            rows={3}
            value={videoNote}
            onChange={(e) => {
              const val = e.target.value;
              setVideoNote(val);
              localStorage.setItem(`ht_notes_video_${videoDetail.id}`, val);
            }}
            placeholder={t.media.studyNotesPlaceholder}
            className="w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
          />
        </div>

        {/* Comments */}
        <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-5 space-y-4 shadow-sm">
          <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
            {t.media.comments} ({videoComments.length})
          </h2>
          <form onSubmit={postVideoComment} className="flex items-center gap-2 min-w-0">
            <input
              type="text"
              size={1}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder={t.media.writeComment}
              className="w-0 min-w-0 flex-1 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-3.5 sm:px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{t.media.post}</span>
            </button>
          </form>

          <div className="space-y-3">
            {videoComments.map((c) => (
              <div key={c.id} className="flex gap-3 text-sm min-w-0">
                <img
                  src={c.author?.avatar_url || LOGO_SRC}
                  alt={c.author?.full_name || 'User'}
                  loading="lazy"
                  decoding="async"
                  className="h-8 w-8 rounded-full object-cover bg-[#EFF6FF] dark:bg-[#0B0B0B] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] truncate">
                    {c.author?.full_name || c.author?.username || 'Member'}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD] mt-0.5 break-words">{c.content}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {playlistTarget && (
          <AddToPlaylistModal
            mediaType={playlistTarget.type}
            mediaId={playlistTarget.id}
            onClose={() => setPlaylistTarget(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">
          {mode === 'audios' ? t.media.audiosTitle : t.media.videosTitle}
        </h1>
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto no-scrollbar gap-2 pb-1">
        {(
          [
            { id: 'all', label: t.media.allTab },
            { id: 'featured', label: t.media.featuredTab },
            { id: 'playlists', label: t.media.playlistsTab },
            { id: 'recent', label: t.media.recentlyPlayedTab },
            { id: 'favorites', label: t.media.favoritesTab },
          ] as const
        ).map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => {
              if ((tb.id === 'recent' || tb.id === 'favorites') && !requireAuth()) return;
              void triggerHaptic('light');
              setTab(tb.id);
            }}
            className={`whitespace-nowrap shrink-0 min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold cursor-pointer transition-colors ${
              tab === tb.id
                ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
                : 'bg-[#FFFFFF] dark:bg-[#171717] text-[#475569] dark:text-[#BDBDBD] border border-[#DBEAFE] dark:border-[#333333] hover:border-[#2563EB] dark:hover:border-[#FFA500]'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {/* Search & Category */}
      {tab !== 'playlists' && tab !== 'recent' && tab !== 'favorites' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] min-w-0">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#BDBDBD]" />
            <input
              type="search"
              size={1}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.home.searchPlaceholder}
              className="w-full max-w-full min-w-0 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] py-2.5 ps-10 pe-4 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none shadow-sm"
            />
          </div>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full sm:w-auto max-w-full min-w-0 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none shadow-sm"
          >
            <option value="all">{t.media.allCategories}</option>
            {categories.map((c) => {
              const name =
                (lang === 'ha' ? c.name_ha : lang === 'ar' ? c.name_ar : c.name_en) || c.name_en;
              return (
                <option key={c.id} value={c.id}>
                  {name}
                </option>
              );
            })}
          </select>
        </div>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-[#475569] dark:text-[#BDBDBD]">Loading...</p>
      ) : tab === 'playlists' ? (
        selectedPlaylist ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setSelectedPlaylist(null)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#2563EB] dark:text-[#FFA500] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{t.media.playlistsTab}</span>
            </button>
            <h2 className="font-display text-xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              {selectedPlaylist.title}
            </h2>
            {playlistAudios.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5 shadow-sm"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => playAudio(a, playlistAudios)}
                    className="h-9 w-9 shrink-0 rounded-full bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B] flex items-center justify-center cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                      {a.title}
                    </p>
                    <p className="truncate text-xs text-[#475569] dark:text-[#BDBDBD]">
                      {a.scholar?.full_name || t.brandName}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-mono tabular-nums text-[#475569] dark:text-[#BDBDBD]">
                  {formatDuration(a.duration_seconds)}
                </span>
              </div>
            ))}
            {playlistVideos.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectVideo(v.id)}
                className="w-full flex items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5 text-start hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer shadow-sm"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                  {v.title}
                </span>
                <span className="shrink-0 text-xs font-mono tabular-nums text-[#475569] dark:text-[#BDBDBD]">
                  {formatDuration(v.duration_seconds)}
                </span>
              </button>
            ))}
          </div>
        ) : playlists.length === 0 ? (
          <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">No playlists available yet.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => void openPlaylist(pl)}
                className="flex items-center gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 text-start hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer shadow-sm"
              >
                <ListMusic className="h-6 w-6 text-[#2563EB] dark:text-[#FFA500] shrink-0" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    {pl.title}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD] tabular-nums">
                    {pl.items_count} items
                  </p>
                </div>
              </button>
            ))}
          </div>
        )
      ) : mode === 'audios' ? (
        audios.length === 0 ? (
          <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-10 text-center shadow-sm">
            <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.media.noAudios}</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {audios.map((audio) => {
              const active = currentAudio?.id === audio.id && isPlaying;
              return (
                <div
                  key={audio.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5 shadow-sm"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => playAudio(audio, audios)}
                      aria-label={t.media.play}
                      className="h-11 w-11 shrink-0 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] flex items-center justify-center cursor-pointer"
                    >
                      {active ? (
                        <Volume2 className="h-5 w-5" />
                      ) : (
                        <Play className="h-5 w-5 fill-current ms-0.5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => playAudio(audio, audios)}
                        className="block w-full truncate text-start text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
                      >
                        {audio.title}
                      </button>
                      <p className="truncate text-xs text-[#475569] dark:text-[#BDBDBD]">
                        {audio.scholar?.full_name || t.brandName} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatDuration(audio.duration_seconds)}
                        </span>{' '}
                        · {formatCompactCount(audio.plays_count)} plays
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleShareAudio(audio)}
                      title={t.media.share}
                      aria-label={t.media.share}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#DBEAFE] dark:border-[#333333] text-[#475569] dark:text-[#BDBDBD] hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:border-[#FFA500] dark:hover:text-[#FFA500] cursor-pointer"
                    >
                      {copiedAudioId === audio.id ? (
                        <Check className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
                      ) : (
                        <Share2 className="h-4 w-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (requireAuth()) setPlaylistTarget({ type: 'audio', id: audio.id });
                      }}
                      title={t.media.addToPlaylist}
                      aria-label={t.media.addToPlaylist}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#DBEAFE] dark:border-[#333333] text-[#475569] dark:text-[#BDBDBD] hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:border-[#FFA500] dark:hover:text-[#FFA500] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                    {audio.is_downloadable && (
                      <a
                        href={audio.audio_url}
                        download
                        target="_blank"
                        rel="noreferrer"
                        title={t.media.download}
                        aria-label={t.media.download}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#DBEAFE] dark:border-[#333333] text-[#475569] dark:text-[#BDBDBD] hover:border-[#2563EB] hover:text-[#2563EB] dark:hover:border-[#FFA500] dark:hover:text-[#FFA500]"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : videos.length === 0 ? (
        <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-10 text-center shadow-sm">
          <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.media.noVideos}</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {videos.map((vid) => (
            <button
              key={vid.id}
              type="button"
              onClick={() => onSelectVideo(vid.id)}
              className="group overflow-hidden rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-start hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer shadow-sm"
            >
              <div className="relative aspect-video bg-[#0F172A] dark:bg-[#0B0B0B] overflow-hidden">
                <img
                  src={vid.thumbnail_url || vid.scholar?.profile_image_url || LOGO_SRC}
                  alt={vid.title}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
                />
                <span className="absolute bottom-2 end-2 rounded bg-[#0F172A]/85 dark:bg-[#0B0B0B]/85 px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-[#FFFFFF]">
                  {formatDuration(vid.duration_seconds)}
                </span>
              </div>
              <div className="p-3.5 space-y-1">
                <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF] line-clamp-2">
                  {vid.title}
                </h2>
                <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
                  {vid.scholar?.full_name || t.brandName} ·{' '}
                  <span className="tabular-nums">{formatCompactCount(vid.views_count)} views</span>
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {playlistTarget && (
        <AddToPlaylistModal
          mediaType={playlistTarget.type}
          mediaId={playlistTarget.id}
          onClose={() => setPlaylistTarget(null)}
        />
      )}
    </div>
  );
}
