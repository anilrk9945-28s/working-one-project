import { Link } from 'react-router-dom';
import { Award, Compass, ShieldCheck, Sparkles, Target, Users } from 'lucide-react';
import Navbar from '../components/Navbar';

export default function AboutPage() {
  const pillars = [
    {
      icon: <Sparkles className="w-6 h-6 text-[#EAAA00]" />,
      title: 'Transparent Rule-Based Matching',
      desc: 'Evaluates your verified skills (40%), interests (25%), experience (15%), prior participation (10%), and availability (10%) with clear explanations.',
    },
    {
      icon: <Target className="w-6 h-6 text-[#EAAA00]" />,
      title: 'Actionable Skill Gap Analysis',
      desc: 'Compare your current proficiency against club requirements and discover campus workshops and competitions to close missing skills.',
    },
    {
      icon: <ShieldCheck className="w-6 h-6 text-[#EAAA00]" />,
      title: 'Verified Student Credentials',
      desc: 'Upload PDF or image certificates for human admin verification so club heads can review authentic skills with confidence.',
    },
    {
      icon: <Users className="w-6 h-6 text-[#EAAA00]" />,
      title: 'Streamlined Club Recruitment',
      desc: 'Club heads manage open roles, compare applicants side-by-side, shortlist candidates, and send instant status notifications.',
    },
  ];

  return (
    <div className="min-h-screen bg-[#DDE3E8] text-[#3A0F34]">
      <Navbar />
      <header className="bg-[#3A0F34] text-[#DDE3E8] pt-32 pb-16 px-4 sm:px-6 rounded-b-[2rem] shadow-lg">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/10 border border-[#EAAA00]/40 text-xs font-semibold text-[#EAAA00]">
            <Compass className="w-3.5 h-3.5" /> About Club Connect
          </span>
          <h1 className="font-heading font-extrabold text-3xl sm:text-5xl">
            Bridging Campus Talent with{' '}
            <span className="text-[#EAAA00]">Meaningful Communities</span>
          </h1>
          <p className="text-[#DDE3E8]/80 text-sm sm:text-base leading-relaxed">
            Students often miss out on college clubs, hackathons, and leadership positions simply
            because discovery is fragmented. Club Connect centralizes club exploration, skill
            profiling, credential verification, and opportunity tracking in one unified platform.
          </p>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {pillars.map((p) => (
            <div key={p.title} className="glass-panel rounded-3xl p-6 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#3A0F34] flex items-center justify-center shadow-md">
                {p.icon}
              </div>
              <h2 className="font-heading font-bold text-xl text-[#3A0F34]">{p.title}</h2>
              <p className="text-sm text-[#3A0F34]/80 leading-relaxed">{p.desc}</p>
            </div>
          ))}
        </div>

        <div className="rounded-3xl bg-[#3A0F34] text-[#DDE3E8] border border-[#EAAA00]/40 p-8 flex flex-col sm:flex-row items-center justify-between gap-6 shadow-xl">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#EAAA00] text-sm font-semibold">
              <Award className="w-4 h-4" /> Ready to explore?
            </div>
            <h3 className="font-heading font-bold text-2xl">
              Create your student profile and unlock tailored club recommendations.
            </h3>
          </div>
          <Link
            to="/register"
            className="shrink-0 px-6 py-3 rounded-2xl btn-marigold font-nav font-bold text-sm"
          >
            Get Started Free
          </Link>
        </div>
      </main>
    </div>
  );
}
