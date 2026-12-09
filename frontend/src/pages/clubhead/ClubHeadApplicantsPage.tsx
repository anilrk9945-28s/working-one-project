import { useEffect, useState } from 'react';
import { Award, CheckCircle, Columns2, ExternalLink, Eye, Search } from 'lucide-react';
import CertificateViewerModal from '../../components/CertificateViewerModal';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import api, { getErrorMessage } from '../../services/api';
import { ApplicationItem, Certificate, Club } from '../../types';

export default function ClubHeadApplicantsPage() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [selectedClubId, setSelectedClubId] = useState<number | null>(null);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [search, setSearch] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [reviewComment, setReviewComment] = useState<Record<number, string>>({});
  const [previewCert, setPreviewCert] = useState<Certificate | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api.get<{ clubs: Club[] }>('/clubs/my').then((res) => {
      setClubs(res.data.clubs);
      if (res.data.clubs.length > 0) {
        setSelectedClubId(res.data.clubs[0].id);
      }
    });
  }, []);

  const loadApplications = async () => {
    if (!selectedClubId) return;
    const params: Record<string, string> = {};
    if (search.trim()) params.search = search.trim();
    if (skillFilter.trim()) params.skill = skillFilter.trim();
    if (statusFilter) params.status = statusFilter;
    const res = await api.get<{ applications: ApplicationItem[] }>(
      `/applications/club/${selectedClubId}`,
      { params }
    );
    setApplications(res.data.applications);
  };

  useEffect(() => {
    loadApplications();
  }, [selectedClubId, statusFilter]);

  const updateStatus = async (appId: number, status: string) => {
    setMsg(null);
    try {
      await api.patch(`/applications/${appId}/status`, {
        status,
        internal_comments: reviewComment[appId] || undefined,
      });
      await loadApplications();
    } catch (err) {
      setMsg(getErrorMessage(err));
    }
  };

  const comparedApps = applications.filter((a) => compareIds.includes(a.id));

  return (
    <DashboardLayout
      title="Applicant Management & Review"
      subtitle="Search, filter by skill, inspect portfolios & certificates, compare candidates, and make decisions"
    >
      <div className="space-y-6">
        {msg && (
          <div className="p-3 rounded-xl bg-[#3A0F34] border border-[#3A0F34] text-[#DDE3E8] text-xs font-medium">
            {msg}
          </div>
        )}

        <div className="glass-panel rounded-2xl p-4 flex flex-wrap items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedClubId ?? ''}
              onChange={(e) => setSelectedClubId(Number(e.target.value))}
              className="rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3 py-2 text-xs font-bold text-[#3A0F34] outline-none focus:border-[#EAAA00]"
            >
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#3A0F34]/50 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadApplications()}
                placeholder="Search student..."
                className="pl-8 pr-3 py-2 rounded-xl bg-white/80 border border-[#3A0F34]/20 text-xs text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
              />
            </div>

            <input
              type="text"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadApplications()}
              placeholder="Filter skill (e.g. Python)"
              className="px-3 py-2 rounded-xl bg-white/80 border border-[#3A0F34]/20 text-xs text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3 py-2 text-xs text-[#3A0F34] outline-none focus:border-[#EAAA00]"
            >
              <option value="">All Statuses</option>
              {['Pending', 'Under Review', 'Shortlisted', 'Selected', 'Rejected', 'Withdrawn'].map(
                (s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                )
              )}
            </select>

            <button
              type="button"
              onClick={loadApplications}
              className="px-3.5 py-2 rounded-xl btn-marigold font-bold text-xs"
            >
              Apply
            </button>
          </div>

          {compareIds.length >= 2 && (
            <button
              type="button"
              onClick={() => setShowCompare((v) => !v)}
              className="px-4 py-2 rounded-xl btn-aubergine font-bold text-xs flex items-center gap-1.5"
            >
              <Columns2 className="w-3.5 h-3.5 text-[#EAAA00]" /> Compare ({compareIds.length})
            </button>
          )}
        </div>

        {/* Side-by-Side Comparison Panel */}
        {showCompare && comparedApps.length >= 2 && (
          <section className="glass-panel rounded-3xl p-6 space-y-4 border-[#EAAA00]/60">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-bold text-lg text-[#3A0F34]">
                Side-by-Side Applicant Comparison
              </h2>
              <button
                type="button"
                onClick={() => setShowCompare(false)}
                className="text-xs font-semibold text-[#3A0F34]/70 hover:text-[#3A0F34]"
              >
                Close Comparison
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {comparedApps.map((app) => (
                <div
                  key={app.id}
                  className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 space-y-2 text-xs text-[#3A0F34]"
                >
                  <div className="font-heading font-bold text-base text-[#3A0F34]">
                    {app.student?.full_name}
                  </div>
                  <div className="text-[#3A0F34]/70">
                    {app.student?.department} · {app.student?.academic_year}
                  </div>
                  <div>Role: {app.position_title}</div>
                  <div>Availability: {app.student?.weekly_availability_hours || 0} hrs/week</div>
                  <div>
                    Skills:{' '}
                    {(app.student?.skills || [])
                      .map((s) => `${s.skill_name} (${s.proficiency})`)
                      .join(', ') || 'None'}
                  </div>
                  <div>
                    Verified Certs:{' '}
                    {(app.student?.certificates || []).filter(
                      (c) => c.verification_status === 'Verified'
                    ).length}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Applicant List */}
        {applications.length === 0 ? (
          <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#3A0F34]/70">
            No applications match your filter criteria.
          </div>
        ) : (
          <div className="space-y-4">
            {applications.map((app) => {
              const stu = app.student;
              const isSelectedCompare = compareIds.includes(app.id);
              return (
                <div key={app.id} className="glass-panel rounded-3xl p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-heading font-bold text-xl text-[#3A0F34]">
                          {stu?.full_name}
                        </h3>
                        <StatusBadge status={app.status} />
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#3A0F34] text-[#EAAA00] font-semibold text-xs">
                          {app.position_title}
                        </span>
                      </div>
                      <p className="text-xs text-[#3A0F34]/70 mt-1">
                        {stu?.email} · {stu?.department || 'Dept N/A'} ·{' '}
                        {stu?.academic_year || 'Year N/A'} ·{' '}
                        {stu?.weekly_availability_hours || 0} hrs/week
                      </p>
                    </div>

                    <label className="flex items-center gap-2 text-xs font-medium text-[#3A0F34]/80 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelectedCompare}
                        onChange={(e) =>
                          setCompareIds((prev) =>
                            e.target.checked
                              ? [...prev, app.id]
                              : prev.filter((x) => x !== app.id)
                          )
                        }
                        className="accent-[#3A0F34]"
                      />
                      Select to compare
                    </label>
                  </div>

                  <p className="text-xs sm:text-sm text-[#3A0F34]/85 bg-[#3A0F34]/5 rounded-2xl p-3.5 border border-[#3A0F34]/12">
                    {app.short_introduction}
                  </p>

                  {/* Skills & Links */}
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      {(stu?.skills || []).map((s) => (
                        <span
                          key={s.id}
                          className="px-2.5 py-1 rounded-lg bg-[#EAAA00]/20 border border-[#EAAA00]/50 text-[#3A0F34] font-semibold"
                        >
                          {s.skill_name} · {s.proficiency}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-3">
                      {app.portfolio_link && (
                        <a
                          href={app.portfolio_link}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#3A0F34] font-bold hover:text-[#EAAA00] flex items-center gap-1"
                        >
                          Portfolio <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      {stu?.github_url && (
                        <a
                          href={stu.github_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#3A0F34] font-bold hover:text-[#EAAA00] flex items-center gap-1"
                        >
                          GitHub <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {/* Student Certificates */}
                  {stu?.certificates && stu.certificates.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-[#3A0F34]/12">
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-[#3A0F34]/65 flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-[#EAAA00]" /> Student Certificates
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {stu.certificates.map((cert) => (
                          <button
                            key={cert.id}
                            type="button"
                            onClick={() => setPreviewCert(cert)}
                            className="px-3 py-1.5 rounded-xl bg-white/75 border border-[#3A0F34]/15 hover:border-[#EAAA00] text-xs font-medium text-[#3A0F34] flex items-center gap-2 transition"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#EAAA00]" />
                            <span>{cert.title}</span>
                            <StatusBadge status={cert.verification_status} />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Review Actions */}
                  {app.status !== 'Withdrawn' && (
                    <div className="pt-3 border-t border-[#3A0F34]/12 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                      <input
                        type="text"
                        value={reviewComment[app.id] || ''}
                        onChange={(e) =>
                          setReviewComment({ ...reviewComment, [app.id]: e.target.value })
                        }
                        placeholder="Add internal review comment..."
                        className="flex-1 rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-xs text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => updateStatus(app.id, 'Under Review')}
                          className="px-3 py-2 rounded-xl bg-[#3A0F34]/10 hover:bg-[#3A0F34]/20 text-[#3A0F34] font-semibold text-xs transition"
                        >
                          Under Review
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(app.id, 'Shortlisted')}
                          className="px-3 py-2 rounded-xl btn-aubergine text-xs font-semibold"
                        >
                          Shortlist
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(app.id, 'Selected')}
                          className="px-3 py-2 rounded-xl btn-marigold text-xs font-bold flex items-center gap-1"
                        >
                          <CheckCircle className="w-3.5 h-3.5" /> Select
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStatus(app.id, 'Rejected')}
                          className="px-3 py-2 rounded-xl border border-[#3A0F34]/25 text-[#3A0F34] hover:bg-[#3A0F34] hover:text-[#DDE3E8] font-semibold text-xs transition"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <CertificateViewerModal certificate={previewCert} onClose={() => setPreviewCert(null)} />
    </DashboardLayout>
  );
}
