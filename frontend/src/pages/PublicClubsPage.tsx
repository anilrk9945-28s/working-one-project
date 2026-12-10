import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Filter,
  Mail,
  RotateCcw,
  Search,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import { CardGridSkeleton, ErrorRetryBanner, getClubImage } from '../components/Skeletons';
import { useAuth } from '../context/AuthContext';
import { cachedGet, getErrorMessage, isCancelError } from '../services/api';
import { Club } from '../types';

const CATEGORIES = [
  'Coding',
  'AI/ML',
  'Data Science',
  'Robotics',
  'Dance',
  'Music',
  'Drama',
  'Photography',
  'Sports',
  'Entrepreneurship',
  'Literature',
  'Debate',
];

const SORT_OPTIONS = [
  { value: 'popular', label: 'Most Popular' },
  { value: 'recent', label: 'Recently Added' },
  { value: 'beginner_friendly', label: 'Beginner-Friendly' },
  { value: 'relevant', label: 'Most Relevant to My Skills' },
  { value: 'name', label: 'Alphabetical (A–Z)' },
];

export default function PublicClubsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const [clubs, setClubs] = useState<Array<Club & { applications_count?: number; match_percentage?: number }>>([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [skill, setSkill] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('');
  const [beginnerOnly, setBeginnerOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [sortBy, setSortBy] = useState('popular');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 280);
    return () => window.clearTimeout(t);
  }, [search]);

  const fetchClubs = useCallback(
    async (signal?: AbortSignal, force = false) => {
      setLoading(true);
      setError(null);
      try {
        const params: Record<string, string | number> = {
          sort: sortBy,
          page,
          per_page: 12,
        };
        if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
        if (category) params.category = category;
        if (skill.trim()) params.skill = skill.trim();
        if (department.trim()) params.department = department.trim();
        if (academicYear) params.academic_year = academicYear;
        if (experienceLevel) params.experience_level = experienceLevel;
        if (beginnerOnly) params.beginner_friendly = 'true';
        if (openOnly) params.available_positions = 'true';

        const data = await cachedGet<{
          clubs: Array<Club & { applications_count?: number; match_percentage?: number }>;
          pagination: { page: number; pages: number; total: number };
        }>('/clubs', { params, ttlMs: 30_000, signal, force });

        setClubs(data.clubs);
        setPagination(data.pagination);
      } catch (err) {
        if (!isCancelError(err)) {
          setError(getErrorMessage(err, 'Could not load campus clubs.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [
      debouncedSearch,
      category,
      skill,
      department,
      academicYear,
      experienceLevel,
      beginnerOnly,
      openOnly,
      sortBy,
      page,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchClubs(controller.signal);
    return () => controller.abort();
  }, [fetchClubs]);

  const resetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setCategory('');
    setSkill('');
    setDepartment('');
    setAcademicYear('');
    setExperienceLevel('');
    setBeginnerOnly(false);
    setOpenOnly(false);
    setSortBy('popular');
    setPage(1);
    setSearchParams({});
  };

  const hasFilters = Boolean(
    search.trim() ||
      category ||
      skill.trim() ||
      department.trim() ||
      academicYear ||
      experienceLevel ||
      beginnerOnly ||
      openOnly
  );

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#FFFFFF]">
      <Navbar />

      {/* Hero Banner */}
      <div className="hero-jet-gradient border-b border-white/10 pt-32 pb-12 px-4 sm:px-6 lg:px-10">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF2D95]/15 border border-[#FF2D95]/40 text-[#FF2D95] text-xs font-bold">
              Club Discovery Dashboard
            </span>
            <h1 className="font-heading font-extrabold text-3xl sm:text-4xl mt-2 text-[#FFFFFF]">
              Explore Campus <span className="text-[#007BA7]">Clubs</span>
            </h1>
            <p className="text-sm text-[#B0B0B0] mt-1 max-w-2xl">
              Browse student-led clubs by category, required skills, eligibility, beginner
              friendliness, and open roles.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-[#B0B0B0] absolute left-3.5 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search clubs, skills, or activities..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.06] text-[#FFFFFF] placeholder:text-[#B0B0B0]/60 border border-white/15 text-sm focus:outline-none focus:border-[#007BA7]"
              />
            </div>
            <Link
              to={user?.role === 'student' ? '/student/recommendations' : '/recommendations'}
              className="px-4 py-2.5 rounded-xl btn-cerulean text-xs inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#FF2D95]" />
              <span>AI Club Match</span>
            </Link>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-7">
        {/* Filter Bar */}
        <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#FFFFFF]">
              <Filter className="w-3.5 h-3.5 text-[#007BA7]" />
              <span>Filters &amp; Sorting</span>
              {!loading && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#FF2D95]/15 border border-[#FF2D95]/40 text-[#FF2D95] text-[11px] font-bold">
                  {pagination.total} club{pagination.total === 1 ? '' : 's'}
                </span>
              )}
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-[#007BA7] hover:text-[#FF2D95] inline-flex items-center gap-1 transition"
              >
                <RotateCcw className="w-3 h-3" /> Clear all filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="rounded-xl bg-[#111318] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] font-medium focus:border-[#007BA7] outline-none"
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={skill}
              onChange={(e) => {
                setSkill(e.target.value);
                setPage(1);
              }}
              placeholder="Required skill (e.g. Python)"
              className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/60 focus:border-[#007BA7] outline-none"
            />

            <input
              type="text"
              value={department}
              onChange={(e) => {
                setDepartment(e.target.value);
                setPage(1);
              }}
              placeholder="Department (e.g. CSE)"
              className="rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/60 focus:border-[#007BA7] outline-none"
            />

            <select
              value={academicYear}
              onChange={(e) => {
                setAcademicYear(e.target.value);
                setPage(1);
              }}
              className="rounded-xl bg-[#111318] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] font-medium focus:border-[#007BA7] outline-none"
            >
              <option value="">All Academic Years</option>
              {['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              value={experienceLevel}
              onChange={(e) => {
                setExperienceLevel(e.target.value);
                setPage(1);
              }}
              className="rounded-xl bg-[#111318] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] font-medium focus:border-[#007BA7] outline-none"
            >
              <option value="">Any Experience Level</option>
              {['Beginner', 'Intermediate', 'Advanced', 'All'].map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="rounded-xl bg-[#111318] border border-[#007BA7]/60 px-3 py-2.5 text-xs text-[#007BA7] font-bold outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value}
                  disabled={opt.value === 'relevant' && user?.role !== 'student'}
                >
                  Sort: {opt.label}
                  {opt.value === 'relevant' && user?.role !== 'student' ? ' (Login)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-medium text-[#B0B0B0]">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={beginnerOnly}
                onChange={(e) => {
                  setBeginnerOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-[#007BA7] w-3.5 h-3.5"
              />
              <span>Beginner-friendly only</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => {
                  setOpenOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-[#FF2D95] w-3.5 h-3.5"
              />
              <span>Open positions available</span>
            </label>
          </div>
        </div>

        {/* Results */}
        {error ? (
          <ErrorRetryBanner message={error} onRetry={() => fetchClubs(undefined, true)} />
        ) : loading ? (
          <CardGridSkeleton count={6} />
        ) : clubs.length === 0 ? (
          <div className="glass-panel rounded-3xl p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#007BA7]/15 border border-[#007BA7]/40 text-[#007BA7] flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-heading font-bold text-lg text-[#FFFFFF]">
                No Matching Clubs Found
              </h3>
              <p className="text-xs sm:text-sm text-[#B0B0B0] max-w-md mx-auto">
                No campus clubs match your current search or filter combination. Try broadening
                department, skill, or category filters.
              </p>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="px-5 py-2.5 rounded-xl btn-cerulean text-xs inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Show All Campus Clubs
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {clubs.map((club) => (
                <article
                  key={club.id}
                  className="glass-panel glass-card-hover rounded-3xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-44 overflow-hidden">
                      <img
                        src={getClubImage(club)}
                        alt={club.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-transparent to-transparent" />
                      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#007BA7] text-[#FFFFFF] text-[11px] font-bold shadow-blueGlow">
                          {club.category}
                        </span>
                        {club.is_beginner_friendly && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#0A0A0A]/85 text-[#FFFFFF] border border-[#007BA7]/40 text-[11px] font-semibold">
                            Beginner Friendly
                          </span>
                        )}
                      </div>
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        {typeof club.match_percentage === 'number' && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#FF2D95] text-[#FFFFFF] font-extrabold text-xs shadow-roseGlow">
                            {club.match_percentage}% Match
                          </span>
                        )}
                        <StatusBadge status={club.status} />
                      </div>
                    </div>

                    <div className="p-5 space-y-3">
                      <h2 className="font-heading font-extrabold text-xl text-[#FFFFFF] leading-snug">
                        {club.name}
                      </h2>
                      <p className="text-xs sm:text-sm text-[#B0B0B0] line-clamp-3 leading-relaxed">
                        {club.description}
                      </p>

                      {/* Skills & Interests */}
                      <div className="flex flex-wrap gap-1.5">
                        {(club.skills_required || []).slice(0, 4).map((req) => (
                          <span
                            key={req.id}
                            className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[11px] font-semibold text-[#FFFFFF]"
                          >
                            {req.skill_name}
                          </span>
                        ))}
                      </div>

                      {/* Eligibility & Coordinator */}
                      <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1.5 text-[11px] text-[#B0B0B0]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#B0B0B0]">Eligibility:</span>
                          <span className="truncate font-semibold text-[#FFFFFF]">
                            {(club.department_eligibility || ['All']).join(', ')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#B0B0B0] flex items-center gap-1">
                            <Users className="w-3 h-3 text-[#007BA7]" /> Open Positions:
                          </span>
                          <span className="font-bold text-[#FFFFFF]">
                            {club.open_positions_count} role{club.open_positions_count === 1 ? '' : 's'}
                          </span>
                        </div>
                        {(club.club_head_name || club.club_head_email) && (
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                            <span className="text-[#B0B0B0] flex items-center gap-1">
                              <UserCheck className="w-3 h-3 text-[#FF2D95]" /> Coordinator:
                            </span>
                            <span className="truncate font-medium text-[#FFFFFF]">
                              {club.club_head_name || club.club_head_email}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-2 flex items-center gap-2.5">
                    <Link
                      to={`/clubs/${club.id}`}
                      className="flex-1 py-2.5 px-3 rounded-xl btn-cerulean text-xs text-center inline-flex items-center justify-center gap-1.5"
                    >
                      <span>Join Club</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                      to={`/clubs/${club.id}`}
                      className="py-2.5 px-3.5 rounded-xl btn-dark text-xs transition"
                    >
                      View Details
                    </Link>
                    {club.club_head_email && (
                      <a
                        href={`mailto:${club.club_head_email}`}
                        title={`Email coordinator: ${club.club_head_email}`}
                        className="p-2.5 rounded-xl border border-white/15 text-[#FFFFFF] hover:border-[#FF2D95] hover:text-[#FF2D95] transition"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {pagination.pages > 1 && (
              <div className="flex items-center justify-center gap-3 pt-4">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3.5 py-2 rounded-xl btn-dark text-xs inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <span className="text-xs font-semibold text-[#B0B0B0]">
                  Page {pagination.page} of {pagination.pages}
                </span>
                <button
                  type="button"
                  disabled={page >= pagination.pages}
                  onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                  className="px-3.5 py-2 rounded-xl btn-dark text-xs inline-flex items-center gap-1 disabled:opacity-40"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
