import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, Send, ShieldCheck, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';

const LEGAL_SECTIONS = {
  privacy: {
    title: 'Privacy & Data Architecture Policy',
    body: 'Jobify stores structured profile records in our primary database while uploading binary assets (PDF/DOCX resumes, candidate photos, and company logos/banners) exclusively to cloud object storage (Cloudflare R2). Only secure asset URLs are referenced in user records.'
  },
  terms: {
    title: 'Terms of Service',
    body: 'Employers must provide accurate role requirements and compensation ranges. Jobify reserves the right to moderate flagged listings, verify corporate domains, and suspend fraudulent accounts.'
  },
  security: {
    title: 'Security & Notification Compliance',
    body: 'Authentication uses signed JWT tokens with bcrypt-hashed credentials, OTP verification via Resend email and Twilio SMS gateways, and role-based access enforcement across Employee, Employer, and Super Admin portals.'
  }
};

export const Footer = () => {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [legalModal, setLegalModal] = useState(null);
  const { addToast } = useToast();

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;
    try {
      setSubmitting(true);
      await apiRequest('/contact/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() })
      });
      addToast('Subscribed to the Jobify weekly digest!', 'success');
      setEmail('');
    } catch (err) {
      addToast(err.message || 'Could not subscribe right now', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="border-t border-slate-200/55 dark:border-navy-800/40 bg-slate-50 dark:bg-navy-950/80 mt-auto transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Logo & Slogan */}
          <div className="flex flex-col gap-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-brand-600 to-cyan-500 flex items-center justify-center shadow-md">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <span className="font-extrabold text-lg tracking-tight text-slate-850 dark:text-white">
                Job<span className="text-brand-500">ify</span>
              </span>
            </Link>
            <p className="text-xs text-slate-550 dark:text-slate-400 leading-relaxed max-w-xs">
              Smart career and recruitment platform uniting job seekers, employers, and admins with AI resume parsing, Elasticsearch discovery, and cloud object storage.
            </p>
            <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              R2 / S3 URL-Only Asset Architecture
            </div>
          </div>

          {/* Platform Links */}
          <div>
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-4">Platform</h4>
            <ul className="flex flex-col gap-2.5">
              <li><Link to="/jobs" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">Advanced Job Search</Link></li>
              <li><Link to="/analyzer" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">AI Resume Analyzer</Link></li>
              <li><Link to="/skill-tests" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">Skill Verification Tests</Link></li>
              <li><Link to="/opportunities" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">Opportunities & Hackathons</Link></li>
              <li><Link to="/feed" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">Professional Feed</Link></li>
            </ul>
          </div>

          {/* Company & Portals */}
          <div>
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-4">Jobify Portals</h4>
            <ul className="flex flex-col gap-2.5">
              <li><Link to="/candidate-dashboard" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">Job Seeker Portal</Link></li>
              <li><Link to="/recruiter-dashboard" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">Employer & ATS Suite</Link></li>
              <li><Link to="/companies/stripe" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">Employer Branding Showcase</Link></li>
              <li><Link to="/about" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">About Jobify</Link></li>
              <li><Link to="/contact" className="text-xs text-slate-500 hover:text-brand-500 dark:text-slate-400 dark:hover:text-white transition-colors">Contact Support</Link></li>
            </ul>
          </div>

          {/* Newsletter */}
          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Jobify Digest</h4>
            <p className="text-[11px] text-slate-550 dark:text-slate-450 leading-relaxed">
              Get curated role matches, regional launch alerts, and skill verification updates in your inbox.
            </p>
            <form onSubmit={handleSubscribe} className="flex gap-2">
              <input
                type="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="flex-1 bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 text-xs px-3.5 py-2.5 rounded-xl outline-none text-slate-850 dark:text-slate-200 focus:border-brand-500 focus:ring-1 focus:ring-brand-500/20"
                required
              />
              <button
                type="submit"
                disabled={submitting}
                aria-label="Subscribe to newsletter"
                className="p-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white transition-colors shadow-md shadow-brand-500/10 flex items-center justify-center"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>

        <div className="h-px bg-slate-200 dark:bg-navy-850 my-8" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-400 dark:text-slate-400">
          <p>© 2026 Jobify. All rights reserved.</p>
          <div className="flex items-center gap-4">
            <button type="button" onClick={() => setLegalModal('privacy')} className="hover:text-slate-700 dark:hover:text-white transition-colors">
              Privacy Policy
            </button>
            <button type="button" onClick={() => setLegalModal('terms')} className="hover:text-slate-700 dark:hover:text-white transition-colors">
              Terms of Service
            </button>
            <button type="button" onClick={() => setLegalModal('security')} className="hover:text-slate-700 dark:hover:text-white transition-colors">
              Security & Storage
            </button>
          </div>
        </div>
      </div>

      {legalModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm" onClick={() => setLegalModal(null)}>
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-md w-full rounded-3xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 p-6 shadow-2xl flex flex-col gap-3 text-left"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">{LEGAL_SECTIONS[legalModal].title}</h4>
              <button onClick={() => setLegalModal(null)} className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{LEGAL_SECTIONS[legalModal].body}</p>
          </div>
        </div>
      )}
    </footer>
  );
};
