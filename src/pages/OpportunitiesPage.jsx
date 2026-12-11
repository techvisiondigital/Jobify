import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, Award, Clock, ArrowRight, Sparkles, Tag, CheckCircle2 } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';

const rebrandText = (text = '') =>
  String(text)
    .replace(/JobSphere AI/gi, 'Jobify AI')
    .replace(/JobSphere/gi, 'Jobify')
    .replace(/SphereHack/gi, 'JobifyHack')
    .replace(/SphereAI/gi, 'Jobify AI')
    .replace(/HireSphere/gi, 'Jobify');

export const OpportunitiesPage = () => {
  const { opportunities, registerOpportunity } = useAppState();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'internship' | 'hackathon' | 'competition' | 'mentorship' | 'workshop'
  const [strategyFilter, setStrategyFilter] = useState('all'); // 'all' | 'partner' | 'niche'
  const [registeredLocal, setRegisteredLocal] = useState([]);

  const tabs = [
    { id: 'all', label: 'All Events' },
    { id: 'internship', label: 'Internships' },
    { id: 'hackathon', label: 'Hackathons' },
    { id: 'competition', label: 'Competitions' },
    { id: 'mentorship', label: 'Mentorship' },
    { id: 'workshop', label: 'Workshops' }
  ];

  const getLaunchTags = (opp) => {
    const niche =
      opp.niche ||
      opp.nicheCategory ||
      (opp.type === 'hackathon'
        ? 'AI & Cloud Niche'
        : opp.type === 'internship'
          ? 'Product & UX Cohort'
          : opp.type === 'mentorship'
            ? 'Startup Founders'
            : null);

    const isPartner =
      opp.isPartner ||
      opp.sourceType === 'partner' ||
      String(opp.organizer || '').toLowerCase().includes('partner') ||
      String(opp.organizer || '').toLowerCase().includes('stripe') ||
      String(opp.organizer || '').toLowerCase().includes('google');

    const sourceLabel =
      opp.sourceType === 'aggregated'
        ? 'Seeded Program'
        : isPartner
          ? 'Early Partner Event'
          : 'Jobify Launchpad';

    return { niche, isPartner, sourceLabel };
  };

  const filteredOpps = opportunities.filter((opp) => {
    if (activeTab !== 'all' && opp.type !== activeTab) return false;
    const { niche, isPartner } = getLaunchTags(opp);
    if (strategyFilter === 'partner') return isPartner;
    if (strategyFilter === 'niche') return Boolean(niche);
    return true;
  });

  const handleRegister = async (opp) => {
    const title = rebrandText(opp.title);
    try {
      const res = await registerOpportunity(opp.id);
      setRegisteredLocal((prev) => Array.from(new Set([...prev, opp.id])));
      if (res?.alreadyRegistered) {
        addToast(`You are already registered for ${title}.`, 'info');
      } else {
        addToast(`Successfully registered for ${title}!`, 'success');
      }
    } catch (err) {
      addToast(err.message || 'Registration failed', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-8 z-10 relative">
      {/* Headings */}
      <div className="text-center flex flex-col items-center gap-2">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold uppercase tracking-wider">
          <Award className="w-3.5 h-3.5" />
          Jobify Launchpad & Partner Events
        </div>
        <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white leading-tight">
          Career Opportunities & Partner Challenges
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-xl mt-0.5 leading-relaxed">
          Join micro-niche hiring sprints, technical challenges, internships, and mentorship programs hosted with Jobify Early Partner employers.
        </p>
      </div>

      {/* Category & Launch Strategy Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 dark:border-navy-800 pb-2">
        <div className="flex gap-1 overflow-x-auto no-scrollbar scroll-smooth">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 text-xs font-bold transition-all relative border-b-2 whitespace-nowrap ${
                activeTab === tab.id
                  ? 'text-brand-600 dark:text-brand-400 border-brand-500 font-extrabold'
                  : 'text-slate-500 border-transparent hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 pb-2 md:pb-0">
          {[
            { id: 'all', label: 'All Channels' },
            { id: 'partner', label: 'Partner Events' },
            { id: 'niche', label: 'Micro-Niche Focus' }
          ].map((pill) => (
            <button
              key={pill.id}
              onClick={() => setStrategyFilter(pill.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all ${
                strategyFilter === pill.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grid listing */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence mode="popLayout">
          {filteredOpps.map((opp) => {
            const { niche, isPartner, sourceLabel } = getLaunchTags(opp);
            const title = rebrandText(opp.title);
            const organizer = rebrandText(opp.organizer);
            const isRegistered = registeredLocal.includes(opp.id);

            return (
              <motion.div
                key={opp.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ type: 'spring', damping: 20, stiffness: 250 }}
                className="border border-slate-200/70 dark:border-navy-800/50 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl overflow-hidden shadow-sm flex flex-col justify-between hover:border-brand-500/40 hover:scale-[1.01] transition-all duration-300 relative group"
              >
                {/* Highlight gradient banner */}
                <div className={`h-28 bg-gradient-to-tr ${opp.bannerColor || 'from-brand-600 to-indigo-600'} relative p-4 flex flex-col justify-between text-white`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9.5px] uppercase font-extrabold tracking-widest px-2 py-0.5 rounded bg-white/20 border border-white/10">
                      {opp.type}
                    </span>
                    <span
                      className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                        isPartner
                          ? 'bg-emerald-400/25 text-white border border-emerald-200/30'
                          : 'bg-black/25 text-white/90'
                      }`}
                    >
                      <Sparkles className="w-2.5 h-2.5" />
                      {sourceLabel}
                    </span>
                  </div>
                  <h4 className="text-sm font-extrabold text-white truncate drop-shadow-sm">{title}</h4>
                </div>

                {/* Card Details Body */}
                <div className="p-5 flex flex-col gap-4 flex-1 justify-between">
                  <div className="flex justify-between items-start gap-4">
                    <div>
                      <p className="text-[10px] text-slate-400 uppercase font-bold">Organizer</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[180px] mt-0.5">
                        {organizer}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-slate-400 uppercase font-bold">Incentive</p>
                      <p className="text-xs font-extrabold text-brand-600 dark:text-brand-400 truncate mt-0.5">
                        {opp.prize}
                      </p>
                    </div>
                  </div>

                  {niche && (
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                        <Tag className="w-3 h-3" />
                        Micro-Niche: {niche}
                      </span>
                    </div>
                  )}

                  <div className="h-px bg-slate-100 dark:bg-navy-800 w-full" />

                  <div className="flex flex-col gap-1.5">
                    <p className="text-[9.5px] uppercase font-bold text-slate-400 tracking-wider">
                      Required competencies
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(opp.skills || []).map((s) => (
                        <span
                          key={s}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-navy-950 text-slate-600 dark:text-slate-300 border border-slate-200/50 dark:border-navy-800"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="h-px bg-slate-100 dark:bg-navy-800 w-full" />

                  <div className="flex items-center justify-between gap-4 mt-1">
                    <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-400" /> {opp.registered} Joined
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" /> {opp.daysLeft}d left
                      </span>
                    </div>

                    <button
                      onClick={() => handleRegister(opp)}
                      className={`px-4 py-2 rounded-xl text-[11px] font-bold flex items-center gap-1.5 shadow-sm transition-all ${
                        isRegistered
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-brand-600 hover:bg-brand-700 text-white hover:scale-[1.02]'
                      }`}
                    >
                      {isRegistered ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Registered
                        </>
                      ) : (
                        <>
                          Register
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
};
