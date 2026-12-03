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
  if (!compressible.includes(file.type) || file.size <= 2 * 1024 * 1024) {
    return file;
  }
  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    const maxDim = 1920;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
    const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.86)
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
    return `File (${formatFileSize(fileSize)}) exceeded your Supabase project's Storage limit. Supabase Free Plan caps direct uploads at 50 MB per file (raise Global Limit in Supabase Dashboard -> Storage -> Settings on Pro, or paste a free external MP3/MP4 URL such as Archive.org).`;
  }
  return msg;
}

const TUS_THRESHOLD_BYTES = 6 * 1024 * 1024; // 6 MB

async function uploadViaTusResumable(
  bucket: StorageBucketName,
  path: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<string | null> {
  if (!supabaseUrl || !supabasePublishableKey) {
    return 'Supabase is not configured.';
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) {
    return 'Session expired. Please sign in again before uploading.';
  }

  const cleanBase = supabaseUrl.replace(/\/+$/, '');
  const endpoint = cleanBase.includes('.supabase.co')
    ? `${cleanBase.replace('.supabase.co', '.storage.supabase.co')}/storage/v1/upload/resumable`
    : `${cleanBase}/storage/v1/upload/resumable`;

  return new Promise<string | null>((resolve) => {
    const upload = new tus.Upload(file, {
      endpoint,
      retryDelays: [0, 3000, 5000, 10000, 20000],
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
          onProgress(Math.min(100, Math.round((bytesUploaded / bytesTotal) * 100)));
        }
      },
      onSuccess: () => {
        onProgress?.(100);
        resolve(null);
      },
    });

    void upload.findPreviousUploads().then((previousUploads) => {
      if (previousUploads.length > 0) {
        upload.resumeFromPreviousUpload(previousUploads[0]);
      }
      upload.start();
    });
  });
}

export async function uploadStorageFile(
  bucket: StorageBucketName,
  path: string,
  file: File,
  options?: { onProgress?: (percent: number) => void }
): Promise<{ publicUrl: string | null; path: string; error: string | null }> {
  const preparedFile = await optimizeImageIfNeeded(file);

  if (preparedFile.size > TUS_THRESHOLD_BYTES) {
    const tusError = await uploadViaTusResumable(
      bucket,
      path,
      preparedFile,
      options?.onProgress
    );
    if (tusError) {
      return { publicUrl: null, path, error: tusError };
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
