import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Edit3,
  MessageCircle,
  Settings,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { AppRoute } from '../components/Layout';
import { useAuth } from '../context/AuthContext';
import { formatCompactCount, supabase, uploadStorageFile } from '../lib/supabase';
import type { Playlist, Profile, ReelItem } from '../types/database';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;

export function ProfilePage({
  viewedUserId,
  onNavigate,
  onOpenConversation,
}: {
  viewedUserId: string | null;
  onNavigate: (route: AppRoute) => void;
  onOpenConversation: (conversationId: string) => void;
}) {
  const { user, profile: myProfile, refreshProfile, t, requireAuth } = useAuth();
  const targetId = viewedUserId || user?.id || null;
  const isOwn = Boolean(user && targetId === user.id);

  const [viewedProfile, setViewedProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<'reels' | 'saved' | 'drafts' | 'playlists'>('reels');
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [savedReels, setSavedReels] = useState<ReelItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [draftsCount, setDraftsCount] = useState(0);
  const [isFollowing, setIsFollowing] = useState(false);
  const [isBlocked, setIsBlocked] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  // Edit profile state
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    if (!targetId) return;
    let active = true;
    async function load() {
      const [profRes, reelRes, plRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', targetId).maybeSingle(),
        supabase
          .from('reels')
          .select('*')
          .eq('author_id', targetId)
          .eq('status', 'published')
          .order('created_at', { ascending: false }),
        supabase
          .from('playlists')
          .select('*')
          .eq('owner_id', targetId)
          .order('created_at', { ascending: false }),
      ]);
      if (!active) return;
      const p = (profRes.data as Profile) || (isOwn ? myProfile : null);
      setViewedProfile(p);
      setReels((reelRes.data as ReelItem[]) || []);
      setPlaylists((plRes.data as Playlist[]) || []);

      if (p) {
        setFullName(p.full_name || '');
        setUsername(p.username || '');
        setBio(p.bio || '');
        setLocation(p.location || '');
      }

      if (isOwn && user) {
        const [bmRes, drRes] = await Promise.all([
          supabase
            .from('bookmarks')
            .select('reel:reels(*)')
            .eq('user_id', user.id)
            .not('reel_id', 'is', null),
          supabase
            .from('reel_drafts')
            .select('id', { count: 'exact', head: true })
            .eq('author_id', user.id),
        ]);
        if (active) {
          const list = ((bmRes.data || []) as unknown as { reel: ReelItem | null }[])
            .map((r) => r.reel)
            .filter(Boolean) as ReelItem[];
          setSavedReels(list);
          setDraftsCount(drRes.count || 0);
        }
      } else if (user && targetId) {
        const [folRes, blkRes] = await Promise.all([
          supabase
            .from('followers')
            .select('id')
            .eq('follower_id', user.id)
            .eq('following_id', targetId)
            .maybeSingle(),
          supabase
            .from('blocked_users')
            .select('id')
            .eq('blocker_id', user.id)
            .eq('blocked_id', targetId)
            .maybeSingle(),
        ]);
        if (active) {
          setIsFollowing(Boolean(folRes.data));
          setIsBlocked(Boolean(blkRes.data));
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [targetId, isOwn, myProfile, user]);

  if (!targetId) {
    return (
      <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-10 text-center space-y-4">
        <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.auth.signInRequiredDesc}</p>
        <button
          type="button"
          onClick={() => requireAuth()}
          className="rounded-xl bg-[#2563EB] dark:bg-[#FFA500] px-6 py-2.5 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] hover:bg-[#1D4ED8] dark:hover:bg-[#F28C00] cursor-pointer"
        >
          {t.auth.signInWithGoogle}
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setEditError(null);
    try {
      let nextAvatar = viewedProfile?.avatar_url || null;
      if (avatarFile) {
        const clean = avatarFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const up = await uploadStorageFile('avatars', `${user.id}/${Date.now()}_${clean}`, avatarFile);
        if (up.error || !up.publicUrl) throw new Error(up.error || 'Avatar upload failed');
        nextAvatar = up.publicUrl;
      }

      const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (cleanUsername) {
        await supabase
          .from('usernames')
          .upsert({ user_id: user.id, username: cleanUsername }, { onConflict: 'user_id' });
      }

      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim() || null,
          username: cleanUsername || null,
          bio: bio.trim() || null,
          location: location.trim() || null,
          avatar_url: nextAvatar,
        })
        .eq('id', user.id);
      if (error) throw error;

      await refreshProfile();
      setEditOpen(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  };

  const toggleFollow = async () => {
    if (!requireAuth() || !user || !viewedProfile) return;
    if (isFollowing) {
      await supabase
        .from('followers')
        .delete()
        .eq('follower_id', user.id)
        .eq('following_id', viewedProfile.id);
      setIsFollowing(false);
    } else {
      await supabase.from('followers').insert({ follower_id: user.id, following_id: viewedProfile.id });
      setIsFollowing(true);
    }
  };

  const toggleBlock = async () => {
    if (!requireAuth() || !user || !viewedProfile) return;
    if (isBlocked) {
      await supabase
        .from('blocked_users')
        .delete()
        .eq('blocker_id', user.id)
        .eq('blocked_id', viewedProfile.id);
      setIsBlocked(false);
    } else {
      await supabase.from('blocked_users').insert({ blocker_id: user.id, blocked_id: viewedProfile.id });
      setIsBlocked(true);
    }
  };

  const startDm = async () => {
    if (!requireAuth() || !user || !viewedProfile) return;
    const { data: created } = await supabase
      .from('conversations')
      .insert({ is_group: false, created_by: user.id })
      .select('id')
      .single();
    if (created) {
      await supabase.from('conversation_participants').insert([
        { conversation_id: created.id, user_id: user.id },
        { conversation_id: created.id, user_id: viewedProfile.id },
      ]);
      onOpenConversation(created.id);
    }
  };

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717]">
        <div className="h-32 sm:h-40 w-full bg-gradient-to-r from-[#1E3A8A] to-[#2563EB] dark:from-[#0B0B0B] dark:to-[#171717] relative">
          {viewedProfile?.cover_url && (
            <img src={viewedProfile.cover_url} alt="Cover" className="h-full w-full object-cover opacity-80" />
          )}
        </div>
        <div className="px-4 sm:px-6 pb-5 sm:pb-6">
          <div className="-mt-10 sm:-mt-12 flex flex-wrap items-end justify-between gap-4">
            <img
              src={viewedProfile?.avatar_url || LOGO_SRC}
              alt={viewedProfile?.full_name || 'Member'}
              className="h-20 w-20 sm:h-24 sm:w-24 rounded-full border-4 border-[#FFFFFF] dark:border-[#171717] bg-[#EFF6FF] dark:bg-[#0B0B0B] object-cover relative z-10 shadow-sm"
            />
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {isOwn ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] dark:bg-[#FFA500] px-4 py-2 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] hover:bg-[#1D4ED8] dark:hover:bg-[#F28C00] whitespace-nowrap cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{t.social.editProfile}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('settings')}
                    aria-label={t.nav.settings}
                    className="rounded-xl border border-[#BFDBFE] dark:border-[#333333] p-2 text-[#475569] dark:text-[#BDBDBD] hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void toggleFollow()}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                      isFollowing
                        ? 'border border-[#BFDBFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] text-[#1D4ED8] dark:text-[#FFFFFF]'
                        : 'bg-[#2563EB] dark:bg-[#FFA500] text-[#FFFFFF] dark:text-[#0B0B0B]'
                    }`}
                  >
                    {isFollowing ? <UserCheck className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                    <span>{isFollowing ? t.scholars.following : t.scholars.follow}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void startDm()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#BFDBFE] dark:border-[#333333] px-4 py-2 text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500] whitespace-nowrap cursor-pointer"
                  >
                    <MessageCircle className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
                    <span>{t.social.messageUser}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleBlock()}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#BFDBFE] dark:border-[#333333] px-3 py-2 text-xs font-semibold text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] whitespace-nowrap cursor-pointer"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    <span>{isBlocked ? t.social.unblockUser : t.social.blockUser}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <h1 className="flex items-center gap-1.5 font-display text-xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              <span>{viewedProfile?.full_name || 'Hanyar Tsira Member'}</span>
              {viewedProfile?.is_verified && <BadgeCheck className="h-5 w-5 text-[#2563EB] dark:text-[#FFA500]" />}
            </h1>
            {viewedProfile?.username && (
              <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">@{viewedProfile.username}</p>
            )}
            {viewedProfile?.bio && (
              <p className="text-sm text-[#475569] dark:text-[#BDBDBD] max-w-2xl">{viewedProfile.bio}</p>
            )}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs tabular-nums">
              <span>
                <strong className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                  {formatCompactCount(viewedProfile?.followers_count || 0)}
                </strong>{' '}
                <span className="text-[#475569] dark:text-[#BDBDBD]">{t.social.followers}</span>
              </span>
              <span>
                <strong className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                  {formatCompactCount(viewedProfile?.following_count || 0)}
                </strong>{' '}
                <span className="text-[#475569] dark:text-[#BDBDBD]">{t.social.following}</span>
              </span>
              <span>
                <strong className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                  {formatCompactCount(viewedProfile?.likes_count || 0)}
                </strong>{' '}
                <span className="text-[#475569] dark:text-[#BDBDBD]">{t.social.likes}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto no-scrollbar gap-2 border-b border-[#DBEAFE] dark:border-[#333333] pb-3">
        <button
          type="button"
          onClick={() => setTab('reels')}
          className={`shrink-0 min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
            tab === 'reels'
              ? 'bg-[#2563EB] dark:bg-[#FFA500] text-[#FFFFFF] dark:text-[#0B0B0B]'
              : 'text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFFFFF]'
          }`}
        >
          {t.nav.reels} ({reels.length})
        </button>
        {isOwn && (
          <>
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`shrink-0 min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
                tab === 'saved'
                  ? 'bg-[#2563EB] dark:bg-[#FFA500] text-[#FFFFFF] dark:text-[#0B0B0B]'
                  : 'text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFFFFF]'
              }`}
            >
              {t.social.saved} ({savedReels.length})
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reels')}
              className="shrink-0 min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] whitespace-nowrap cursor-pointer"
            >
              {t.reels.drafts} ({draftsCount})
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setTab('playlists')}
          className={`shrink-0 min-h-[40px] rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${
            tab === 'playlists'
              ? 'bg-[#2563EB] dark:bg-[#FFA500] text-[#FFFFFF] dark:text-[#0B0B0B]'
              : 'text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFFFFF]'
          }`}
        >
          {t.home.playlists} ({playlists.length})
        </button>
      </div>

      {tab === 'reels' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {reels.length === 0 ? (
            <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">{t.reels.noReels}</p>
          ) : (
            reels.map((r) => (
              <div key={r.id} className="aspect-[9/16] overflow-hidden rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#0B0B0B]">
                <video src={r.video_url} poster={r.thumbnail_url || undefined} controls playsInline className="h-full w-full object-cover" />
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'saved' && isOwn && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {savedReels.length === 0 ? (
            <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">No saved reels yet.</p>
          ) : (
            savedReels.map((r) => (
              <div key={r.id} className="aspect-[9/16] overflow-hidden rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#0B0B0B]">
                <video src={r.video_url} poster={r.thumbnail_url || undefined} controls playsInline className="h-full w-full object-cover" />
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'playlists' && (
        <div className="grid gap-3 sm:grid-cols-2">
          {playlists.length === 0 ? (
            <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">No playlists created yet.</p>
          ) : (
            playlists.map((pl) => (
              <div
                key={pl.id}
                className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4"
              >
                <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">{pl.title}</p>
                <p className="text-xs text-[#475569] dark:text-[#BDBDBD] tabular-nums">
                  {pl.items_count} items
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-md min-w-0 max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                {t.social.editProfile}
              </h2>
              <button type="button" onClick={() => setEditOpen(false)} className="text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="block space-y-1 min-w-0">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                Profile Photo
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                className="block w-full max-w-full min-w-0 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#BDBDBD]"
              />
            </label>
            <input
              type="text"
              size={1}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="w-full max-w-full min-w-0 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3.5 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
            />
            <input
              type="text"
              size={1}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="username"
              className="w-full max-w-full min-w-0 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3.5 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
            />
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Bio"
              className="w-full max-w-full min-w-0 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3.5 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
            />
            <input
              type="text"
              size={1}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location"
              className="w-full max-w-full min-w-0 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3.5 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
            />
            {editError && <p className="text-xs font-medium text-[#2563EB] dark:text-[#FFA500]">{editError}</p>}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#2563EB] dark:bg-[#FFA500] py-2.5 text-xs font-bold text-[#FFFFFF] dark:text-[#0B0B0B] hover:bg-[#1D4ED8] dark:hover:bg-[#F28C00] cursor-pointer"
            >
              {saving ? 'Saving...' : t.social.saveChanges}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
