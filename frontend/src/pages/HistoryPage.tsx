import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Bookmark,
  Briefcase,
  CalendarCheck,
  Filter,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import { CardGridSkeleton, ErrorRetryBanner } from '../components/Skeletons';
import { useAuth } from '../context/AuthContext';
import { cachedGet, getErrorMessage, isCancelError } from '../services/api';
import {
  AchievementBadge,
  ApplicationItem,
  Certificate,
  OpportunityApplicationItem,
  RecommendationHistoryItem,
  Opportunity,
} from '../types';

interface StudentHistoryPayload {
  club_applications: ApplicationItem[];
  opportunity_applications: OpportunityApplicationItem[];
  saved_opportunities: Array<{ id: number; opportunity: Opportunity | null; created_at: string }>;
  recommendation_history: RecommendationHistoryItem[];
  verified_certificates: Certificate[];
  achievements: AchievementBadge[];
}

export default function HistoryPage() {
  const { user } = useAuth();
  const [history, setHistory] = useState<StudentHistoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<
    'all' | 'clubs' | 'opportunities' | 'events' | 'saved' | 'achievements'
  >('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const loadHistory = useCallback(
    async (signal?: AbortSignal, force = false) => {
      if (user?.role !== 'student') {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await cachedGet<StudentHistoryPayload>('/students/history', {
          ttlMs: 20_000,
          signal,
          force,
        });
        setHistory(data);
      } catch (err) {
        if (!isCancelError(err)) {
          setError(getErrorMessage(err, 'Unable to load your activity history.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [user?.role]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadHistory(controller.signal);
    return () => controller.abort();
  }, [loadHistory]);

  const q = search.trim().toLowerCase();
  const matchSearch = (text: string) => !q || text.toLowerCase().includes(q);
  const matchStatus = (st: string) => !statusFilter || st === statusFilter;

  const clubApps = (history?.club_applications || []).filter(
    (a) =>
      matchSearch(`${a.club_name} ${a.position_title} ${a.club_category}`) &&
      matchStatus(a.status)
  );
  const oppApps = (history?.opportunity_applications || []).filter(
    (a) =>
      matchSearch(`${a.opportunity_title || ''} ${a.opportunity_category || ''} ${a.opportunity_organizer || ''}`) &&
      matchStatus(a.status)
  );
  const savedOpps = (history?.saved_opportunities || []).filter((s) =>
    matchSearch(`${s.opportunity?.title || ''} ${s.opportunity?.category || ''}`)
  );
  const attendedEvents = [
    ...(history?.opportunity_applications || []).filter((a) => a.status === 'Accepted'),
  ];
  const earnedBadges = (history?.achievements || []).filter(
    (b) => b.earned && matchSearch(`${b.title} ${b.description}`)
  );

  return (
    <div className="min-h-screen bg-[#DDE3E8] text-[#3A0F34]">
      <Navbar />
      <header className="bg-[#3A0F34] text-[#DDE3E8] pt-28 pb-12 px-4 sm:px-6 lg:px-10 rounded-b-[2rem] shadow-lg">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs uppercase tracking-widest text-[#EAAA00] font-semibold">
              Activity &amp; Application Timeline
            </span>
            <h1 className="font-heading font-extrabold text-3xl sm:text-4xl mt-1">
              My <span className="text-[#EAAA00]">History</span>
            </h1>
            <p className="text-sm text-[#DDE3E8]/80 mt-1.5 max-w-2xl">
              Track club applications, opportunity submissions, attended events, saved bookmarks,
              and earned achievement badges.
            </p>
          </div>
          <Link
            to="/community"
            className="px-4 py-2 rounded-xl border border-[#DDE3E8]/25 bg-white/10 hover:border-[#EAAA00] text-xs font-semibold text-[#DDE3E8] transition shrink-0"
          >
            View Campus Community →
          </Link>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-7">
        {user?.role !== 'student' ? (
          <div className="glass-panel rounded-3xl p-10 text-center space-y-4">
            <h2 className="font-heading font-bold text-xl text-[#3A0F34]">
              Sign In as a Student to View Your Personal History
            </h2>
            <p className="text-sm text-[#3A0F34]/75 max-w-lg mx-auto">
              Your personal club applications, opportunity statuses, saved bookmarks, and earned
              badges are stored securely in your student account.
            </p>
            <div className="flex justify-center gap-3">
              <Link to="/login" className="px-5 py-2.5 rounded-xl btn-marigold text-xs">
                Sign In
              </Link>
              <Link
                to="/community"
                className="px-5 py-2.5 rounded-xl border border-[#3A0F34]/20 text-xs font-semibold text-[#3A0F34] hover:border-[#EAAA00]"
              >
                Explore Community Activity
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Search & Filters */}
            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { key: 'all', label: 'All History' },
                  { key: 'clubs', label: `Club Applications (${clubApps.length})` },
                  { key: 'opportunities', label: `Opportunities (${oppApps.length})` },
                  { key: 'events', label: `Attended Events (${attendedEvents.length})` },
                  { key: 'saved', label: `Saved (${savedOpps.length})` },
                  { key: 'achievements', label: `Badges (${earnedBadges.length})` },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveTab(t.key as typeof activeTab)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                      activeTab === t.key
                        ? 'btn-marigold'
                        : 'bg-[#3A0F34]/8 text-[#3A0F34] hover:bg-[#3A0F34]/15'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="relative sm:col-span-2">
                  <Search className="w-4 h-4 text-[#3A0F34]/50 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search club names, opportunities, categories, or badges..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/80 border border-[#3A0F34]/20 text-xs text-[#3A0F34] placeholder:text-[#3A0F34]/50 outline-none focus:border-[#EAAA00]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-[#EAAA00] shrink-0" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3 py-2 text-xs text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                  >
                    <option value="">All Statuses</option>
                    {['Applied', 'Pending', 'Under Review', 'Shortlisted', 'Accepted', 'Selected', 'Rejected', 'Withdrawn'].map(
                      (s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>
            </div>

            {error ? (
              <ErrorRetryBanner message={error} onRetry={() => loadHistory(undefined, true)} />
            ) : loading ? (
              <CardGridSkeleton count={4} />
            ) : (
              <div className="space-y-6">
                {/* Club Applications */}
                {(activeTab === 'all' || activeTab === 'clubs') && (
                  <section className="glass-panel rounded-3xl p-6 space-y-4">
                    <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                      <Users className="w-5 h-5 text-[#EAAA00]" /> Previous Club Applications
                    </h2>
                    {clubApps.length === 0 ? (
                      <p className="text-xs text-[#3A0F34]/70">No club applications match your filter.</p>
                    ) : (
                      <div className="space-y-3">
                        {clubApps.map((app) => (
                          <div
                            key={app.id}
                            className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div>
                              <Link
                                to={`/clubs/${app.club_id}`}
                                className="font-heading font-bold text-base text-[#3A0F34] hover:text-[#EAAA00] transition"
                              >
                                {app.club_name} — {app.position_title}
                              </Link>
                              <div className="text-xs text-[#3A0F34]/70 mt-0.5">
                                {app.club_category} · Applied{' '}
                                {new Date(app.applied_at).toLocaleDateString()}
                              </div>
                            </div>
                            <StatusBadge status={app.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Opportunity Applications */}
                {(activeTab === 'all' || activeTab === 'opportunities') && (
                  <section className="glass-panel rounded-3xl p-6 space-y-4">
                    <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                      <Briefcase className="w-5 h-5 text-[#EAAA00]" /> Opportunity Applications
                    </h2>
                    {oppApps.length === 0 ? (
                      <p className="text-xs text-[#3A0F34]/70">
                        No opportunity applications match your filter.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {oppApps.map((app) => (
                          <div
                            key={app.id}
                            className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 flex flex-wrap items-center justify-between gap-3"
                          >
                            <div>
                              <div className="font-heading font-bold text-base text-[#3A0F34]">
                                {app.opportunity_title}
                              </div>
                              <div className="text-xs text-[#3A0F34]/70 mt-0.5">
                                {app.opportunity_category} · {app.opportunity_organizer} · Applied{' '}
                                {new Date(app.applied_at).toLocaleDateString()}
                              </div>
                            </div>
                            <StatusBadge status={app.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Attended Events & Verified Certificates */}
                {(activeTab === 'all' || activeTab === 'events') && (
                  <section className="glass-panel rounded-3xl p-6 space-y-4">
                    <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                      <CalendarCheck className="w-5 h-5 text-[#EAAA00]" /> Previously Attended
                      Events &amp; Verified Credentials
                    </h2>
                    {attendedEvents.length === 0 &&
                    (history?.verified_certificates || []).length === 0 ? (
                      <p className="text-xs text-[#3A0F34]/70">
                        Accepted events and verified participation certificates will appear here.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {attendedEvents.map((ev) => (
                          <div
                            key={`ev-${ev.id}`}
                            className="rounded-2xl bg-[#3A0F34] text-[#DDE3E8] border border-[#EAAA00]/40 p-4 text-xs space-y-1"
                          >
                            <div className="font-bold text-sm text-[#DDE3E8]">
                              {ev.opportunity_title}
                            </div>
                            <div className="text-[#EAAA00] font-semibold">
                              {ev.opportunity_category} · Accepted on{' '}
                              {new Date(ev.updated_at).toLocaleDateString()}
                            </div>
                          </div>
                        ))}
                        {(history?.verified_certificates || []).map((cert) => (
                          <div
                            key={`cert-${cert.id}`}
                            className="rounded-2xl bg-[#EAAA00]/20 border border-[#EAAA00]/50 p-4 text-xs space-y-1"
                          >
                            <div className="font-bold text-sm text-[#3A0F34]">{cert.title}</div>
                            <div className="text-[#3A0F34]/80 font-medium">
                              {cert.issuing_organization} · Skill: {cert.related_skill}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Saved Opportunities */}
                {(activeTab === 'all' || activeTab === 'saved') && (
                  <section className="glass-panel rounded-3xl p-6 space-y-4">
                    <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                      <Bookmark className="w-5 h-5 text-[#EAAA00]" /> Saved Opportunities
                    </h2>
                    {savedOpps.length === 0 ? (
                      <p className="text-xs text-[#3A0F34]/70">No saved opportunities yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {savedOpps.map((s) => (
                          <div
                            key={s.id}
                            className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-[#3A0F34] truncate">
                                {s.opportunity?.title}
                              </div>
                              <div className="text-xs text-[#3A0F34]/70">
                                {s.opportunity?.category} · Due{' '}
                                {s.opportunity?.registration_deadline}
                              </div>
                            </div>
                            <Link
                              to="/opportunities"
                              className="px-3 py-1.5 rounded-lg bg-[#3A0F34] text-[#EAAA00] text-xs font-semibold hover:opacity-90 shrink-0"
                            >
                              Open →
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Achievement History */}
                {(activeTab === 'all' || activeTab === 'achievements') && (
                  <section className="glass-panel rounded-3xl p-6 space-y-4">
                    <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                      <Award className="w-5 h-5 text-[#EAAA00]" /> Achievement History
                    </h2>
                    {earnedBadges.length === 0 ? (
                      <p className="text-xs text-[#3A0F34]/70">
                        Complete club applications, projects, or events to unlock verified badges.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {earnedBadges.map((b) => (
                          <div
                            key={b.badge_key}
                            className="rounded-2xl bg-[#3A0F34] text-[#DDE3E8] border border-[#EAAA00]/60 p-4 space-y-1 text-xs shadow-md"
                          >
                            <div className="font-heading font-bold text-sm text-[#EAAA00] flex items-center gap-1.5">
                              <Sparkles className="w-4 h-4" /> {b.title}
                            </div>
                            <p className="text-[#DDE3E8]/85">{b.description}</p>
                            <div className="text-[11px] text-[#EAAA00] font-semibold pt-1">
                              {b.verification_source}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
