import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles, Eye, EyeOff, User, Terminal, CheckCircle, ShieldCheck,
  Mail, Phone, KeyRound, X, ArrowRight
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useToast } from '../context/ToastContext';

export const AuthPage = () => {
  const {
    userRole,
    setUserRole,
    currentUser,
    isAuthenticated,
    loginWithCredentials,
    registerWithCredentials,
    loginAsDemo,
    loginWithGoogle,
    sendOtp,
    verifyOtp,
    requestPasswordReset,
    resetPassword
  } = useAppState();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'otp'
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // OTP Verification states
  const [otpChannel, setOtpChannel] = useState('email'); // 'email' | 'sms'
  const [otpTarget, setOtpTarget] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devHintCode, setDevHintCode] = useState('');
  const [cooldown, setCooldown] = useState(0);

  // Forgot / Reset Password modal states
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetStep, setResetStep] = useState(1);
  const [resetHintCode, setResetHintCode] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const switchToMode = (nextMode) => {
    setMode(nextMode);
    if (nextMode === 'otp' && !otpTarget) {
      setOtpTarget(otpChannel === 'email' ? (email || currentUser?.email || '') : (phone || currentUser?.phone || ''));
    }
  };

  const navigateByRole = (role) => {
    if (role === 'recruiter') {
      navigate('/recruiter-dashboard');
    } else if (role === 'admin') {
      navigate('/admin-dashboard');
    } else {
      navigate('/candidate-dashboard');
    }
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password || (mode === 'register' && !name.trim())) {
      addToast('Please complete all required fields', 'error');
      return;
    }

    try {
      setSubmitting(true);
      const user =
        mode === 'login'
          ? await loginWithCredentials({ email: email.trim(), password, role: userRole })
          : await registerWithCredentials({
              name: name.trim(),
              email: email.trim(),
              password,
              phone: phone.trim(),
              role: userRole
            });

      if (mode === 'register') {
        addToast('Account created! Verify your email or phone via OTP, or continue straight to your portal.', 'success');
        setOtpTarget(email.trim());
        setOtpChannel('email');
        setMode('otp');
      } else {
        addToast('Signed in to Jobify!', 'success');
        navigateByRole(user?.role || userRole);
      }
    } catch (err) {
      addToast(err.message || 'Authentication failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (role) => {
    try {
      setSubmitting(true);
      const user = await loginAsDemo(role);
      addToast(`Signed in as Demo ${role === 'candidate' ? 'Job Seeker' : role === 'recruiter' ? 'Employer' : 'Super Admin'}`, 'success');
      navigateByRole(user?.role || role);
    } catch (err) {
      addToast(err.message || 'Demo login failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const triggerGoogleLogin = async () => {
    try {
      setSubmitting(true);
      const user = await loginWithGoogle(userRole);
      addToast('Authenticated with Google Identity', 'success');
      navigateByRole(user?.role || userRole);
    } catch (err) {
      addToast(err.message || 'Google sign-in failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    const targetValue = otpTarget.trim();
    if (!targetValue) {
      addToast(`Enter a valid ${otpChannel === 'email' ? 'email address' : 'phone number'}`, 'error');
      return;
    }

    try {
      setSubmitting(true);
      const res = await sendOtp({
        channel: otpChannel,
        email: otpChannel === 'email' ? targetValue : undefined,
        phone: otpChannel === 'sms' ? targetValue : undefined,
        target: targetValue
      });
      setOtpSent(true);
      setCooldown(30);
      setDevHintCode(res?.devOtpPreview || res?.devCode || res?.previewCode || res?.otp || '');
      addToast(
        `OTP sent via ${otpChannel === 'email' ? 'Resend Email' : 'Twilio SMS'}!`,
        'success'
      );
    } catch (err) {
      addToast(err.message || 'Failed to send OTP', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otpCode.trim()) {
      addToast('Enter the 6-digit OTP code', 'error');
      return;
    }

    try {
      setSubmitting(true);
      const targetValue = otpTarget.trim();
      await verifyOtp({
        channel: otpChannel,
        email: otpChannel === 'email' ? targetValue : undefined,
        phone: otpChannel === 'sms' ? targetValue : undefined,
        target: targetValue,
        code: otpCode.trim()
      });
      addToast(`${otpChannel === 'email' ? 'Email' : 'Phone'} verified successfully!`, 'success');
      navigateByRole(currentUser?.role || userRole);
    } catch (err) {
      addToast(err.message || 'Invalid or expired OTP', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      if (resetStep === 1) {
        const res = await requestPasswordReset(resetEmail.trim());
        setResetHintCode(res?.devOtpPreview || res?.devCode || res?.previewCode || res?.code || '');
        setResetStep(2);
        addToast('Password reset code dispatched via email.', 'success');
      } else {
        await resetPassword({
          email: resetEmail.trim(),
          code: resetCode.trim(),
          newPassword: resetNewPass
        });
        addToast('Password updated! You can sign in now.', 'success');
        setShowForgotModal(false);
        setResetStep(1);
        setResetCode('');
        setResetNewPass('');
      }
    } catch (err) {
      addToast(err.message || 'Password reset failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-navy-950 transition-colors duration-300">
      {/* Left Form Panel */}
      <div className="flex-1 flex flex-col justify-center px-6 py-10 lg:px-16 z-10 relative bg-white/70 dark:bg-navy-950/40 backdrop-blur-md">
        <div className="max-w-md w-full mx-auto flex flex-col gap-5">
          {/* Logo Brand Header */}
          <div className="flex items-center justify-between">
            <button onClick={() => navigate('/')} className="flex items-center gap-2 text-left">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-brand-600 to-cyan-500 flex items-center justify-center text-white">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <span className="font-extrabold text-lg text-slate-850 dark:text-white">
                Job<span className="text-brand-500">ify</span>
              </span>
            </button>

            <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-navy-800">
              {[
                { id: 'login', label: 'Sign In' },
                { id: 'register', label: 'Sign Up' },
                { id: 'otp', label: 'OTP Verify' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => switchToMode(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                    mode === tab.id
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-500 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Headline */}
          <div>
            <h2 className="text-2xl font-extrabold text-slate-850 dark:text-white">
              {mode === 'login'
                ? 'Welcome Back to Jobify'
                : mode === 'register'
                  ? 'Create Your Jobify Account'
                  : 'Verify Email or SMS OTP'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {mode === 'otp'
                ? 'Verify your account using Resend email or Twilio SMS OTP.'
                : 'Select your portal role and sign in securely.'}
            </p>
          </div>

          {mode !== 'otp' ? (
            <>
              {/* Role selection (Candidate & Recruiter for self-service signup/login; Admin via Demo or existing credentials) */}
              <div className="flex flex-col gap-2">
                <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Portal Workspace</label>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setUserRole('candidate')}
                    className={`p-3 rounded-xl border flex flex-col gap-1 text-left transition-all ${
                      userRole === 'candidate'
                        ? 'border-brand-500 bg-brand-50/10 text-brand-650 dark:text-brand-400 ring-2 ring-brand-500/10'
                        : 'border-slate-200 dark:border-navy-800 bg-white/40 dark:bg-navy-900/40 text-slate-500'
                    }`}
                  >
                    <User className="w-4 h-4 mb-0.5 text-brand-500" />
                    <span className="text-xs font-bold">Job Seeker</span>
                    <span className="text-[9px] text-slate-400">Apply &amp; track</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUserRole('recruiter')}
                    className={`p-3 rounded-xl border flex flex-col gap-1 text-left transition-all ${
                      userRole === 'recruiter'
                        ? 'border-brand-500 bg-brand-50/10 text-brand-650 dark:text-brand-400 ring-2 ring-brand-500/10'
                        : 'border-slate-200 dark:border-navy-800 bg-white/40 dark:bg-navy-900/40 text-slate-500'
                    }`}
                  >
                    <Terminal className="w-4 h-4 mb-0.5 text-indigo-500" />
                    <span className="text-xs font-bold">Employer</span>
                    <span className="text-[9px] text-slate-400">ATS &amp; search</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDemoLogin('admin')}
                    className={`p-3 rounded-xl border flex flex-col gap-1 text-left transition-all ${
                      userRole === 'admin'
                        ? 'border-brand-500 bg-brand-50/10 text-brand-650 dark:text-brand-400 ring-2 ring-brand-500/10'
                        : 'border-slate-200 dark:border-navy-800 bg-white/40 dark:bg-navy-900/40 text-slate-500'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 mb-0.5 text-purple-500" />
                    <span className="text-xs font-bold">Admin Demo</span>
                    <span className="text-[9px] text-slate-400">1-click console</span>
                  </button>
                </div>
              </div>

              {/* One-click Demo Row */}
              <div className="p-3 rounded-2xl border border-slate-200/70 dark:border-navy-800 bg-slate-50/70 dark:bg-navy-900/40 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Quick Demo:</span>
                <div className="flex gap-1.5">
                  {['candidate', 'recruiter', 'admin'].map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDemoLogin(r)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-navy-950 border border-slate-200 dark:border-navy-800 hover:border-brand-500 text-[10px] font-bold text-slate-700 dark:text-slate-200 capitalize"
                    >
                      {r === 'candidate' ? 'Seeker' : r === 'recruiter' ? 'Employer' : 'Admin'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Social login option */}
              <button
                type="button"
                onClick={triggerGoogleLogin}
                disabled={submitting}
                className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-navy-800 bg-white/60 dark:bg-navy-900/40 hover:bg-slate-100 dark:hover:bg-navy-800 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4 text-brand-500 fill-current" viewBox="0 0 24 24">
                  <path d="M12.24 10.285V14.4h6.887c-.648 2.41-2.519 4.114-5.136 4.114-3.555 0-6.445-2.89-6.445-6.445s2.89-6.445 6.445-6.445c1.55 0 2.97.55 4.09 1.455l3.057-3.057C18.99 1.995 15.82 1 12.24 1 5.48 1 0 6.48 0 13.24s5.48 12.24 12.24 12.24c6.88 0 12.24-5.36 12.24-12.24 0-.81-.07-1.6-.2-2.385H12.24z" />
                </svg>
                Continue with Google
              </button>

              <div className="relative flex py-0.5 items-center">
                <div className="flex-grow border-t border-slate-200 dark:border-navy-850" />
                <span className="flex-shrink mx-4 text-[10px] text-slate-400 uppercase font-semibold">Credentials</span>
                <div className="flex-grow border-t border-slate-200 dark:border-navy-850" />
              </div>

              {/* Main Auth Form */}
              <form onSubmit={handleAuth} className="flex flex-col gap-3.5">
                {mode === 'register' && (
                  <>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Full Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Aarav Sharma"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="p-3 bg-slate-50/50 dark:bg-navy-950/40 border border-slate-200 dark:border-navy-800/50 rounded-xl focus:border-brand-500 text-xs text-slate-800 dark:text-slate-200 outline-none"
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Mobile Number (for SMS OTP / Alerts)</label>
                      <input
                        type="tel"
                        placeholder="+91 98765 43210"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="p-3 bg-slate-50/50 dark:bg-navy-950/40 border border-slate-200 dark:border-navy-800/50 rounded-xl focus:border-brand-500 text-xs text-slate-800 dark:text-slate-200 outline-none"
                      />
                    </div>
                  </>
                )}

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Email Address</label>
                  <input
                    type="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="p-3 bg-slate-50/50 dark:bg-navy-950/40 border border-slate-200 dark:border-navy-800/50 rounded-xl focus:border-brand-500 text-xs text-slate-800 dark:text-slate-200 outline-none"
                    required
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Password</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(email);
                          setShowForgotModal(true);
                        }}
                        className="text-[10px] text-brand-500 hover:underline font-semibold"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full p-3 bg-slate-50/50 dark:bg-navy-950/40 border border-slate-200 dark:border-navy-800/50 rounded-xl focus:border-brand-500 text-xs text-slate-800 dark:text-slate-200 outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-3.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-250 transition-colors"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 mt-1 rounded-xl bg-brand-650 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-bold shadow-md shadow-brand-500/10 hover:scale-[1.01] active:scale-[0.99] transition-all"
                >
                  {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In to Jobify' : 'Create Jobify Account'}
                </button>
              </form>
            </>
          ) : (
            /* OTP VERIFICATION PANEL */
            <div className="flex flex-col gap-4 border border-slate-200 dark:border-navy-800 rounded-2xl p-5 bg-white/80 dark:bg-navy-900/40">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOtpChannel('email');
                    setOtpTarget(email || currentUser?.email || '');
                    setOtpSent(false);
                  }}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border ${
                    otpChannel === 'email'
                      ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-400'
                      : 'border-slate-200 dark:border-navy-800 text-slate-500'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" /> Email (Resend)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpChannel('sms');
                    setOtpTarget(phone || currentUser?.phone || '');
                    setOtpSent(false);
                  }}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border ${
                    otpChannel === 'sms'
                      ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-400'
                      : 'border-slate-200 dark:border-navy-800 text-slate-500'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" /> SMS (Twilio)
                </button>
              </div>

              <form onSubmit={handleSendOtp} className="flex flex-col gap-2">
                <label className="text-[10px] uppercase font-bold text-slate-400">
                  {otpChannel === 'email' ? 'Email Address' : 'Mobile Number'}
                </label>
                <div className="flex gap-2">
                  <input
                    type={otpChannel === 'email' ? 'email' : 'tel'}
                    placeholder={otpChannel === 'email' ? 'you@company.com' : '+91 98765 43210'}
                    value={otpTarget}
                    onChange={(e) => setOtpTarget(e.target.value)}
                    className="flex-1 p-3 bg-slate-50/50 dark:bg-navy-950/40 border border-slate-200 dark:border-navy-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-brand-500"
                    required
                  />
                  <button
                    type="submit"
                    disabled={submitting || cooldown > 0}
                    className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap"
                  >
                    {cooldown > 0 ? `Resend (${cooldown}s)` : otpSent ? 'Resend OTP' : 'Send OTP'}
                  </button>
                </div>
              </form>

              {devHintCode && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  Dev Outbox Preview Code: <span className="font-mono font-extrabold">{devHintCode}</span>
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="flex flex-col gap-3 pt-2 border-t border-slate-100 dark:border-navy-850">
                <label className="text-[10px] uppercase font-bold text-slate-400">Enter 6-Digit OTP</label>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="123456"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="p-3 tracking-[0.35em] text-center font-mono text-sm font-bold bg-slate-50/50 dark:bg-navy-950/40 border border-slate-200 dark:border-navy-800 rounded-xl text-slate-900 dark:text-white outline-none focus:border-brand-500"
                  required
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <CheckCircle className="w-4 h-4" />
                  Verify &amp; Continue to Portal
                </button>
              </form>

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => navigateByRole(currentUser?.role || userRole)}
                  className="text-xs font-bold text-brand-500 hover:underline flex items-center justify-center gap-1"
                >
                  Skip for now &amp; open portal <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Visual Panel */}
      <div className="hidden md:flex flex-1 bg-gradient-to-tr from-brand-600 to-indigo-700 relative overflow-hidden items-center justify-center p-12">
        <div className="glow-mesh glow-purple top-[-10%] right-[-10%] w-[80%] h-[80%] opacity-35" />
        <div className="glow-mesh glow-blue bottom-[-10%] left-[-10%] w-[80%] h-[80%] opacity-35" />

        <div className="max-w-md text-white flex flex-col gap-6 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold max-w-fit">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            Jobify Unified Identity
          </div>

          <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight">
            Three Portals. One Verified Career Ecosystem.
          </h2>

          <p className="text-sm text-brand-100 leading-relaxed">
            Secured with role-based JWT auth, Resend &amp; Twilio OTP verification, Cloudflare R2 object storage URLs, and Elasticsearch real-time indexing.
          </p>

          <div className="flex flex-col gap-4 mt-4">
            {[
              "Job Seekers: Step-by-step profile wizard & PDF/DOCX auto-fill",
              "Employers: Mini ATS Kanban & boolean candidate database search",
              "Super Admins: Moderation queue & 23 GB R2/S3 capacity monitor"
            ].map((bullet, i) => (
              <div key={i} className="flex items-center gap-3 text-xs font-semibold text-brand-50 bg-white/5 border border-white/10 rounded-2xl p-3.5 backdrop-blur-md">
                <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                {bullet}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-950 p-6 shadow-2xl flex flex-col gap-4 text-left">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-brand-500" />
                Reset Password
              </h4>
              <button onClick={() => setShowForgotModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleForgotSubmit} className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-slate-400">Account Email</label>
                <input
                  type="email"
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="p-3 rounded-xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-900 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-brand-500"
                  required
                />
              </div>

              {resetStep === 2 && (
                <>
                  {resetHintCode && (
                    <div className="p-2 rounded-xl bg-amber-500/10 text-[11px] font-semibold text-amber-600 dark:text-amber-300">
                      Dev Reset Code: <span className="font-mono font-bold">{resetHintCode}</span>
                    </div>
                  )}
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">Reset Code</label>
                    <input
                      type="text"
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="6-digit code"
                      className="p-3 rounded-xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-900 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-brand-500"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-slate-400">New Password</label>
                    <input
                      type="password"
                      value={resetNewPass}
                      onChange={(e) => setResetNewPass(e.target.value)}
                      placeholder="Enter new password"
                      className="p-3 rounded-xl border border-slate-200 dark:border-navy-800 bg-slate-50/50 dark:bg-navy-900 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-brand-500"
                      required
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold"
              >
                {submitting ? 'Processing...' : resetStep === 1 ? 'Send Reset Code' : 'Update Password'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
