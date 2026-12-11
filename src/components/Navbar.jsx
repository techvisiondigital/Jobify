import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Sun, Moon, Briefcase, Sparkles, User, Terminal, Menu, X, LogOut, ChevronDown, Check, ShieldAlert, LogIn } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAppState } from '../context/AppStateContext';
import { resolveAssetUrl } from '../lib/api';

export const Navbar = () => {
  const { isDark, toggleTheme } = useTheme();
  const { userRole, setUserRole, currentUser, isAuthenticated, loginAsDemo, logout } = useAppState();
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [profileDropdown, setProfileDropdown] = useState(false);

  const isActive = (path) => location.pathname === path;

  const dashboardPathFor = (role) => {
    if (role === 'recruiter') return '/recruiter-dashboard';
    if (role === 'admin') return '/admin-dashboard';
    return '/candidate-dashboard';
  };

  const handleRoleChange = async (role) => {
    setProfileDropdown(false);
    if (!isAuthenticated || currentUser?.isDemo) {
      try {
        await loginAsDemo(role);
        navigate(dashboardPathFor(role));
      } catch {
        setUserRole(role);
        navigate(dashboardPathFor(role));
      }
      return;
    }

    if (role === 'admin' && currentUser?.role !== 'admin') {
      navigate('/auth');
      return;
    }

    setUserRole(role);
    navigate(dashboardPathFor(role));
  };

  const navLinks = [
    { name: 'Jobs', path: '/jobs' },
    { name: 'Opportunities', path: '/opportunities' },
    { name: 'Skill Tests', path: '/skill-tests' },
    { name: 'Feed', path: '/feed' },
    { name: 'Resume Analyzer', path: '/analyzer' },
    { name: 'About', path: '/about' },
    { name: 'Contact', path: '/contact' },
  ];

  const workspaceLabel =
    userRole === 'candidate'
      ? 'Job Seeker Portal'
      : userRole === 'recruiter'
        ? 'Employer Suite'
        : 'Admin Console';

  return (
    <header className="sticky top-0 z-[100] w-full border-b border-slate-200/55 dark:border-navy-800/40 bg-slate-50/85 dark:bg-navy-950/85 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5 group flex-shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-brand-600 to-cyan-500 flex items-center justify-center shadow-lg shadow-brand-500/20 group-hover:scale-105 transition-all duration-300">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <span className="font-extrabold text-xl tracking-tight text-slate-900 dark:text-white">
            Job<span className="text-brand-500">ify</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-5">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              to={link.path}
              className={`text-sm font-medium transition-all duration-200 relative py-1 whitespace-nowrap ${
                isActive(link.path)
                  ? 'text-brand-600 dark:text-brand-400 font-semibold'
                  : 'text-slate-650 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {link.name}
              {isActive(link.path) && (
                <span className="absolute bottom-0 left-0 w-full h-0.5 bg-brand-500 dark:bg-brand-400 rounded-full" />
              )}
            </Link>
          ))}
        </nav>

        {/* Action Panel */}
        <div className="hidden md:flex items-center gap-3 flex-shrink-0">
          <Link
            to={dashboardPathFor(userRole)}
            className="text-xs font-semibold px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-navy-800 bg-white/70 dark:bg-navy-900/60 hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors flex items-center gap-1.5"
          >
            <Briefcase className="w-3.5 h-3.5 text-brand-500" />
            {workspaceLabel}
          </Link>

          {!isAuthenticated && (
            <Link
              to="/auth"
              className="text-xs font-bold px-3.5 py-1.5 rounded-full bg-brand-600 hover:bg-brand-700 text-white transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <LogIn className="w-3.5 h-3.5" />
              Sign In
            </Link>
          )}

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors"
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>

          {/* Profile Dropdown */}
          <div className="relative">
            <button
              onClick={() => setProfileDropdown(!profileDropdown)}
              className="flex items-center gap-2 p-1 rounded-full border border-slate-200 dark:border-navy-800 hover:bg-slate-100 dark:hover:bg-navy-800 transition-all duration-200"
              aria-label="Open workspace menu"
            >
              <img
                src={resolveAssetUrl(currentUser.avatar)}
                alt={currentUser.name}
                className="w-8 h-8 rounded-full object-cover"
              />
              <ChevronDown className="w-4 h-4 text-slate-550 mr-1" />
            </button>

            {profileDropdown && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setProfileDropdown(false)} />
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 dark:border-navy-800 bg-white dark:bg-navy-900 p-2 shadow-2xl z-20 transition-all duration-300">
                  <div className="px-3 py-2 border-b border-slate-150 dark:border-navy-800 mb-2">
                    <p className="text-[11px] text-slate-400">
                      {isAuthenticated ? 'Signed in as' : 'Preview Workspace'}
                    </p>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{currentUser.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-350 truncate">{currentUser.email}</p>
                  </div>

                  <div className="px-3 py-1 mb-1">
                    <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Switch Portal</p>
                  </div>

                  <button
                    onClick={() => handleRoleChange('candidate')}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors mb-1"
                  >
                    <span className="flex items-center gap-2 text-slate-750 dark:text-slate-200">
                      <User className="w-4 h-4 text-brand-500" />
                      Job Seeker Portal
                    </span>
                    {userRole === 'candidate' && <Check className="w-4 h-4 text-brand-500" />}
                  </button>

                  <button
                    onClick={() => handleRoleChange('recruiter')}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors mb-1"
                  >
                    <span className="flex items-center gap-2 text-slate-750 dark:text-slate-200">
                      <Terminal className="w-4 h-4 text-indigo-500" />
                      Employer Portal
                    </span>
                    {userRole === 'recruiter' && <Check className="w-4 h-4 text-brand-500" />}
                  </button>

                  <button
                    onClick={() => handleRoleChange('admin')}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs font-medium hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors mb-2"
                  >
                    <span className="flex items-center gap-2 text-slate-750 dark:text-slate-200">
                      <ShieldAlert className="w-4 h-4 text-purple-500" />
                      Super Admin Console
                    </span>
                    {userRole === 'admin' && <Check className="w-4 h-4 text-brand-500" />}
                  </button>

                  <button
                    onClick={() => {
                      setProfileDropdown(false);
                      if (isAuthenticated) logout();
                      navigate('/auth');
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    {isAuthenticated ? 'Sign Out / Switch Account' : 'Sign In / Create Account'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Mobile Menu Toggle */}
        <div className="flex md:hidden items-center gap-3">
          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white/50 dark:bg-navy-900/50"
            aria-label="Toggle theme"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="p-2 rounded-xl border border-slate-200 dark:border-navy-800 bg-white/50 dark:bg-navy-900/50"
            aria-label="Toggle menu"
          >
            {isOpen ? <X className="w-5 h-5 text-slate-700 dark:text-white" /> : <Menu className="w-5 h-5 text-slate-700 dark:text-white" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {isOpen && (
        <div className="lg:hidden border-t border-slate-200/55 dark:border-navy-800/40 bg-slate-50 dark:bg-navy-950 px-4 pt-3 pb-6 flex flex-col gap-2 shadow-inner">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              to={link.path}
              onClick={() => setIsOpen(false)}
              className={`text-sm font-medium py-2 px-3 rounded-xl transition-all ${
                isActive(link.path)
                  ? 'bg-brand-50 dark:bg-navy-900 text-brand-500 font-semibold'
                  : 'text-slate-650 hover:bg-slate-100 dark:text-slate-350 dark:hover:bg-navy-900/50'
              }`}
            >
              {link.name}
            </Link>
          ))}
          <div className="h-px bg-slate-200 dark:bg-navy-800 my-2" />
          <div className="flex flex-col gap-2">
            <p className="text-[10px] uppercase font-bold text-slate-400 px-3 tracking-wider">Select Portal</p>
            <div className="grid grid-cols-3 gap-2 px-2">
              {[
                { id: 'candidate', label: 'Job Seeker' },
                { id: 'recruiter', label: 'Employer' },
                { id: 'admin', label: 'Super Admin' }
              ].map((roleOpt) => (
                <button
                  key={roleOpt.id}
                  onClick={() => {
                    handleRoleChange(roleOpt.id);
                    setIsOpen(false);
                  }}
                  className={`py-2 px-1 rounded-xl text-center text-[10px] font-semibold border ${
                    userRole === roleOpt.id
                      ? 'border-brand-500 text-brand-500 bg-brand-50/20'
                      : 'border-slate-200 dark:border-navy-850'
                  }`}
                >
                  {roleOpt.label}
                </button>
              ))}
            </div>
            <Link
              to="/auth"
              onClick={() => setIsOpen(false)}
              className="mt-2 mx-2 py-2.5 rounded-xl bg-brand-600 text-white text-center text-xs font-bold"
            >
              {isAuthenticated ? 'Account & OTP Verification' : 'Sign In / Register'}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};
