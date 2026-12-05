import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Flag,
  Heart,
  Link2,
  Loader2,
  MessageCircle,
  Music2,
  Play,
  Plus,
  RefreshCw,
  Send,
  Share2,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AutoGrowTextarea } from '../components/AutoGrowTextarea';
import { useAuth } from '../context/AuthContext';
import { nativeShare, triggerHaptic } from '../lib/native';
import { extractCleanUrlString } from '../lib/offlineAudio';
import { fetchSocialVideoThumbnail, resolveSocialVideoUrl } from '../lib/socialMedia';
import {
  deleteStorageFileByPublicUrl,
  formatCompactCount,
  formatFileSize,
  isSafeHttpUrl,
  supabase,
  uploadStorageFile,
} from '../lib/supabase';
import type { Category, CommentReply, ReelComment, ReelItem } from '../types/database';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;

interface ReelDraftRow {
  id: string;
  user_id: string;
  caption: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
  audio_title: string | null;
  category_id: string | null;
  visibility: 'public' | 'followers' | 'private';
  updated_at: string;
}

export function UploadReelModal({
  onClose,
  onUploaded,
  initialDraft,
}: {
  onClose: () => void;
  onUploaded: () => void;
  initialDraft?: ReelDraftRow | null;
}) {
  const { user, t } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrlInput, setVideoUrlInput] = useState(initialDraft?.video_url || '');
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [caption, setCaption] = useState(initialDraft?.caption || '');
  const [audioTitle, setAudioTitle] = useState(initialDraft?.audio_title || 'Original Audio');
  const [categoryId, setCategoryId] = useState(initialDraft?.category_id || '');
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'private'>(
    initialDraft?.visibility || 'public'
  );
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('categories')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .then(({ data }) => setCategories((data as Category[]) || []));
  }, []);

  const extractValidHashtags = (text: string): string[] => {
    const matches = text.match(/#([a-zA-Z0-9_\u0600-\u06FF]+)/g) || [];
    const cleaned = matches
      .map((m) => m.slice(1).toLowerCase())
      .filter((tag) => /^[a-z0-9_\u0600-\u06FF]+$/.test(tag));
    return Array.from(new Set(cleaned)).slice(0, 12);
  };

  const handleSave = async (asDraft: boolean) => {
    if (!user) return;
    setError(null);
    const trimmedUrl = extractCleanUrlString(videoUrlInput);
    if (!asDraft && !videoFile && !trimmedUrl && !initialDraft?.video_url) {
      setError('Please select a video file or paste a video / social media link.');
      return;
    }
    if (!videoFile && trimmedUrl && !isSafeHttpUrl(trimmedUrl)) {
      setError('Please enter a valid https:// video or social media link.');
      return;
    }

    setSubmitting(true);
    setUploadProgress(videoFile ? 1 : null);
    try {
      let videoUrl = trimmedUrl || initialDraft?.video_url || null;
      let thumbUrl = initialDraft?.thumbnail_url || null;

      const [upVideo, upThumb] = await Promise.all([
        videoFile
          ? uploadStorageFile(
              'reel-videos',
              `${user.id}/${Date.now()}_${videoFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
              videoFile,
              { onProgress: (pct) => setUploadProgress(pct) }
            )
          : Promise.resolve(null),
        thumbFile
          ? uploadStorageFile(
              'reel-thumbnails',
              `${user.id}/${Date.now()}_${thumbFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
              thumbFile
            )
          : Promise.resolve(null),
      ]);

      if (upVideo) {
        if (upVideo.error || !upVideo.publicUrl) {
          throw new Error(upVideo.error || 'Video upload failed');
        }
        videoUrl = upVideo.publicUrl;
      }

      if (upThumb && !upThumb.error && upThumb.publicUrl) {
        thumbUrl = upThumb.publicUrl;
      }

      if (!videoFile && videoUrl && !thumbFile && !thumbUrl) {
        thumbUrl = await fetchSocialVideoThumbnail(videoUrl);
      }

      if (asDraft) {
        if (initialDraft) {
          const { error: draftErr } = await supabase
            .from('reel_drafts')
            .update({
              caption: caption.trim() || null,
              video_url: videoUrl,
              thumbnail_url: thumbUrl,
              audio_title: audioTitle.trim() || 'Original Audio',
              category_id: categoryId || null,
              visibility,
            })
            .eq('id', initialDraft.id)
            .eq('user_id', user.id);
          if (draftErr) throw draftErr;
        } else {
          const { error: draftErr } = await supabase.from('reel_drafts').insert({
            user_id: user.id,
            caption: caption.trim() || null,
            video_url: videoUrl,
            thumbnail_url: thumbUrl,
            audio_title: audioTitle.trim() || 'Original Audio',
            category_id: categoryId || null,
            visibility,
          });
          if (draftErr) throw draftErr;
        }
        onUploaded();
        onClose();
        return;
      }

      const { data: createdReel, error: pubErr } = await supabase
        .from('reels')
        .insert({
          author_id: user.id,
          caption: caption.trim() || null,
          video_url: videoUrl,
          thumbnail_url: thumbUrl,
          audio_title: audioTitle.trim() || 'Original Audio',
          category_id: categoryId || null,
          visibility,
          status: 'published',
        })
        .select('id')
        .single();

      if (pubErr || !createdReel) {
        throw new Error(pubErr?.message || 'Failed to publish reel');
      }

      const tags = extractValidHashtags(caption);
      for (const tag of tags) {
        const { data: tagRow } = await supabase
          .from('hashtags')
          .upsert({ tag }, { onConflict: 'tag' })
          .select('id')
          .single();
        if (tagRow) {
          await supabase
            .from('reel_hashtags')
            .upsert({ reel_id: createdReel.id, hashtag_id: tagRow.id }, { onConflict: 'reel_id,hashtag_id' });
        }
      }

      if (initialDraft) {
        await supabase.from('reel_drafts').delete().eq('id', initialDraft.id).eq('user_id', user.id);
      }

      onUploaded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reel.');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4">
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-[#0F172A] dark:text-[#FFFFFF]">
            {t.reels.uploadReel}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
              Video File (MP4 / WebM)
            </span>
            <input
              type="file"
              accept="video/*,.mp4,.webm,.mov,.m4v,.3gp,.mkv"
              onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
              className="block w-full rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#FFFFFF]"
            />
            {videoFile && (
              <div className="space-y-0.5">
                <p className="text-[11px] font-medium text-[#2563EB] dark:text-[#FFA500] tabular-nums">
                  {videoFile.name} · {formatFileSize(videoFile.size)}
                </p>
                {videoFile.size > 50 * 1024 * 1024 && (
                  <p className="text-[11px] text-amber-600 dark:text-[#FFA500]">
                    Warning: Video exceeds 50 MB Supabase Free Plan limit. Paste a Dropbox/TikTok/YouTube link below instead.
                  </p>
                )}
              </div>
            )}
          </label>

          <label className="block space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
              <Link2 className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#FFA500]" />
              <span>Or paste Video / Social Link (TikTok, YouTube, IG, Facebook, X, Dropbox, MP4)</span>
            </span>
            <input
              type="text"
              inputMode="url"
              size={1}
              value={videoUrlInput}
              onChange={(e) => setVideoUrlInput(e.target.value)}
              placeholder="https://www.tiktok.com/... or YouTube / IG / FB / Dropbox / MP4 link"
              className="w-full max-w-full min-w-0 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
              Thumbnail Image (Optional)
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setThumbFile(e.target.files?.[0] || null)}
              className="block w-full rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#FFFFFF]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
              {t.reels.captionLabel}
            </span>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Alhamdulillah #Islam #Diniyya #Tsira"
              className="w-full rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-w-0">
            <label className="block space-y-1 min-w-0">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                {t.reels.audioTitleLabel}
              </span>
              <input
                type="text"
                size={1}
                value={audioTitle}
                onChange={(e) => setAudioTitle(e.target.value)}
                className="w-full max-w-full min-w-0 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                {t.reels.visibilityLabel}
              </span>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as 'public' | 'followers' | 'private')}
                className="w-full rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
              >
                <option value="public">{t.reels.publicVis}</option>
                <option value="followers">{t.reels.followersVis}</option>
                <option value="private">{t.reels.privateVis}</option>
              </select>
            </label>
          </div>

          {categories.length > 0 && (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                Category
              </span>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
              >
                <option value="">{t.media.allCategories}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_en}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {uploadProgress !== null && (
          <div className="space-y-1.5 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF]">
              <span>Uploading video...</span>
              <span className="font-mono tabular-nums text-[#2563EB] dark:text-[#FFA500]">
                {uploadProgress}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#DBEAFE] dark:bg-[#222222]">
              <div
                className="h-full bg-[#2563EB] dark:bg-[#FFA500] transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}

        {error && <p className="text-xs font-medium text-[#2563EB] dark:text-[#FFA500]">{error}</p>}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSave(true)}
            className="rounded-xl border border-[#BFDBFE] dark:border-[#333333] px-4 py-2.5 text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500] disabled:opacity-50 cursor-pointer"
          >
            {t.reels.saveDraft}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] dark:bg-[#FFA500] px-5 py-2.5 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] hover:bg-[#1D4ED8] dark:hover:bg-[#F28C00] disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>
              {submitting
                ? uploadProgress !== null
                  ? `Uploading ${uploadProgress}%`
                  : 'Publishing...'
                : t.reels.publish}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function ReelsPage({
  onSelectProfile,
  onOpenUploadReel,
}: {
  onSelectProfile: (userId: string) => void;
  onOpenUploadReel: () => void;
}) {
  const { user, isAdmin, t, requireAuth } = useAuth();
  const [feedTab, setFeedTab] = useState<'for_you' | 'following' | 'drafts'>('for_you');
  const initialCachedReels = (() => {
    try {
      const raw = localStorage.getItem('ht_reels_for_you_cache_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as ReelItem[]) : [];
    } catch {
      return [];
    }
  })();
  const [reels, setReels] = useState<ReelItem[]>(initialCachedReels);
  const [drafts, setDrafts] = useState<ReelDraftRow[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [followedAuthorIds, setFollowedAuthorIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(initialCachedReels.length === 0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [altEmbedReelIds, setAltEmbedReelIds] = useState<Set<string>>(new Set());
  const [loadedIframeIds, setLoadedIframeIds] = useState<Set<string>>(new Set());

  // Comments Drawer
  const [activeCommentReel, setActiveCommentReel] = useState<ReelItem | null>(null);
  const [comments, setComments] = useState<ReelComment[]>([]);
  const [repliesByComment, setRepliesByComment] = useState<Record<string, CommentReply[]>>({});
  const [commentText, setCommentText] = useState('');
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  // Report Modal
  const [reportReel, setReportReel] = useState<ReelItem | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  // Delete Reel Modal
  const [deleteConfirmReel, setDeleteConfirmReel] = useState<ReelItem | null>(null);
  const [deletingReel, setDeletingReel] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Edit Draft Modal
  const [editingDraft, setEditingDraft] = useState<ReelDraftRow | null>(null);

  // TikTok-style single active reel playback coordinator
  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const reelCardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const viewedIdsRef = useRef<Set<string>>(new Set());
  const [activeReelId, setActiveReelId] = useState<string | null>(initialCachedReels[0]?.id ?? null);
  const [isPausedByUser, setIsPausedByUser] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [activeProgress, setActiveProgress] = useState(0);

  const activeReelIdRef = useRef<string | null>(null);
  const isPausedByUserRef = useRef(false);
  const isMutedRef = useRef(false);
  const blockedRef = useRef(false);

  const blockedByModal = Boolean(reportReel || editingDraft || deleteConfirmReel || feedTab === 'drafts');
  activeReelIdRef.current = activeReelId;
  isPausedByUserRef.current = isPausedByUser;
  isMutedRef.current = isMuted;
  blockedRef.current = blockedByModal;

  const registerVideoRef = useCallback((reelId: string, el: HTMLVideoElement | null) => {
    if (el) {
      videoRefs.current.set(reelId, el);
    } else {
      videoRefs.current.delete(reelId);
    }
  }, []);

  const registerCardRef = useCallback((reelId: string, el: HTMLElement | null) => {
    if (el) {
      reelCardRefs.current.set(reelId, el);
    } else {
      reelCardRefs.current.delete(reelId);
    }
  }, []);

  const pauseAllVideos = useCallback(() => {
    videoRefs.current.forEach((videoEl) => {
      try {
        if (!videoEl.paused) videoEl.pause();
      } catch {
        // Ignore media element errors
      }
    });
  }, []);

  const attemptPlayVideo = useCallback((videoEl: HTMLVideoElement) => {
    if (blockedRef.current || isPausedByUserRef.current) return;
    videoEl.muted = isMutedRef.current;
    if (!videoEl.paused) return;

    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err: unknown) => {
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError') {
          // Browser blocked unmuted autoplay before gesture: fall back silently to muted autoplay so video ALWAYS plays like TikTok
          videoEl.muted = true;
          isMutedRef.current = true;
          setIsMuted(true);
          void videoEl.play().catch(() => {
            // Keep video ready without forcing user-paused state
          });
        }
        // Ignore AbortError caused by rapid swiping or buffering
      });
    }
  }, []);

  const loadFeed = useCallback(async () => {
    let warmForYou = false;
    if (feedTab === 'for_you') {
      try {
        const raw = localStorage.getItem('ht_reels_for_you_cache_v1');
        if (raw) {
          const cached = JSON.parse(raw) as unknown;
          if (Array.isArray(cached) && cached.length > 0) {
            warmForYou = true;
            const list = cached as ReelItem[];
            setReels(list);
            setActiveReelId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? null));
            setLoading(false);
          }
        }
      } catch {
        // Ignore storage read errors
      }
    }
    if (!warmForYou) {
      setLoading(true);
      pauseAllVideos();
    }
    if (feedTab === 'drafts') {
      if (!user) {
        setDrafts([]);
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from('reel_drafts')
        .select('*')
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false });
      setDrafts((data as ReelDraftRow[]) || []);
      setLoading(false);
      return;
    }

    let followingIds: string[] = [];
    if (user) {
      const { data: fRows } = await supabase
        .from('followers')
        .select('user_id')
        .eq('follower_id', user.id);
      followingIds = ((fRows || []) as { user_id: string }[]).map((r) => r.user_id);
      setFollowedAuthorIds(new Set(followingIds));
    }

    let query = supabase
      .from('reels')
      .select('*, author:profiles(*)')
      .eq('status', 'published');

    if (feedTab === 'following') {
      if (!user || followingIds.length === 0) {
        setReels([]);
        setActiveReelId(null);
        setLoading(false);
        return;
      }
      query = query.in('author_id', followingIds);
    } else {
      query = query.eq('visibility', 'public');
    }

    const { data } = await query.order('created_at', { ascending: false }).limit(30);
    const list = (data as ReelItem[]) || [];
    setReels(list);
    setActiveReelId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? null));
    setIsPausedByUser(false);
    setActiveProgress(0);

    if (feedTab === 'for_you') {
      try {
        localStorage.setItem('ht_reels_for_you_cache_v1', JSON.stringify(list));
      } catch {
        // Ignore storage quota errors
      }
    }

    if (user && list.length > 0) {
      const ids = list.map((r) => r.id);
      const [lkRes, bmRes] = await Promise.all([
        supabase.from('reel_likes').select('reel_id').eq('user_id', user.id).in('reel_id', ids),
        supabase.from('bookmarks').select('reel_id').eq('user_id', user.id).in('reel_id', ids),
      ]);
      setLikedIds(new Set(((lkRes.data || []) as { reel_id: string }[]).map((r) => r.reel_id)));
      setBookmarkedIds(
        new Set(((bmRes.data || []) as { reel_id: string }[]).map((r) => r.reel_id))
      );
    }
    setLoading(false);
  }, [feedTab, pauseAllVideos, user]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  // Pause all videos on unmount or when browser tab goes hidden
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) {
        pauseAllVideos();
      } else if (activeReelIdRef.current && !isPausedByUserRef.current && !blockedRef.current) {
        const el = videoRefs.current.get(activeReelIdRef.current);
        if (el) attemptPlayVideo(el);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      pauseAllVideos();
    };
  }, [attemptPlayVideo, pauseAllVideos]);

  // Observe visible reel inside the vertical snap container + instant scroll tracking
  useEffect(() => {
    if (feedTab === 'drafts' || reels.length === 0) return;
    const container = feedContainerRef.current;
    if (!container) return;

    const activateReel = (targetId: string) => {
      if (activeReelIdRef.current !== targetId) {
        activeReelIdRef.current = targetId;
        isPausedByUserRef.current = false;
        setIsPausedByUser(false);
        setActiveProgress(0);
        setActiveReelId(targetId);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        let bestId: string | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5 && entry.intersectionRatio > bestRatio) {
            const id = (entry.target as HTMLElement).dataset.reelId || null;
            if (id) {
              bestId = id;
              bestRatio = entry.intersectionRatio;
            }
          }
        }
        if (bestId) activateReel(bestId);
      },
      {
        root: container,
        threshold: [0.5, 0.7, 0.9],
      }
    );

    reelCardRefs.current.forEach((el) => observer.observe(el));

    let scrollRaf: number | null = null;
    const syncFromScrollPosition = () => {
      if (!container.clientHeight) return;
      const idx = Math.round(container.scrollTop / container.clientHeight);
      const clampedIdx = Math.max(0, Math.min(reels.length - 1, idx));
      const target = reels[clampedIdx];
      if (target) activateReel(target.id);
    };

    const handleScroll = () => {
      if (scrollRaf !== null) window.cancelAnimationFrame(scrollRaf);
      scrollRaf = window.requestAnimationFrame(syncFromScrollPosition);
    };

    container.addEventListener('scroll', handleScroll, { passive: true });
    container.addEventListener('scrollend', syncFromScrollPosition, { passive: true });
    return () => {
      observer.disconnect();
      container.removeEventListener('scroll', handleScroll);
      container.removeEventListener('scrollend', syncFromScrollPosition);
      if (scrollRaf !== null) window.cancelAnimationFrame(scrollRaf);
    };
  }, [feedTab, reels]);

  // Enforce strict single-video playback whenever activeReelId or play/modal state changes
  useEffect(() => {
    videoRefs.current.forEach((videoEl, id) => {
      if (id !== activeReelId || blockedByModal || isPausedByUser) {
        try {
          if (!videoEl.paused) videoEl.pause();
          if (id !== activeReelId && videoEl.currentTime > 0) {
            videoEl.currentTime = 0;
          }
        } catch {
          // Ignore media reset error
        }
        return;
      }
      attemptPlayVideo(videoEl);
    });

    if (activeReelId && !blockedByModal && !viewedIdsRef.current.has(activeReelId)) {
      viewedIdsRef.current.add(activeReelId);
      void supabase.rpc('increment_media_counter', {
        p_entity_type: 'reel',
        p_entity_id: activeReelId,
      });
    }
  }, [activeReelId, isPausedByUser, blockedByModal, attemptPlayVideo]);

  // Sync mute state cleanly without interrupting active play() promises
  useEffect(() => {
    videoRefs.current.forEach((videoEl) => {
      videoEl.muted = isMuted;
    });
  }, [isMuted]);

  const activeIndex = reels.findIndex((r) => r.id === activeReelId);

  const scrollToReelIndex = useCallback(
    (nextIndex: number) => {
      const container = feedContainerRef.current;
      if (!container || nextIndex < 0 || nextIndex >= reels.length) return;
      container.scrollTo({
        top: nextIndex * container.clientHeight,
        behavior: 'smooth',
      });
    },
    [reels.length]
  );

  // Desktop keyboard Up/Down navigation for Reels
  useEffect(() => {
    if (
      feedTab === 'drafts' ||
      reels.length === 0 ||
      activeCommentReel ||
      reportReel ||
      editingDraft ||
      deleteConfirmReel
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToReelIndex((activeIndex >= 0 ? activeIndex : 0) + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToReelIndex((activeIndex >= 0 ? activeIndex : 0) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    feedTab,
    reels.length,
    activeIndex,
    scrollToReelIndex,
    activeCommentReel,
    reportReel,
    editingDraft,
    deleteConfirmReel,
  ]);

  const toggleLike = async (reel: ReelItem) => {
    if (!requireAuth() || !user) return;
    void triggerHaptic('light');
    const liked = likedIds.has(reel.id);
    if (liked) {
      await supabase.from('reel_likes').delete().eq('reel_id', reel.id).eq('user_id', user.id);
      setLikedIds((prev) => {
        const next = new Set(prev);
        next.delete(reel.id);
        return next;
      });
      setReels((prev) =>
        prev.map((r) => (r.id === reel.id ? { ...r, likes_count: Math.max(0, r.likes_count - 1) } : r))
      );
    } else {
      await supabase.from('reel_likes').insert({ reel_id: reel.id, user_id: user.id });
      setLikedIds((prev) => new Set(prev).add(reel.id));
      setReels((prev) =>
        prev.map((r) => (r.id === reel.id ? { ...r, likes_count: r.likes_count + 1 } : r))
      );
    }
  };

  const toggleBookmark = async (reel: ReelItem) => {
    if (!requireAuth() || !user) return;
    void triggerHaptic('light');
    const saved = bookmarkedIds.has(reel.id);
    if (saved) {
      await supabase.from('bookmarks').delete().eq('reel_id', reel.id).eq('user_id', user.id);
      setBookmarkedIds((prev) => {
        const next = new Set(prev);
        next.delete(reel.id);
        return next;
      });
    } else {
      await supabase
        .from('bookmarks')
        .insert({ user_id: user.id, item_type: 'reel', reel_id: reel.id });
      setBookmarkedIds((prev) => new Set(prev).add(reel.id));
    }
  };

  const toggleFollowAuthor = async (authorId: string) => {
    if (!requireAuth() || !user || authorId === user.id) return;
    void triggerHaptic('light');
    const followed = followedAuthorIds.has(authorId);
    if (followed) {
      await supabase
        .from('followers')
        .delete()
        .eq('follower_id', user.id)
        .eq('user_id', authorId);
      setFollowedAuthorIds((prev) => {
        const next = new Set(prev);
        next.delete(authorId);
        return next;
      });
    } else {
      await supabase.from('followers').insert({ follower_id: user.id, user_id: authorId });
      setFollowedAuthorIds((prev) => new Set(prev).add(authorId));
    }
  };

  const handleShare = async (reel: ReelItem) => {
    void triggerHaptic('light');
    const baseUrl = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`;
    const shareUrl = `${baseUrl}?reel=${reel.id}`;
    const outcome = await nativeShare({
      title: reel.caption || 'Hanyar Tsira Reel',
      text: reel.caption || "Watch this Islamic Da'awah reminder on Hanyar Tsira",
      url: shareUrl,
    });
    if (outcome === 'copied') {
      setCopiedId(reel.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    }
    void supabase.rpc('increment_media_counter', {
      p_entity_type: 'reel_share',
      p_entity_id: reel.id,
    });
  };

  const openComments = async (reel: ReelItem) => {
    setActiveCommentReel(reel);
    const [comRes, repRes] = await Promise.all([
      supabase
        .from('reel_comments')
        .select('*, author:profiles(*)')
        .eq('reel_id', reel.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('comment_replies')
        .select('*, author:profiles(*)')
        .eq('reel_id', reel.id)
        .order('created_at', { ascending: true }),
    ]);
    setComments((comRes.data as ReelComment[]) || []);
    const grouped: Record<string, CommentReply[]> = {};
    for (const rep of (repRes.data as CommentReply[]) || []) {
      if (!grouped[rep.comment_id]) grouped[rep.comment_id] = [];
      grouped[rep.comment_id].push(rep);
    }
    setRepliesByComment(grouped);
  };

  const sendComment = async () => {
    if (!activeCommentReel || !commentText.trim() || !requireAuth() || !user) return;
    const { data } = await supabase
      .from('reel_comments')
      .insert({
        reel_id: activeCommentReel.id,
        user_id: user.id,
        content: commentText.trim(),
      })
      .select('*, author:profiles(*)')
      .single();
    if (data) {
      setComments((prev) => [data as ReelComment, ...prev]);
      setCommentText('');
      setReels((prev) =>
        prev.map((r) =>
          r.id === activeCommentReel.id ? { ...r, comments_count: r.comments_count + 1 } : r
        )
      );
    }
  };

  const submitComment = (e: React.FormEvent) => {
    e.preventDefault();
    void sendComment();
  };

  const submitReply = async (commentId: string) => {
    if (!activeCommentReel || !replyText.trim() || !requireAuth() || !user) return;
    const { data } = await supabase
      .from('comment_replies')
      .insert({
        comment_id: commentId,
        reel_id: activeCommentReel.id,
        user_id: user.id,
        content: replyText.trim(),
      })
      .select('*, author:profiles(*)')
      .single();
    if (data) {
      setRepliesByComment((prev) => ({
        ...prev,
        [commentId]: [...(prev[commentId] || []), data as CommentReply],
      }));
      setReplyText('');
      setReplyingToId(null);
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReel || !reportReason.trim() || !requireAuth() || !user) return;
    await Promise.all([
      supabase.from('reel_reports').insert({
        reel_id: reportReel.id,
        reporter_id: user.id,
        reason: 'community_guideline',
        details: reportReason.trim(),
      }),
      supabase.from('moderation_reports').insert({
        reporter_id: user.id,
        target_type: 'reel',
        target_id: reportReel.id,
        reason: reportReason.trim(),
      }),
    ]);
    setReportFeedback('Report submitted to moderation team.');
    window.setTimeout(() => {
      setReportReel(null);
      setReportReason('');
      setReportFeedback(null);
    }, 900);
  };

  const handleConfirmDeleteReel = async () => {
    if (!deleteConfirmReel || !user) return;
    if (deleteConfirmReel.author_id !== user.id && !isAdmin) return;
    setDeletingReel(true);
    setDeleteError(null);
    pauseAllVideos();
    const target = deleteConfirmReel;

    try {
      const { error } = await supabase.from('reels').delete().eq('id', target.id);
      if (error) throw error;

      await Promise.all([
        deleteStorageFileByPublicUrl('reel-videos', target.video_url),
        deleteStorageFileByPublicUrl('reel-thumbnails', target.thumbnail_url),
      ]);

      setReels((prev) => {
        const idx = prev.findIndex((r) => r.id === target.id);
        const remaining = prev.filter((r) => r.id !== target.id);
        if (activeReelId === target.id) {
          const next = remaining[Math.min(idx, Math.max(0, remaining.length - 1))] || null;
          setActiveReelId(next?.id ?? null);
          setActiveProgress(0);
        }
        return remaining;
      });
      if (activeCommentReel?.id === target.id) setActiveCommentReel(null);
      setDeleteConfirmReel(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete reel.');
    } finally {
      setDeletingReel(false);
    }
  };

  return (
    <div className="space-y-2.5 sm:space-y-4">
      {/* Header Tabs */}
      <div className="mx-auto max-w-[430px] md:max-w-xl flex flex-wrap items-center justify-between gap-3 px-3 sm:px-0">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              if (requireAuth()) setFeedTab('following');
            }}
            className={`pb-1 text-sm font-bold whitespace-nowrap cursor-pointer ${
              feedTab === 'following'
                ? 'border-b-2 border-[#2563EB] dark:border-[#FFA500] text-[#0F172A] dark:text-[#FFFFFF]'
                : 'text-[#475569] dark:text-[#BDBDBD]'
            }`}
          >
            {t.reels.following}
          </button>
          <button
            type="button"
            onClick={() => setFeedTab('for_you')}
            className={`pb-1 text-sm font-bold whitespace-nowrap cursor-pointer ${
              feedTab === 'for_you'
                ? 'border-b-2 border-[#2563EB] dark:border-[#FFA500] text-[#0F172A] dark:text-[#FFFFFF]'
                : 'text-[#475569] dark:text-[#BDBDBD]'
            }`}
          >
            {t.reels.forYou}
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setFeedTab('drafts')}
              className={`pb-1 text-sm font-bold whitespace-nowrap cursor-pointer ${
                feedTab === 'drafts'
                  ? 'border-b-2 border-[#2563EB] dark:border-[#FFA500] text-[#0F172A] dark:text-[#FFFFFF]'
                  : 'text-[#475569] dark:text-[#BDBDBD]'
              }`}
            >
              {t.reels.drafts}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            if (requireAuth()) onOpenUploadReel();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] dark:bg-[#FFA500] px-3.5 py-2 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] hover:bg-[#1D4ED8] dark:hover:bg-[#F28C00] whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>{t.reels.uploadReel}</span>
        </button>
      </div>

      {loading ? (
        <p className="py-12 text-center text-sm text-[#475569] dark:text-[#BDBDBD]">Loading reels...</p>
      ) : feedTab === 'drafts' ? (
        drafts.length === 0 ? (
          <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-10 text-center">
            <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">No saved drafts.</p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {drafts.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 space-y-3"
              >
                <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF] line-clamp-2">
                  {d.caption || 'Untitled Draft'}
                </p>
                <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">{d.visibility}</p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingDraft(d)}
                    className="flex-1 rounded-lg bg-[#2563EB] dark:bg-[#FFA500] py-2 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] cursor-pointer"
                  >
                    Edit & Publish
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await supabase.from('reel_drafts').delete().eq('id', d.id);
                      void loadFeed();
                    }}
                    aria-label="Delete draft"
                    className="rounded-lg border border-[#BFDBFE] dark:border-[#333333] p-2 text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : reels.length === 0 ? (
        <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-12 text-center space-y-4">
          <img src={LOGO_SRC} alt={t.brandName} className="h-16 w-auto object-contain mx-auto" />
          <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.reels.noReels}</p>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-4">
          {/* TikTok-style Full-Height Snap-Scroll Feed */}
          <div
            ref={feedContainerRef}
            className="w-full sm:max-w-[430px] h-[calc(100dvh-10.25rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] sm:h-[calc(100dvh-10.75rem)] lg:h-[calc(100dvh-8.75rem)] min-h-[430px] max-h-[840px] overflow-y-auto touch-pan-y snap-y snap-mandatory overscroll-y-contain sm:rounded-2xl sm:border sm:border-[#DBEAFE] sm:dark:border-[#333333] bg-[#0B0B0B] shadow-lg no-scrollbar"
          >
            {reels.map((reel, index) => {
              const isLiked = likedIds.has(reel.id);
              const isSaved = bookmarkedIds.has(reel.id);
              const isFollowed = followedAuthorIds.has(reel.author_id);
              const isActive = activeReelId === reel.id;
              const isNearActive = Math.abs(index - (activeIndex >= 0 ? activeIndex : 0)) <= 2;
              const canDelete = Boolean(user && (user.id === reel.author_id || isAdmin));
              const resolvedMedia = resolveSocialVideoUrl(reel.video_url);
              const useAlt = altEmbedReelIds.has(reel.id);
              const activeEmbedUrl =
                resolvedMedia.kind === 'iframe'
                  ? useAlt && resolvedMedia.altEmbedUrl
                    ? resolvedMedia.altEmbedUrl
                    : resolvedMedia.embedUrl
                  : '';
              const iframeLoaded = loadedIframeIds.has(`${reel.id}:${activeEmbedUrl}`);
              const fallbackPoster =
                reel.thumbnail_url ||
                ('thumbnailUrl' in resolvedMedia ? resolvedMedia.thumbnailUrl : undefined);

              return (
                <article
                  key={reel.id}
                  data-reel-id={reel.id}
                  ref={(el) => registerCardRef(reel.id, el)}
                  className="relative h-full w-full shrink-0 snap-start snap-always overflow-hidden bg-[#0B0B0B] text-[#FFFFFF] flex flex-col justify-end select-none"
                >
                  {resolvedMedia.kind === 'direct' ? (
                    <video
                      ref={(el) => registerVideoRef(reel.id, el)}
                      src={resolvedMedia.src}
                      poster={reel.thumbnail_url || undefined}
                      preload={isNearActive ? 'auto' : 'metadata'}
                      autoPlay={isActive && !isPausedByUser}
                      loop
                      playsInline
                      muted={isMuted}
                      onLoadedData={(e) => {
                        if (reel.id === activeReelIdRef.current) attemptPlayVideo(e.currentTarget);
                      }}
                      onCanPlay={(e) => {
                        if (reel.id === activeReelIdRef.current) attemptPlayVideo(e.currentTarget);
                      }}
                      onClick={() => {
                        if (isActive) {
                          setIsPausedByUser((prev) => !prev);
                        } else {
                          setActiveReelId(reel.id);
                          setIsPausedByUser(false);
                        }
                      }}
                      onTimeUpdate={(e) => {
                        if (!isActive) return;
                        const vid = e.currentTarget;
                        if (vid.duration > 0) {
                          setActiveProgress((vid.currentTime / vid.duration) * 100);
                        }
                      }}
                      className="absolute inset-0 h-full w-full object-cover cursor-pointer"
                    />
                  ) : resolvedMedia.kind === 'iframe' ? (
                    <div className="absolute inset-x-0 top-14 bottom-24 sm:bottom-28 z-[1] overflow-hidden bg-gradient-to-b from-[#0F172A] via-[#0B0B0B] to-[#0B0B0B]">
                      {fallbackPoster && (
                        <img
                          src={fallbackPoster}
                          alt={reel.caption || `${resolvedMedia.platform} preview`}
                          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
                        />
                      )}
                      {(!isActive || !iframeLoaded) && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                          {isActive && (
                            <Loader2 className="h-7 w-7 animate-spin text-[#60A5FA] dark:text-[#FFA500]" />
                          )}
                          <span className="text-xs font-bold uppercase tracking-widest text-[#93C5FD] dark:text-[#FFA500]">
                            {resolvedMedia.platform}
                          </span>
                          <a
                            href={resolvedMedia.originalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] px-4 py-2.5 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] shadow-xl"
                          >
                            <Play className="h-4 w-4 fill-current" />
                            <span>Watch on {resolvedMedia.platform}</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      )}
                      {isActive && (
                        <iframe
                          key={activeEmbedUrl}
                          src={activeEmbedUrl}
                          title={reel.caption || `${resolvedMedia.platform} Reel`}
                          referrerPolicy="strict-origin-when-cross-origin"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                          allowFullScreen
                          onLoad={() => {
                            setLoadedIframeIds((prev) => new Set(prev).add(`${reel.id}:${activeEmbedUrl}`));
                          }}
                          className="relative z-[2] h-full w-full border-0 bg-transparent"
                        />
                      )}
                    </div>
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#0F172A] via-[#0B0B0B] to-[#0B0B0B] p-6 text-center">
                      {fallbackPoster && (
                        <img
                          src={fallbackPoster}
                          alt={reel.caption || 'Social Video'}
                          className="absolute inset-0 h-full w-full object-cover opacity-35"
                        />
                      )}
                      <div className="relative z-10 flex flex-col items-center gap-3">
                        <span className="text-xs font-bold uppercase tracking-widest text-[#93C5FD] dark:text-[#FFA500]">
                          {resolvedMedia.platform}
                        </span>
                        <a
                          href={resolvedMedia.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] px-5 py-3 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] shadow-xl"
                        >
                          <Play className="h-4 w-4 fill-current" />
                          <span>Watch {resolvedMedia.platform} Video</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  )}

                  {/* Centered Tap-to-Play Indicator (Direct videos only) */}
                  {resolvedMedia.kind === 'direct' && isActive && isPausedByUser && (
                    <button
                      type="button"
                      onClick={() => setIsPausedByUser(false)}
                      aria-label={t.reels.tapToPlay}
                      className="absolute inset-0 z-10 m-auto h-16 w-16 rounded-full bg-black/55 backdrop-blur-sm border border-white/20 flex items-center justify-center text-[#FFFFFF] cursor-pointer"
                    >
                      <Play className="h-7 w-7 fill-[#FFFFFF] ms-0.5" />
                    </button>
                  )}

                  {/* Top Controls: External Open Link + Switch Player (Social) or Mute / Unmute (Direct) */}
                  <div className="absolute top-3 right-3 left-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
                    {resolvedMedia.kind !== 'direct' ? (
                      <div className="pointer-events-auto flex items-center gap-2">
                        <a
                          href={resolvedMedia.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-black/65 backdrop-blur-sm border border-white/20 px-3 py-1.5 text-xs font-bold text-[#FFFFFF] hover:bg-black/85"
                        >
                          <span>{resolvedMedia.platform} · Open</span>
                          <ExternalLink className="h-3.5 w-3.5 text-[#FFA500]" />
                        </a>
                        {resolvedMedia.kind === 'iframe' && resolvedMedia.altEmbedUrl && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAltEmbedReelIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(reel.id)) next.delete(reel.id);
                                else next.add(reel.id);
                                return next;
                              });
                            }}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-full bg-black/65 backdrop-blur-sm border border-white/20 px-3 py-1.5 text-[11px] font-bold text-[#E2E8F0] hover:text-[#FFFFFF] hover:bg-black/85 cursor-pointer"
                          >
                            <RefreshCw className="h-3 w-3 text-[#60A5FA] dark:text-[#FFA500]" />
                            <span>{t.reels.switchPlayer}</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <span />
                    )}

                    <div className="pointer-events-auto flex items-center gap-2">
                      {canDelete && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteError(null);
                            setDeleteConfirmReel(reel);
                          }}
                          aria-label={t.reels.deleteReel}
                          title={t.reels.deleteReel}
                          className="min-h-[38px] min-w-[38px] px-2.5 rounded-full bg-black/65 backdrop-blur-sm border border-red-400/40 flex items-center justify-center gap-1 text-xs font-bold text-red-300 hover:bg-red-600/80 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span className="hidden sm:inline">{t.reels.deleteReel}</span>
                        </button>
                      )}

                      {resolvedMedia.kind === 'direct' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsMuted((m) => {
                              const next = !m;
                              isMutedRef.current = next;
                              return next;
                            });
                          }}
                          aria-label={isMuted ? t.reels.unmute : t.reels.mute}
                          className="min-h-[44px] px-3 rounded-full bg-black/50 backdrop-blur-sm border border-white/20 flex items-center justify-center gap-1.5 text-xs font-bold text-[#FFFFFF] hover:bg-black/70 cursor-pointer"
                        >
                          {isMuted ? (
                            <>
                              <VolumeX className="h-4 w-4 text-[#FFA500]" />
                              <span>{t.reels.unmute}</span>
                            </>
                          ) : (
                            <Volume2 className="h-5 w-5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Overlay Gradient + Bottom Info + Right Action Column */}
                  <div className="relative z-10 pointer-events-none flex items-end justify-between gap-3 bg-gradient-to-t from-black/90 via-black/35 to-transparent p-4 pt-20 pb-5">
                    <div className="pointer-events-auto min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectProfile(reel.author_id)}
                          className="flex items-center gap-2 text-start cursor-pointer min-w-0"
                        >
                          <img
                            src={reel.author?.avatar_url || LOGO_SRC}
                            alt={reel.author?.full_name || 'Creator'}
                            className="h-9 w-9 rounded-full border border-[#3B82F6] dark:border-[#FFA500] object-cover bg-[#0B0B0B] shrink-0"
                          />
                          <span className="flex items-center gap-1 text-sm font-bold text-[#FFFFFF] min-w-0">
                            <span className="truncate">
                              @{reel.author?.username || reel.author?.full_name || 'member'}
                            </span>
                            {reel.author?.is_verified && (
                              <BadgeCheck className="h-4 w-4 text-[#60A5FA] dark:text-[#FFA500] shrink-0" />
                            )}
                          </span>
                        </button>

                        {user?.id !== reel.author_id && (
                          <button
                            type="button"
                            onClick={() => void toggleFollowAuthor(reel.author_id)}
                            className="rounded-lg bg-[#2563EB] dark:bg-[#FFA500] px-2.5 py-1 text-[11px] font-bold text-[#FFFFFF] dark:text-[#0B0B0B] hover:bg-[#1D4ED8] dark:hover:bg-[#F28C00] shrink-0 cursor-pointer"
                          >
                            {isFollowed ? t.scholars.following : t.scholars.follow}
                          </button>
                        )}
                      </div>

                      {reel.caption && (
                        <p className="text-xs sm:text-sm text-[#FFFFFF] leading-snug line-clamp-3">
                          {reel.caption}
                        </p>
                      )}

                      <p className="inline-flex items-center gap-1.5 text-xs text-[#E2E8F0] dark:text-[#BDBDBD] max-w-full">
                        <Music2 className="h-3.5 w-3.5 text-[#60A5FA] dark:text-[#FFA500] shrink-0" />
                        <span className="truncate">{reel.audio_title || 'Original Audio'}</span>
                      </p>
                    </div>

                    {/* Right Side Action Column */}
                    <div className="pointer-events-auto flex flex-col items-center gap-3.5 shrink-0 pb-1">
                      <button
                        type="button"
                        onClick={() => void toggleLike(reel)}
                        className="min-w-[44px] flex flex-col items-center gap-1 cursor-pointer"
                      >
                        <Heart
                          className={`h-7 w-7 ${isLiked ? 'fill-[#60A5FA] text-[#60A5FA] dark:fill-[#FFA500] dark:text-[#FFA500]' : 'text-[#FFFFFF]'}`}
                        />
                        <span className="text-[11px] font-mono tabular-nums">
                          {formatCompactCount(reel.likes_count)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void openComments(reel)}
                        className="min-w-[44px] flex flex-col items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle className="h-7 w-7 text-[#FFFFFF]" />
                        <span className="text-[11px] font-mono tabular-nums">
                          {formatCompactCount(reel.comments_count)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void toggleBookmark(reel)}
                        className="min-w-[44px] flex flex-col items-center gap-1 cursor-pointer"
                      >
                        <Bookmark
                          className={`h-7 w-7 ${isSaved ? 'fill-[#60A5FA] text-[#60A5FA] dark:fill-[#FFA500] dark:text-[#FFA500]' : 'text-[#FFFFFF]'}`}
                        />
                        <span className="text-[11px] font-mono tabular-nums">
                          {formatCompactCount(reel.bookmarks_count)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShare(reel)}
                        className="min-w-[44px] flex flex-col items-center gap-1 cursor-pointer"
                      >
                        {copiedId === reel.id ? (
                          <Check className="h-6 w-6 text-[#60A5FA] dark:text-[#FFA500]" />
                        ) : (
                          <Share2 className="h-6 w-6 text-[#FFFFFF]" />
                        )}
                        <span className="text-[11px]">{t.reels.share}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (requireAuth()) setReportReel(reel);
                        }}
                        aria-label={t.reels.report}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#CBD5E1] dark:text-[#BDBDBD] hover:text-[#60A5FA] dark:hover:text-[#FFA500] cursor-pointer"
                      >
                        <Flag className="h-5 w-5" />
                      </button>
                    </div>
                  </div>

                  {/* Interactive Bottom Progress Bar */}
                  <div
                    role="slider"
                    aria-label="Video progress"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(isActive ? activeProgress : 0)}
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      const vid = videoRefs.current.get(reel.id);
                      if (!vid || !vid.duration) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                      vid.currentTime = ratio * vid.duration;
                      setActiveProgress(ratio * 100);
                    }}
                    className="absolute bottom-0 left-0 right-0 z-20 h-3 flex items-end cursor-pointer"
                  >
                    <div className="w-full h-1 bg-white/25">
                      <div
                        className="h-full bg-[#3B82F6] dark:bg-[#FFA500] transition-[width] duration-100"
                        style={{ width: `${isActive ? activeProgress : 0}%` }}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Quick Prev / Next Reel Controls */}
          {reels.length > 1 && (
            <div className="hidden md:flex flex-col items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={activeIndex <= 0}
                onClick={() => scrollToReelIndex(activeIndex - 1)}
                aria-label="Previous reel"
                className="h-11 w-11 rounded-full border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#0F172A] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500] disabled:opacity-35 flex items-center justify-center shadow-sm cursor-pointer"
              >
                <ChevronUp className="h-5 w-5" />
              </button>
              <span className="text-[11px] font-mono tabular-nums text-[#475569] dark:text-[#BDBDBD]">
                {Math.max(1, activeIndex + 1)} / {reels.length}
              </span>
              <button
                type="button"
                disabled={activeIndex >= reels.length - 1}
                onClick={() => scrollToReelIndex(activeIndex + 1)}
                aria-label="Next reel"
                className="h-11 w-11 rounded-full border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#0F172A] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500] disabled:opacity-35 flex items-center justify-center shadow-sm cursor-pointer"
              >
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Comments & Nested Replies Drawer */}
      {activeCommentReel && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full max-w-lg min-w-0 rounded-t-3xl sm:rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-4 max-h-[85dvh] flex flex-col shadow-xl">
            <div className="w-10 h-1.5 rounded-full bg-[#CBD5E1] dark:bg-[#404040] mx-auto sm:hidden shrink-0" />
            <div className="shrink-0 flex items-center justify-between border-b border-[#DBEAFE] dark:border-[#333333] pb-3">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                {t.media.comments} ({comments.length})
              </h3>
              <button
                type="button"
                onClick={() => setActiveCommentReel(null)}
                className="text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-4">
              {comments.length === 0 ? (
                <p className="text-xs text-[#475569] dark:text-[#BDBDBD] text-center py-6">
                  No comments yet.
                </p>
              ) : (
                comments.map((c) => {
                  const reps = repliesByComment[c.id] || [];
                  return (
                    <div key={c.id} className="space-y-2 min-w-0">
                      <div className="flex gap-3 min-w-0">
                        <img
                          src={c.author?.avatar_url || LOGO_SRC}
                          alt={c.author?.full_name || 'User'}
                          loading="lazy"
                          decoding="async"
                          className="h-8 w-8 rounded-full object-cover bg-[#EFF6FF] dark:bg-[#0B0B0B] shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] truncate">
                            {c.author?.full_name || c.author?.username || 'Member'}
                          </p>
                          <p className="text-xs text-[#475569] dark:text-[#BDBDBD] mt-0.5 break-words">
                            {c.content}
                          </p>
                          <button
                            type="button"
                            onClick={() => setReplyingToId(replyingToId === c.id ? null : c.id)}
                            className="mt-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#FFA500] cursor-pointer"
                          >
                            {t.reels.reply}
                          </button>

                          {replyingToId === c.id && (
                            <div className="mt-2 flex items-end gap-2 min-w-0">
                              <AutoGrowTextarea
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                onSubmitEnter={() => void submitReply(c.id)}
                                placeholder={t.reels.addReply}
                                className="w-0 min-w-0 flex-1 rounded-lg border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-1.5 text-xs text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void submitReply(c.id)}
                                className="shrink-0 min-h-[40px] rounded-lg bg-[#2563EB] dark:bg-[#FFA500] px-3 py-1.5 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] whitespace-nowrap cursor-pointer"
                              >
                                {t.media.post}
                              </button>
                            </div>
                          )}

                          {reps.length > 0 && (
                            <div className="mt-2 space-y-2 ps-4 border-s border-[#BFDBFE] dark:border-[#333333] min-w-0">
                              {reps.map((r) => (
                                <div key={r.id} className="min-w-0">
                                  <p className="text-[11px] font-bold text-[#0F172A] dark:text-[#FFFFFF] truncate">
                                    {r.author?.full_name || r.author?.username || 'Member'}
                                  </p>
                                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD] break-words">
                                    {r.content}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={submitComment} className="shrink-0 flex items-end gap-2 pt-2 border-t border-[#DBEAFE] dark:border-[#333333] min-w-0">
              <AutoGrowTextarea
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                onSubmitEnter={() => void sendComment()}
                placeholder={t.media.writeComment}
                className="w-0 min-w-0 flex-1 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 min-h-[42px] inline-flex items-center gap-1 rounded-xl bg-[#2563EB] dark:bg-[#FFA500] px-3.5 sm:px-4 py-2 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] whitespace-nowrap cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{t.media.post}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportReel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={submitReport}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                {t.reels.report}
              </h3>
              <button
                type="button"
                onClick={() => setReportReel(null)}
                className="text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              rows={3}
              required
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder={t.reels.reportReasonPlaceholder}
              className="w-full rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] p-3 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
            />
            {reportFeedback && <p className="text-xs font-semibold text-[#2563EB] dark:text-[#FFA500]">{reportFeedback}</p>}
            <button
              type="submit"
              className="w-full rounded-xl bg-[#2563EB] dark:bg-[#FFA500] py-2.5 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] hover:bg-[#1D4ED8] dark:hover:bg-[#F28C00] cursor-pointer"
            >
              {t.reels.submitReport}
            </button>
          </form>
        </div>
      )}

      {deleteConfirmReel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                  {t.reels.deleteReelConfirmTitle}
                </h3>
                <p className="mt-1 text-xs text-[#475569] dark:text-[#BDBDBD]">
                  {t.reels.deleteReelConfirmDesc}
                </p>
              </div>
              <button
                type="button"
                disabled={deletingReel}
                onClick={() => setDeleteConfirmReel(null)}
                aria-label="Close"
                className="text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {deleteConfirmReel.caption && (
              <p className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] p-2.5 text-xs text-[#475569] dark:text-[#BDBDBD] line-clamp-2">
                {deleteConfirmReel.caption}
              </p>
            )}
            {deleteError && <p className="text-xs font-medium text-red-500">{deleteError}</p>}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingReel}
                onClick={() => setDeleteConfirmReel(null)}
                className="rounded-xl border border-[#BFDBFE] dark:border-[#333333] px-4 py-2 text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] cursor-pointer"
              >
                {t.auth.cancel}
              </button>
              <button
                type="button"
                disabled={deletingReel}
                onClick={() => void handleConfirmDeleteReel()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
              >
                {deletingReel ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>{deletingReel ? t.reels.deleting : t.reels.deleteReel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {editingDraft && (
        <UploadReelModal
          initialDraft={editingDraft}
          onClose={() => setEditingDraft(null)}
          onUploaded={() => void loadFeed()}
        />
      )}
    </div>
  );
}
