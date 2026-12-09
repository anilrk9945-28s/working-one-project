import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import { useAuth } from '../../context/AuthContext';
import api, { getErrorMessage } from '../../services/api';
import { AvailabilitySlot, ProjectItem, StudentProfile } from '../../types';

const CATEGORY_OPTIONS = [
  'Architecture & Stage Design',
  'Crafts & Design',
  'Coding',
  'AI/ML',
  'Robotics',
  'Dance',
  'Music',
  'Drama',
  'Photography',
  'Sports',
  'Entrepreneurship',
  'Literature',
];

const TECH_OR_STUDY_CATEGORIES = new Set([
  'Coding',
  'AI/ML',
  'Robotics',
  'Entrepreneurship',
  'Literature',
]);

const TECH_OR_STUDY_KEYWORDS = [
  'coding',
  'code',
  'programming',
  'software',
  'developer',
  'web',
  'app',
  'python',
  'java',
  'javascript',
  'typescript',
  'react',
  'sql',
  'ai',
  'ml',
  'machine learning',
  'deep learning',
  'data',
  'robotics',
  'arduino',
  'study',
  'research',
  'academic',
  'hackathon',
  'tech',
  'engineering',
  'science',
  'literature',
  'debate',
  'open source',
];

function needsGithubField(preferredCategories: string[], interestsText: string): boolean {
  if (preferredCategories.some((c) => TECH_OR_STUDY_CATEGORIES.has(c))) {
    return true;
  }
  const normalized = interestsText.toLowerCase();
  return TECH_OR_STUDY_KEYWORDS.some((kw) => normalized.includes(kw));
}

