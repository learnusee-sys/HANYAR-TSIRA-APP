import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { AudioItem } from '../types/database';
import { useAuth } from './AuthContext';

export type PlaybackSpeed = 1 | 1.25 | 1.5 | 2;
export type RepeatMode = 'off' | 'all' | 'one';

interface PlayerContextValue {
  currentAudio: AudioItem | null;
  queue: AudioItem[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  speed: PlaybackSpeed;
  shuffle: boolean;
  repeatMode: RepeatMode;
  isFullPlayerOpen: boolean;
  setIsFullPlayerOpen: (open: boolean) => void;
  playAudio: (audio: AudioItem, nextQueue?: AudioItem[]) => void;
  togglePlay: () => void;
  seekTo: (seconds: number) => void;
  skipBy: (deltaSeconds: number) => void;
  playNext: () => void;
  playPrevious: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  closePlayer: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentAudio, setCurrentAudio] = useState<AudioItem | null>(null);
  const [queue, setQueue] = useState<AudioItem[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeedState] = useState<PlaybackSpeed>(1);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [isFullPlayerOpen, setIsFullPlayerOpen] = useState(false);

  const playNextRef = useRef<() => void>(() => {});

  const recordRecentlyPlayed = useCallback(
    async (audio: AudioItem, progressSeconds: number) => {
      if (!user) return;
      await supabase.from('recently_played').upsert(
        {
          user_id: user.id,
          media_type: 'audio',
          audio_id: audio.id,
          progress_seconds: Math.floor(progressSeconds),
          duration_seconds: Math.floor(audio.duration_seconds || duration || 0),
          last_played_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,audio_id' }
      );
    },
    [user, duration]
  );

  const playAudio = useCallback(
    (audio: AudioItem, nextQueue?: AudioItem[]) => {
      if (nextQueue && nextQueue.length > 0) {
        setQueue(nextQueue);
      } else {
        setQueue((prev) => (prev.some((q) => q.id === audio.id) ? prev : [audio, ...prev]));
      }

      setCurrentAudio(audio);
      setCurrentTime(0);
      setDuration(audio.duration_seconds || 0);
      setIsPlaying(true);

      const el = audioRef.current;
      if (el) {
        el.src = audio.audio_url;
        el.playbackRate = speed;
        void el.play().catch(() => {
          setIsPlaying(false);
        });
      }

      void supabase.rpc('increment_media_counter', {
        p_entity_type: 'audio',
        p_entity_id: audio.id,
      });
      void recordRecentlyPlayed(audio, 0);
    },
    [speed, recordRecentlyPlayed]
  );

  const togglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !currentAudio) return;
    if (el.paused) {
      void el.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [currentAudio]);

  const seekTo = useCallback((seconds: number) => {
    const el = audioRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(seconds, el.duration || seconds));
    el.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const skipBy = useCallback(
    (deltaSeconds: number) => {
      const el = audioRef.current;
      if (!el) return;
      seekTo((el.currentTime || 0) + deltaSeconds);
    },
    [seekTo]
  );

  const playNext = useCallback(() => {
    if (!currentAudio || queue.length === 0) return;
    if (repeatMode === 'one') {
      seekTo(0);
      void audioRef.current?.play();
      return;
    }
    if (shuffle && queue.length > 1) {
      const others = queue.filter((a) => a.id !== currentAudio.id);
      const next = others[Math.floor(Math.random() * others.length)];
      if (next) playAudio(next);
      return;
    }
    const idx = queue.findIndex((a) => a.id === currentAudio.id);
    if (idx >= 0 && idx + 1 < queue.length) {
      playAudio(queue[idx + 1]);
    } else if (repeatMode === 'all' && queue.length > 0) {
      playAudio(queue[0]);
    } else {
      setIsPlaying(false);
    }
  }, [currentAudio, queue, repeatMode, shuffle, playAudio, seekTo]);

  useEffect(() => {
    playNextRef.current = playNext;
  }, [playNext]);

  const playPrevious = useCallback(() => {
    if (!currentAudio || queue.length === 0) return;
    if ((audioRef.current?.currentTime || 0) > 4) {
      seekTo(0);
      return;
    }
    const idx = queue.findIndex((a) => a.id === currentAudio.id);
    if (idx > 0) {
      playAudio(queue[idx - 1]);
    } else if (repeatMode === 'all' && queue.length > 0) {
      playAudio(queue[queue.length - 1]);
    }
  }, [currentAudio, queue, repeatMode, playAudio, seekTo]);

  const setSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    setSpeedState(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  }, []);

  const toggleShuffle = useCallback(() => setShuffle((prev) => !prev), []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const closePlayer = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
    }
    setCurrentAudio(null);
    setIsPlaying(false);
    setIsFullPlayerOpen(false);
    setCurrentTime(0);
  }, []);

  const togglePlayRef = useRef<() => void>(() => {});
  const playPreviousRef = useRef<() => void>(() => {});
  const skipByRef = useRef<(d: number) => void>(() => {});
  const seekToRef = useRef<(s: number) => void>(() => {});

  useEffect(() => {
    togglePlayRef.current = togglePlay;
    playPreviousRef.current = playPrevious;
    skipByRef.current = skipBy;
    seekToRef.current = seekTo;
  }, [togglePlay, playPrevious, skipBy, seekTo]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!currentAudio) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }

    const fallbackArt = new URL(
      `${import.meta.env.BASE_URL}pwa-512x512.png`,
      window.location.href
    ).toString();
    const artUrl = currentAudio.cover_image_url || currentAudio.scholar?.profile_image_url || fallbackArt;

    try {
      ms.metadata = new MediaMetadata({
        title: currentAudio.title,
        artist: currentAudio.scholar?.full_name || 'Hanyar Tsira',
        album: 'Hanyar Tsira',
        artwork: [{ src: artUrl, sizes: '512x512' }],
      });
    } catch {
      // Ignore environments with restricted MediaMetadata
    }

    ms.playbackState = isPlaying ? 'playing' : 'paused';

    const safeHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on platform
      }
    };

    safeHandler('play', () => {
      if (audioRef.current?.paused) togglePlayRef.current();
    });
    safeHandler('pause', () => {
      if (audioRef.current && !audioRef.current.paused) togglePlayRef.current();
    });
    safeHandler('previoustrack', () => playPreviousRef.current());
    safeHandler('nexttrack', () => playNextRef.current());
    safeHandler('seekbackward', (details) => skipByRef.current(-(details.seekOffset || 10)));
    safeHandler('seekforward', (details) => skipByRef.current(details.seekOffset || 10));
    safeHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') seekToRef.current(details.seekTime);
    });
  }, [currentAudio, isPlaying]);

  useEffect(() => {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function' ||
      !currentAudio
    ) {
      return;
    }
    const safeDuration = Math.max(duration || currentAudio.duration_seconds || 0, 0);
    if (safeDuration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: safeDuration,
        playbackRate: speed,
        position: Math.min(currentTime, safeDuration),
      });
    } catch {
      // Ignore position state sync error
    }
  }, [currentAudio, currentTime, duration, speed]);

  useEffect(() => {
    const el = new Audio();
    el.preload = 'metadata';
    audioRef.current = el;

    const onTime = () => setCurrentTime(el.currentTime || 0);
    const onMeta = () => setDuration(el.duration || 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => playNextRef.current();

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);

    return () => {
      el.pause();
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
    };
  }, []);

  return (
    <PlayerContext.Provider
      value={{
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
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}
