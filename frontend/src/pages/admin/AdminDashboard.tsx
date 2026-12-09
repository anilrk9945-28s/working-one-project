import { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  CheckCircle2,
  FileText,
  FolderKanban,
  Mail,
  RefreshCw,
  Send,
  ShieldAlert,
  Users,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import api, { getErrorMessage } from '../../services/api';

interface AdminDashboardData {
  summary: {
    total_students: number;
    total_club_heads: number;
    total_clubs: number;
    pending_clubs: number;
    total_applications: number;
    pending_certificates: number;
    open_reports: number;
    expired_opportunities: number;
    selection_rate_percentage: number;
    new_users_today?: number;
    new_users_logged_in_today?: number;
    active_logged_in_today?: number;
    total_login_sessions?: number;
  };
  analytics: {
    popular_clubs: Array<{ club_name: string; applications: number }>;
    most_requested_skills: Array<{ skill_name: string; club_count: number }>;
    application_statistics: Record<string, number>;
    active_departments: Array<{ department: string; students: number }>;
    popular_opportunity_categories: Array<{ category: string; count: number }>;
  };
}

interface EmailStatusData {
  smtp_configured: boolean;
  mail_test_mode: boolean;
  delivery_mode: string;
  mail_server?: string | null;
  mail_port?: number;
  mail_username?: string | null;
  mail_from?: string | null;
  smtp_verified?: boolean;
  smtp_verify_message?: string;
}

interface EmailLogItem {
  id: number;
  recipient_email: string;
  recipient_role: string;
  category?: string | null;
  subject: string;
  status: string;
  error_message?: string | null;
  retry_count: number;
  last_attempt_at?: string | null;
}

export default function AdminDashboard() {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [emailStatus, setEmailStatus] = useState<EmailStatusData | null>(null);
  const [emailLogs, setEmailLogs] = useState<EmailLogItem[]>([]);
  const [testRecipient, setTestRecipient] = useState('');
  const [emailMsg, setEmailMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [verifyingSmtp, setVerifyingSmtp] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [retryingId, setRetryingId] = useState<number | null>(null);

  const loadEmailDiagnostics = async (verify = false) => {
    try {
      const [statusRes, logsRes] = await Promise.all([
        api.get<EmailStatusData>('/admin/email-status', {
          params: verify ? { verify: 'true' } : undefined,
        }),
        api.get<{ notifications: EmailLogItem[] }>('/admin/email-notifications', {
          params: { per_page: 10 },
        }),
      ]);
      setEmailStatus(statusRes.data);
      setEmailLogs(logsRes.data.notifications);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    api.get<AdminDashboardData>('/admin/dashboard').then((res) => setData(res.data));
    loadEmailDiagnostics(false);
  }, []);

  const handleVerifySmtp = async () => {
    setVerifyingSmtp(true);
    setEmailMsg(null);
    try {
      await loadEmailDiagnostics(true);
    } finally {
      setVerifyingSmtp(false);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testRecipient.trim()) return;
    setSendingTest(true);
    setEmailMsg(null);
    try {
      const res = await api.post<{ email_sent: boolean; email_status: string }>(
        '/admin/test-email',
        { to_email: testRecipient.trim() }
      );
      setEmailMsg({ type: res.data.email_sent ? 'ok' : 'err', text: res.data.email_status });
    } catch (err) {
      setEmailMsg({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setSendingTest(false);
    }
  };

  const handleRetryLog = async (logId: number) => {
    setRetryingId(logId);
    setEmailMsg(null);
    try {
      const res = await api.post<{ email_sent: boolean; email_status: string }>(
        `/admin/email-notifications/${logId}/retry`
      );
      setEmailMsg({ type: res.data.email_sent ? 'ok' : 'err', text: res.data.email_status });
      await loadEmailDiagnostics(false);
    } catch (err) {
      setEmailMsg({ type: 'err', text: getErrorMessage(err) });
      await loadEmailDiagnostics(false);
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <DashboardLayout
      title="Admin Analytics & Control"
      subtitle="Monitor platform usage, approvals, certificate verification, and skill demand"
    >
      {!data ? (
        <div className="glass-panel rounded-3xl p-8 text-center text-sm text-[#3A0F34]/70">
          Loading platform analytics...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-semibold text-[#3A0F34]/70 flex justify-between">
                Total Students <Users className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34] mt-1">
                {data.summary.total_students}
              </div>
              <div className="text-[11px] text-[#3A0F34]/65">
                {data.summary.total_club_heads} club heads ·{' '}
                {data.summary.new_users_logged_in_today ?? 0} new logged in today
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-semibold text-[#3A0F34]/70 flex justify-between">
                Total Clubs <FolderKanban className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34] mt-1">
                {data.summary.total_clubs}
              </div>
              <div className="text-[11px] font-semibold text-[#3A0F34]/75">
                {data.summary.pending_clubs} pending approval
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-semibold text-[#3A0F34]/70 flex justify-between">
                Applications <FileText className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34] mt-1">
                {data.summary.total_applications}
              </div>
              <div className="text-[11px] font-semibold text-[#3A0F34]">
                {data.summary.selection_rate_percentage}% selection rate
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-semibold text-[#3A0F34]/70 flex justify-between">
                Review Queues <ShieldAlert className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34] mt-1">
                {data.summary.pending_certificates}
              </div>
              <div className="text-[11px] text-[#3A0F34]/65">
                pending certs · {data.summary.open_reports} open reports
              </div>
            </div>
          </div>

          {/* Analytics Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="glass-panel rounded-3xl p-6 space-y-4">
              <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#EAAA00]" /> Popular Clubs by Applications
              </h2>
              {data.analytics.popular_clubs.length === 0 ? (
                <p className="text-xs text-[#3A0F34]/65">No application data yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.analytics.popular_clubs.map((c) => {
                    const max = Math.max(1, ...data.analytics.popular_clubs.map((x) => x.applications));
                    return (
                      <div key={c.club_name} className="space-y-1 text-xs text-[#3A0F34]">
                        <div className="flex justify-between">
                          <span className="font-medium">{c.club_name}</span>
                          <span className="font-bold text-[#3A0F34]">{c.applications}</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#3A0F34]/12 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#3A0F34] to-[#EAAA00]"
                            style={{ width: `${(c.applications / max) * 100}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="glass-panel rounded-3xl p-6 space-y-4">
              <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                <Award className="w-5 h-5 text-[#EAAA00]" /> Most Requested Club Skills
              </h2>
              {data.analytics.most_requested_skills.length === 0 ? (
                <p className="text-xs text-[#3A0F34]/65">No skill requirement data yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.analytics.most_requested_skills.map((s) => {
                    const max = Math.max(
                      1,
                      ...data.analytics.most_requested_skills.map((x) => x.club_count)
                    );
                    return (
                      <div key={s.skill_name} className="space-y-1 text-xs text-[#3A0F34]">
                        <div className="flex justify-between">
                          <span className="font-medium">{s.skill_name}</span>
                          <span className="font-bold text-[#3A0F34]">{s.club_count} clubs</span>
                        </div>
                        <div className="h-2 rounded-full bg-[#3A0F34]/12 overflow-hidden">
                          <div
                            className="h-full bg-[#3A0F34]"
                            style={{ width: `${(s.club_count / max) * 100}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="glass-panel rounded-3xl p-6 space-y-3">
              <h2 className="font-heading font-bold text-lg text-[#3A0F34]">
                Active Student Departments
              </h2>
              {data.analytics.active_departments.length === 0 ? (
                <p className="text-xs text-[#3A0F34]/65">No department data yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {data.analytics.active_departments.map((d) => (
                    <span
                      key={d.department}
                      className="px-3 py-1.5 rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 text-xs text-[#3A0F34]"
                    >
                      {d.department}: <strong className="text-[#3A0F34]">{d.students}</strong>
                    </span>
                  ))}
                </div>
              )}
            </section>

            <section className="glass-panel rounded-3xl p-6 space-y-3">
              <h2 className="font-heading font-bold text-lg text-[#3A0F34]">
                Application Breakdown
              </h2>
              <div className="flex flex-wrap gap-2">
                {Object.entries(data.analytics.application_statistics).length === 0 ? (
                  <p className="text-xs text-[#3A0F34]/65">No applications yet.</p>
                ) : (
                  Object.entries(data.analytics.application_statistics).map(([status, count]) => (
                    <span
                      key={status}
                      className="px-3 py-1.5 rounded-xl bg-[#3A0F34] text-xs text-[#DDE3E8]"
                    >
                      {status}: <strong className="text-[#EAAA00]">{count}</strong>
                    </span>
                  ))
                )}
              </div>
            </section>
          </div>

          {/* Admin Email Diagnostics & Failed Notification Retry */}
          <section className="glass-panel rounded-3xl p-6 space-y-5 border-[#3A0F34]/20">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                  <Mail className="w-5 h-5 text-[#EAAA00]" /> SMTP Email Diagnostics &amp; Notification Outbox
                </h2>
                <p className="text-xs text-[#3A0F34]/70">
                  Verify live Gmail SMTP connection, send controlled test emails, and retry failed coordinator/student notifications.
                </p>
              </div>
              <button
                type="button"
                onClick={handleVerifySmtp}
                disabled={verifyingSmtp}
                className="px-4 py-2 rounded-xl btn-aubergine text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#EAAA00] ${verifyingSmtp ? 'animate-spin' : ''}`} />
                <span>{verifyingSmtp ? 'Verifying...' : 'Verify Live SMTP'}</span>
              </button>
            </div>

            {emailStatus && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-[#3A0F34] text-[#DDE3E8] p-3">
                  <div className="text-[#DDE3E8]/65">Delivery Mode</div>
                  <div className="font-bold text-[#EAAA00] mt-0.5">{emailStatus.delivery_mode}</div>
                </div>
                <div className="rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-3 text-[#3A0F34]">
                  <div className="text-[#3A0F34]/65">MAIL_TEST_MODE</div>
                  <div className="font-bold mt-0.5">
                    {emailStatus.mail_test_mode ? 'true (Local only)' : 'false (Live SMTP)'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-3 text-[#3A0F34]">
                  <div className="text-[#3A0F34]/65">SMTP Server</div>
                  <div className="font-bold mt-0.5">
                    {emailStatus.mail_server ? `${emailStatus.mail_server}:${emailStatus.mail_port}` : 'Not configured'}
                  </div>
                </div>
                <div className="rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-3 text-[#3A0F34]">
                  <div className="text-[#3A0F34]/65">Sender Account</div>
                  <div className="font-bold truncate mt-0.5">{emailStatus.mail_username || 'Not set'}</div>
                </div>
              </div>
            )}

            {emailStatus?.smtp_verify_message && (
              <div
                className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                  emailStatus.smtp_verified
                    ? 'bg-[#EAAA00]/20 border-[#EAAA00] text-[#3A0F34]'
                    : 'bg-[#3A0F34] border-[#3A0F34] text-[#DDE3E8]'
                }`}
              >
                <CheckCircle2 className={`w-4 h-4 shrink-0 ${emailStatus.smtp_verified ? 'text-[#3A0F34]' : 'text-[#EAAA00]'}`} />
                <span>{emailStatus.smtp_verify_message}</span>
              </div>
            )}

            {emailMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-medium border ${
                  emailMsg.type === 'ok'
                    ? 'bg-[#EAAA00]/20 border-[#EAAA00] text-[#3A0F34]'
                    : 'bg-[#3A0F34] border-[#3A0F34] text-[#DDE3E8]'
                }`}
              >
                {emailMsg.text}
              </div>
            )}

            <form onSubmit={handleSendTestEmail} className="flex flex-wrap gap-2">
              <input
                type="email"
                required
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="Authorized test recipient email..."
                className="flex-1 min-w-[220px] rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-xs text-[#3A0F34] placeholder:text-[#3A0F34]/50 outline-none focus:border-[#EAAA00]"
              />
              <button
                type="submit"
                disabled={sendingTest}
                className="px-4 py-2 rounded-xl btn-marigold text-xs inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendingTest ? 'Sending...' : 'Send Controlled Test Email'}</span>
              </button>
            </form>

            {emailLogs.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#3A0F34]">Recent Notification Outbox</div>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {emailLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#3A0F34]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#3A0F34] truncate">
                          [{log.recipient_role}] {log.recipient_email} — {log.subject}
                        </div>
                        <div className="text-[11px] text-[#3A0F34]/70">
                          Status:{' '}
                          <strong className={log.status === 'sent' ? 'text-[#3A0F34]' : 'text-[#3A0F34] underline'}>
                            {log.status}
                          </strong>
                          {log.error_message ? ` · ${log.error_message}` : ''}
                        </div>
                      </div>
                      {log.status !== 'sent' && (
                        <button
                          type="button"
                          disabled={retryingId === log.id}
                          onClick={() => handleRetryLog(log.id)}
                          className="px-3 py-1.5 rounded-lg btn-marigold text-xs font-bold"
                        >
                          {retryingId === log.id ? 'Retrying...' : 'Retry'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardLayout>
  );
}