export default function StudentProfilePage() {
  const { refreshUser } = useAuth();
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    college: '',
    department: '',
    academic_year: '',
    bio: '',
    previous_experience: '',
    github_url: '',
    portfolio_url: '',
    weekly_availability_hours: 4,
    interestsText: '',
    nonTechSkillsText: '',
    hobbiesText: '',
    preferredActivitiesText: '',
    career_goals: '',
    experience_level: 'Beginner',
    preferred_categories: [] as string[],
  });
  const [privacy, setPrivacy] = useState({
    show_email: false,
    show_phone: false,
    show_projects: true,
    show_skills: true,
    open_to_teams: true,
  });
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [completion, setCompletion] = useState(0);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get<{ profile: StudentProfile }>('/students/profile').then((res) => {
      const p = res.data.profile;
      setForm({
        full_name: p.full_name || '',
        phone: p.phone || '',
        college: p.college || '',
        department: p.department || '',
        academic_year: p.academic_year || '',
        bio: p.bio || '',
        previous_experience: p.previous_experience || '',
        github_url: p.github_url || '',
        portfolio_url: p.portfolio_url || '',
        weekly_availability_hours: p.weekly_availability_hours || 0,
        interestsText: (p.interests || []).join(', '),
        nonTechSkillsText: (p.non_technical_skills || []).join(', '),
        hobbiesText: (p.hobbies || []).join(', '),
        preferredActivitiesText: (p.preferred_activities || []).join(', '),
        career_goals: p.career_goals || '',
        experience_level: p.experience_level || 'Beginner',
        preferred_categories: p.preferred_categories || [],
      });
      if (p.privacy_settings) {
        setPrivacy(p.privacy_settings);
      }
      setProjects(p.projects || []);
      setSlots(p.availability_slots || []);
      setCompletion(p.completion_percentage);
    });
  }, []);

  const showGithubField = needsGithubField(form.preferred_categories, form.interestsText);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setSaving(true);
    try {
      const interests = form.interestsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const non_technical_skills = form.nonTechSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const hobbies = form.hobbiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const preferred_activities = form.preferredActivitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.put<{
        profile: StudentProfile;
        opportunities_email_sent?: boolean;
        matched_opportunities_count?: number;
      }>('/students/profile', {
        full_name: form.full_name,
        phone: form.phone,
        college: form.college,
        department: form.department,
        academic_year: form.academic_year,
        bio: form.bio,
        previous_experience: form.previous_experience,
        github_url: showGithubField ? form.github_url : '',
        portfolio_url: form.portfolio_url,
        weekly_availability_hours: Number(form.weekly_availability_hours) || 0,
        interests,
        non_technical_skills,
        hobbies,
        preferred_activities,
        career_goals: form.career_goals,
        experience_level: form.experience_level,
        privacy_settings: privacy,
        preferred_categories: form.preferred_categories,
        projects,
        availability_slots: slots,
      });
      setCompletion(res.data.profile.completion_percentage);
      await refreshUser();
      const oppNote =
        res.data.opportunities_email_sent && res.data.matched_opportunities_count
          ? ` Sent ${res.data.matched_opportunities_count} matching out-of-college opportunities to your email.`
          : '';
      setStatus({ type: 'ok', text: `Profile saved to database!${oppNote}` });
    } catch (err) {
      setStatus({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title="My Student Profile"
      subtitle={`Profile completion: ${completion}% — keep details updated for accurate club recommendations`}
    >
      <form onSubmit={handleSave} className="space-y-6">
        {status && (
          <div
            className={`p-3.5 rounded-2xl text-sm font-medium border ${
              status.type === 'ok'
                ? 'bg-[#EAAA00]/20 border-[#EAAA00] text-[#3A0F34]'
                : 'bg-[#3A0F34] border-[#3A0F34] text-[#DDE3E8]'
            }`}
          >
            {status.text}
          </div>
        )}

        <section className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="font-heading font-bold text-lg text-[#3A0F34]">
            Academic &amp; Contact Information
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">Phone Number</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 9876543210"
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">College</label>
              <input
                type="text"
                value={form.college}
                onChange={(e) => setForm({ ...form, college: e.target.value })}
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">Department</label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                placeholder="CSE"
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">Academic Year</label>
              <select
                value={form.academic_year}
                onChange={(e) => setForm({ ...form, academic_year: e.target.value })}
                className="w-full rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              >
                <option value="">Select Year</option>
                {['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                Weekly Availability (Hours)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={form.weekly_availability_hours}
                onChange={(e) =>
                  setForm({ ...form, weekly_availability_hours: Number(e.target.value) })
                }
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
              Interests (comma-separated, e.g. Dance, Music, Coding, Robotics)
            </label>
            <input
              type="text"
              value={form.interestsText}
              onChange={(e) => setForm({ ...form, interestsText: e.target.value })}
              className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-2">
              Preferred Club Categories
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map((cat) => {
                const selected = form.preferred_categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        preferred_categories: selected
                          ? prev.preferred_categories.filter((c) => c !== cat)
                          : [...prev.preferred_categories, cat],
                      }))
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs border transition ${
                      selected
                        ? 'bg-[#EAAA00] text-[#3A0F34] border-[#EAAA00] font-bold'
                        : 'bg-[#3A0F34]/5 border-[#3A0F34]/15 text-[#3A0F34]/80 hover:border-[#EAAA00]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={`grid grid-cols-1 ${showGithubField ? 'sm:grid-cols-2' : ''} gap-4`}>
            {showGithubField && (
              <div>
                <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                  GitHub Profile URL
                </label>
                <input
                  type="url"
                  value={form.github_url}
                  onChange={(e) => setForm({ ...form, github_url: e.target.value })}
                  placeholder="https://github.com/username"
                  className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                {showGithubField
                  ? 'Portfolio Website'
                  : 'Portfolio / Showcase Link (optional)'}
              </label>
              <input
                type="url"
                value={form.portfolio_url}
                onChange={(e) => setForm({ ...form, portfolio_url: e.target.value })}
                placeholder={
                  showGithubField
                    ? 'https://portfolio.dev'
                    : 'https://youtube.com/... or showcase link'
                }
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
              Previous Experience &amp; Bio
            </label>
            <textarea
              rows={3}
              value={form.previous_experience}
              onChange={(e) => setForm({ ...form, previous_experience: e.target.value })}
              placeholder="Summarize past clubs, hackathons, leadership, or competitions..."
              className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
            />
          </div>
        </section>

        {/* Projects Section */}
        <section className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-bold text-lg text-[#3A0F34]">Projects</h2>
            <button
              type="button"
              onClick={() =>
                setProjects((p) => [...p, { title: '', description: '', link: '', tech_stack: [] }])
              }
              className="px-3 py-1.5 rounded-xl btn-aubergine text-xs flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#EAAA00]" /> Add Project
            </button>
          </div>
          {projects.length === 0 ? (
            <p className="text-xs text-[#3A0F34]/65">No projects added yet.</p>
          ) : (
            <div className="space-y-3">
              {projects.map((proj, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Project Title"
                      value={proj.title}
                      onChange={(e) =>
                        setProjects((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                        )
                      }
                      className="flex-1 rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-1.5 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                    />
                    <input
                      type="url"
                      placeholder="https://github.com/..."
                      value={proj.link || ''}
                      onChange={(e) =>
                        setProjects((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, link: e.target.value } : item))
                        )
                      }
                      className="flex-1 rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-1.5 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                    />
                    <button
                      type="button"
                      onClick={() => setProjects((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 rounded-xl text-[#3A0F34] hover:bg-[#3A0F34]/10"
                      aria-label="Remove project"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    placeholder="What did you build and what impact did it have?"
                    value={proj.description}
                    onChange={(e) =>
                      setProjects((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, description: e.target.value } : item
                        )
                      )
                    }
                    className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-1.5 text-xs text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Availability Schedule Slots */}
        <section className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-bold text-lg text-[#3A0F34]">
              Weekly Availability Slots
            </h2>
            <button
              type="button"
              onClick={() =>
                setSlots((s) => [
                  ...s,
                  {
                    day_of_week: 'Wednesday',
                    start_time: '17:00',
                    end_time: '19:00',
                    hours_per_week: 2,
                    preferred_mode: 'Hybrid',
                  },
                ])
              }
              className="px-3 py-1.5 rounded-xl btn-aubergine text-xs flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5 text-[#EAAA00]" /> Add Slot
            </button>
          </div>
          {slots.map((slot, idx) => (
            <div key={idx} className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
              <select
                value={slot.day_of_week}
                onChange={(e) =>
                  setSlots((prev) =>
                    prev.map((s, i) => (i === idx ? { ...s, day_of_week: e.target.value } : s))
                  )
                }
                className="rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3 py-2 text-xs text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              >
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(
                  (d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  )
                )}
              </select>
              <input
                type="time"
                value={slot.start_time}
                onChange={(e) =>
                  setSlots((prev) =>
                    prev.map((s, i) => (i === idx ? { ...s, start_time: e.target.value } : s))
                  )
                }
                className="rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-2 text-xs text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              />
              <input
                type="time"
                value={slot.end_time}
                onChange={(e) =>
                  setSlots((prev) =>
                    prev.map((s, i) => (i === idx ? { ...s, end_time: e.target.value } : s))
                  )
                }
                className="rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-2 text-xs text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              />
              <input
                type="number"
                min={1}
                max={20}
                value={slot.hours_per_week}
                onChange={(e) =>
                  setSlots((prev) =>
                    prev.map((s, i) =>
                      i === idx ? { ...s, hours_per_week: Number(e.target.value) } : s
                    )
                  )
                }
                className="rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-2 text-xs text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              />
              <button
                type="button"
                onClick={() => setSlots((prev) => prev.filter((_, i) => i !== idx))}
                className="px-3 py-2 rounded-xl bg-[#3A0F34]/10 text-[#3A0F34] font-semibold hover:bg-[#3A0F34] hover:text-[#DDE3E8] text-xs transition"
              >
                Remove
              </button>
            </div>
          ))}
        </section>

        {/* Career Goals, Hobbies, Non-Technical Skills & Privacy */}
        <section className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="font-heading font-bold text-lg text-[#3A0F34]">
            Goals, Hobbies &amp; Community Privacy
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                Non-Technical Skills (comma-separated)
              </label>
              <input
                type="text"
                value={form.nonTechSkillsText}
                onChange={(e) => setForm({ ...form, nonTechSkillsText: e.target.value })}
                placeholder="Public Speaking, Leadership, Team Coordination"
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                Hobbies (comma-separated)
              </label>
              <input
                type="text"
                value={form.hobbiesText}
                onChange={(e) => setForm({ ...form, hobbiesText: e.target.value })}
                placeholder="Hackathons, Photography, Cricket, Sketching"
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                Preferred Activities (comma-separated)
              </label>
              <input
                type="text"
                value={form.preferredActivitiesText}
                onChange={(e) => setForm({ ...form, preferredActivitiesText: e.target.value })}
                placeholder="Weekly Code Jams, ML Workshops, Stage Showcases"
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                Experience Level
              </label>
              <select
                value={form.experience_level}
                onChange={(e) => setForm({ ...form, experience_level: e.target.value })}
                className="w-full rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">Career Goals</label>
            <input
              type="text"
              value={form.career_goals}
              onChange={(e) => setForm({ ...form, career_goals: e.target.value })}
              placeholder="e.g. Build AI/ML products, join research labs, lead engineering teams"
              className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
            />
          </div>

          <div className="pt-2 border-t border-[#3A0F34]/12 space-y-2">
            <div className="text-xs font-bold text-[#3A0F34]">
              Community &amp; Team Finder Privacy Controls
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-[#3A0F34]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy.open_to_teams}
                  onChange={(e) => setPrivacy({ ...privacy, open_to_teams: e.target.checked })}
                  className="accent-[#3A0F34]"
                />
                <span>Appear in Team Finder</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy.show_skills}
                  onChange={(e) => setPrivacy({ ...privacy, show_skills: e.target.checked })}
                  className="accent-[#3A0F34]"
                />
                <span>Show skills to peers</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy.show_projects}
                  onChange={(e) => setPrivacy({ ...privacy, show_projects: e.target.checked })}
                  className="accent-[#3A0F34]"
                />
                <span>Show projects &amp; links</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={privacy.show_email}
                  onChange={(e) => setPrivacy({ ...privacy, show_email: e.target.checked })}
                  className="accent-[#3A0F34]"
                />
                <span>Share email with peers</span>
              </label>
            </div>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-2xl btn-marigold font-nav font-bold text-sm flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Profile Changes'}</span>
          </button>
        </div>
      </form>
    </DashboardLayout>
  );
}
