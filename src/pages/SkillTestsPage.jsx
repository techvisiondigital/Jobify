import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  Code2,
  Languages,
  Brain,
  Clock,
  CheckCircle2,
  XCircle,
  Play,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  Trophy,
  Lock
} from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';

const CATEGORY_META = {
  coding: {
    label: 'Coding',
    icon: Code2,
    badgeClass: 'bg-brand-500/15 text-brand-600 dark:text-brand-400'
  },
  language: {
    label: 'Language',
    icon: Languages,
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
  },
  cognitive: {
    label: 'Cognitive',
    icon: Brain,
    badgeClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
  }
};

const formatTimer = (totalSeconds) => {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const SkillTestsPage = () => {
  const { currentUser, setCurrentUser, setUserRole } = useAppState();
  const { addToast } = useToast();

  const [assessments, setAssessments] = useState([]);
  const [earnedBadges, setEarnedBadges] = useState([]);
  const [recentAttempts, setRecentAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [activeAttempt, setActiveAttempt] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [authNeeded, setAuthNeeded] = useState(false);

  const autoSubmittedRef = useRef(false);
  const localAttemptSeqRef = useRef(0);
  const userVerifiedBadges = currentUser?.verifiedBadges;

  const applyAssessmentsData = useCallback(
    (assessRes, profileRes) => {
      const list = Array.isArray(assessRes) ? assessRes : (assessRes.assessments || []);
      setAssessments(list);
      setRecentAttempts(assessRes.attempts || assessRes.recentAttempts || []);

      const mergedBadges = new Set([
        ...(assessRes.earnedBadges || []),
        ...(profileRes?.profile?.verifiedBadges || []),
        ...(userVerifiedBadges || [])
      ]);
      setEarnedBadges(Array.from(mergedBadges));
    },
    [userVerifiedBadges]
  );

  const loadAssessments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [assessRes, profileRes] = await Promise.all([
        apiRequest('/assessments'),
        apiRequest('/candidate/profile').catch(() => null)
      ]);
      applyAssessmentsData(assessRes, profileRes);
    } catch (err) {
      setError(err.message || 'Unable to load skill verification tests');
    } finally {
      setLoading(false);
    }
  }, [applyAssessmentsData]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest('/assessments'),
      apiRequest('/candidate/profile').catch(() => null)
    ])
      .then(([assessRes, profileRes]) => {
        if (!active) return;
        applyAssessmentsData(assessRes, profileRes);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load skill verification tests');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyAssessmentsData]);

  const handleSubmitAttempt = useCallback(
    async (isAutoTimeout = false) => {
      if (!activeAttempt || submitting) return;
      setSubmitting(true);
      try {
        const res = await apiRequest(
          `/assessments/attempts/${encodeURIComponent(activeAttempt.attemptId)}/submit`,
          {
            method: 'POST',
            body: JSON.stringify({
              answers,
              timedOut: Boolean(isAutoTimeout)
            })
          }
        );

        const nextResult = {
          score: res.score ?? res.percentage ?? 0,
          correctCount: res.correctCount ?? res.correct ?? 0,
          totalQuestions:
            res.totalQuestions ?? activeAttempt.questions?.length ?? Object.keys(answers).length,
          passed: Boolean(res.passed),
          badgeAwarded: res.badgeAwarded || res.badge || null,
          breakdown: res.breakdown || res.results || [],
          passingScore: res.passingScore ?? activeAttempt.assessment?.passingScore ?? 70
        };

        setResult(nextResult);
        if (Array.isArray(res.earnedBadges)) {
          setEarnedBadges(res.earnedBadges);
        } else if (nextResult.passed && nextResult.badgeAwarded) {
          setEarnedBadges((prev) => Array.from(new Set([...prev, nextResult.badgeAwarded])));
        }

        addToast(
          nextResult.passed
            ? `Congratulations! Earned badge: ${nextResult.badgeAwarded || 'Verified Skill'}`
            : isAutoTimeout
              ? 'Time expired — assessment auto-submitted.'
              : 'Assessment submitted. Review your score below.',
          nextResult.passed ? 'success' : 'info'
        );
        setActiveAttempt(null);
        await loadAssessments();
      } catch (err) {
        addToast(err.message || 'Failed to submit assessment', 'error');
      } finally {
        setSubmitting(false);
      }
    },
    [activeAttempt, answers, submitting, addToast, loadAssessments]
  );

  // Live countdown timer
  useEffect(() => {
    if (!activeAttempt || result) return undefined;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            handleSubmitAttempt(true);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [activeAttempt, result, handleSubmitAttempt]);

  const handleActivateCandidateDemo = async () => {
    try {
      let res;
      try {
        res = await apiRequest('/auth/demo', {
          method: 'POST',
          body: JSON.stringify({ role: 'candidate' })
        });
      } catch {
        res = await apiRequest('/auth/firebase', {
          method: 'POST',
          body: JSON.stringify({
            role: 'candidate',
            fallbackProfile: {
              name: 'Vansh Karnwal',
              email: 'vansh.karnwal@gmail.com'
            }
          })
        });
      }
      if (res?.token) setAuthToken(res.token);
      if (res?.user && setCurrentUser) setCurrentUser(res.user);
      if (setUserRole) setUserRole('candidate');
      setAuthNeeded(false);
      addToast('Candidate demo session active — you can now start timed tests!', 'success');
      await loadAssessments();
    } catch (err) {
      addToast(err.message || 'Demo login failed', 'error');
    }
  };

  const handleStartTest = async (assessment) => {
    setResult(null);
    setAuthNeeded(false);
    autoSubmittedRef.current = false;
    try {
      const res = await apiRequest(`/assessments/${encodeURIComponent(assessment.id)}/start`, {
        method: 'POST'
      });
      const questions = res.questions || res.assessment?.questions || assessment.questions || [];
      const durationSec =
        res.durationSeconds ||
        assessment.durationSeconds ||
        (res.durationMinutes || assessment.durationMinutes || 10) * 60;

      localAttemptSeqRef.current += 1;
      setActiveAttempt({
        attemptId: res.attemptId || res.attempt?.id || `att-local-${localAttemptSeqRef.current}`,
        assessment: res.assessment || assessment,
        questions,
        durationSeconds: durationSec,
        expiresAt: res.expiresAt || null
      });
      setAnswers({});
      setCurrentIdx(0);
      setSecondsLeft(durationSec);
      addToast(`Started timed test: ${assessment.title}`, 'info');
    } catch (err) {
      if ((err.message || '').toLowerCase().includes('auth') || (err.message || '').includes('401')) {
        setAuthNeeded(true);
      }
      addToast(err.message || 'Unable to start assessment', 'error');
    }
  };

  const filteredAssessments = assessments.filter((a) => {
    if (categoryFilter === 'all') return true;
    return (a.category || '').toLowerCase() === categoryFilter;
  });

  const activeQuestions = activeAttempt?.questions || [];
  const currentQuestion = activeQuestions[currentIdx];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full flex flex-col gap-8 z-10 relative">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 text-[10px] font-bold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Jobify Phase 2 • Verified Skill Credentials
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Award className="w-8 h-8 text-brand-500" />
            Skill Verification Assessments
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Complete standardized timed quizzes across Coding, Language, and Cognitive tracks to earn verified skill badges displayed on your Jobify profile and recruiter ATS cards.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/candidate-dashboard"
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800"
          >
            Back to Workspace
          </Link>
          <button
            onClick={loadAssessments}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Earned Verified Badges Strip */}
      <div className="border border-emerald-200/70 dark:border-emerald-900/40 bg-emerald-50/50 dark:bg-emerald-950/15 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-slate-900 dark:text-white">
              Your Earned Verified Badges ({earnedBadges.length})
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Verified candidates rank higher in recruiter Boolean Search & AI Semantic Matching.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {earnedBadges.length > 0 ? (
            earnedBadges.map((badge) => (
              <span
                key={badge}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-navy-900 border border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold shadow-sm"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                {badge}
              </span>
            ))
          ) : (
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 italic">
              No badges earned yet — pass any test below to unlock your first Verified badge!
            </span>
          )}
        </div>
      </div>

      {/* Auth Gate Prompt if unauthenticated */}
      {authNeeded && (
        <div className="border border-amber-300 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/20 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">Sign in to Start Verified Assessments</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Earned badges attach directly to your candidate profile. Activate the Candidate demo account or sign in via Auth.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleActivateCandidateDemo}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
            >
              Activate Candidate Demo
            </button>
            <Link
              to="/auth"
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-navy-700 bg-white dark:bg-navy-900 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              Sign In
            </Link>
          </div>
        </div>
      )}

      {/* Active Quiz Runner Mode */}
      {activeAttempt && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="border border-brand-300/70 dark:border-brand-800/60 bg-white/90 dark:bg-navy-900/75 backdrop-blur-xl rounded-3xl p-6 shadow-xl flex flex-col gap-6"
        >
          {/* Sticky Test Header + Countdown Timer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-navy-800">
            <div>
              <span className="text-[10px] uppercase font-bold text-brand-600 dark:text-brand-400 tracking-wider">
                Live Timed Assessment
              </span>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {activeAttempt.assessment?.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Question {currentIdx + 1} of {activeQuestions.length} •{' '}
                {Object.keys(answers).length} answered
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div
                className={`px-4 py-2 rounded-2xl border font-mono text-base font-extrabold flex items-center gap-2 ${
                  secondsLeft <= 60
                    ? 'border-rose-300 bg-rose-500/15 text-rose-600 dark:text-rose-400 animate-pulse'
                    : 'border-brand-200 dark:border-navy-700 bg-brand-50/50 dark:bg-navy-950 text-brand-600 dark:text-brand-400'
                }`}
              >
                <Clock className="w-4 h-4" />
                {formatTimer(secondsLeft)}
              </div>
              <button
                disabled={submitting}
                onClick={() => handleSubmitAttempt(false)}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm disabled:opacity-50"
              >
                {submitting ? 'Grading...' : 'Submit Assessment'}
              </button>
            </div>
          </div>

          {/* Question Navigator Pills */}
          <div className="flex flex-wrap gap-2">
            {activeQuestions.map((q, idx) => {
              const qId = q.id || String(idx);
              const isAnswered = answers[qId] !== undefined;
              const isCurrent = idx === currentIdx;
              return (
                <button
                  key={qId}
                  onClick={() => setCurrentIdx(idx)}
                  className={`w-8 h-8 rounded-xl text-xs font-bold transition-all ${
                    isCurrent
                      ? 'bg-brand-600 text-white ring-2 ring-brand-500/30'
                      : isAnswered
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-400/50'
                        : 'bg-slate-100 dark:bg-navy-950 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-navy-800'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          {/* Current Question Card */}
          {currentQuestion ? (
            <div className="flex flex-col gap-4">
              <div className="p-5 rounded-2xl bg-slate-50/80 dark:bg-navy-950/60 border border-slate-200/80 dark:border-navy-800">
                <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                  {currentQuestion.prompt || currentQuestion.question}
                </p>
                {currentQuestion.code && (
                  <pre className="mt-3 p-4 rounded-xl bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto border border-slate-800">
                    {currentQuestion.code}
                  </pre>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3">
                {(currentQuestion.options || []).map((opt, optIdx) => {
                  const qId = currentQuestion.id || String(currentIdx);
                  const optLabel = typeof opt === 'string' ? opt : (opt.text || opt.label || String(opt));
                  const selected = answers[qId] === optIdx;
                  return (
                    <button
                      key={optIdx}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [qId]: optIdx }))}
                      className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                        selected
                          ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-950/30 ring-2 ring-brand-500/20'
                          : 'border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900/50 hover:border-brand-400/60'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold flex-shrink-0 ${
                          selected
                            ? 'bg-brand-600 text-white'
                            : 'bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {optLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-between items-center pt-2">
                <button
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-navy-800 text-xs font-bold text-slate-700 dark:text-slate-300 disabled:opacity-40 flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                {currentIdx < activeQuestions.length - 1 ? (
                  <button
                    onClick={() => setCurrentIdx((i) => Math.min(activeQuestions.length - 1, i + 1))}
                    className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    Next Question
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    disabled={submitting}
                    onClick={() => handleSubmitAttempt(false)}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {submitting ? 'Submitting...' : 'Finish & Grade Test'}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No questions returned for this assessment.</p>
          )}
        </motion.div>
      )}

      {/* Assessment Result Card */}
      {result && !activeAttempt && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`border rounded-3xl p-6 shadow-md flex flex-col gap-5 ${
            result.passed
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/20'
              : 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
                  result.passed
                    ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                }`}
              >
                {result.passed ? <Trophy className="w-8 h-8" /> : <XCircle className="w-8 h-8" />}
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {result.passed ? 'Verification Passed!' : 'Keep Practicing — Below Passing Threshold'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Score: <strong>{result.score}%</strong> ({result.correctCount} / {result.totalQuestions} correct • Passing: {result.passingScore}%)
                </p>
              </div>
            </div>

            {result.passed && result.badgeAwarded && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white dark:bg-navy-900 border border-emerald-400 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold shadow-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                Unlocked Badge: {result.badgeAwarded}
              </div>
            )}
          </div>

          {Array.isArray(result.breakdown) && result.breakdown.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {result.breakdown.map((item, idx) => (
                <div
                  key={item.questionId || idx}
                  className="p-3 rounded-2xl bg-white/80 dark:bg-navy-900/60 border border-slate-200/70 dark:border-navy-800 text-xs flex items-start gap-2.5"
                >
                  {(item.isCorrect ?? item.correct) ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      Q{idx + 1}: {item.prompt || 'Question'}
                    </p>
                    {item.explanation && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.explanation}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* Assessment Catalog (shown when not actively taking a test) */}
      {!activeAttempt && (
        <>
          {/* Category Filter Bar */}
          <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-navy-800 pb-3">
            {[
              { id: 'all', label: 'All Assessments' },
              { id: 'coding', label: 'Coding Challenges' },
              { id: 'language', label: 'Language Fluency' },
              { id: 'cognitive', label: 'Cognitive Aptitude' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  categoryFilter === tab.id
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-navy-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {error ? (
            <div className="p-6 rounded-3xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between">
              <span>{error}</span>
              <button onClick={loadAssessments} className="font-bold underline">
                Retry
              </button>
            </div>
          ) : loading ? (
            <div className="py-16 text-center text-xs text-slate-500 dark:text-slate-400">
              Loading standardized skill verification assessments...
            </div>
          ) : filteredAssessments.length === 0 ? (
            <div className="py-16 text-center border border-dashed border-slate-200 dark:border-navy-800 rounded-3xl text-xs text-slate-500">
              No skill verification tests found in this category.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <AnimatePresence mode="popLayout">
                {filteredAssessments.map((assessment) => {
                  const catKey = (assessment.category || 'coding').toLowerCase();
                  const meta = CATEGORY_META[catKey] || CATEGORY_META.coding;
                  const CatIcon = meta.icon;
                  const badgeLabel =
                    assessment.badgeLabel ||
                    assessment.badgeName ||
                    `Verified: ${assessment.skillName || assessment.skill || assessment.title}`;
                  const alreadyEarned = earnedBadges.some(
                    (b) => b.toLowerCase() === badgeLabel.toLowerCase()
                  );

                  return (
                    <motion.div
                      key={assessment.id}
                      layout
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 backdrop-blur-xl rounded-3xl p-6 shadow-sm flex flex-col justify-between gap-5 hover:border-brand-500/40 transition-all"
                    >
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[10px] uppercase font-bold px-2.5 py-1 rounded-full ${meta.badgeClass}`}
                          >
                            <CatIcon className="w-3.5 h-3.5" />
                            {meta.label}
                          </span>

                          {alreadyEarned ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" /> Verified
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-slate-400">
                              {assessment.difficulty || 'Standardized'}
                            </span>
                          )}
                        </div>

                        <div>
                          <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                            {assessment.title}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                            {assessment.description}
                          </p>
                        </div>

                        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-navy-950/50 border border-slate-200/70 dark:border-navy-800 flex flex-col gap-1.5 text-[11px]">
                          <div className="flex justify-between">
                            <span className="text-slate-500 dark:text-slate-400">Badge Awarded:</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">{badgeLabel}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500 dark:text-slate-400">Time Limit:</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              {assessment.durationSeconds
                                ? Math.max(1, Math.round(assessment.durationSeconds / 60))
                                : (assessment.durationMinutes || 10)}{' '}
                              minutes
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500 dark:text-slate-400">Questions / Pass Mark:</span>
                            <span className="font-bold text-slate-800 dark:text-slate-200">
                              {assessment.questionCount ?? assessment.questions?.length ?? 5} Qs •{' '}
                              {assessment.passingScore ?? 70}%
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleStartTest(assessment)}
                        className="w-full py-2.5 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm transition-all"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {alreadyEarned ? 'Retake Timed Test' : 'Start Timed Assessment'}
                      </button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}

          {/* Recent Attempts History */}
          {recentAttempts.length > 0 && (
            <div className="border border-slate-200/70 dark:border-navy-800/60 bg-white/80 dark:bg-navy-900/50 rounded-3xl p-6 flex flex-col gap-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">Recent Attempt History</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {recentAttempts.slice(0, 6).map((att) => (
                  <div
                    key={att.id}
                    className="p-3.5 rounded-2xl border border-slate-200/70 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-950/40 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{att.assessmentTitle || att.assessmentId}</p>
                      <p className="text-[10px] text-slate-500">
                        {att.submittedAt ? new Date(att.submittedAt).toLocaleDateString() : 'Completed'}
                      </p>
                    </div>
                    <span
                      className={`font-extrabold px-2.5 py-1 rounded-full text-[11px] ${
                        att.passed
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {att.score ?? 0}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default SkillTestsPage;
