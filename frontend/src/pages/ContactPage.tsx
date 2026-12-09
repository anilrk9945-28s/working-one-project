import React, { useEffect, useState } from 'react';
import { Mail, MapPin, MessageSquare, Send } from 'lucide-react';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import api, { getErrorMessage } from '../services/api';

export default function ContactPage() {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [supportEmail, setSupportEmail] = useState('support@clubconnect.campus');
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .get<{ support_email?: string }>('/public/stats')
      .then((res) => {
        if (res.data.support_email) {
          setSupportEmail(res.data.support_email);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user) {
      setName((prev) => prev || user.full_name || '');
      setEmail((prev) => prev || user.email || '');
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    setSubmitting(true);
    try {
      const res = await api.post<{
        message: string;
        email_sent?: boolean;
        email_status?: string;
        saved_to_reports?: boolean;
      }>('/contact', {
        name,
        email,
        subject,
        description,
      });
      setSubject('');
      setDescription('');
      const detail = res.data.email_sent
        ? `Email delivered to ${supportEmail}.`
        : res.data.saved_to_reports
        ? `Saved for administrators. (${res.data.email_status || 'Email pending SMTP password setup'})`
        : res.data.email_status || res.data.message;
      setStatus({ type: 'ok', text: `${res.data.message} ${detail}` });
    } catch (err) {
      setStatus({ type: 'err', text: getErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#DDE3E8] text-[#3A0F34]">
      <Navbar />
      <header className="bg-[#3A0F34] text-[#DDE3E8] pt-36 pb-14 px-4 sm:px-6 rounded-b-[2rem] shadow-lg">
        <div className="max-w-5xl mx-auto">
          <span className="text-xs uppercase tracking-widest text-[#EAAA00] font-semibold">
            Support &amp; Partnerships
          </span>
          <h1 className="font-heading font-extrabold text-3xl sm:text-5xl mt-1">
            Get in <span className="text-[#EAAA00]">Touch</span>
          </h1>
          <p className="text-sm text-[#DDE3E8]/80 leading-relaxed max-w-2xl mt-2">
            Questions about onboarding your college club, verifying certificates, or partnering on
            campus events? Reach out to the Club Connect team.
          </p>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-panel rounded-2xl p-5 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#3A0F34] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5 text-[#EAAA00]" />
            </div>
            <div>
              <div className="text-xs text-[#3A0F34]/65 font-semibold">Campus Support Desk</div>
              <div className="text-sm font-bold text-[#3A0F34]">{supportEmail}</div>
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-5 flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-[#3A0F34] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5 text-[#EAAA00]" />
            </div>
            <div>
              <div className="text-xs text-[#3A0F34]/65 font-semibold">Student Innovation Center</div>
              <div className="text-sm font-bold text-[#3A0F34]">Academic Block B, Room 204</div>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 glass-panel rounded-3xl p-6 sm:p-8 space-y-4"
        >
          <div className="flex items-center gap-2 font-heading font-bold text-xl text-[#3A0F34]">
            <MessageSquare className="w-5 h-5 text-[#EAAA00]" />
            <span>Send Feedback or Inquiry</span>
          </div>

          {status && (
            <div
              className={`p-3 rounded-xl text-xs font-medium border ${
                status.type === 'ok'
                  ? 'bg-[#EAAA00]/20 border-[#EAAA00] text-[#3A0F34]'
                  : 'bg-[#3A0F34] border-[#3A0F34] text-[#DDE3E8]'
              }`}
            >
              {status.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1.5">Your Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-4 py-2.5 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 focus:outline-none focus:border-[#EAAA00]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1.5">Your Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-4 py-2.5 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 focus:outline-none focus:border-[#EAAA00]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1.5">Subject *</label>
            <input
              type="text"
              required
              minLength={3}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Club onboarding or platform suggestion"
              className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-4 py-2.5 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 focus:outline-none focus:border-[#EAAA00]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#3A0F34]/80 mb-1.5">Message *</label>
            <textarea
              required
              minLength={5}
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Share details with the admin team..."
              className="w-full rounded-xl bg-white/80 border border-[#3A0F34]/20 px-4 py-2.5 text-sm text-[#3A0F34] placeholder:text-[#3A0F34]/45 focus:outline-none focus:border-[#EAAA00]"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-3 rounded-xl btn-marigold font-nav font-bold text-sm flex items-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Sending...' : 'Send Message'}</span>
          </button>
        </form>
      </main>
    </div>
  );
}
