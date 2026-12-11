import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { MainLayout } from './layouts/MainLayout';

// Page Imports
const LandingPage = lazy(() => import('./pages/LandingPage').then(module => ({ default: module.LandingPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then(module => ({ default: module.AuthPage })));
const CandidateDashboard = lazy(() => import('./pages/CandidateDashboard').then(module => ({ default: module.CandidateDashboard })));
const RecruiterDashboard = lazy(() => import('./pages/RecruiterDashboard').then(module => ({ default: module.RecruiterDashboard })));
const AdminDashboard = lazy(() => import('./pages/AdminDashboard').then(module => ({ default: module.AdminDashboard })));
const JobListingPage = lazy(() => import('./pages/JobListingPage').then(module => ({ default: module.JobListingPage })));
const JobDetailsPage = lazy(() => import('./pages/JobDetailsPage').then(module => ({ default: module.JobDetailsPage })));
const ResumeAnalyzerPage = lazy(() => import('./pages/ResumeAnalyzerPage').then(module => ({ default: module.ResumeAnalyzerPage })));
const FeedPage = lazy(() => import('./pages/FeedPage').then(module => ({ default: module.FeedPage })));
const OpportunitiesPage = lazy(() => import('./pages/OpportunitiesPage').then(module => ({ default: module.OpportunitiesPage })));
const CompanyProfilePage = lazy(() => import('./pages/CompanyProfilePage').then(module => ({ default: module.CompanyProfilePage })));
const SkillTestsPage = lazy(() => import('./pages/SkillTestsPage').then(module => ({ default: module.SkillTestsPage })));
const VideoInterviewPage = lazy(() => import('./pages/VideoInterviewPage').then(module => ({ default: module.VideoInterviewPage })));
const AboutPage = lazy(() => import('./pages/AboutPage').then(module => ({ default: module.AboutPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then(module => ({ default: module.ContactPage })));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage').then(module => ({ default: module.NotFoundPage })));

const ROUTE_SEO = [
  { exact: '/', title: 'Jobify - Smart Career & Recruitment Platform', description: 'Jobify connects job seekers, employers, and admins with AI resume parsing, Elasticsearch boolean & radius search, and mini-ATS hiring pipelines.' },
  { exact: '/auth', title: 'Sign In & OTP Verification | Jobify', description: 'Authenticate securely into Jobify with email/password, Google Identity, or Resend/Twilio OTP verification.' },
  { exact: '/jobs', title: 'Advanced Job Search | Jobify', description: 'Search Jobify listings by location radius, salary brackets, experience level, work mode, and exact skills.' },
  { prefix: '/jobs/', title: 'Job Details | Jobify', description: 'Review mandatory vs. optional skills, company details, AI match scores, and screening questions on Jobify.' },
  { prefix: '/companies/', title: 'Employer Branding Page | Jobify', description: 'Explore company culture, verified partner status, employee benefits, and open roles on Jobify.' },
  { exact: '/analyzer', title: 'AI Resume Analyzer | Jobify', description: 'Upload PDF or DOCX resumes to Jobify object storage, compute ATS match scores, and auto-fill your profile.' },
  { exact: '/opportunities', title: 'Opportunities & Hackathons | Jobify', description: 'Discover hackathons, internships, competitions, and mentorship cohorts on Jobify.' },
  { exact: '/feed', title: 'Professional Feed | Jobify', description: 'Connect with candidates, hiring leads, and industry insights on Jobify.' },
  { exact: '/skill-tests', title: 'Skill Verification Tests | Jobify', description: 'Complete timed coding, language, and cognitive assessments to earn Verified Badges on Jobify.' },
  { prefix: '/interviews/', title: 'Video Interview Room | Jobify', description: 'In-platform WebRTC video screening and interview recording powered by Jobify.' },
  { exact: '/candidate-dashboard', title: 'Job Seeker Portal | Jobify', description: 'Manage your Jobify dynamic profile wizard, automated job alerts, and real-time application tracker.' },
  { exact: '/recruiter-dashboard', title: 'Employer Suite & Mini ATS | Jobify', description: 'Manage Jobify company branding, job postings, Kanban ATS pipelines, boolean candidate search, and billing.' },
  { exact: '/admin-dashboard', title: 'Super Admin Console | Jobify', description: 'Verify companies, moderate flagged content, resolve support tickets, and monitor Jobify 23GB cloud capacity.' },
  { exact: '/about', title: 'About Jobify', description: 'Learn about Jobify architecture, transparency principles, and career ecosystem.' },
  { exact: '/contact', title: 'Contact & Support | Jobify', description: 'Submit support tickets or employer partnership inquiries to the Jobify team.' }
];

const RouteSeoUpdater = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const match =
      ROUTE_SEO.find((r) => r.exact === pathname) ||
      ROUTE_SEO.find((r) => r.prefix && pathname.startsWith(r.prefix)) ||
      { title: 'Page Not Found | Jobify', description: 'Jobify career and recruitment platform.' };

    document.title = match.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', match.description);
    }
  }, [pathname]);

  return null;
};

function Workspace({ role, children }) {
  const { authReady, isAuthenticated, currentUser } = useAppState();
  if (!authReady) return <p role="status">Checking your session…</p>;
  if (!isAuthenticated) return <Navigate to="/auth" replace />;
  if (role && currentUser.role !== role) return <Navigate to="/" replace />;
  return children;
}

function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppStateProvider>
          <Router>
            <RouteSeoUpdater />
            <MainLayout>
              <Suspense fallback={<p role="status">Loading page…</p>}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/opportunities" element={<OpportunitiesPage />} />
                <Route path="/jobs" element={<JobListingPage />} />
                <Route path="/jobs/:id" element={<JobDetailsPage />} />
                <Route path="/companies/:slug" element={<CompanyProfilePage />} />
                <Route path="/analyzer" element={<ResumeAnalyzerPage />} />
                <Route path="/feed" element={<FeedPage />} />
                <Route path="/skill-tests" element={<SkillTestsPage />} />
                <Route path="/interviews/:roomId" element={<Workspace><VideoInterviewPage /></Workspace>} />
                <Route path="/candidate-dashboard" element={<Workspace role="candidate"><CandidateDashboard /></Workspace>} />
                <Route path="/recruiter-dashboard" element={<Workspace role="recruiter"><RecruiterDashboard /></Workspace>} />
                <Route path="/admin-dashboard" element={<Workspace role="admin"><AdminDashboard /></Workspace>} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
              </Suspense>
            </MainLayout>
          </Router>
        </AppStateProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

export default App;
