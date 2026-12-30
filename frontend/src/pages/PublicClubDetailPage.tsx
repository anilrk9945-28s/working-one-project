import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Clock, Send, Target, Users } from 'lucide-react';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import { CardGridSkeleton, ErrorRetryBanner, getClubImage } from '../components/Skeletons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { cachedGet, getErrorMessage, invalidateApiCache, isCancelError } from '../services/api';
import { Certificate, Club, ClubPosition, SkillGapReport } from '../types';

export default function PublicClubDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [club, setClub] = useState<Club | null>(null);
  const [skillGap, setSkillGap] = useState<SkillGapReport | null>(null);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [applyPosition, setApplyPosition] = useState<ClubPosition | null>(null);
  const [intro, setIntro] = useState('');
  const [portfolioLink, setPortfolioLink] = useState('');
  const [selectedCertIds, setSelectedCertIds] = useState<number[]>([]);
  const [submitMsg, setSubmitMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadClub = React.useCallback(
    async (signal?: AbortSignal, force = false) => {
      if (!id) return;
      setLoading(true);
      setError(null);
      try {
        const data = await cachedGet<{ club: Club }>(`/clubs/${id}`, {
          ttlMs: 30_000,
          signal,
          force,
        });
        setClub(data.club);
      } catch (err) {
        if (!isCancelError(err)) {
          setError(getErrorMessage(err, 'Unable to load club details.'));
          setClub(null);
        }
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadClub(controller.signal);
    return () => controller.abort();
  }, [loadClub]);

  useEffect(() => {
    if (user?.role === 'student' && id) {
      api
        .get<{ skill_gap: SkillGapReport }>(`/clubs/${id}/skill-gap`)
        .then((res) => setSkillGap(res.data.skill_gap))
        .catch(() => {});
      api
        .get<{ certificates: Certificate[] }>('/certificates')
        .then((res) => setCertificates(res.data.certificates))
        .catch(() => {});
      const isStudyOrTechClub = [
        'Coding',
        'AI/ML',
        'Data Science',
        'Robotics',
        'Entrepreneurship',
        'Literature',
        'Debate',
      ].includes(club?.category || '');
      setPortfolioLink(
        user.student_profile?.portfolio_url ||
          (isStudyOrTechClub ? user.student_profile?.github_url : '') ||
          ''
      );
    }
  }, [user, id, club]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyPosition) return;
    setSubmitMsg(null);
    setSubmitting(true);
    try {
      const res = await api.post<{
        leader_email_sent?: boolean;
        leader_email_status?: string;
        student_email_sent?: boolean;
        student_email_status?: string;
      }>('/applications', {
        position_id: applyPosition.id,
        short_introduction: intro,
        portfolio_link: portfolioLink || undefined,
        certificate_ids: selectedCertIds,
      });
      const notes: string[] = [];
      if (res.data.student_email_sent) {
        notes.push('Confirmation email sent to you.');
      }
      if (res.data.leader_email_sent) {
        notes.push('Notification email sent to the club coordinator.');
      } else if (res.data.leader_email_status) {
        notes.push(`Note: ${res.data.leader_email_status}`);
      }
      const emailNote = notes.length > 0 ? ` ${notes.join(' ')}` : '';
      invalidateApiCache();
      setSubmitMsg({
        type: 'ok',
        text: `Application submitted for ${applyPosition.title}!${emailNote}`,
      });
      showToast(`Applied for ${applyPosition.title}!`, 'success');
      setIntro('');
      setApplyPosition(null);
    } catch (err) {
      const msg = getErrorMessage(err);
      setSubmitMsg({ type: 'err', text: msg });
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#FFFFFF]">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-32 pb-20 space-y-8">
        <Link
          to="/clubs"
          className="inline-flex items-center gap-2 text-xs font-bold text-[#007BA7] hover:text-[#FF2D95] transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Clubs
        </Link>

        {error ? (
          <ErrorRetryBanner message={error} onRetry={() => loadClub(undefined, true)} />
        ) : loading ? (
          <CardGridSkeleton count={3} />
        ) : !club ? (
          <div className="glass-panel rounded-3xl p-10 text-center text-sm font-semibold text-[#FFFFFF]">
            Club not found.
          </div>
        ) : (
          <>
            <div className="relative h-56 sm:h-64 rounded-3xl overflow-hidden border border-white/15 shadow-lg">
              <img
                src={getClubImage(club)}
                alt={club.name}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/45 to-transparent" />
            </div>

            {submitMsg && (
              <div
                className={`p-4 rounded-2xl text-sm border font-medium ${
                  submitMsg.type === 'ok'
                    ? 'bg-[#007BA7]/15 border-[#007BA7]/50 text-[#FFFFFF]'
                    : 'bg-[#FF2D95]/15 border-[#FF2D95]/50 text-[#FFFFFF]'
                }`}
              >
                {submitMsg.text}
              </div>
            )}

            <section className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-3 py-1 rounded-full bg-[#007BA7] text-[#FFFFFF] text-xs font-bold">
                      {club.category}
                    </span>
                    <StatusBadge status={club.status} />
                  </div>
                  <h1 className="font-heading font-extrabold text-3xl sm:text-4xl text-[#FFFFFF]">
                    {club.name}
                  </h1>
                  {(club.club_head_name || club.club_head_email) && (
                    <p className="text-xs text-[#B0B0B0] mt-1">
                      Club Coordinator:{' '}
                      <span className="font-bold text-[#FFFFFF]">
                        {club.club_head_name || club.club_head_email}
                      </span>
                      {club.club_head_name && club.club_head_email
                        ? ` (${club.club_head_email})`
                        : ''}
                    </p>
                  )}
                </div>
                <div className="text-xs text-[#B0B0B0] space-y-1 text-right font-medium">
                  {club.meeting_schedule && (
                    <div className="flex items-center gap-1.5 justify-end">
                      <Clock className="w-3.5 h-3.5 text-[#007BA7]" /> {club.meeting_schedule}
                    </div>
                  )}
                  {club.application_deadline && (
                    <div className="flex items-center gap-1.5 justify-end">
                      <Calendar className="w-3.5 h-3.5 text-[#FF2D95]" /> Deadline:{' '}
                      {club.application_deadline}
                    </div>
                  )}
                </div>
              </div>

              <p className="text-sm sm:text-base text-[#B0B0B0] leading-relaxed">
                {club.description}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
                  <div className="text-xs font-bold text-[#007BA7] mb-2">Activities</div>
                  <ul className="text-xs space-y-1 text-[#FFFFFF] font-medium">
                    {(club.activities || []).map((a) => (
                      <li key={a}>• {a}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
                  <div className="text-xs font-bold text-[#007BA7] mb-2">Eligibility</div>
                  <div className="text-xs text-[#B0B0B0] space-y-1 font-medium">
                    <div>Departments: <span className="text-[#FFFFFF]">{(club.department_eligibility || ['All']).join(', ')}</span></div>
                    <div>Years: <span className="text-[#FFFFFF]">{(club.academic_eligibility || ['All']).join(', ')}</span></div>
                    <div>Commitment: <span className="text-[#FFFFFF]">~{club.expected_hours_per_week} hrs/week</span></div>
                  </div>
                </div>
                <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
                  <div className="text-xs font-bold text-[#FF2D95] mb-2">Skills Sought</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(club.skills_required || []).map((r) => (
                      <span
                        key={r.id}
                        className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[#FFFFFF] text-[11px] font-medium"
                      >
                        {r.skill_name} ({r.required_proficiency})
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Student Skill Gap Preview */}
            {skillGap && (
              <section className="glass-panel-accent rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-heading font-bold text-xl flex items-center gap-2 text-[#FFFFFF]">
                    <Target className="w-5 h-5 text-[#FF2D95]" /> Your Skill Readiness
                  </h2>
                  <span className="px-3.5 py-1 rounded-full bg-[#FF2D95] text-[#FFFFFF] font-extrabold text-sm shadow-roseGlow">
                    {skillGap.readiness_percentage}% Ready
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="text-[#B0B0B0] mb-1.5 font-semibold">Skills You Have</div>
                    <div className="flex flex-wrap gap-1.5">
                      {skillGap.available_skills.length === 0 ? (
                        <span className="text-[#B0B0B0]">None matched yet</span>
                      ) : (
                        skillGap.available_skills.map((s) => (
                          <span
                            key={s.skill_id}
                            className="px-2.5 py-1 rounded-lg bg-[#007BA7] text-[#FFFFFF] font-semibold flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" /> {s.skill_name} ({s.student_proficiency})
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#B0B0B0] mb-1.5 font-semibold">Missing Skills to Build</div>
                    <div className="flex flex-wrap gap-1.5">
                      {skillGap.missing_skills.length === 0 ? (
                        <span className="text-[#007BA7] font-semibold">No missing skills!</span>
                      ) : (
                        skillGap.missing_skills.map((m) => (
                          <span
                            key={m.skill_id}
                            className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-[#FFFFFF]"
                          >
                            {m.skill_name} ({m.required_proficiency})
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Open Positions */}
            <section className="space-y-4">
              <h2 className="font-heading font-extrabold text-2xl flex items-center gap-2 text-[#FFFFFF]">
                <Users className="w-5 h-5 text-[#007BA7]" /> Available Positions
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {(club.positions || []).map((pos) => (
                  <div key={pos.id} className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-heading font-bold text-lg text-[#FFFFFF]">{pos.title}</h3>
                        <StatusBadge status={pos.status} />
                      </div>
                      <p className="text-xs text-[#B0B0B0]">{pos.description}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(pos.required_skills || []).map((sk) => (
                          <span
                            key={sk}
                            className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[#FFFFFF] font-medium text-[11px]"
                          >
                            {sk}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-white/10 text-xs">
                      <span className="text-[#B0B0B0] font-medium">
                        {pos.remaining_slots} of {pos.total_slots} slots open
                      </span>
                      {pos.status === 'Open' && club.status === 'Open' ? (
                        user?.role === 'student' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setApplyPosition(pos);
                              setSubmitMsg(null);
                            }}
                            className="px-4 py-2 rounded-xl btn-cerulean text-xs"
                          >
                            Apply Now
                          </button>
                        ) : !user ? (
                          <button
                            type="button"
                            onClick={() => navigate('/login')}
                            className="px-4 py-2 rounded-xl btn-dark text-xs"
                          >
                            Login to Apply
                          </button>
                        ) : null
                      ) : (
                        <span className="text-[#B0B0B0]">Applications Closed</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {/* Application Modal */}
      {applyPosition && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleApply}
            className="w-full max-w-lg rounded-3xl bg-[#0A0A0A] text-[#FFFFFF] border border-white/15 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-heading font-extrabold text-xl">
              Apply for <span className="text-[#007BA7]">{applyPosition.title}</span>
            </h3>
            <p className="text-xs text-[#B0B0B0] font-medium">{club?.name}</p>

            {submitMsg?.type === 'err' && (
              <div className="p-3 rounded-xl bg-[#FF2D95]/15 border border-[#FF2D95]/50 text-[#FFFFFF] text-xs font-medium">
                {submitMsg.text}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">
                Short Introduction &amp; Why You Fit *
              </label>
              <textarea
                required
                minLength={10}
                rows={4}
                value={intro}
                onChange={(e) => setIntro(e.target.value)}
                placeholder="Share your relevant projects, skills, and what you want to contribute..."
                className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#007BA7] outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">
                Portfolio or GitHub Link (optional)
              </label>
              <input
                type="url"
                value={portfolioLink}
                onChange={(e) => setPortfolioLink(e.target.value)}
                placeholder="https://github.com/username"
                className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3.5 py-2 text-sm text-[#FFFFFF] focus:border-[#007BA7] outline-none"
              />
            </div>

            {certificates.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1.5">
                  Attach Certificates (optional)
                </label>
                <div className="max-h-28 overflow-y-auto space-y-1.5">
                  {certificates.map((c) => (
                    <label key={c.id} className="flex items-center gap-2 text-xs text-[#B0B0B0]">
                      <input
                        type="checkbox"
                        checked={selectedCertIds.includes(c.id)}
                        onChange={(e) =>
                          setSelectedCertIds((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)
                          )
                        }
                        className="accent-[#007BA7]"
                      />
                      <span>
                        {c.title} ({c.verification_status})
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setApplyPosition(null)}
                className="px-4 py-2 rounded-xl btn-dark text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl btn-cerulean text-xs flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Submitting...' : 'Submit Application'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
