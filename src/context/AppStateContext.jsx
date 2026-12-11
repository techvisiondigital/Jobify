import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { JOBS, OPPORTUNITIES, FEED_POSTS, CANDIDATES } from '../data/mockData';
import { apiRequest, getAuthToken, setAuthToken } from '../lib/api';
import { firebaseAuth, googleProvider, isFirebaseClientEnabled } from '../lib/firebase';
import { signInWithPopup } from '@firebase/auth';

const AppStateContext = createContext();

const DEFAULT_USER = {
  id: null,
  name: 'Vansh Karnwal',
  title: 'Fullstack Software Architect',
  email: 'vansh.karnwal@jobify-demo.io',
  phone: '',
  role: 'candidate',
  avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
  isDemo: false,
  emailVerified: false,
  phoneVerified: false,
  resumeUploaded: false,
  resumeUrl: '',
  storageProvider: '',
  resumeDetails: null,
  verifiedBadges: [],
  workPreference: 'hybrid',
  expectedSalary: '',
  preferredLocation: '',
  locationRadiusKm: 50,
  searchable: true,
  profileCompletionPct: 45,
  companyId: null,
  companySlug: null,
  credits: 0
};

const DEFAULT_RESUME_BUILDER = {
  personal: {
    name: 'Vansh Karnwal',
    email: 'vansh.karnwal@jobify-demo.io',
    phone: '+91 98765 43210',
    location: 'Bengaluru, India',
    linkedin: 'linkedin.com/in/vanshkarnwal',
    github: 'github.com/vanshkarnwal',
    portfolio: 'vanshk.dev'
  },
  education: [
    {
      degree: 'B.Tech in Computer Science',
      college: 'Delhi Technological University',
      cgpa: '9.1/10',
      gradYear: '2026'
    }
  ],
  skills: {
    technical: ['React', 'JavaScript', 'TypeScript', 'Git'],
    soft: ['Problem Solving', 'Team Leadership', 'Written Communication'],
    tools: ['VS Code', 'Figma', 'Docker'],
    frameworks: ['Vite', 'TailwindCSS', 'Node.js']
  },
  experience: [
    {
      role: 'Frontend Engineering Intern',
      company: 'Stripe',
      duration: 'June 2025 - August 2025',
      desc: 'Designed responsive dashboard analytics modules using React & Recharts. Optimized load metrics resulting in 22% improvement in LCP.'
    }
  ],
  certifications: [
    { name: 'Meta Frontend Developer Certificate', issuer: 'Meta', year: '2025' }
  ],
  achievements: [
    {
      name: '1st Place, Cloud Engineering Hackathon 2025',
      details: 'Built cloud-based automated screening assistance prototype using object storage and search indexes.'
    }
  ],
  preferences: {
    workPreference: 'hybrid',
    preferredLocation: 'Bengaluru, India',
    locationRadiusKm: 50,
    expectedSalary: '1500000',
    searchable: true
  }
};

