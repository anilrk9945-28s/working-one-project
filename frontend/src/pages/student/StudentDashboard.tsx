import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Bell,
  Bookmark,
  Briefcase,
  Calendar,
  CheckCircle2,
  FileText,
  Lock,
  Save,
  Sparkles,
  Target,
  Trophy,
  UserCheck,
  Users,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import { CardGridSkeleton, ErrorRetryBanner } from '../../components/Skeletons';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { cachedGet, getErrorMessage, invalidateApiCache, isCancelError } from '../../services/api';
import {
  AchievementBadge,
  ApplicationItem,
  NotificationItem,
  Opportunity,
  OpportunityApplicationItem,
  RecommendationItem,
  StudentProfile,
} from '../../types';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [recommendedOpps, setRecommendedOpps] = useState<Opportunity[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [oppApps, setOppApps] = useState<OpportunityApplicationItem[]>([]);
  const [savedOpps, setSavedOpps] = useState<Array<{ id: number; opportunity: Opportunity | null }>>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [achievements, setAchievements] = useState<AchievementBadge[]>([]);
  const [domainGaps, setDomainGaps] = useState<
    Array<{
      skill_name: string;
      domain: string;
      gap_type: string;
      learning_resources: string[];
    }>
  >([]);
  const [completedGapsCount, setCompletedGapsCount] = useState(0);

  const [quickInterests, setQuickInterests] = useState('');
  const [quickCareerGoals, setQuickCareerGoals] = useState('');
  const [quickSkill, setQuickSkill] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async (signal?: AbortSignal, force = false) => {
    setLoading(true);
    setError(null);
    try {
      const [pRes, rRes, appRes, oppAppRes, savedRes, nRes, gRes, achRes] = await Promise.all([
        cachedGet<{ profile: StudentProfile }>('/students/profile', { ttlMs: 25_000, signal, force }),
        cachedGet<{
          recommendations: RecommendationItem[];
          recommended_opportunities: Opportunity[];
        }>('/recommendations', { ttlMs: 25_000, signal, force }),
        cachedGet<{ applications: ApplicationItem[] }>('/applications/my', { ttlMs: 20_000, signal, force }),
        cachedGet<{ applications: OpportunityApplicationItem[] }>('/opportunities/applications/my', {
          ttlMs: 20_000,
          signal,
          force,
        }),
        cachedGet<{ saved_opportunities: Array<{ id: number; opportunity: Opportunity | null }> }>(
          '/opportunities/saved',
          { ttlMs: 20_000, signal, force }
        ),
        cachedGet<{ notifications: NotificationItem[] }>('/notifications', { ttlMs: 20_000, signal, force }),
        cachedGet<{
          skill_gap_report: {
            remaining_gaps: Array<{
              skill_name: string;
              domain: string;
              gap_type: string;
              learning_resources: string[];
            }>;
            completed_gaps?: Array<unknown>;
          };
        }>('/students/skill-gaps/my', { ttlMs: 25_000, signal, force }),
        cachedGet<{ achievements: AchievementBadge[] }>('/students/achievements', {
          ttlMs: 25_000,
          signal,
          force,
        }),
      ]);

      setProfile(pRes.profile);
      setQuickInterests((pRes.profile.interests || []).join(', '));
      setQuickCareerGoals(pRes.profile.career_goals || '');
      setRecs(rRes.recommendations);
      setRecommendedOpps(rRes.recommended_opportunities);
      setApplications(appRes.applications);
      setOppApps(oppAppRes.applications);
      setSavedOpps(savedRes.saved_opportunities);
      setNotifications(nRes.notifications);
      setDomainGaps(gRes.skill_gap_report.remaining_gaps || []);
      setCompletedGapsCount((gRes.skill_gap_report.completed_gaps || []).length);
      setAchievements(achRes.achievements);
    } catch (err) {
      if (!isCancelError(err)) {
        setError(getErrorMessage(err, 'Unable to load your student dashboard.'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboard(controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  const handleQuickUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuick(true);
    try {
      const interestsList = quickInterests
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
      await api.put('/students/profile', {
        interests: interestsList,
        career_goals: quickCareerGoals,
      });
      if (quickSkill.trim()) {
        await api.post('/students/skills', {
          skill_name: quickSkill.trim(),
          proficiency: 'Intermediate',
        });
        setQuickSkill('');
      }
      invalidateApiCache();
      await loadDashboard(undefined, true);
      showToast('Skills, interests & career goals updated!', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setSavingQuick(false);
    }
  };

  const joinedClubs = applications.filter((a) => a.status === 'Selected');
  const earnedBadges = achievements.filter((b) => b.earned);

  return (
    <DashboardLayout
      title={`Welcome back, ${user?.full_name || 'Student'}`}
      subtitle="Your personalized clubs, applications, saved opportunities, verified badges, and skill growth"
    >
      {error ? (
        <ErrorRetryBanner message={error} onRetry={() => loadDashboard(undefined, true)} />
      ) : loading ? (
        <CardGridSkeleton count={6} />
      ) : (
        <div className="space-y-6">
          {/* Top KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-[#3A0F34]/70 font-semibold">
                <span>Profile Completion</span>
                <UserCheck className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34]">
                {profile?.completion_percentage ?? 0}%
              </div>
              <div className="w-full h-2 rounded-full bg-[#3A0F34]/12 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#3A0F34] to-[#EAAA00] transition-all"
                  style={{ width: `${profile?.completion_percentage ?? 0}%` }}
                />
              </div>
              <Link to="/student/profile" className="text-xs text-[#3A0F34] font-semibold hover:text-[#EAAA00] transition block">
                Edit full profile →
              </Link>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#3A0F34]/70 font-semibold">
                <span>Joined Clubs</span>
                <Users className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34]">
                {joinedClubs.length}
              </div>
              <Link to="/clubs" className="text-xs text-[#3A0F34] font-semibold hover:text-[#EAAA00] transition block">
                Explore more clubs →
              </Link>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#3A0F34]/70 font-semibold">
                <span>Submitted Applications</span>
                <FileText className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34]">
                {applications.length + oppApps.length}
                <span className="text-xs font-normal text-[#3A0F34]/70 ml-1.5">
                  ({applications.length} clubs · {oppApps.length} opps)
                </span>
              </div>
              <Link to="/history" className="text-xs text-[#3A0F34] font-semibold hover:text-[#EAAA00] transition block">
                View full history →
              </Link>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#3A0F34]/70 font-semibold">
                <span>Achievements Earned</span>
                <Trophy className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34]">
                {earnedBadges.length}{' '}
                <span className="text-sm font-normal text-[#3A0F34]/65">/ {achievements.length}</span>
              </div>
              <span className="text-[11px] text-[#3A0F34]/70 block">
                {completedGapsCount} skill milestones closed
              </span>
            </div>
          </div>

          {/* Quick Update Skills, Interests & Career Goals */}
          <form onSubmit={handleQuickUpdate} className="glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-heading font-bold text-base sm:text-lg text-[#3A0F34] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#EAAA00]" /> Quick-Update Skills, Interests &amp;
                  Career Goals
                </h2>
                <p className="text-xs text-[#3A0F34]/70">
                  Changes immediately recalculate your club and opportunity matches.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingQuick}
                className="px-4 py-2 rounded-xl btn-marigold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingQuick ? 'Saving...' : 'Save Updates'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#3A0F34]/80 mb-1">Add a New Skill</label>
                <input
                  type="text"
                  value={quickSkill}
                  onChange={(e) => setQuickSkill(e.target.value)}
                  placeholder="e.g. Python, Machine Learning, React"
                  className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-2 text-xs text-[#3A0F34] placeholder:text-[#3A0F34]/50 outline-none focus:border-[#EAAA00]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#3A0F34]/80 mb-1">
                  Interests (comma-separated)
                </label>
                <input
                  type="text"
                  value={quickInterests}
                  onChange={(e) => setQuickInterests(e.target.value)}
                  placeholder="AI/ML, Robotics, Coding, Sports"
                  className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-2 text-xs text-[#3A0F34] placeholder:text-[#3A0F34]/50 outline-none focus:border-[#EAAA00]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#3A0F34]/80 mb-1">Career Goals</label>
                <input
                  type="text"
                  value={quickCareerGoals}
                  onChange={(e) => setQuickCareerGoals(e.target.value)}
                  placeholder="e.g. ML Engineer & Hackathon Builder"
                  className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-2 text-xs text-[#3A0F34] placeholder:text-[#3A0F34]/50 outline-none focus:border-[#EAAA00]"
                />
              </div>
            </div>
          </form>

          {/* Joined Clubs & Recommended Clubs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 glass-panel rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#EAAA00]" /> Top Recommended Clubs
                </h2>
                <Link
                  to="/student/recommendations"
                  className="text-xs font-semibold text-[#3A0F34] hover:text-[#EAAA00] transition inline-flex items-center gap-1"
                >
                  Open AI Matcher <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="space-y-3">
                {recs.slice(0, 3).map((rec) => (
                  <Link
                    key={rec.club_id}
                    to={`/clubs/${rec.club_id}`}
                    className="block rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 hover:border-[#EAAA00] p-4 transition"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-heading font-bold text-base text-[#3A0F34]">
                            {rec.club.name}
                          </span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-[#EAAA00] text-[#3A0F34]">
                            {rec.club.category}
                          </span>
                        </div>
                        <p className="text-xs text-[#3A0F34]/75 mt-1">{rec.explanation}</p>
                      </div>
                      <span className="shrink-0 px-3 py-1 rounded-xl bg-[#3A0F34] text-[#EAAA00] font-bold text-sm">
                        {rec.match_percentage}%
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>

            {/* Skill Development Progress */}
            <section className="lg:col-span-5 glass-panel rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                  <Target className="w-5 h-5 text-[#EAAA00]" /> Skill Development Progress
                </h2>
                <Link to="/student/skill-gaps" className="text-xs font-semibold text-[#3A0F34] hover:text-[#EAAA00] transition">
                  Full Roadmap →
                </Link>
              </div>
              <div className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 flex items-center justify-between text-xs text-[#3A0F34]">
                <span>Registered Skills: <strong>{profile?.skills?.length ?? 0}</strong></span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#EAAA00]/25 text-[#3A0F34] font-bold">
                  {completedGapsCount} milestones completed
                </span>
              </div>
              {domainGaps.length === 0 ? (
                <p className="text-xs text-[#3A0F34]/70">
                  All identified gaps for your selected interests are covered—or add interests above
                  to generate a personalized roadmap.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {domainGaps.slice(0, 3).map((m) => (
                    <div
                      key={`${m.domain}-${m.skill_name}`}
                      className="rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-bold text-[#3A0F34]">
                        <span>{m.skill_name}</span>
                        <span className="text-[#3A0F34]/75">{m.domain}</span>
                      </div>
                      <div className="text-[11px] font-semibold text-[#3A0F34]/70 mt-0.5">{m.gap_type}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Verified Achievements & Badges */}
          <section className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#EAAA00]" /> Achievements &amp; Activity Badges
                </h2>
                <p className="text-xs text-[#3A0F34]/70">
                  Badges are awarded automatically only when each corresponding milestone is verified.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#3A0F34] text-[#EAAA00] text-xs font-bold">
                {earnedBadges.length} of {achievements.length} unlocked
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {achievements.map((badge) => (
                <div
                  key={badge.badge_key}
                  className={`rounded-2xl p-4 border transition ${
                    badge.earned
                      ? 'bg-[#3A0F34] text-[#DDE3E8] border-[#EAAA00]/60 shadow-md'
                      : 'bg-[#3A0F34]/5 text-[#3A0F34] border-[#3A0F34]/12 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className={`font-heading font-bold text-sm ${badge.earned ? 'text-[#DDE3E8]' : 'text-[#3A0F34]'}`}>
                      {badge.title}
                    </div>
                    {badge.earned ? (
                      <CheckCircle2 className="w-4 h-4 text-[#EAAA00] shrink-0" />
                    ) : (
                      <Lock className="w-4 h-4 text-[#3A0F34]/45 shrink-0" />
                    )}
                  </div>
                  <p className={`text-xs mt-1 ${badge.earned ? 'text-[#DDE3E8]/80' : 'text-[#3A0F34]/75'}`}>
                    {badge.description}
                  </p>
                  <div className={`text-[11px] mt-2.5 pt-2 border-t ${badge.earned ? 'border-[#DDE3E8]/15' : 'border-[#3A0F34]/12'}`}>
                    {badge.earned ? (
                      <span className="text-[#EAAA00] font-semibold">{badge.verification_source}</span>
                    ) : (
                      <span className="text-[#3A0F34]/65">Unlock: {badge.requirement}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Joined Clubs, Saved Opportunities, Applications, Upcoming Events, Notifications */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <section className="glass-panel rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading font-bold text-base text-[#3A0F34]">Joined Clubs</h3>
                <Link to="/clubs" className="text-xs font-semibold text-[#3A0F34] hover:text-[#EAAA00]">
                  Browse
                </Link>
              </div>
              {joinedClubs.length === 0 ? (
                <p className="text-xs text-[#3A0F34]/70">
                  No clubs joined yet. Apply to open positions to join!
                </p>
              ) : (
                <div className="space-y-2">
                  {joinedClubs.map((c) => (
                    <Link
                      key={c.id}
                      to={`/clubs/${c.club_id}`}
                      className="block rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-3 text-xs hover:border-[#EAAA00]"
                    >
                      <div className="font-bold text-[#3A0F34]">{c.club_name}</div>
                      <div className="text-[#3A0F34]/75 font-medium text-[11px]">{c.position_title}</div>
                    </Link>
                  ))}
                </div>
              )}
            </section>

            <section className="glass-panel rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading font-bold text-base text-[#3A0F34] flex items-center gap-1.5">
                  <Bookmark className="w-4 h-4 text-[#EAAA00]" /> Saved Opportunities
                </h3>
                <Link to="/student/saved" className="text-xs font-semibold text-[#3A0F34] hover:text-[#EAAA00]">
                  All
                </Link>
              </div>
              {savedOpps.length === 0 ? (
                <p className="text-xs text-[#3A0F34]/70">No saved opportunities yet.</p>
              ) : (
                <div className="space-y-2">
                  {savedOpps.slice(0, 3).map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-3 text-xs text-[#3A0F34]"
                    >
                      <div className="font-bold truncate">{s.opportunity?.title}</div>
                      <div className="text-[#3A0F34]/65 text-[11px]">
                        Due {s.opportunity?.registration_deadline}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="glass-panel rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading font-bold text-base text-[#3A0F34] flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#EAAA00]" /> Upcoming Events
                </h3>
                <Link to="/opportunities" className="text-xs font-semibold text-[#3A0F34] hover:text-[#EAAA00]">
                  Explore
                </Link>
              </div>
              {recommendedOpps.length === 0 ? (
                <p className="text-xs text-[#3A0F34]/70">No upcoming events matched yet.</p>
              ) : (
                <div className="space-y-2">
                  {recommendedOpps.slice(0, 3).map((opp) => (
                    <div
                      key={opp.id}
                      className="rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-3 text-xs text-[#3A0F34]"
                    >
                      <div className="font-bold truncate">{opp.title}</div>
                      <div className="text-[#3A0F34]/65 text-[11px]">
                        {opp.category} · Due {opp.registration_deadline}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="glass-panel rounded-3xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-heading font-bold text-base text-[#3A0F34] flex items-center gap-1.5">
                  <Bell className="w-4 h-4 text-[#EAAA00]" /> Applications &amp; Alerts
                </h3>
                <Link to="/student/applications" className="text-xs font-semibold text-[#3A0F34] hover:text-[#EAAA00]">
                  All
                </Link>
              </div>
              {applications.length === 0 && notifications.length === 0 ? (
                <p className="text-xs text-[#3A0F34]/70">No applications or alerts yet.</p>
              ) : (
                <div className="space-y-2">
                  {applications.slice(0, 2).map((app) => (
                    <div
                      key={app.id}
                      className="rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-2.5 flex items-center justify-between gap-2 text-xs text-[#3A0F34]"
                    >
                      <span className="truncate font-semibold">{app.position_title}</span>
                      <StatusBadge status={app.status} />
                    </div>
                  ))}
                  {notifications.slice(0, 2).map((n) => (
                    <div
                      key={n.id}
                      className="rounded-xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-2.5 text-xs text-[#3A0F34]"
                    >
                      <div className="font-bold truncate">{n.title}</div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
