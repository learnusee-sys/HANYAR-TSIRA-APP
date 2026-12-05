import type { LanguageCode } from '../types/database';
import { isSupabaseConfigured, supabase } from './supabase';

export type LiveAlertKind = 'audio' | 'video' | 'reel' | 'announcement' | 'notification';

export interface LiveAlertPayload {
  id: string;
  kind: LiveAlertKind;
  title: string;
  body: string;
  targetId?: string;
  createdAt?: string;
}

const PREF_KEY = 'ht_phone_alerts_enabled_v1';
const SEEN_CURSOR_KEY = 'ht_seen_media_cursor_v1';
const LOGO_ICON = './apple-touch-icon.png';

interface SeenCursors {
  audios?: string;
  videos?: string;
  reels?: string;
  announcements?: string;
}

function readCursors(): SeenCursors {
  try {
    const raw = localStorage.getItem(SEEN_CURSOR_KEY);
    return raw ? (JSON.parse(raw) as SeenCursors) : {};
  } catch {
    return {};
  }
}

function writeCursors(cursors: SeenCursors) {
  try {
    localStorage.setItem(SEEN_CURSOR_KEY, JSON.stringify(cursors));
  } catch {
    // ignore storage errors
  }
}

export function isPhoneNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getPhoneNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isPhoneNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export function isPhoneAlertsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const pref = localStorage.getItem(PREF_KEY);
    if (pref === '0') return false;
    return isPhoneNotificationSupported() && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

