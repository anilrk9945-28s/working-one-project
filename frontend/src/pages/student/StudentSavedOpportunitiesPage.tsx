import { useEffect, useState } from 'react';
import { Bookmark, ExternalLink } from 'lucide-react';
import DashboardLayout from '../../components/DashboardLayout';
import api from '../../services/api';
import { Opportunity } from '../../types';

interface SavedRow {
  id: number;
  opportunity: Opportunity;
}

export default function StudentSavedOpportunitiesPage() {
  const [saved, setSaved] = useState<SavedRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSaved = async () => {
    setLoading(true);
    try {
      const res = await api.get<{ saved_opportunities: SavedRow[] }>('/opportunities/saved');
      setSaved(res.data.saved_opportunities);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSaved();
  }, []);

  const unsave = async (oppId: number) => {
    await api.post(`/opportunities/${oppId}/save`);
    loadSaved();
  };

  return (
    <DashboardLayout
      title="Saved Opportunities"
      subtitle="Bookmarked hackathons, internships, workshops, and competitions"
    >
      {loading ? (
        <div className="glass-panel rounded-3xl p-8 text-center text-sm text-[#B0B0B0]">
          Loading saved opportunities...
        </div>
      ) : saved.length === 0 ? (
        <div className="glass-panel rounded-3xl p-10 text-center text-sm text-[#B0B0B0]">
          No bookmarked opportunities yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {saved.map(
            (row) =>
              row.opportunity && (
                <div key={row.id} className="glass-panel rounded-3xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="inline-block px-2 py-0.5 rounded bg-[#007BA7]/20 border border-[#007BA7]/45 text-[#FFFFFF] text-[11px] font-bold">
                        {row.opportunity.category}
                      </span>
                      <h3 className="font-heading font-bold text-lg text-[#FFFFFF] mt-1">
                        {row.opportunity.title}
                      </h3>
                      <p className="text-xs text-[#B0B0B0]">{row.opportunity.organizer}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => unsave(row.opportunity.id)}
                      className="p-2 rounded-xl bg-[#FF2D95]/15 border border-[#FF2D95]/45 text-[#FF2D95] hover:bg-[#FF2D95] hover:text-[#FFFFFF] transition"
                      title="Remove bookmark"
                    >
                      <Bookmark className="w-4 h-4" fill="currentColor" />
                    </button>
                  </div>
                  <p className="text-xs text-[#B0B0B0]">{row.opportunity.description}</p>
                  <div className="flex items-center justify-between text-xs text-[#B0B0B0] pt-2 border-t border-white/10">
                    <span>Deadline: {row.opportunity.registration_deadline}</span>
                    {row.opportunity.registration_link && (
                      <a
                        href={row.opportunity.registration_link}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#007BA7] font-bold flex items-center gap-1 hover:text-[#FF2D95] transition"
                      >
                        Register <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              )
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
