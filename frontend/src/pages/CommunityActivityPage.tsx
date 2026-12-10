import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Clock,
  ExternalLink,
  Handshake,
  History,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import { CardGridSkeleton, ErrorRetryBanner } from '../components/Skeletons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { cachedGet, getErrorMessage, invalidateApiCache, isCancelError } from '../services/api';
import { PeerStudent } from '../types';

interface CommunityStats {
  total_registered_students: number;
  new_users_today: number;
  new_users_this_week: number;
  new_users_logged_in_today: number;
  new_users_logged_in_total: number;
  active_logged_in_today: number;
  total_login_sessions: number;
}

interface UserActivityItem {
  id: number;
  full_name: string;
  is_current_user: boolean;
  member_type: 'New User' | 'Existing Member';
  college?: string | null;
  department?: string | null;
  academic_year?: string | null;
  joined_at?: string | null;
  last_login_at?: string | null;
  login_count: number;
  recent_logins: string[];
  clubs_applied: Array<{
    application_id: number;
    club_id: number;
    club_name: string;
    club_category: string;
    position_title: string;
    status: string;
    applied_at: string;
  }>;
  skills: Array<{
    skill_name: string;
    category: string;
    proficiency: string;
  }>;
  interests: string[];
  preferred_categories: string[];
}

interface ConnectionItem {
  id: number;
  requester_profile_id: number;
  requester_name?: string;
  requester_department?: string;
  target_profile_id: number;
  target_name?: string;
  target_department?: string;
  status: string;
  message?: string | null;
}

