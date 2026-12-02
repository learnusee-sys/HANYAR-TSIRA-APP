import { useCallback, useEffect, useState } from 'react';
import { ImagePlus, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { supabase, uploadStorageFile } from '../../lib/supabase';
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
  'w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-sm text-[#0F172A] dark:text-[#FFFFFF] placeholder:text-[#64748B] dark:placeholder:text-[#737373] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none';

const CARD_CLS =
  'rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-5 space-y-3 h-fit shadow-sm min-w-0';

const ROW_CLS =
  'flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5 shadow-sm min-w-0';

const PRIMARY_BTN_CLS =
  'w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] py-2.5 text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors';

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

  // Scholar form (Create + Edit)
  const [editingScholarId, setEditingScholarId] = useState<string | null>(null);
  const [scName, setScName] = useState('');
  const [scPrefix, setScPrefix] = useState('Sheikh');
  const [scCountry, setScCountry] = useState('Nigeria');
  const [scBio, setScBio] = useState('');
  const [scImgUrlInput, setScImgUrlInput] = useState('');
  const [scImgFile, setScImgFile] = useState<File | null>(null);
  const [scImgPreview, setScImgPreview] = useState<string | null>(null);
  const [scBannerUrlInput, setScBannerUrlInput] = useState('');
  const [scBannerFile, setScBannerFile] = useState<File | null>(null);
  const [scBannerPreview, setScBannerPreview] = useState<string | null>(null);

  // Audio form
  const [auTitle, setAuTitle] = useState('');
  const [auScholarId, setAuScholarId] = useState('');
  const [auCategoryId, setAuCategoryId] = useState('');
  const [auDuration, setAuDuration] = useState('600');
  const [auLang, setAuLang] = useState<'ha' | 'en' | 'ar'>('ha');
  const [auUrl, setAuUrl] = useState('');
  const [auFile, setAuFile] = useState<File | null>(null);

  // Video form
  const [vidTitle, setVidTitle] = useState('');
  const [vidScholarId, setVidScholarId] = useState('');
  const [vidCategoryId, setVidCategoryId] = useState('');
  const [vidDuration, setVidDuration] = useState('900');
  const [vidUrl, setVidUrl] = useState('');
  const [vidFile, setVidFile] = useState<File | null>(null);
  const [vidThumbFile, setVidThumbFile] = useState<File | null>(null);

  // Category form
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameHa, setCatNameHa] = useState('');
  const [catNameAr, setCatNameAr] = useState('');

  // Playlist form
  const [plTitle, setPlTitle] = useState('');
  const [plType, setPlType] = useState<'audio' | 'video' | 'mixed'>('audio');

  // Banner form
  const [banTitleEn, setBanTitleEn] = useState('');
  const [banSubEn, setBanSubEn] = useState('');
  const [banFile, setBanFile] = useState<File | null>(null);

  // Announcement form
  const [annTitleEn, setAnnTitleEn] = useState('');
  const [annBodyEn, setAnnBodyEn] = useState('');
  const [annPriority, setAnnPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');

  const showFeedback = (msg: string, isError = false) => {
    setStatusMsg(msg);
    setStatusIsError(isError);
  };

  const loadAll = useCallback(async () => {
    const [scRes, catRes, auRes, vidRes, plRes, banRes, annRes] = await Promise.all([
      supabase.from('scholars').select('*').order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('sort_order', { ascending: true }),
      supabase
        .from('audios')
        .select('*, scholar:scholars(*)')
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('videos')
        .select('*, scholar:scholars(*)')
        .order('created_at', { ascending: false })
        .limit(40),
      supabase.from('playlists').select('*').order('created_at', { ascending: false }).limit(40),
      supabase.from('homepage_banners').select('*').order('sort_order', { ascending: true }),
      supabase.from('announcements').select('*').order('created_at', { ascending: false }),
    ]);
    setScholars((scRes.data as Scholar[]) || []);
    setCategories((catRes.data as Category[]) || []);
    setAudios((auRes.data as AudioItem[]) || []);
    setVideos((vidRes.data as VideoItem[]) || []);
    setPlaylists((plRes.data as Playlist[]) || []);
    setBanners((banRes.data as HomepageBanner[]) || []);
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
    if (scImgFile) {
      const up = await uploadStorageFile(
        'scholar-images',
        `scholars/${Date.now()}_${scImgFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
        scImgFile
      );
      if (up.error || !up.publicUrl) {
        setSaving(false);
        showFeedback(up.error || 'Scholar profile photo upload failed.', true);
        return;
      }
      imgUrl = up.publicUrl;
    }

    let bannerUrl: string | null = scBannerUrlInput.trim() || null;
    if (scBannerFile) {
      const upB = await uploadStorageFile(
        'scholar-images',
        `scholar-banners/${Date.now()}_${scBannerFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
        scBannerFile
      );
      if (upB.error || !upB.publicUrl) {
        setSaving(false);
        showFeedback(upB.error || 'Scholar banner upload failed.', true);
        return;
      }
      bannerUrl = upB.publicUrl;
    }

    if (editingScholarId) {
      const { error } = await supabase
        .from('scholars')
        .update({
          title_prefix: scPrefix.trim() || null,
          full_name: scName.trim(),
          country: scCountry.trim() || null,
          biography: scBio.trim() || null,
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
        biography: scBio.trim() || null,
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

  const handleCreateAudio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auTitle.trim() || (!auUrl.trim() && !auFile)) return;
    setSaving(true);
    setStatusMsg(null);
    let finalUrl = auUrl.trim();
    if (auFile) {
      const up = await uploadStorageFile(
        'audio-files',
        `audios/${Date.now()}_${auFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
        auFile
      );
      if (up.error || !up.publicUrl) {
        setSaving(false);
        showFeedback(up.error || 'Audio upload failed', true);
        return;
      }
      finalUrl = up.publicUrl;
    }
    const { data, error } = await supabase
      .from('audios')
      .insert({
        title: auTitle.trim(),
        scholar_id: auScholarId || null,
        category_id: auCategoryId || null,
        audio_url: finalUrl,
        duration_seconds: Number(auDuration) || 0,
        language: auLang,
        is_featured: true,
        is_downloadable: true,
        is_published: true,
        created_by: adminUserId,
      })
      .select('id')
      .single();
    setSaving(false);
    if (error) showFeedback(error.message, true);
    else {
      await onLogAction('create_audio', 'audio', data?.id);
      setAuTitle('');
      setAuUrl('');
      setAuFile(null);
      showFeedback('Audio published.');
      await loadAll();
    }
  };

  const handleCreateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vidTitle.trim() || (!vidUrl.trim() && !vidFile)) return;
    setSaving(true);
    setStatusMsg(null);
    let finalUrl = vidUrl.trim();
    if (vidFile) {
      const up = await uploadStorageFile(
        'video-files',
        `videos/${Date.now()}_${vidFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
        vidFile
      );
      if (up.error || !up.publicUrl) {
        setSaving(false);
        showFeedback(up.error || 'Video upload failed', true);
        return;
      }
      finalUrl = up.publicUrl;
    }
    let thumbUrl: string | null = null;
    if (vidThumbFile) {
      const upT = await uploadStorageFile(
        'scholar-images',
        `video-thumbs/${Date.now()}_${vidThumbFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
        vidThumbFile
      );
      if (upT.error) {
        setSaving(false);
        showFeedback(upT.error, true);
        return;
      }
      if (upT.publicUrl) thumbUrl = upT.publicUrl;
    }
    const { data, error } = await supabase
      .from('videos')
      .insert({
        title: vidTitle.trim(),
        scholar_id: vidScholarId || null,
        category_id: vidCategoryId || null,
        video_url: finalUrl,
        thumbnail_url: thumbUrl,
        duration_seconds: Number(vidDuration) || 0,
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
      showFeedback('Official playlist created.');
      await loadAll();
    }
  };

  const handleCreateBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTitleEn.trim() || !banFile) return;
    setSaving(true);
    const up = await uploadStorageFile(
      'homepage-banners',
      `banners/${Date.now()}_${banFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
      banFile
    );
    if (up.error || !up.publicUrl) {
      setSaving(false);
      showFeedback(up.error || 'Banner image upload failed', true);
      return;
    }
    const { data, error } = await supabase
      .from('homepage_banners')
      .insert({
        title_en: banTitleEn.trim(),
        subtitle_en: banSubEn.trim() || null,
        image_url: up.publicUrl,
        is_active: true,
      })
      .select('id')
      .single();
    setSaving(false);
    if (error) showFeedback(error.message, true);
    else {
      await onLogAction('create_banner', 'homepage_banner', data?.id);
      setBanTitleEn('');
      setBanSubEn('');
      setBanFile(null);
      showFeedback('Banner published.');
      await loadAll();
    }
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
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            statusIsError
              ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
              : 'border-[#2563EB] dark:border-[#FFA500] bg-[#EFF6FF] dark:bg-[#171717] text-[#1D4ED8] dark:text-[#FFA500]'
          }`}
        >
          {statusMsg}
        </div>
      )}

      {entity === 'scholars' && (
        <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
          <form onSubmit={handleSaveScholar} className={CARD_CLS}>
            <div className="flex items-center justify-between gap-2">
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
            <div className="rounded-xl border border-dashed border-[#93C5FD] dark:border-[#444444] bg-[#EFF6FF] dark:bg-[#0B0B0B] p-3.5 space-y-2.5 overflow-hidden">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={activePhotoPreview || LOGO_SRC}
                  alt="Scholar preview"
                  className="h-16 w-16 rounded-xl border border-[#BFDBFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] object-cover shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    Scholar Profile Photo (JPG / PNG)
                  </p>
                  <p className="truncate text-[11px] text-[#475569] dark:text-[#BDBDBD]">
                    {scImgFile ? scImgFile.name : 'Upload square portrait photo or paste URL below'}
                  </p>
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-3 py-1.5 text-[11px] font-bold cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                    <span>{activePhotoPreview ? 'Change Photo' : 'Upload Scholar Photo'}</span>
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
                value={scImgUrlInput}
                onChange={(e) => setScImgUrlInput(e.target.value)}
                placeholder="Or paste Scholar Photo URL (https://...)"
                className={INPUT_CLS}
              />
            </div>

            {/* Scholar Banner Upload Box */}
            <div className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] p-3 space-y-2 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF]">
                  Scholar Cover Banner (Optional)
                </span>
                <label className="inline-flex max-w-full items-center gap-1 rounded-lg border border-[#BFDBFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-2.5 py-1 text-[11px] font-semibold text-[#2563EB] dark:text-[#FFA500] cursor-pointer">
                  <Upload className="h-3 w-3 shrink-0" />
                  <span className="truncate max-w-[160px]">{scBannerFile ? scBannerFile.name : 'Choose Banner'}</span>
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
                value={scBannerUrlInput}
                onChange={(e) => setScBannerUrlInput(e.target.value)}
                placeholder="Or paste Banner Image URL (Optional)"
                className={INPUT_CLS}
              />
            </div>

            <input
              type="text"
              value={scPrefix}
              onChange={(e) => setScPrefix(e.target.value)}
              placeholder="Title prefix (Sheikh / Dr. / Ustaz)"
              className={INPUT_CLS}
            />
            <input
              type="text"
              required
              value={scName}
              onChange={(e) => setScName(e.target.value)}
              placeholder="Full Name"
              className={INPUT_CLS}
            />
            <input
              type="text"
              value={scCountry}
              onChange={(e) => setScCountry(e.target.value)}
              placeholder="Country"
              className={INPUT_CLS}
            />
            <textarea
              rows={3}
              value={scBio}
              onChange={(e) => setScBio(e.target.value)}
              placeholder="Biography"
              className={INPUT_CLS}
            />
            <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
              <Plus className="h-4 w-4" />
              <span>
                {saving
                  ? 'Saving...'
                  : editingScholarId
                    ? 'Save Scholar Changes'
                    : 'Publish Scholar'}
              </span>
            </button>
          </form>

          <div className="space-y-2.5">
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
                      {s.profile_image_url ? 'Photo uploaded' : 'No photo yet'}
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

      {entity === 'audios' && (
        <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
          <form onSubmit={handleCreateAudio} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">Publish Audio</h3>
            <input
              type="text"
              required
              value={auTitle}
              onChange={(e) => setAuTitle(e.target.value)}
              placeholder="Audio Title"
              className={INPUT_CLS}
            />
            <select
              value={auScholarId}
              onChange={(e) => setAuScholarId(e.target.value)}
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
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={auDuration}
                onChange={(e) => setAuDuration(e.target.value)}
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
            <input
              type="url"
              value={auUrl}
              onChange={(e) => setAuUrl(e.target.value)}
              placeholder="Or paste audio URL"
              className={INPUT_CLS}
            />
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                Audio File (MP3 / M4A)
              </span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setAuFile(e.target.files?.[0] || null)}
                className="block w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#BDBDBD]"
              />
            </label>
            <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
              {saving ? 'Uploading...' : 'Publish Audio'}
            </button>
          </form>

          <div className="space-y-2.5">
            {audios.map((a) => (
              <div key={a.id} className={ROW_CLS}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    {a.title}
                  </p>
                  <p className="truncate text-xs text-[#475569] dark:text-[#BDBDBD]">
                    {a.scholar?.full_name || 'Unassigned'}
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
      )}

      {entity === 'videos' && (
        <div className="grid gap-6 lg:grid-cols-[400px_1fr]">
          <form onSubmit={handleCreateVideo} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">Publish Video</h3>
            <input
              type="text"
              required
              value={vidTitle}
              onChange={(e) => setVidTitle(e.target.value)}
              placeholder="Video Title"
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
              value={vidDuration}
              onChange={(e) => setVidDuration(e.target.value)}
              placeholder="Duration (seconds)"
              className={INPUT_CLS}
            />
            <input
              type="url"
              value={vidUrl}
              onChange={(e) => setVidUrl(e.target.value)}
              placeholder="Or paste MP4 video URL"
              className={INPUT_CLS}
            />
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                Video File (MP4 / WebM)
              </span>
              <input
                type="file"
                accept="video/*"
                onChange={(e) => setVidFile(e.target.files?.[0] || null)}
                className="block w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#BDBDBD]"
              />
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
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <form onSubmit={handleCreateCategory} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">Add Category</h3>
            <input
              type="text"
              required
              value={catNameEn}
              onChange={(e) => setCatNameEn(e.target.value)}
              placeholder="Name (English)"
              className={INPUT_CLS}
            />
            <input
              type="text"
              value={catNameHa}
              onChange={(e) => setCatNameHa(e.target.value)}
              placeholder="Name (Hausa)"
              className={INPUT_CLS}
            />
            <input
              type="text"
              value={catNameAr}
              onChange={(e) => setCatNameAr(e.target.value)}
              placeholder="Name (Arabic)"
              className={INPUT_CLS}
            />
            <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
              Create Category
            </button>
          </form>

          <div className="space-y-2.5">
            {categories.map((c) => (
              <div key={c.id} className={ROW_CLS}>
                <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                  {c.name_en} {c.name_ha ? `· ${c.name_ha}` : ''}
                </p>
                <button
                  type="button"
                  onClick={() => void deleteRow('categories', c.id)}
                  className="text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {entity === 'playlists' && (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <form onSubmit={handleCreatePlaylist} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              Create Official Playlist
            </h3>
            <input
              type="text"
              required
              value={plTitle}
              onChange={(e) => setPlTitle(e.target.value)}
              placeholder="Playlist Title"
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
              Create Playlist
            </button>
          </form>

          <div className="space-y-2.5">
            {playlists.map((pl) => (
              <div key={pl.id} className={ROW_CLS}>
                <div>
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">{pl.title}</p>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
                    {pl.media_type} · {pl.items_count} items
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('playlists', pl.id)}
                  className="text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {entity === 'banners' && (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <form onSubmit={handleCreateBanner} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              Add Homepage Banner
            </h3>
            <input
              type="text"
              required
              value={banTitleEn}
              onChange={(e) => setBanTitleEn(e.target.value)}
              placeholder="Headline (English)"
              className={INPUT_CLS}
            />
            <input
              type="text"
              value={banSubEn}
              onChange={(e) => setBanSubEn(e.target.value)}
              placeholder="Subtitle (English)"
              className={INPUT_CLS}
            />
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                Banner Image (JPG / PNG)
              </span>
              <input
                type="file"
                required
                accept="image/*"
                onChange={(e) => setBanFile(e.target.files?.[0] || null)}
                className="block w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3 py-2 text-xs text-[#0F172A] dark:text-[#BDBDBD]"
              />
            </label>
            <button type="submit" disabled={saving} className={PRIMARY_BTN_CLS}>
              Publish Banner
            </button>
          </form>

          <div className="space-y-2.5">
            {banners.map((b) => (
              <div key={b.id} className={ROW_CLS}>
                <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                  {b.title_en}
                </p>
                <button
                  type="button"
                  onClick={() => void deleteRow('homepage_banners', b.id)}
                  className="text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {entity === 'announcements' && (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <form onSubmit={handleCreateAnnouncement} className={CARD_CLS}>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              Publish Announcement
            </h3>
            <input
              type="text"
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

          <div className="space-y-2.5">
            {announcements.map((a) => (
              <div key={a.id} className={ROW_CLS}>
                <div>
                  <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    {a.title_en}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">{a.priority}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('announcements', a.id)}
                  className="text-[#64748B] dark:text-[#BDBDBD] hover:text-red-500 cursor-pointer"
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
