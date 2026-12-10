import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import api from '../services/api';
import { Certificate } from '../types';

export default function CertificateViewerModal({
  certificate,
  onClose,
}: {
  certificate: Certificate | null;
  onClose: () => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!certificate) return;
    let active = true;
    let createdUrl: string | null = null;
    setBlobUrl(null);
    setError(null);

    api
      .get(`/certificates/${certificate.id}/file`, { responseType: 'blob' })
      .then((res) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(res.data);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        if (active) setError('Unable to load certificate file.');
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [certificate]);

  if (!certificate) return null;

  const isPdf = certificate.mime_type?.includes('pdf') || certificate.original_filename.toLowerCase().endsWith('.pdf');

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-[#0A0A0A] text-[#FFFFFF] border border-white/15 overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-white/10 bg-[#0A0A0A] text-[#FFFFFF] flex items-center justify-between gap-4">
          <div>
            <h3 className="font-heading font-semibold text-lg">{certificate.title}</h3>
            <p className="text-xs text-[#B0B0B0]">
              {certificate.issuing_organization} · {certificate.related_skill}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {blobUrl && (
              <a
                href={blobUrl}
                download={certificate.original_filename}
                className="px-3 py-1.5 rounded-xl btn-cerulean font-semibold text-xs flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-white/10 text-[#B0B0B0] hover:text-[#FFFFFF]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="p-4 bg-[#0A0A0A] min-h-[380px] flex items-center justify-center">
          {error ? (
            <p className="text-sm text-[#FF2D95] font-semibold">{error}</p>
          ) : !blobUrl ? (
            <p className="text-sm text-[#B0B0B0]">Loading secure document...</p>
          ) : isPdf ? (
            <iframe
              src={blobUrl}
              title={certificate.title}
              className="w-full h-[65vh] rounded-xl border border-white/15"
            />
          ) : (
            <img
              src={blobUrl}
              alt={certificate.title}
              className="max-h-[65vh] rounded-xl object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}
