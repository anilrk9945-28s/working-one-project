import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Wrench } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import api, { getErrorMessage } from '../../services/api';
import { ProficiencyLevel, Skill, StudentSkill } from '../../types';

export default function StudentSkillsPage() {
  const [mySkills, setMySkills] = useState<StudentSkill[]>([]);
  const [catalog, setCatalog] = useState<Skill[]>([]);
  const [skillName, setSkillName] = useState('');
  const [category, setCategory] = useState('Design & Craft');
  const [proficiency, setProficiency] = useState<ProficiencyLevel>('Beginner');
  const [years, setYears] = useState(0.5);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadData = async () => {
    const [myRes, catRes] = await Promise.all([
      api.get<{ skills: StudentSkill[] }>('/students/skills'),
      api.get<{ skills: Skill[] }>('/skills'),
    ]);
    setMySkills(myRes.data.skills);
    setCatalog(catRes.data.skills);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.post<{
        opportunities_email_sent?: boolean;
        matched_opportunities_count?: number;
      }>('/students/skills', {
        skill_name: skillName,
        category,
        proficiency,
        years_experience: years,
      });
      setSkillName('');
      await loadData();
      const extra =
        res.data.opportunities_email_sent && res.data.matched_opportunities_count
          ? ` Emailed ${res.data.matched_opportunities_count} matching out-of-college opportunities to your inbox!`
          : '';
      setMsg({ type: 'ok', text: `Skill saved!${extra}` });
    } catch (err) {
      setMsg({ type: 'err', text: getErrorMessage(err) });
    }
  };

  const handleRemove = async (id: number) => {
    await api.delete(`/students/skills/${id}`);
    loadData();
  };

  return (
    <DashboardLayout
      title="Skills & Proficiency"
      subtitle="Add your technical, creative, leadership, or sports skills to power recommendations"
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

        <form onSubmit={handleAddSkill} className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
            <Plus className="w-5 h-5 text-[#EAAA00]" /> Add or Update Skill
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">Skill Name</label>
              <input
                type="text"
                required
                list="skill-catalog"
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                placeholder="e.g. Design & Crafts, Architecture, Stage Design, Python..."
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3.5 py-2 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 outline-none focus:border-[#EAAA00]"
              />
              <datalist id="skill-catalog">
                {catalog.map((s) => (
                  <option key={s.id} value={s.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                Domain / Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              >
                {[
                  'Design & Craft',
                  'Architecture & Stage',
                  'Performing Arts',
                  'Creative',
                  'Technical',
                  'AI & Data',
                  'Hardware',
                  'Sports',
                  'Business',
                  'Communication',
                  'Leadership',
                ].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">Proficiency</label>
              <select
                value={proficiency}
                onChange={(e) => setProficiency(e.target.value as ProficiencyLevel)}
                className="w-full rounded-xl bg-white/85 border border-[#3A0F34]/20 px-3 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1">
                Years Experience
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="15"
                value={years}
                onChange={(e) => setYears(Number(e.target.value))}
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-3 py-2 text-sm text-[#3A0F34] outline-none focus:border-[#EAAA00]"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl btn-marigold font-bold text-xs"
          >
            Save Skill
          </button>
        </form>

        <section className="glass-panel rounded-3xl p-6 space-y-4">
          <h2 className="font-heading font-bold text-lg text-[#3A0F34] flex items-center gap-2">
            <Wrench className="w-5 h-5 text-[#EAAA00]" /> Your Registered Skills ({mySkills.length})
          </h2>
          {mySkills.length === 0 ? (
            <p className="text-xs text-[#3A0F34]/65">No skills added yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {mySkills.map((sk) => (
                <div
                  key={sk.id}
                  className="rounded-2xl bg-[#3A0F34]/5 border border-[#3A0F34]/12 p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="font-heading font-bold text-base text-[#3A0F34]">
                      {sk.skill_name}
                    </div>
                    <div className="text-xs text-[#3A0F34]/70">
                      {sk.proficiency} · {sk.years_experience} yrs · {sk.skill_category}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(sk.id)}
                    className="p-2 rounded-xl text-[#3A0F34] hover:bg-[#3A0F34] hover:text-[#DDE3E8] transition"
                    aria-label={`Remove ${sk.skill_name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </DashboardLayout>
  );
}
