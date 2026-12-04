import { normalizeMediaUrl } from './offlineAudio';

export type ResolvedMediaResult =
  | {
      kind: 'direct';
      src: string;
      platform: string;
      originalUrl: string;
    }
  | {
      kind: 'iframe';
      embedUrl: string;
      platform: string;
      originalUrl: string;
    }
  | {
      kind: 'external';
      platform: string;
      originalUrl: string;
    };

export function resolveSocialVideoUrl(raw: string | null | undefined): ResolvedMediaResult {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { kind: 'direct', src: '', platform: 'Video', originalUrl: '' };
  }

  let u: URL;
  try {
    u = new URL(trimmed, window.location.origin);
  } catch {
    return {
      kind: 'direct',
      src: normalizeMediaUrl(trimmed),
      platform: 'Video',
      originalUrl: trimmed,
    };
  }

  const host = u.hostname.replace(/^(www\.|m\.|mobile\.)/i, '').toLowerCase();
  const path = u.pathname;

  // 1. Direct video file extensions or known direct-stream hosts
  if (
    /\.(mp4|webm|mov|m4v|ogg|ogv|m3u8)(\?.*)?$/i.test(path) ||
    host.endsWith('supabase.co') ||
    host.endsWith('supabase.in') ||
    host === 'dropbox.com' ||
    host.endsWith('.dropbox.com') ||
    host.endsWith('dropboxusercontent.com') ||
    (host === 'archive.org' && path.startsWith('/download/'))
  ) {
    return {
      kind: 'direct',
      src: normalizeMediaUrl(trimmed),
      platform: 'Direct Video',
      originalUrl: u.href,
    };
  }

  // 2. YouTube & YouTube Shorts
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = path.replace(/^\/+/, '').split('/')[0] || '';
    } else if (path === '/watch') {
      videoId = u.searchParams.get('v') || '';
    } else if (
      path.startsWith('/shorts/') ||
      path.startsWith('/embed/') ||
      path.startsWith('/live/')
    ) {
      videoId = path.split('/')[2] || '';
    }
    const cleanId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (cleanId) {
      return {
        kind: 'iframe',
        embedUrl: `https://www.youtube-nocookie.com/embed/${cleanId}?rel=0&playsinline=1`,
        platform: 'YouTube',
        originalUrl: u.href,
      };
    }
    return { kind: 'external', platform: 'YouTube', originalUrl: u.href };
  }

  // 3. TikTok
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const match = path.match(/\/video\/(\d+)/);
    if (match?.[1]) {
      return {
        kind: 'iframe',
        embedUrl: `https://www.tiktok.com/player/v1/${match[1]}?music_info=1&description=1`,
        platform: 'TikTok',
        originalUrl: u.href,
      };
    }
    // Short links like vt.tiktok.com / vm.tiktok.com cannot be resolved client-side due to CORS
    return { kind: 'external', platform: 'TikTok', originalUrl: u.href };
  }

  // 4. Instagram (Reels / Posts / TV)
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
    const match = path.match(/\/(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/);
    if (match?.[2]) {
      const kindSeg = match[1] === 'reels' ? 'reel' : match[1];
      return {
        kind: 'iframe',
        embedUrl: `https://www.instagram.com/${kindSeg}/${match[2]}/embed/`,
        platform: 'Instagram',
        originalUrl: u.href,
      };
    }
    return { kind: 'external', platform: 'Instagram', originalUrl: u.href };
  }

  // 5. Facebook (Videos / Reels / Watch / Share)
  if (host === 'facebook.com' || host.endsWith('.facebook.com') || host === 'fb.watch') {
    if (host === 'fb.watch' || path.includes('/share/')) {
      return { kind: 'external', platform: 'Facebook', originalUrl: u.href };
    }
    return {
      kind: 'iframe',
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u.href)}&show_text=false&width=400`,
      platform: 'Facebook',
      originalUrl: u.href,
    };
  }

  // 6. X / Twitter
  if (host === 'x.com' || host === 'twitter.com') {
    const match = path.match(/\/status\/(\d+)/);
    if (match?.[1]) {
      return {
        kind: 'iframe',
        embedUrl: `https://platform.twitter.com/embed/Tweet.html?id=${match[1]}&dnt=true`,
        platform: 'X (Twitter)',
        originalUrl: u.href,
      };
    }
    return { kind: 'external', platform: 'X (Twitter)', originalUrl: u.href };
  }

  // 7. Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = path.match(/\/(?:video\/)?(\d+)/);
    if (match?.[1]) {
      return {
        kind: 'iframe',
        embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        platform: 'Vimeo',
        originalUrl: u.href,
      };
    }
  }

  // 8. Dailymotion
  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const match =
      host === 'dai.ly'
        ? path.match(/^\/([A-Za-z0-9]+)/)
        : path.match(/\/video\/([A-Za-z0-9]+)/);
    if (match?.[1]) {
      return {
        kind: 'iframe',
        embedUrl: `https://www.dailymotion.com/embed/video/${match[1]}`,
        platform: 'Dailymotion',
        originalUrl: u.href,
      };
    }
  }

  // 9. Google Drive video preview
  if (host === 'drive.google.com') {
    const fileMatch = path.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
    const idParam = u.searchParams.get('id');
    const driveId = fileMatch?.[1] || idParam;
    if (driveId) {
      return {
        kind: 'iframe',
        embedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
        platform: 'Google Drive',
        originalUrl: u.href,
      };
    }
  }

  // 10. Internet Archive item page (/details/ID) -> embed player
  if (host === 'archive.org' && path.startsWith('/details/')) {
    const itemId = path.replace(/^\/details\//, '').split('/')[0];
    if (itemId) {
      return {
        kind: 'iframe',
        embedUrl: `https://archive.org/embed/${itemId}`,
        platform: 'Archive.org',
        originalUrl: u.href,
      };
    }
  }

  // 11. Other unknown URLs -> try direct stream if it looks like media, otherwise external open card
  if (path.includes('/video') || u.searchParams.has('mime')) {
    return {
      kind: 'direct',
      src: normalizeMediaUrl(trimmed),
      platform: 'Video',
      originalUrl: u.href,
    };
  }

  return {
    kind: 'external',
    platform: host.split('.')[0]?.toUpperCase() || 'Video Link',
    originalUrl: u.href,
  };
}