export const AppStateProvider = ({ children }) => {
  const [userRole, setUserRoleState] = useState(() => localStorage.getItem('userRole') || 'candidate');
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState(DEFAULT_USER);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  // Core Platform States (hydrated from Jobify Express backend)
  const [jobs, setJobs] = useState(JOBS);
  const [appliedJobIds, setAppliedJobIds] = useState([]);
  const [savedJobIds, setSavedJobIds] = useState([]);
  const [opportunities, setOpportunities] = useState(OPPORTUNITIES);
  const [feedPosts, setFeedPosts] = useState(FEED_POSTS);
  const [candidates, setCandidates] = useState(CANDIDATES);
  const [interviews, setInterviews] = useState([
    { id: 'int-1', roomId: 'jbfy-demo-1', candidateName: 'Meera Nair', role: 'AI UI/UX Designer', date: '2026-06-02', time: '10:00 AM', mode: 'webrtc', status: 'Upcoming' },
    { id: 'int-2', roomId: 'jbfy-demo-2', candidateName: 'Alex Rivera', role: 'Senior React Engineer', date: '2026-06-04', time: '02:30 PM', mode: 'webrtc', status: 'Upcoming' }
  ]);
  const [chatbotMessages, setChatbotMessages] = useState([
    {
      id: 'msg-1',
      sender: 'ai',
      text: 'Hi! I am Jobify AI, your career and hiring assistant. Ask me about jobs, resume parsing, skill tests, or portal workflows!'
    }
  ]);
  const [subscriptionTier, setSubscriptionTier] = useState('free');
  const [pendingJobs, setPendingJobs] = useState([]);
  const [verifiedCompanies, setVerifiedCompanies] = useState(['Google', 'Stripe', 'Linear', 'Meta']);
  const [resumeBuilderData, setResumeBuilderData] = useState(DEFAULT_RESUME_BUILDER);

  const applyUserPayload = useCallback((user) => {
    if (!user) return;
    setCurrentUser({
      id: user.id || null,
      name: user.name || DEFAULT_USER.name,
      title: user.title || DEFAULT_USER.title,
      email: user.email || DEFAULT_USER.email,
      phone: user.phone || '',
      role: user.role || 'candidate',
      avatar: user.avatar || DEFAULT_USER.avatar,
      isDemo: Boolean(user.isDemo || String(user.id || '').startsWith('demo-')),
      emailVerified: Boolean(user.emailVerified),
      phoneVerified: Boolean(user.phoneVerified),
      resumeUploaded: Boolean(user.resumeUploaded || user.resumeUrl),
      resumeUrl: user.resumeUrl || user.resumeDetails?.resumeUrl || '',
      storageProvider: user.storageProvider || user.resumeDetails?.storageProvider || '',
      resumeDetails: user.resumeDetails || null,
      verifiedBadges: Array.isArray(user.verifiedBadges) ? user.verifiedBadges : [],
      workPreference: user.workPreference || user.resumeBuilderData?.preferences?.workPreference || 'hybrid',
      expectedSalary: user.expectedSalary || user.resumeBuilderData?.preferences?.expectedSalary || '',
      preferredLocation: user.preferredLocation || user.resumeBuilderData?.preferences?.preferredLocation || '',
      locationRadiusKm: user.locationRadiusKm || user.resumeBuilderData?.preferences?.locationRadiusKm || 50,
      searchable: user.searchable !== undefined ? Boolean(user.searchable) : true,
      profileCompletionPct: user.profileCompletionPct ?? null,
      companyId: user.companyId || null,
      companySlug: user.companySlug || null,
      isBlocked: Boolean(user.isBlocked),
      credits: user.credits ?? user.creditsBalance ?? 0
    });
    if (user.role) setUserRoleState(user.role);
    if (Array.isArray(user.appliedJobIds)) setAppliedJobIds(user.appliedJobIds);
    if (Array.isArray(user.savedJobIds)) setSavedJobIds(user.savedJobIds);
    if (user.subscriptionTier) setSubscriptionTier(user.subscriptionTier);
    if (user.resumeBuilderData) setResumeBuilderData(user.resumeBuilderData);
  }, []);

  // Hydrate public + role-authorized state from backend API without triggering 401/403 noise
  const refreshAll = useCallback(async (roleOverride) => {
    try {
      const token = getAuthToken();
      const [meRes, jobsRes, oppRes, feedRes] = await Promise.all([
        token ? apiRequest('/auth/me').catch(() => null) : Promise.resolve(null),
        apiRequest('/jobs').catch(() => null),
        apiRequest('/opportunities').catch(() => null),
        apiRequest('/feed').catch(() => null)
      ]);

      if (jobsRes?.jobs) setJobs(jobsRes.jobs);
      if (oppRes?.opportunities) setOpportunities(oppRes.opportunities);
      if (feedRes?.posts) setFeedPosts(feedRes.posts);

      if (token && meRes?.authenticated && meRes?.user) {
        setIsAuthenticated(true);
        applyUserPayload(meRes.user);
        const effectiveRole = meRes.user.role || roleOverride || 'candidate';

        if (effectiveRole === 'candidate') {
          const [candIntRes, profRes] = await Promise.all([
            apiRequest('/candidate/interviews').catch(() => null),
            apiRequest('/candidate/profile').catch(() => null)
          ]);
          if (candIntRes?.interviews) setInterviews(candIntRes.interviews);
          if (profRes?.profile) {
            if (profRes.profile.resumeBuilderData) setResumeBuilderData(profRes.profile.resumeBuilderData);
            if (profRes.user) applyUserPayload(profRes.user);
          }
        } else if (effectiveRole === 'recruiter') {
          const [candRes, intRes] = await Promise.all([
            apiRequest('/recruiter/candidates').catch(() => null),
            apiRequest('/recruiter/interviews').catch(() => null)
          ]);
          if (candRes?.candidates) setCandidates(candRes.candidates);
          if (intRes?.interviews) setInterviews(intRes.interviews);
        } else if (effectiveRole === 'admin') {
          const [adminRes, candRes, intRes] = await Promise.all([
            apiRequest('/admin/overview').catch(() => null),
            apiRequest('/recruiter/candidates').catch(() => null),
            apiRequest('/recruiter/interviews').catch(() => null)
          ]);
          if (adminRes) {
            if (adminRes.pendingJobs) setPendingJobs(adminRes.pendingJobs);
            if (adminRes.verifiedCompanies) setVerifiedCompanies(adminRes.verifiedCompanies);
          }
          if (candRes?.candidates) setCandidates(candRes.candidates);
          if (intRes?.interviews) setInterviews(intRes.interviews);
        }
      } else {
        if (token && meRes && meRes.authenticated === false) {
          setAuthToken(null);
        }
        setIsAuthenticated(false);
        setCurrentUser(DEFAULT_USER);
      }
    } catch {
      setIsAuthenticated(false);
    } finally {
      setAuthReady(true);
    }
  }, [applyUserPayload]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) refreshAll();
    });
    return () => {
      cancelled = true;
    };
  }, [refreshAll]);

  useEffect(() => {
    localStorage.setItem('userRole', userRole);
  }, [userRole]);

  const setUserRole = (role) => {
    setUserRoleState(role);
    if (getAuthToken() && role !== 'admin') {
      apiRequest('/auth/role', {
        method: 'PATCH',
        body: JSON.stringify({ role })
      })
        .then((res) => {
          if (res?.user) applyUserPayload(res.user);
        })
        .catch(() => {});
    }
  };

  // Auth Actions
  const loginWithCredentials = async ({ email, password, role }) => {
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, role })
    });
    if (res.token) setAuthToken(res.token);
    setIsAuthenticated(true);
    applyUserPayload(res.user);
    const activeRole = res.user?.role || role || 'candidate';
    setUserRoleState(activeRole);
    await refreshAll(activeRole);
    return res.user;
  };

  const registerWithCredentials = async ({ name, email, password, phone, role }) => {
    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, phone, role })
    });
    if (res.token) setAuthToken(res.token);
    setIsAuthenticated(true);
    applyUserPayload(res.user);
    const activeRole = res.user?.role || role || 'candidate';
    setUserRoleState(activeRole);
    await refreshAll(activeRole);
    return res.user;
  };

  const loginAsDemo = async (role = 'candidate') => {
    const res = await apiRequest('/auth/demo', {
      method: 'POST',
      body: JSON.stringify({ role })
    });
    if (res.token) setAuthToken(res.token);
    setIsAuthenticated(true);
    const userPayload = res.user ? { ...res.user, isDemo: true } : null;
    if (userPayload) applyUserPayload(userPayload);
    const activeRole = res.user?.role || role;
    setUserRoleState(activeRole);
    await refreshAll(activeRole);
    return userPayload;
  };

  const loginWithGoogle = async (role) => {
    if (!isFirebaseClientEnabled || !firebaseAuth || !googleProvider) throw new Error('Google sign-in is not configured. Use email and password.');
    const result = await signInWithPopup(firebaseAuth, googleProvider);
    const idToken = await result.user.getIdToken();

    const res = await apiRequest('/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ idToken, role })
    });
    if (res.token) setAuthToken(res.token);
    setIsAuthenticated(true);
    applyUserPayload(res.user);
    const activeRole = res.user?.role || role || 'candidate';
    setUserRoleState(activeRole);
    await refreshAll(activeRole);
    return res.user;
  };

  // OTP & Password Recovery
  const sendOtp = async ({ channel = 'email', email, phone, target, identifier, purpose = isAuthenticated ? 'verify' : 'login' }) => {
    const resolvedId = identifier || target || (channel === 'sms' ? phone : email);
    return apiRequest('/auth/otp/send', {
      method: 'POST',
      body: JSON.stringify({ channel, email, phone, identifier: resolvedId, purpose })
    });
  };

  const verifyOtp = async ({ channel = 'email', email, phone, target, identifier, code, purpose = isAuthenticated ? 'verify' : 'login' }) => {
    const resolvedId = identifier || target || (channel === 'sms' ? phone : email);
    const res = await apiRequest('/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ channel, email, phone, identifier: resolvedId, code, purpose })
    });
    if (res.token) setAuthToken(res.token);
    if (res.user) applyUserPayload(res.user);
    if (res.token && res.user?.role) setUserRoleState(res.user.role);
    if (res.token) await refreshAll();
    return res;
  };

  const requestPasswordReset = async (email) => {
    return apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email })
    });
  };

  const resetPassword = async ({ email, code, newPassword }) => {
    return apiRequest('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword })
    });
  };

  const logout = () => {
    if (getAuthToken()) void apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setIsAuthenticated(false);
    setCurrentUser(DEFAULT_USER);
    setCandidates([]);
    setInterviews([]);
    setUserRoleState('candidate');
    setAppliedJobIds([]);
    setSavedJobIds([]);
    setPendingJobs([]);
    setSubscriptionTier('free');
    setResumeBuilderData(DEFAULT_RESUME_BUILDER);
    refreshAll();
  };

  // Job Actions (supports custom screening answers)
  const applyToJob = async (jobId, screeningAnswers = []) => {
    if (appliedJobIds.includes(jobId)) return false;

    const matchedJob = jobs.find((j) => j.id === jobId);
    const optimisticCandidate = {
      id: `cand-user-${Date.now()}`,
      name: currentUser.name,
      title: currentUser.title,
      avatar: currentUser.avatar,
      atsScore: currentUser.resumeDetails?.atsScore ?? 85,
      skills: currentUser.resumeDetails?.skills || ['React', 'TailwindCSS', 'JavaScript'],
      appliedFor: matchedJob ? matchedJob.title : 'Open Role',
      stage: 'Applied',
      experience: '3 Years',
      email: currentUser.email,
      resumeUrl: currentUser.resumeUrl || currentUser.resumeDetails?.resumeUrl || currentUser.resumeDetails?.fileName || ''
    };

    const res = await apiRequest(`/jobs/${jobId}/apply`, {
      method: 'POST',
      body: JSON.stringify({ screeningAnswers })
    });
    if (res.appliedJobIds) {
      setAppliedJobIds(res.appliedJobIds);
    } else {
      setAppliedJobIds((prev) => [...prev, jobId]);
    }
    if (res.candidate) {
      setCandidates((prev) => [res.candidate, ...prev.filter((c) => c.id !== res.candidate.id)]);
    } else {
      setCandidates((prev) => [optimisticCandidate, ...prev]);
    }
    return res;
  };

  const toggleSaveJob = (jobId) => {
    setSavedJobIds((prev) =>
      prev.includes(jobId) ? prev.filter((id) => id !== jobId) : [...prev, jobId]
    );
    apiRequest(`/jobs/${jobId}/save`, { method: 'POST' })
      .then((res) => {
        if (res.savedJobIds) setSavedJobIds(res.savedJobIds);
      })
      .catch(() => {});
  };

  const registerOpportunity = async (oppId) => {
    const res = await apiRequest(`/opportunities/${oppId}/register`, { method: 'POST' });
    if (res.opportunity) {
      setOpportunities((prev) => prev.map((o) => (o.id === oppId ? res.opportunity : o)));
    }
    return res;
  };

  // Feed Actions
  const addPost = (text) => {
    const tempId = `post-${Date.now()}`;
    const optimisticPost = {
      id: tempId,
      author: {
        name: currentUser.name,
        title: currentUser.title,
        avatar: currentUser.avatar,
        isVerified: true
      },
      content: text,
      likes: 0,
      comments: [],
      shares: 0,
      time: 'Just now',
      likesCount: 0,
      userHasLiked: false
    };
    setFeedPosts((prev) => [optimisticPost, ...prev]);

    apiRequest('/feed', {
      method: 'POST',
      body: JSON.stringify({ content: text })
    })
      .then((res) => {
        if (res.post) {
          setFeedPosts((prev) => prev.map((p) => (p.id === tempId ? res.post : p)));
        }
      })
      .catch(() => {});
  };

  const likePost = (postId) => {
    setFeedPosts((prev) =>
      prev.map((post) => {
        if (post.id === postId) {
          const liked = !post.userHasLiked;
          return {
            ...post,
            userHasLiked: liked,
            likesCount: liked ? post.likesCount + 1 : Math.max(0, post.likesCount - 1)
          };
        }
        return post;
      })
    );
    apiRequest(`/feed/${postId}/like`, { method: 'POST' })
      .then((res) => {
        if (res.post) {
          setFeedPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
        }
      })
      .catch(() => {});
  };

  const addCommentToPost = (postId, text) => {
    setFeedPosts((prev) =>
      prev.map((post) => {
        if (post.id === postId) {
          return {
            ...post,
            comments: [
              ...post.comments,
              { id: `comment-${Date.now()}`, author: currentUser.name, text, time: 'Just now' }
            ]
          };
        }
        return post;
      })
    );
    apiRequest(`/feed/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text })
    })
      .then((res) => {
        if (res.post) {
          setFeedPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
        }
      })
      .catch(() => {});
  };

  // Recruiter Actions
  const updateCandidateStage = (candidateId, newStage, feedback = '') => {
    setCandidates((prev) =>
      prev.map((cand) => (cand.id === candidateId ? { ...cand, stage: newStage } : cand))
    );
    apiRequest(`/recruiter/candidates/${candidateId}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage: newStage, feedback })
    }).catch(() => {});
  };

  const scheduleInterview = (candidateName, role, date, time, mode = 'webrtc') => {
    const tempId = `int-${Date.now()}`;
    const roomId = `jbfy-${Date.now().toString(36)}`;
    setInterviews((prev) => [{ id: tempId, roomId, candidateName, role, date, time, mode, status: 'Upcoming' }, ...prev]);
    apiRequest('/recruiter/interviews', {
      method: 'POST',
      body: JSON.stringify({ candidateName, role, date, time, mode })
    })
      .then((res) => {
        if (res.interview) {
          setInterviews((prev) => prev.map((i) => (i.id === tempId ? res.interview : i)));
        }
      })
      .catch(() => {});
  };

  // Chatbot Action
  const sendChatbotMessage = (text) => {
    const userMsg = { id: `chat-user-${Date.now()}`, sender: 'user', text };
    setChatbotMessages((prev) => [...prev, userMsg]);

    apiRequest('/chat', {
      method: 'POST',
      body: JSON.stringify({ message: text })
    })
      .then((res) => {
        if (res.reply) {
          setChatbotMessages((prev) => [...prev, res.reply]);
        }
      })
      .catch(() => {
        setChatbotMessages((prev) => [
          ...prev,
          {
            id: `chat-ai-${Date.now()}`,
            sender: 'ai',
            text: 'Jobify AI could not reach the API server right now. Make sure the backend server is running on port 5000.'
          }
        ]);
      });
  };

  // Resume Upload, Cloud Object Storage & Profile Auto-Population
  const uploadAndAnalyzeResume = async (fileOrName) => {
    if (!fileOrName) {
      await apiRequest('/resume', { method: 'DELETE' }).catch(() => {});
      setCurrentUser((prev) => ({
        ...prev,
        resumeUploaded: false,
        resumeUrl: '',
        storageProvider: '',
        resumeDetails: null
      }));
      return null;
    }

    const formData = new FormData();
    if (fileOrName instanceof File) {
      formData.append('resume', fileOrName);
      formData.append('fileName', fileOrName.name);
    } else {
      formData.append('fileName', String(fileOrName));
    }

    let res;
    try {
      res = await apiRequest('/resume/upload', {
        method: 'POST',
        body: formData
      });
    } catch {
      res = await apiRequest('/resume/analyze', {
        method: 'POST',
        body: formData
      });
    }

    if (res.user) {
      applyUserPayload(res.user);
    } else {
      setCurrentUser((prev) => ({
        ...prev,
        resumeUploaded: true,
        resumeUrl: res.resumeUrl || prev.resumeUrl,
        storageProvider: res.storageProvider || prev.storageProvider,
        resumeDetails: res.resumeDetails || prev.resumeDetails
      }));
    }

    if (res.resumeBuilderData) {
      setResumeBuilderData(res.resumeBuilderData);
    }

    return res;
  };

  const upgradeSubscription = async (tier, billingCycle = 'monthly') => {
    const res = await apiRequest('/billing/subscribe', { method: 'POST', body: JSON.stringify({ tier, billingCycle }) });
    if (res.user) applyUserPayload(res.user);
    return res;
  };

  const addPendingJob = (job) => {
    const tempId = `pending-${Date.now()}`;
    const optimistic = {
      ...job,
      id: tempId,
      postedTime: 'Just now',
      aiMatch: Math.floor(Math.random() * 20) + 78
    };
    setPendingJobs((prev) => [...prev, optimistic]);
    apiRequest('/recruiter/jobs', {
      method: 'POST',
      body: JSON.stringify(job)
    })
      .then((res) => {
        if (res.pendingJob) {
          setPendingJobs((prev) => prev.map((j) => (j.id === tempId ? res.pendingJob : j)));
        } else if (res.job) {
          setPendingJobs((prev) => prev.map((j) => (j.id === tempId ? res.job : j)));
        }
      })
      .catch(() => {});
  };

  const approveJob = (jobId) => {
    const jobToApprove = pendingJobs.find((j) => j.id === jobId);
    if (!jobToApprove) return;

    setJobs((prev) => [{ ...jobToApprove, id: `job-${Date.now()}` }, ...prev]);
    setPendingJobs((prev) => prev.filter((j) => j.id !== jobId));

    apiRequest(`/admin/jobs/${jobId}/approve`, { method: 'POST' })
      .then((res) => {
        if (res.approvedJob) {
          setJobs((prev) => [res.approvedJob, ...prev.filter((j) => j.title !== res.approvedJob.title || j.id === res.approvedJob.id)]);
        }
      })
      .catch(() => {});
  };

  const rejectJob = (jobId) => {
    setPendingJobs((prev) => prev.filter((j) => j.id !== jobId));
    apiRequest(`/admin/jobs/${jobId}/reject`, { method: 'POST' }).catch(() => {});
  };

  const toggleCompanyVerification = (companyNameOrId) => {
    setVerifiedCompanies((prev) =>
      prev.includes(companyNameOrId)
        ? prev.filter((c) => c !== companyNameOrId)
        : [...prev, companyNameOrId]
    );
    apiRequest(`/admin/companies/${encodeURIComponent(companyNameOrId)}/verify`, { method: 'POST' })
      .then((res) => {
        if (res.verifiedCompanies) setVerifiedCompanies(res.verifiedCompanies);
      })
      .catch(() => {});
  };

  const saveResumeBuilderData = async (data) => {
    setResumeBuilderData(data);
    try {
      const res = await apiRequest('/candidate/resume-builder', {
        method: 'PUT',
        body: JSON.stringify(data)
      });
      if (res.user) applyUserPayload(res.user);
      if (res.resumeBuilderData) setResumeBuilderData(res.resumeBuilderData);
      return res;
    } catch {
      return null;
    }
  };

  const updateCandidateProfile = async (profilePayload) => {
    const res = await apiRequest('/candidate/profile', {
      method: 'PUT',
      body: JSON.stringify(profilePayload)
    });
    if (res.user) applyUserPayload(res.user);
    if (res.resumeBuilderData) setResumeBuilderData(res.resumeBuilderData);
    return res;
  };

  const submitContact = async (payload) => {
    return apiRequest('/contact', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  };

  return (
    <AppStateContext.Provider
      value={{
        userRole,
        setUserRole,
        currentUser,
        setCurrentUser,
        isAuthenticated,
        refreshAll,
        authReady,
        applyUserPayload,
        loginWithCredentials,
        registerWithCredentials,
        loginAsDemo,
        loginWithGoogle,
        sendOtp,
        verifyOtp,
        requestPasswordReset,
        resetPassword,
        logout,
        jobs,
        appliedJobIds,
        savedJobIds,
        opportunities,
        registerOpportunity,
        feedPosts,
        candidates,
        interviews,
        chatbotMessages,
        applyToJob,
        toggleSaveJob,
        addPost,
        likePost,
        addCommentToPost,
        updateCandidateStage,
        scheduleInterview,
        sendChatbotMessage,
        uploadAndAnalyzeResume,
        subscriptionTier,
        upgradeSubscription,
        pendingJobs,
        addPendingJob,
        approveJob,
        rejectJob,
        verifiedCompanies,
        toggleCompanyVerification,
        resumeBuilderData,
        saveResumeBuilderData,
        updateCandidateProfile,
        submitContact
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAppState = () => useContext(AppStateContext);
