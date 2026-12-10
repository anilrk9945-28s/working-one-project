interface StatusBadgeProps {
  status: string;
}

const STATUS_STYLES: Record<string, string> = {
  Open: 'bg-[#007BA7]/20 text-[#FFFFFF] border-[#007BA7]/60',
  Approved: 'bg-[#007BA7] text-[#FFFFFF] border-[#007BA7]',
  Verified: 'bg-[#007BA7] text-[#FFFFFF] border-[#007BA7]',
  Selected: 'bg-[#FF2D95] text-[#FFFFFF] border-[#FF2D95] font-bold',
  Accepted: 'bg-[#FF2D95] text-[#FFFFFF] border-[#FF2D95] font-bold',
  Applied: 'bg-[#007BA7]/20 text-[#FFFFFF] border-[#007BA7]/45',
  Resolved: 'bg-[#007BA7]/25 text-[#FFFFFF] border-[#007BA7]/60',
  Shortlisted: 'bg-[#FF2D95]/20 text-[#FFFFFF] border-[#FF2D95]/60',
  'Under Review': 'bg-white/10 text-[#B0B0B0] border-white/20',
  'In Review': 'bg-white/10 text-[#B0B0B0] border-white/20',
  Pending: 'bg-[#007BA7]/15 text-[#B0B0B0] border-[#007BA7]/40',
  Closed: 'bg-white/5 text-[#B0B0B0] border-white/15',
  Filled: 'bg-white/10 text-[#FFFFFF] border-white/25',
  Withdrawn: 'bg-white/5 text-[#B0B0B0] border-white/10',
  Dismissed: 'bg-white/5 text-[#B0B0B0] border-white/10',
  Rejected: 'bg-[#FF2D95]/15 text-[#FF2D95] border-[#FF2D95]/45',
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  const cls = STATUS_STYLES[status] || 'bg-white/10 text-[#FFFFFF] border-white/20';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}
    >
      {status}
    </span>
  );
}
