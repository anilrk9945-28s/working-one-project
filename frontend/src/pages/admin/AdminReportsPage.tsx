import { useEffect, useState } from 'react';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import api from '../../services/api';
import { ReportItem } from '../../types';

interface AuditRow {
  id: number;
  actor_email?: string;
  action: string;
  target_type?: string;
  target_id?: number;
  ip_address?: string;
  created_at: string;
}

export default function AdminReportsPage() {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});

  const loadAll = async () => {
    const [rRes, lRes] = await Promise.all([
      api.get<{ reports: ReportItem[] }>('/admin/reports'),
      api.get<{ audit_logs: AuditRow[] }>('/admin/audit-logs'),
    ]);
    setReports(rRes.data.reports);
    setLogs(lRes.data.audit_logs);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const updateReport = async (id: number, status: string) => {
    await api.patch(`/admin/reports/${id}`, {
      status,
      resolution_notes: notes[id] || undefined,
    });
    loadAll();
  };

  return (
    <DashboardLayout
      title="Reports & Audit Trail"
      subtitle="Resolve user reports and monitor administrative platform activity"
    >
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className="font-heading font-bold text-xl text-[#3A0F34]">Submitted Reports</h2>
          {reports.length === 0 ? (
            <div className="glass-panel rounded-2xl p-6 text-xs text-[#3A0F34]/70">
              No reports found.
            </div>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="glass-panel rounded-2xl p-5 space-y-3 text-xs text-[#3A0F34]">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-heading font-bold text-base text-[#3A0F34]">{r.subject}</div>
                    <div className="text-[#3A0F34]/70">
                      From {r.reporter_name} ({r.reporter_role}) · {r.report_type}
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-[#3A0F34]/85">{r.description}</p>
                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#3A0F34]/12">
                  <input
                    type="text"
                    placeholder="Resolution notes..."
                    value={notes[r.id] || ''}
                    onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                    className="flex-1 rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-2 text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
                  />
                  <button
                    type="button"
                    onClick={() => updateReport(r.id, 'Resolved')}
                    className="px-4 py-2 rounded-xl btn-marigold font-bold"
                  >
                    Resolve
                  </button>
                  <button
                    type="button"
                    onClick={() => updateReport(r.id, 'Dismissed')}
                    className="px-4 py-2 rounded-xl btn-aubergine font-semibold"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="space-y-3">
          <h2 className="font-heading font-bold text-xl text-[#3A0F34]">Recent Audit Logs</h2>
          <div className="glass-panel rounded-2xl overflow-x-auto">
            <table className="w-full text-left text-xs text-[#3A0F34]">
              <thead className="border-b border-[#3A0F34]/15 bg-[#3A0F34] text-[#DDE3E8]">
                <tr>
                  <th className="p-3">Time</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Target</th>
                  <th className="p-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#3A0F34]/12">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="p-3 text-[#3A0F34]/70">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                    <td className="p-3 font-medium">{l.actor_email || 'System'}</td>
                    <td className="p-3 font-bold text-[#3A0F34]">{l.action}</td>
                    <td className="p-3">
                      {l.target_type} {l.target_id ? `#${l.target_id}` : ''}
                    </td>
                    <td className="p-3 text-[#3A0F34]/65">{l.ip_address}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
