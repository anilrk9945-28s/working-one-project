interface StatusBadgeProps {
  status: string;
}

const STATUS_STYLES: Record<string, string> = {
  Open: 'bg-[#EAAA00]/20 text-[#3A0F34] border-[#EAAA00]/60',
  Approved: 'bg-[#3A0F34] text-[#EAAA00] border-[#3A0F34]',
  Verified: 'bg-[#3A0F34] text-[#EAAA00] border-[#3A0F34]',
  Selected: 'bg-[#EAAA00] text-[#3A0F34] border-[#EAAA00] font-bold',
  Accepted: 'bg-[#EAAA00] text-[#3A0F34] border-[#EAAA00] font-bold',
  Applied: 'bg-[#3A0F34]/15 text-[#3A0F34] border-[#3A0F34]/30',
  Resolved: 'bg-[#3A0F34] text-[#DDE3E8] border-[#3A0F34]',
  Shortlisted: 'bg-[#EAAA00]/25 text-[#3A0F34] border-[#EAAA00]/70',
  'Under Review': 'bg-[#3A0F34]/12 text-[#3A0F34] border-[#3A0F34]/25',
  'In Review': 'bg-[#3A0F34]/12 text-[#3A0F34] border-[#3A0F34]/25',
  Pending: 'bg-[#EAAA00]/15 text-[#3A0F34] border-[#EAAA00]/45',
  Closed: 'bg-[#3A0F34]/10 text-[#3A0F34]/75 border-[#3A0F34]/20',
  Filled: 'bg-[#3A0F34]/20 text-[#3A0F34] border-[#3A0F34]/35',
  Withdrawn: 'bg-[#3A0F34]/10 text-[#3A0F34]/60 border-[#3A0F34]/15',
  Dismissed: 'bg-[#3A0F34]/10 text-[#3A0F34]/60 border-[#3A0F34]/15',
  Rejected: 'bg-[#3A0F34]/85 text-[#DDE3E8] border-[#3A0F34]',
};

export default function StatusBadge({ status }: StatusBadgeProps) {
  const cls = STATUS_STYLES[status] || 'bg-[#3A0F34]/10 text-[#3A0F34] border-[#3A0F34]/25';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}
    >
      {status}
    </span>
  );
}
