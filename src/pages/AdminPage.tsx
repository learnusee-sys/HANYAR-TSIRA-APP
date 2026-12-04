import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Bell,
  Film,
  Flag,
  Globe,
  Headphones,
  Heart,
  LayoutDashboard,
  Menu,
  PlaySquare,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatCompactCount, supabase } from '../lib/supabase';
import type { AdminRole, AdminUserRecord, PlatformIdentitySettings, Profile } from '../types/database';
import { AdminCmsTab } from './admin/AdminCmsTab';

type AdminTab =
  | 'dashboard'
  | 'content'
  | 'users'
  | 'admins'
  | 'moderation'
  | 'broadcasts'
  | 'settings'
  | 'logs';

interface DashboardStats {
  total_users: number;
  total_scholars: number;
  total_audios: number;
  total_videos: number;
  total_reels: number;
  total_likes: number;
  pending_reports: number;
  suspended_users: number;
}

interface ModerationReportRow {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  status: string;
  created_at: string;
}

interface AdminLogRow {
  id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  created_at: string;
}

const INPUT_CLS =
  'w-full max-w-full min-w-0 box-border rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none';

const LOGO_SRC = `${import.meta.env.BASE_URL}assets/aistudio/file_000000001f8881f481ee4fc1ec94dfdd_a63df264.png`;

