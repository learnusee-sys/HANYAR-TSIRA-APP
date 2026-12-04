import type { AudioItem } from '../types/database';

const OFFLINE_AUDIO_CACHE_NAME = 'hanyar-tsira-offline-audio-v1';
const OFFLINE_AUDIO_META_KEY = 'ht_offline_audios_v1';
const AUTO_SAVE_OFFLINE_KEY = 'ht_auto_save_offline_audio';

export interface OfflineAudioEntry {
  audio: AudioItem;
  savedAt: string;
  byteSize: number;
}

export function normalizeMediaUrl(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (
      parsed.hostname === 'dropbox.com' ||
      parsed.hostname.endsWith('.dropbox.com')
    ) {
      parsed.searchParams.delete('dl');
      parsed.searchParams.set('raw', '1');
    }
    return parsed.href;
  } catch {
    try {
      return encodeURI(trimmed);
    } catch {
      return trimmed;
    }
  }
}

export function isAutoOfflineEnabled(): boolean {
  try {
    return localStorage.getItem(AUTO_SAVE_OFFLINE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAutoOfflineEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_SAVE_OFFLINE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage quota errors
  }
}

function readOfflineMetaMap(): Record<string, OfflineAudioEntry> {
  try {
    const raw = localStorage.getItem(OFFLINE_AUDIO_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OfflineAudioEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeOfflineMetaMap(map: Record<string, OfflineAudioEntry>): void {
  try {
    localStorage.setItem(OFFLINE_AUDIO_META_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getSavedOfflineAudios(): OfflineAudioEntry[] {
  const map = readOfflineMetaMap();
  return Object.values(map).sort(
    (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
  );
}

export function getSavedOfflineAudioIds(): Set<string> {
  const map = readOfflineMetaMap();
  return new Set(Object.keys(map));
}

export function isAudioSavedOffline(audioId: string): boolean {
  const map = readOfflineMetaMap();
  return Boolean(map[audioId]);
}

export function getTotalOfflineBytes(): number {
  return getSavedOfflineAudios().reduce((sum, entry) => sum + (entry.byteSize || 0), 0);
}

export async function cacheAudioOffline(
  audio: AudioItem
): Promise<{ ok: boolean; reason?: string; entry?: OfflineAudioEntry }> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { ok: false, reason: 'Offline storage is not supported on this browser.' };
  }

  const normalizedUrl = normalizeMediaUrl(audio.audio_url);
  if (!normalizedUrl) {
    return { ok: false, reason: 'Invalid audio URL.' };
  }

  try {
    const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
    const existing = await cache.match(normalizedUrl);
    if (existing) {
      const existingBlob = await existing.clone().blob();
      const entry: OfflineAudioEntry = {
        audio,
        savedAt: readOfflineMetaMap()[audio.id]?.savedAt || new Date().toISOString(),
        byteSize: existingBlob.size || audio.file_size_bytes || 0,
      };
      const map = readOfflineMetaMap();
      map[audio.id] = entry;
      writeOfflineMetaMap(map);
      return { ok: true, entry };
    }

    const response = await fetch(normalizedUrl, {
      mode: 'cors',
      credentials: 'omit',
      cache: 'default',
    });

    if (!response.ok) {
      return { ok: false, reason: `Download failed (${response.status}).` };
    }

    const blob = await response.clone().blob();
    if (!blob.size) {
      return { ok: false, reason: 'Audio file is empty.' };
    }

    await cache.put(normalizedUrl, response);

    const entry: OfflineAudioEntry = {
      audio,
      savedAt: new Date().toISOString(),
      byteSize: blob.size || audio.file_size_bytes || 0,
    };
    const map = readOfflineMetaMap();
    map[audio.id] = entry;
    writeOfflineMetaMap(map);

    return { ok: true, entry };
  } catch (err) {
    return {
      ok: false,
      reason:
        err instanceof Error
          ? err.message
          : 'Could not save audio offline (source server blocked offline caching).',
    };
  }
}

export async function getOfflineAudioObjectUrl(audioUrl: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  const normalizedUrl = normalizeMediaUrl(audioUrl);
  if (!normalizedUrl) return null;

  try {
    const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
    const match = (await cache.match(normalizedUrl)) || (await cache.match(audioUrl));
    if (!match) return null;
    const blob = await match.blob();
    if (!blob || blob.size === 0) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function removeOfflineAudio(audioId: string): Promise<void> {
  const map = readOfflineMetaMap();
  const entry = map[audioId];
  if (entry && typeof window !== 'undefined' && 'caches' in window) {
    try {
      const cache = await caches.open(OFFLINE_AUDIO_CACHE_NAME);
      const normalizedUrl = normalizeMediaUrl(entry.audio.audio_url);
      if (normalizedUrl) await cache.delete(normalizedUrl);
      if (entry.audio.audio_url) await cache.delete(entry.audio.audio_url);
    } catch {
      // Ignore cache delete failure
    }
  }
  delete map[audioId];
  writeOfflineMetaMap(map);
}

export async function clearAllOfflineAudios(): Promise<void> {
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      await caches.delete(OFFLINE_AUDIO_CACHE_NAME);
    } catch {
      // Ignore cache delete failure
    }
  }
  writeOfflineMetaMap({});
}
