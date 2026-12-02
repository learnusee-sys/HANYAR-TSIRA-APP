import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  Download,
  Heart,
  ListMusic,
  Maximize,
  Minimize,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { type PlaybackSpeed, usePlayer } from '../context/PlayerContext';
import { formatDuration, supabase } from '../lib/supabase';
import type { Playlist } from '../types/database';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;
const SPEEDS: PlaybackSpeed[] = [1, 1.25, 1.5, 2];

export function AddToPlaylistModal({
  mediaType,
  mediaId,
  onClose,
}: {
  mediaType: 'audio' | 'video';
  mediaId: string;
  onClose: () => void;
}) {
  const { user, t } = useAuth();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    supabase
      .from('playlists')
      .select('*')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (active) {
          setPlaylists((data as Playlist[]) || []);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [user]);

  const handleAdd = async (playlistId: string) => {
    if (!user) return;
    setSaving(true);
    const { error } =
      mediaType === 'audio'
        ? await supabase
            .from('playlist_items')
            .insert({ playlist_id: playlistId, audio_id: mediaId, added_by: user.id })
        : await supabase
            .from('playlist_items')
            .insert({ playlist_id: playlistId, video_id: mediaId, added_by: user.id });
    setSaving(false);
    if (error) {
      setFeedback(error.message.includes('duplicate') ? 'Already in playlist.' : error.message);
    } else {
      setFeedback('Added to playlist.');
      window.setTimeout(onClose, 700);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newTitle.trim()) return;
    setSaving(true);
    const { data, error } = await supabase
      .from('playlists')
      .insert({
        owner_id: user.id,
        title: newTitle.trim(),
        media_type: mediaType,
        is_public: true,
        is_official: false,
      })
      .select('*')
      .single();
    if (!error && data) {
      await handleAdd((data as Playlist).id);
    } else {
      setSaving(false);
      setFeedback(error?.message || 'Unable to create playlist.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#0B0B0B] dark:text-[#FFFFFF]">
            {t.media.addToPlaylist}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#525252] dark:text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="flex gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={t.media.playlistTitlePlaceholder}
            className="flex-1 rounded-lg border border-[#D4D4D4] dark:border-[#333333] bg-[#F8F8F8] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0B0B0B] dark:text-[#FFFFFF] focus:border-[#FFA500] focus:outline-none"
          />
          <button
            type="submit"
            disabled={saving || !newTitle.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-[#FFA500] px-3 py-2 text-xs font-semibold text-[#0B0B0B] hover:bg-[#F28C00] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{t.media.createPlaylist}</span>
          </button>
        </form>

        {feedback && <p className="text-xs font-medium text-[#FFA500]">{feedback}</p>}

        <div className="max-h-56 overflow-y-auto space-y-2">
          {loading ? (
            <p className="text-xs text-[#737373] dark:text-[#BDBDBD]">Loading...</p>
          ) : playlists.length === 0 ? (
            <p className="text-xs text-[#737373] dark:text-[#BDBDBD]">
              No playlists yet. Create one above.
            </p>
          ) : (
            playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                disabled={saving}
                onClick={() => void handleAdd(pl.id)}
                className="w-full flex items-center justify-between rounded-lg border border-[#E5E5E5] dark:border-[#333333] bg-[#FAFAFA] dark:bg-[#0B0B0B] px-4 py-3 text-start hover:border-[#FFA500] transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#0B0B0B] dark:text-[#FFFFFF]">
                    {pl.title}
                  </p>
                  <p className="text-xs text-[#737373] dark:text-[#BDBDBD] tabular-nums">
                    {pl.items_count} items
                  </p>
                </div>
                <Plus className="h-4 w-4 text-[#FFA500]" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function PersistentAudioPlayer() {
  const { t, user, requireAuth } = useAuth();
  const {
    currentAudio,
    queue,
    isPlaying,
    currentTime,
    duration,
    speed,
    shuffle,
    repeatMode,
    isFullPlayerOpen,
    setIsFullPlayerOpen,
    playAudio,
    togglePlay,
    seekTo,
    skipBy,
    playNext,
    playPrevious,
    setSpeed,
    toggleShuffle,
    cycleRepeat,
    closePlayer,
  } = usePlayer();

  const [isFavorite, setIsFavorite] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [showPlaylistModal, setShowPlaylistModal] = useState(false);

  useEffect(() => {
    if (!currentAudio || !user) {
      setIsFavorite(false);
      setIsBookmarked(false);
      return;
    }
    let active = true;
    Promise.all([
      supabase
        .from('media_favorites')
        .select('id')
        .eq('user_id', user.id)
        .eq('audio_id', currentAudio.id)
        .maybeSingle(),
      supabase
        .from('bookmarks')
        .select('id')
        .eq('user_id', user.id)
        .eq('audio_id', currentAudio.id)
        .maybeSingle(),
    ]).then(([favRes, bmRes]) => {
      if (!active) return;
      setIsFavorite(Boolean(favRes.data));
      setIsBookmarked(Boolean(bmRes.data));
    });
    return () => {
      active = false;
    };
  }, [currentAudio, user]);

  if (!currentAudio) return null;

  const toggleFavorite = async () => {
    if (!requireAuth() || !user) return;
    if (isFavorite) {
      await supabase
        .from('media_favorites')
        .delete()
        .eq('user_id', user.id)
        .eq('audio_id', currentAudio.id);
      setIsFavorite(false);
    } else {
      await supabase.from('media_favorites').insert({
        user_id: user.id,
        media_type: 'audio',
        audio_id: currentAudio.id,
      });
      setIsFavorite(true);
    }
  };

  const toggleBookmark = async () => {
    if (!requireAuth() || !user) return;
    if (isBookmarked) {
      await supabase
        .from('bookmarks')
        .delete()
        .eq('user_id', user.id)
        .eq('audio_id', currentAudio.id);
      setIsBookmarked(false);
    } else {
      await supabase.from('bookmarks').insert({
        user_id: user.id,
        item_type: 'audio',
        audio_id: currentAudio.id,
      });
      setIsBookmarked(true);
    }
  };

  const progressMax = Math.max(duration || currentAudio.duration_seconds || 1, 1);

  return (
    <>
      {/* Persistent Mini Audio Player */}
      {!isFullPlayerOpen && (
        <div className="fixed bottom-16 lg:bottom-4 left-3 right-3 lg:left-auto lg:right-6 lg:w-[420px] z-30 rounded-xl border border-[#333333] bg-[#171717] text-[#FFFFFF] shadow-xl">
          <div className="h-0.5 w-full bg-[#333333] rounded-t-xl overflow-hidden">
            <div
              className="h-full bg-[#FFA500] transition-all duration-150"
              style={{ width: `${Math.min(100, (currentTime / progressMax) * 100)}%` }}
            />
          </div>
          <div className="flex items-center gap-3 px-3 py-2.5">
            <button
              type="button"
              onClick={() => setIsFullPlayerOpen(true)}
              className="flex flex-1 min-w-0 items-center gap-3 text-start cursor-pointer"
            >
              <img
                src={currentAudio.cover_image_url || LOGO_SRC}
                alt={currentAudio.title}
                className="h-11 w-11 rounded-lg object-cover bg-[#0B0B0B] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#FFFFFF]">
                  {currentAudio.title}
                </p>
                <p className="truncate text-xs text-[#BDBDBD]">
                  {currentAudio.scholar?.full_name || 'Hanyar Tsira'} ·{' '}
                  <span className="tabular-nums">
                    {formatDuration(currentTime)} / {formatDuration(progressMax)}
                  </span>
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? t.media.pause : t.media.play}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#FFA500] text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer shrink-0"
            >
              {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ms-0.5" />}
            </button>

            <button
              type="button"
              onClick={closePlayer}
              aria-label="Close player"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#BDBDBD] hover:text-[#FFFFFF] cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full Audio Player Modal */}
      {isFullPlayerOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#0B0B0B] text-[#FFFFFF] overflow-y-auto">
          <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-between px-6 py-6 gap-6">
            {/* Top Bar */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsFullPlayerOpen(false)}
                aria-label="Minimize player"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#BDBDBD] hover:text-[#FFFFFF] cursor-pointer"
              >
                <ChevronDown className="h-6 w-6" />
              </button>
              <span className="text-sm font-semibold text-[#BDBDBD]">Audio Player</span>
              <button
                type="button"
                onClick={() => setShowQueue((prev) => !prev)}
                aria-label={t.media.queue}
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg cursor-pointer ${
                  showQueue ? 'text-[#FFA500]' : 'text-[#BDBDBD] hover:text-[#FFFFFF]'
                }`}
              >
                <ListMusic className="h-5 w-5" />
              </button>
            </div>

            {showQueue ? (
              <div className="flex-1 rounded-2xl border border-[#333333] bg-[#171717] p-4 space-y-2 overflow-y-auto max-h-[420px]">
                <h3 className="text-sm font-bold text-[#FFA500] px-2 pb-2 border-b border-[#333333]">
                  {t.media.queue} ({queue.length})
                </h3>
                {queue.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => playAudio(item)}
                    className={`w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-start transition-colors cursor-pointer ${
                      item.id === currentAudio.id
                        ? 'bg-[#FFA500]/15 text-[#FFA500]'
                        : 'hover:bg-[#0B0B0B] text-[#FFFFFF]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{item.title}</p>
                      <p className="truncate text-xs text-[#BDBDBD]">
                        {item.scholar?.full_name || 'Hanyar Tsira'}
                      </p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#BDBDBD] ms-3">
                      {formatDuration(item.duration_seconds)}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center text-center gap-6 my-auto">
                <div className="h-56 w-56 sm:h-64 sm:w-64 overflow-hidden rounded-2xl border border-[#333333] bg-[#171717] flex items-center justify-center p-3">
                  <img
                    src={currentAudio.cover_image_url || LOGO_SRC}
                    alt={currentAudio.title}
                    className="h-full w-full rounded-xl object-contain"
                  />
                </div>
                <div className="space-y-1 max-w-md">
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#FFFFFF]">
                    {currentAudio.title}
                  </h2>
                  <p className="text-sm text-[#BDBDBD]">
                    {currentAudio.scholar?.full_name || 'Hanyar Tsira'}
                  </p>
                </div>
              </div>
            )}

            {/* Seek Bar & Controls */}
            <div className="space-y-5">
              <div className="space-y-1.5">
                <input
                  type="range"
                  min={0}
                  max={progressMax}
                  value={Math.min(currentTime, progressMax)}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  aria-label="Audio progress"
                  className="w-full accent-[#FFA500] cursor-pointer"
                />
                <div className="flex justify-between text-xs font-mono tabular-nums text-[#BDBDBD]">
                  <span>{formatDuration(currentTime)}</span>
                  <span>{formatDuration(progressMax)}</span>
                </div>
              </div>

              {/* Primary Playback Row */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleShuffle}
                  aria-label={t.media.shuffle}
                  className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg cursor-pointer ${
                    shuffle ? 'text-[#FFA500]' : 'text-[#BDBDBD] hover:text-[#FFFFFF]'
                  }`}
                >
                  <Shuffle className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={playPrevious}
                  aria-label="Previous"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#FFFFFF] hover:text-[#FFA500] cursor-pointer"
                >
                  <SkipBack className="h-6 w-6" />
                </button>

                <button
                  type="button"
                  onClick={() => skipBy(-10)}
                  aria-label="Skip backward 10 seconds"
                  className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center rounded-lg text-[#BDBDBD] hover:text-[#FFFFFF] cursor-pointer"
                >
                  <RotateCcw className="h-5 w-5" />
                  <span className="text-[10px] font-mono">10</span>
                </button>

                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? t.media.pause : t.media.play}
                  className="h-14 w-14 flex items-center justify-center rounded-full bg-[#FFA500] text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer shrink-0"
                >
                  {isPlaying ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 ms-0.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => skipBy(10)}
                  aria-label="Skip forward 10 seconds"
                  className="min-h-[44px] min-w-[44px] flex flex-col items-center justify-center rounded-lg text-[#BDBDBD] hover:text-[#FFFFFF] cursor-pointer"
                >
                  <RotateCw className="h-5 w-5" />
                  <span className="text-[10px] font-mono">10</span>
                </button>

                <button
                  type="button"
                  onClick={playNext}
                  aria-label="Next"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#FFFFFF] hover:text-[#FFA500] cursor-pointer"
                >
                  <SkipForward className="h-6 w-6" />
                </button>

                <button
                  type="button"
                  onClick={cycleRepeat}
                  aria-label={t.media.repeat}
                  className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg cursor-pointer ${
                    repeatMode !== 'off' ? 'text-[#FFA500]' : 'text-[#BDBDBD] hover:text-[#FFFFFF]'
                  }`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="h-5 w-5" />
                  ) : (
                    <Repeat className="h-5 w-5" />
                  )}
                </button>
              </div>

              {/* Speed, Repeat Label, Favorite, Bookmark, Playlist, Download */}
              <div className="space-y-3 rounded-2xl border border-[#333333] bg-[#171717] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[#BDBDBD]">{t.media.speed}</span>
                  <div className="flex items-center gap-1.5">
                    {SPEEDS.map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setSpeed(sp)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-mono font-semibold cursor-pointer transition-colors ${
                          speed === sp
                            ? 'bg-[#FFA500] text-[#0B0B0B]'
                            : 'bg-[#0B0B0B] text-[#BDBDBD] hover:text-[#FFFFFF]'
                        }`}
                      >
                        {sp.toFixed(sp === 1 || sp === 2 ? 1 : 2).replace(/\.00$/, '.0')}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#333333]">
                  <button
                    type="button"
                    onClick={() => void toggleFavorite()}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                      isFavorite ? 'text-[#FFA500]' : 'text-[#BDBDBD] hover:text-[#FFFFFF]'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${isFavorite ? 'fill-[#FFA500]' : ''}`} />
                    <span>{t.media.favorite}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleBookmark()}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                      isBookmarked ? 'text-[#FFA500]' : 'text-[#BDBDBD] hover:text-[#FFFFFF]'
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-[#FFA500]' : ''}`} />
                    <span>{t.media.bookmark}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (requireAuth()) setShowPlaylistModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t.media.addToPlaylist}</span>
                  </button>

                  {currentAudio.is_downloadable && (
                    <a
                      href={currentAudio.audio_url}
                      download
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#BDBDBD] hover:text-[#FFA500]"
                    >
                      <Download className="h-4 w-4" />
                      <span>{t.media.download}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPlaylistModal && (
        <AddToPlaylistModal
          mediaType="audio"
          mediaId={currentAudio.id}
          onClose={() => setShowPlaylistModal(false)}
        />
      )}
    </>
  );
}

export function CustomVideoPlayer({
  src,
  poster,
  resolution,
  onProgressSeconds,
}: {
  src: string;
  poster?: string | null;
  resolution?: string | null;
  onProgressSeconds?: (sec: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
    } else {
      v.pause();
    }
  };

  const skip = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.currentTime + delta, v.duration || 0));
  };

  const changeSpeed = () => {
    const idx = SPEEDS.indexOf(speed);
    const next = SPEEDS[(idx + 1) % SPEEDS.length];
    setSpeed(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden rounded-2xl border border-[#333333] bg-[#0B0B0B]"
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster || undefined}
        playsInline
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={() => {
          const t = videoRef.current?.currentTime || 0;
          setCurrentTime(t);
          onProgressSeconds?.(t);
        }}
        onLoadedMetadata={() => setDuration(videoRef.current?.duration || 0)}
        className="aspect-video w-full bg-[#0B0B0B] object-contain cursor-pointer"
      />

      {resolution && (
        <span className="absolute top-3 end-3 rounded border border-[#FFFFFF]/30 bg-[#0B0B0B]/80 px-2 py-0.5 text-[11px] font-mono font-semibold text-[#FFFFFF]">
          {resolution}
        </span>
      )}

      <div className="bg-gradient-to-t from-[#0B0B0B] via-[#0B0B0B]/90 to-[#0B0B0B]/70 px-4 py-3 space-y-2">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-[#BDBDBD]">
            {formatDuration(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(duration, 1)}
            value={Math.min(currentTime, Math.max(duration, 1))}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (videoRef.current) videoRef.current.currentTime = next;
              setCurrentTime(next);
            }}
            aria-label="Video timeline"
            className="flex-1 accent-[#FFA500] cursor-pointer"
          />
          <span className="text-xs font-mono tabular-nums text-[#BDBDBD]">
            {formatDuration(duration)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => skip(-10)}
              aria-label="Back 10 seconds"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#FFFFFF] hover:text-[#FFA500] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#FFA500] text-[#0B0B0B] hover:bg-[#F28C00] cursor-pointer"
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ms-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => skip(10)}
              aria-label="Forward 10 seconds"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#FFFFFF] hover:text-[#FFA500] cursor-pointer"
            >
              <RotateCw className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={changeSpeed}
              className="rounded-lg border border-[#333333] px-2.5 py-1 text-xs font-mono font-semibold text-[#FFFFFF] hover:border-[#FFA500] cursor-pointer"
            >
              {speed}x
            </button>
            <button
              type="button"
              onClick={() => {
                setMuted((m) => {
                  if (videoRef.current) videoRef.current.muted = !m;
                  return !m;
                });
              }}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#FFFFFF] hover:text-[#FFA500] cursor-pointer"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label="Fullscreen"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#FFFFFF] hover:text-[#FFA500] cursor-pointer"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
