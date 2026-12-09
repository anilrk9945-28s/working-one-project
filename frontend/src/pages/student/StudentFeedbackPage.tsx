import React, { useEffect, useState } from 'react';
import { Flag, Send } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import api, { getErrorMessage } from '../../services/api';
import { ReportItem } from '../../types';

export default function StudentFeedbackPage() {
  const { user } = useAuth();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [reportType, setReportType] = useState('platform_suggestion');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadReports = async () => {
    const res = await api.get<{ reports: ReportItem[] }>('/reports/my');
    setReports(res.data.reports);
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await api.post('/reports', {
        report_type: reportType,
        subject,
        description,
      });
      setSubject('');
      setDescription('');
      await loadReports();
      setMsg({ type: 'ok', text: 'Report/feedback submitted to administrators.' });
    } catch (err) {
      setMsg({ type: 'err', text: getErrorMessage(err) });
    }
  };

  return (
    <DashboardLayout
      title="Feedback & Reports"
      subtitle="Report incorrect club details, expired opportunities, or share suggestions"
    >
      <div className="space-y-6">
        {msg && (
          <div
            className={`p-3 rounded-xl text-xs font-medium border ${
              msg.type === 'ok'
                ? 'bg-[#EAAA00]/20 border-[#EAAA00] text-[#3A0F34]'
                : 'bg-[#3A0F34] border-[#3A0F34] text-[#DDE3E8]'
            }`}
          >
            {msg.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
            <Flag className="w-5 h-5 text-[#EAAA00]" /> Submit Feedback or Report
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">Type</label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              >
                <option value="platform_suggestion">Platform Suggestion</option>
                <option value="club_issue">Incorrect Club Details</option>
                <option value="expired_opportunity">Expired Opportunity</option>
                <option value="recommendation_rating">Recommendation Feedback</option>
                {user?.role === 'club_head' && (
                  <option value="inappropriate_application">Inappropriate Application</option>
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">Subject *</label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary"
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
              />
            </div>
          </div>
          <textarea
            required
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe the issue or suggestion..."
            className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
          />
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl btn-marigold font-bold text-xs flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" /> Submit
          </button>
        </form>

        <section className="glass-panel rounded-3xl p-6 space-y-3">
          <h2 className="font-heading font-bold text-lg text-[#3A0F34]">Your Submitted Reports</h2>
          {reports.length === 0 ? (
            <p className="text-xs text-[#3A0F34]/65">No reports submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 space-y-1.5 text-xs text-[#3A0F34]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm">{r.subject}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="text-[#3A0F34]/80">{r.description}</p>
                  {r.resolution_notes && (
                    <p className="font-semibold text-[#3A0F34]">
                      Resolution: {r.resolution_notes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
