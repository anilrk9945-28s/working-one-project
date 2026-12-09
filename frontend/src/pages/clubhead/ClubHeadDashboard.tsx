import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Plus, Save, UserCheck, Users } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import StatusBadge from '../../components/StatusBadge';
import api, { getErrorMessage } from '../../services/api';
import { Club, ClubPosition } from '../../types';

interface HeadStats {
  total_clubs: number;
  total_applicants: number;
  pending_applications: number;
  shortlisted_applications: number;
  selected_applications: number;
  open_positions: number;
  filled_positions: number;
}

export default function ClubHeadDashboard() {
  const [clubs, setClubs] = useState<Club[]>([]);
  const [stats, setStats] = useState<HeadStats | null>(null);
  const [selectedClubId, setSelectedClubId] = useState<number | null>(null);
  const [clubForm, setClubForm] = useState({
    description: '',
    meeting_schedule: '',
    leader_email: '',
    status: 'Open' as 'Open' | 'Closed' | 'Filled',
    expected_hours_per_week: 4,
    is_beginner_friendly: true,
  });

  const [posForm, setPosForm] = useState({
    title: '',
    description: '',
    required_skills_text: '',
    min_proficiency: 'Beginner',
    total_slots: 3,
    application_deadline: '',
  });

  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    const res = await api.get<{ clubs: Club[]; stats: HeadStats }>('/clubs/my');
    setClubs(res.data.clubs);
    setStats(res.data.stats);
    if (res.data.clubs.length > 0) {
      const target =
        res.data.clubs.find((c) => c.id === selectedClubId) || res.data.clubs[0];
      setSelectedClubId(target.id);
      setClubForm({
        description: target.description,
        meeting_schedule: target.meeting_schedule || '',
        leader_email: target.leader_email || target.club_head_email || '',
        status: target.status,
        expected_hours_per_week: target.expected_hours_per_week || 4,
        is_beginner_friendly: target.is_beginner_friendly,
      });
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedClub = clubs.find((c) => c.id === selectedClubId) || null;

  const handleSaveClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClub) return;
    setMsg(null);
    try {
      await api.put(`/clubs/${selectedClub.id}`, clubForm);
      await loadData();
      setMsg({ type: 'ok', text: 'Club details updated.' });
    } catch (err) {
      setMsg({ type: 'err', text: getErrorMessage(err) });
    }
  };

  const handleCreatePosition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClub) return;
    setMsg(null);
    try {
      await api.post('/positions', {
        club_id: selectedClub.id,
        title: posForm.title,
        description: posForm.description,
        required_skills: posForm.required_skills_text
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        min_proficiency: posForm.min_proficiency,
        total_slots: Number(posForm.total_slots) || 1,
        application_deadline: posForm.application_deadline || undefined,
      });
      setPosForm({
        title: '',
        description: '',
        required_skills_text: '',
        min_proficiency: 'Beginner',
        total_slots: 3,
        application_deadline: '',
      });
      await loadData();
      setMsg({ type: 'ok', text: 'New position created!' });
    } catch (err) {
      setMsg({ type: 'err', text: getErrorMessage(err) });
    }
  };

  const togglePositionStatus = async (pos: ClubPosition) => {
    const next = pos.status === 'Open' ? 'Closed' : 'Open';
    await api.put(`/positions/${pos.id}`, { status: next });
    loadData();
  };

  return (
    <DashboardLayout
      title="Club Head Dashboard"
      subtitle="Manage your assigned club, open positions, and student recruitment"
    >
      <div className="space-y-6">
        {msg && (
          <div
            className={`p-3 rounded-xl text-xs font-medium border ${
              msg.type === 'ok'
                ? 'bg-[#EAAA00]/20 border-[#EAAA00] text-[#3A0F34]'
                : 'bg-[#3A0F34] border-[#3A0F34] text-[#DDE3E8]'
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* Overview KPIs */}
        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-semibold text-[#3A0F34]/70 flex justify-between">
                Total Applicants <Users className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34] mt-1">
                {stats.total_applicants}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-semibold text-[#3A0F34]/70 flex justify-between">
                Open Positions <Briefcase className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl mt-1 text-[#3A0F34]">
                {stats.open_positions}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-semibold text-[#3A0F34]/70 flex justify-between">
                Filled Positions <UserCheck className="w-4 h-4 text-[#EAAA00]" />
              </div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34] mt-1">
                {stats.filled_positions}
              </div>
            </div>
            <div className="glass-panel rounded-2xl p-4">
              <div className="text-xs font-semibold text-[#3A0F34]/70">Selected / Shortlisted</div>
              <div className="font-heading font-bold text-3xl text-[#3A0F34] mt-1">
                {stats.selected_applications}{' '}
                <span className="text-sm font-normal text-[#3A0F34]/65">
                  / {stats.shortlisted_applications}
                </span>
              </div>
            </div>
          </div>
        )}

        {clubs.length === 0 ? (
          <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#3A0F34]/75">
            No club has been assigned to your account yet. Contact an administrator to assign your
            club.
          </div>
        ) : (
          selectedClub && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <select
                    value={selectedClub.id}
                    onChange={(e) => {
                      const c = clubs.find((x) => x.id === Number(e.target.value));
                      if (c) {
                        setSelectedClubId(c.id);
                        setClubForm({
                          description: c.description,
                          meeting_schedule: c.meeting_schedule || '',
                          leader_email: c.leader_email || c.club_head_email || '',
                          status: c.status,
                          expected_hours_per_week: c.expected_hours_per_week || 4,
                          is_beginner_friendly: c.is_beginner_friendly,
                        });
                      }
                    }}
                    className="rounded-xl bg-white/85 border border-[#3A0F34]/20 px-4 py-2 text-sm font-bold text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                  >
                    {clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <StatusBadge status={selectedClub.approval_status} />
                </div>

                <Link
                  to="/club-head/applicants"
                  className="px-5 py-2.5 rounded-xl btn-marigold font-bold text-xs"
                >
                  Review Applicants →
                </Link>
              </div>

              {/* Manage Club Details */}
              <form onSubmit={handleSaveClub} className="glass-panel rounded-3xl p-6 space-y-4">
                <h2 className="font-heading font-bold text-lg text-[#3A0F34]">
                  Manage Club Details
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                      Club Status
                    </label>
                    <select
                      value={clubForm.status}
                      onChange={(e) =>
                        setClubForm({
                          ...clubForm,
                          status: e.target.value as 'Open' | 'Closed' | 'Filled',
                        })
                      }
                      className="w-full rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                    >
                      <option value="Open">Open</option>
                      <option value="Closed">Closed</option>
                      <option value="Filled">Filled</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                      Meeting Schedule
                    </label>
                    <input
                      type="text"
                      value={clubForm.meeting_schedule}
                      onChange={(e) =>
                        setClubForm({ ...clubForm, meeting_schedule: e.target.value })
                      }
                      className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                      Hours / Week
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={clubForm.expected_hours_per_week}
                      onChange={(e) =>
                        setClubForm({
                          ...clubForm,
                          expected_hours_per_week: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                    Club Leader Notification Email
                  </label>
                  <input
                    type="email"
                    placeholder="leader@college.edu"
                    value={clubForm.leader_email}
                    onChange={(e) => setClubForm({ ...clubForm, leader_email: e.target.value })}
                    className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
                  />
                </div>
                <textarea
                  rows={3}
                  value={clubForm.description}
                  onChange={(e) => setClubForm({ ...clubForm, description: e.target.value })}
                  className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl btn-aubergine font-bold text-xs flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5 text-[#EAAA00]" /> Save Club Details
                </button>
              </form>

              {/* Create Position */}
              <form
                onSubmit={handleCreatePosition}
                className="glass-panel rounded-3xl p-6 space-y-4"
              >
                <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
                  <Plus className="w-5 h-5 text-[#EAAA00]" /> Create Open Position
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Position Title *"
                    value={posForm.title}
                    onChange={(e) => setPosForm({ ...posForm, title: e.target.value })}
                    className="sm:col-span-2 rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={50}
                    placeholder="Slots"
                    value={posForm.total_slots}
                    onChange={(e) =>
                      setPosForm({ ...posForm, total_slots: Number(e.target.value) })
                    }
                    className="rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                  />
                  <input
                    type="date"
                    value={posForm.application_deadline}
                    onChange={(e) =>
                      setPosForm({ ...posForm, application_deadline: e.target.value })
                    }
                    className="rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    placeholder="Required skills (comma-separated: Python, SQL)"
                    value={posForm.required_skills_text}
                    onChange={(e) =>
                      setPosForm({ ...posForm, required_skills_text: e.target.value })
                    }
                    className="rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
                  />
                  <select
                    value={posForm.min_proficiency}
                    onChange={(e) =>
                      setPosForm({ ...posForm, min_proficiency: e.target.value })
                    }
                    className="rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
                  >
                    <option value="Beginner">Min: Beginner</option>
                    <option value="Intermediate">Min: Intermediate</option>
                    <option value="Advanced">Min: Advanced</option>
                  </select>
                </div>
                <textarea
                  required
                  rows={2}
                  placeholder="Role responsibilities and expectations..."
                  value={posForm.description}
                  onChange={(e) => setPosForm({ ...posForm, description: e.target.value })}
                  className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl btn-marigold font-bold text-xs"
                >
                  Publish Position
                </button>
              </form>

              {/* Existing Positions */}
              <section className="glass-panel rounded-3xl p-6 space-y-3">
                <h2 className="font-heading font-bold text-lg text-[#3A0F34]">Club Positions</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(selectedClub.positions || []).map((pos) => (
                    <div
                      key={pos.id}
                      className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-heading font-bold text-sm text-[#3A0F34]">
                            {pos.title}
                          </span>
                          <StatusBadge status={pos.status} />
                        </div>
                        <div className="text-xs text-[#3A0F34]/70 mt-0.5">
                          {pos.filled_slots}/{pos.total_slots} filled · Due{' '}
                          {pos.application_deadline || 'Open'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => togglePositionStatus(pos)}
                        className="px-3 py-1.5 rounded-xl btn-aubergine text-xs"
                      >
                        {pos.status === 'Open' ? 'Close' : 'Reopen'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )
        )}
      </div>
    </DashboardLayout>
  );
}
