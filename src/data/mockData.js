// Mock & Offline Fallback Database for Jobify

export const TESTIMONIALS = [
  {
    id: 1,
    name: "Sarah Jenkins",
    role: "Lead Frontend Engineer at Stripe",
    text: "Jobify completely changed my job hunting experience. The AI resume analyzer parsed my PDF into a clean profile and bumped my response rate by 80%. I landed a job in under 2 weeks!",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150"
  },
  {
    id: 2,
    name: "David Chen",
    role: "University Student at Georgia Tech",
    text: "The Jobify opportunities hub and skill verification quizzes helped me stand out with verified React badges. I secured an internship at a top fintech startup and expanded my network!",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150"
  },
  {
    id: 3,
    name: "Marcus Vance",
    role: "Head of Talent Acquisition at Linear",
    text: "As a recruiter, Jobify's boolean candidate search and Screening -> Technical -> HR -> Offered Kanban pipeline cut our sourcing time by 75%.",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150"
  }
];

export const FAQS = [
  {
    question: "How does Jobify's AI Resume Analyzer and Profile Auto-Fill work?",
    answer: "Upload your PDF or DOCX resume (stored securely in cloud object storage such as Cloudflare R2—never as raw binary in the main database). Jobify parses your skills, education, and work history to compute an ATS compatibility score and instantly populate your digital profile."
  },
  {
    question: "Is Jobify free for job seekers and students?",
    answer: "Yes! Job seekers get free access to the step-by-step Dynamic Profile Builder, AI Resume Analyzer, radius & salary bracket job search, automated email/SMS job alerts, real-time application tracking, and skill verification quizzes."
  },
  {
    question: "How do employers benefit from the Jobify Recruiter Portal?",
    answer: "Employers get customizable company branding pages, structured job postings with mandatory vs. optional skills and custom screening questions, a visual mini-ATS Kanban board (Screening -> Technical -> HR -> Offered), boolean candidate database search, and WebRTC screening interviews."
  },
  {
    question: "Can verified partners host hackathons or early-launch cohorts on Jobify?",
    answer: "Yes, verified corporate and university partners can list hackathons, internships, and mentorship programs, and early partner employers qualify for 6–12 months of free premium access during regional niche launches."
  }
];

export const COMPANYS = [
  { name: "Google", slug: "google", logo: "G" },
  { name: "Apple", slug: "apple", logo: "A" },
  { name: "Stripe", slug: "stripe", logo: "S" },
  { name: "Linear", slug: "linear", logo: "L" },
  { name: "Meta", slug: "meta", logo: "M" },
  { name: "Netflix", slug: "netflix", logo: "N" }
];

