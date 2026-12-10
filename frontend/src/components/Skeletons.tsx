import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Club } from '../types';

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="glass-panel rounded-3xl overflow-hidden p-5 space-y-4">
          <div className="h-36 rounded-2xl skeleton-shimmer" />
          <div className="flex items-center justify-between">
            <div className="h-5 w-20 rounded-lg skeleton-shimmer" />
            <div className="h-5 w-16 rounded-lg skeleton-shimmer" />
          </div>
          <div className="h-6 w-3/4 rounded-lg skeleton-shimmer" />
          <div className="space-y-2">
            <div className="h-3.5 w-full rounded skeleton-shimmer" />
            <div className="h-3.5 w-5/6 rounded skeleton-shimmer" />
          </div>
          <div className="pt-3 border-t border-white/10 flex justify-between">
            <div className="h-4 w-24 rounded skeleton-shimmer" />
            <div className="h-4 w-24 rounded skeleton-shimmer" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PageLoader() {
  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#FFFFFF] pt-28 px-4 sm:px-6 lg:px-10 max-w-7xl mx-auto space-y-6">
      <div className="h-10 w-64 rounded-xl skeleton-shimmer" />
      <div className="h-5 w-96 max-w-full rounded-lg skeleton-shimmer" />
      <CardGridSkeleton count={6} />
    </div>
  );
}

export function ErrorRetryBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="glass-panel rounded-3xl p-8 border-[#FF2D95]/35 text-center space-y-4 max-w-xl mx-auto">
      <div className="w-12 h-12 rounded-2xl bg-[#FF2D95]/15 border border-[#FF2D95]/40 flex items-center justify-center mx-auto text-[#FF2D95]">
        <AlertTriangle className="w-6 h-6" />
      </div>
      <div className="space-y-1">
        <h3 className="font-heading font-bold text-lg text-[#FFFFFF]">Unable to Load Data</h3>
        <p className="text-xs sm:text-sm text-[#B0B0B0]">{message}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl btn-cerulean text-xs"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        <span>Retry Now</span>
      </button>
    </div>
  );
}

const CATEGORY_IMAGES: Record<string, string> = {
  coding: '/images/club_coding_robotics.jpg',
  'ai/ml': '/images/event_hackathon_arena.jpg',
  'data science': '/images/event_hackathon_arena.jpg',
  robotics: '/images/club_coding_robotics.jpg',
  dance: '/images/club_dance_stage.jpg',
  music: '/images/club_music_studio.jpg',
  photography: '/images/club_photography_arts.jpg',
  entrepreneurship: '/images/hero_campus_talent.jpg',
  sports: '/images/hero_campus_talent.jpg',
};

export function getClubImage(club?: Partial<Club> | null): string {
  if (club?.logo_url && (club.logo_url.startsWith('/') || club.logo_url.startsWith('http'))) {
    return club.logo_url;
  }
  const cat = (club?.category || '').trim().toLowerCase();
  return CATEGORY_IMAGES[cat] || '/images/hero_campus_talent.jpg';
}
