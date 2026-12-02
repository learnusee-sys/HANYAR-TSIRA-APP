import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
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

type CmsEntity = 'scholars' | 'audios' | 'videos' | 'categories' | 'playlists' | 'banners' | 'announcements';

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
  const [saving, setSaving] = useState(false);

  // Scholar form
  const [scName, setScName] = useState('');
  const [scPrefix, setScPrefix] = useState('Sheikh');
  const [scCountry, setScCountry] = useState('Nigeria');
  const [scBio, setScBio] = useState('');
  const [scImgFile, setScImgFile] = useState<File | null>(null);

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

  const loadAll = useCallback(async () => {
    const [scRes, catRes, auRes, vidRes, plRes, banRes, annRes] = await Promise.all([
      supabase.from('scholars').select('*').order('created_at', { ascending: false }),
      supabase.from('categories').select('*').order('sort_order', { ascending: true }),
      supabase.from('audios').select('*, scholar:scholars(*)').order('created_at', { ascending: false }).limit(40),
      supabase.from('videos').select('*, scholar:scholars(*)').order('created_at', { ascending: false }).limit(40),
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

  const slugify = (val: string) =>
    `${val.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString(36)}`;

  const handleCreateScholar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scName.trim()) return;
    setSaving(true);
    setStatusMsg(null);
    let imgUrl: string | null = null;
    if (scImgFile) {
      const up = await uploadStorageFile(
        'scholar-images',
        `scholars/${Date.now()}_${scImgFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
        scImgFile
      );
      if (up.publicUrl) imgUrl = up.publicUrl;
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
        is_verified: true,
        is_featured: true,
        is_published: true,
      })
      .select('id')
      .single();
    setSaving(false);
    if (error) {
      setStatusMsg(error.message);
    } else {
      await onLogAction('create_scholar', 'scholar', data?.id);
      setScName('');
      setScBio('');
      setScImgFile(null);
      setStatusMsg('Scholar published.');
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
        setStatusMsg(up.error || 'Audio upload failed');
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
    if (error) setStatusMsg(error.message);
    else {
      await onLogAction('create_audio', 'audio', data?.id);
      setAuTitle('');
      setAuUrl('');
      setAuFile(null);
      setStatusMsg('Audio published.');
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
        setStatusMsg(up.error || 'Video upload failed');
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
    if (error) setStatusMsg(error.message);
    else {
      await onLogAction('create_video', 'video', data?.id);
      setVidTitle('');
      setVidUrl('');
      setVidFile(null);
      setVidThumbFile(null);
      setStatusMsg('Video published.');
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
    if (error) setStatusMsg(error.message);
    else {
      await onLogAction('create_category', 'category', data?.id);
      setCatNameEn('');
      setCatNameHa('');
      setCatNameAr('');
      setStatusMsg('Category created.');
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
    if (error) setStatusMsg(error.message);
    else {
      await onLogAction('create_playlist', 'playlist', data?.id);
      setPlTitle('');
      setStatusMsg('Official playlist created.');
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
      setStatusMsg(up.error || 'Banner image upload failed');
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
    if (error) setStatusMsg(error.message);
    else {
      await onLogAction('create_banner', 'homepage_banner', data?.id);
      setBanTitleEn('');
      setBanSubEn('');
      setBanFile(null);
      setStatusMsg('Banner published.');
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
    if (error) setStatusMsg(error.message);
    else {
      await onLogAction('create_announcement', 'announcement', data?.id);
      setAnnTitleEn('');
      setAnnBodyEn('');
      setStatusMsg('Announcement published.');
      await loadAll();
    }
  };

  const deleteRow = async (
    table: 'scholars' | 'audios' | 'videos' | 'categories' | 'playlists' | 'homepage_banners' | 'announcements',
    id: string
  ) => {
    await supabase.from(table).delete().eq('id', id);
    await onLogAction(`delete_${table}`, table, id);
    await loadAll();
  };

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
            className={`rounded-lg px-3.5 py-2 text-xs font-bold capitalize cursor-pointer ${
              entity === item
                ? 'bg-[#FFA500] text-[#0B0B0B]'
                : 'border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#525252] dark:text-[#BDBDBD]'
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-[#FFA500] bg-[#171717] px-4 py-2.5 text-xs font-semibold text-[#FFA500]">
          {statusMsg}
        </div>
      )}

      {entity === 'scholars' && (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <form
            onSubmit={handleCreateScholar}
            className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold">Add Scholar</h3>
            <input
              type="text"
              value={scPrefix}
              onChange={(e) => setScPrefix(e.target.value)}
              placeholder="Title prefix (Sheikh / Dr. / Ustaz)"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="text"
              required
              value={scName}
              onChange={(e) => setScName(e.target.value)}
              placeholder="Full Name"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="text"
              value={scCountry}
              onChange={(e) => setScCountry(e.target.value)}
              placeholder="Country"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <textarea
              rows={3}
              value={scBio}
              onChange={(e) => setScBio(e.target.value)}
              placeholder="Biography"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setScImgFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#BDBDBD]"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FFA500] py-2.5 text-xs font-bold text-[#0B0B0B] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Publish Scholar'}</span>
            </button>
          </form>

          <div className="space-y-2.5">
            {scholars.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5"
              >
                <div>
                  <p className="text-sm font-bold">
                    {s.title_prefix ? `${s.title_prefix} ` : ''}
                    {s.full_name}
                  </p>
                  <p className="text-xs text-[#737373] dark:text-[#BDBDBD]">{s.country}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('scholars', s.id)}
                  className="text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {entity === 'audios' && (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <form
            onSubmit={handleCreateAudio}
            className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold">Publish Audio</h3>
            <input
              type="text"
              required
              value={auTitle}
              onChange={(e) => setAuTitle(e.target.value)}
              placeholder="Audio Title"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <select
              value={auScholarId}
              onChange={(e) => setAuScholarId(e.target.value)}
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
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
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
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
                className="rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
              />
              <select
                value={auLang}
                onChange={(e) => setAuLang(e.target.value as 'ha' | 'en' | 'ar')}
                className="rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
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
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => setAuFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#BDBDBD]"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#FFA500] py-2.5 text-xs font-bold text-[#0B0B0B] cursor-pointer"
            >
              {saving ? 'Uploading...' : 'Publish Audio'}
            </button>
          </form>

          <div className="space-y-2.5">
            {audios.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{a.title}</p>
                  <p className="text-xs text-[#737373] dark:text-[#BDBDBD]">
                    {a.scholar?.full_name || 'Unassigned'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('audios', a.id)}
                  className="text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {entity === 'videos' && (
        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <form
            onSubmit={handleCreateVideo}
            className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold">Publish Video</h3>
            <input
              type="text"
              required
              value={vidTitle}
              onChange={(e) => setVidTitle(e.target.value)}
              placeholder="Video Title"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <select
              value={vidScholarId}
              onChange={(e) => setVidScholarId(e.target.value)}
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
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
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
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
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="url"
              value={vidUrl}
              onChange={(e) => setVidUrl(e.target.value)}
              placeholder="Or paste MP4 video URL"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="file"
              accept="video/*"
              onChange={(e) => setVidFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#BDBDBD]"
            />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setVidThumbFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#BDBDBD]"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#FFA500] py-2.5 text-xs font-bold text-[#0B0B0B] cursor-pointer"
            >
              {saving ? 'Uploading...' : 'Publish Video'}
            </button>
          </form>

          <div className="space-y-2.5">
            {videos.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">{v.title}</p>
                  <p className="text-xs text-[#737373] dark:text-[#BDBDBD]">
                    {v.scholar?.full_name || 'Unassigned'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('videos', v.id)}
                  className="text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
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
          <form
            onSubmit={handleCreateCategory}
            className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold">Add Category</h3>
            <input
              type="text"
              required
              value={catNameEn}
              onChange={(e) => setCatNameEn(e.target.value)}
              placeholder="Name (English)"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="text"
              value={catNameHa}
              onChange={(e) => setCatNameHa(e.target.value)}
              placeholder="Name (Hausa)"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="text"
              value={catNameAr}
              onChange={(e) => setCatNameAr(e.target.value)}
              placeholder="Name (Arabic)"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#FFA500] py-2.5 text-xs font-bold text-[#0B0B0B] cursor-pointer"
            >
              Create Category
            </button>
          </form>

          <div className="space-y-2.5">
            {categories.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5"
              >
                <p className="text-sm font-bold">
                  {c.name_en} {c.name_ha ? `· ${c.name_ha}` : ''}
                </p>
                <button
                  type="button"
                  onClick={() => void deleteRow('categories', c.id)}
                  className="text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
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
          <form
            onSubmit={handleCreatePlaylist}
            className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold">Create Official Playlist</h3>
            <input
              type="text"
              required
              value={plTitle}
              onChange={(e) => setPlTitle(e.target.value)}
              placeholder="Playlist Title"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <select
              value={plType}
              onChange={(e) => setPlType(e.target.value as 'audio' | 'video' | 'mixed')}
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            >
              <option value="audio">Audio</option>
              <option value="video">Video</option>
              <option value="mixed">Mixed</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#FFA500] py-2.5 text-xs font-bold text-[#0B0B0B] cursor-pointer"
            >
              Create Playlist
            </button>
          </form>

          <div className="space-y-2.5">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5"
              >
                <div>
                  <p className="text-sm font-bold">{pl.title}</p>
                  <p className="text-xs text-[#737373] dark:text-[#BDBDBD]">
                    {pl.media_type} · {pl.items_count} items
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('playlists', pl.id)}
                  className="text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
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
          <form
            onSubmit={handleCreateBanner}
            className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold">Add Homepage Banner</h3>
            <input
              type="text"
              required
              value={banTitleEn}
              onChange={(e) => setBanTitleEn(e.target.value)}
              placeholder="Headline (English)"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="text"
              value={banSubEn}
              onChange={(e) => setBanSubEn(e.target.value)}
              placeholder="Subtitle (English)"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <input
              type="file"
              required
              accept="image/*"
              onChange={(e) => setBanFile(e.target.files?.[0] || null)}
              className="block w-full text-xs text-[#BDBDBD]"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#FFA500] py-2.5 text-xs font-bold text-[#0B0B0B] cursor-pointer"
            >
              Publish Banner
            </button>
          </form>

          <div className="space-y-2.5">
            {banners.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5"
              >
                <p className="text-sm font-bold">{b.title_en}</p>
                <button
                  type="button"
                  onClick={() => void deleteRow('homepage_banners', b.id)}
                  className="text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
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
          <form
            onSubmit={handleCreateAnnouncement}
            className="rounded-2xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 space-y-3 h-fit"
          >
            <h3 className="text-sm font-bold">Publish Announcement</h3>
            <input
              type="text"
              required
              value={annTitleEn}
              onChange={(e) => setAnnTitleEn(e.target.value)}
              placeholder="Title"
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <textarea
              rows={3}
              required
              value={annBodyEn}
              onChange={(e) => setAnnBodyEn(e.target.value)}
              placeholder="Announcement text..."
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            />
            <select
              value={annPriority}
              onChange={(e) => setAnnPriority(e.target.value as 'low' | 'normal' | 'high' | 'urgent')}
              className="w-full rounded-xl border border-[#333333] bg-[#0B0B0B] px-3 py-2 text-sm text-[#FFFFFF]"
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#FFA500] py-2.5 text-xs font-bold text-[#0B0B0B] cursor-pointer"
            >
              Publish Announcement
            </button>
          </form>

          <div className="space-y-2.5">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-xl border border-[#E5E5E5] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5"
              >
                <div>
                  <p className="text-sm font-bold">{a.title_en}</p>
                  <p className="text-xs text-[#737373] dark:text-[#BDBDBD]">{a.priority}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteRow('announcements', a.id)}
                  className="text-[#BDBDBD] hover:text-[#FFA500] cursor-pointer"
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