export const JOBS = [
  {
    id: "job-1",
    title: "Senior React Engineer",
    company: "Stripe",
    companySlug: "stripe",
    logo: "S",
    salary: "₹15,00,000 - ₹18,50,000",
    salaryMin: 1500000,
    salaryMax: 1850000,
    skills: ["React", "TypeScript", "TailwindCSS", "REST APIs"],
    mandatorySkills: ["React", "TypeScript"],
    optionalSkills: ["TailwindCSS", "REST APIs", "Next.js"],
    location: "Bengaluru, India (Hybrid)",
    workplaceType: "Hybrid",
    department: "Engineering",
    nicheCategory: "Tech & SaaS",
    experience: "5+ Years",
    sourceType: "partner",
    aiMatch: 96,
    postedTime: "2 hours ago",
    customScreeningQuestions: [
      { id: "sq-1", question: "How many years of production React & TypeScript experience do you have?", type: "text", required: true },
      { id: "sq-2", question: "Are you comfortable working in a hybrid setup?", type: "yes_no", required: true }
    ],
    description: "Stripe is seeking an expert React Developer to join our core dashboard architecture team. You will build highly responsive web dashboards that support millions of global e-commerce merchants.",
    responsibilities: [
      "Design, implement, and maintain high-fidelity merchant dashboard features.",
      "Collaborate with product designers to craft interactive UI and animations.",
      "Optimize core web performance metrics (LCP, FID, CLS) across all subdomains."
    ],
    recruiter: {
      name: "Olivia Rhye",
      role: "Global Talent Lead at Stripe",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150"
    }
  },
  {
    id: "job-2",
    title: "AI UI/UX Designer",
    company: "Linear",
    companySlug: "linear",
    logo: "L",
    salary: "₹13,00,000 - ₹16,00,000",
    salaryMin: 1300000,
    salaryMax: 1600000,
    skills: ["Figma", "Framer Motion", "Design Systems", "Prototyping"],
    mandatorySkills: ["Figma", "Design Systems"],
    optionalSkills: ["Framer Motion", "Prototyping"],
    location: "Remote (India / Global)",
    workplaceType: "Remote",
    department: "Design",
    nicheCategory: "Product & Design",
    experience: "3+ Years",
    sourceType: "direct",
    aiMatch: 88,
    postedTime: "5 hours ago",
    customScreeningQuestions: [
      { id: "sq-3", question: "Share a link to your design system case study or portfolio.", type: "text", required: true }
    ],
    description: "Linear builds tools that developers love. We are searching for an interface designer focused on crafting AI-assisted scheduling, roadmap modeling, and collaborative flow components.",
    responsibilities: [
      "Pioneer the visual system for Linear's upcoming conversational workspace integration.",
      "Build high-fidelity prototypes and export React-ready UI styles.",
      "Iterate on micro-interactions, dark mode patterns, and keyboard-first shortcuts."
    ],
    recruiter: {
      name: "Karla Adams",
      role: "Head of Product Design at Linear",
      avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150"
    }
  },
  {
    id: "job-3",
    title: "Java Developer with React",
    company: "Google",
    companySlug: "google",
    logo: "G",
    salary: "₹18,00,000 - ₹22,00,000",
    salaryMin: 1800000,
    salaryMax: 2200000,
    skills: ["Java", "React", "Spring Boot", "PostgreSQL", "Elasticsearch"],
    mandatorySkills: ["Java", "React"],
    optionalSkills: ["Spring Boot", "PostgreSQL", "Elasticsearch"],
    location: "Pune, India (Hybrid)",
    workplaceType: "Hybrid",
    department: "Engineering",
    nicheCategory: "Tech & SaaS",
    experience: "5+ Years",
    sourceType: "direct",
    aiMatch: 84,
    postedTime: "1 day ago",
    customScreeningQuestions: [
      { id: "sq-4", question: "Describe a high-throughput Java + React system you scaled.", type: "text", required: false }
    ],
    description: "Join our Pune Cloud Engineering squad building full-stack enterprise hiring and search pipelines powered by Java microservices, PostgreSQL, Elasticsearch, and React.",
    responsibilities: [
      "Develop low-latency Java & Spring Boot APIs integrated with Elasticsearch.",
      "Build modular React frontends for enterprise analytics dashboards.",
      "Establish automated testing and continuous deployment strategies."
    ],
    recruiter: {
      name: "Marcus Aurelius",
      role: "Director of Engineering Talent",
      avatar: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150"
    }
  },
  {
    id: "job-4",
    title: "Clinical Informatics & Healthcare Specialist",
    company: "Apollo HealthTech",
    companySlug: "apollo-healthtech",
    logo: "A",
    salary: "₹9,00,000 - ₹12,50,000",
    salaryMin: 900000,
    salaryMax: 1250000,
    skills: ["Healthcare Operations", "HL7/FHIR", "Patient Triage", "SQL"],
    mandatorySkills: ["Healthcare Operations", "HL7/FHIR"],
    optionalSkills: ["Patient Triage", "SQL"],
    location: "New Delhi, India (On-site)",
    workplaceType: "On-site",
    department: "Healthcare",
    nicheCategory: "Healthcare roles in Delhi",
    experience: "1-2 Years",
    sourceType: "aggregated",
    aiMatch: 79,
    postedTime: "2 days ago",
    customScreeningQuestions: [],
    description: "Part of Jobify's Delhi Healthcare micro-niche launch cohort. Coordinate digital patient records, diagnostic workflows, and hospital staffing metrics across NCR clinics.",
    responsibilities: [
      "Manage HL7/FHIR clinical data interoperability pipelines across Delhi NCR hospitals.",
      "Partner with doctors and nursing leads to streamline patient onboarding."
    ],
    recruiter: {
      name: "Dr. Ananya Rao",
      role: "Healthcare Talent Partner",
      avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150"
    }
  },
  {
    id: "job-5",
    title: "AI Research Engineer",
    company: "Meta",
    companySlug: "meta",
    logo: "M",
    salary: "₹21,00,000 - ₹26,00,000",
    salaryMin: 2100000,
    salaryMax: 2600000,
    skills: ["PyTorch", "Transformers", "Python", "CUDA", "C++"],
    mandatorySkills: ["PyTorch", "Python"],
    optionalSkills: ["Transformers", "CUDA", "C++"],
    location: "Hyderabad, India (On-site)",
    workplaceType: "On-site",
    department: "Research",
    nicheCategory: "AI & ML",
    experience: "4+ Years",
    sourceType: "partner",
    aiMatch: 72,
    postedTime: "3 days ago",
    customScreeningQuestions: [],
    description: "Meta AI Research is looking for engineers to implement optimization techniques for training large language models and semantic candidate-matching embeddings.",
    responsibilities: [
      "Develop state-of-the-art architectures for multimodal and semantic matching LLMs.",
      "Profile and optimize CUDA training pipelines on GPU clusters.",
      "Collaborate with researchers to publish reproducible deep learning systems."
    ],
    recruiter: {
      name: "Emily Watson",
      role: "Principal AI Recruiter at Meta",
      avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150"
    }
  }
];

