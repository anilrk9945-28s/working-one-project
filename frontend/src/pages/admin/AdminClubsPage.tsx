import React, { useEffect, useState } from 'react';
import { Mail, Plus, Send } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import api, { getErrorMessage } from '../../services/api';
import { Club } from '../../types';

interface EmailStatusInfo {
  smtp_configured: boolean;
  mail_server?: string | null;
  mail_port?: number;
  mail_username?: string | null;
}

export default function AdminClubsPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [leaderEmailMap, setLeaderEmailMap] = useState<Record<number, string>>({});
  const [leaderNameMap, setLeaderNameMap] = useState<Record<number, string>>({});
  const [emailInfo, setEmailInfo] = useState<EmailStatusInfo | null>(null);
  const [testEmailAddr, setTestEmailAddr] = useState('');
  const [form, setForm] = useState({
    name: '',
    category: 'Coding',
    description: '',
    meeting_schedule: '',
    leader_name: '',
    leader_email: '',
  });
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    const [cRes, eRes] = await Promise.all([
      api.get<{ clubs: Club[] }>('/clubs', { params: { per_page: 100 } }),
      api.get<EmailStatusInfo>('/admin/email-status'),
    ]);
    setClubs(cRes.data.clubs);
    setEmailInfo(eRes.data);

    const emails: Record<number, string> = {};
    const names: Record<number, string> = {};
    cRes.data.clubs.forEach((c) => {
      emails[c.id] = c.leader_email || c.club_head_email || '';
      names[c.id] = c.leader_name || c.club_head_name || '';
    });
    setLeaderEmailMap(emails);
    setLeaderNameMap(names);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.post<{ email_sent?: boolean; email_status?: string }>('/clubs', form);
      setForm({
        name: '',
        category: 'Coding',
        description: '',
        meeting_schedule: '',
        leader_name: '',
        leader_email: '',
      });
      await loadData();
      const mailNote = res.data.email_status ? ` (${res.data.email_status})` : '';
      setMsg({ type: 'ok', text: `Club created and approved.${mailNote}` });
    } catch (err) {
      setMsg({ type: 'err', text: getErrorMessage(err) });
    }
  };

  const handleApprovalAndEmail = async (clubId: number, approval_status: string) => {
    setMsg(null);
    try {
      const res = await api.patch<{ email_sent?: boolean; email_status?: string }>(
        `/admin/clubs/${clubId}/approve`,
        {
          approval_status,
          leader_email: (leaderEmailMap[clubId] || '').trim(),
          leader_name: (leaderNameMap[clubId] || '').trim(),
        }
      );
      await loadData();
      setMsg({
        type: 'ok',
        text: `Club updated (${approval_status}). ${res.data.email_status || ''}`,
      });
    } catch (err) {
      setMsg({ type: 'err', text: getErrorMessage(err) });
    }
  };

  const handleTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.post<{ email_status: string }>('/admin/test-email', {
        to_email: testEmailAddr,
      });
      setMsg({ type: 'ok', text: res.data.email_status });
    } catch (err) {
      setMsg({ type: 'err', text: getErrorMessage(err) });
    }
  };

  return (
    <DashboardLayout
      title="Club Management & Leader Email"
      subtitle="Manually enter each club leader's email so they receive application notifications"
    >
      <div className="space-y-6">
        {msg && (
          <div
            className={`p-3 rounded-xl text-xs font-medium border ${
              msg.type === 'ok'
                ? 'bg-[#007BA7]/15 border-[#007BA7]/50 text-[#FFFFFF]'
                : 'bg-[#FF2D95]/15 border-[#FF2D95]/50 text-[#FFFFFF]'
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* SMTP Email Configuration Status */}
        <section className="glass-panel rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
          <div className="flex items-start gap-2.5 text-[#FFFFFF]">
            <Mail className="w-4 h-4 mt-0.5 shrink-0 text-[#007BA7]" />
            <div>
              {emailInfo?.smtp_configured ? (
                <span className="text-[#FFFFFF] font-bold">
                  SMTP Email Ready ({emailInfo.mail_username} via {emailInfo.mail_server})
                </span>
              ) : (
                <span className="text-[#B0B0B0]">
                  <strong className="text-[#FF2D95]">SMTP Not Configured Yet:</strong> To deliver real emails to club leaders,
                  add <code>MAIL_USERNAME</code> and a Gmail App Password in <code>MAIL_PASSWORD</code>{' '}
                  inside <code>backend/.env</code> and restart the backend.
                </span>
              )}
            </div>
          </div>

          <form onSubmit={handleTestEmail} className="flex items-center gap-2 shrink-0">
            <input
              type="email"
              required
              placeholder="Test recipient email..."
              value={testEmailAddr}
              onChange={(e) => setTestEmailAddr(e.target.value)}
              className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-1.5 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/45 outline-none focus:border-[#007BA7]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl btn-cerulean font-semibold flex items-center gap-1"
            >
              <Send className="w-3 h-3" /> Send Test
            </button>
          </form>
        </section>

        {/* Create Club Form with Manual Leader Email */}
        <form onSubmit={handleCreateClub} className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="font-heading font-bold text-lg text-[#FFFFFF] flex items-center gap-2">
            <Plus className="w-5 h-5 text-[#007BA7]" /> Create New Club
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Club Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-xl bg-white/[0.04] border border-white/15 px-3.5 py-2 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/45 outline-none focus:border-[#007BA7]"
            />
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="rounded-xl bg-[#111318] border border-white/15 px-3 py-2 text-sm text-[#FFFFFF] outline-none focus:border-[#007BA7]"
            >
              {[
                'Coding',
                'AI/ML',
                'Robotics',
                'Dance',
                'Music',
                'Drama',
                'Photography',
                'Sports',
                'Entrepreneurship',
                'Literature',
                'Debate',
                'Cultural activities',
              ].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Meeting Schedule"
              value={form.meeting_schedule}
              onChange={(e) => setForm({ ...form, meeting_schedule: e.target.value })}
              className="rounded-xl bg-white/[0.04] border border-white/15 px-3.5 py-2 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/45 outline-none focus:border-[#007BA7]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Club Leader / Head Name (optional)"
              value={form.leader_name}
              onChange={(e) => setForm({ ...form, leader_name: e.target.value })}
              className="rounded-xl bg-white/[0.04] border border-white/15 px-3.5 py-2 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/45 outline-none focus:border-[#007BA7]"
            />
            <input
              type="email"
              required
              placeholder="Club Leader / Head Email * (gets application emails)"
              value={form.leader_email}
              onChange={(e) => setForm({ ...form, leader_email: e.target.value })}
              className="rounded-xl bg-white/[0.04] border border-white/15 px-3.5 py-2 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/45 outline-none focus:border-[#007BA7]"
            />
          </div>

          <textarea
            required
            rows={2}
            placeholder="Club description..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3.5 py-2 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/45 outline-none focus:border-[#007BA7]"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl btn-cerulean font-bold text-xs"
          >
            Create Club &amp; Notify Leader
          </button>
        </form>

        {/* Club List with Manual Leader Email Entry */}
        <div className="space-y-3">
          {clubs.map((club) => (
            <div
              key={club.id}
              className="glass-panel rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-heading font-bold text-lg text-[#FFFFFF]">{club.name}</span>
                  <StatusBadge status={club.approval_status} />
                  <StatusBadge status={club.status} />
                </div>
                <div className="text-xs text-[#B0B0B0] mt-1">
                  {club.category} · Current Leader Email:{' '}
                  <span className="text-[#007BA7] font-semibold">
                    {club.leader_email || club.club_head_email || 'Not set'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Leader name"
                  value={leaderNameMap[club.id] || ''}
                  onChange={(e) =>
                    setLeaderNameMap({ ...leaderNameMap, [club.id]: e.target.value })
                  }
                  className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-1.5 text-xs text-[#FFFFFF] w-36 outline-none focus:border-[#007BA7]"
                />
                <input
                  type="email"
                  placeholder="Enter club leader email..."
                  value={leaderEmailMap[club.id] || ''}
                  onChange={(e) =>
                    setLeaderEmailMap({ ...leaderEmailMap, [club.id]: e.target.value })
                  }
                  className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-1.5 text-xs text-[#FFFFFF] w-56 outline-none focus:border-[#007BA7]"
                />
                <button
                  type="button"
                  onClick={() => handleApprovalAndEmail(club.id, 'Approved')}
                  className="px-3.5 py-1.5 rounded-xl btn-cerulean font-bold text-xs"
                >
                  Save Leader &amp; Approve
                </button>
                <button
                  type="button"
                  onClick={() => handleApprovalAndEmail(club.id, 'Rejected')}
                  className="px-3.5 py-1.5 rounded-xl border border-[#FF2D95]/40 text-[#FF2D95] hover:bg-[#FF2D95] hover:text-[#FFFFFF] font-semibold text-xs transition"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
