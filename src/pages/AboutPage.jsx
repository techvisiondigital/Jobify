import { Sparkles, Heart, Shield, Globe } from 'lucide-react';

export const AboutPage = () => {
  const values = [
    {
      icon: Heart,
      title: "Candidate-First Transparency",
      desc: "Real-time application stage tracking from Applied through Screening, Technical, HR, and Offered — no more black-box ghosting."
    },
    {
      icon: Shield,
      title: "Cloud-Native Storage Hygiene",
      desc: "Resumes, photos, and company media reside in Cloudflare R2 object storage while keeping our primary database lean with URLs only."
    },
    {
      icon: Globe,
      title: "Hyper-Fast Search & Micro-Niche Liquidity",
      desc: "Powered by Elasticsearch boolean & geo-radius matching and regional niche launches (such as Healthcare roles in Delhi) to ignite two-sided marketplace liquidity."
    }
  ];

  const milestones = [
    { year: "2024", title: "Core Architecture & Data Blueprint", desc: "Designed Jobify's three-portal architecture separating Employee, Employer, and Super Admin workflows." },
    { year: "2025", title: "AI Resume Parser & Storage Plan", desc: "Engineered PDF/DOCX extraction and modeled the 23 GB MVP object storage plan across 200 companies and 15,000 seekers." },
    { year: "2026", title: "Jobify Platform Evolution", desc: "Unified Elasticsearch boolean search, Resend/Twilio alerts, timed skill verification badges, and WebRTC screening rooms." }
  ];

  const team = [
    { name: "Vansh Karnwal", role: "CEO & Platform Architect", avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150" },
    { name: "Olivia Rhye", role: "VP of Product & Employer Experience", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150" },
    { name: "Marcus Vance", role: "Head of Search & Matching AI", avatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150" }
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-16 z-10 relative">
      {/* Hero Brand Section */}
      <section className="text-center flex flex-col items-center gap-4 pt-4">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-500/10 text-brand-650 dark:text-brand-400 text-[10px] font-bold">
          <Sparkles className="w-3.5 h-3.5" />
          About Jobify
        </div>
        <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-850 dark:text-white leading-tight">
          Built for High-Velocity Hiring &amp; Career Growth
        </h2>
        <p className="text-xs text-slate-550 dark:text-slate-400 max-w-lg mt-0.5 leading-relaxed">
          Jobify bridges talented job seekers and verified employers using AI resume parsing, millisecond boolean discovery, and transparent mini-ATS workflows.
        </p>
      </section>

      {/* Core values bento cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {values.map((val, i) => {
          const Icon = val.icon;
          return (
            <div
              key={i}
              className="border border-slate-200/60 dark:border-navy-800/40 bg-white/70 dark:bg-navy-900/40 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col gap-4 hover:border-brand-500/30 transition-colors"
            >
              <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-600 flex items-center justify-center flex-shrink-0">
                <Icon className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-850 dark:text-white mb-1.5">{val.title}</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-450 leading-relaxed">{val.desc}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Timeline Section */}
      <section className="flex flex-col gap-10">
        <h3 className="text-xl font-extrabold text-slate-850 dark:text-white text-center">Platform Milestones</h3>
        <div className="flex flex-col gap-8 max-w-xl mx-auto w-full relative pl-6 border-l border-slate-200 dark:border-navy-800">
          {milestones.map((ms, idx) => (
            <div key={idx} className="relative flex flex-col gap-1">
              <div className="absolute left-[-29.5px] top-1.5 w-2.5 h-2.5 rounded-full bg-brand-500 border-2 border-white dark:border-navy-950 shadow" />
              <span className="text-[10px] font-bold text-brand-500">{ms.year}</span>
              <h4 className="text-xs font-extrabold text-slate-800 dark:text-white">{ms.title}</h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-450 leading-relaxed mt-0.5">{ms.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Executive team profiles */}
      <section className="flex flex-col gap-10">
        <h3 className="text-xl font-extrabold text-slate-850 dark:text-white text-center">Leadership Team</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {team.map((user, i) => (
            <div
              key={i}
              className="border border-slate-200/60 dark:border-navy-800/40 bg-white/70 dark:bg-navy-900/40 backdrop-blur-xl rounded-3xl p-5 shadow-sm flex flex-col items-center text-center group"
            >
              <img src={user.avatar} alt={user.name} className="w-20 h-20 rounded-full object-cover mb-4 border border-slate-200/50 group-hover:scale-105 transition-transform duration-300 shadow-md" />
              <h4 className="text-xs font-bold text-slate-800 dark:text-white">{user.name}</h4>
              <p className="text-[9.5px] text-slate-450 mt-0.5">{user.role}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