export const OPPORTUNITIES = [
  {
    id: "opp-1",
    type: "hackathon",
    title: "JobifyHack 2026: AI for Good",
    organizer: "Jobify + Google Cloud",
    bannerColor: "from-blue-600 to-indigo-600",
    prize: "₹20,00,000 Cash Pool",
    registered: 1840,
    status: "Open",
    daysLeft: 8,
    skills: ["Generative AI", "React", "Cloud Functions"]
  },
  {
    id: "opp-2",
    type: "internship",
    title: "Interactive UX Engineering Intern",
    organizer: "Linear Software",
    bannerColor: "from-slate-800 to-navy-950",
    prize: "₹70,000/Month + Equity",
    registered: 3450,
    status: "Apply Now",
    daysLeft: 12,
    skills: ["React", "Framer Motion", "TailwindCSS"]
  },
  {
    id: "opp-3",
    type: "competition",
    title: "Global Algorithmic Battle Royale",
    organizer: "Jobify Competitive Guild",
    bannerColor: "from-emerald-600 to-teal-700",
    prize: "Gold Medal + Studio Display",
    registered: 840,
    status: "Open",
    daysLeft: 3,
    skills: ["Data Structures", "Algorithms", "C++", "Python"]
  },
  {
    id: "opp-4",
    type: "mentorship",
    title: "SaaS Scaling: 0 to ₹80 Crore ARR Masterclass",
    organizer: "Stripe Founders Network",
    bannerColor: "from-purple-600 to-pink-600",
    prize: "1-on-1 VC Pitch Sessions",
    registered: 650,
    status: "Register",
    daysLeft: 15,
    skills: ["Business Models", "Pitching", "Growth Strategy"]
  },
  {
    id: "opp-5",
    type: "workshop",
    title: "React 19 & Elasticsearch Architecture Deep-Dive",
    organizer: "Jobify Engineering Guild",
    bannerColor: "from-amber-500 to-orange-600",
    prize: "Verified Certificate Badge",
    registered: 1200,
    status: "Register Now",
    daysLeft: 2,
    skills: ["React", "Elasticsearch", "Cloudflare R2"]
  }
];

