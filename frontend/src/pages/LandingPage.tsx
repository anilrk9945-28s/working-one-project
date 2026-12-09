import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowRight,
  Award,
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  Code2,
  Compass,
  Cpu,
  Lightbulb,
  MapPin,
  Palette,
  Rocket,
  Sparkles,
  Target,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import Navbar from '../components/Navbar';
import StatusBadge from '../components/StatusBadge';
import { CardGridSkeleton, ErrorRetryBanner, getClubImage } from '../components/Skeletons';
import { useAuth } from '../context/AuthContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { cachedGet, getErrorMessage, isCancelError } from '../services/api';
import { Club, Opportunity } from '../types';

gsap.registerPlugin(ScrollTrigger);

interface HomepageData {
  stats: {
    clubs_count: number;
    open_positions_count: number;
    active_opportunities_count: number;
    upcoming_events_count: number;
    students_count: number;
    achievements_earned_count: number;
    new_users_logged_in_today: number;
  };
  popular_clubs: Club[];
  upcoming_events: Opportunity[];
  featured_opportunities?: Opportunity[];
  recent_achievements?: Array<{
    id: number;
    title: string;
    description: string;
    student_name: string;
    department?: string | null;
    earned_at?: string | null;
  }>;
  testimonials?: Array<{
    id: number;
    student_name: string;
    department?: string | null;
    club_name?: string | null;
    rating: number;
    comment: string;
  }>;
}

const INTEREST_CLUB_SHOWCASE = [
  {
    title: 'AI & Machine Learning',
    category: 'AI/ML',
    desc: 'Neural networks, computer vision, NLP research circles, and applied Kaggle sprints.',
    image: '/images/event_hackathon_arena.jpg',
    icon: Cpu,
    skills: ['Python', 'Machine Learning', 'Data Analysis'],
  },
  {
    title: 'Coding Club',
    category: 'Coding',
    desc: 'Full-stack product engineering, open-source contributions, and weekly algorithm jams.',
    image: '/images/club_coding_robotics.jpg',
    icon: Code2,
    skills: ['Python', 'React', 'SQL'],
  },
  {
    title: 'Robotics Club',
    category: 'Robotics',
    desc: 'Autonomous rovers, embedded sensors, drone controls, and national hardware expos.',
    image: '/images/club_coding_robotics.jpg',
    icon: Rocket,
    skills: ['Robotics', 'Arduino & Embedded', 'ROS'],
  },
  {
    title: 'Photography Club',
    category: 'Photography',
    desc: 'Street photo walks, campus festival coverage, Lightroom color grading, and short films.',
    image: '/images/club_photography_arts.jpg',
    icon: Camera,
    skills: ['Photography', 'Video Editing'],
  },
  {
    title: 'Entrepreneurship Club',
    category: 'Entrepreneurship',
    desc: 'Startup validation sprints, founder fireside chats, pitch nights, and venture strategy.',
    image: '/images/hero_campus_talent.jpg',
    icon: Lightbulb,
    skills: ['Product Strategy', 'Public Speaking'],
  },
  {
    title: 'Cultural Club',
    category: 'Dance',
    desc: 'Contemporary & fusion dance, acoustic ensembles, stage production, and inter-college fests.',
    image: '/images/club_dance_stage.jpg',
    icon: Palette,
    skills: ['Choreography', 'Vocal Music', 'Stage Design'],
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Create your student profile',
    desc: 'Add your technical & non-technical skills, interests, hobbies, academic year, and goals.',
    icon: UserPlus,
  },
  {
    step: '02',
    title: 'Discover suitable clubs',
    desc: 'Run transparent match scoring to view fit percentages, matched skills, and growth areas.',
    icon: Sparkles,
  },
  {
    step: '03',
    title: 'Apply for open roles',
    desc: 'Submit your introduction, portfolio, and verified certificates straight to coordinators.',
    icon: Briefcase,
  },
  {
    step: '04',
    title: 'Join campus & external events',
    desc: 'Apply to hackathons, sports tournaments, workshops, and career programmes.',
    icon: Calendar,
  },
  {
    step: '05',
    title: 'Earn verified achievements',
    desc: 'Close skill gaps, team up with peers, and unlock verified achievement badges.',
    icon: Trophy,
  },
];

