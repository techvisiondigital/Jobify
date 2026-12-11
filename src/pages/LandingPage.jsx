import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles, ArrowRight, LineChart, Award, ChevronDown,
  CheckCircle2, Bot, Star, Play, ShieldCheck, Check, CreditCard, Database, Search, Video
} from 'lucide-react';
import { TESTIMONIALS, FAQS, COMPANYS } from '../data/mockData';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';

export const LandingPage = () => {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { loginAsDemo, subscriptionTier, upgradeSubscription } = useAppState();

  const [activeFaq, setActiveFaq] = useState(null);
  const [isAnnual, setIsAnnual] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [showDemoVideo, setShowDemoVideo] = useState(false);
  const [demoStep, setDemoStep] = useState(0);
  const [loadingRole, setLoadingRole] = useState(null);

  const toggleFaq = (idx) => {
    setActiveFaq(activeFaq === idx ? null : idx);
  };

  const handleQuickLogin = async (role) => {
    const dest =
      role === 'candidate'
        ? '/candidate-dashboard'
        : role === 'recruiter'
          ? '/recruiter-dashboard'
          : '/admin-dashboard';

    try {
      setLoadingRole(role);
      await loginAsDemo(role);
      addToast(`Signed in to Jobify ${role === 'candidate' ? 'Job Seeker' : role === 'recruiter' ? 'Employer' : 'Super Admin'} Portal`, 'success');
      navigate(dest);
    } catch (err) {
      addToast(err.message || 'Demo login failed — verify credentials on Sign In page.', 'error');
      navigate('/auth');
    } finally {
      setLoadingRole(null);
    }
  };

  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    await upgradeSubscription(checkoutPlan.tier, isAnnual ? 'annual' : 'monthly');
    addToast(`Subscribed to Jobify ${checkoutPlan.name}!`, 'success');
    setCheckoutPlan(null);
  };

  const pricingPlans = [
    {
      tier: 'gold',
      name: 'Gold Plan',
      price: 1599,
      badge: 'Starter',
      color: 'border-slate-200 dark:border-navy-800 bg-white/40 dark:bg-navy-900/40',
      textColor: 'text-slate-800 dark:text-white',
      bullets: [
        "AI Resume Parser & Profile Auto-Fill",
        "Automated Daily/Weekly Job Alerts",
        "20 Priority Applications / Month",
        "Timed Skill Verification Tests",
        "Real-Time 8-Stage Application Tracker"
      ]
    },
    {
      tier: 'platinum',
      name: 'Platinum Plan',
      price: 3999,
      badge: 'Popular',
      color: 'border-brand-500 bg-gradient-to-tr from-brand-500/5 to-indigo-500/5 dark:from-brand-500/10 dark:to-indigo-500/10 scale-105 ring-2 ring-brand-500/20',
      textColor: 'text-slate-855 dark:text-white',
      bullets: [
        "Everything in Gold Included",
        "Employer Branding Page & Active Jobs",
        "Mini ATS Kanban (Screening -> HR -> Offered)",
        "Elasticsearch Boolean Candidate Search",
        "Resend & Twilio Automated Alerts",
        "100 Premium Candidate Unlock Credits"
      ]
    },
    {
      tier: 'diamond',
      name: 'Diamond Enterprise',
      price: 7999,
      badge: 'Scale',
      color: 'border-cyan-500 bg-gradient-to-tr from-cyan-500/5 to-blue-500/5 dark:from-cyan-500/10 dark:to-blue-500/10',
      textColor: 'text-slate-855 dark:text-white',
      bullets: [
        "Everything in Platinum Included",
        "AI Semantic Matching Candidate Ranks",
        "WebRTC In-Platform Video Screening Rooms",
        "Unlimited Passive Candidate DB Access",
        "Cloudflare R2 Zero-Egress Asset Storage",
        "Early Partner Launch Cohort Eligibility"
      ]
    }
  ];

  const walkthroughSteps = [
    {
      title: '1. Employee Portal — Dynamic Wizard & Resume Parsing',
      detail: 'Upload a PDF/DOCX resume to Cloudflare R2. Jobify stores only the secure URL, parses your education, experience, and skills into the multi-step Profile Builder, and tracks applications live.'
    },
    {
      title: '2. Employer Portal — Mini ATS & Boolean Search',
      detail: 'Customize your public company branding page, post roles with mandatory vs. optional skills and custom screening questions, search passive candidates with AND/OR/NOT boolean queries, and move applicants through Screening -> Technical -> HR -> Offered.'
    },
    {
      title: '3. Super Admin & Storage Monitor — 23 GB MVP Scale',
      detail: 'Verify corporate partners, block fraudulent accounts, resolve support tickets, moderate flagged listings, and monitor the 200 companies / 15,000 seekers / 2,000 jobs capacity plan on Cloudflare R2 vs AWS S3.'
    }
  ];

  return (
    <div className="flex flex-col gap-24 py-6 overflow-hidden">
      {/* ABOVE THE FOLD SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full grid grid-cols-1 lg:grid-cols-12 gap-12 items-center pt-8 z-10 relative">
        <div className="glow-mesh glow-blue top-[-20%] left-[-20%] w-[60%] h-[60%] opacity-15" />

        {/* Left Intro Panel */}
        <div className="lg:col-span-7 flex flex-col gap-6 text-left items-start">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-brand-500/30 bg-brand-500/5 dark:bg-brand-500/10 text-brand-650 dark:text-brand-400 text-xs font-bold"
          >
            <Sparkles className="w-4 h-4 text-brand-500 animate-pulse" />
            Jobify: Three-Portal Career &amp; Hiring Platform
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.08] text-slate-850 dark:text-white"
          >
            Match Talent. <br />
            Verify Skills.{' '}
            <span className="bg-gradient-to-r from-brand-600 via-indigo-500 to-cyan-500 bg-clip-text text-transparent">
              Hire Faster.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-sm sm:text-base text-slate-500 dark:text-slate-400 max-w-xl leading-relaxed"
          >
            Jobify unifies Job Seeker, Employer, and Super Admin portals with instant PDF/DOCX resume auto-fill, Elasticsearch geo-radius &amp; boolean discovery, Kanban mini-ATS tracking, WebRTC interviews, and Cloudflare R2 / S3 object storage.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="flex flex-wrap gap-4 mt-2"
          >
            <button
              onClick={() => navigate('/jobs')}
              className="px-7 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-brand-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
            >
              Explore Jobify Board
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowDemoVideo(true)}
              className="px-7 py-3.5 rounded-2xl border border-slate-200 dark:border-navy-800 bg-white/40 dark:bg-navy-900/40 hover:bg-slate-100 dark:hover:bg-navy-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-all"
            >
              <Play className="w-4 h-4 text-brand-500 fill-current" />
              Platform Walkthrough
            </button>
          </motion.div>

          <div className="grid grid-cols-2 gap-x-8 gap-y-2 mt-4 text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> AI Resume Auto-Fill</div>
            <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Boolean &amp; Radius Search</div>
            <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Mini ATS Kanban Pipeline</div>
            <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Cloudflare R2 / S3 Storage</div>
          </div>
        </div>

        {/* Right Auth Glassmorphic Card */}
        <div className="lg:col-span-5 relative w-full flex items-center justify-center">
          <div className="glow-mesh glow-purple bottom-[-20%] right-[-20%] w-[60%] h-[60%] opacity-15" />

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="w-full max-w-sm rounded-3xl border border-slate-200/80 dark:border-navy-850 bg-white/80 dark:bg-navy-900/40 backdrop-blur-2xl p-6 shadow-2xl flex flex-col gap-6 relative"
          >
            <div className="absolute top-0 right-8 transform -translate-y-1/2 bg-brand-600 text-white text-[9px] uppercase font-black px-2.5 py-1 rounded-full shadow">
              Instant Demo Access
            </div>

            <div className="text-left">
              <h3 className="text-base font-extrabold text-slate-850 dark:text-white">Enter a Jobify Portal</h3>
              <p className="text-[10px] text-slate-450 mt-1 leading-snug">
                Jump straight into any of the three role-secured portals with one click, or sign in with OTP verification.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              {[
                { role: 'candidate', label: 'Employee (Job Seeker) Portal', desc: 'Profile wizard, resume auto-fill, job alerts, tracker', color: 'border-blue-200 hover:border-blue-500 bg-blue-500/5 hover:bg-blue-500/10 text-blue-600 dark:text-blue-400' },
                { role: 'recruiter', label: 'Employer (Recruiter) Portal', desc: 'Branding page, mini ATS Kanban, boolean DB search, billing', color: 'border-emerald-200 hover:border-emerald-500 bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
                { role: 'admin', label: 'Super Admin Portal', desc: 'Verify companies, moderation queue, 23GB R2/S3 monitor', color: 'border-purple-200 hover:border-purple-500 bg-purple-500/5 hover:bg-purple-500/10 text-purple-600 dark:text-purple-400' }
              ].map((opt) => (
                <button
                  key={opt.role}
                  disabled={loadingRole !== null}
                  onClick={() => handleQuickLogin(opt.role)}
                  className={`w-full p-3.5 rounded-2xl border text-left flex flex-col gap-0.5 transition-all hover:scale-[1.01] hover:shadow-md disabled:opacity-60 ${opt.color}`}
                >
                  <span className="text-[11px] font-bold tracking-tight">
                    {loadingRole === opt.role ? 'Signing in...' : opt.label}
                  </span>
                  <span className="text-[9px] text-slate-500 dark:text-slate-400 truncate">{opt.desc}</span>
                </button>
              ))}
            </div>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-slate-150 dark:border-navy-850" />
              <span className="flex-shrink mx-3 text-[9px] text-slate-400 uppercase font-semibold">Email / SMS OTP Ready</span>
              <div className="flex-grow border-t border-slate-150 dark:border-navy-850" />
            </div>

            <div className="text-center">
              <Link to="/auth" className="text-xs font-bold text-brand-500 hover:underline">
                Sign in with Email, Google, or OTP →
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* COMPANYS TRUST PILOT */}
      <section className="border-y border-slate-200/50 dark:border-navy-800/40 py-10 bg-slate-100/30 dark:bg-navy-950/20">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-6">Verified Employer Branding Pages on Jobify</p>
          <div className="flex flex-wrap items-center justify-center gap-8 md:gap-16">
            {COMPANYS.map((company, idx) => (
              <Link
                key={idx}
                to={`/companies/${company.slug}`}
                className="flex items-center gap-2 text-slate-450 dark:text-slate-500 hover:text-brand-500 dark:hover:text-brand-400 transition-colors"
              >
                <span className="text-xl md:text-2xl font-bold font-mono">{company.logo}</span>
                <span className="text-xs font-semibold tracking-wider">{company.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* DYNAMIC SCANNER INTERACTIVE VISUAL */}
      <section className="max-w-5xl mx-auto px-4 w-full z-10">
        <div className="border border-slate-250/60 dark:border-navy-850 bg-slate-100/50 dark:bg-navy-900/30 rounded-3xl p-6 md:p-8 flex flex-col md:flex-row items-center gap-8 shadow-2xl relative overflow-hidden">
          <div className="flex-1 flex flex-col gap-4 text-left">
            <div className="w-10 h-10 rounded-xl bg-brand-500/10 flex items-center justify-center text-brand-600">
              <Bot className="w-5 h-5 animate-pulse" />
            </div>
            <h3 className="text-2xl font-extrabold text-slate-850 dark:text-white leading-tight">
              Instant Resume Parser &amp; Object Storage
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Upload a PDF or DOCX resume to Jobify. Files go straight to Cloudflare R2—storing only the secure URL in our primary database while auto-filling your profile skills, education, and experience.
            </p>
            <div className="flex flex-col gap-2.5 mt-2">
              {[
                "Automatic PDF/DOCX extraction into Profile Builder",
                "Zero raw binary files inside PostgreSQL / Firestore",
                "Real-time ATS keyword gap analysis & match gauge"
              ].map((f) => (
                <div key={f} className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-350">
                  <CheckCircle2 className="w-4 h-4 text-emerald-555" />
                  {f}
                </div>
              ))}
            </div>
          </div>

          {/* Simulated scan line PDF card */}
          <div className="w-full md:w-80 h-56 rounded-2xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 p-4 shadow-xl flex flex-col justify-between relative overflow-hidden group">
            <div className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-brand-500 to-transparent animate-laser shadow-lg shadow-brand-500/55" />

            <div className="flex items-center justify-between border-b border-slate-100 dark:border-navy-900 pb-2">
              <div className="flex items-center gap-2">
                <div className="w-3.5 h-3.5 rounded bg-rose-500 flex items-center justify-center text-[8px] font-bold text-white">PDF</div>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">candidate_resume_2026.pdf</span>
              </div>
              <span className="text-[9px] font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded">R2 URL Saved</span>
            </div>

            <div className="flex-1 py-4 flex flex-col justify-center gap-2 text-left">
              <div className="h-2.5 bg-slate-100 dark:bg-navy-900 rounded-full w-3/4 animate-pulse" />
              <div className="h-2.5 bg-slate-100 dark:bg-navy-900 rounded-full w-5/6 animate-pulse" style={{ animationDelay: '150ms' }} />
              <div className="h-2.5 bg-slate-100 dark:bg-navy-900 rounded-full w-1/2 animate-pulse" style={{ animationDelay: '300ms' }} />
            </div>

            <div className="flex items-center justify-between border-t border-slate-150 dark:border-navy-900 pt-2 text-[9px] font-semibold text-slate-400">
              <span>Auto-populated: React, Java, Pune</span>
              <span className="text-brand-500 font-extrabold">88% ATS Match</span>
            </div>
          </div>
        </div>
      </section>

      {/* BENTO GRID VALUE FEATURES */}
      <section className="max-w-7xl mx-auto px-4 w-full flex flex-col gap-12">
        <div className="text-center max-w-xl mx-auto flex flex-col gap-2">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-850 dark:text-white">Complete Jobify Architecture</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Built for Job Seekers, Employers, and Super Admins on a scalable cloud stack.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          {[
            {
              title: "Elasticsearch Boolean & Radius Search",
              desc: "Filter jobs by location radius, salary brackets, experience, and exact phrases—or run AND/OR/NOT candidate database queries in milliseconds.",
              icon: Search, color: "from-blue-500/10 to-indigo-500/10 text-blue-500", span: "md:col-span-1"
            },
            {
              title: "Mini ATS Kanban Pipeline",
              desc: "Move applicants cleanly across Applied, Viewed, Shortlisted, Screening, Technical, HR, Offered, and Rejected with notes and instant notifications.",
              icon: LineChart, color: "from-emerald-500/10 to-teal-500/10 text-emerald-555", span: "md:col-span-1"
            },
            {
              title: "Timed Skill Verification Tests",
              desc: "Standardized Coding, Language, and Cognitive quizzes grant Verified Badges surfaced across candidate profiles and recruiter cards.",
              icon: Award, color: "from-amber-500/10 to-orange-500/10 text-amber-500", span: "md:col-span-1"
            },
            {
              title: "23 GB MVP Cloud Storage & Admin Monitor",
              desc: "Track 200 companies, 15,000 seekers, and 2,000 jobs across Cloudflare R2 (zero egress fees) and PostgreSQL (Neon).",
              icon: Database, color: "from-purple-500/10 to-pink-500/10 text-purple-500", span: "md:col-span-2"
            },
            {
              title: "WebRTC Screening Rooms & AI Matching",
              desc: "Conduct and record in-platform video interviews and rank passive candidates with AI semantic skill matching.",
              icon: Video, color: "from-cyan-500/10 to-blue-500/10 text-cyan-500", span: "md:col-span-1"
            }
          ].map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <div
                key={idx}
                className={`${feat.span} border border-slate-200/60 dark:border-navy-800/40 bg-white/50 dark:bg-navy-900/30 rounded-3xl p-6 shadow-sm flex flex-col justify-between hover:border-brand-500/40 dark:hover:border-brand-400/40 transition-all duration-350`}
              >
                <div className={`w-11 h-11 rounded-2xl bg-gradient-to-tr ${feat.color} flex items-center justify-center mb-6`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-850 dark:text-white mb-2">{feat.title}</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{feat.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* SUBSCRIPTION PLANS SECTION */}
      <section className="max-w-7xl mx-auto px-4 w-full flex flex-col gap-12 z-10 relative">
        <div className="text-center max-w-xl mx-auto flex flex-col gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 text-[10px] font-bold mx-auto">
            <CreditCard className="w-3.5 h-3.5" />
            Early Partner Employers: 6–12 Months Free Launch Access
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-850 dark:text-white">Jobify Growth Plans</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Unlock premium candidate database credits, semantic matching, and WebRTC screening rooms.
          </p>

          <div className="flex items-center justify-center gap-3 mt-4">
            <span className={`text-xs font-bold ${!isAnnual ? 'text-brand-500' : 'text-slate-400'}`}>Monthly</span>
            <button
              onClick={() => setIsAnnual(!isAnnual)}
              aria-label="Toggle annual billing"
              className="w-12 h-6.5 rounded-full p-1 bg-brand-600 cursor-pointer flex items-center"
            >
              <div className={`w-4.5 h-4.5 rounded-full bg-white transition-transform ${isAnnual ? 'translate-x-5.5' : ''}`} />
            </button>
            <span className={`text-xs font-bold flex items-center gap-1.5 ${isAnnual ? 'text-brand-500' : 'text-slate-400'}`}>
              Annual
              <span className="bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full text-[9px] font-black">Save 20%</span>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch pt-6 text-left">
          {pricingPlans.map((plan) => {
            const displayPrice = isAnnual ? Math.floor(plan.price * 0.8) : plan.price;
            const isCurrent = subscriptionTier === plan.tier;

            return (
              <div
                key={plan.tier}
                className={`border rounded-3xl p-6 md:p-8 flex flex-col justify-between gap-8 transition-all duration-350 shadow-lg ${plan.color}`}
              >
                <div className="flex flex-col gap-4">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-extrabold px-3 py-1 rounded-full bg-slate-100 dark:bg-navy-850 text-slate-500 uppercase tracking-wider">{plan.badge}</span>
                    {isCurrent && (
                      <span className="bg-emerald-500 text-white text-[9px] font-black px-2.5 py-1 rounded-full shadow flex items-center gap-1">
                        <Check className="w-3 h-3" /> Active Plan
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className={`text-lg font-bold ${plan.textColor}`}>{plan.name}</h3>
                    <div className="flex items-baseline gap-1 mt-2">
                      <span className="text-3xl sm:text-4xl font-extrabold text-slate-855 dark:text-white">₹{displayPrice}</span>
                      <span className="text-xs text-slate-400">/ {isAnnual ? 'year' : 'month'}</span>
                    </div>
                  </div>

                  <div className="h-px bg-slate-150 dark:bg-navy-850" />

                  <ul className="flex flex-col gap-3 text-xs font-semibold text-slate-600 dark:text-slate-350">
                    {plan.bullets.map((b, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <CheckCircle2 className="w-4.5 h-4.5 text-emerald-555 flex-shrink-0 mt-0.5" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  onClick={() => {
                    if (isCurrent) {
                      addToast('You are already on this Jobify plan!', 'info');
                    } else {
                      setCheckoutPlan({ ...plan, price: displayPrice });
                    }
                  }}
                  className={`w-full py-3.5 rounded-2xl font-bold text-xs shadow-md transition-all hover:scale-[1.01] active:scale-[0.99] ${
                    isCurrent
                      ? 'bg-slate-200 dark:bg-navy-800 text-slate-500 cursor-default'
                      : 'bg-brand-650 hover:bg-brand-700 text-white shadow-brand-500/10'
                  }`}
                >
                  {isCurrent ? 'Current Plan Tier' : `Upgrade to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* CHECKOUT DIALOG */}
      <AnimatePresence>
        {checkoutPlan && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCheckoutPlan(null)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: 'spring', damping: 20 }}
              className="w-full max-w-md rounded-3xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 p-6 shadow-3xl z-10 relative flex flex-col gap-6 text-left"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-navy-900 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-extrabold text-sm shadow">
                    J
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-slate-850 dark:text-white">Jobify Billing Checkout</h4>
                    <p className="text-[9px] text-slate-400">Merchant Account ID: mid_jobify2026</p>
                  </div>
                </div>
                <button
                  onClick={() => setCheckoutPlan(null)}
                  className="text-xs font-bold text-slate-400 hover:text-slate-650"
                >
                  Cancel
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-navy-900/40 border border-slate-150 dark:border-navy-850 flex justify-between items-center">
                <div>
                  <p className="text-[9px] uppercase font-bold text-slate-400">Selected Plan</p>
                  <p className="text-sm font-bold text-slate-800 dark:text-white mt-0.5">{checkoutPlan.name}</p>
                  <p className="text-[9.5px] text-slate-450 dark:text-slate-400 leading-snug">Instant invoice generation &amp; credit activation.</p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] uppercase font-bold text-slate-400">Total</p>
                  <p className="text-xl font-extrabold text-indigo-500 mt-0.5">₹{checkoutPlan.price}</p>
                  <p className="text-[8px] text-slate-400">/{isAnnual ? 'yearly' : 'monthly'}</p>
                </div>
              </div>

              <form onSubmit={handleCheckoutSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400">Name on Card</label>
                  <input
                    type="text"
                    defaultValue="Vansh Karnwal"
                    className="p-3 bg-slate-50/50 dark:bg-navy-900/40 border border-slate-200 dark:border-navy-800 rounded-xl outline-none text-xs text-slate-700 dark:text-slate-200 focus:border-brand-500"
                    required
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[9px] uppercase font-bold text-slate-400">Card Number</label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="4111 2222 3333 4444"
                      className="w-full p-3 bg-slate-50/50 dark:bg-navy-900/40 border border-slate-200 dark:border-navy-800 rounded-xl outline-none text-xs text-slate-700 dark:text-slate-200 focus:border-brand-500"
                      required
                    />
                    <CreditCard className="absolute right-3.5 top-3.5 w-4.5 h-4.5 text-slate-400" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] uppercase font-bold text-slate-400">Expiration</label>
                    <input
                      type="text"
                      placeholder="12/28"
                      className="p-3 bg-slate-50/50 dark:bg-navy-900/40 border border-slate-200 dark:border-navy-800 rounded-xl outline-none text-xs text-slate-700 dark:text-slate-200 focus:border-brand-500"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[9px] uppercase font-bold text-slate-400">CVV</label>
                    <input
                      type="text"
                      placeholder="382"
                      className="p-3 bg-slate-50/50 dark:bg-navy-900/40 border border-slate-200 dark:border-navy-800 rounded-xl outline-none text-xs text-slate-700 dark:text-slate-200 focus:border-brand-500"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-md shadow-indigo-500/10 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 mt-2"
                >
                  <ShieldCheck className="w-4 h-4 text-white" />
                  Confirm Demo Subscription (₹{checkoutPlan.price})
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* INTERACTIVE WALKTHROUGH MODAL */}
      <AnimatePresence>
        {showDemoVideo && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowDemoVideo(false)}
              className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-3xl rounded-3xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 p-6 md:p-8 shadow-3xl z-10 relative flex flex-col gap-6 text-left"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-navy-800 pb-4">
                <div>
                  <h4 className="text-base font-black text-slate-900 dark:text-white">Jobify Platform Walkthrough</h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Explore how the three portals, R2 object storage, and Elasticsearch interact.</p>
                </div>
                <button
                  onClick={() => setShowDemoVideo(false)}
                  className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-navy-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
                >
                  Close
                </button>
              </div>

              <div className="flex gap-2 flex-wrap">
                {walkthroughSteps.map((s, idx) => (
                  <button
                    key={s.title}
                    onClick={() => setDemoStep(idx)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                      demoStep === idx
                        ? 'bg-brand-600 text-white'
                        : 'bg-slate-100 dark:bg-navy-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Step {idx + 1}
                  </button>
                ))}
              </div>

              <div className="p-6 rounded-2xl bg-slate-50 dark:bg-navy-900/60 border border-slate-200/60 dark:border-navy-800 flex flex-col gap-3">
                <h5 className="text-sm font-extrabold text-slate-900 dark:text-white">{walkthroughSteps[demoStep].title}</h5>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{walkthroughSteps[demoStep].detail}</p>
              </div>

              <div className="flex justify-end gap-3">
                <button
                  onClick={() => {
                    setShowDemoVideo(false);
                    handleQuickLogin(demoStep === 0 ? 'candidate' : demoStep === 1 ? 'recruiter' : 'admin');
                  }}
                  className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  Open Live Portal <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* TESTIMONIALS */}
      <section className="max-w-7xl mx-auto px-4 w-full flex flex-col gap-12">
        <div className="text-center">
          <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-850 dark:text-white">Validated by Success</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">Hear from candidates, engineers, and recruiters using Jobify.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          {TESTIMONIALS.map((test) => (
            <div
              key={test.id}
              className="border border-slate-200/50 dark:border-navy-850 bg-white dark:bg-navy-900/40 rounded-3xl p-6 flex flex-col justify-between shadow-md hover:scale-[1.01] transition-transform"
            >
              <div className="flex gap-1 mb-4 text-amber-400">
                {[...Array(5)].map((_, i) => <Star key={i} className="w-4 h-4 fill-current" />)}
              </div>
              <p className="text-xs italic text-slate-650 dark:text-slate-350 leading-relaxed mb-6">&ldquo;{test.text}&rdquo;</p>
              <div className="flex items-center gap-3">
                <img src={test.avatar} alt={test.name} className="w-10 h-10 rounded-full object-cover" />
                <div>
                  <p className="text-xs font-bold text-slate-850 dark:text-white">{test.name}</p>
                  <p className="text-[9.5px] text-slate-450 dark:text-slate-400">{test.role}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQS */}
      <section className="max-w-3xl mx-auto px-4 w-full flex flex-col gap-8">
        <div className="text-center">
          <h2 className="text-2xl sm:text-4xl font-bold text-slate-850 dark:text-white">Frequently Asked Questions</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Clear answers on Jobify storage hygiene, ATS pipelines, and employer onboarding.</p>
        </div>

        <div className="flex flex-col gap-3 text-left">
          {FAQS.map((faq, idx) => (
            <div
              key={idx}
              className="border border-slate-200/60 dark:border-navy-800/40 bg-white/40 dark:bg-navy-900/30 backdrop-blur-md rounded-2xl overflow-hidden shadow-sm"
            >
              <button
                onClick={() => toggleFaq(idx)}
                className="w-full flex items-center justify-between p-5 text-left text-xs font-bold text-slate-800 dark:text-slate-200"
              >
                {faq.question}
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-350 ${activeFaq === idx ? 'rotate-180' : ''}`} />
              </button>
              {activeFaq === idx && (
                <div className="px-5 pb-5 pt-1 text-xs text-slate-500 dark:text-slate-350 leading-relaxed border-t border-slate-100 dark:border-navy-850">
                  {faq.answer}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