export const FEED_POSTS = [
  {
    id: "post-1",
    author: {
      name: "Vansh Karnwal",
      title: "Fullstack Architect | Building Jobify",
      avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150",
      isVerified: true
    },
    content: "Thrilled to share that we just launched Jobify's new AI-powered Resume Parser & Dynamic Profile Builder! Upload your PDF/DOCX to Cloudflare R2 object storage and auto-populate your digital profile in seconds.",
    likes: 142,
    comments: [
      {
        id: "c-1",
        author: "Alisha Sharma",
        text: "The layout looks super crisp, and the real-time ATS stage tracker is a game changer.",
        time: "1h ago"
      },
      {
        id: "c-2",
        author: "Robert Kowalski",
        text: "Love that boolean search lets us find passive Java + React talent in milliseconds.",
        time: "30m ago"
      }
    ],
    shares: 12,
    time: "3 hours ago",
    likesCount: 142
  },
  {
    id: "post-2",
    author: {
      name: "Olivia Rhye",
      title: "Global Talent Lead at Stripe",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
      isVerified: true
    },
    content: "Transparent hiring stages make all the difference. Moving candidates cleanly from Screening -> Technical -> HR -> Offered inside Jobify's mini ATS keeps recruiters and applicants completely aligned.",
    likes: 890,
    comments: [],
    shares: 45,
    time: "6 hours ago",
    likesCount: 890
  }
];

export const CANDIDATES = [
  {
    id: "cand-1",
    name: "Alex Rivera",
    title: "Senior Full Stack Dev",
    avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150",
    atsScore: 94,
    skills: ["React", "TypeScript", "Node.js", "PostgreSQL", "Docker"],
    verifiedBadges: ["Verified: React"],
    appliedFor: "Senior React Engineer",
    stage: "Shortlisted",
    experience: "6 Years",
    location: "Bengaluru, India",
    workPreference: "hybrid",
    email: "alex.rivera@jobify-demo.io",
    resumeUrl: "https://cdn.jobify.example/resumes/alex_rivera_resume.pdf"
  },
  {
    id: "cand-2",
    name: "Meera Nair",
    title: "Product & UI/UX Engineer",
    avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150",
    atsScore: 88,
    skills: ["Figma", "Design Systems", "Framer Motion", "TailwindCSS"],
    verifiedBadges: ["Verified: UI/UX"],
    appliedFor: "AI UI/UX Designer",
    stage: "Technical",
    experience: "4 Years",
    location: "Remote",
    workPreference: "remote",
    email: "meera.nair@jobify-demo.io",
    resumeUrl: "https://cdn.jobify.example/resumes/meera_nair_design.pdf"
  },
  {
    id: "cand-3",
    name: "John Doe",
    title: "Junior React Dev",
    avatar: "https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=150",
    atsScore: 78,
    skills: ["React", "JavaScript", "HTML/CSS", "TailwindCSS"],
    verifiedBadges: [],
    appliedFor: "Senior React Engineer",
    stage: "Applied",
    experience: "1 Year",
    location: "Pune, India",
    workPreference: "onsite",
    email: "john.doe@jobify-demo.io",
    resumeUrl: "https://cdn.jobify.example/resumes/john_doe_front.pdf"
  },
  {
    id: "cand-4",
    name: "Dr. Sandeep Patel",
    title: "AI Specialist / ML Researcher",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
    atsScore: 96,
    skills: ["Python", "PyTorch", "LLMs", "Transformers", "CUDA"],
    verifiedBadges: ["Verified: Python", "Verified: Cognitive"],
    appliedFor: "AI Research Engineer",
    stage: "Offered",
    experience: "5 Years",
    location: "Hyderabad, India",
    workPreference: "onsite",
    email: "sandeep.patel@jobify-demo.io",
    resumeUrl: "https://cdn.jobify.example/resumes/sandeep_patel_ai.pdf"
  },
  {
    id: "cand-5",
    name: "Li Wei",
    title: "Java & React Systems Architect",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150",
    atsScore: 89,
    skills: ["Java", "React", "Spring Boot", "PostgreSQL", "Elasticsearch"],
    verifiedBadges: ["Verified: Java"],
    appliedFor: "Java Developer with React",
    stage: "Screening",
    experience: "5 Years",
    location: "Pune, India",
    workPreference: "hybrid",
    email: "li.wei@jobify-demo.io",
    resumeUrl: "https://cdn.jobify.example/resumes/li_wei_java.pdf"
  }
];

