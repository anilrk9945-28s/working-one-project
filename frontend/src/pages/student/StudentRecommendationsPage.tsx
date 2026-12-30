import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  History,
  Info,
  Loader2,
  Plus,
  Sparkles,
  Star,
  Target,
  Users,
  X,
} from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import Navbar from '../../components/Navbar';
import { CardGridSkeleton, ErrorRetryBanner, getClubImage } from '../../components/Skeletons';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api, { cachedGet, getErrorMessage, isCancelError } from '../../services/api';
import { RecommendationHistoryItem, RecommendationItem, StudentProfile } from '../../types';

const PRESET_TECH_SKILLS = [
  'Python',
  'Machine Learning',
  'Artificial Intelligence',
  'Data Analysis',
  'React',
  'JavaScript',
  'SQL',
  'Robotics',
  'Arduino & Embedded',
  'UI/UX Design',
  'Photography',
];

const PRESET_NON_TECH_SKILLS = [
  'Choreography',
  'Dancing',
  'Vocal Music',
  'Public Speaking',
  'Team Coordination',
  'Event Management',
  'Leadership',
  'Creative Writing',
  'Product Strategy',
];

const PRESET_INTERESTS = [
  'Dance',
  'Dancing',
  'Music',
  'Singing',
  'Photography',
  'Sports',
  'Cricket',
  'Coding',
  'Artificial Intelligence',
  'Machine Learning',
  'Data Science',
  'Robotics',
  'Web Development',
  'Entrepreneurship',
];

const PRESET_ACTIVITIES = [
  'Weekly Code Jams',
  'ML Model Workshops',
  'Hackathons',
  'Hardware Lab Builds',
  'Pitch Nights',
  'Intra-College Leagues',
  'Stage Showcases',
  'Photo Walks',
];

const DEPARTMENTS = [
  'CSE',
  'AI & Data Science',
  'ECE',
  'EEE',
  'Mechanical',
  'Civil',
  'IT',
  'Architecture',
  'Design & Media',
  'Fine & Performing Arts',
  'Business & Management',
];

const YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'];

