import React, { useEffect, useState } from 'react';
import { Award, Eye, Upload } from 'lucide-react';
import CertificateViewerModal from '../../components/CertificateViewerModal';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import api, { getErrorMessage } from '../../services/api';
import { Certificate } from '../../types';

export default function StudentCertificatesPage() {
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [title, setTitle] = useState('');
  const [org, setOrg] = useState('');
  const [relatedSkill, setRelatedSkill] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewCert, setPreviewCert] = useState<Certificate | null>(null);

  const loadCerts = async () => {
    const res = await api.get<{ certificates: Certificate[] }>('/certificates');
    setCerts(res.data.certificates);
  };

  useEffect(() => {
    loadCerts();
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setMsg({ type: 'err', text: 'Please select a PDF, JPG, JPEG, or PNG file.' });
      return;
    }
    setMsg(null);
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('title', title);
      formData.append('issuing_organization', org);
      formData.append('related_skill', relatedSkill);
      formData.append('issue_date', issueDate);
      formData.append('file', file);

      await api.post('/certificates', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setTitle('');
      setOrg('');
      setRelatedSkill('');
      setIssueDate('');
      setFile(null);
      await loadCerts();
      setMsg({ type: 'ok', text: 'Certificate uploaded and sent for human admin verification.' });
    } catch (err) {
      setMsg({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setUploading(false);
    }
  };

  return (
    <DashboardLayout
      title="Certificates & Verification"
      subtitle="Upload PDF, JPG, JPEG, or PNG certificates (max 5MB) for human admin review"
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

        <form onSubmit={handleUpload} className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="font-heading font-bold text-lg text-[#FFFFFF] flex items-center gap-2">
            <Upload className="w-5 h-5 text-[#007BA7]" /> Upload New Certificate
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#B0B0B0] mb-1">
                Certificate Name *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="AWS Cloud Practitioner"
                className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/45 outline-none focus:border-[#007BA7]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#B0B0B0] mb-1">
                Issuing Organization *
              </label>
              <input
                type="text"
                required
                value={org}
                onChange={(e) => setOrg(e.target.value)}
                placeholder="Coursera / IEEE"
                className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/45 outline-none focus:border-[#007BA7]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#B0B0B0] mb-1">
                Related Skill *
              </label>
              <input
                type="text"
                required
                value={relatedSkill}
                onChange={(e) => setRelatedSkill(e.target.value)}
                placeholder="Python"
                className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/45 outline-none focus:border-[#007BA7]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#B0B0B0] mb-1">
                Issue Date *
              </label>
              <input
                type="date"
                required
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-sm text-[#FFFFFF] outline-none focus:border-[#007BA7]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-xs text-[#B0B0B0] file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border file:border-white/15 file:bg-[#111318] file:text-[#FFFFFF] hover:file:border-[#007BA7]"
            />
            <button
              type="submit"
              disabled={uploading}
              className="px-5 py-2.5 rounded-xl btn-cerulean font-bold text-xs"
            >
              {uploading ? 'Uploading...' : 'Upload Certificate'}
            </button>
          </div>
        </form>

        <section className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="font-heading font-bold text-lg text-[#FFFFFF] flex items-center gap-2">
            <Award className="w-5 h-5 text-[#FF2D95]" /> Uploaded Certificates ({certs.length})
          </h2>
          {certs.length === 0 ? (
            <p className="text-xs text-[#B0B0B0]">No certificates uploaded yet.</p>
          ) : (
            <div className="space-y-3">
              {certs.map((c) => (
                <div
                  key={c.id}
                  className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-heading font-bold text-base text-[#FFFFFF]">
                        {c.title}
                      </span>
                      <StatusBadge status={c.verification_status} />
                    </div>
                    <div className="text-xs text-[#B0B0B0] mt-1">
                      {c.issuing_organization} · Skill: {c.related_skill} · Issued {c.issue_date}
                    </div>
                    {c.review_notes && (
                      <div className="text-xs font-semibold text-[#007BA7] mt-1">
                        Reviewer note: {c.review_notes}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewCert(c)}
                    className="px-3.5 py-2 rounded-xl btn-dark text-xs flex items-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#007BA7]" /> View Document
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <CertificateViewerModal certificate={previewCert} onClose={() => setPreviewCert(null)} />
    </DashboardLayout>
  );
}
