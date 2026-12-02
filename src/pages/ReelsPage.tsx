import { useCallback, useEffect, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Check,
  Flag,
  Heart,
  MessageCircle,
  Music2,
  Plus,
  Send,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatCompactCount, supabase, uploadStorageFile } from '../lib/supabase';
import type { Category, CommentReply, ReelComment, ReelItem } from '../types/database';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;

interface ReelDraftRow {
  id: string;
  author_id: string;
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
  const [thumbFile, setThumbFile] = useState<File | null>(null);
  const [caption, setCaption] = useState(initialDraft?.caption || '');
  const [audioTitle, setAudioTitle] = useState(initialDraft?.audio_title || 'Original Audio');
  const [categoryId, setCategoryId] = useState(initialDraft?.category_id || '');
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'private'>(
    initialDraft?.visibility || 'public'
  );
  const [submitting, setSubmitting] = useState(false);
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
    if (!asDraft && !videoFile && !initialDraft?.video_url) {
      setError('Please select a video file to publish your reel.');
      return;
    }

    setSubmitting(true);
    try {
      let videoUrl = initialDraft?.video_url || null;
      let thumbUrl = initialDraft?.thumbnail_url || null;

      if (videoFile) {
        const cleanName = videoFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const up = await uploadStorageFile(
          'reel-videos',
          `${user.id}/${Date.now()}_${cleanName}`,
          videoFile
        );
        if (up.error || !up.publicUrl) {
          throw new Error(up.error || 'Video upload failed');
        }
        videoUrl = up.publicUrl;
      }

      if (thumbFile) {
        const cleanThumb = thumbFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const upThumb = await uploadStorageFile(
          'reel-thumbnails',
          `${user.id}/${Date.now()}_${cleanThumb}`,
          thumbFile
        );
        if (!upThumb.error && upThumb.publicUrl) {
          thumbUrl = upThumb.publicUrl;
        }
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
            .eq('author_id', user.id);
          if (draftErr) throw draftErr;
        } else {
          const { error: draftErr } = await supabase.from('reel_drafts').insert({
            author_id: user.id,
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
        await supabase.from('reel_drafts').delete().eq('id', initialDraft.id).eq('author_id', user.id);
      }

      onUploaded();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save reel.');
    } finally {
      setSubmitting(false);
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
              accept="video/*"
              onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
              className="block w-full rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#FFFFFF]"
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

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                {t.reels.audioTitleLabel}
              </span>
              <input
                type="text"
                value={audioTitle}
                onChange={(e) => setAudioTitle(e.target.value)}
                className="w-full rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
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
            <span>{submitting ? 'Uploading...' : t.reels.publish}</span>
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
  const { user, t, requireAuth } = useAuth();
  const [feedTab, setFeedTab] = useState<'for_you' | 'following' | 'drafts'>('for_you');
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [drafts, setDrafts] = useState<ReelDraftRow[]>([]);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [followedAuthorIds, setFollowedAuthorIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  // Edit Draft Modal
  const [editingDraft, setEditingDraft] = useState<ReelDraftRow | null>(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    if (feedTab === 'drafts') {
      if (!user) {
        setDrafts([]);
        setLoading(false);
        return;
      }
      const { data } = await supabase
        .from('reel_drafts')
        .select('*')
        .eq('author_id', user.id)
        .order('updated_at', { ascending: false });
      setDrafts((data as ReelDraftRow[]) || []);
      setLoading(false);
      return;
    }

    let followingIds: string[] = [];
    if (user) {
      const { data: fRows } = await supabase
        .from('followers')
        .select('following_id')
        .eq('follower_id', user.id);
      followingIds = ((fRows || []) as { following_id: string }[]).map((r) => r.following_id);
      setFollowedAuthorIds(new Set(followingIds));
    }

    let query = supabase
      .from('reels')
      .select('*, author:profiles(*)')
      .eq('status', 'published');

    if (feedTab === 'following') {
      if (!user || followingIds.length === 0) {
        setReels([]);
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
  }, [feedTab, user]);

  useEffect(() => {
    void loadFeed();
  }, [loadFeed]);

  const toggleLike = async (reel: ReelItem) => {
    if (!requireAuth() || !user) return;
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
    const followed = followedAuthorIds.has(authorId);
    if (followed) {
      await supabase
        .from('followers')
        .delete()
        .eq('follower_id', user.id)
        .eq('following_id', authorId);
      setFollowedAuthorIds((prev) => {
        const next = new Set(prev);
        next.delete(authorId);
        return next;
      });
    } else {
      await supabase.from('followers').insert({ follower_id: user.id, following_id: authorId });
      setFollowedAuthorIds((prev) => new Set(prev).add(authorId));
    }
  };

  const handleShare = async (reel: ReelItem) => {
    const baseUrl = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`;
    const shareUrl = `${baseUrl}?reel=${reel.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(reel.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Fallback ignored safely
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

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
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

  return (
    <div className="space-y-6">
      {/* Header Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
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
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] dark:bg-[#FFA500] px-4 py-2 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] hover:bg-[#1D4ED8] dark:hover:bg-[#F28C00] whitespace-nowrap cursor-pointer"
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
        <div className="mx-auto max-w-md space-y-6">
          {reels.map((reel) => {
            const isLiked = likedIds.has(reel.id);
            const isSaved = bookmarkedIds.has(reel.id);
            const isFollowed = followedAuthorIds.has(reel.author_id);

            return (
              <article
                key={reel.id}
                className="relative overflow-hidden rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#0B0B0B] text-[#FFFFFF] aspect-[9/16] max-h-[calc(100dvh-12rem)] min-h-[400px] sm:max-h-[78vh] w-full flex flex-col justify-end shadow-md"
              >
                <video
                  src={reel.video_url}
                  poster={reel.thumbnail_url || undefined}
                  controls
                  loop
                  playsInline
                  className="absolute inset-0 h-full w-full object-cover"
                />

                {/* Overlay Gradient + Bottom Info + Right Action Column */}
                <div className="relative z-10 pointer-events-none flex items-end justify-between gap-3 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-4 pt-20">
                  <div className="pointer-events-auto min-w-0 flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectProfile(reel.author_id)}
                        className="flex items-center gap-2 text-start cursor-pointer"
                      >
                        <img
                          src={reel.author?.avatar_url || LOGO_SRC}
                          alt={reel.author?.full_name || 'Creator'}
                          className="h-9 w-9 rounded-full border border-[#3B82F6] dark:border-[#FFA500] object-cover bg-[#0B0B0B]"
                        />
                        <span className="flex items-center gap-1 text-sm font-bold text-[#FFFFFF]">
                          <span>
                            @{reel.author?.username || reel.author?.full_name || 'member'}
                          </span>
                          {reel.author?.is_verified && (
                            <BadgeCheck className="h-4 w-4 text-[#60A5FA] dark:text-[#FFA500]" />
                          )}
                        </span>
                      </button>

                      {user?.id !== reel.author_id && (
                        <button
                          type="button"
                          onClick={() => void toggleFollowAuthor(reel.author_id)}
                          className="rounded-lg bg-[#2563EB] dark:bg-[#FFA500] px-2.5 py-1 text-[11px] font-bold text-[#FFFFFF] dark:text-[#0B0B0B] hover:bg-[#1D4ED8] dark:hover:bg-[#F28C00] cursor-pointer"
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

                    <p className="inline-flex items-center gap-1.5 text-xs text-[#E2E8F0] dark:text-[#BDBDBD]">
                      <Music2 className="h-3.5 w-3.5 text-[#60A5FA] dark:text-[#FFA500]" />
                      <span className="truncate">{reel.audio_title || 'Original Audio'}</span>
                    </p>
                  </div>

                  {/* Right Side Action Column */}
                  <div className="pointer-events-auto flex flex-col items-center gap-4 shrink-0 pb-1">
                    <button
                      type="button"
                      onClick={() => void toggleLike(reel)}
                      className="flex flex-col items-center gap-1 cursor-pointer"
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
                      className="flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <MessageCircle className="h-7 w-7 text-[#FFFFFF]" />
                      <span className="text-[11px] font-mono tabular-nums">
                        {formatCompactCount(reel.comments_count)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleBookmark(reel)}
                      className="flex flex-col items-center gap-1 cursor-pointer"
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
                      className="flex flex-col items-center gap-1 cursor-pointer"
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
                      className="p-1 text-[#CBD5E1] dark:text-[#BDBDBD] hover:text-[#60A5FA] dark:hover:text-[#FFA500] cursor-pointer"
                    >
                      <Flag className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Comments & Nested Replies Drawer */}
      {activeCommentReel && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4">
          <div className="w-full max-w-lg rounded-t-2xl sm:rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-5 space-y-4 max-h-[85dvh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between border-b border-[#DBEAFE] dark:border-[#333333] pb-3">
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

            <div className="flex-1 overflow-y-auto space-y-4">
              {comments.length === 0 ? (
                <p className="text-xs text-[#475569] dark:text-[#BDBDBD] text-center py-6">
                  No comments yet.
                </p>
              ) : (
                comments.map((c) => {
                  const reps = repliesByComment[c.id] || [];
                  return (
                    <div key={c.id} className="space-y-2">
                      <div className="flex gap-3">
                        <img
                          src={c.author?.avatar_url || LOGO_SRC}
                          alt={c.author?.full_name || 'User'}
                          className="h-8 w-8 rounded-full object-cover bg-[#EFF6FF] dark:bg-[#0B0B0B] shrink-0"
                        />
                        <div className="flex-1">
                          <p className="text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                            {c.author?.full_name || c.author?.username || 'Member'}
                          </p>
                          <p className="text-xs text-[#475569] dark:text-[#BDBDBD] mt-0.5">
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
                            <div className="mt-2 flex gap-2">
                              <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder={t.reels.addReply}
                                className="min-w-0 flex-1 rounded-lg border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-1.5 text-xs text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void submitReply(c.id)}
                                className="shrink-0 rounded-lg bg-[#2563EB] dark:bg-[#FFA500] px-3 py-1.5 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] cursor-pointer"
                              >
                                {t.media.post}
                              </button>
                            </div>
                          )}

                          {reps.length > 0 && (
                            <div className="mt-2 space-y-2 ps-4 border-s border-[#BFDBFE] dark:border-[#333333]">
                              {reps.map((r) => (
                                <div key={r.id}>
                                  <p className="text-[11px] font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                                    {r.author?.full_name || r.author?.username || 'Member'}
                                  </p>
                                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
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

            <form onSubmit={submitComment} className="flex gap-2 pt-2 border-t border-[#DBEAFE] dark:border-[#333333]">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={t.media.writeComment}
                className="min-w-0 flex-1 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-[#2563EB] dark:bg-[#FFA500] px-3.5 sm:px-4 py-2 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] cursor-pointer"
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
