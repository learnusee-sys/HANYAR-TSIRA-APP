import { createClient } from '@supabase/supabase-js';
import * as tus from 'tus-js-client';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.invalid',
  supabasePublishableKey || 'placeholder-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
      storageKey: 'hanyar_tsira_auth_session',
    },
  }
);

export type StorageBucketName =
  | 'avatars'
  | 'scholar-images'
  | 'audio-files'
  | 'video-files'
  | 'reel-videos'
  | 'reel-thumbnails'
  | 'chat-attachments'
  | 'homepage-banners';

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatCompactCount(value: number): string {
  const num = Number(value || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(num);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function optimizeImageIfNeeded(file: File): Promise<File> {
  const compressible = ['image/jpeg', 'image/png', 'image/webp'];
  // Compress any camera/gallery image over 220 KB so photos upload 5x–10x faster on mobile data
  if (!compressible.includes(file.type) || file.size <= 220 * 1024) {
    return file;
  }
  try {
    let sourceWidth = 0;
    let sourceHeight = 0;
    let bitmap: ImageBitmap | null = null;
    let fallbackImg: HTMLImageElement | null = null;

    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
      sourceWidth = bitmap.width;
      sourceHeight = bitmap.height;
    } else {
      const imgUrl = URL.createObjectURL(file);
      try {
        fallbackImg = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Image decode failed'));
          el.src = imgUrl;
        });
        sourceWidth = fallbackImg.naturalWidth;
        sourceHeight = fallbackImg.naturalHeight;
      } finally {
        URL.revokeObjectURL(imgUrl);
      }
    }

    const maxDim = 1440;
    const scale = Math.min(1, maxDim / Math.max(sourceWidth || 1, sourceHeight || 1));
    const targetW = Math.max(1, Math.round(sourceWidth * scale));
    const targetH = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap?.close();
      return file;
    }

    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      bitmap.close();
    } else if (fallbackImg) {
      ctx.drawImage(fallbackImg, 0, 0, targetW, targetH);
    }

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.82)
    );
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

function formatStorageError(rawMessage: string | undefined, fileSize: number): string {
  const msg = rawMessage || 'Upload failed';
  const lower = msg.toLowerCase();
  if (
    lower.includes('exceeded the maximum allowed size') ||
    lower.includes('413') ||
    lower.includes('payload too large')
  ) {
    return `File (${formatFileSize(fileSize)}) exceeded your Supabase project's Storage limit. Supabase Free Plan caps direct uploads at 50 MB per file (raise Global Limit in Supabase Dashboard -> Storage -> Settings on Pro, or paste a free external URL such as Archive.org).`;
  }
  return msg;
}

const TUS_THRESHOLD_BYTES = 20 * 1024 * 1024; // Single fast XHR up to 20MB; TUS resumable chunks above 20MB