function HeroNetworkIllustration({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div className="relative rounded-3xl glass-panel-aubergine p-5 sm:p-6 overflow-hidden border border-[#DDE3E8]/20">
      {/* Subtle floating pills */}
      <motion.div
        animate={reducedMotion ? undefined : { y: [0, -6, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-4 left-4 z-10 px-3 py-1.5 rounded-xl bg-[#EAAA00] text-[#3A0F34] text-[11px] font-bold shadow-marigold flex items-center gap-1.5"
      >
        <Sparkles className="w-3.5 h-3.5" /> 95% AI/ML Match
      </motion.div>

      <motion.div
        animate={reducedMotion ? undefined : { y: [0, 6, 0] }}
        transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute bottom-24 right-4 z-10 px-3 py-1.5 rounded-xl bg-[#DDE3E8] text-[#3A0F34] text-[11px] font-bold shadow-lg flex items-center gap-1.5"
      >
        <Users className="w-3.5 h-3.5 text-[#3A0F34]" /> Team Synergy
      </motion.div>

      {/* Animated SVG Student-Club Connection Graph */}
      <div className="relative h-52 sm:h-60 flex items-center justify-center">
        <svg
          viewBox="0 0 420 230"
          className="w-full h-full"
          role="img"
          aria-label="Illustration of students connecting with campus clubs and opportunities"
        >
          <defs>
            <linearGradient id="linkLine" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#EAAA00" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#DDE3E8" stopOpacity="0.55" />
            </linearGradient>
          </defs>

          {/* Connecting Orbits & Lines */}
          <circle
            cx="210"
            cy="115"
            r="84"
            fill="none"
            stroke="#DDE3E8"
            strokeOpacity="0.18"
            strokeDasharray="6 6"
          />
          <circle
            cx="210"
            cy="115"
            r="52"
            fill="none"
            stroke="#EAAA00"
            strokeOpacity="0.28"
          />
          <line x1="210" y1="115" x2="92" y2="54" stroke="url(#linkLine)" strokeWidth="2" />
          <line x1="210" y1="115" x2="332" y2="52" stroke="url(#linkLine)" strokeWidth="2" />
          <line x1="210" y1="115" x2="86" y2="176" stroke="url(#linkLine)" strokeWidth="2" />
          <line x1="210" y1="115" x2="334" y2="174" stroke="url(#linkLine)" strokeWidth="2" />
          <line x1="92" y1="54" x2="332" y2="52" stroke="#DDE3E8" strokeOpacity="0.2" strokeWidth="1.2" />

          {/* Center Student Hub Node */}
          <circle cx="210" cy="115" r="32" fill="#EAAA00" />
          <circle cx="210" cy="115" r="38" fill="none" stroke="#EAAA00" strokeOpacity="0.35" strokeWidth="2" />
          <text x="210" y="112" textAnchor="middle" fill="#3A0F34" fontSize="11" fontWeight="800">
            YOU
          </text>
          <text x="210" y="125" textAnchor="middle" fill="#3A0F34" fontSize="8.5" fontWeight="700">
            Profile
          </text>

          {/* Club Nodes */}
          {[
            { x: 92, y: 54, label: 'Coding', sub: '88%' },
            { x: 332, y: 52, label: 'AI / ML', sub: '95%' },
            { x: 86, y: 176, label: 'Robotics', sub: '82%' },
            { x: 334, y: 174, label: 'Culture', sub: '78%' },
          ].map((node) => (
            <g key={node.label}>
              <rect
                x={node.x - 42}
                y={node.y - 20}
                width="84"
                height="40"
                rx="12"
                fill="#DDE3E8"
                stroke="#EAAA00"
                strokeWidth="1.5"
              />
              <text
                x={node.x}
                y={node.y - 2}
                textAnchor="middle"
                fill="#3A0F34"
                fontSize="10.5"
                fontWeight="800"
              >
                {node.label}
              </text>
              <text
                x={node.x}
                y={node.y + 11}
                textAnchor="middle"
                fill="#3A0F34"
                fillOpacity="0.75"
                fontSize="9"
                fontWeight="700"
              >
                {node.sub} Fit
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Real Student Collaboration Strip */}
      <div className="mt-2 rounded-2xl overflow-hidden border border-[#DDE3E8]/20 relative h-24">
        <img
          src="/images/hero_campus_talent.jpg"
          alt="Campus students collaborating together"
          loading="eager"
          decoding="async"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#3A0F34]/90 via-[#3A0F34]/45 to-transparent flex items-center px-4">
          <div className="text-xs text-[#DDE3E8]">
            <div className="font-heading font-bold text-sm text-[#EAAA00]">
              Skill-Based Community Graph
            </div>
            <div className="text-[#DDE3E8]/90">
              Real-time matching across clubs, teammates &amp; campus opportunities
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { user } = useAuth();
  const reducedMotion = useReducedMotion();
  const pageRef = useRef<HTMLDivElement>(null);

  const [data, setData] = useState<HomepageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHomepage = useCallback(async (signal?: AbortSignal, force = false) => {
    setLoading(true);
    setError(null);
    try {
      const payload = await cachedGet<HomepageData>('/public/homepage', {
        ttlMs: 45_000,
        signal,
        force,
      });
      setData(payload);
    } catch (err) {
      if (!isCancelError(err)) {
        setError(getErrorMessage(err, 'Unable to load live campus data right now.'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadHomepage(controller.signal);
    return () => controller.abort();
  }, [loadHomepage]);

  useEffect(() => {
    if (reducedMotion || !pageRef.current) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.gsap-reveal').forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 24 },
          {
            opacity: 1,
            y: 0,
            duration: 0.55,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 86%',
              once: true,
            },
          }
        );
      });
    }, pageRef);
    return () => ctx.revert();
  }, [reducedMotion, data]);

  const stats = data?.stats;
  const clubs = data?.popular_clubs || [];
  const events = data?.upcoming_events || [];
  const featuredOpps = data?.featured_opportunities || events.slice(0, 3);
  const recentAchievements = data?.recent_achievements || [];
  const testimonials = data?.testimonials || [];

  return (
    <div ref={pageRef} className="min-h-screen bg-[#DDE3E8] text-[#3A0F34] flex flex-col">
      <Navbar />

      {/* 35% DEEP AUBERGINE HERO SECTION */}
      <section className="hero-aubergine-gradient text-[#DDE3E8] relative overflow-hidden pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-10 rounded-b-[2.5rem] shadow-2xl">
        {/* Subtle Marigold & Ice Silver Ambient Glows */}
        <div className="pointer-events-none absolute -top-24 -left-16 w-96 h-96 rounded-full bg-[#EAAA00]/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-0 w-96 h-96 rounded-full bg-[#DDE3E8]/10 blur-3xl" />

        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center relative z-10">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#DDE3E8]/10 border border-[#EAAA00]/40 text-xs font-semibold text-[#EAAA00]">
              <Compass className="w-3.5 h-3.5" />
              <span>Skill-Based Campus Club &amp; Opportunity Platform</span>
            </div>

            <h1 className="font-heading font-extrabold text-4xl sm:text-5xl lg:text-6xl leading-[1.08] tracking-tight text-[#DDE3E8]">
              Discover Your <span className="text-[#EAAA00]">Community</span>.{' '}
              <span className="block sm:inline">
                Unlock Your <span className="text-[#EAAA00]">Potential</span>.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#DDE3E8]/85 max-w-2xl leading-relaxed">
              Find clubs that match your skills, connect with talented students and discover
              exciting opportunities across your campus.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                to="/clubs"
                className="px-6 py-3.5 rounded-xl btn-marigold text-sm inline-flex items-center gap-2"
              >
                <Compass className="w-4 h-4" />
                <span>Explore Clubs</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <Link
                to={user ? '/student/recommendations' : '/register'}
                className="px-6 py-3.5 rounded-xl border border-[#DDE3E8]/35 bg-[#DDE3E8]/10 hover:bg-[#DDE3E8]/20 hover:border-[#EAAA00] text-[#DDE3E8] font-nav font-semibold text-sm inline-flex items-center gap-2 transition"
              >
                <Sparkles className="w-4 h-4 text-[#EAAA00]" />
                <span>Get Started</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[#DDE3E8]/80">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#EAAA00]" /> Transparent skill matching
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#EAAA00]" /> Verified certificates
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#EAAA00]" /> Real coordinator notifications
              </span>
            </div>
          </motion.div>

          <motion.div
            initial={reducedMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.08 }}
            className="lg:col-span-5"
          >
            <HeroNetworkIllustration reducedMotion={reducedMotion} />
          </motion.div>
        </div>
      </section>

      {/* 1. PLATFORM STATISTICS (Real DB Counts on Ice Silver) */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 -mt-9 relative z-20">
        {error && !data ? (
          <ErrorRetryBanner message={error} onRetry={() => loadHomepage(undefined, true)} />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Active Campus Clubs', value: stats?.clubs_count, icon: Users, to: '/clubs' },
              { label: 'Registered Students', value: stats?.students_count, icon: UserPlus, to: '/community' },
              { label: 'Live Opportunities', value: stats?.active_opportunities_count, icon: Briefcase, to: '/opportunities' },
              { label: 'Upcoming Events', value: stats?.upcoming_events_count, icon: Calendar, to: '/opportunities' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  to={item.to}
                  className="glass-panel glass-card-hover rounded-2xl p-5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs font-medium text-[#3A0F34]/75">{item.label}</div>
                    {loading && !stats ? (
                      <div className="h-8 w-14 rounded-lg skeleton-shimmer mt-1.5" />
                    ) : (
                      <div className="font-heading font-extrabold text-3xl mt-1 text-[#3A0F34]">
                        {item.value ?? 0}
                      </div>
                    )}
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-[#3A0F34] text-[#EAAA00] flex items-center justify-center shrink-0 shadow-sm">
                    <Icon className="w-5 h-5" />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. CLUBS THAT MATCH YOUR INTERESTS */}
      <section className="gsap-reveal max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-16 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAAA00]/20 border border-[#EAAA00]/50 text-[#3A0F34] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5" /> Personalized Tracks
            </span>
            <h2 className="font-heading font-extrabold text-2xl sm:text-3xl mt-2 text-[#3A0F34]">
              Clubs That Match Your Interests
            </h2>
            <p className="text-sm text-[#3A0F34]/75 mt-1">
              Explore top student communities across technology, hardware, visual arts, business, and culture.
            </p>
          </div>
          <Link
            to={user?.role === 'student' ? '/student/recommendations' : '/recommendations'}
            className="btn-aubergine px-5 py-2.5 rounded-xl text-xs inline-flex items-center gap-1.5 shrink-0"
          >
            <span>Open AI Matcher</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#EAAA00]" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {INTEREST_CLUB_SHOWCASE.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.title}
                to={`/clubs?category=${encodeURIComponent(item.category)}`}
                className="glass-panel glass-card-hover rounded-3xl overflow-hidden flex flex-col justify-between"
              >
                <div className="relative h-40 overflow-hidden">
                  <img
                    src={item.image}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#3A0F34]/90 via-[#3A0F34]/25 to-transparent" />
                  <div className="absolute top-3 left-3">
                    <span className="px-2.5 py-1 rounded-lg bg-[#EAAA00] text-[#3A0F34] text-[11px] font-bold shadow-sm">
                      {item.category}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[#DDE3E8]">
                    <span className="font-heading font-bold text-lg">{item.title}</span>
                    <span className="w-8 h-8 rounded-lg bg-[#3A0F34]/80 border border-[#EAAA00]/50 flex items-center justify-center text-[#EAAA00]">
                      <Icon className="w-4 h-4" />
                    </span>
                  </div>
                </div>
                <div className="p-5 space-y-3">
                  <p className="text-xs sm:text-sm text-[#3A0F34]/80 leading-relaxed">{item.desc}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {item.skills.map((sk) => (
                      <span
                        key={sk}
                        className="px-2.5 py-0.5 rounded-md bg-[#3A0F34]/10 border border-[#3A0F34]/15 text-[11px] font-semibold text-[#3A0F34]"
                      >
                        {sk}
                      </span>
                    ))}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 3. POPULAR CLUBS FROM DATABASE */}
      <section className="gsap-reveal max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs uppercase tracking-widest text-[#3A0F34]/70 font-bold">
              Active Campus Organizations
            </span>
            <h2 className="font-heading font-extrabold text-2xl sm:text-3xl mt-1 text-[#3A0F34]">
              Popular Clubs
            </h2>
          </div>
          <Link
            to="/clubs"
            className="text-sm font-bold text-[#3A0F34] hover:text-[#EAAA00] inline-flex items-center gap-1.5 transition"
          >
            <span>View all clubs</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading && clubs.length === 0 ? (
          <CardGridSkeleton count={3} />
        ) : clubs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {clubs.slice(0, 6).map((club) => (
              <Link
                key={club.id}
                to={`/clubs/${club.id}`}
                className="glass-panel glass-card-hover rounded-3xl overflow-hidden flex flex-col justify-between"
              >
                <div className="relative h-40 overflow-hidden">
                  <img
                    src={getClubImage(club)}
                    alt={club.name}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#3A0F34]/85 via-transparent to-transparent" />
                  <div className="absolute top-3 left-3">
                    <span className="px-2.5 py-1 rounded-lg bg-[#EAAA00] text-[#3A0F34] text-[11px] font-bold">
                      {club.category}
                    </span>
                  </div>
                  <div className="absolute top-3 right-3">
                    <StatusBadge status={club.status} />
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <h3 className="font-heading font-bold text-lg text-[#3A0F34]">{club.name}</h3>
                    <p className="text-xs text-[#3A0F34]/75 line-clamp-2 leading-relaxed">
                      {club.description}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(club.skills_required || []).slice(0, 3).map((req) => (
                        <span
                          key={req.id}
                          className="px-2 py-0.5 rounded-md bg-[#3A0F34]/10 text-[11px] font-medium text-[#3A0F34]"
                        >
                          {req.skill_name}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="pt-3 border-t border-[#3A0F34]/12 flex items-center justify-between text-xs text-[#3A0F34]/75 font-medium">
                    <span>{club.open_positions_count} open positions</span>
                    <span className="px-2 py-0.5 rounded bg-[#EAAA00]/20 text-[#3A0F34] font-semibold">
                      {club.is_beginner_friendly ? 'Beginner Friendly' : club.experience_level}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : null}
      </section>

      {/* 4. AI-POWERED RECOMMENDATIONS PREVIEW (Deep Aubergine Contrast Block) */}
      <section className="gsap-reveal max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-10">
        <div className="glass-panel-aubergine rounded-3xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAAA00]/20 border border-[#EAAA00]/50 text-xs font-semibold text-[#EAAA00]">
              <Sparkles className="w-3.5 h-3.5" />
              AI-Powered Club Recommendations
            </span>
            <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#DDE3E8]">
              Transparent Match Scores Built From Your Actual Profile
            </h2>
            <p className="text-sm text-[#DDE3E8]/85 leading-relaxed">
              Enter your technical &amp; non-technical skills, interests, hobbies, department,
              experience level, and career goals. Club Connect scores every club deterministically
              across 5 factors and shows which skills you can build next.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                to={user?.role === 'student' ? '/student/recommendations' : '/recommendations'}
                className="px-5 py-3 rounded-xl btn-marigold text-xs sm:text-sm inline-flex items-center gap-2"
              >
                <span>Find Your Club</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/student/skill-gaps"
                className="px-5 py-3 rounded-xl border border-[#DDE3E8]/30 bg-[#DDE3E8]/10 hover:border-[#EAAA00] text-xs sm:text-sm font-semibold text-[#DDE3E8] transition"
              >
                View Skill Gap Analysis
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            {[
              {
                club: 'AI & Machine Learning Collective',
                score: 95,
                match: 'Python, Machine Learning, AI/ML',
                grow: 'Deep Learning, SQL',
              },
              {
                club: 'Coding & Open Source Society',
                score: 88,
                match: 'Python, Algorithms, Web Dev',
                grow: 'React, Git',
              },
              {
                club: 'Data Science & Analytics Club',
                score: 80,
                match: 'Python, Machine Learning',
                grow: 'Data Analysis, SQL',
              },
            ].map((item) => (
              <div
                key={item.club}
                className="rounded-2xl bg-[#DDE3E8] text-[#3A0F34] p-4 flex items-center justify-between gap-4 shadow-md"
              >
                <div className="min-w-0 space-y-1">
                  <div className="font-heading font-bold text-sm sm:text-base truncate">
                    {item.club}
                  </div>
                  <div className="text-[11px] font-medium">
                    <span className="font-bold">Matching:</span> {item.match}
                  </div>
                  <div className="text-[11px] text-[#3A0F34]/75">
                    <span className="font-bold">Develop next:</span> {item.grow}
                  </div>
                </div>
                <div className="shrink-0 px-3.5 py-2 rounded-xl bg-[#EAAA00] text-[#3A0F34] font-heading font-extrabold text-base shadow-marigold">
                  {item.score}%
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5. UPCOMING EVENTS & FEATURED OPPORTUNITIES */}
      <section className="gsap-reveal max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-14 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs uppercase tracking-widest text-[#3A0F34]/70 font-bold">
              Workshops, Hackathons &amp; Tournaments
            </span>
            <h2 className="font-heading font-extrabold text-2xl sm:text-3xl mt-1 text-[#3A0F34]">
              Upcoming Events &amp; Featured Opportunities
            </h2>
          </div>
          <Link
            to="/opportunities"
            className="text-sm font-bold text-[#3A0F34] hover:text-[#EAAA00] inline-flex items-center gap-1.5 transition"
          >
            <span>Explore Opportunities</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {loading && events.length === 0 ? (
          <CardGridSkeleton count={3} />
        ) : featuredOpps.length === 0 ? (
          <div className="glass-panel rounded-3xl p-8 text-center text-sm text-[#3A0F34]/70">
            New workshops and events will appear here soon.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.slice(0, 6).map((opp) => (
              <div
                key={opp.id}
                className="glass-panel glass-card-hover rounded-3xl p-6 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-lg bg-[#EAAA00]/25 border border-[#EAAA00]/55 text-[#3A0F34] text-xs font-bold">
                      {opp.category}
                    </span>
                    <span className="text-[11px] font-semibold text-[#3A0F34]/70">
                      Due {opp.registration_deadline}
                    </span>
                  </div>
                  <h3 className="font-heading font-bold text-lg text-[#3A0F34]">{opp.title}</h3>
                  <p className="text-xs font-semibold text-[#3A0F34]/75">{opp.organizer}</p>
                  <p className="text-xs text-[#3A0F34]/80 line-clamp-2 leading-relaxed">
                    {opp.description}
                  </p>
                </div>
                <div className="pt-3 border-t border-[#3A0F34]/12 flex items-center justify-between text-xs">
                  <span className="text-[#3A0F34]/75 flex items-center gap-1 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-[#3A0F34]" />
                    {opp.mode}
                  </span>
                  <Link
                    to="/opportunities"
                    className="px-3 py-1.5 rounded-lg bg-[#3A0F34] text-[#EAAA00] font-bold inline-flex items-center gap-1 hover:opacity-90"
                  >
                    <span>Apply</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 6. STUDENT ACHIEVEMENTS & GENUINE TESTIMONIALS */}
      <section className="gsap-reveal max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-12 space-y-8 border-t border-[#3A0F34]/12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="text-xs uppercase tracking-widest text-[#3A0F34]/70 font-bold">
              Verified Campus Milestones
            </span>
            <h2 className="font-heading font-extrabold text-2xl sm:text-3xl mt-1 text-[#3A0F34]">
              Student Achievements
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#3A0F34] text-[#EAAA00] text-xs font-bold">
            <Award className="w-4 h-4" />
            <span>{stats?.achievements_earned_count ?? 0} verified badges earned on platform</span>
          </div>
        </div>

        {recentAchievements.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              { title: 'First Club Joined', desc: 'Awarded when a student application is marked Selected by a club coordinator.' },
              { title: 'Hackathon Participant', desc: 'Awarded when a student participates in a verified hackathon or coding competition.' },
              { title: 'Skill Explorer', desc: 'Awarded when a student builds a multi-skill profile and completes skill-gap milestones.' },
            ].map((b) => (
              <div key={b.title} className="glass-panel rounded-2xl p-5 space-y-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAAA00]/25 border border-[#EAAA00]/55 text-[11px] font-bold text-[#3A0F34]">
                  <Trophy className="w-3 h-3" /> {b.title}
                </span>
                <p className="text-xs text-[#3A0F34]/80 leading-relaxed">{b.desc}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {recentAchievements.slice(0, 3).map((ach) => (
              <div key={ach.id} className="glass-panel rounded-3xl p-6 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EAAA00] text-[#3A0F34] text-[11px] font-bold">
                    <Trophy className="w-3 h-3" /> {ach.title}
                  </span>
                  <p className="text-sm text-[#3A0F34] leading-relaxed">{ach.description}</p>
                </div>
                <div className="pt-3 border-t border-[#3A0F34]/12">
                  <div className="font-heading font-bold text-sm text-[#3A0F34]">{ach.student_name}</div>
                  <div className="text-xs text-[#3A0F34]/70">{ach.department || 'Verified Student'}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {testimonials.length > 0 && (
          <div className="pt-4 space-y-4">
            <h3 className="font-heading font-bold text-xl text-[#3A0F34]">Student Testimonials</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {testimonials.slice(0, 3).map((t) => (
                <div key={t.id} className="glass-panel rounded-3xl p-6 space-y-3 flex flex-col justify-between">
                  <p className="text-sm text-[#3A0F34] leading-relaxed">&ldquo;{t.comment}&rdquo;</p>
                  <div className="pt-3 border-t border-[#3A0F34]/12 text-xs">
                    <div className="font-bold text-[#3A0F34]">{t.student_name}</div>
                    <div className="text-[#3A0F34]/70">
                      {t.department || 'Student'}
                      {t.club_name ? ` · ${t.club_name}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 7. HOW CLUB CONNECT WORKS */}
      <section className="gsap-reveal max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-14 space-y-8 border-t border-[#3A0F34]/12">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs uppercase tracking-widest text-[#3A0F34]/70 font-bold">
            5-Step Student Journey
          </span>
          <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#3A0F34]">
            How Club Connect Works
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {HOW_IT_WORKS_STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <div
                key={s.step}
                className="glass-panel rounded-2xl p-5 space-y-3 flex flex-col justify-between"
              >
                <div className="flex items-center justify-between">
                  <span className="w-10 h-10 rounded-xl bg-[#3A0F34] text-[#EAAA00] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </span>
                  <span className="font-heading font-extrabold text-xl text-[#3A0F34]/25">
                    {s.step}
                  </span>
                </div>
                <div>
                  <h3 className="font-heading font-bold text-base text-[#3A0F34]">{s.title}</h3>
                  <p className="text-xs text-[#3A0F34]/75 mt-1.5 leading-relaxed">{s.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 8. FINAL CALL TO ACTION */}
      <section className="gsap-reveal max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 pb-20 pt-4">
        <div className="glass-panel-aubergine rounded-3xl p-8 sm:p-12 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#EAAA00]/20 border border-[#EAAA00]/50 text-xs font-bold text-[#EAAA00]">
            <Target className="w-3.5 h-3.5" /> Ready to Level Up Your Campus Journey?
          </div>
          <h2 className="font-heading font-extrabold text-3xl sm:text-4xl lg:text-5xl text-[#DDE3E8]">
            Your Next Opportunity <span className="text-[#EAAA00]">Starts Here.</span>
          </h2>
          <p className="text-sm sm:text-base text-[#DDE3E8]/85 max-w-2xl mx-auto">
            Create your skill profile, match with campus clubs, connect with project teammates,
            and apply to upcoming hackathons, sports tournaments, and internships.
          </p>
          <div className="flex flex-wrap justify-center gap-3.5 pt-2">
            <Link
              to={user ? '/student/recommendations' : '/register'}
              className="px-7 py-3.5 rounded-xl btn-marigold text-sm inline-flex items-center gap-2"
            >
              <span>{user ? 'Open My Recommendations' : 'Get Started Free'}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/clubs"
              className="px-7 py-3.5 rounded-xl border border-[#DDE3E8]/35 bg-[#DDE3E8]/10 hover:border-[#EAAA00] text-sm font-semibold text-[#DDE3E8] transition"
            >
              Explore All Clubs
            </Link>
          </div>
        </div>
      </section>

      <footer className="mt-auto bg-[#3A0F34] text-[#DDE3E8]/80 border-t border-[#DDE3E8]/15 py-8 px-4 sm:px-6 lg:px-10 text-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>
            <strong className="text-[#EAAA00]">Club Connect</strong> — Skill-Based Club
            Recommendation &amp; Opportunity Platform
          </span>
          <div className="flex flex-wrap gap-5">
            <Link to="/clubs" className="hover:text-[#EAAA00] transition">Clubs</Link>
            <Link to="/recommendations" className="hover:text-[#EAAA00] transition">AI Match</Link>
            <Link to="/opportunities" className="hover:text-[#EAAA00] transition">Opportunities</Link>
            <Link to="/community" className="hover:text-[#EAAA00] transition">Community</Link>
            <Link to="/about" className="hover:text-[#EAAA00] transition">About</Link>
            <Link to="/contact" className="hover:text-[#EAAA00] transition">Contact</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
