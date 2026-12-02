import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Bell,
  Film,
  Flag,
  Headphones,
  Heart,
  LayoutDashboard,
  PlaySquare,
  Send,
  Settings,
  Shield,
  Users,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatCompactCount, supabase } from '../lib/supabase';
import type { Profile } from '../types/database';
import { AdminCmsTab } from './admin/AdminCmsTab';

type AdminTab = 'dashboard' | 'content' | 'users' | 'moderation' | 'broadcasts' | 'settings' | 'logs';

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
  'w-full rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#F8FAFC] dark:bg-[#0B0B0B] px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none';

export function AdminPage() {
  const { user, isAdmin, adminRoleName, t, maintenance, refreshMaintenance } = useAuth();
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [reports, setReports] = useState<ModerationReportRow[]>([]);
  const [logs, setLogs] = useState<AdminLogRow[]>([]);

  // Broadcast state
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [bcFeedback, setBcFeedback] = useState<string | null>(null);

  // Maintenance / App Settings
  const [mTitleEn, setMTitleEn] = useState(maintenance?.title_en || '');
  const [mMessageEn, setMMessageEn] = useState(maintenance?.message_en || '');
  const [mEnabled, setMEnabled] = useState(Boolean(maintenance?.is_maintenance_mode));
  const [settingsSaved, setSettingsSaved] = useState<string | null>(null);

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

  useEffect(() => {
    if (!isAdmin) return;
    if (tab === 'dashboard') void loadDashboard();
    if (tab === 'users') void loadUsers();
    if (tab === 'moderation') void loadReports();
    if (tab === 'logs') void loadLogs();
  }, [isAdmin, tab, loadDashboard, loadUsers, loadReports, loadLogs]);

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

  const navItems: { id: AdminTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: t.admin.dashboard, Icon: LayoutDashboard },
    { id: 'content', label: t.admin.content, Icon: Film },
    { id: 'users', label: t.admin.users, Icon: Users },
    { id: 'moderation', label: t.admin.moderation, Icon: Flag },
    { id: 'broadcasts', label: t.admin.broadcasts, Icon: Bell },
    { id: 'settings', label: t.admin.settings, Icon: Settings },
    { id: 'logs', label: t.admin.logs, Icon: Activity },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">
            {t.admin.title}
          </h1>
          <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
            Role:{' '}
            <strong className="text-[#2563EB] dark:text-[#FFA500]">
              {adminRoleName || 'admin'}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void toggleMaintenanceQuick()}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${
            mEnabled
              ? 'border-[#2563EB] bg-[#2563EB] text-[#FFFFFF] dark:border-[#FFA500] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
              : 'border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] text-[#475569] dark:text-[#BDBDBD]'
          }`}
        >
          <Wrench className="h-4 w-4" />
          <span>
            {t.admin.maintenanceMode}: {mEnabled ? 'ON' : 'OFF'}
          </span>
        </button>
      </div>

      {/* Admin Sub-Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] dark:border-[#333333] pb-3">
        {navItems.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
              tab === id
                ? 'bg-[#2563EB] text-[#FFFFFF] dark:bg-[#FFA500] dark:text-[#0B0B0B]'
                : 'bg-[#FFFFFF] dark:bg-[#171717] text-[#475569] dark:text-[#BDBDBD] border border-[#DBEAFE] dark:border-[#333333]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'dashboard' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
      )}

      {tab === 'content' && <AdminCmsTab adminUserId={user.id} onLogAction={logAction} />}

      {tab === 'users' && (
        <div className="space-y-4">
          <input
            type="search"
            value={userSearch}
            onChange={(e) => setUserSearch(e.target.value)}
            placeholder="Search users by name or @username..."
            className="w-full max-w-md rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] px-4 py-2.5 text-sm text-[#0F172A] dark:text-[#FFFFFF] focus:border-[#2563EB] dark:focus:border-[#FFA500] focus:outline-none"
          />
          <div className="space-y-2.5">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-4 shadow-sm"
              >
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF]">
                    <span>{u.full_name || 'Member'}</span>
                    {u.is_verified && (
                      <BadgeCheck className="h-4 w-4 text-[#2563EB] dark:text-[#FFA500]" />
                    )}
                  </p>
                  <p className="text-xs text-[#475569] dark:text-[#BDBDBD]">
                    {u.username ? `@${u.username}` : u.id} ·{' '}
                    {u.is_suspended ? 'Suspended' : 'Active'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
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
            ))}
          </div>
        </div>
      )}

      {tab === 'moderation' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">No moderation reports.</p>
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
        <form
          onSubmit={saveMaintenanceSettings}
          className="max-w-lg rounded-2xl border border-[#DBEAFE] dark:border-[#333333] bg-[#FFFFFF] dark:bg-[#171717] p-6 space-y-4 shadow-sm"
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
      )}

      {tab === 'logs' && (
        <div className="space-y-2">
          {logs.length === 0 ? (
            <p className="text-sm text-[#475569] dark:text-[#BDBDBD]">No admin activity logs yet.</p>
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
  );
}