async function uploadViaDirectXhr(
  bucket: StorageBucketName,
  path: string,
  file: File,
  accessToken: string,
  onProgress?: (percent: number) => void
): Promise<string | null> {
  if (!supabaseUrl || !supabasePublishableKey) {
    return 'Supabase is not configured.';
  }

  const cleanBase = supabaseUrl.replace(/\/+$/, '');
  const encodedPath = path
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const endpoint = `${cleanBase}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;

  return new Promise<string | null>((resolve) => {
    const xhr = new XMLHttpRequest();
    let lastPct = -1;

    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('apikey', supabasePublishableKey);
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.setRequestHeader('cache-control', '3600');
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (ev) => {
      if (!onProgress || !ev.lengthComputable || ev.total <= 0) return;
      const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100));
      if (pct !== lastPct) {
        lastPct = pct;
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve(null);
        return;
      }
      let errMsg = `Upload failed (${xhr.status})`;
      try {
        const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        if (parsed?.message || parsed?.error) {
          errMsg = parsed.message || parsed.error || errMsg;
        }
      } catch {
        // Ignore invalid JSON response
      }
      resolve(formatStorageError(errMsg, file.size));
    };

    xhr.onerror = () => {
      resolve('Network error while uploading file. Check your connection and try again.');
    };

    xhr.onabort = () => {
      resolve('Upload cancelled.');
    };

    xhr.send(file);
  });
}

async function uploadViaTusResumable(
  bucket: StorageBucketName,
  path: string,
  file: File,
  accessToken: string,
  onProgress?: (percent: number) => void
): Promise<string | null> {
  if (!supabaseUrl || !supabasePublishableKey) {
    return 'Supabase is not configured.';
  }

  const cleanBase = supabaseUrl.replace(/\/+$/, '');
  const endpoint = cleanBase.includes('.supabase.co')
    ? `${cleanBase.replace('.supabase.co', '.storage.supabase.co')}/storage/v1/upload/resumable`
    : `${cleanBase}/storage/v1/upload/resumable`;

  return new Promise<string | null>((resolve) => {
    let lastPct = -1;
    const upload = new tus.Upload(file, {
      endpoint,
      retryDelays: [0, 1000, 3000, 6000],
      headers: {
        authorization: `Bearer ${accessToken}`,
        apikey: supabasePublishableKey,
        'x-upsert': 'true',
      },
      uploadDataDuringCreation: true,
      removeFingerprintOnSuccess: true,
      chunkSize: 6 * 1024 * 1024, // Required exact 6MB chunks by Supabase Storage
      metadata: {
        bucketName: bucket,
        objectName: path,
        contentType: file.type || 'application/octet-stream',
        cacheControl: '3600',
      },
      onError: (err) => {
        resolve(formatStorageError(err?.message, file.size));
      },
      onProgress: (bytesUploaded, bytesTotal) => {
        if (onProgress && bytesTotal > 0) {
          const pct = Math.min(100, Math.round((bytesUploaded / bytesTotal) * 100));
          if (pct !== lastPct) {
            lastPct = pct;
            onProgress(pct);
          }
        }
      },
      onSuccess: () => {
        onProgress?.(100);
        resolve(null);
      },
    });

    upload.start();
  });
}

export async function uploadStorageFile(
  bucket: StorageBucketName,
  path: string,
  file: File,
  options?: { onProgress?: (percent: number) => void }
): Promise<{ publicUrl: string | null; path: string; error: string | null }> {
  const preparedFile = await optimizeImageIfNeeded(file);

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (accessToken) {
    const uploadError =
      preparedFile.size > TUS_THRESHOLD_BYTES
        ? await uploadViaTusResumable(bucket, path, preparedFile, accessToken, options?.onProgress)
        : await uploadViaDirectXhr(bucket, path, preparedFile, accessToken, options?.onProgress);

    if (uploadError) {
      return { publicUrl: null, path, error: uploadError };
    }
    if (bucket === 'chat-attachments') {
      return { publicUrl: path, path, error: null };
    }
    const { data: pub } = supabase.storage.from(bucket).getPublicUrl(path);
    return { publicUrl: pub.publicUrl, path, error: null };
  }

  options?.onProgress?.(15);
  const { data, error } = await supabase.storage.from(bucket).upload(path, preparedFile, {
    cacheControl: '3600',
    upsert: true,
  });

  if (error || !data) {
    return {
      publicUrl: null,
      path,
      error: formatStorageError(error?.message, preparedFile.size),
    };
  }

  options?.onProgress?.(100);
  if (bucket === 'chat-attachments') {
    return { publicUrl: data.path, path: data.path, error: null };
  }

  const { data: pub } = supabase.storage.from(bucket).getPublicUrl(data.path);
  return { publicUrl: pub.publicUrl, path: data.path, error: null };
}

export async function deleteStorageFileByPublicUrl(
  bucket: StorageBucketName,
  publicUrl: string | null | undefined
): Promise<void> {
  if (!publicUrl || !supabaseUrl) return;
  try {
    const marker = `/storage/v1/object/public/${bucket}/`;
    const idx = publicUrl.indexOf(marker);
    if (idx === -1) return;
    const rawPath = publicUrl.slice(idx + marker.length).split('?')[0];
    if (!rawPath) return;
    const decodedPath = decodeURIComponent(rawPath);
    await supabase.storage.from(bucket).remove([decodedPath]);
  } catch {
    // Best-effort storage cleanup; never block DB deletion
  }
}