function TagInputGroup({
  label,
  values,
  onChange,
  presets,
  placeholder,
}: {
  label: string;
  values: string[];
  onChange: (next: string[]) => void;
  presets: string[];
  placeholder: string;
}) {
  const [draft, setDraft] = useState('');

  const addTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (!values.some((v) => v.toLowerCase() === clean.toLowerCase())) {
      onChange([...values, clean]);
    }
    setDraft('');
  };

  const togglePreset = (p: string) => {
    const exists = values.some((v) => v.toLowerCase() === p.toLowerCase());
    if (exists) {
      onChange(values.filter((v) => v.toLowerCase() !== p.toLowerCase()));
    } else {
      onChange([...values, p]);
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-bold text-[#FFFFFF]">{label}</label>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag(draft);
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/50 focus:border-[#007BA7] outline-none"
        />
        <button
          type="button"
          onClick={() => addTag(draft)}
          className="px-3 py-2 rounded-xl btn-cerulean text-xs font-semibold inline-flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {values.map((v) => (
            <span
              key={v}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#007BA7]/20 border border-[#007BA7]/45 text-[#FFFFFF] text-[11px] font-semibold"
            >
              {v}
              <button
                type="button"
                onClick={() => onChange(values.filter((x) => x !== v))}
                className="text-[#B0B0B0] hover:text-[#FF2D95]"
                aria-label={`Remove ${v}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5 pt-0.5">
        {presets.map((p) => {
          const active = values.some((v) => v.toLowerCase() === p.toLowerCase());
          return (
            <button
              key={p}
              type="button"
              onClick={() => togglePreset(p)}
              className={`px-2.5 py-0.5 rounded-md text-[10px] font-semibold border transition ${
                active
                  ? 'bg-[#FF2D95] border-[#FF2D95] text-[#FFFFFF]'
                  : 'bg-white/[0.04] border-white/15 text-[#B0B0B0] hover:border-[#007BA7] hover:text-[#FFFFFF]'
              }`}
            >
              {active ? '✓ ' : '+ '}
              {p}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function StudentRecommendationsPage({
  standalone = false,
}: {
  standalone?: boolean;
}) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [studentName, setStudentName] = useState(user?.full_name || '');
  const [techSkills, setTechSkills] = useState<string[]>([]);
  const [nonTechSkills, setNonTechSkills] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [hobbies, setHobbies] = useState<string[]>([]);
  const [department, setDepartment] = useState('CSE');
  const [academicYear, setAcademicYear] = useState('2nd Year');
  const [experienceLevel, setExperienceLevel] = useState('Beginner');
  const [careerGoals, setCareerGoals] = useState('');
  const [preferredActivities, setPreferredActivities] = useState<string[]>([]);
  const [weeklyHours, setWeeklyHours] = useState(4);

  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [history, setHistory] = useState<RecommendationHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [matching, setMatching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ratedClubId, setRatedClubId] = useState<number | null>(null);

  const runMatcher = useCallback(
    async (
      payload: {
        technical_skills: string[];
        non_technical_skills: string[];
        interests: string[];
        hobbies: string[];
        department: string;
        academic_year: string;
        experience_level: string;
        career_goals: string;
        preferred_activities: string[];
        weekly_availability_hours: number;
        save_history: boolean;
      },
      signal?: AbortSignal
    ) => {
      setMatching(true);
      setError(null);
      try {
        const res = await api.post<{
          recommendations: RecommendationItem[];
          saved_to_history?: boolean;
        }>('/recommendations/match', payload, { signal });
        setRecs(res.data.recommendations);
        if (res.data.saved_to_history) {
          const histData = await cachedGet<{ history: RecommendationHistoryItem[] }>(
            '/recommendations/history',
            { ttlMs: 0, force: true, signal }
          );
          setHistory(histData.history);
        }
      } catch (err) {
        if (!isCancelError(err)) {
          setError(getErrorMessage(err, 'Failed to compute club recommendations.'));
        }
      } finally {
        setMatching(false);
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();

    async function init() {
      setLoading(true);
      if (user?.role === 'student') {
        try {
          const [profRes, recRes, histRes] = await Promise.all([
            cachedGet<{ profile: StudentProfile }>('/students/profile', {
              ttlMs: 30_000,
              signal: controller.signal,
            }),
            cachedGet<{ recommendations: RecommendationItem[] }>('/recommendations', {
              ttlMs: 25_000,
              signal: controller.signal,
            }),
            cachedGet<{ history: RecommendationHistoryItem[] }>('/recommendations/history', {
              ttlMs: 20_000,
              signal: controller.signal,
            }),
          ]);

          const p = profRes.profile;
          if (p.full_name) setStudentName(p.full_name);
          if (p.skills && p.skills.length > 0) {
            setTechSkills(p.skills.map((s) => s.skill_name));
          }
          if (p.non_technical_skills && p.non_technical_skills.length > 0) {
            setNonTechSkills(p.non_technical_skills);
          }
          if (p.interests && p.interests.length > 0) {
            setInterests(p.interests);
          }
          if (p.hobbies && p.hobbies.length > 0) {
            setHobbies(p.hobbies);
          }
          if (p.department) setDepartment(p.department);
          if (p.academic_year) setAcademicYear(p.academic_year);
          if (p.experience_level) setExperienceLevel(p.experience_level);
          if (p.career_goals) setCareerGoals(p.career_goals);
          if (p.preferred_activities && p.preferred_activities.length > 0) {
            setPreferredActivities(p.preferred_activities);
          }
          if (p.weekly_availability_hours) setWeeklyHours(p.weekly_availability_hours);

          setRecs(recRes.recommendations);
          setHistory(histRes.history);
          setLoading(false);
        } catch (err) {
          if (!isCancelError(err)) {
            setError(getErrorMessage(err));
            setLoading(false);
          }
        }
      } else {
        await runMatcher(
          {
            technical_skills: techSkills,
            non_technical_skills: nonTechSkills,
            interests,
            hobbies,
            department,
            academic_year: academicYear,
            experience_level: experienceLevel,
            career_goals: careerGoals,
            preferred_activities: preferredActivities,
            weekly_availability_hours: weeklyHours,
            save_history: false,
          },
          controller.signal
        );
      }
    }

    init();
    return () => controller.abort();
  }, [user?.id, user?.role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runMatcher({
      technical_skills: techSkills,
      non_technical_skills: nonTechSkills,
      interests,
      hobbies,
      department,
      academic_year: academicYear,
      experience_level: experienceLevel,
      career_goals: careerGoals,
      preferred_activities: preferredActivities,
      weekly_availability_hours: weeklyHours,
      save_history: user?.role === 'student',
    });
    showToast(
      user?.role === 'student'
        ? 'Recommendations updated and saved to your history!'
        : 'Club recommendations calculated from your profile!',
      'success'
    );
  };

  const submitRating = async (clubId: number, rating: number) => {
    try {
      await api.post('/recommendations/feedback', {
        club_id: clubId,
        rating,
        is_helpful: rating >= 3,
      });
      setRatedClubId(clubId);
      showToast('Thanks for rating this recommendation!', 'success');
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const content = (
    <div className="space-y-8">
      {/* Transparent Method Banner */}
      <div className="glass-panel rounded-2xl p-4 border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 text-[#FFFFFF]">
          <Info className="w-4 h-4 text-[#007BA7] shrink-0" />
          <span>
            <strong>Transparent Profile Scoring:</strong> Match percentages are deterministically
            calculated from your real profile across Skills (40%), Interests &amp; Goals (25%),
            Experience (15%), Participation &amp; Activities (10%), and Availability (10%).
          </span>
        </div>
        {!user && (
          <Link to="/register" className="px-3 py-1.5 rounded-lg btn-cerulean text-xs shrink-0">
            Create account to save history →
          </Link>
        )}
      </div>

      {/* Interactive Student Profile Matcher Form */}
      <form onSubmit={handleSubmit} className="glass-panel rounded-3xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-heading font-bold text-xl text-[#FFFFFF] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#FF2D95]" />
              <span>AI-Style Club Match Profiler</span>
            </h2>
            <p className="text-xs text-[#B0B0B0] mt-0.5">
              Customize your skills, interests, hobbies, goals, and preferred activities to find
              your best-fit clubs.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setTechSkills([]);
                setNonTechSkills([]);
                setInterests([]);
                setHobbies([]);
                setPreferredActivities([]);
                setCareerGoals('');
              }}
              className="px-3.5 py-2.5 rounded-xl btn-dark text-xs font-semibold"
            >
              Clear All
            </button>
            <button
              type="submit"
              disabled={matching}
              className="px-5 py-2.5 rounded-xl btn-cerulean text-xs inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {matching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{matching ? 'Calculating Matches...' : 'Find Matching Clubs'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <TagInputGroup
            label="Technical Skills"
            values={techSkills}
            onChange={setTechSkills}
            presets={PRESET_TECH_SKILLS}
            placeholder="e.g. Python, React, Robotics..."
          />
          <TagInputGroup
            label="Non-Technical Skills"
            values={nonTechSkills}
            onChange={setNonTechSkills}
            presets={PRESET_NON_TECH_SKILLS}
            placeholder="e.g. Public Speaking, Leadership..."
          />
          <TagInputGroup
            label="Personal Interests"
            values={interests}
            onChange={setInterests}
            presets={PRESET_INTERESTS}
            placeholder="e.g. Artificial Intelligence, Dance, Sports..."
          />
          <TagInputGroup
            label="Preferred Activities & Hobbies"
            values={[...new Set([...preferredActivities, ...hobbies])]}
            onChange={(vals) => {
              setPreferredActivities(vals);
              setHobbies(vals);
            }}
            presets={PRESET_ACTIVITIES}
            placeholder="e.g. Hackathons, Photo Walks, Workshops..."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#FFFFFF] mb-1.5">Name</label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              placeholder="Your full name"
              className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] placeholder:text-[#B0B0B0]/50 outline-none focus:border-[#007BA7]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#FFFFFF] mb-1.5">Department</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-xl bg-[#111318] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] outline-none focus:border-[#007BA7]"
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#FFFFFF] mb-1.5">
              Academic Year
            </label>
            <select
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full rounded-xl bg-[#111318] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] outline-none focus:border-[#007BA7]"
            >
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#FFFFFF] mb-1.5">
              Experience Level
            </label>
            <select
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              className="w-full rounded-xl bg-[#111318] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] outline-none focus:border-[#007BA7]"
            >
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#FFFFFF] mb-1.5">
              Weekly Availability (hrs)
            </label>
            <input
              type="number"
              min={1}
              max={40}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(Number(e.target.value) || 1)}
              className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3 py-2.5 text-xs text-[#FFFFFF] outline-none focus:border-[#007BA7]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#FFFFFF] mb-1.5">Career Goals</label>
          <input
            type="text"
            value={careerGoals}
            onChange={(e) => setCareerGoals(e.target.value)}
            placeholder="e.g. Become a Machine Learning Engineer, build robotics hardware, lead campus design..."
            className="w-full rounded-xl bg-white/[0.04] border border-white/15 px-3.5 py-2.5 text-xs sm:text-sm text-[#FFFFFF] placeholder:text-[#B0B0B0]/50 outline-none focus:border-[#007BA7]"
          />
        </div>
      </form>

      {/* Recommendations Results */}
      {error ? (
        <ErrorRetryBanner message={error} onRetry={() => handleSubmit({ preventDefault: () => {} } as React.FormEvent)} />
      ) : loading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-bold text-2xl text-[#FFFFFF]">
              Recommended Clubs ({recs.length})
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {recs.map((rec) => {
              const highMatch = rec.match_percentage >= 80;

              return (
                <article
                  key={rec.club_id}
                  className="glass-panel glass-card-hover rounded-3xl overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-40 overflow-hidden">
                      <img
                        src={getClubImage(rec.club)}
                        alt={rec.club.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/45 to-transparent" />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#007BA7] text-[11px] font-bold text-[#FFFFFF]">
                          {rec.club.category}
                        </span>
                        {rec.club.is_beginner_friendly && (
                          <span className="px-2.5 py-1 rounded-lg bg-[#0A0A0A]/85 border border-white/20 text-[11px] font-semibold text-[#FFFFFF]">
                            Beginner Friendly
                          </span>
                        )}
                      </div>
                      <div className="absolute top-3 right-3">
                        <div
                          className={`px-3.5 py-1.5 rounded-xl font-heading font-extrabold text-base shadow-lg ${
                            highMatch
                              ? 'bg-[#FF2D95] text-[#FFFFFF] shadow-roseGlow'
                              : 'bg-[#0A0A0A]/90 border border-[#007BA7] text-[#007BA7]'
                          }`}
                        >
                          {rec.match_percentage}% Match
                        </div>
                      </div>
                    </div>

                    <div className="p-6 space-y-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-heading font-bold text-xl text-[#FFFFFF]">
                            {rec.club.name}
                          </h3>
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold ${
                              rec.is_eligible
                                ? 'bg-[#007BA7]/20 text-[#FFFFFF] border border-[#007BA7]/50'
                                : 'bg-[#FF2D95]/15 text-[#FF2D95] border border-[#FF2D95]/40'
                            }`}
                          >
                            {rec.is_eligible ? 'Eligible' : 'Restricted'}
                          </span>
                        </div>
                        <p className="text-xs text-[#B0B0B0] mt-1 line-clamp-2">
                          {rec.club.description}
                        </p>
                      </div>

                      {/* Explanation */}
                      <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 text-xs text-[#FFFFFF] leading-relaxed">
                        <span className="text-[#FF2D95] font-bold">Why recommended: </span>
                        {rec.explanation}
                      </div>

                      {/* Score Breakdown */}
                      <div className="grid grid-cols-5 gap-1.5 text-center text-[10px]">
                        <div className="rounded-lg bg-white/[0.03] border border-white/10 p-2">
                          <div className="text-[#B0B0B0]">Skills</div>
                          <div className="font-bold text-[#FFFFFF]">{rec.breakdown.skill_score}/40</div>
                        </div>
                        <div className="rounded-lg bg-white/[0.03] border border-white/10 p-2">
                          <div className="text-[#B0B0B0]">Interest</div>
                          <div className="font-bold text-[#FFFFFF]">{rec.breakdown.interest_score}/25</div>
                        </div>
                        <div className="rounded-lg bg-white/[0.03] border border-white/10 p-2">
                          <div className="text-[#B0B0B0]">Exp</div>
                          <div className="font-bold text-[#FFFFFF]">{rec.breakdown.experience_score}/15</div>
                        </div>
                        <div className="rounded-lg bg-white/[0.03] border border-white/10 p-2">
                          <div className="text-[#B0B0B0]">Activity</div>
                          <div className="font-bold text-[#FFFFFF]">{rec.breakdown.participation_score}/10</div>
                        </div>
                        <div className="rounded-lg bg-white/[0.03] border border-white/10 p-2">
                          <div className="text-[#B0B0B0]">Time</div>
                          <div className="font-bold text-[#FFFFFF]">{rec.breakdown.availability_score}/10</div>
                        </div>
                      </div>

                      {/* Matching & Skills to Develop */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <div className="text-[11px] font-semibold text-[#B0B0B0] mb-1.5">
                            Matching Skills
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {rec.matching_skills.length === 0 ? (
                              <span className="text-[#B0B0B0]/70">Interest / beginner fit</span>
                            ) : (
                              rec.matching_skills.map((s) => (
                                <span
                                  key={s.skill_id}
                                  className="px-2 py-0.5 rounded bg-[#007BA7]/20 border border-[#007BA7]/45 text-[#FFFFFF] font-semibold inline-flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3 h-3 text-[#007BA7]" /> {s.skill_name}
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-[#B0B0B0] mb-1.5">
                            Skills You Can Develop
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {rec.missing_skills.length === 0 ? (
                              <span className="text-[#FFFFFF] font-semibold">Ready for all core skills</span>
                            ) : (
                              rec.missing_skills.map((m) => (
                                <span
                                  key={m.skill_id}
                                  className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/10 text-[#B0B0B0] font-medium inline-flex items-center gap-1"
                                >
                                  <Target className="w-3 h-3 text-[#FF2D95]" /> {m.skill_name}
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Available Positions */}
                      {rec.club.positions && rec.club.positions.length > 0 && (
                        <div className="text-xs space-y-1">
                          <div className="text-[11px] font-semibold text-[#B0B0B0] flex items-center gap-1">
                            <Briefcase className="w-3 h-3 text-[#007BA7]" /> Available Positions:
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {rec.club.positions
                              .filter((p) => p.status === 'Open')
                              .map((pos) => (
                                <span
                                  key={pos.id}
                                  className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/15 text-[11px] text-[#FFFFFF] font-medium"
                                >
                                  {pos.title} ({pos.remaining_slots} left)
                                </span>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-6 pb-5 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                    {user?.role === 'student' ? (
                      ratedClubId === rec.club_id ? (
                        <span className="text-xs text-[#007BA7] font-bold">
                          Rating saved!
                        </span>
                      ) : (
                        <div className="flex items-center gap-1 text-xs text-[#B0B0B0]">
                          <span>Rate match:</span>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => submitRating(rec.club_id, star)}
                              className="p-0.5 text-[#B0B0B0] hover:text-[#FF2D95] transition"
                              title={`Rate ${star} stars`}
                            >
                              <Star className="w-3.5 h-3.5" />
                            </button>
                          ))}
                        </div>
                      )
                    ) : (
                      <span className="text-[11px] text-[#B0B0B0] font-medium flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#007BA7]" />
                        {rec.club.open_positions_count} open roles
                      </span>
                    )}

                    <div className="flex items-center gap-2">
                      <Link
                        to={`/clubs/${rec.club_id}`}
                        className="px-3.5 py-2 rounded-xl btn-dark text-xs"
                      >
                        View Details
                      </Link>
                      <Link
                        to={`/clubs/${rec.club_id}`}
                        className="px-4 py-2 rounded-xl btn-cerulean text-xs inline-flex items-center gap-1.5"
                      >
                        <span>Apply Now</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Saved Recommendation History */}
      {user?.role === 'student' && history.length > 0 && (
        <section className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="font-heading font-bold text-lg text-[#FFFFFF] flex items-center gap-2">
            <History className="w-5 h-5 text-[#007BA7]" /> Saved Recommendation History
          </h2>
          <div className="space-y-3">
            {history.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs text-[#B0B0B0]">
                    Matched on {new Date(item.created_at).toLocaleString()}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {item.top_recommendations.slice(0, 3).map((top) => (
                      <Link
                        key={`${item.id}-${top.club_id}`}
                        to={`/clubs/${top.club_id}`}
                        className="px-2.5 py-1 rounded-lg bg-[#007BA7]/15 border border-[#007BA7]/40 text-xs text-[#FFFFFF] hover:border-[#FF2D95] transition"
                      >
                        {top.club_name} · <strong className="text-[#FF2D95]">{top.match_percentage}%</strong>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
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
              AI-Powered Club Discovery
            </span>
            <h1 className="font-heading font-extrabold text-3xl sm:text-4xl mt-1 text-[#FFFFFF]">
              Find Your Best-Fit <span className="text-gradient-brand">Campus Clubs</span>
            </h1>
            <p className="text-sm text-[#B0B0B0] mt-1.5 max-w-2xl">
              Discover clubs matched to your technical skills, non-technical strengths, hobbies, and career goals.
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
      title="AI Club Recommendations"
      subtitle="Transparent match scoring across your skills, interests, hobbies, experience, and career goals"
    >
      {content}
    </DashboardLayout>
  );
}