export const TRENDING_SKILLS = [
  { id: "ts-1", name: "AI Engineering", growth: 145, demand: "Critical", salary: "₹16,50,000", companies: ["Google", "OpenAI", "Meta"] },
  { id: "ts-2", name: "Generative AI", growth: 180, demand: "Critical", salary: "₹17,50,000", companies: ["Anthropic", "Stripe", "Microsoft"] },
  { id: "ts-3", name: "Elasticsearch & Search", growth: 95, demand: "High", salary: "₹14,00,000", companies: ["Stripe", "Meta", "Atlassian"] },
  { id: "ts-4", name: "DevOps & Cloudflare R2", growth: 42, demand: "High", salary: "₹14,00,000", companies: ["Netflix", "Vercel", "Cloudflare"] },
  { id: "ts-5", name: "Full Stack (Java + React)", growth: 38, demand: "High", salary: "₹13,00,000", companies: ["Stripe", "Linear", "Google"] },
  { id: "ts-6", name: "UI/UX Design", growth: 25, demand: "Medium", salary: "₹11,50,000", companies: ["Linear", "Figma", "Apple"] },
  { id: "ts-7", name: "Cloud Computing", growth: 50, demand: "High", salary: "₹13,50,000", companies: ["AWS", "Google", "Azure"] },
  { id: "ts-8", name: "Cyber Security", growth: 65, demand: "Critical", salary: "₹14,50,000", companies: ["CrowdStrike", "Cloudflare", "Palantir"] }
];

export const ROADMAPS = {
  frontend: {
    title: "Modern Frontend Engineer",
    description: "Master HTML/CSS fundamentals, JavaScript, React, Next.js, and accessible UI motion.",
    steps: [
      { id: "f-1", title: "Web Basics", desc: "HTML5 semantic syntax, CSS Flexbox & Grid layouts, and responsive media queries.", completed: true },
      { id: "f-2", title: "Modern JavaScript", desc: "ES6 syntax, asynchronous fetches, promises, closures, and modular code structures.", completed: true },
      { id: "f-3", title: "React Architecture", desc: "React Hooks, Context API, state machines, and virtual DOM rendering performance.", completed: true },
      { id: "f-4", title: "TypeScript & Next.js", desc: "Strict type safety, App Router, SSR/SSG, routing optimizations, and Server Actions.", completed: false },
      { id: "f-5", title: "Framer Motion & Tailwind", desc: "Smooth layout transitions, micro-interactions, and clean responsive design systems.", completed: false },
      { id: "f-6", title: "Web Performance & SEO", desc: "Core Web Vitals optimization (LCP, INP, CLS), semantic HTML, and bundle reduction.", completed: false }
    ]
  },
  ai: {
    title: "AI & Semantic Search Engineer",
    description: "Master Python fundamentals, PyTorch, semantic embeddings, and scalable search systems.",
    steps: [
      { id: "a-1", title: "Python & Analytics", desc: "Core Python algorithms, NumPy matrices, Pandas dataframes, and descriptive plots.", completed: true },
      { id: "a-2", title: "Machine Learning Foundations", desc: "Supervised and unsupervised models, loss gradients, regression, and tree classifiers.", completed: false },
      { id: "a-3", title: "Deep Learning (PyTorch)", desc: "Building neural networks, backpropagation, weight initialization, and model fitting.", completed: false },
      { id: "a-4", title: "Transformers & Semantic Matching", desc: "Attention mechanisms, vector embeddings, and skill-ontology ranking models.", completed: false },
      { id: "a-5", title: "Elasticsearch & RAG", desc: "Inverted indexes, boolean query ASTs, hybrid vector search, and RAG pipelines.", completed: false },
      { id: "a-6", title: "Production Deployment", desc: "Containerizing inference APIs, object storage pipelines, and telemetry monitoring.", completed: false }
    ]
  }
};

export const CERTIFICATIONS = [
  { id: "cert-1", name: "AWS Certified Cloud Practitioner", provider: "Amazon Web Services", duration: "12 Hours", level: "Beginner", rating: 4.8 },
  { id: "cert-2", name: "Google UX Design Professional Certificate", provider: "Google", duration: "48 Hours", level: "Intermediate", rating: 4.9 },
  { id: "cert-3", name: "Meta Frontend Developer Professional Certificate", provider: "Meta", duration: "32 Hours", level: "Beginner", rating: 4.7 },
  { id: "cert-4", name: "Generative AI Fundamentals", provider: "DeepLearning.AI", duration: "8 Hours", level: "Intermediate", rating: 4.9 }
];