export function setPhoneAlertsEnabledPreference(enabled: boolean) {
  try {
    localStorage.setItem(PREF_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

export async function showNativePhoneNotification(payload: {
  title: string;
  body: string;
  tag?: string;
}): Promise<boolean> {
  if (!isPhoneNotificationSupported()) return false;
  if (Notification.permission !== 'granted') return false;

  const pref = (() => {
    try {
      return localStorage.getItem(PREF_KEY);
    } catch {
      return null;
    }
  })();
  if (pref === '0') return false;

  const options: NotificationOptions = {
    body: payload.body,
    icon: LOGO_ICON,
    badge: LOGO_ICON,
    tag: payload.tag || `ht-${Date.now()}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(payload.title, options);
        return true;
      }
    }
  } catch {
    // fallback to Notification constructor below
  }

  try {
    const n = new Notification(payload.title, options);
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function emitLiveAlert(alert: LiveAlertPayload, showNative = true) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<LiveAlertPayload>('ht-live-alert', { detail: alert }));
  if (showNative) {
    void showNativePhoneNotification({
      title: alert.title,
      body: alert.body,
      tag: `ht-${alert.kind}-${alert.id}`,
    });
  }
}

export async function requestPhoneAlertPermission(lang: LanguageCode): Promise<{
  granted: boolean;
  permission: NotificationPermission | 'unsupported';
}> {
  if (!isPhoneNotificationSupported()) {
    return { granted: false, permission: 'unsupported' };
  }

  let perm = Notification.permission;
  if (perm === 'default') {
    try {
      perm = await Notification.requestPermission();
    } catch {
      perm = Notification.permission;
    }
  }

  const granted = perm === 'granted';
  if (granted) {
    setPhoneAlertsEnabledPreference(true);
    const title =
      lang === 'ha'
        ? 'An kunna sanarwar Hanyar Tsira'
        : lang === 'ar'
          ? 'تم تفعيل إشعارات طريق النجاة'
          : 'Hanyar Tsira Alerts Enabled';
    const body =
      lang === 'ha'
        ? 'Za ka rika samun sanarwa a saman wayarka duk lokacin da aka saka sabon karatu, bidiyo, ko tunatarwa.'
        : lang === 'ar'
          ? 'ستصلك تنبيهات في أعلى هاتفك فور رفع أي درس صوتي أو فيديو أو تذكير جديد.'
          : 'You will now receive top-of-phone notifications whenever new audios, videos, or reminders are uploaded.';

    emitLiveAlert({
      id: `welcome-${Date.now()}`,
      kind: 'notification',
      title,
      body,
    });
  }

  return { granted, permission: perm };
}

function localizeUploadAlert(
  kind: LiveAlertKind,
  rawTitle: string,
  lang: LanguageCode
): { title: string; body: string } {
  if (lang === 'ha') {
    const headers: Record<LiveAlertKind, string> = {
      audio: 'Sabon Karatu (Audio)',
      video: 'Sabon Bidiyo',
      reel: 'Sabon Gajeren Bidiyo (Reel)',
      announcement: 'Sabuwar Sanarwa / Tunatarwa',
      notification: 'Sabuwar Sanarwa',
    };
    return {
      title: headers[kind],
      body: rawTitle || 'An dora sabon sako a Hanyar Tsira. Danna domin budewa.',
    };
  }
  if (lang === 'ar') {
    const headers: Record<LiveAlertKind, string> = {
      audio: 'درس صوتي جديد',
      video: 'فيديو جديد',
      reel: 'مقطع قصير جديد',
      announcement: 'تذكير / إعلان جديد',
      notification: 'إشعار جديد',
    };
    return {
      title: headers[kind],
      body: rawTitle || 'تم نشر محتوى جديد في تطبيق طريق النجاة.',
    };
  }
  const headers: Record<LiveAlertKind, string> = {
    audio: 'New Audio Lecture Uploaded',
    video: 'New Video Uploaded',
    reel: 'New Short Reel Uploaded',
    announcement: 'New Daily Reminder / Notice',
    notification: 'New Notification',
  };
  return {
    title: headers[kind],
    body: rawTitle || 'New content is now live on Hanyar Tsira. Tap to open.',
  };
}

export function startUploadRealtimeWatcher(opts: {
  userId: string | null;
  lang: LanguageCode;
}): () => void {
  if (!isSupabaseConfigured) return () => {};

  let active = true;
  const recentIds = new Set<string>();

  const emitOnce = (kind: LiveAlertKind, id: string, rawTitle: string, rawBody?: string) => {
    const key = `${kind}:${id}`;
    if (recentIds.has(key)) return;
    recentIds.add(key);
    if (recentIds.size > 80) {
      const first = recentIds.values().next().value;
      if (first) recentIds.delete(first);
    }
    const localized = localizeUploadAlert(kind, rawTitle, opts.lang);
    emitLiveAlert({
      id,
      kind,
      title: kind === 'notification' ? rawTitle : localized.title,
      body: kind === 'notification' ? rawBody || localized.body : localized.body,
      targetId: id,
    });
  };

  // Establish baseline cursors silently on startup so old content doesn't fire fake alerts
  const syncLatest = async (silentBaseline: boolean) => {
    if (!active) return;
    try {
      const [audRes, vidRes, reelRes, annRes] = await Promise.all([
        supabase
          .from('audios')
          .select('id, title, created_at')
          .eq('is_published', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('videos')
          .select('id, title, created_at')
          .eq('is_published', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('reels')
          .select('id, caption, created_at')
          .eq('is_published', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('announcements')
          .select('id, title, created_at')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (!active) return;
      const prev = readCursors();
      const next: SeenCursors = { ...prev };

      const checkItem = (
        key: keyof SeenCursors,
        kind: LiveAlertKind,
        row: { id: string; title?: string | null; caption?: string | null; created_at?: string | null } | null
      ) => {
        if (!row?.id || !row.created_at) return;
        const prevDate = prev[key];
        if (!prevDate) {
          next[key] = row.created_at;
          return;
        }
        if (row.created_at > prevDate) {
          next[key] = row.created_at;
          if (!silentBaseline) {
            emitOnce(kind, row.id, row.title || row.caption || '');
          }
        }
      };

      checkItem('audios', 'audio', audRes.data as { id: string; title?: string; created_at?: string } | null);
      checkItem('videos', 'video', vidRes.data as { id: string; title?: string; created_at?: string } | null);
      checkItem('reels', 'reel', reelRes.data as { id: string; caption?: string; created_at?: string } | null);
      checkItem(
        'announcements',
        'announcement',
        annRes.data as { id: string; title?: string; created_at?: string } | null
      );

      writeCursors(next);
    } catch {
      // ignore transient network errors
    }
  };

  void syncLatest(true);

  const channel = supabase.channel(`ht-live-uploads-${opts.userId || 'anon'}`);

  channel
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'audios' },
      (payload) => {
        const row = payload.new as { id?: string; title?: string; is_published?: boolean; created_at?: string };
        if (row?.id && row.is_published !== false) {
          const cur = readCursors();
          if (row.created_at) writeCursors({ ...cur, audios: row.created_at });
          emitOnce('audio', row.id, row.title || '');
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'videos' },
      (payload) => {
        const row = payload.new as { id?: string; title?: string; is_published?: boolean; created_at?: string };
        if (row?.id && row.is_published !== false) {
          const cur = readCursors();
          if (row.created_at) writeCursors({ ...cur, videos: row.created_at });
          emitOnce('video', row.id, row.title || '');
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'reels' },
      (payload) => {
        const row = payload.new as { id?: string; caption?: string; is_published?: boolean; created_at?: string };
        if (row?.id && row.is_published !== false) {
          const cur = readCursors();
          if (row.created_at) writeCursors({ ...cur, reels: row.created_at });
          emitOnce('reel', row.id, row.caption || '');
        }
      }
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'announcements' },
      (payload) => {
        const row = payload.new as { id?: string; title?: string; is_active?: boolean; created_at?: string };
        if (row?.id && row.is_active !== false) {
          const cur = readCursors();
          if (row.created_at) writeCursors({ ...cur, announcements: row.created_at });
          emitOnce('announcement', row.id, row.title || '');
        }
      }
    );

  if (opts.userId) {
    channel.on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${opts.userId}`,
      },
      (payload) => {
        const row = payload.new as { id?: string; title?: string; body?: string | null };
        if (row?.id && row.title) {
          emitOnce('notification', row.id, row.title, row.body || undefined);
        }
      }
    );
  }

  channel.subscribe();

  // Resilient 45s poll + focus check fallback
  const interval = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void syncLatest(false);
    }
  }, 45_000);

  const onFocus = () => {
    void syncLatest(false);
  };
  window.addEventListener('focus', onFocus);

  return () => {
    active = false;
    window.clearInterval(interval);
    window.removeEventListener('focus', onFocus);
    void supabase.removeChannel(channel);
  };
}
