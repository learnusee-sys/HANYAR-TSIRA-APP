import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Clock, ImagePlus, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { detectLocalMediaDuration } from '../../lib/amrAudio';
import {
  detectUnplayableShareLink,
  extractCleanUrlString,
  normalizeMediaUrl,
} from '../../lib/offlineAudio';
import { formatFileSize, supabase, uploadStorageFile } from '../../lib/supabase';
import type {
  Announcement,
  AudioItem,
  Category,
  HomepageBanner,
  Playlist,
  Scholar,
  VideoItem,
} from '../../types/database';

type CmsEntity =
  | 'scholars'
  | 'audios'
  | 'videos'
  | 'categories'
  | 'playlists'
  | 'banners'
  | 'announcements';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;

const INPUT_CLS =
  'w-full max-w-full min-w-0 box-border rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] placeholder:text-[#64748B] dark:placeholder:text-[#737373] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none';

const CARD_CLS =
  'w-full max-w-full min-w-0 box-border rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-5 space-y-3 h-fit shadow-sm';

const ROW_CLS =
  'w-full max-w-full min-w-0 box-border flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5 shadow-sm';

const PRIMARY_BTN_CLS =
  'w-full max-w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-4 py-2.5 text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors';

export function AdminCmsTab({
  adminUserId,
  onLogAction,
}: {
  adminUserId: string;
  onLogAction: (action: string, targetType: string, targetId?: string) => Promise<void>;
}) {
  const [entity, setEntity] = useState<CmsEntity>('scholars');
  const [scholars, setScholars] = useState<Scholar[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [audios, setAudios] = useState<AudioItem[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [banners, setBanners] = useState<HomepageBanner[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadLabel, setUploadLabel] = useState<string | null>(null);

  // Scholar form (Create + Edit)
  const [editingScholarId, setEditingScholarId] = useState<string | null>(null);
  const [scName, setScName] = useState('');
  const [scPrefix, setScPrefix] = useState('Sheikh');
  const [scCountry, setScCountry] = useState('Nigeria');
  const [scBio, setScBio] = useState('');
  const [scBioHa, setScBioHa] = useState('');
  const [scImgUrlInput, setScImgUrlInput] = useState('');
  const [scImgFile, setScImgFile] = useState<File | null>(null);
  const [scImgPreview, setScImgPreview] = useState<string | null>(null);
  const [scBannerUrlInput, setScBannerUrlInput] = useState('');
  const [scBannerFile, setScBannerFile] = useState<File | null>(null);
  const [scBannerPreview, setScBannerPreview] = useState<string | null>(null);

  // Audio + Book (Sunan Littafi) form
  const [auTitle, setAuTitle] = useState('');
  const [auScholarId, setAuScholarId] = useState('');
  const [auBookId, setAuBookId] = useState('__new__');
  const [auNewBookTitle, setAuNewBookTitle] = useState('');
  const [auCategoryId, setAuCategoryId] = useState('');
  const [auDuration, setAuDuration] = useState('600');
  const [auDurationManual, setAuDurationManual] = useState(false);
  const [auLang, setAuLang] = useState<'ha' | 'en' | 'ar'>('ha');
  const [auUrl, setAuUrl] = useState('');
  const [auFiles, setAuFiles] = useState<File[]>([]);
  const [audioBookMap, setAudioBookMap] = useState<Record<string, string>>({});
  const [bookItemCounts, setBookItemCounts] = useState<Record<string, number>>({});

  // Video form
  const [vidTitle, setVidTitle] = useState('');
  const [vidScholarId, setVidScholarId] = useState('');
  const [vidCategoryId, setVidCategoryId] = useState('');
  const [vidDuration, setVidDuration] = useState('900');
  const [vidDurationManual, setVidDurationManual] = useState(false);
  const [vidUrl, setVidUrl] = useState('');
  const [vidFile, setVidFile] = useState<File | null>(null);
  const [vidThumbFile, setVidThumbFile] = useState<File | null>(null);

  // Category form
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameHa, setCatNameHa] = useState('');
  const [catNameAr, setCatNameAr] = useState('');

  // Playlist / Book form
  const [plTitle, setPlTitle] = useState('');
  const [plScholarId, setPlScholarId] = useState('');
  const [plType, setPlType] = useState<'audio' | 'video' | 'mixed'>('audio');

  // Banner / Hero Slideshow form
  const [banTitleEn, setBanTitleEn] = useState('');
  const [banSubEn, setBanSubEn] = useState('');
  const [banFiles, setBanFiles] = useState<File[]>([]);
  const [banUrlInput, setBanUrlInput] = useState('');
  const [slideIntervalSec, setSlideIntervalSec] = useState('5');
  const [savingInterval, setSavingInterval] = useState(false);

  // Announcement form
  const [annTitleEn, setAnnTitleEn] = useState('');
  const [annBodyEn, setAnnBodyEn] = useState('');
  const [annPriority, setAnnPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');

  const showFeedback = (msg: string, isError = false) => {
    setStatusMsg(msg);
    setStatusIsError(isError);
  };

  const loadAll = useCallback(async () => {
    const [scRes, catRes, auRes, vidRes, plRes, plItemsRes, banRes, intervalRes, annRes] = await Promise.all([
      supabase.from('scholars').select('*').order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('sort_order', { ascending: true }),
      supabase
        .from('audios')
        .select('*, scholar:scholars(*)')
        .order('created_at', { ascending: false })
        .limit(60),
      supabase
        .from('videos')
        .select('*, scholar:scholars(*)')
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('playlists')
        .select('*, scholar:scholars(*)')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase.from('playlist_items').select('playlist_id, audio_id'),
      supabase
        .from('homepage_banners')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('application_settings')
        .select('value')
        .eq('key', 'hero_slide_interval_seconds')
        .maybeSingle(),
      supabase.from('announcements').select('*').order('created_at', { ascending: false }),
    ]);
    const loadedPlaylists = (plRes.data as Playlist[]) || [];
    const plNameById: Record<string, string> = {};
    loadedPlaylists.forEach((p) => {
      plNameById[p.id] = p.title;
    });
    const nextAudioBookMap: Record<string, string> = {};
    const nextCounts: Record<string, number> = {};
    ((plItemsRes.data || []) as { playlist_id: string; audio_id: string | null }[]).forEach((row) => {
      nextCounts[row.playlist_id] = (nextCounts[row.playlist_id] || 0) + 1;
      if (row.audio_id && plNameById[row.playlist_id]) {
        nextAudioBookMap[row.audio_id] = plNameById[row.playlist_id];
      }
    });

    setScholars((scRes.data as Scholar[]) || []);
    setCategories((catRes.data as Category[]) || []);
    setAudios((auRes.data as AudioItem[]) || []);
    setVideos((vidRes.data as VideoItem[]) || []);
    setPlaylists(loadedPlaylists);
    setAudioBookMap(nextAudioBookMap);
    setBookItemCounts(nextCounts);
    setBanners((banRes.data as HomepageBanner[]) || []);
    const rawInterval = Number(intervalRes.data?.value);
    if (Number.isFinite(rawInterval) && rawInterval >= 2 && rawInterval <= 60) {
      setSlideIntervalSec(String(rawInterval));
    }
    setAnnouncements((annRes.data as Announcement[]) || []);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Clean up object URLs on unmount/change
  useEffect(() => {
    if (!scImgFile) return;
    const objUrl = URL.createObjectURL(scImgFile);
    setScImgPreview(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [scImgFile]);

  useEffect(() => {
    if (!scBannerFile) return;
    const objUrl = URL.createObjectURL(scBannerFile);
    setScBannerPreview(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [scBannerFile]);

  const slugify = (val: string) =>
    `${val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;

  const resetScholarForm = () => {
    setEditingScholarId(null);
    setScPrefix('Sheikh');
    setScName('');
    setScCountry('Nigeria');
    setScBio('');
    setScBioHa('');
    setScImgUrlInput('');
    setScImgFile(null);
    setScImgPreview(null);
    setScBannerUrlInput('');
    setScBannerFile(null);
    setScBannerPreview(null);
  };

  const startEditingScholar = (sc: Scholar) => {
    setEditingScholarId(sc.id);
    setScPrefix(sc.title_prefix || '');
    setScName(sc.full_name);
    setScCountry(sc.country || '');
    setScBio(sc.biography || '');
    setScBioHa(sc.biography_ha || '');
    setScImgUrlInput(sc.profile_image_url || '');
    setScImgFile(null);
    setScImgPreview(sc.profile_image_url || null);
    setScBannerUrlInput(sc.banner_image_url || '');
    setScBannerFile(null);
    setScBannerPreview(sc.banner_image_url || null);
    setStatusMsg(null);
  };

  const handleSaveScholar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scName.trim()) return;
    setSaving(true);
    setStatusMsg(null);

    let imgUrl: string | null = scImgUrlInput.trim() || null;
    let bannerUrl: string | null = scBannerUrlInput.trim() || null;
    if (scImgFile || scBannerFile) {
      setUploadProgress(0);
      setUploadLabel('Uploading scholar media...');
      const [upImg, upBan] = await Promise.all([
        scImgFile
          ? uploadStorageFile(
              'scholar-images',
              `scholars/${Date.now()}_${scImgFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
              scImgFile,
              { onProgress: (pct) => setUploadProgress(pct) }
            )
          : Promise.resolve(null),
        scBannerFile
          ? uploadStorageFile(
              'scholar-images',
              `scholar-banners/${Date.now()}_${scBannerFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
              scBannerFile
            )
          : Promise.resolve(null),
      ]);
      setUploadProgress(null);
      setUploadLabel(null);
      if (upImg) {
        if (upImg.error || !upImg.publicUrl) {
          setSaving(false);
          showFeedback(upImg.error || 'Scholar profile photo upload failed.', true);
          return;
        }
        imgUrl = upImg.publicUrl;
      }
      if (upBan) {
        if (upBan.error || !upBan.publicUrl) {
          setSaving(false);
          showFeedback(upBan.error || 'Scholar banner upload failed.', true);
          return;
        }
        bannerUrl = upBan.publicUrl;
      }
    }

    const trimmedBio = scBio.trim();
    const trimmedBioHa = scBioHa.trim();
    const primaryBio = trimmedBio || trimmedBioHa || null;
    const summaryText = primaryBio
      ? primaryBio.length > 180
        ? `${primaryBio.slice(0, 177).trim()}...`
        : primaryBio
      : null;

    if (editingScholarId) {
      const { error } = await supabase
        .from('scholars')
        .update({
          title_prefix: scPrefix.trim() || null,
          full_name: scName.trim(),
          country: scCountry.trim() || null,
          short_description: summaryText,
          biography: primaryBio,
          biography_ha: trimmedBioHa || null,
          profile_image_url: imgUrl,
          banner_image_url: bannerUrl,
        })
        .eq('id', editingScholarId);
      setSaving(false);
      if (error) {
        showFeedback(error.message, true);
      } else {
        await onLogAction('update_scholar', 'scholar', editingScholarId);
        resetScholarForm();
        showFeedback('Scholar updated successfully.');
        await loadAll();
      }
      return;
    }

    const { data, error } = await supabase
      .from('scholars')
      .insert({
        slug: slugify(scName),
        title_prefix: scPrefix.trim() || null,
        full_name: scName.trim(),
        country: scCountry.trim() || null,
        short_description: summaryText,
        biography: primaryBio,
        biography_ha: trimmedBioHa || null,
        profile_image_url: imgUrl,
        banner_image_url: bannerUrl,
        is_verified: true,
        is_featured: true,
        is_published: true,
      })
      .select('id')
      .single();

    setSaving(false);
    if (error) {
      showFeedback(error.message, true);
    } else {
      await onLogAction('create_scholar', 'scholar', data?.id);
      resetScholarForm();
      showFeedback('Scholar published successfully.');
      await loadAll();
    }
  };

  const cleanFileTitle = (filename: string) =>
    filename
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const handleCreateAudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auScholarId) {
      showFeedback('Please select a Scholar first.', true);
      return;
    }
    const isCreatingNewBook = auBookId === '__new__';
    if (isCreatingNewBook && !auNewBookTitle.trim()) {
      showFeedback('Please enter the Book Name (Sunan Littafi) for this scholar.', true);
      return;
    }
    if (!isCreatingNewBook && !auBookId) {
      showFeedback('Please select or create a Book (Sunan Littafi).', true);
      return;
    }
    if (auFiles.length === 0 && !auUrl.trim()) {
      showFeedback('Please select audio file(s) or paste an audio URL.', true);
      return;
    }
    if (auFiles.length === 0 && auUrl.trim()) {
      const linkProblem = detectUnplayableShareLink(auUrl);
      if (linkProblem) {
        showFeedback(linkProblem, true);
        return;
      }
    }
    if (auFiles.length <= 1 && !auTitle.trim() && !auFiles[0]) {
      showFeedback('Please enter an Audio Title.', true);
      return;
    }

    setSaving(true);
    setStatusMsg(null);

    try {
      // Step 1: Resolve or create the Book (playlists row linked to scholar_id)
      let targetBookId = auBookId;
      let startPos = bookItemCounts[targetBookId] || 0;

      if (isCreatingNewBook) {
        const cleanBookName = auNewBookTitle.trim();
        const existingMatch = playlists.find(
          (p) =>
            p.scholar_id === auScholarId &&
            p.title.trim().toLowerCase() === cleanBookName.toLowerCase()
        );
        if (existingMatch) {
          targetBookId = existingMatch.id;
          startPos = bookItemCounts[targetBookId] || 0;
        } else {
          const { data: createdBook, error: bookErr } = await supabase
            .from('playlists')
            .insert({
              owner_id: adminUserId,
              scholar_id: auScholarId,
              title: cleanBookName,
              media_type: 'audio',
              is_official: true,
              is_public: true,
              is_featured: true,
            })
            .select('id')
            .single();
          if (bookErr || !createdBook) {
            throw new Error(bookErr?.message || 'Failed to create Book (Littafi).');
          }
          targetBookId = createdBook.id;
          startPos = 0;
          await onLogAction('create_book', 'playlist', targetBookId);
        }
      }

      // Step 2: Upload single/multiple audio files or URL and attach under the Book
      let publishedCount = 0;
      const succeededIndices = new Set<number>();

      if (auFiles.length > 0) {
        const totalSize = auFiles.reduce((sum, f) => sum + f.size, 0);
        const perFilePct = new Array<number>(auFiles.length).fill(0);
        const updateBatchProgress = (doneCount: number) => {
          const totalBytesDone = auFiles.reduce(
            (sum, f, i) => sum + (f.size * (perFilePct[i] || 0)) / 100,
            0
          );
          const pct =
            totalSize > 0
              ? Math.min(100, Math.round((totalBytesDone / totalSize) * 100))
              : Math.round((doneCount / auFiles.length) * 100);
          setUploadProgress(pct);
        };

        setUploadProgress(0);
        setUploadLabel(`Uploading ${auFiles.length} audio file(s) (${formatFileSize(totalSize)})`);

        let cursor = 0;
        let completed = 0;
        const workerCount = Math.min(2, auFiles.length);

        const uploadWorker = async () => {
          while (cursor < auFiles.length) {
            const idx = cursor;
            cursor += 1;
            const file = auFiles[idx];
            setUploadLabel(
              `Uploading ${idx + 1}/${auFiles.length}: ${file.name} (${formatFileSize(file.size)})`
            );

            const [detectedDur, up] = await Promise.all([
              detectLocalMediaDuration(file, 'audio'),
              uploadStorageFile(
                'audio-files',
                `audios/${Date.now()}_${idx}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
                file,
                {
                  onProgress: (pct) => {
                    perFilePct[idx] = pct;
                    updateBatchProgress(completed);
                  },
                }
              ),
            ]);

            if (up.error || !up.publicUrl) {
              throw new Error(up.error || `Audio upload failed (${file.name})`);
            }

            const derivedTitle =
              auFiles.length === 1
                ? auTitle.trim() || cleanFileTitle(file.name)
                : auTitle.trim()
                  ? `${auTitle.trim()} - ${String(idx + 1).padStart(2, '0')}`
                  : cleanFileTitle(file.name);

            const finalDur =
              detectedDur > 0 ? detectedDur : auDurationManual ? Number(auDuration) || 0 : Number(auDuration) || 0;

            const { data: createdAudio, error: auErr } = await supabase
              .from('audios')
              .insert({
                title: derivedTitle,
                scholar_id: auScholarId,
                category_id: auCategoryId || null,
                audio_url: up.publicUrl,
                duration_seconds: finalDur,
                language: auLang,
                is_featured: true,
                is_downloadable: true,
                is_published: true,
                created_by: adminUserId,
              })
              .select('id')
              .single();

            if (auErr || !createdAudio) {
              throw new Error(auErr?.message || `Failed to save audio (${derivedTitle})`);
            }

            const { error: itemErr } = await supabase.from('playlist_items').insert({
              playlist_id: targetBookId,
              audio_id: createdAudio.id,
              position: startPos + idx + 1,
              added_by: adminUserId,
            });
            if (itemErr) {
              throw new Error(itemErr.message);
            }

            await onLogAction('create_audio', 'audio', createdAudio.id);
            succeededIndices.add(idx);
            completed += 1;
            publishedCount += 1;
            perFilePct[idx] = 100;
            updateBatchProgress(completed);
          }
        };

        try {
          await Promise.all(Array.from({ length: workerCount }, () => uploadWorker()));
        } catch (batchErr) {
          if (succeededIndices.size > 0) {
            setAuFiles((prev) => prev.filter((_, i) => !succeededIndices.has(i)));
            setAuBookId(targetBookId);
            await loadAll();
            throw new Error(
              `${succeededIndices.size} file(s) uploaded, remaining failed: ${
                batchErr instanceof Error ? batchErr.message : 'Upload failed'
              }`
            );
          }
          throw batchErr;
        }
      } else {
        const cleanAudioUrl = extractCleanUrlString(auUrl);
        const normalizedAudioUrl = normalizeMediaUrl(cleanAudioUrl);
        if (!normalizedAudioUrl) {
          throw new Error('Please paste a valid audio URL.');
        }
        const { data: createdAudio, error: auErr } = await supabase
          .from('audios')
          .insert({
            title: auTitle.trim(),
            scholar_id: auScholarId,
            category_id: auCategoryId || null,
            audio_url: normalizedAudioUrl,
            duration_seconds: Number(auDuration) || 0,
            language: auLang,
            is_featured: true,
            is_downloadable: true,
            is_published: true,
            created_by: adminUserId,
          })
          .select('id')
          .single();

        if (auErr || !createdAudio) {
          throw new Error(auErr?.message || 'Failed to save audio.');
        }

        const { error: itemErr } = await supabase.from('playlist_items').insert({
          playlist_id: targetBookId,
          audio_id: createdAudio.id,
          position: startPos + 1,
          added_by: adminUserId,
        });
        if (itemErr) throw new Error(itemErr.message);

        await onLogAction('create_audio', 'audio', createdAudio.id);
        publishedCount = 1;
      }

      setAuTitle('');
      setAuUrl('');
      setAuFiles([]);
      setAuDuration('600');
      setAuDurationManual(false);
      setAuNewBookTitle('');
      setAuBookId(targetBookId);
      showFeedback(
        publishedCount > 1
          ? `${publishedCount} audios published under Book.`
          : 'Audio published under Book.'
      );
      await loadAll();
    } catch (err) {
      showFeedback(err instanceof Error ? err.message : 'Unable to publish audio.', true);
    } finally {
      setSaving(false);
      setUploadProgress(null);
      setUploadLabel(null);
    }
  };

  const handleCreateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vidFile && !vidUrl.trim()) {
      showFeedback('Please select a video file or paste a video link.', true);
      return;
    }
    const cleanVidUrl = vidUrl.trim() ? extractCleanUrlString(vidUrl) : '';
    if (!vidFile && cleanVidUrl) {
      const linkProblem = detectUnplayableShareLink(cleanVidUrl);
      if (linkProblem) {
        showFeedback(linkProblem, true);
        return;
      }
    }
    const resolvedTitle = vidTitle.trim() || (vidFile ? cleanFileTitle(vidFile.name) : '');
    if (!resolvedTitle) {
      showFeedback('Please enter a Video Title.', true);
      return;
    }

    setSaving(true);
    setStatusMsg(null);
    let finalUrl = cleanVidUrl ? normalizeMediaUrl(cleanVidUrl) || cleanVidUrl : '';
    let thumbUrl: string | null = null;
    let detectedVideoDur = 0;

    if (vidFile || vidThumbFile) {
      setUploadProgress(0);
      setUploadLabel(
        vidFile
          ? `${vidFile.name} (${formatFileSize(vidFile.size)})`
          : `Uploading thumbnail (${formatFileSize(vidThumbFile!.size)})`
      );
      const [probeDur, upVid, upThumb] = await Promise.all([
        vidFile ? detectLocalMediaDuration(vidFile, 'video') : Promise.resolve(0),
        vidFile
          ? uploadStorageFile(
              'video-files',
              `videos/${Date.now()}_${vidFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
              vidFile,
              { onProgress: (pct) => setUploadProgress(pct) }
            )
          : Promise.resolve(null),
        vidThumbFile
          ? uploadStorageFile(
              'scholar-images',
              `video-thumbs/${Date.now()}_${vidThumbFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
              vidThumbFile,
              !vidFile ? { onProgress: (pct) => setUploadProgress(pct) } : undefined
            )
          : Promise.resolve(null),
      ]);
      detectedVideoDur = probeDur;
      setUploadProgress(null);
      setUploadLabel(null);
      if (upVid) {
        if (upVid.error || !upVid.publicUrl) {
          setSaving(false);
          showFeedback(upVid.error || 'Video upload failed', true);
          return;
        }
        finalUrl = upVid.publicUrl;
      }
      if (upThumb) {
        if (upThumb.error) {
          setSaving(false);
          showFeedback(upThumb.error, true);
          return;
        }
        if (upThumb.publicUrl) thumbUrl = upThumb.publicUrl;
      }
    }

    const finalVidDuration =
      detectedVideoDur > 0 && !vidDurationManual ? detectedVideoDur : Number(vidDuration) || 0;

    const { data, error } = await supabase
      .from('videos')
      .insert({
        title: resolvedTitle,
        scholar_id: vidScholarId || null,
        category_id: vidCategoryId || null,
        video_url: finalUrl,
        thumbnail_url: thumbUrl,
        duration_seconds: finalVidDuration,
        resolution: 'HD',
        is_featured: true,
        is_published: true,
        created_by: adminUserId,
      })
      .select('id')
      .single();
    setSaving(false);
    if (error) showFeedback(error.message, true);
    else {
      await onLogAction('create_video', 'video', data?.id);
      setVidTitle('');
      setVidUrl('');
      setVidFile(null);
      setVidThumbFile(null);
      setVidDuration('900');
      setVidDurationManual(false);
      showFeedback('Video published.');
      await loadAll();
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catNameEn.trim()) return;
    setSaving(true);
    const { data, error } = await supabase
      .from('categories')
      .insert({
        slug: slugify(catNameEn),
        name_en: catNameEn.trim(),
        name_ha: catNameHa.trim() || null,
        name_ar: catNameAr.trim() || null,
        content_scope: 'all',
        is_active: true,
      })
      .select('id')
      .single();
    setSaving(false);
    if (error) showFeedback(error.message, true);
    else {
      await onLogAction('create_category', 'category', data?.id);
      setCatNameEn('');
      setCatNameHa('');
      setCatNameAr('');
      showFeedback('Category created.');
      await loadAll();
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plTitle.trim()) return;
    setSaving(true);
    const { data, error } = await supabase
      .from('playlists')
      .insert({
        owner_id: adminUserId,
        scholar_id: plScholarId || null,
        title: plTitle.trim(),
        media_type: plType,
        is_official: true,
        is_public: true,
        is_featured: true,
      })
      .select('id')
      .single();
    setSaving(false);
    if (error) showFeedback(error.message, true);
    else {
      await onLogAction('create_playlist', 'playlist', data?.id);
      setPlTitle('');
      showFeedback(plScholarId ? 'Scholar Book created.' : 'Official playlist created.');
      await loadAll();
    }
  };

  const handleSaveSlideInterval = async (e: React.FormEvent) => {
    e.preventDefault();
    const secs = Math.max(2, Math.min(60, Math.round(Number(slideIntervalSec) || 5)));
    setSavingInterval(true);
    const { error } = await supabase.from('application_settings').upsert(
      {
        key: 'hero_slide_interval_seconds',
        value: secs,
        description: 'Hero banner slideshow rotation interval in seconds',
        is_public: true,
        updated_by: adminUserId,
      },
      { onConflict: 'key' }
    );
    setSavingInterval(false);
    if (error) {
      showFeedback(error.message, true);
    } else {
      setSlideIntervalSec(String(secs));
      await onLogAction('update_hero_slide_interval', 'application_settings');
      showFeedback(`Hero slideshow interval saved (${secs} seconds).`);
    }
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (banFiles.length === 0 && !banUrlInput.trim()) {
      showFeedback('Please select at least one photo or paste an image URL.', true);
      return;
    }
    setSaving(true);
    setStatusMsg(null);

    const headline = banTitleEn.trim() || 'Hero Slide';
    const sub = banSubEn.trim() || null;

    if (banFiles.length > 0) {
      setUploadProgress(0);
      setUploadLabel(`Uploading ${banFiles.length} banner photo(s)...`);
      try {
        const uploadedUrls = await Promise.all(
          banFiles.map(async (file, i) => {
            const up = await uploadStorageFile(
              'homepage-banners',
              `banners/${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
              file
            );
            if (up.error || !up.publicUrl) {
              throw new Error(up.error || 'Banner image upload failed');
            }
            return up.publicUrl;
          })
        );
        for (const imageUrl of uploadedUrls) {
          const { data, error } = await supabase
            .from('homepage_banners')
            .insert({
              title_en: headline,
              subtitle_en: sub,
              image_url: imageUrl,
              is_active: true,
            })
            .select('id')
            .single();
          if (error) throw new Error(error.message);
          await onLogAction('create_banner', 'homepage_banner', data?.id);
        }
      } catch (err) {
        setSaving(false);
        setUploadProgress(null);
        setUploadLabel(null);
        showFeedback(err instanceof Error ? err.message : 'Banner image upload failed', true);
        return;
      }
      setUploadProgress(null);
      setUploadLabel(null);
    } else if (banUrlInput.trim()) {
      const { data, error } = await supabase
        .from('homepage_banners')
        .insert({
          title_en: headline,
          subtitle_en: sub,
          image_url: banUrlInput.trim(),
          is_active: true,
        })
        .select('id')
        .single();
      if (error) {
        setSaving(false);
        showFeedback(error.message, true);
        return;
      }
      await onLogAction('create_banner', 'homepage_banner', data?.id);
    }

    setSaving(false);
    setBanTitleEn('');
    setBanSubEn('');
    setBanFiles([]);
    setBanUrlInput('');
    showFeedback(
      banFiles.length > 1
        ? `${banFiles.length} hero photos published.`
        : 'Hero slide photo published.'
    );
    await loadAll();
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitleEn.trim() || !annBodyEn.trim()) return;
    setSaving(true);
    const { data, error } = await supabase
      .from('announcements')
      .insert({
        title_en: annTitleEn.trim(),
        body_en: annBodyEn.trim(),
        priority: annPriority,
        is_active: true,
        created_by: adminUserId,
      })
      .select('id')
      .single();
    setSaving(false);
    if (error) showFeedback(error.message, true);
    else {
      await onLogAction('create_announcement', 'announcement', data?.id);
      setAnnTitleEn('');
      setAnnBodyEn('');
      showFeedback('Announcement published.');
      await loadAll();
    }
  };

  const deleteRow = async (
    table:
      | 'scholars'
      | 'audios'
      | 'videos'
      | 'categories'
      | 'playlists'
      | 'homepage_banners'
      | 'announcements',
    id: string
  ) => {
    await supabase.from(table).delete().eq('id', id);
    await onLogAction(`delete_${table}`, table, id);
    if (table === 'scholars' && editingScholarId === id) {
      resetScholarForm();
    }
    await loadAll();
  };

  const activePhotoPreview = scImgPreview || (scImgUrlInput.trim() ? scImgUrlInput.trim() : null);
  const activeBannerPreview =
    scBannerPreview || (scBannerUrlInput.trim() ? scBannerUrlInput.trim() : null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {(
          [
            'scholars',
            'audios',
            'videos',
            'categories',
            'playlists',
            'banners',
            'announcements',
          ] as CmsEntity[]
        ).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => {
              setEntity(item);
              setStatusMsg(null);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold capitalize cursor-pointer transition-colors ${
              entity === item
                ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
                : 'border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#475569] dark:text-[#BDBDBD] hover:border-[#2563EB] dark:hover:border-[#FFA500]'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold leading-relaxed ${
            statusIsError
              ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
              : 'border-[#2563EB] dark:border-[#FFA500] bg-[#EFF6FF] dark:bg-[#171717] text-[#1D4ED8] dark:text-[#FFA500]'
          }`}
        >
          {statusMsg}
        </div>
      )}

      {uploadProgress !== null && (
        <div className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5 space-y-2 shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs font-semibold">
            <span className="truncate text-[#0F172A] dark:text-[#FFFFFF]">
              {uploadLabel || 'Uploading...'}
            </span>
            <span className="font-mono tabular-nums text-[#2563EB] dark:text-[#FFA500] shrink-0">
              {uploadProgress}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFF6FF] dark:bg-[#0B0B0B]">
            <div
              className="h-full bg-[#2563EB] dark:bg-[#FFA500] transition-all duration-200"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {entity === 'scholars' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[400px_1fr] min-w-0">
          <form onSubmit={handleSaveScholar} className={CARD_CLS}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                {editingScholarId ? 'Edit Scholar' : 'Add Scholar'}
              </h3>
              {editingScholarId && (
                <button
                  type="button"
                  onClick={resetScholarForm}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DBEAFE] dark:border-[#333333] px-2.5 py-1 text-[11px] font-semibold text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancel Edit</span>
                </button>
              )}
            </div>

            {/* Scholar Profile Photo Upload Box */}
            <div className="w-full max-w-full min-w-0 rounded-xl border border-dashed border-[#93C5FD] dark:border-[#444444] bg-[#EFF6FF] dark:bg-[#0B0B0B] p-3 sm:p-3.5 space-y-2.5">
              <div className="flex items-start gap-3 min-w-0">
                <img
                  src={activePhotoPreview || LOGO_SRC}
                  alt="Scholar preview"
                  className="h-14 w-14 sm:h-16 sm:w-16 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] object-cover shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] break-words">
                    Scholar Profile Photo (JPG / PNG)
                  </p>
                  <p className="text-[11px] leading-snug text-[#475569] dark:text-[#BDBDBD] break-words">
                    {scImgFile ? scImgFile.name : 'Upload square photo or paste URL below'}
                  </p>
                  <label className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-3 py-1.5 text-[11px] font-bold cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{activePhotoPreview ? 'Change Photo' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setScImgFile(e.target.files?.[0] || null)}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
              <input
                type="url"
                size={1}
                value={scImgUrlInput}
                onChange={(e) => setScImgUrlInput(e.target.value)}
                placeholder="Or paste Scholar Photo URL (https://...)"
                className={INPUT_CLS}
              />
            </div>

            {/* Scholar Banner Upload Box */}
            <div className="w-full max-w-full min-w-0 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <span className="text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF]">
                  Cover Banner (Optional)
                </span>
                <label className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[#BFDBFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-2.5 py-1.5 text-[11px] font-semibold text-[#2563EB] dark:text-[#FFA500] cursor-pointer">
                  <Upload className="h-3 w-3 shrink-0" />
                  <span className="truncate max-w-[140px]">{scBannerFile ? scBannerFile.name : 'Choose Banner'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setScBannerFile(e.target.files?.[0] || null)}
                    className="sr-only"
                  />
                </label>
              </div>
              {activeBannerPreview && (
                <img
                  src={activeBannerPreview}
                  alt="Scholar banner preview"
                  className="h-20 w-full rounded-lg object-cover border border-[#DBEAFE] dark:border-[#333333]"
                />
              )}
              <input
                type="url"
                size={1}
                value={scBannerUrlInput}
                onChange={(e) => setScBannerUrlInput(e.target.value)}
                placeholder="Or paste Banner Image URL (Optional)"
                className={INPUT_CLS}
              />
            </div>

            <input
              type="text"
              size={1}
              value={scPrefix}
              onChange={(e) => setScPrefix(e.target.value)}
              placeholder="Title prefix (Sheikh / Dr. / Ustaz)"
              className={INPUT_CLS}
            />
            <input
              type="text"
              size={1}
              required
              value={scName}
              onChange={(e) => setScName(e.target.value)}
              placeholder="Full Name"
              className={INPUT_CLS}
            />
            <input
              type="text"
              size={1}
              value={scCountry}
              onChange={(e) => setScCountry(e.target.value)}
              placeholder="Country"
              className={INPUT_CLS}
            />
            <textarea
              rows={3}
              value={scBio}
              onChange={(e) => setScBio(e.target.value)}
              placeholder="Scholar Biography (Tarihin Malami)..."
              className={INPUT_CLS}
            />
            <textarea
              rows={2}
              value={scBioHa}
              onChange={(e) => setScBioHa(e.target.value)}
              placeholder="Hausa Biography (Optional - Tarihin Malami da Hausa)"
              className={INPUT_CLS}
            />
            <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
              <Plus className="h-4 w-4 shrink-0" />
              <span>
                {saving
                  ? 'Saving...'
                  : editingScholarId
                    ? 'Save Scholar Changes'
                    : 'Publish Scholar'}
              </span>
            </button>
          </form>

          <div className="space-y-2.5 min-w-0">
            {scholars.map((s) => (
              <div key={s.id} className={ROW_CLS}>
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <img
                    src={s.profile_image_url || LOGO_SRC}
                    alt={s.full_name}
                    className="h-12 w-12 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                      {s.title_prefix ? `${s.title_prefix} ` : ''}
                      {s.full_name}
                    </p>
                    <p className="truncate text-xs text-[#475569] dark:text-[#BDBDBD]">
                      {s.country || 'Scholar'} ·{' '}
                      {s.profile_image_url ? 'Photo ok' : 'No photo'} ·{' '}
                      {s.biography || s.biography_ha ? 'Bio ok' : 'No bio'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditingScholar(s)}
                    title="Edit scholar & photo"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] px-2.5 py-1.5 text-xs font-semibold text-[#2563EB] dark:text-[#FFA500] hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Edit / Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteRow('scholars', s.id)}
                    aria-label="Delete scholar"
                    className="p-1.5 text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {entity === 'audios' && (() => {
        const scholarBooks = playlists.filter(
          (p) =>
            p.scholar_id === auScholarId &&
            (p.media_type === 'audio' || p.media_type === 'mixed')
        );
        return (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[400px_1fr] min-w-0">
            <form onSubmit={handleCreateAudio} className={CARD_CLS}>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                Publish Audio Under Scholar Book
              </h3>

              {/* Step 1: Select Scholar */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                  1. Select Scholar (Zaɓi Malami)
                </label>
                <select
                  required
                  value={auScholarId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setAuScholarId(nextId);
                    const matching = playlists.filter(
                      (p) =>
                        p.scholar_id === nextId &&
                        (p.media_type === 'audio' || p.media_type === 'mixed')
                    );
                    setAuBookId(matching[0]?.id || '__new__');
                  }}
                  className={INPUT_CLS}
                >
                  <option value="">-- Select Scholar --</option>
                  {scholars.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title_prefix ? `${s.title_prefix} ` : ''}
                      {s.full_name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Select or Enter Book Name (Sunan Littafi) */}
              <div className="space-y-2 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF]/60 dark:bg-[#0B0B0B] p-3">
                <label className="flex items-center gap-1.5 text-xs font-bold text-[#1D4ED8] dark:text-[#FFA500]">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" />
                  <span>2. Book Name (Sunan Littafi)</span>
                </label>
                <select
                  value={auBookId}
                  onChange={(e) => setAuBookId(e.target.value)}
                  disabled={!auScholarId}
                  className={INPUT_CLS}
                >
                  {scholarBooks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title} ({bookItemCounts[b.id] || b.items_count || 0} audios)
                    </option>
                  ))}
                  <option value="__new__">+ Add New Book (Sabon Littafi)</option>
                </select>

                {(auBookId === '__new__' || scholarBooks.length === 0) && (
                  <input
                    type="text"
                    size={1}
                    required
                    value={auNewBookTitle}
                    onChange={(e) => setAuNewBookTitle(e.target.value)}
                    placeholder="Enter Book Name (e.g. Kitab At-Tauhid / Tafsir)"
                    className={INPUT_CLS}
                  />
                )}
              </div>

              {/* Step 3: Audio Details & Files */}
              <input
                type="text"
                size={1}
                required={auFiles.length <= 1 && !auFiles[0]}
                value={auTitle}
                onChange={(e) => setAuTitle(e.target.value)}
                placeholder={
                  auFiles.length > 1
                    ? 'Series Title Prefix (Optional for batch)'
                    : 'Audio / Lesson Title (e.g. Darasi na 1)'
                }
                className={INPUT_CLS}
              />

              <select
                value={auCategoryId}
                onChange={(e) => setAuCategoryId(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="">Select Category (Optional)</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_en}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2 min-w-0">
                <input
                  type="number"
                  size={1}
                  value={auDuration}
                  onChange={(e) => {
                    setAuDuration(e.target.value);
                    setAuDurationManual(true);
                  }}
                  placeholder="Duration (sec)"
                  className={INPUT_CLS}
                />
                <select
                  value={auLang}
                  onChange={(e) => setAuLang(e.target.value as 'ha' | 'en' | 'ar')}
                  className={INPUT_CLS}
                >
                  <option value="ha">Hausa</option>
                  <option value="en">English</option>
                  <option value="ar">Arabic</option>
                </select>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                  3. Select 1 or Multiple Audio Files (MP3 / M4A / AMR)
                </span>
                <input
                  type="file"
                  multiple
                  accept="audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac,.amr,.3gp"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    setAuFiles(files);
                    if (files[0] && !auDurationManual) {
                      void detectLocalMediaDuration(files[0], 'audio').then((sec) => {
                        if (sec > 0) setAuDuration(String(sec));
                      });
                    }
                  }}
                  className="block w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#BDBDBD]"
                />
                {auFiles.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-[#2563EB] dark:text-[#FFA500] tabular-nums">
                      {auFiles.length} audio file(s) ·{' '}
                      {formatFileSize(auFiles.reduce((sum, f) => sum + f.size, 0))}
                    </p>
                    {auFiles.some((f) => f.size > 50 * 1024 * 1024) && (
                      <p className="text-[11px] text-amber-600 dark:text-[#FFA500] leading-snug">
                        Warning: File exceeds 50 MB Supabase Free Plan limit. Upload it to Dropbox or Archive.org and paste the link below instead.
                      </p>
                    )}
                  </div>
                )}
              </label>

              <input
                type="text"
                inputMode="url"
                size={1}
                value={auUrl}
                onChange={(e) => setAuUrl(e.target.value)}
                placeholder="Or paste Audio URL (Dropbox, Archive.org, MP3, AMR link...)"
                className={INPUT_CLS}
              />

              <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
                <Upload className="h-4 w-4 shrink-0" />
                <span>
                  {saving
                    ? 'Uploading...'
                    : auFiles.length > 1
                      ? `Publish ${auFiles.length} Audios Under Book`
                      : 'Publish Audio Under Book'}
                </span>
              </button>
            </form>

            <div className="space-y-2.5 min-w-0">
              {audios.map((a) => (
                <div key={a.id} className={ROW_CLS}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                      {a.title}
                    </p>
                    <p className="truncate text-xs text-[#475569] dark:text-[#BDBDBD]">
                      {a.scholar?.full_name || 'Unassigned'}
                      {audioBookMap[a.id] ? ` · ${audioBookMap[a.id]}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteRow('audios', a.id)}
                    className="shrink-0 text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {entity === 'videos' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[400px_1fr] min-w-0">
          <form onSubmit={handleCreateVideo} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">Publish Video</h3>
            <input
              type="text"
              size={1}
              required={!vidFile}
              value={vidTitle}
              onChange={(e) => setVidTitle(e.target.value)}
              placeholder={vidFile ? 'Video Title (Optional, uses filename)' : 'Video Title'}
              className={INPUT_CLS}
            />
            <select
              value={vidScholarId}
              onChange={(e) => setVidScholarId(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">Select Scholar (Optional)</option>
              {scholars.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.full_name}
                </option>
              ))}
            </select>
            <select
              value={vidCategoryId}
              onChange={(e) => setVidCategoryId(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">Select Category (Optional)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_en}
                </option>
              ))}
            </select>
            <input
              type="number"
              size={1}
              value={vidDuration}
              onChange={(e) => {
                setVidDuration(e.target.value);
                setVidDurationManual(true);
              }}
              placeholder="Duration (seconds)"
              className={INPUT_CLS}
            />
            <input
              type="text"
              inputMode="url"
              size={1}
              value={vidUrl}
              onChange={(e) => setVidUrl(e.target.value)}
              placeholder="Or paste Social / Video Link (YouTube, TikTok, IG, FB, Dropbox, MP4)"
              className={INPUT_CLS}
            />
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                Video File (MP4 / WebM / MOV)
              </span>
              <input
                type="file"
                accept="video/*,.mp4,.webm,.mov,.m4v,.3gp,.mkv"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setVidFile(file);
                  if (file && !vidDurationManual) {
                    void detectLocalMediaDuration(file, 'video').then((sec) => {
                      if (sec > 0) setVidDuration(String(sec));
                    });
                  }
                }}
                className="block w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#BDBDBD]"
              />
              {vidFile && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-[#2563EB] dark:text-[#FFA500] tabular-nums">
                    {vidFile.name} · {formatFileSize(vidFile.size)}
                  </p>
                  {vidFile.size > 50 * 1024 * 1024 && (
                    <p className="text-[11px] text-amber-600 dark:text-[#FFA500] leading-snug">
                      Warning: Video exceeds 50 MB Supabase Free Plan limit. Upload to Dropbox/YouTube and paste link above.
                    </p>
                  )}
                </div>
              )}
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                Video Thumbnail Image (Optional)
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setVidThumbFile(e.target.files?.[0] || null)}
                className="block w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#BDBDBD]"
              />
            </label>
            <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
              {saving ? 'Uploading...' : 'Publish Video'}
            </button>
          </form>

          <div className="space-y-2.5">
            {videos.map((v) => (
              <div key={v.id} className={ROW_CLS}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    {v.title}
                  </p>
                  <p className="truncate text-xs text-[#475569] dark:text-[#BDBDBD]">
                    {v.scholar?.full_name || 'Unassigned'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('videos', v.id)}
                  className="shrink-0 text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {entity === 'categories' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr] min-w-0">
          <form onSubmit={handleCreateCategory} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">Add Category</h3>
            <input
              type="text"
              size={1}
              required
              value={catNameEn}
              onChange={(e) => setCatNameEn(e.target.value)}
              placeholder="Name (English)"
              className={INPUT_CLS}
            />
            <input
              type="text"
              size={1}
              value={catNameHa}
              onChange={(e) => setCatNameHa(e.target.value)}
              placeholder="Name (Hausa)"
              className={INPUT_CLS}
            />
            <input
              type="text"
              size={1}
              value={catNameAr}
              onChange={(e) => setCatNameAr(e.target.value)}
              placeholder="Name (Arabic)"
              className={INPUT_CLS}
            />
            <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
              Create Category
            </button>
          </form>

          <div className="space-y-2.5 min-w-0">
            {categories.map((c) => (
              <div key={c.id} className={ROW_CLS}>
                <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF] min-w-0 flex-1 truncate">
                  {c.name_en} {c.name_ha ? `· ${c.name_ha}` : ''}
                </p>
                <button
                  type="button"
                  onClick={() => void deleteRow('categories', c.id)}
                  className="shrink-0 text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {entity === 'playlists' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr] min-w-0">
          <form onSubmit={handleCreatePlaylist} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              Create Book / Official Playlist
            </h3>
            <select
              value={plScholarId}
              onChange={(e) => setPlScholarId(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">General Playlist (No Specific Scholar)</option>
              {scholars.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title_prefix ? `${s.title_prefix} ` : ''}
                  {s.full_name}
                </option>
              ))}
            </select>
            <input
              type="text"
              size={1}
              required
              value={plTitle}
              onChange={(e) => setPlTitle(e.target.value)}
              placeholder={plScholarId ? 'Book Title (Sunan Littafi)' : 'Playlist Title'}
              className={INPUT_CLS}
            />
            <select
              value={plType}
              onChange={(e) => setPlType(e.target.value as 'audio' | 'video' | 'mixed')}
              className={INPUT_CLS}
            >
              <option value="audio">Audio</option>
              <option value="video">Video</option>
              <option value="mixed">Mixed</option>
            </select>
            <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
              {plScholarId ? 'Create Scholar Book' : 'Create Playlist'}
            </button>
          </form>

          <div className="space-y-2.5 min-w-0">
            {playlists.map((pl) => (
              <div key={pl.id} className={ROW_CLS}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    {pl.title}
                  </p>
                  <p className="truncate text-xs text-[#475569] dark:text-[#BDBDBD]">
                    {pl.scholar?.full_name ? `${pl.scholar.full_name} · ` : ''}
                    {pl.media_type} · {bookItemCounts[pl.id] ?? pl.items_count} items
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('playlists', pl.id)}
                  className="shrink-0 text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {entity === 'banners' && (
        <div className="space-y-6">
          {/* Slide Rotation Timing Settings */}
          <form
            onSubmit={handleSaveSlideInterval}
            className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-5 flex flex-wrap items-end justify-between gap-4 shadow-sm"
          >
            <div className="space-y-1 min-w-0">
              <p className="flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                <Clock className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
                <span>Home Hero Slideshow Timing (Seconds)</span>
              </p>
              <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
                Choose how many seconds before the hero screen switches to the next photo (2–60s).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {['3', '5', '8', '10'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setSlideIntervalSec(preset)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold border cursor-pointer ${
                    slideIntervalSec === preset
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB] dark:border-[#FFA500] dark:bg-[#FFA500]/15 dark:text-[#FFA500]'
                      : 'border-[#DBEAFE] dark:border-[#333333] text-[#475569] dark:text-[#BDBDBD]'
                  }`}
                >
                  {preset}s
                </button>
              ))}
              <input
                type="number"
                min={2}
                max={60}
                value={slideIntervalSec}
                onChange={(e) => setSlideIntervalSec(e.target.value)}
                aria-label="Slide interval in seconds"
                className="w-20 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-1.5 text-sm font-mono text-[#0F172A] dark:text-[#FFFFFF]"
              />
              <button
                type="submit"
                disabled={savingInterval}
                className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-4 py-2 text-xs font-bold cursor-pointer"
              >
                {savingInterval ? 'Saving...' : 'Save Seconds'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[380px_1fr] min-w-0">
            <form onSubmit={handleCreateBanner} className={CARD_CLS}>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                Add Hero Slideshow Photos
              </h3>
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                  Select 1 or Multiple Photos (JPG / PNG / WebP)
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  onChange={(e) => setBanFiles(Array.from(e.target.files || []))}
                  className="block w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#BDBDBD]"
                />
                {banFiles.length > 0 && (
                  <p className="text-[11px] font-semibold text-[#2563EB] dark:text-[#FFA500]">
                    {banFiles.length} image(s) ready to upload
                  </p>
                )}
              </label>
              <input
                type="url"
                size={1}
                value={banUrlInput}
                onChange={(e) => setBanUrlInput(e.target.value)}
                placeholder="Or paste Image URL (https://...)"
                className={INPUT_CLS}
              />
              <input
                type="text"
                size={1}
                value={banTitleEn}
                onChange={(e) => setBanTitleEn(e.target.value)}
                placeholder="Photo Caption (Optional)"
                className={INPUT_CLS}
              />
              <input
                type="text"
                size={1}
                value={banSubEn}
                onChange={(e) => setBanSubEn(e.target.value)}
                placeholder="Subtitle (Optional)"
                className={INPUT_CLS}
              />
              <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
                <ImagePlus className="h-4 w-4" />
                <span>{saving ? 'Uploading...' : 'Publish Hero Photo(s)'}</span>
              </button>
            </form>

            <div className="space-y-2.5 min-w-0">
              {banners.length === 0 ? (
                <div className={ROW_CLS}>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
                    No hero photos uploaded yet. Upload photos on the left to display a rotating slideshow on the Home screen.
                  </p>
                </div>
              ) : (
                banners.map((b) => (
                  <div key={b.id} className={ROW_CLS}>
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <img
                        src={b.image_url}
                        alt={b.title_en}
                        loading="lazy"
                        decoding="async"
                        className="h-14 w-24 rounded-lg object-cover border border-[#DBEAFE] dark:border-[#333333] shrink-0 bg-[#0B0B0B]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                          {b.title_en}
                        </p>
                        {b.subtitle_en && (
                          <p className="truncate text-xs text-[#475569] dark:text-[#BDBDBD]">
                            {b.subtitle_en}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteRow('homepage_banners', b.id)}
                      aria-label="Delete hero photo"
                      className="text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {entity === 'announcements' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr] min-w-0">
          <form onSubmit={handleCreateAnnouncement} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              Publish Announcement
            </h3>
            <input
              type="text"
              size={1}
              required
              value={annTitleEn}
              onChange={(e) => setAnnTitleEn(e.target.value)}
              placeholder="Title"
              className={INPUT_CLS}
            />
            <textarea
              rows={3}
              required
              value={annBodyEn}
              onChange={(e) => setAnnBodyEn(e.target.value)}
              placeholder="Announcement text..."
              className={INPUT_CLS}
            />
            <select
              value={annPriority}
              onChange={(e) =>
                setAnnPriority(e.target.value as 'low' | 'normal' | 'high' | 'urgent')
              }
              className={INPUT_CLS}
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
              Publish Announcement
            </button>
          </form>

          <div className="space-y-2.5 min-w-0">
            {announcements.map((a) => (
              <div key={a.id} className={ROW_CLS}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    {a.title_en}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">{a.priority}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('announcements', a.id)}
                  className="shrink-0 text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