export default function CommunityActivityPage({ standalone = false }: { standalone?: boolean }) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'peers' | 'team_finder' | 'activity'>('peers');

  // Peers & Team Finder state
  const [peers, setPeers] = useState<PeerStudent[]>([]);
  const [teammates, setTeammates] = useState<PeerStudent[]>([]);
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [peerSearch, setPeerSearch] = useState('');
  const [peerSkill, setPeerSkill] = useState('');
  const [peerDept, setPeerDept] = useState('');
  const [selectedPeer, setSelectedPeer] = useState<PeerStudent | null>(null);
  const [connectingId, setConnectingId] = useState<number | null>(null);

  // Activity state
  const [stats, setStats] = useState<CommunityStats | null>(null);
  const [users, setUsers] = useState<UserActivityItem[]>([]);
  const [search, setSearch] = useState('');
  const [clubFilter, setClubFilter] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [scope, setScope] = useState<'all' | 'old' | 'new'>('all');
  const [sortBy, setSortBy] = useState<'oldest' | 'recent_login'>('oldest');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadPeersAndTeams = useCallback(
    async (signal?: AbortSignal, force = false) => {
      setLoading(true);
      setError(null);
      try {
        const params: Record<string, string> = {};
        if (peerSearch.trim()) params.search = peerSearch.trim();
        if (peerSkill.trim()) params.skill = peerSkill.trim();
        if (peerDept.trim()) params.department = peerDept.trim();

        const peerData = await cachedGet<{ peers: PeerStudent[] }>('/community/peers', {
          params,
          ttlMs: 25_000,
          signal,
          force,
        });
        setPeers(peerData.peers);

        if (user?.role === 'student') {
          const [tfData, connData] = await Promise.all([
            cachedGet<{ teammates: PeerStudent[] }>('/community/team-finder', {
              params: {
                desired_skill: peerSkill.trim() || undefined,
                department: peerDept.trim() || undefined,
              },
              ttlMs: 25_000,
              signal,
              force,
            }),
            cachedGet<{ connections: ConnectionItem[] }>('/community/connections', {
              ttlMs: 15_000,
              signal,
              force,
            }),
          ]);
          setTeammates(tfData.teammates);
          setConnections(connData.connections);
        }
      } catch (err) {
        if (!isCancelError(err)) {
          setError(getErrorMessage(err, 'Failed to load student community.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [peerSearch, peerSkill, peerDept, user?.role]
  );

  const loadActivity = useCallback(
    async (signal?: AbortSignal, force = false) => {
      setLoading(true);
      setError(null);
      try {
        const params: Record<string, string> = { scope, sort: sortBy };
        if (search.trim()) params.search = search.trim();
        if (clubFilter.trim()) params.club = clubFilter.trim();
        if (skillFilter.trim()) params.skill = skillFilter.trim();
        const data = await cachedGet<{
          stats: CommunityStats;
          users_activity: UserActivityItem[];
        }>('/community/activity', { params, ttlMs: 25_000, signal, force });
        setStats(data.stats);
        setUsers(data.users_activity);
      } catch (err) {
        if (!isCancelError(err)) {
          setError(getErrorMessage(err, 'Failed to load community activity.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [scope, sortBy, search, clubFilter, skillFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    if (tab === 'activity') {
      loadActivity(controller.signal);
    } else {
      loadPeersAndTeams(controller.signal);
    }
    return () => controller.abort();
  }, [tab, loadPeersAndTeams, loadActivity]);

  const handleConnect = async (targetProfileId: number) => {
    if (!user || user.role !== 'student') {
      showToast('Please sign in as a student to connect with peers.', 'info');
      return;
    }
    setConnectingId(targetProfileId);
    try {
      await api.post('/community/connect', {
        target_profile_id: targetProfileId,
        message: 'Hi! Would love to collaborate on projects or campus clubs.',
      });
      invalidateApiCache('/community');
      await loadPeersAndTeams(undefined, true);
      showToast('Connection request sent!', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    } finally {
      setConnectingId(null);
    }
  };

  const handleRespondConnection = async (connId: number, status: 'Accepted' | 'Declined') => {
    try {
      await api.patch(`/community/connections/${connId}`, { status });
      invalidateApiCache('/community');
      await loadPeersAndTeams(undefined, true);
      showToast(`Connection ${status.toLowerCase()}!`, 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const myProfileId = user?.student_profile?.id;
  const incomingRequests = connections.filter(
    (c) => c.status === 'Pending' && myProfileId && c.target_profile_id === myProfileId
  );

  const renderPeerCard = (p: PeerStudent, isTeamFinder = false) => (
    <article
      key={`${isTeamFinder ? 'tf' : 'peer'}-${p.user_id}`}
      className="glass-panel glass-card-hover rounded-3xl p-6 flex flex-col justify-between gap-4"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#007BA7] to-[#FF2D95] text-[#FFFFFF] font-heading font-extrabold text-sm flex items-center justify-center shrink-0 shadow-blueGlow">
              {p.full_name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h3 className="font-heading font-bold text-base text-[#FFFFFF] truncate">
                {p.full_name}
              </h3>
              <p className="text-xs text-[#B0B0B0] truncate">
                {p.department || 'Department open'} · {p.academic_year || 'Student'}
              </p>
            </div>
          </div>
          {isTeamFinder && typeof p.team_synergy_score === 'number' && (
            <span className="px-2.5 py-1 rounded-xl bg-[#FF2D95] text-[#FFFFFF] font-bold text-xs shrink-0 shadow-roseGlow">
              {p.team_synergy_score}% Synergy
            </span>
          )}
        </div>

        {p.bio && <p className="text-xs text-[#B0B0B0] line-clamp-2">{p.bio}</p>}

        {isTeamFinder && p.synergy_reason && (
          <div className="rounded-xl bg-[#007BA7]/15 border border-[#007BA7]/45 px-3 py-2 text-[11px] font-medium text-[#FFFFFF]">
            {p.synergy_reason}
          </div>
        )}

        <div>
          <div className="text-[11px] font-semibold text-[#B0B0B0] mb-1.5">
            {isTeamFinder && p.complementary_skills?.length ? 'Complementary Skills' : 'Skills'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {p.skills.length === 0 ? (
              <span className="text-[11px] text-[#B0B0B0]/60">Hidden or none added</span>
            ) : (
              p.skills.slice(0, 5).map((sk) => (
                <span
                  key={sk.skill_name}
                  className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[11px] font-semibold text-[#FFFFFF]"
                >
                  {sk.skill_name}
                </span>
              ))
            )}
          </div>
        </div>

        {p.interests.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {p.interests.slice(0, 3).map((i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded-md bg-[#007BA7]/20 border border-[#007BA7]/40 text-[#FFFFFF] text-[10px] font-medium"
              >
                {i}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-white/10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedPeer(p)}
          className="flex-1 py-2 px-3 rounded-xl btn-dark text-xs"
        >
          View Portfolio
        </button>

        {user?.role === 'student' && p.student_profile_id && (
          p.connection_status === 'Accepted' ? (
            <span className="px-3 py-2 rounded-xl bg-[#007BA7]/20 border border-[#007BA7]/50 text-[#FFFFFF] text-xs font-semibold inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5 text-[#007BA7]" /> Connected
            </span>
          ) : p.connection_status === 'Sent' ? (
            <span className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-[#B0B0B0] text-xs font-medium">
              Requested
            </span>
          ) : p.connection_status === 'Incoming' && p.connection_id ? (
            <button
              type="button"
              onClick={() => handleRespondConnection(p.connection_id!, 'Accepted')}
              className="px-3 py-2 rounded-xl btn-cerulean text-xs"
            >
              Accept
            </button>
          ) : (
            <button
              type="button"
              disabled={connectingId === p.student_profile_id}
              onClick={() => handleConnect(p.student_profile_id!)}
              className="px-3.5 py-2 rounded-xl btn-cerulean text-xs inline-flex items-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{connectingId === p.student_profile_id ? 'Sending...' : 'Connect'}</span>
            </button>
          )
        )}
      </div>
    </article>
  );

  const content = (
    <div className="space-y-6">
      {/* Incoming Connection Requests */}
      {incomingRequests.length > 0 && (
        <div className="glass-panel rounded-2xl p-4 border-[#FF2D95]/50 space-y-3">
          <div className="text-xs font-bold text-[#FF2D95] flex items-center gap-1.5">
            <Handshake className="w-4 h-4" /> Pending Teammate Connection Requests (
            {incomingRequests.length})
          </div>
          <div className="flex flex-wrap gap-3">
            {incomingRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-xl bg-white/[0.04] border border-white/15 px-3.5 py-2.5 flex items-center gap-3 text-xs"
              >
                <div>
                  <span className="font-bold text-[#FFFFFF]">{req.requester_name}</span>
                  <span className="text-[#B0B0B0] ml-1.5">({req.requester_department || 'Student'})</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRespondConnection(req.id, 'Accepted')}
                  className="px-2.5 py-1 rounded-lg btn-cerulean font-bold"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => handleRespondConnection(req.id, 'Declined')}
                  className="px-2.5 py-1 rounded-lg btn-dark hover:border-[#FF2D95]"
                >
                  Decline
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'peers', label: 'Discover Students', icon: Users },
          { key: 'team_finder', label: 'Team Finder (Complementary Skills)', icon: Handshake },
          { key: 'activity', label: 'Peer & Login Activity', icon: History },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key as 'peers' | 'team_finder' | 'activity')}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition ${
                active
                  ? 'btn-cerulean'
                  : 'glass-panel text-[#B0B0B0] hover:text-[#FFFFFF] hover:border-[#007BA7]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* PEERS & TEAM FINDER */}
      {tab !== 'activity' ? (
        <>
          <div className="glass-panel rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="relative sm:col-span-2">
              <Search className="w-4 h-4 text-[#B0B0B0] absolute left-3 top-2.5" />
              <input
                type="text"
                value={peerSearch}
                onChange={(e) => setPeerSearch(e.target.value)}
                placeholder="Search students by name, bio, or interest..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/[0.04] border border-white/15 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/60 outline-none focus:border-[#007BA7]"
              />
            </div>
            <input
              type="text"
              value={peerSkill}
              onChange={(e) => setPeerSkill(e.target.value)}
              placeholder={tab === 'team_finder' ? 'Desired skill (e.g. React, UI/UX)' : 'Filter by skill'}
              className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/60 outline-none focus:border-[#007BA7]"
            />
            <input
              type="text"
              value={peerDept}
              onChange={(e) => setPeerDept(e.target.value)}
              placeholder="Filter by department (e.g. CSE)"
              className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/60 outline-none focus:border-[#007BA7]"
            />
          </div>

          {error ? (
            <ErrorRetryBanner message={error} onRetry={() => loadPeersAndTeams(undefined, true)} />
          ) : loading ? (
            <CardGridSkeleton count={6} />
          ) : tab === 'team_finder' ? (
            user?.role !== 'student' ? (
              <div className="glass-panel rounded-3xl p-10 text-center space-y-3">
                <h3 className="font-heading font-bold text-lg text-[#FFFFFF]">
                  Sign In to Match With Complementary Teammates
                </h3>
                <p className="text-xs text-[#B0B0B0] max-w-md mx-auto">
                  Team Finder compares your skills against other students to recommend teammates
                  with complementary strengths (like Web Dev + UI/UX for Python/AI builders).
                </p>
                <Link
                  to="/login"
                  className="inline-block px-5 py-2.5 rounded-xl btn-cerulean text-xs"
                >
                  Login to Use Team Finder
                </Link>
              </div>
            ) : teammates.length === 0 ? (
              <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#B0B0B0]">
                No complementary teammates matched your current filters yet. Add skills to your
                profile or broaden filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {teammates.map((p) => renderPeerCard(p, true))}
              </div>
            )
          ) : peers.length === 0 ? (
            <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#B0B0B0]">
              No students match your current search filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {peers.map((p) => renderPeerCard(p, false))}
            </div>
          )}
        </>
      ) : (
        /* EXISTING PEER & LOGIN ACTIVITY TAB */
        <>
          {stats && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-panel rounded-2xl p-5 space-y-1">
                <div className="text-xs text-[#B0B0B0] font-semibold flex items-center justify-between">
                  <span>New Users Logged In (24h)</span>
                  <UserCheck className="w-4 h-4 text-[#007BA7]" />
                </div>
                <div className="font-heading font-bold text-3xl text-[#FFFFFF]">
                  {stats.new_users_logged_in_today}
                </div>
                <div className="text-[11px] text-[#B0B0B0]">
                  {stats.new_users_logged_in_total} new users logged in this week
                </div>
              </div>
              <div className="glass-panel rounded-2xl p-5 space-y-1">
                <div className="text-xs text-[#B0B0B0] font-semibold flex items-center justify-between">
                  <span>Active Logins Today</span>
                  <Clock className="w-4 h-4 text-[#FF2D95]" />
                </div>
                <div className="font-heading font-bold text-3xl text-[#FFFFFF]">
                  {stats.active_logged_in_today}
                </div>
                <div className="text-[11px] text-[#B0B0B0]">
                  {stats.new_users_today} joined in last 24h
                </div>
              </div>
              <div className="glass-panel rounded-2xl p-5 space-y-1">
                <div className="text-xs text-[#B0B0B0] font-semibold flex items-center justify-between">
                  <span>Total Registered Students</span>
                  <Users className="w-4 h-4 text-[#007BA7]" />
                </div>
                <div className="font-heading font-bold text-3xl text-[#FFFFFF]">
                  {stats.total_registered_students}
                </div>
                <div className="text-[11px] text-[#B0B0B0]">
                  {stats.new_users_this_week} joined this week
                </div>
              </div>
              <div className="glass-panel rounded-2xl p-5 space-y-1">
                <div className="text-xs text-[#B0B0B0] font-semibold flex items-center justify-between">
                  <span>Total Login Sessions</span>
                  <History className="w-4 h-4 text-[#FF2D95]" />
                </div>
                <div className="font-heading font-bold text-3xl text-[#FFFFFF]">
                  {stats.total_login_sessions}
                </div>
                <div className="text-[11px] text-[#B0B0B0]">Recorded across campus accounts</div>
              </div>
            </div>
          )}

          <div className="glass-panel rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { key: 'all', label: 'All Members' },
                  { key: 'old', label: 'Old / Existing Users' },
                  { key: 'new', label: 'New Users (24h)' },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setScope(t.key as 'all' | 'old' | 'new')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                      scope === t.key
                        ? 'btn-cerulean'
                        : 'bg-white/5 text-[#B0B0B0] hover:text-[#FFFFFF] hover:bg-white/10'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'oldest' | 'recent_login')}
                className="rounded-xl bg-[#111318] border border-white/15 px-3 py-1.5 text-xs text-[#FFFFFF] outline-none focus:border-[#007BA7]"
              >
                <option value="oldest">Sort: Old / Existing Users First</option>
                <option value="recent_login">Sort: Most Recent Login</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or department..."
                className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/60 outline-none focus:border-[#007BA7]"
              />
              <input
                type="text"
                value={clubFilter}
                onChange={(e) => setClubFilter(e.target.value)}
                placeholder="Filter by club applied"
                className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/60 outline-none focus:border-[#007BA7]"
              />
              <input
                type="text"
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                placeholder="Filter by skill or interest"
                className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/60 outline-none focus:border-[#007BA7]"
              />
            </div>
          </div>

          {error ? (
            <ErrorRetryBanner message={error} onRetry={() => loadActivity(undefined, true)} />
          ) : loading ? (
            <CardGridSkeleton count={3} />
          ) : users.length === 0 ? (
            <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#B0B0B0]">
              No matching users found.
            </div>
          ) : (
            <div className="space-y-4">
              {users.map((u) => (
                <div key={u.id} className="glass-panel rounded-3xl p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-heading font-bold text-lg text-[#FFFFFF]">
                          {u.full_name}
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FF2D95] text-[#FFFFFF]">
                          {u.member_type}
                        </span>
                      </div>
                      <p className="text-xs text-[#B0B0B0] mt-1">
                        {u.department || 'Department not set'} · {u.academic_year || 'Year not set'}
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <div className="text-[#007BA7] font-bold">{u.login_count} logins</div>
                      <div className="text-[#B0B0B0]">
                        {u.last_login_at ? new Date(u.last_login_at).toLocaleString() : 'N/A'}
                      </div>
                    </div>
                  </div>
                  {u.clubs_applied.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {u.clubs_applied.map((ca) => (
                        <Link
                          key={ca.application_id}
                          to={`/clubs/${ca.club_id}`}
                          className="px-3 py-1 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-[#FFFFFF] flex items-center gap-2 hover:border-[#007BA7]"
                        >
                          <span className="font-semibold">{ca.club_name}</span>
                          <StatusBadge status={ca.status} />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Portfolio Modal */}
      {selectedPeer && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-3xl bg-[#0A0A0A] text-[#FFFFFF] border border-[#007BA7]/45 p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-heading font-bold text-xl text-[#FFFFFF]">
                  {selectedPeer.full_name}
                </h3>
                <p className="text-xs text-[#B0B0B0]">
                  {selectedPeer.department || 'Student'} · {selectedPeer.academic_year || 'Campus'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPeer(null)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-[#FF2D95] text-[#FFFFFF] transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedPeer.bio && <p className="text-sm text-[#B0B0B0]">{selectedPeer.bio}</p>}
            {selectedPeer.career_goals && (
              <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-xs text-[#FFFFFF]">
                <strong className="text-[#007BA7]">Career Goal: </strong>
                {selectedPeer.career_goals}
              </div>
            )}

            <div>
              <div className="text-xs font-semibold text-[#FF2D95] mb-2">Skills &amp; Strengths</div>
              <div className="flex flex-wrap gap-1.5">
                {selectedPeer.skills.map((s) => (
                  <span
                    key={s.skill_name}
                    className="px-2.5 py-1 rounded-lg bg-[#007BA7] text-[#FFFFFF] font-bold text-xs"
                  >
                    {s.skill_name} ({s.proficiency})
                  </span>
                ))}
                {selectedPeer.non_technical_skills.map((ns) => (
                  <span
                    key={ns}
                    className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-[#FFFFFF] text-xs"
                  >
                    {ns}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-semibold text-[#007BA7] mb-2">Projects &amp; Portfolio</div>
              {selectedPeer.projects.length === 0 ? (
                <p className="text-xs text-[#B0B0B0]">
                  No public projects shared (respecting student privacy settings).
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedPeer.projects.map((proj, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-white/[0.04] border border-white/10 p-3 text-xs space-y-1"
                    >
                      <div className="font-semibold text-[#FFFFFF] flex items-center justify-between">
                        <span>{proj.title}</span>
                        {proj.link && (
                          <a
                            href={proj.link}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#007BA7] inline-flex items-center gap-1 hover:underline"
                          >
                            Link <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                      <p className="text-[#B0B0B0]">{proj.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-3 text-xs pt-2 border-t border-white/10">
              {selectedPeer.github_url && (
                <a
                  href={selectedPeer.github_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#007BA7] hover:underline inline-flex items-center gap-1"
                >
                  GitHub <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {selectedPeer.portfolio_url && (
                <a
                  href={selectedPeer.portfolio_url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#FF2D95] underline inline-flex items-center gap-1"
                >
                  Portfolio <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {selectedPeer.email && (
                <a
                  href={`mailto:${selectedPeer.email}`}
                  className="text-[#007BA7] hover:underline"
                >
                  {selectedPeer.email}
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (standalone) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] text-[#FFFFFF]">
        <Navbar />
        <header className="hero-jet-gradient border-b border-white/10 pt-32 pb-12 px-4 sm:px-6 lg:px-10">
          <div className="max-w-7xl mx-auto">
            <span className="text-xs uppercase tracking-widest text-[#FF2D95] font-semibold">
              Student Networking &amp; Team Finder
            </span>
            <h1 className="font-heading font-extrabold text-3xl sm:text-4xl mt-1">
              Campus <span className="text-[#007BA7]">Community</span> &amp; Teammates
            </h1>
            <p className="text-sm text-[#B0B0B0] mt-1.5 max-w-2xl">
              Discover students across departments, view portfolios, and match with teammates
              who have complementary skills.
            </p>
          </div>
        </header>
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-6">
          {content}
        </main>
      </div>
    );
  }

  return (
    <DashboardLayout
      title="Student Community & Team Finder"
      subtitle="Discover peers, match with complementary project teammates, and inspect campus activity"
    >
      {content}
    </DashboardLayout>
  );
}
