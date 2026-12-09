import { useEffect, useState } from 'react';
import { CheckCircle, Eye, XCircle } from 'lucide-react';
import CertificateViewerModal from '../../components/CertificateViewerModal';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import api from '../../services/api';
import { Certificate } from '../../types';

export default function AdminCertificatesPage() {
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [previewCert, setPreviewCert] = useState<Certificate | null>(null);

  const loadCerts = async () => {
    const params = statusFilter ? { status: statusFilter } : {};
    const res = await api.get<{ certificates: Certificate[] }>('/certificates', { params });
    setCerts(res.data.certificates);
  };

  useEffect(() => {
    loadCerts();
  }, [statusFilter]);

  const review = async (id: number, status: 'Verified' | 'Rejected') => {
    await api.patch(`/certificates/${id}/review`, {
      status,
      review_notes: notes[id] || undefined,
    });
    loadCerts();
  };

  return (
    <DashboardLayout
      title="Certificate Verification Queue"
      subtitle="Manually inspect uploaded student certificates and verify or reject them"
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          {['Pending', 'Verified', 'Rejected', ''].map((st) => (
            <button
              key={st || 'All'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition ${
                statusFilter === st
                  ? 'btn-marigold'
                  : 'glass-panel text-[#3A0F34] hover:border-[#EAAA00]'
              }`}
            >
              {st || 'All'}
            </button>
          ))}
        </div>

        {certs.length === 0 ? (
          <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#3A0F34]/70">
            No certificates in this queue.
          </div>
        ) : (
          <div className="space-y-3">
            {certs.map((c) => (
              <div key={c.id} className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-heading font-bold text-lg text-[#3A0F34]">{c.title}</span>
                      <StatusBadge status={c.verification_status} />
                    </div>
                    <div className="text-xs text-[#3A0F34]/70 mt-1">
                      Student: {c.student_name} ({c.student_email}) · {c.issuing_organization} ·
                      Skill: {c.related_skill} · Issued: {c.issue_date}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewCert(c)}
                    className="px-3.5 py-2 rounded-xl btn-aubergine text-xs flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#EAAA00]" /> Inspect File
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#3A0F34]/12">
                  <input
                    type="text"
                    placeholder="Reviewer notes (optional)..."
                    value={notes[c.id] || ''}
                    onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })}
                    className="flex-1 rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-xs text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
                  />
                  <button
                    type="button"
                    onClick={() => review(c.id, 'Verified')}
                    className="px-4 py-2 rounded-xl btn-marigold font-bold text-xs flex items-center gap-1"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> Verify
                  </button>
                  <button
                    type="button"
                    onClick={() => review(c.id, 'Rejected')}
                    className="px-4 py-2 rounded-xl bg-[#3A0F34] text-[#DDE3E8] font-semibold text-xs flex items-center gap-1 hover:opacity-90"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <CertificateViewerModal certificate={previewCert} onClose={() => setPreviewCert(null)} />
    </DashboardLayout>
  );
}
