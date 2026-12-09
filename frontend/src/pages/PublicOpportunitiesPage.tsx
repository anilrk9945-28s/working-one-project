import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  Mail,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import { CardGridSkeleton, ErrorRetryBanner } from '../components/Skeletons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { cachedGet, getErrorMessage, invalidateApiCache, isCancelError } from '../services/api';
import { Opportunity, OpportunityApplicationItem } from '../types';

const OPP_CATEGORIES = [
  'Internships',
  'Hackathons',
  'Coding competitions',
  'Sports competitions',
  'Sports events',
  'Workshops',
  'Technical events',
  'Cultural events',
  'Non-technical events',
  'Career development programmes',
  'Architecture & Stage Design',
  'Crafts & Design',
  'AI/ML competitions',
  'Entrepreneurship competitions',
];

export default function PublicOpportunitiesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [recommended, setRecommended] = useState<Opportunity[]>([]);
  const [myApps, setMyApps] = useState<OpportunityApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategory] = useState('');
  const [mode, setMode] = useState('');
  const [deadline, setDeadline] = useState('');

  const [applyingId, setApplyingId] = useState<number | null>(null);
  const [sendingDigest, setSendingDigest] = useState(false);
  const [actionBanner, setActionBanner] = useState<{
    type: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 280);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadOpportunities = useCallback(
    async (signal?: AbortSignal, force = false) => {
      setLoading(true);
      setError(null);
      try {
        const params: Record<string, string> = {};
        if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
        if (category) params.category = category;
        if (mode) params.mode = mode;
        if (deadline) params.deadline = deadline;

        const data = await cachedGet<{
          opportunities: Opportunity[];
          recommended_opportunities?: Opportunity[];
        }>('/opportunities', { params, ttlMs: 30_000, signal, force });

        setOpportunities(data.opportunities);
        setRecommended(data.recommended_opportunities || []);
      } catch (err) {
        if (!isCancelError(err)) {
          setError(getErrorMessage(err, 'Unable to load opportunities.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, category, mode, deadline]
  );

  const loadMyApplications = useCallback(
    async (signal?: AbortSignal) => {
      if (user?.role !== 'student') {
        setMyApps([]);
        return;
      }
      try {
        const data = await cachedGet<{ applications: OpportunityApplicationItem[] }>(
          '/opportunities/applications/my',
          { ttlMs: 20_000, signal }
        );
        setMyApps(data.applications);
      } catch {
        // silent
      }
    },
    [user?.role]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadOpportunities(controller.signal);
    loadMyApplications(controller.signal);
    return () => controller.abort();
  }, [loadOpportunities, loadMyApplications, user?.id]);

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setCategory('');
    setMode('');
    setDeadline('');
  };

  const toggleSave = async (oppId: number) => {
    if (user?.role !== 'student') {
      navigate('/login');
      return;
    }
    try {
      const res = await api.post<{ is_saved: boolean; message: string }>(
        `/opportunities/${oppId}/save`
      );
      const saved = res.data.is_saved;
      setOpportunities((prev) =>
        prev.map((o) => (o.id === oppId ? { ...o, is_saved: saved } : o))
      );
      setRecommended((prev) =>
        prev.map((o) => (o.id === oppId ? { ...o, is_saved: saved } : o))
      );
      showToast(saved ? 'Opportunity saved to bookmarks' : 'Removed from saved opportunities', 'info');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const handleApply = async (opp: Opportunity) => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role !== 'student') {
      if (opp.registration_link) window.open(opp.registration_link, '_blank', 'noreferrer');
      return;
    }
    if (opp.has_applied || applyingId === opp.id) {
      return;
    }

    setApplyingId(opp.id);
    setActionBanner(null);
    try {
      const res = await api.post<{
        message: string;
        application?: OpportunityApplicationItem;
        coordinator_email?: string | null;
        coordinator_email_sent?: boolean;
        coordinator_email_status?: string;
        email_sent?: boolean;
        email_status?: string;
        mail_test_mode?: boolean;
      }>(`/opportunities/${opp.id}/apply`);

      invalidateApiCache('/opportunities');
      const appliedStatus = res.data.application?.status || 'Applied';
      setOpportunities((prev) =>
        prev.map((o) =>
          o.id === opp.id
            ? { ...o, is_saved: true, has_applied: true, application_status: appliedStatus }
            : o
        )
      );
      setRecommended((prev) =>
        prev.map((o) =>
          o.id === opp.id
            ? { ...o, is_saved: true, has_applied: true, application_status: appliedStatus }
            : o
        )
      );
      if (res.data.application) {
        setMyApps((prev) => [res.data.application!, ...prev.filter((a) => a.opportunity_id !== opp.id)]);
      }

      const isTestMode = Boolean(res.data.mail_test_mode);
      const coordOk = Boolean(res.data.coordinator_email_sent) && !isTestMode;
      const studentOk = Boolean(res.data.email_sent) && !isTestMode;

      let bannerText = res.data.message;
      if (isTestMode) {
        bannerText = `${res.data.message} Email notifications were logged locally only (MAIL_TEST_MODE=true) and NOT sent via live SMTP.`;
      } else if (coordOk) {
        bannerText = `${res.data.message} Coordinator email sent to ${res.data.coordinator_email}.${
          studentOk ? ` Confirmation sent to ${user.email}.` : ''
        }`;
      } else {
        const detail =
          res.data.coordinator_email_status ||
          res.data.email_status ||
          'SMTP delivery did not complete.';
        bannerText = `${res.data.message} Email NOT sent: ${detail}`;
      }

      setActionBanner({
        type: coordOk ? 'ok' : 'warn',
        text: bannerText,
      });
      showToast(
        coordOk
          ? `Applied & coordinator notified (${res.data.coordinator_email})`
          : isTestMode
          ? 'Application saved (test mode active — live email not sent)'
          : 'Application saved (SMTP email not sent — check banner)',
        coordOk ? 'success' : 'info'
      );
    } catch (err) {
      const msg = getErrorMessage(err);
      setActionBanner({ type: 'err', text: msg });
      showToast(msg, 'error');
    } finally {
      setApplyingId(null);
    }
  };

  const handleEmailDigest = async () => {
    if (!user) return;
    setActionBanner(null);
    setSendingDigest(true);
    try {
      const res = await api.post<{
        email_sent: boolean;
        email_status: string;
        matched_count: number;
      }>('/opportunities/email-recommendations');
      setActionBanner({
        type: res.data.email_sent ? 'ok' : 'warn',
        text: res.data.email_sent
          ? `Sent ${res.data.matched_count} matching opportunities to ${user.email}!`
          : res.data.email_status,
      });
    } catch (err) {
      setActionBanner({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setSendingDigest(false);
    }
  };

  const hasFilters = Boolean(search.trim() || category || mode || deadline);

  const renderCard = (opp: Opportunity, highlight = false) => {
    const isApplying = applyingId === opp.id;
    const isApplied = Boolean(opp.has_applied);

    return (
      <article
        key={`${highlight ? 'rec' : 'all'}-${opp.id}`}
        className={`glass-panel glass-card-hover rounded-3xl p-6 flex flex-col justify-between gap-4 ${
          highlight ? 'border-[#EAAA00] ring-1 ring-[#EAAA00]/30' : ''
        }`}
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg bg-[#EAAA00] text-[#3A0F34] text-xs font-bold">
                {opp.category}
              </span>
              {opp.application_status && <StatusBadge status={opp.application_status} />}
            </div>
            {user?.role === 'student' && (
              <button
                type="button"
                onClick={() => toggleSave(opp.id)}
                className={`p-2 rounded-xl border transition ${
                  opp.is_saved
                    ? 'bg-[#EAAA00] border-[#EAAA00] text-[#3A0F34]'
                    : 'border-[#3A0F34]/20 text-[#3A0F34]/70 hover:border-[#EAAA00]'
                }`}
                aria-label="Save Opportunity"
                title={opp.is_saved ? 'Saved' : 'Save Opportunity'}
              >
                <Bookmark className="w-4 h-4" fill={opp.is_saved ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>

          <h2 className="font-heading font-extrabold text-xl text-[#3A0F34] leading-snug">
            {opp.title}
          </h2>
          <p className="text-xs font-bold text-[#3A0F34]/75">{opp.organizer}</p>
          <p className="text-xs sm:text-sm text-[#3A0F34]/80 leading-relaxed line-clamp-3">
            {opp.description}
          </p>

          {opp.matched_reasons && opp.matched_reasons.length > 0 && (
            <div className="rounded-xl bg-[#3A0F34] text-[#DDE3E8] px-3 py-2 text-[11px]">
              <span className="text-[#EAAA00] font-bold">Matched for you: </span>
              {opp.matched_reasons.join(' · ')}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {(opp.required_skills || []).map((sk) => (
              <span
                key={sk}
                className="px-2 py-0.5 rounded-md bg-[#3A0F34]/10 border border-[#3A0F34]/15 text-[11px] font-medium text-[#3A0F34]"
              >
                {sk}
              </span>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-[#3A0F34]/12 space-y-3 text-xs text-[#3A0F34]/80">
          <div className="flex flex-wrap items-center justify-between gap-2 font-medium">
            <span className="flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#3A0F34]" />
              {opp.mode}
              {opp.location ? ` · ${opp.location}` : ''}
            </span>
            <span className="flex items-center gap-1 font-bold text-[#3A0F34]">
              <Calendar className="w-3.5 h-3.5 text-[#EAAA00]" /> Due {opp.registration_deadline}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isApplied || isApplying || opp.is_expired}
              onClick={() => handleApply(opp)}
              className={`flex-1 py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition ${
                isApplied
                  ? 'bg-[#3A0F34] text-[#EAAA00] cursor-default'
                  : opp.is_expired
                  ? 'bg-[#3A0F34]/15 text-[#3A0F34]/50 cursor-not-allowed'
                  : 'btn-marigold'
              }`}
            >
              {isApplying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Applying...</span>
                </>
              ) : isApplied ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{opp.application_status || 'Applied'}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Apply Now</span>
                </>
              )}
            </button>

            {user?.role === 'student' && (
              <button
                type="button"
                onClick={() => toggleSave(opp.id)}
                className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition ${
                  opp.is_saved
                    ? 'bg-[#3A0F34] border-[#3A0F34] text-[#EAAA00]'
                    : 'border-[#3A0F34]/25 bg-white/40 text-[#3A0F34] hover:border-[#EAAA00]'
                }`}
              >
                {opp.is_saved ? 'Saved' : 'Save'}
              </button>
            )}

            {opp.registration_link && (
              <a
                href={opp.registration_link}
                target="_blank"
                rel="noreferrer"
                className="p-2.5 rounded-xl border border-[#3A0F34]/25 text-[#3A0F34] hover:border-[#EAAA00]"
                title="Open external link"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="min-h-screen bg-[#DDE3E8] text-[#3A0F34]">
      <Navbar />

      <div className="bg-[#3A0F34] text-[#DDE3E8] pt-28 pb-12 px-4 sm:px-6 lg:px-10 rounded-b-[2rem] shadow-lg">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAAA00]/20 border border-[#EAAA00]/50 text-[#EAAA00] text-xs font-bold">
              Career, Competitions &amp; Events
            </span>
            <h1 className="font-heading font-extrabold text-3xl sm:text-4xl mt-2">
              Campus &amp; Career <span className="text-[#EAAA00]">Opportunities</span>
            </h1>
            <p className="text-sm text-[#DDE3E8]/80 mt-1 max-w-2xl">
              Internships, hackathons, coding &amp; sports competitions, workshops, and career
              programmes with automatic coordinator routing and application tracking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {user?.role === 'student' && (
              <>
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer((v) => !v)}
                  className="px-4 py-2.5 rounded-xl border border-[#DDE3E8]/30 bg-[#DDE3E8]/10 hover:border-[#EAAA00] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <History className="w-3.5 h-3.5 text-[#EAAA00]" />
                  <span>My Applications ({myApps.length})</span>
                </button>
                <button
                  type="button"
                  onClick={handleEmailDigest}
                  disabled={sendingDigest}
                  className="px-4 py-2.5 rounded-xl btn-marigold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{sendingDigest ? 'Sending...' : 'Email Matches'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
        {actionBanner && (
          <div
            className={`p-4 rounded-2xl text-xs sm:text-sm border flex items-start gap-2.5 font-medium ${
              actionBanner.type === 'ok'
                ? 'bg-[#3A0F34] border-[#EAAA00]/60 text-[#DDE3E8]'
                : 'glass-panel border-[#EAAA00] text-[#3A0F34]'
            }`}
          >
            <AlertCircle className="w-4 h-4 text-[#EAAA00] shrink-0 mt-0.5" />
            <span>{actionBanner.text}</span>
          </div>
        )}

        {showHistoryDrawer && user?.role === 'student' && (
          <section className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-bold text-lg flex items-center gap-2 text-[#3A0F34]">
                <Clock className="w-4 h-4 text-[#EAAA00]" /> My Opportunity Application History
              </h2>
              <Link to="/history" className="text-xs font-bold text-[#3A0F34] hover:text-[#EAAA00]">
                Full History Page →
              </Link>
            </div>
            {myApps.length === 0 ? (
              <p className="text-xs text-[#3A0F34]/70">
                You have not applied to any opportunities yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {myApps.map((app) => (
                  <div
                    key={app.id}
                    className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#3A0F34] truncate">
                        {app.opportunity_title}
                      </div>
                      <div className="text-[11px] text-[#3A0F34]/70 mt-0.5">
                        {app.opportunity_category} · Applied{' '}
                        {new Date(app.applied_at).toLocaleDateString()}
                      </div>
                      {app.coordinator_email && (
                        <div className="text-[11px] font-semibold text-[#3A0F34] mt-0.5 truncate">
                          Coordinator: {app.coordinator_email} (
                          {app.coordinator_email_sent ? 'Notified' : 'Pending SMTP'})
                        </div>
                      )}
                    </div>
                    <StatusBadge status={app.status} />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Search & Filters */}
        <div className="glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-[#3A0F34]/60 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search internships, hackathons, cricket, coding, workshops..."
              className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#DDE3E8] border border-[#3A0F34]/20 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/50 focus:outline-none focus:border-[#EAAA00]"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl bg-[#DDE3E8] border border-[#3A0F34]/20 px-3 py-2.5 text-xs font-medium text-[#3A0F34] outline-none focus:border-[#EAAA00]"
          >
            <option value="">All Categories</option>
            {OPP_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            className="rounded-xl bg-[#DDE3E8] border border-[#3A0F34]/20 px-3 py-2.5 text-xs font-medium text-[#3A0F34] outline-none focus:border-[#EAAA00]"
          >
            <option value="">All Modes</option>
            <option value="Online">Online</option>
            <option value="Offline">Offline</option>
            <option value="Hybrid">Hybrid</option>
          </select>
          <div className="flex gap-2">
            <select
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="flex-1 rounded-xl bg-[#DDE3E8] border border-[#3A0F34]/20 px-3 py-2.5 text-xs font-medium text-[#3A0F34] outline-none focus:border-[#EAAA00]"
            >
              <option value="">All Deadlines</option>
              <option value="this_week">Due This Week</option>
              <option value="this_month">Due This Month</option>
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-2.5 rounded-xl border border-[#3A0F34]/25 text-xs text-[#3A0F34] hover:border-[#EAAA00] inline-flex items-center gap-1"
                title="Reset filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Personalized Recommendations */}
        {user?.role === 'student' && recommended.length > 0 && !hasFilters && (
          <section className="space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#EAAA00]" />
              <h2 className="font-heading font-extrabold text-xl text-[#3A0F34]">
                Matched Opportunities for Your Skills &amp; Interests
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {recommended.map((opp) => renderCard(opp, true))}
            </div>
          </section>
        )}

        {/* All Opportunities */}
        <section className="space-y-4">
          {user?.role === 'student' && recommended.length > 0 && !hasFilters && (
            <h2 className="font-heading font-extrabold text-xl text-[#3A0F34]">
              All Active Opportunities
            </h2>
          )}
          {error ? (
            <ErrorRetryBanner message={error} onRetry={() => loadOpportunities(undefined, true)} />
          ) : loading ? (
            <CardGridSkeleton count={6} />
          ) : opportunities.length === 0 ? (
            <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
              <p className="text-[#3A0F34] font-semibold">
                {hasFilters
                  ? 'No opportunities match your selected filters.'
                  : 'No active opportunities posted right now.'}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-5 py-2.5 rounded-xl btn-marigold text-xs"
                >
                  Show All Opportunities
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {opportunities.map((opp) => renderCard(opp, false))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