export function AdminPage() {
  const {
    user,
    isAdmin,
    adminRoleName,
    loadingAuth,
    checkingAdmin,
    signInWithGoogle,
    refreshProfile,
    t,
    maintenance,
    refreshMaintenance,
  } = useAuth();
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [retryingAdmin, setRetryingAdmin] = useState(false);

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [reports, setReports] = useState<ModerationReportRow[]>([]);
  const [logs, setLogs] = useState<AdminLogRow[]>([]);

  // Admins Management State
  const [adminUsers, setAdminUsers] = useState<AdminUserRecord[]>([]);
  const [adminRoles, setAdminRoles] = useState<AdminRole[]>([]);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [candidateResults, setCandidateResults] = useState<Profile[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<Profile | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [adminSaving, setAdminSaving] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Broadcast state
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [bcFeedback, setBcFeedback] = useState<string | null>(null);

  // Maintenance / App Settings
  const [mTitleEn, setMTitleEn] = useState(maintenance?.title_en || '');
  const [mMessageEn, setMMessageEn] = useState(maintenance?.message_en || '');
  const [mEnabled, setMEnabled] = useState(Boolean(maintenance?.is_maintenance_mode));
  const [settingsSaved, setSettingsSaved] = useState<string | null>(null);

  // Platform Identity & Links (shown on About page)
  const [identity, setIdentity] = useState<PlatformIdentitySettings>({
    app_name: 'HANYAR TSIRA',
    tagline: 'Guidance for a Better Life',
    description: '',
    contact_email: '',
    contact_phone: '',
    website_url: '',
    youtube_url: '',
    telegram_url: '',
  });
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [identityFeedback, setIdentityFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const isSuperAdmin = adminRoleName === 'super_admin';

  useEffect(() => {
    if (maintenance) {
      setMTitleEn(maintenance.title_en);
      setMMessageEn(maintenance.message_en);
      setMEnabled(maintenance.is_maintenance_mode);
    }
  }, [maintenance]);

  const logAction = useCallback(
    async (action: string, targetType: string, targetId?: string) => {
      if (!user) return;
      await supabase.from('admin_activity_logs').insert({
        admin_id: user.id,
        action,
        target_type: targetType,
        target_id: targetId || null,
      });
    },
    [user]
  );

  const loadDashboard = useCallback(async () => {
    const { data } = await supabase.rpc('get_admin_dashboard_stats');
    if (data) setStats(data as DashboardStats);
  }, []);

  const loadUsers = useCallback(async () => {
    let q = supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(50);
    if (userSearch.trim()) {
      const term = `%${userSearch.trim()}%`;
      q = q.or(`full_name.ilike.${term},username.ilike.${term}`);
    }
    const { data } = await q;
    setUsers((data as Profile[]) || []);
  }, [userSearch]);

  const loadAdmins = useCallback(async () => {
    const [rolesRes, adminsRes] = await Promise.all([
      supabase.from('admin_roles').select('*').order('rank', { ascending: true }),
      supabase.from('admin_users').select('*').order('created_at', { ascending: false }),
    ]);

    const roles = (rolesRes.data as AdminRole[]) || [];
    setAdminRoles(roles);
    if (!selectedRoleId && roles.length > 0) {
      const defaultRole = roles.find((r) => r.name === 'admin') || roles[0];
      setSelectedRoleId(defaultRole.id);
    }

    const rawAdmins = (adminsRes.data as AdminUserRecord[]) || [];
    const userIds = Array.from(new Set(rawAdmins.map((a) => a.user_id).filter(Boolean)));
    const profileMap = new Map<string, Profile>();
    if (userIds.length > 0) {
      const { data: profRows } = await supabase.from('profiles').select('*').in('id', userIds);
      for (const p of (profRows as Profile[]) || []) {
        profileMap.set(p.id, p);
      }
    }
    const roleMap = new Map<string, AdminRole>(roles.map((r) => [r.id, r]));

    setAdminUsers(
      rawAdmins.map((a) => ({
        ...a,
        profile: profileMap.get(a.user_id) || null,
        role: roleMap.get(a.admin_role_id) || null,
      }))
    );
  }, [selectedRoleId]);

  const searchCandidates = useCallback(async (queryText: string) => {
    let q = supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(12);
    const trimmed = queryText.trim().replace(/^@/, '');
    if (trimmed) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        trimmed
      );
      if (isUuid) {
        q = q.eq('id', trimmed);
      } else {
        const term = `%${trimmed}%`;
        q = q.or(`full_name.ilike.${term},username.ilike.${term}`);
      }
    }
    const { data } = await q;
    setCandidateResults((data as Profile[]) || []);
  }, []);

  const loadReports = useCallback(async () => {
    const { data } = await supabase
      .from('moderation_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);
    setReports((data as ModerationReportRow[]) || []);
  }, []);

  const loadLogs = useCallback(async () => {
    const { data } = await supabase
      .from('admin_activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(60);
    setLogs((data as AdminLogRow[]) || []);
  }, []);

  const loadPlatformIdentity = useCallback(async () => {
    const { data } = await supabase
      .from('application_settings')
      .select('value')
      .eq('key', 'platform_identity')
      .maybeSingle();
    if (data?.value && typeof data.value === 'object') {
      const val = data.value as Partial<PlatformIdentitySettings>;
      setIdentity({
        app_name: val.app_name || 'HANYAR TSIRA',
        tagline: val.tagline || 'Guidance for a Better Life',
        description: val.description || '',
        contact_email: val.contact_email || '',
        contact_phone: val.contact_phone || '',
        website_url: val.website_url || '',
        youtube_url: val.youtube_url || '',
        telegram_url: val.telegram_url || '',
      });
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    if (tab === 'dashboard') void loadDashboard();
    if (tab === 'users') {
      void loadUsers();
      void loadAdmins();
    }
    if (tab === 'admins') {
      void loadAdmins();
    }
    if (tab === 'moderation') void loadReports();
    if (tab === 'settings') void loadPlatformIdentity();
    if (tab === 'logs') void loadLogs();
  }, [
    isAdmin,
    tab,
    loadDashboard,
    loadUsers,
    loadAdmins,
    loadReports,
    loadPlatformIdentity,
    loadLogs,
  ]);

  useEffect(() => {
    if (!isAdmin || tab !== 'admins') return;
    const timer = window.setTimeout(() => {
      void searchCandidates(candidateSearch);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [isAdmin, tab, candidateSearch, searchCandidates]);

  const activeAdminUserIds = useMemo(
    () => new Set(adminUsers.filter((a) => a.is_active).map((a) => a.user_id)),
    [adminUsers]
  );

  if (loadingAuth || checkingAdmin) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-8 text-center space-y-3 shadow-sm">
        <Shield className="h-8 w-8 text-[#2563EB] dark:text-[#FFA500] mx-auto animate-pulse" />
        <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
          Verifying administrator access...
        </p>
        <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
          Please wait a moment.
        </p>
      </div>
    );
  }

  if (!isAdmin || !user) {
    const targetEmail = user?.email || 'useemaipaint@gmail.com';
    const promoSql = `INSERT INTO public.admin_users (user_id, admin_role_id, is_active)\nSELECT u.id, r.id, true\nFROM auth.users u\nJOIN public.admin_roles r ON r.name = 'super_admin'\nWHERE u.email = '${targetEmail}'\nON CONFLICT (user_id) DO UPDATE SET admin_role_id = EXCLUDED.admin_role_id, is_active = true;`;
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 sm:p-8 space-y-4 shadow-sm">
        <div className="flex items-center gap-3">
          <Shield className="h-8 w-8 text-[#2563EB] dark:text-[#FFA500] shrink-0" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              Administrator Access Setup
            </h1>
            <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
              Sign in with Google first, then run this one-time SQL in Supabase SQL Editor to activate your Super Admin role.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!user ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle('admin')}
              className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-4 py-2.5 text-xs font-bold cursor-pointer"
            >
              {t.auth.signInWithGoogle}
            </button>
          ) : (
            <button
              type="button"
              disabled={retryingAdmin}
              onClick={async () => {
                setRetryingAdmin(true);
                await refreshProfile();
                setRetryingAdmin(false);
              }}
              className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-4 py-2.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {retryingAdmin ? 'Checking...' : 'Verify Admin Role'}
            </button>
          )}
        </div>

        <pre className="w-full max-w-full overflow-x-auto whitespace-pre-wrap break-all sm:whitespace-pre rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] p-4 text-xs font-mono text-[#1D4ED8] dark:text-[#FFA500]">
          {promoSql}
        </pre>
      </div>
    );
  }

  const toggleMaintenanceQuick = async () => {
    const next = !mEnabled;
    setMEnabled(next);
    await supabase
      .from('maintenance_settings')
      .update({ is_maintenance_mode: next, updated_by: user.id })
      .eq('id', 1);
    await logAction(next ? 'enable_maintenance' : 'disable_maintenance', 'maintenance_settings', '1');
    await refreshMaintenance();
  };

  const toggleVerifyUser = async (p: Profile) => {
    const next = !p.is_verified;
    await supabase.from('profiles').update({ is_verified: next }).eq('id', p.id);
    await logAction(next ? 'verify_user' : 'unverify_user', 'profile', p.id);
    await loadUsers();
  };

  const toggleSuspendUser = async (p: Profile) => {
    const next = !p.is_suspended;
    await supabase
      .from('profiles')
      .update({
        is_suspended: next,
        suspended_reason: next ? 'Suspended by administrator' : null,
      })
      .eq('id', p.id);
    if (next) {
      await supabase.from('suspended_users').insert({
        user_id: p.id,
        suspended_by: user.id,
        reason: 'Suspended by administrator',
        is_active: true,
      });
    } else {
      await supabase
        .from('suspended_users')
        .update({ is_active: false, lifted_at: new Date().toISOString() })
        .eq('user_id', p.id)
        .eq('is_active', true);
    }
    await logAction(next ? 'suspend_user' : 'unsuspend_user', 'profile', p.id);
    await loadUsers();
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate || !selectedRoleId) return;
    setAdminSaving(true);
    setAdminFeedback(null);

    const { error } = await supabase.from('admin_users').upsert(
      {
        user_id: selectedCandidate.id,
        admin_role_id: selectedRoleId,
        is_active: true,
        assigned_by: user.id,
      },
      { onConflict: 'user_id' }
    );

    if (error) {
      setAdminFeedback({
        type: 'err',
        text: isSuperAdmin
          ? error.message
          : 'Only Super Administrators (super_admin) have database permission to add or edit administrators.',
      });
    } else {
      await logAction('assign_admin_role', 'admin_user', selectedCandidate.id);
      setAdminFeedback({
        type: 'ok',
        text: `${selectedCandidate.full_name || selectedCandidate.username || 'Member'} is now an administrator.`,
      });
      setSelectedCandidate(null);
      await loadAdmins();
    }
    setAdminSaving(false);
  };

  const handleChangeAdminRole = async (record: AdminUserRecord, nextRoleId: string) => {
    setAdminFeedback(null);
    const { error } = await supabase
      .from('admin_users')
      .update({ admin_role_id: nextRoleId })
      .eq('id', record.id);
    if (error) {
      setAdminFeedback({ type: 'err', text: error.message });
      return;
    }
    await logAction('update_admin_role', 'admin_user', record.user_id);
    await loadAdmins();
  };

  const handleToggleAdminActive = async (record: AdminUserRecord) => {
    if (record.user_id === user.id) return;
    setAdminFeedback(null);
    const next = !record.is_active;
    const { error } = await supabase
      .from('admin_users')
      .update({ is_active: next })
      .eq('id', record.id);
    if (error) {
      setAdminFeedback({ type: 'err', text: error.message });
      return;
    }
    await logAction(next ? 'activate_admin' : 'deactivate_admin', 'admin_user', record.user_id);
    await loadAdmins();
  };

  const handleRemoveAdmin = async (record: AdminUserRecord) => {
    if (record.user_id === user.id) return;
    setAdminFeedback(null);
    const { error } = await supabase.from('admin_users').delete().eq('id', record.id);
    if (error) {
      setAdminFeedback({ type: 'err', text: error.message });
      return;
    }
    await logAction('remove_admin', 'admin_user', record.user_id);
    await loadAdmins();
  };

  const resolveReport = async (rep: ModerationReportRow, actionTaken: 'removed' | 'dismissed') => {
    if (actionTaken === 'removed' && rep.target_type === 'reel') {
      await supabase.from('reels').update({ status: 'removed' }).eq('id', rep.target_id);
    }
    await supabase
      .from('moderation_reports')
      .update({
        status: actionTaken === 'removed' ? 'action_taken' : 'dismissed',
        resolved_by: user.id,
        resolved_at: new Date().toISOString(),
        resolution_note: actionTaken,
      })
      .eq('id', rep.id);
    await logAction(`moderation_${actionTaken}`, rep.target_type, rep.target_id);
    await loadReports();
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcTitle.trim() || !bcBody.trim()) return;
    setBcFeedback(null);
    const { data: bcRow, error } = await supabase
      .from('notification_broadcasts')
      .insert({
        title_en: bcTitle.trim(),
        body_en: bcBody.trim(),
        target_audience: 'all',
        created_by: user.id,
      })
      .select('id')
      .single();

    if (error || !bcRow) {
      setBcFeedback(error?.message || 'Failed to create broadcast');
      return;
    }

    const { data: sentCount, error: rpcErr } = await supabase.rpc('send_notification_broadcast', {
      p_broadcast_id: bcRow.id,
    });
    if (rpcErr) {
      setBcFeedback(rpcErr.message);
    } else {
      await logAction('send_broadcast', 'notification_broadcast', bcRow.id);
      setBcTitle('');
      setBcBody('');
      setBcFeedback(`Broadcast delivered to ${sentCount ?? 0} users.`);
    }
  };

  const saveMaintenanceSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await supabase
      .from('maintenance_settings')
      .update({
        is_maintenance_mode: mEnabled,
        title_en: mTitleEn.trim() || 'Scheduled Maintenance',
        message_en: mMessageEn.trim() || 'We are improving Hanyar Tsira.',
        updated_by: user.id,
      })
      .eq('id', 1);
    await logAction('update_maintenance_settings', 'maintenance_settings', '1');
    await refreshMaintenance();
    setSettingsSaved('Maintenance settings updated.');
  };

  const savePlatformIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingIdentity(true);
    setIdentityFeedback(null);
    const cleaned: PlatformIdentitySettings = {
      app_name: identity.app_name.trim() || 'HANYAR TSIRA',
      tagline: identity.tagline.trim() || 'Guidance for a Better Life',
      description: identity.description.trim(),
      contact_email: identity.contact_email.trim(),
      contact_phone: identity.contact_phone.trim(),
      website_url: identity.website_url.trim(),
      youtube_url: identity.youtube_url.trim(),
      telegram_url: identity.telegram_url.trim(),
    };

    const { error } = await supabase.from('application_settings').upsert(
      {
        key: 'platform_identity',
        value: cleaned,
        description: 'Platform Identity, contact info, and social links displayed on About page',
        is_public: true,
        updated_by: user.id,
      },
      { onConflict: 'key' }
    );

    setSavingIdentity(false);
    if (error) {
      setIdentityFeedback({ type: 'err', text: error.message });
    } else {
      setIdentity(cleaned);
      await logAction('update_platform_identity', 'application_settings');
      setIdentityFeedback({
        type: 'ok',
        text: 'Platform Identity & Links saved and now live on the About page.',
      });
    }
  };

  const navItems: {
    id: AdminTab;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'dashboard', label: t.admin.dashboard, Icon: LayoutDashboard },
    { id: 'content', label: t.admin.content, Icon: Film },
    { id: 'users', label: t.admin.users, Icon: Users },
    { id: 'admins', label: t.admin.admins, Icon: ShieldCheck, badge: adminUsers.length || undefined },
    {
      id: 'moderation',
      label: t.admin.moderation,
      Icon: Flag,
      badge: stats?.pending_reports || undefined,
    },
    { id: 'broadcasts', label: t.admin.broadcasts, Icon: Bell },
    { id: 'settings', label: t.admin.settings, Icon: Settings },
    { id: 'logs', label: t.admin.logs, Icon: Activity },
  ];

  const activeNavLabel = navItems.find((i) => i.id === tab)?.label || t.admin.dashboard;

  const renderSidebarBody = (onSelectTab: (next: AdminTab) => void) => (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="space-y-4">
        <div className="flex items-center gap-3 border-b border-[#DBEAFE] dark:border-[#333333] pb-4">
          <span className="h-10 w-10 rounded-xl bg-[#EFF6FF] dark:bg-[#0B0B0B] border border-[#BFDBFE] dark:border-[#333333] flex items-center justify-center text-[#2563EB] dark:text-[#FFA500] shrink-0">
            <Shield className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF] truncate">
              {t.admin.title}
            </p>
            <p className="text-[11px] font-semibold text-[#2563EB] dark:text-[#FFA500] truncate">
              {adminRoleName || 'admin'}
            </p>
          </div>
        </div>

        <nav className="space-y-1" aria-label="Admin navigation">
          {navItems.map(({ id, label, Icon, badge }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
                    : 'text-[#475569] dark:text-[#BDBDBD] hover:bg-[#EFF6FF] dark:hover:bg-[#0B0B0B] hover:text-[#0F172A] dark:hover:text-[#FFFFFF]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {typeof badge === 'number' && badge > 0 && (
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[11px] font-mono tabular-nums ${
                      active
                        ? 'bg-[#FFFFFF]/20 text-[#FFFFFF] dark:bg-[#0B0B0B]/20 dark:text-[#0B0B0B]'
                        : 'bg-[#EFF6FF] text-[#2563EB] dark:bg-[#0B0B0B] dark:text-[#FFA500]'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#DBEAFE] dark:border-[#333333] pt-4 space-y-2">
        <button
          type="button"
          onClick={() => void toggleMaintenanceQuick()}
          className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-bold cursor-pointer transition-colors ${
            mEnabled
              ? 'border-[#2563EB] bg-[#2563EB] text-[#FFFFFF] dark:border-[#FFA500] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
              : 'border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] text-[#475569] dark:text-[#BDBDBD] hover:border-[#2563EB] dark:hover:border-[#FFA500]'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <Wrench className="h-4 w-4 shrink-0" />
            <span className="truncate">{t.admin.maintenanceMode}</span>
          </span>
          <span className="font-mono shrink-0">{mEnabled ? 'ON' : 'OFF'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col lg:flex-row gap-5 items-start">
      {/* Persistent Desktop Left Navigation Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-20 rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 shadow-sm">
        {renderSidebarBody((next) => setTab(next))}
      </aside>

      {/* Mobile Left-Sidebar Slide-Out Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setMobileNavOpen(false)}
            className="fixed inset-0 bg-black/70"
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#FFFFFF] dark:bg-[#171717] border-e border-[#DBEAFE] dark:border-[#333333] p-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] overflow-y-auto">
            <div className="flex items-center justify-end pb-2">
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close admin menu"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderSidebarBody((next) => {
              setTab(next);
              setMobileNavOpen(false);
            })}
          </aside>
        </div>
      )}

      {/* Main Admin Workspace */}
      <div className="flex-1 min-w-0 w-full space-y-5">
        {/* Top Workspace Header (especially useful on mobile to open Left Nav Bar) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-4 py-3.5 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open admin left navigation"
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] text-[#2563EB] dark:text-[#FFA500] shrink-0 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] dark:text-[#FFFFFF] truncate">
                {activeNavLabel}
              </h1>
              <p className="text-xs text-[#475569] dark:text-[#BDBDBD] truncate">
                {t.admin.title} ·{' '}
                <strong className="text-[#2563EB] dark:text-[#FFA500]">
                  {adminRoleName || 'admin'}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSuperAdmin && tab !== 'admins' && (
              <button
                type="button"
                onClick={() => setTab('admins')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                <span>{t.admin.addAdmin}</span>
              </button>
            )}
          </div>
        </div>

        {tab === 'dashboard' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[
                { label: t.admin.totalUsers, value: stats?.total_users ?? 0, Icon: Users },
                { label: t.admin.totalVideos, value: stats?.total_videos ?? 0, Icon: PlaySquare },
                { label: t.admin.totalAudios, value: stats?.total_audios ?? 0, Icon: Headphones },
                { label: t.admin.totalLikes, value: stats?.total_likes ?? 0, Icon: Heart },
                { label: t.admin.totalReels, value: stats?.total_reels ?? 0, Icon: Film },
                { label: t.admin.pendingReports, value: stats?.pending_reports ?? 0, Icon: Flag },
              ].map(({ label, value, Icon }) => (
                <div
                  key={label}
                  className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 flex items-center justify-between shadow-sm"
                >
                  <div>
                    <p className="text-xs font-medium text-[#475569] dark:text-[#BDBDBD]">{label}</p>
                    <p className="mt-1 font-display text-3xl font-bold tabular-nums text-[#0F172A] dark:text-[#FFFFFF]">
                      {formatCompactCount(value)}
                    </p>
                  </div>
                  <span className="h-12 w-12 rounded-xl bg-[#EFF6FF] dark:bg-[#0B0B0B] border border-[#BFDBFE] dark:border-[#333333] flex items-center justify-center text-[#2563EB] dark:text-[#FFA500]">
                    <Icon className="h-5 w-5" />
                  </span>
                </div>
              ))}
            </div>

            {/* Quick Admin Workspace Shortcuts */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { id: 'content' as AdminTab, label: t.admin.content, Icon: Film },
                { id: 'admins' as AdminTab, label: t.admin.addAdmin, Icon: UserPlus },
                { id: 'broadcasts' as AdminTab, label: t.admin.broadcasts, Icon: Bell },
                { id: 'moderation' as AdminTab, label: t.admin.moderation, Icon: Flag },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className="flex items-center gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-3.5 text-left text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500] shadow-sm cursor-pointer"
                >
                  <span className="h-9 w-9 rounded-lg bg-[#EFF6FF] dark:bg-[#0B0B0B] flex items-center justify-center text-[#2563EB] dark:text-[#FFA500] shrink-0">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'content' && <AdminCmsTab adminUserId={user.id} onLogAction={logAction} />}

        {tab === 'users' && (
          <div className="space-y-4">
            <input
              type="search"
              size={1}
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search users by name or @username..."
              className="w-full max-w-md rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-4 py-2.5 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
            />
            <div className="space-y-2.5">
              {users.map((u) => {
                const alreadyAdmin = activeAdminUserIds.has(u.id);
                return (
                  <div
                    key={u.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 shadow-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={u.avatar_url || LOGO_SRC}
                        alt={u.full_name || 'Member'}
                        className="h-10 w-10 rounded-full object-cover border border-[#DBEAFE] dark:border-[#333333] bg-[#EFF6FF] dark:bg-[#0B0B0B] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                          <span className="truncate">{u.full_name || 'Member'}</span>
                          {u.is_verified && (
                            <BadgeCheck className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500] shrink-0" />
                          )}
                        </p>
                        <p className="text-xs text-[#475569] dark:text-[#BDBDBD] truncate">
                          {u.username ? `@${u.username}` : u.id} ·{' '}
                          {u.is_suspended ? 'Suspended' : 'Active'}
                          {alreadyAdmin ? ' · Admin' : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isSuperAdmin && !alreadyAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCandidate(u);
                            setTab('admins');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#EFF6FF] dark:bg-[#0B0B0B] border border-[#BFDBFE] dark:border-[#333333] px-3 py-1.5 text-xs font-bold text-[#2563EB] dark:text-[#FFA500] hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>Make Admin</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void toggleVerifyUser(u)}
                        className="rounded-lg border border-[#DBEAFE] dark:border-[#333333] px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer"
                      >
                        {u.is_verified ? 'Unverify' : 'Verify'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleSuspendUser(u)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                          u.is_suspended
                            ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
                            : 'border border-[#DBEAFE] dark:border-[#333333] text-[#475569] dark:text-[#BDBDBD] hover:text-[#2563EB] dark:hover:text-[#FFA500]'
                        }`}
                      >
                        {u.is_suspended ? 'Unsuspend' : 'Suspend'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'admins' && (
          <div className="space-y-6">
            {/* Add Admin Form Card */}
            <form
              onSubmit={handleAddAdmin}
              className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 sm:p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <UserPlus className="h-5 w-5 text-[#2563EB] dark:text-[#FFA500]" />
                  <h2 className="font-display text-base font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    {t.admin.addAdmin}
                  </h2>
                </div>
                {!isSuperAdmin && (
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-[#BDBDBD]">
                    Requires super_admin
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 min-w-0">
                {/* User Search Picker */}
                <div className="space-y-2 min-w-0">
                  <label className="block text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                    1. Select Member (Search by name, @username, or User ID)
                  </label>
                  <div className="relative min-w-0">
                    <Search className="h-4 w-4 text-[#475569] dark:text-[#BDBDBD] absolute left-3.5 top-3" />
                    <input
                      type="search"
                      size={1}
                      value={candidateSearch}
                      onChange={(e) => setCandidateSearch(e.target.value)}
                      placeholder="Search member..."
                      className={`${INPUT_CLS} pl-10`}
                    />
                  </div>

                  {selectedCandidate && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-[#2563EB] dark:border-[#FFA500] bg-[#EFF6FF] dark:bg-[#0B0B0B] p-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={selectedCandidate.avatar_url || LOGO_SRC}
                          alt={selectedCandidate.full_name || 'Member'}
                          className="h-9 w-9 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] truncate">
                            {selectedCandidate.full_name || 'Member'}
                          </p>
                          <p className="text-[11px] text-[#475569] dark:text-[#BDBDBD] truncate">
                            @{selectedCandidate.username || selectedCandidate.id}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCandidate(null)}
                        aria-label="Clear selected user"
                        className="text-xs font-bold text-[#2563EB] dark:text-[#FFA500] cursor-pointer"
                      >
                        Change
                      </button>
                    </div>
                  )}

                  {!selectedCandidate && (
                    <div className="max-h-52 overflow-y-auto rounded-xl border border-[#DBEAFE] dark:border-[#333333] divide-y divide-[#DBEAFE] dark:divide-[#333333]">
                      {candidateResults.length === 0 ? (
                        <p className="p-3 text-xs text-[#475569] dark:text-[#BDBDBD]">
                          No matching signed-in members found. Ask the person to sign in with Google once first.
                        </p>
                      ) : (
                        candidateResults.map((p) => {
                          const existing = activeAdminUserIds.has(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedCandidate(p)}
                              className="w-full flex items-center justify-between gap-2 p-2.5 text-left hover:bg-[#EFF6FF] dark:hover:bg-[#0B0B0B] cursor-pointer"
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <img
                                  src={p.avatar_url || LOGO_SRC}
                                  alt={p.full_name || 'Member'}
                                  className="h-8 w-8 rounded-full object-cover shrink-0 bg-[#EFF6FF] dark:bg-[#0B0B0B]"
                                />
                                <span className="min-w-0">
                                  <span className="block text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] truncate">
                                    {p.full_name || 'Member'}
                                  </span>
                                  <span className="block text-[11px] text-[#475569] dark:text-[#BDBDBD] truncate">
                                    @{p.username || p.id.slice(0, 8)}
                                  </span>
                                </span>
                              </span>
                              <span className="text-[11px] font-bold text-[#2563EB] dark:text-[#FFA500] shrink-0">
                                {existing ? 'Update Role' : 'Select'}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Role Picker */}
                <div className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="block text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                      2. Choose Admin Role
                    </span>
                    <select
                      value={selectedRoleId}
                      onChange={(e) => setSelectedRoleId(e.target.value)}
                      className={INPUT_CLS}
                    >
                      {adminRoles.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.display_name} ({r.name})
                        </option>
                      ))}
                    </select>
                  </label>

                  {selectedRoleId && (
                    <p className="rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] p-3 text-xs text-[#475569] dark:text-[#BDBDBD]">
                      {adminRoles.find((r) => r.id === selectedRoleId)?.description ||
                        'Role permissions configured in Supabase.'}
                    </p>
                  )}

                  {adminFeedback && (
                    <p
                      className={`text-xs font-semibold ${
                        adminFeedback.type === 'err'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-[#2563EB] dark:text-[#FFA500]'
                      }`}
                    >
                      {adminFeedback.text}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={adminSaving || !selectedCandidate || !selectedRoleId}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-5 py-2.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>{adminSaving ? 'Saving...' : t.admin.addAdmin}</span>
                  </button>
                </div>
              </div>
            </form>

            {/* Current Admins Table/List */}
            <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                  {t.admin.admins} ({adminUsers.length})
                </h2>
              </div>

              {adminUsers.length === 0 ? (
                <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">No administrators found.</p>
              ) : (
                <div className="space-y-3">
                  {adminUsers.map((record) => {
                    const isSelf = record.user_id === user.id;
                    return (
                      <div
                        key={record.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] p-3.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={record.profile?.avatar_url || LOGO_SRC}
                            alt={record.profile?.full_name || 'Admin'}
                            className="h-10 w-10 rounded-full object-cover border border-[#2563EB] dark:border-[#FFA500] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                              <span className="truncate">
                                {record.profile?.full_name || 'Administrator'}
                              </span>
                              {isSelf && (
                                <span className="rounded-md bg-[#EFF6FF] dark:bg-[#171717] border border-[#BFDBFE] dark:border-[#333333] px-1.5 py-0.5 text-[10px] font-bold text-[#2563EB] dark:text-[#FFA500]">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[#475569] dark:text-[#BDBDBD] truncate">
                              @{record.profile?.username || record.user_id.slice(0, 8)} ·{' '}
                              <span
                                className={
                                  record.is_active
                                    ? 'text-[#2563EB] dark:text-[#FFA500] font-semibold'
                                    : ''
                                }
                              >
                                {record.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label="Admin role"
                            disabled={isSelf || !isSuperAdmin}
                            value={record.admin_role_id}
                            onChange={(e) => void handleChangeAdminRole(record, e.target.value)}
                            className="rounded-lg border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-2.5 py-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#FFFFFF] disabled:opacity-60"
                          >
                            {adminRoles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.display_name}
                              </option>
                            ))}
                          </select>

                          {!isSelf && isSuperAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleToggleAdminActive(record)}
                                className="rounded-lg border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-3 py-1.5 text-xs font-bold text-[#0F172A] dark:text-[#FFFFFF] hover:border-[#2563EB] dark:hover:border-[#FFA500] cursor-pointer"
                              >
                                {record.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRemoveAdmin(record)}
                                aria-label="Remove admin"
                                className="rounded-lg border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-2 text-[#475569] dark:text-[#BDBDBD] hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'moderation' && (
          <div className="space-y-3">
            {reports.length === 0 ? (
              <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-8 text-center">
                <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">No moderation reports.</p>
              </div>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 shadow-sm"
                >
                  <div>
                    <p className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                      {r.target_type} · {r.status}
                    </p>
                    <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">{r.reason}</p>
                  </div>
                  {r.status === 'pending' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void resolveReport(r, 'removed')}
                        className="rounded-lg bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B] px-3 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        Remove Target
                      </button>
                      <button
                        type="button"
                        onClick={() => void resolveReport(r, 'dismissed')}
                        className="rounded-lg border border-[#DBEAFE] dark:border-[#333333] px-3 py-1.5 text-xs font-bold text-[#475569] dark:text-[#BDBDBD] cursor-pointer"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'broadcasts' && (
          <form
            onSubmit={sendBroadcast}
            className="max-w-lg rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-6 space-y-4 shadow-sm"
          >
            <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
              Send Global Notification Broadcast
            </h2>
            <input
              type="text"
              required
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
              placeholder="Notification Title"
              className={INPUT_CLS}
            />
            <textarea
              rows={4}
              required
              value={bcBody}
              onChange={(e) => setBcBody(e.target.value)}
              placeholder="Broadcast message..."
              className={INPUT_CLS}
            />
            {bcFeedback && (
              <p className="text-xs font-semibold text-[#2563EB] dark:text-[#FFA500]">
                {bcFeedback}
              </p>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>Send Broadcast</span>
            </button>
          </form>
        )}

        {tab === 'settings' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start min-w-0">
            {/* Platform Identity & Links (displayed on About Page) */}
            <form
              onSubmit={savePlatformIdentity}
              className="w-full max-w-full min-w-0 rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 sm:p-6 space-y-4 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-[#2563EB] dark:text-[#FFA500]" />
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    Platform Identity &amp; Links
                  </h2>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
                    Displayed publicly on the About page.
                  </p>
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                  App Name
                </span>
                <input
                  type="text"
                  size={1}
                  value={identity.app_name}
                  onChange={(e) => setIdentity((p) => ({ ...p, app_name: e.target.value }))}
                  placeholder="HANYAR TSIRA"
                  className={INPUT_CLS}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                  Tagline
                </span>
                <input
                  type="text"
                  size={1}
                  value={identity.tagline}
                  onChange={(e) => setIdentity((p) => ({ ...p, tagline: e.target.value }))}
                  placeholder="Guidance for a Better Life"
                  className={INPUT_CLS}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                  Description
                </span>
                <textarea
                  rows={3}
                  value={identity.description}
                  onChange={(e) => setIdentity((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Describe Hanyar Tsira mission, scholars, and Da'awah services..."
                  className={INPUT_CLS}
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-w-0">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                    Contact Email
                  </span>
                  <input
                    type="email"
                    value={identity.contact_email}
                    onChange={(e) => setIdentity((p) => ({ ...p, contact_email: e.target.value }))}
                    placeholder="contact@example.com"
                    className={INPUT_CLS}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                    Contact Phone
                  </span>
                  <input
                    type="tel"
                    value={identity.contact_phone}
                    onChange={(e) => setIdentity((p) => ({ ...p, contact_phone: e.target.value }))}
                    placeholder="09133584293"
                    className={INPUT_CLS}
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                  Website URL
                </span>
                <input
                  type="url"
                  value={identity.website_url}
                  onChange={(e) => setIdentity((p) => ({ ...p, website_url: e.target.value }))}
                  placeholder="https://example.com"
                  className={INPUT_CLS}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                  YouTube URL
                </span>
                <input
                  type="url"
                  value={identity.youtube_url}
                  onChange={(e) => setIdentity((p) => ({ ...p, youtube_url: e.target.value }))}
                  placeholder="https://youtube.com/@..."
                  className={INPUT_CLS}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#475569] dark:text-[#BDBDBD]">
                  Telegram URL
                </span>
                <input
                  type="url"
                  value={identity.telegram_url}
                  onChange={(e) => setIdentity((p) => ({ ...p, telegram_url: e.target.value }))}
                  placeholder="https://t.me/..."
                  className={INPUT_CLS}
                />
              </label>

              {identityFeedback && (
                <p
                  className={`text-xs font-semibold ${
                    identityFeedback.type === 'err'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[#2563EB] dark:text-[#FFA500]'
                  }`}
                >
                  {identityFeedback.text}
                </p>
              )}

              <button
                type="submit"
                disabled={savingIdentity}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-5 py-2.5 text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {savingIdentity ? 'Saving...' : 'Save Platform Identity & Links'}
              </button>
            </form>

            {/* Maintenance Mode Configuration */}
            <form
              onSubmit={saveMaintenanceSettings}
              className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-5 sm:p-6 space-y-4 shadow-sm"
            >
              <h2 className="text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                Maintenance Mode Configuration
              </h2>
              <label className="flex items-center justify-between text-sm text-[#0F172A] dark:text-[#FFFFFF]">
                <span>Enable Maintenance Gate for Non-Admins</span>
                <input
                  type="checkbox"
                  checked={mEnabled}
                  onChange={(e) => setMEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#2563EB] dark:accent-[#FFA500]"
                />
              </label>
              <input
                type="text"
                value={mTitleEn}
                onChange={(e) => setMTitleEn(e.target.value)}
                placeholder="Maintenance Title"
                className={INPUT_CLS}
              />
              <textarea
                rows={3}
                value={mMessageEn}
                onChange={(e) => setMMessageEn(e.target.value)}
                placeholder="Maintenance Message"
                className={INPUT_CLS}
              />
              {settingsSaved && (
                <p className="text-xs font-semibold text-[#2563EB] dark:text-[#FFA500]">
                  {settingsSaved}
                </p>
              )}
              <button
                type="submit"
                className="rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] dark:bg-[#FFA500] dark:hover:bg-[#F28C00] dark:text-[#0B0B0B] px-5 py-2.5 text-xs font-bold cursor-pointer"
              >
                Save Maintenance Settings
              </button>
            </form>
          </div>
        )}

        {tab === 'logs' && (
          <div className="space-y-2">
            {logs.length === 0 ? (
              <div className="rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-8 text-center">
                <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">
                  No admin activity logs yet.
                </p>
              </div>
            ) : (
              logs.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-4 py-3 text-xs shadow-sm"
                >
                  <span className="font-mono font-bold text-[#2563EB] dark:text-[#FFA500] break-all">
                    {l.action}
                  </span>
                  <span className="text-[#475569] dark:text-[#BDBDBD]">
                    {l.target_type || '-'} · {new Date(l.created_at).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
