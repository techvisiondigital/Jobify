// Seed data for Jobify (PostgreSQL / Firestore / Local JSON)
// Architecture Note: Never store raw file binaries in DB; store secure object URLs only.

export const MVP_CAPACITY_BASELINE = {
  targetCompanies: 200,
  targetSeekers: 15000,
  targetJobs: 2000,
  totalCapacityGb: 23.0,
  breakdown: {
    resumes: { estSizeMb: 1.0, maxCapMb: 5.0, targetVolume: 15000, targetGb: 15.0 },
    photos: { estSizeMb: 0.5, maxCapMb: 1.0, targetVolume: 15000, targetGb: 7.5 },
    companyMedia: { estSizeMb: 1.5, maxCapMb: 2.0, targetVolume: 200, targetGb: 0.3 },
    dbText: { estSizeKb: 20, targetEntities: 17000, targetGb: 0.2 }
  },
  pricingInrPerGb: {
    r2: 1.25,
    s3: 2.09
  }
};

export const DEFAULT_RESUME_BUILDER = {
  personal: {
    name: 'Vansh Karnwal',
    email: 'vansh.karnwal@gmail.com',
    phone: '+91 98765 43210',
    location: 'Bengaluru, India',
    linkedin: 'linkedin.com/in/vanshkarnwal',
    github: 'github.com/vanshkarnwal',
    portfolio: 'vanshk.dev'
  },
  education: [
    {
      degree: 'B.Tech in Computer Science',
      college: 'IIIT Delhi',
      cgpa: '9.1/10.0',
      gradYear: '2026'
    }
  ],
  skills: {
    technical: ['React', 'JavaScript', 'TypeScript', 'HTML/CSS', 'Git'],
    soft: ['Problem Solving', 'Team Leadership', 'Written Communication'],
    tools: ['VS Code', 'Figma', 'Docker'],
    frameworks: ['Vite', 'TailwindCSS', 'Node.js', 'Next.js']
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
      name: '1st Place, Jobify Cloud Hackathon 2025',
      details: 'Built cloud-based automated screening assistance prototype using multi-agent triggers.'
    }
  ]
};

export const SEED_COMPANIES = [
  {
    id: 'comp-stripe',
    ownerUserId: 'demo-recruiter',
    name: 'Stripe',
    slug: 'stripe',
    tagline: 'Financial infrastructure for the internet.',
    industry: 'Fintech & Payments',
    size: '5,000+ employees',
    website: 'https://stripe.com',
    location: 'Bengaluru / San Francisco',
    culture: 'High-craft engineering culture focused on developer experience, rigorous writing, and global payment reliability.',
    benefits: ['Hybrid & remote flexibility', 'Comprehensive medical cover', 'Annual L&D budget', 'RSU equity package'],
    logoUrl: 'https://ui-avatars.com/api/?name=Stripe&background=635BFF&color=fff&size=128',
    bannerUrl: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200',
    isVerified: true,
    activePlan: 'growth',
    creditsBalance: 250,
    createdAt: '2026-10-15T10:00:00.000Z'
  },
  {
    id: 'comp-linear',
    ownerUserId: 'recruiter-linear',
    name: 'Linear',
    slug: 'linear',
    tagline: 'Purpose-built tool for modern product development.',
    industry: 'Developer Tools',
    size: '100-250 employees',
    website: 'https://linear.app',
    location: 'Remote (Global)',
    culture: 'Craft-obsessed async product teams shipping fast, keyboard-first software.',
    benefits: ['100% Remote', 'Home office stipend', 'Unlimited PTO', 'Equity ownership'],
    logoUrl: 'https://ui-avatars.com/api/?name=Linear&background=0F172A&color=fff&size=128',
    bannerUrl: 'https://images.unsplash.com/photo-1497215842964-222b430dc094?w=1200',
    isVerified: true,
    activePlan: 'starter',
    creditsBalance: 100,
    createdAt: '2026-10-18T10:00:00.000Z'
  },
  {
    id: 'comp-google',
    ownerUserId: 'recruiter-google',
    name: 'Google',
    slug: 'google',
    tagline: 'Organize the world’s information and make it universally accessible.',
    industry: 'Cloud & AI Infrastructure',
    size: '10,000+ employees',
    website: 'https://careers.google.com',
    location: 'Hyderabad / Mountain View',
    culture: 'Open research and planetary-scale distributed systems engineering.',
    benefits: ['On-site wellness & meals', 'Health & family care', '401k/PF matching', 'Research sabbatical'],
    logoUrl: 'https://ui-avatars.com/api/?name=Google&background=2563EB&color=fff&size=128',
    bannerUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=1200',
    isVerified: true,
    activePlan: 'enterprise',
    creditsBalance: 1000,
    createdAt: '2026-10-10T10:00:00.000Z'
  },
  {
    id: 'comp-apollo',
    ownerUserId: 'recruiter-apollo',
    name: 'Apollo Health Labs',
    slug: 'apollo-health-labs',
    tagline: 'Modern clinical diagnostics and digital healthcare across Delhi NCR.',
    industry: 'Healthcare & Telemedicine',
    size: '500-1,000 employees',
    website: 'https://apollohealth.example.in',
    location: 'Delhi, NCR',
    culture: 'Patient-first clinical excellence combining hospital care with AI triage.',
    benefits: ['Medical & family insurance', 'CME training allowance', 'Shift transport', 'Partner wellness credits'],
    logoUrl: 'https://ui-avatars.com/api/?name=Apollo+Health&background=059669&color=fff&size=128',
    bannerUrl: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?w=1200',
    isVerified: true,
    activePlan: 'partner_free_12m',
    promoExpiresAt: '2027-12-01T00:00:00.000Z',
    creditsBalance: 500,
    createdAt: '2026-11-01T10:00:00.000Z'
  },
  {
    id: 'comp-cloudforge',
    ownerUserId: 'recruiter-cloudforge',
    name: 'CloudForge India',
    slug: 'cloudforge-india',
    tagline: 'Enterprise JVM & React modernization specialists in Pune.',
    industry: 'Enterprise SaaS',
    size: '250-500 employees',
    website: 'https://cloudforge.example.in',
    location: 'Pune, Maharashtra',
    culture: 'Pragmatic fullstack squads building resilient banking & fintech platforms.',
    benefits: ['Hybrid Pune campus', 'Certification bonus', 'Health insurance'],
    logoUrl: 'https://ui-avatars.com/api/?name=CloudForge&background=7C3AED&color=fff&size=128',
    bannerUrl: 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?w=1200',
    isVerified: false,
    activePlan: 'free',
    creditsBalance: 15,
    createdAt: '2026-11-20T10:00:00.000Z'
  }
];

export const SEED_JOBS = [
  {
    id: 'job-1',
    companyId: 'comp-stripe',
    companySlug: 'stripe',
    recruiterId: 'demo-recruiter',
    title: 'Senior React Engineer',
    company: 'Stripe',
    logo: 'S',
    logoUrl: 'https://ui-avatars.com/api/?name=Stripe&background=635BFF&color=fff&size=128',
    salary: '₹15,00,000 - ₹18,50,000',
    salaryMin: 1500000,
    salaryMax: 1850000,
    mandatorySkills: ['React', 'TypeScript'],
    optionalSkills: ['TailwindCSS', 'REST APIs', 'Next.js'],
    skills: ['React', 'TypeScript', 'TailwindCSS', 'REST APIs'],
    location: 'Bengaluru, KA (Hybrid)',
    workplaceType: 'hybrid',
    lat: 12.9716,
    lng: 77.5946,
    department: 'Engineering',
    nicheCategory: 'Engineering',
    experience: '5+ Years',
    experienceMinYears: 5,
    sourceType: 'direct',
    status: 'active',
    isFlagged: false,
    applicantsCount: 14,
    aiMatch: 96,
    postedTime: '2 hours ago',
    createdAt: '2026-12-05T10:00:00.000Z',
    customScreeningQuestions: [
      { id: 'sq-1', question: 'How many years of production React + TypeScript experience do you have?', type: 'text', required: true },
      { id: 'sq-2', question: 'Are you comfortable with Bengaluru hybrid schedule (3 days/week)?', type: 'yes_no', required: true }
    ],
    description:
      'Stripe is seeking an expert React Developer to join our core dashboard architecture team. You will build highly responsive web dashboards that support millions of global e-commerce merchants.',
    responsibilities: [
      'Design, implement, and maintain high-fidelity merchant dashboard features.',
      'Collaborate with product designers to craft interactive UI and animations.',
      'Optimize core web performance metrics (LCP, FID, CLS) across all subdomains.'
    ],
    recruiter: {
      name: 'Olivia Rhye',
      role: 'Global Talent Lead at Stripe',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
    }
  },
  {
    id: 'job-2',
    companyId: 'comp-linear',
    companySlug: 'linear',
    recruiterId: 'recruiter-linear',
    title: 'AI UI/UX Designer',
    company: 'Linear',
    logo: 'L',
    logoUrl: 'https://ui-avatars.com/api/?name=Linear&background=0F172A&color=fff&size=128',
    salary: '₹13,00,000 - ₹16,00,000',
    salaryMin: 1300000,
    salaryMax: 1600000,
    mandatorySkills: ['Figma', 'Design Systems'],
    optionalSkills: ['Framer Motion', 'Prototyping', 'React'],
    skills: ['Figma', 'Framer Motion', 'Design Systems', 'Prototyping'],
    location: 'Remote (Global)',
    workplaceType: 'remote',
    lat: 19.076,
    lng: 72.8777,
    department: 'Design',
    nicheCategory: 'Design',
    experience: '3+ Years',
    experienceMinYears: 3,
    sourceType: 'direct',
    status: 'active',
    isFlagged: false,
    applicantsCount: 9,
    aiMatch: 88,
    postedTime: '5 hours ago',
    createdAt: '2026-12-05T07:00:00.000Z',
    customScreeningQuestions: [
      { id: 'sq-3', question: 'Share a link to your strongest interactive design system portfolio.', type: 'text', required: true }
    ],
    description:
      'Linear builds tools that developers love. We are searching for an interface designer focused on crafting AI-assisted scheduling, roadmap modeling, and collaborative flow components.',
    responsibilities: [
      "Pioneer the visual system for Linear's upcoming conversational workspace integration.",
      'Build high-fidelity prototypes and export React-ready UI styles.',
      'Iterate on micro-interactions, dark mode patterns, and keyboard-first shortcuts.'
    ],
    recruiter: {
      name: 'Karla Adams',
      role: 'Head of Product Design at Linear',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150'
    }
  },
  {
    id: 'job-3',
    companyId: 'comp-google',
    companySlug: 'google',
    recruiterId: 'recruiter-google',
    title: 'Backend Core Architect (Go/Node)',
    company: 'Google',
    logo: 'G',
    logoUrl: 'https://ui-avatars.com/api/?name=Google&background=2563EB&color=fff&size=128',
    salary: '₹18,00,000 - ₹24,00,000',
    salaryMin: 1800000,
    salaryMax: 2400000,
    mandatorySkills: ['Go', 'Node.js', 'PostgreSQL'],
    optionalSkills: ['gRPC', 'Kubernetes'],
    skills: ['Go', 'Node.js', 'PostgreSQL', 'gRPC', 'Kubernetes'],
    location: 'Hyderabad, TS (Hybrid)',
    workplaceType: 'hybrid',
    lat: 17.385,
    lng: 78.4867,
    department: 'Engineering',
    nicheCategory: 'Engineering',
    experience: '7+ Years',
    experienceMinYears: 7,
    sourceType: 'direct',
    status: 'active',
    isFlagged: false,
    applicantsCount: 22,
    aiMatch: 74,
    postedTime: '1 day ago',
    createdAt: '2026-12-04T10:00:00.000Z',
    customScreeningQuestions: [],
    description:
      'Join the Cloud AI Infrastructure engineering squad. You will be responsible for building robust, scalable high-throughput API endpoints facilitating low-latency ML inference delivery.',
    responsibilities: [
      'Develop ultra-fast RPC-based Go APIs connecting microservices with LLM clusters.',
      'Design PostgreSQL schema migrations supporting millions of writes per second.',
      'Establish strict continuous deployment strategies on global Kubernetes grids.'
    ],
    recruiter: {
      name: 'Marcus Aurelius',
      role: 'Director of Engineering Talent',
      avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150'
    }
  },
  {
    id: 'job-4',
    companyId: 'comp-cloudforge',
    companySlug: 'cloudforge-india',
    recruiterId: 'recruiter-cloudforge',
    title: 'Java Developer with React (Senior)',
    company: 'CloudForge India',
    logo: 'C',
    logoUrl: 'https://ui-avatars.com/api/?name=CloudForge&background=7C3AED&color=fff&size=128',
    salary: '₹14,00,000 - ₹19,00,000',
    salaryMin: 1400000,
    salaryMax: 1900000,
    mandatorySkills: ['Java', 'React', 'Spring Boot'],
    optionalSkills: ['PostgreSQL', 'Docker', 'AWS'],
    skills: ['Java', 'React', 'Spring Boot', 'PostgreSQL', 'Docker'],
    location: 'Pune, MH (Hybrid)',
    workplaceType: 'hybrid',
    lat: 18.5204,
    lng: 73.8567,
    department: 'Engineering',
    nicheCategory: 'Engineering',
    experience: '5+ Years',
    experienceMinYears: 5,
    sourceType: 'direct',
    status: 'active',
    isFlagged: false,
    applicantsCount: 7,
    aiMatch: 84,
    postedTime: '1 day ago',
    createdAt: '2026-12-04T08:00:00.000Z',
    customScreeningQuestions: [
      { id: 'sq-4', question: 'Confirm your notice period and availability for Pune hybrid.', type: 'text', required: true }
    ],
    description:
      'Build high-throughput fintech portals using Java Spring Boot microservices and React/TypeScript frontend interfaces in Pune.',
    responsibilities: [
      'Architect scalable Java 21 REST services backed by PostgreSQL & Elasticsearch.',
      'Deliver crisp React frontend modules with strong state consistency.'
    ],
    recruiter: {
      name: 'Vikram Joshi',
      role: 'Engineering Manager at CloudForge',
      avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150'
    }
  },
  {
    id: 'job-5',
    companyId: 'comp-apollo',
    companySlug: 'apollo-health-labs',
    recruiterId: 'recruiter-apollo',
    title: 'Clinical Telehealth Physician (Delhi)',
    company: 'Apollo Health Labs',
    logo: 'A',
    logoUrl: 'https://ui-avatars.com/api/?name=Apollo+Health&background=059669&color=fff&size=128',
    salary: '₹16,00,000 - ₹22,00,000',
    salaryMin: 1600000,
    salaryMax: 2200000,
    mandatorySkills: ['Clinical Care', 'EMR Systems', 'Patient Triage'],
    optionalSkills: ['Telemedicine', 'Healthcare Analytics'],
    skills: ['Clinical Care', 'EMR Systems', 'Patient Triage', 'Telemedicine'],
    location: 'Delhi, NCR (On-site)',
    workplaceType: 'onsite',
    lat: 28.6139,
    lng: 77.209,
    department: 'Healthcare',
    nicheCategory: 'Healthcare',
    experience: '3+ Years',
    experienceMinYears: 3,
    sourceType: 'partner',
    status: 'active',
    isFlagged: false,
    applicantsCount: 5,
    aiMatch: 72,
    postedTime: '2 days ago',
    createdAt: '2026-12-03T11:00:00.000Z',
    customScreeningQuestions: [
      { id: 'sq-5', question: 'Please provide your active MCI/NMC medical registration number.', type: 'text', required: true }
    ],
    description:
      'Part of Jobify Micro-Niche Launch ("Healthcare roles in Delhi"). Lead outpatient clinical consultations and digital EMR patient triage workflows.',
    responsibilities: [
      'Conduct in-clinic and tele-triage consultations across Delhi NCR hubs.',
      'Maintain accurate structured EMR records and collaborate with diagnostic labs.'
    ],
    recruiter: {
      name: 'Dr. Kavita Rao',
      role: 'Clinical Talent Director',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150'
    }
  },
  {
    id: 'job-6',
    companyId: 'comp-apollo',
    companySlug: 'apollo-health-labs',
    recruiterId: 'recruiter-apollo',
    title: 'Healthcare Operations & Nursing Informatics Lead',
    company: 'Apollo Health Labs',
    logo: 'A',
    logoUrl: 'https://ui-avatars.com/api/?name=Apollo+Health&background=059669&color=fff&size=128',
    salary: '₹10,00,000 - ₹14,00,000',
    salaryMin: 1000000,
    salaryMax: 1400000,
    mandatorySkills: ['Clinical Informatics', 'EMR Systems'],
    optionalSkills: ['SQL', 'Patient Safety'],
    skills: ['Clinical Informatics', 'EMR Systems', 'SQL', 'Patient Safety'],
    location: 'New Delhi, DL (Hybrid)',
    workplaceType: 'hybrid',
    lat: 28.6139,
    lng: 77.209,
    department: 'Healthcare',
    nicheCategory: 'Healthcare',
    experience: '2-4 Years',
    experienceMinYears: 2,
    sourceType: 'aggregated',
    sourceUrl: 'https://careers.apollohealth.example.in/nursing-informatics',
    status: 'active',
    isFlagged: false,
    applicantsCount: 4,
    aiMatch: 70,
    postedTime: '3 days ago',
    createdAt: '2026-12-02T10:00:00.000Z',
    customScreeningQuestions: [],
    description:
      'Aggregated partner listing for Healthcare roles in Delhi. Streamline nursing operations and clinical EMR workflows across 12 diagnostic clinics.',
    responsibilities: [
      'Audit EMR compliance and patient turnaround metrics across Delhi hubs.',
      'Train nursing staff on digital clinical pathways.'
    ],
    recruiter: {
      name: 'Dr. Kavita Rao',
      role: 'Clinical Talent Director',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150'
    }
  },
  {
    id: 'job-7',
    companyId: 'comp-google',
    companySlug: 'google',
    recruiterId: 'recruiter-google',
    title: 'AI Research Engineer',
    company: 'Google',
    logo: 'G',
    logoUrl: 'https://ui-avatars.com/api/?name=Google&background=2563EB&color=fff&size=128',
    salary: '₹21,00,000 - ₹28,00,000',
    salaryMin: 2100000,
    salaryMax: 2800000,
    mandatorySkills: ['PyTorch', 'Python', 'Transformers'],
    optionalSkills: ['CUDA', 'LLMs'],
    skills: ['PyTorch', 'Transformers', 'Python', 'CUDA', 'LLMs'],
    location: 'Bengaluru, KA (On-site)',
    workplaceType: 'onsite',
    lat: 12.9716,
    lng: 77.5946,
    department: 'Research',
    nicheCategory: 'AI & Data',
    experience: '4+ Years',
    experienceMinYears: 4,
    sourceType: 'direct',
    status: 'active',
    isFlagged: false,
    applicantsCount: 11,
    aiMatch: 79,
    postedTime: '3 days ago',
    createdAt: '2026-12-02T09:00:00.000Z',
    customScreeningQuestions: [],
    description:
      'Implement parameter-efficient fine-tuning and inference optimization techniques for multimodal foundation models.',
    responsibilities: [
      'Develop state-of-the-art architectures for multimodal LLMs.',
      'Profile and optimize CUDA training pipelines on GPU clusters.'
    ],
    recruiter: {
      name: 'Emily Watson',
      role: 'Principal AI Recruiter',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150'
    }
  },
  {
    id: 'job-8',
    companyId: 'comp-linear',
    companySlug: 'linear',
    recruiterId: 'recruiter-linear',
    title: 'Junior Frontend Engineer',
    company: 'Linear',
    logo: 'L',
    logoUrl: 'https://ui-avatars.com/api/?name=Linear&background=0F172A&color=fff&size=128',
    salary: '₹9,00,000 - ₹12,00,000',
    salaryMin: 900000,
    salaryMax: 1200000,
    mandatorySkills: ['React', 'JavaScript'],
    optionalSkills: ['Next.js', 'TailwindCSS', 'TypeScript'],
    skills: ['React', 'Next.js', 'TailwindCSS', 'JavaScript'],
    location: 'Remote (India / Global)',
    workplaceType: 'remote',
    lat: 28.6139,
    lng: 77.209,
    department: 'Engineering',
    nicheCategory: 'Engineering',
    experience: '1-2 Years',
    experienceMinYears: 1,
    sourceType: 'direct',
    status: 'active',
    isFlagged: false,
    applicantsCount: 19,
    aiMatch: 93,
    postedTime: '4 days ago',
    createdAt: '2026-12-01T10:00:00.000Z',
    customScreeningQuestions: [],
    description:
      'Seeking a passionate frontend engineer to craft clean, responsive interfaces, interactive dashboards, and developer templates.',
    responsibilities: [
      'Build responsive web views with clean accessibility and keyboard shortcuts.',
      'Collaborate closely with design & product engineering leads.'
    ],
    recruiter: {
      name: 'Karla Adams',
      role: 'Head of Product Design at Linear',
      avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150'
    }
  }
];

export const SEED_NICHE_JOBS = [
  {
    id: 'job-niche-hc-1',
    companyId: 'comp-apollo',
    companySlug: 'apollo-health-labs',
    recruiterId: 'recruiter-apollo',
    title: 'ICU Critical Care Specialist (Delhi NCR)',
    company: 'Apollo Health Labs',
    logo: 'A',
    logoUrl: 'https://ui-avatars.com/api/?name=Apollo+Health&background=059669&color=fff&size=128',
    salary: '₹20,00,000 - ₹26,00,000',
    salaryMin: 2000000,
    salaryMax: 2600000,
    mandatorySkills: ['ICU Care', 'Critical Care', 'EMR Systems'],
    optionalSkills: ['Ventilator Management'],
    skills: ['ICU Care', 'Critical Care', 'EMR Systems', 'Ventilator Management'],
    location: 'South Delhi, DL (On-site)',
    workplaceType: 'onsite',
    lat: 28.5355,
    lng: 77.241,
    department: 'Healthcare',
    nicheCategory: 'Healthcare',
    experience: '4+ Years',
    experienceMinYears: 4,
    sourceType: 'aggregated',
    sourceUrl: 'https://careers.apollohealth.example.in/icu-delhi',
    status: 'active',
    isFlagged: false,
    applicantsCount: 0,
    aiMatch: 75,
    postedTime: 'Just now',
    createdAt: new Date().toISOString(),
    customScreeningQuestions: [],
    description: 'High-impact critical care physician role seeded for Jobify Healthcare Delhi NCR launch.',
    responsibilities: ['Lead ICU rounds and digital clinical handoffs'],
    recruiter: {
      name: 'Dr. Kavita Rao',
      role: 'Clinical Talent Director',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150'
    }
  },
  {
    id: 'job-niche-hc-2',
    companyId: 'comp-apollo',
    companySlug: 'apollo-health-labs',
    recruiterId: 'recruiter-apollo',
    title: 'Medical Coding & Revenue Cycle Analyst (Delhi)',
    company: 'Apollo Health Labs',
    logo: 'A',
    logoUrl: 'https://ui-avatars.com/api/?name=Apollo+Health&background=059669&color=fff&size=128',
    salary: '₹6,50,000 - ₹9,00,000',
    salaryMin: 650000,
    salaryMax: 900000,
    mandatorySkills: ['Medical Coding', 'ICD-10', 'EMR Systems'],
    optionalSkills: ['Healthcare Analytics'],
    skills: ['Medical Coding', 'ICD-10', 'EMR Systems', 'Healthcare Analytics'],
    location: 'Delhi, NCR (Hybrid)',
    workplaceType: 'hybrid',
    lat: 28.6139,
    lng: 77.209,
    department: 'Healthcare',
    nicheCategory: 'Healthcare',
    experience: '2+ Years',
    experienceMinYears: 2,
    sourceType: 'aggregated',
    sourceUrl: 'https://careers.apollohealth.example.in/medical-coding-delhi',
    status: 'active',
    isFlagged: false,
    applicantsCount: 0,
    aiMatch: 78,
    postedTime: 'Just now',
    createdAt: new Date().toISOString(),
    customScreeningQuestions: [],
    description: 'ICD-10 clinical coding role part of the Jobify Healthcare micro-niche launch in Delhi.',
    responsibilities: ['Validate clinical documentation and ICD-10 claims'],
    recruiter: {
      name: 'Dr. Kavita Rao',
      role: 'Clinical Talent Director',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150'
    }
  }
];

export const SEED_PENDING_JOBS = [
  {
    id: 'pending-1',
    companyId: 'comp-stripe',
    companySlug: 'stripe',
    recruiterId: 'demo-recruiter',
    title: 'Senior Product Architect',
    company: 'Stripe',
    logo: 'S',
    logoUrl: 'https://ui-avatars.com/api/?name=Stripe&background=635BFF&color=fff&size=128',
    salary: '₹19,00,000 - ₹23,00,000',
    salaryMin: 1900000,
    salaryMax: 2300000,
    mandatorySkills: ['React', 'Node.js', 'PostgreSQL'],
    optionalSkills: ['GraphQL', 'AWS'],
    skills: ['React', 'Node.js', 'GraphQL', 'AWS', 'PostgreSQL'],
    location: 'Bengaluru, KA (Remote)',
    workplaceType: 'remote',
    lat: 12.9716,
    lng: 77.5946,
    department: 'Engineering',
    nicheCategory: 'Engineering',
    experience: '6+ Years',
    experienceMinYears: 6,
    sourceType: 'direct',
    status: 'pending',
    aiMatch: 85,
    postedTime: 'Just now',
    createdAt: '2026-12-05T11:00:00.000Z',
    customScreeningQuestions: [
      { id: 'sq-p1', question: 'Describe an architecture decision you led at scale.', type: 'text', required: true }
    ],
    description:
      'We are seeking a senior systems engineer to guide our cloud user interface infrastructure team.',
    responsibilities: [
      'Lead engineering designs for millions of merchant dashboard sessions',
      'Collaborate closely with platform reliability teams'
    ],
    recruiter: {
      name: 'Olivia Rhye',
      role: 'Global Talent Lead at Stripe',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'
    }
  }
];

export const SEED_OPPORTUNITIES = [
  {
    id: 'opp-1',
    type: 'hackathon',
    title: 'JobifyHack 2026: AI for Good',
    organizer: 'Jobify + Google Cloud',
    bannerColor: 'from-blue-600 to-indigo-600',
    prize: '₹20,00,000 Cash Pool',
    registered: 1840,
    status: 'Open',
    daysLeft: 8,
    nicheCategory: 'AI & Data',
    skills: ['Generative AI', 'React', 'Cloud Functions']
  },
  {
    id: 'opp-2',
    type: 'internship',
    title: 'Interactive UX Engineering Intern',
    organizer: 'Linear Software',
    bannerColor: 'from-slate-800 to-navy-950',
    prize: '₹70,000/Month + Equity',
    registered: 3450,
    status: 'Apply Now',
    daysLeft: 12,
    nicheCategory: 'Design',
    skills: ['React', 'Framer Motion', 'TailwindCSS']
  },
  {
    id: 'opp-3',
    type: 'competition',
    title: 'Global Algorithmic Battle Royale',
    organizer: 'Jobify Engineering Guild',
    bannerColor: 'from-emerald-600 to-teal-700',
    prize: 'Gold Medal + Studio Display',
    registered: 840,
    status: 'Open',
    daysLeft: 3,
    nicheCategory: 'Engineering',
    skills: ['Data Structures', 'Algorithms', 'Java', 'Python']
  },
  {
    id: 'opp-4',
    type: 'mentorship',
    title: 'SaaS Scaling: 0 to ₹80 Crore ARR Masterclass',
    organizer: 'Stripe Founders Network',
    bannerColor: 'from-purple-600 to-pink-600',
    prize: '1-on-1 VC Pitch Sessions',
    registered: 650,
    status: 'Register',
    daysLeft: 15,
    nicheCategory: 'Product',
    skills: ['Business Models', 'Pitching', 'Growth Sourcing']
  },
  {
    id: 'opp-5',
    type: 'workshop',
    title: 'HealthTech & Telemedicine AI Summit (Delhi)',
    organizer: 'Apollo Health Labs x Jobify',
    bannerColor: 'from-amber-500 to-orange-600',
    prize: 'Partner Clinical Fellowships',
    registered: 520,
    status: 'Register Now',
    daysLeft: 5,
    nicheCategory: 'Healthcare',
    skills: ['Clinical Informatics', 'EMR Systems', 'Healthcare AI']
  }
];

export const SEED_FEED_POSTS = [
  {
    id: 'post-1',
    author: {
      id: 'demo-candidate',
      name: 'Vansh Karnwal',
      title: 'Fullstack Architect | Building with Jobify',
      avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
      isVerified: true
    },
    content:
      'Thrilled to share that Jobify just rolled out real-time Resume Parsing and AI Semantic Skill Matching! Upload your PDF/DOCX resume once and your entire profile wizard populates automatically.',
    likes: 142,
    comments: [
      {
        id: 'c-1',
        author: 'Alisha Sharma',
        text: 'The profile wizard + Cloudflare R2 resume storage is super fast!',
        time: '1h ago'
      },
      {
        id: 'c-2',
        author: 'Robert Kowalski',
        text: 'Just earned my Verified React Badge via Jobify Skill Tests!',
        time: '30m ago'
      }
    ],
    shares: 12,
    time: '3 hours ago',
    createdAt: '2026-12-05T09:00:00.000Z',
    likesCount: 142,
    likedBy: []
  },
  {
    id: 'post-2',
    author: {
      id: 'demo-recruiter',
      name: 'Olivia Rhye',
      title: 'Global Talent Lead at Stripe',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      isVerified: true
    },
    content:
      "Boolean candidate search + Kanban ATS pipelines inside Jobify saved our recruiting team hours this week. Check out Stripe's updated branding page and active React openings!",
    likes: 890,
    comments: [],
    shares: 45,
    time: '6 hours ago',
    createdAt: '2026-12-05T06:00:00.000Z',
    likesCount: 890,
    likedBy: []
  }
];

export const SEED_CANDIDATE_PROFILES = [
  {
    id: 'prof-demo-candidate',
    userId: 'demo-candidate',
    name: 'Vansh Karnwal',
    title: 'Fullstack Software Architect',
    email: 'vansh.karnwal@gmail.com',
    phone: '+919876543210',
    avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
    avatarUrl: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
    workPreference: 'hybrid',
    preferredLocation: 'Bengaluru, India',
    location: 'Bengaluru, India',
    locationRadiusKm: 50,
    lat: 12.9716,
    lng: 77.5946,
    expectedSalary: 1600000,
    experienceYears: 2,
    experience: '2 Years',
    searchable: true,
    skills: ['React', 'JavaScript', 'TypeScript', 'Node.js', 'TailwindCSS', 'Next.js'],
    verifiedBadges: ['Verified: React'],
    resumeUrl: 'https://cdn.jobify.example/resumes/vansh_karnwal_resume.pdf',
    resumeProvider: 'r2',
    atsScore: 91,
    resumeBuilderData: DEFAULT_RESUME_BUILDER,
    profileCompletionPct: 92,
    bio: 'Fullstack software engineer specializing in React, TypeScript, and scalable Node.js microservices.',
    createdAt: '2026-11-25T10:00:00.000Z'
  },
  {
    id: 'prof-1',
    userId: 'cand-user-1',
    name: 'Alex Rivera',
    title: 'Senior Java & React Full Stack Developer',
    email: 'alex.rivera@gmail.com',
    phone: '+919822001122',
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
    avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
    workPreference: 'hybrid',
    preferredLocation: 'Pune, India',
    location: 'Pune, India',
    locationRadiusKm: 35,
    lat: 18.5204,
    lng: 73.8567,
    expectedSalary: 1800000,
    experienceYears: 6,
    experience: '6 Years',
    searchable: true,
    skills: ['Java', 'React', 'TypeScript', 'Spring Boot', 'Node.js', 'PostgreSQL', 'Docker'],
    verifiedBadges: ['Verified: React', 'Verified: Java'],
    resumeUrl: 'https://cdn.jobify.example/resumes/alex_rivera_resume.pdf',
    resumeProvider: 'r2',
    atsScore: 94,
    profileCompletionPct: 96,
    bio: '6 years building distributed Java Spring Boot APIs and React enterprise dashboards in Pune.',
    createdAt: '2026-11-26T10:00:00.000Z'
  },
  {
    id: 'prof-2',
    userId: 'cand-user-2',
    name: 'Meera Nair',
    title: 'Product & UI/UX Engineer',
    email: 'meera.nair@uxdesign.io',
    phone: '+919845003344',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150',
    avatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150',
    workPreference: 'remote',
    preferredLocation: 'Bengaluru, India',
    location: 'Bengaluru, India',
    locationRadiusKm: 50,
    lat: 12.9716,
    lng: 77.5946,
    expectedSalary: 1500000,
    experienceYears: 4,
    experience: '4 Years',
    searchable: true,
    skills: ['Figma', 'Design Systems', 'Framer Motion', 'TailwindCSS', 'React'],
    verifiedBadges: ['Verified: UI/UX Systems'],
    resumeUrl: 'https://cdn.jobify.example/resumes/meera_nair_design.pdf',
    resumeProvider: 'r2',
    atsScore: 88,
    profileCompletionPct: 90,
    bio: 'Product engineer bridging Figma design systems and accessible React animation libraries.',
    createdAt: '2026-11-27T10:00:00.000Z'
  },
  {
    id: 'prof-3',
    userId: 'cand-user-3',
    name: 'Rohan Deshmukh',
    title: 'Java Developer with React',
    email: 'rohan.deshmukh@techmail.in',
    phone: '+919823445566',
    avatar: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=150',
    avatarUrl: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=150',
    workPreference: 'onsite',
    preferredLocation: 'Pune, India',
    location: 'Pune, India',
    locationRadiusKm: 25,
    lat: 18.5204,
    lng: 73.8567,
    expectedSalary: 1650000,
    experienceYears: 5,
    experience: '5 Years',
    searchable: true,
    skills: ['Java', 'React', 'Spring Boot', 'Microservices', 'PostgreSQL', 'AWS'],
    verifiedBadges: ['Verified: Java'],
    resumeUrl: 'https://cdn.jobify.example/resumes/rohan_deshmukh_java.pdf',
    resumeProvider: 's3',
    atsScore: 91,
    profileCompletionPct: 88,
    bio: 'Java developer with React and 5 years experience in Pune fintech & cloud modernization.',
    createdAt: '2026-11-28T10:00:00.000Z'
  },
  {
    id: 'prof-4',
    userId: 'cand-user-4',
    name: 'Dr. Sandeep Patel',
    title: 'AI Specialist / ML Researcher',
    email: 'sandeep.patel@stanford.edu',
    phone: '+919811223344',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    workPreference: 'hybrid',
    preferredLocation: 'Hyderabad, India',
    location: 'Hyderabad, India',
    locationRadiusKm: 40,
    lat: 17.385,
    lng: 78.4867,
    expectedSalary: 2500000,
    experienceYears: 5,
    experience: '5 Years',
    searchable: true,
    skills: ['Python', 'PyTorch', 'LLMs', 'Transformers', 'CUDA'],
    verifiedBadges: ['Verified: Python'],
    resumeUrl: 'https://cdn.jobify.example/resumes/sandeep_patel_ai.pdf',
    resumeProvider: 'r2',
    atsScore: 96,
    profileCompletionPct: 95,
    bio: 'Applied ML researcher optimizing transformer inference and fine-tuning pipelines.',
    createdAt: '2026-11-29T10:00:00.000Z'
  },
  {
    id: 'prof-5',
    userId: 'cand-user-5',
    name: 'Dr. Ananya Verma',
    title: 'Clinical Telehealth & EMR Lead',
    email: 'ananya.verma@healthcare.in',
    phone: '+919810998877',
    avatar: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=150',
    avatarUrl: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=150',
    workPreference: 'onsite',
    preferredLocation: 'Delhi, India',
    location: 'Delhi, India',
    locationRadiusKm: 30,
    lat: 28.6139,
    lng: 77.209,
    expectedSalary: 1900000,
    experienceYears: 7,
    experience: '7 Years',
    searchable: true,
    skills: ['Clinical Care', 'EMR Systems', 'Patient Triage', 'Telemedicine', 'Healthcare Analytics'],
    verifiedBadges: ['Verified: Clinical Informatics'],
    resumeUrl: 'https://cdn.jobify.example/resumes/ananya_verma_clinical.pdf',
    resumeProvider: 'r2',
    atsScore: 92,
    profileCompletionPct: 93,
    bio: 'MBBS physician & clinical informatics specialist leading digital triage teams in Delhi NCR.',
    createdAt: '2026-11-30T10:00:00.000Z'
  },
  {
    id: 'prof-6',
    userId: 'cand-user-6',
    name: 'Li Wei',
    title: 'Golang Backend Architect',
    email: 'li.wei@backend.io',
    phone: '+919899776655',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    workPreference: 'remote',
    preferredLocation: 'Mumbai, India',
    location: 'Mumbai, India',
    locationRadiusKm: 50,
    lat: 19.076,
    lng: 72.8777,
    expectedSalary: 2300000,
    experienceYears: 8,
    experience: '8 Years',
    searchable: true,
    skills: ['Go', 'Kubernetes', 'gRPC', 'PostgreSQL', 'Redis'],
    verifiedBadges: ['Verified: Distributed Systems'],
    resumeUrl: 'https://cdn.jobify.example/resumes/li_wei_go.pdf',
    resumeProvider: 'r2',
    atsScore: 89,
    profileCompletionPct: 91,
    bio: 'Distributed systems architect building low-latency Go and Kubernetes platforms.',
    createdAt: '2026-12-01T10:00:00.000Z'
  }
];

export const SEED_CANDIDATES = [
  {
    id: 'cand-demo-1',
    userId: 'demo-candidate',
    jobId: 'job-1',
    companyId: 'comp-stripe',
    name: 'Vansh Karnwal',
    title: 'Fullstack Software Architect',
    avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
    atsScore: 95,
    skills: ['React', 'TypeScript', 'TailwindCSS', 'Next.js'],
    verifiedBadges: ['Verified: React'],
    appliedFor: 'Senior React Engineer',
    stage: 'Shortlisted',
    experience: '2 Years',
    email: 'vansh.karnwal@gmail.com',
    phone: '+919876543210',
    resumeUrl: 'https://cdn.jobify.example/resumes/vansh_karnwal_resume.pdf',
    screeningAnswers: [
      { question: 'How many years of production React + TypeScript experience do you have?', answer: '2+ years building SaaS & dashboard systems.' },
      { question: 'Are you comfortable with Bengaluru hybrid schedule (3 days/week)?', answer: 'Yes' }
    ],
    notes: [
      { id: 'note-1', author: 'Olivia Rhye', text: 'Strong portfolio LCP metrics during Stripe internship.', createdAt: '2026-12-05T12:00:00.000Z' }
    ],
    stageHistory: [
      { stage: 'Applied', at: '2026-12-04T09:00:00.000Z' },
      { stage: 'Viewed', at: '2026-12-04T14:30:00.000Z' },
      { stage: 'Shortlisted', at: '2026-12-05T11:15:00.000Z' }
    ],
    createdAt: '2026-12-04T09:00:00.000Z'
  },
  {
    id: 'cand-1',
    userId: 'cand-user-1',
    jobId: 'job-1',
    companyId: 'comp-stripe',
    name: 'Alex Rivera',
    title: 'Senior Full Stack Dev',
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150',
    atsScore: 94,
    skills: ['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'Docker'],
    verifiedBadges: ['Verified: React', 'Verified: Java'],
    appliedFor: 'Senior React Engineer',
    stage: 'Technical',
    experience: '6 Years',
    email: 'alex.rivera@gmail.com',
    phone: '+919822001122',
    resumeUrl: 'https://cdn.jobify.example/resumes/alex_rivera_resume.pdf',
    screeningAnswers: [],
    notes: [],
    stageHistory: [
      { stage: 'Applied', at: '2026-12-03T10:00:00.000Z' },
      { stage: 'Screening', at: '2026-12-04T10:00:00.000Z' },
      { stage: 'Technical', at: '2026-12-05T10:00:00.000Z' }
    ],
    createdAt: '2026-12-03T10:00:00.000Z'
  },
  {
    id: 'cand-2',
    userId: 'cand-user-2',
    jobId: 'job-2',
    companyId: 'comp-linear',
    name: 'Meera Nair',
    title: 'Product & UI/UX Engineer',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150',
    atsScore: 88,
    skills: ['Figma', 'Design Systems', 'Framer Motion', 'TailwindCSS'],
    verifiedBadges: ['Verified: UI/UX Systems'],
    appliedFor: 'AI UI/UX Designer',
    stage: 'HR',
    experience: '4 Years',
    email: 'meera.nair@uxdesign.io',
    phone: '+919845003344',
    resumeUrl: 'https://cdn.jobify.example/resumes/meera_nair_design.pdf',
    screeningAnswers: [],
    notes: [],
    stageHistory: [
      { stage: 'Applied', at: '2026-12-01T10:00:00.000Z' },
      { stage: 'Screening', at: '2026-12-02T10:00:00.000Z' },
      { stage: 'Technical', at: '2026-12-03T10:00:00.000Z' },
      { stage: 'HR', at: '2026-12-05T09:00:00.000Z' }
    ],
    createdAt: '2026-12-01T10:00:00.000Z'
  },
  {
    id: 'cand-3',
    userId: 'cand-user-3',
    jobId: 'job-4',
    companyId: 'comp-cloudforge',
    name: 'Rohan Deshmukh',
    title: 'Java Developer with React',
    avatar: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?w=150',
    atsScore: 91,
    skills: ['Java', 'React', 'Spring Boot', 'PostgreSQL'],
    verifiedBadges: ['Verified: Java'],
    appliedFor: 'Java Developer with React (Senior)',
    stage: 'Applied',
    experience: '5 Years',
    email: 'rohan.deshmukh@techmail.in',
    phone: '+919823445566',
    resumeUrl: 'https://cdn.jobify.example/resumes/rohan_deshmukh_java.pdf',
    screeningAnswers: [],
    notes: [],
    stageHistory: [{ stage: 'Applied', at: '2026-12-05T08:00:00.000Z' }],
    createdAt: '2026-12-05T08:00:00.000Z'
  },
  {
    id: 'cand-4',
    userId: 'cand-user-4',
    jobId: 'job-7',
    companyId: 'comp-google',
    name: 'Dr. Sandeep Patel',
    title: 'AI Specialist / ML Researcher',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    atsScore: 96,
    skills: ['Python', 'PyTorch', 'LLMs', 'Transformers', 'CUDA'],
    verifiedBadges: ['Verified: Python'],
    appliedFor: 'AI Research Engineer',
    stage: 'Offered',
    experience: '5 Years',
    email: 'sandeep.patel@stanford.edu',
    phone: '+919811223344',
    resumeUrl: 'https://cdn.jobify.example/resumes/sandeep_patel_ai.pdf',
    screeningAnswers: [],
    notes: [],
    stageHistory: [
      { stage: 'Applied', at: '2026-11-28T10:00:00.000Z' },
      { stage: 'Technical', at: '2026-12-01T10:00:00.000Z' },
      { stage: 'HR', at: '2026-12-03T10:00:00.000Z' },
      { stage: 'Offered', at: '2026-12-05T10:00:00.000Z' }
    ],
    createdAt: '2026-11-28T10:00:00.000Z'
  },
  {
    id: 'cand-5',
    userId: 'cand-user-6',
    jobId: 'job-3',
    companyId: 'comp-google',
    name: 'Li Wei',
    title: 'Golang Backend Architect',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    atsScore: 89,
    skills: ['Go', 'Kubernetes', 'gRPC', 'PostgreSQL', 'Redis'],
    verifiedBadges: ['Verified: Distributed Systems'],
    appliedFor: 'Backend Core Architect (Go/Node)',
    stage: 'Screening',
    experience: '8 Years',
    email: 'li.wei@backend.io',
    phone: '+919899776655',
    resumeUrl: 'https://cdn.jobify.example/resumes/li_wei_go.pdf',
    screeningAnswers: [],
    notes: [],
    stageHistory: [
      { stage: 'Applied', at: '2026-12-02T10:00:00.000Z' },
      { stage: 'Screening', at: '2026-12-04T10:00:00.000Z' }
    ],
    createdAt: '2026-12-02T10:00:00.000Z'
  }
];

export const SEED_APPLICATIONS = [
  {
    id: 'app-demo-1',
    jobId: 'job-1',
    candidateId: 'cand-demo-1',
    userId: 'demo-candidate',
    companyId: 'comp-stripe',
    stage: 'Shortlisted',
    atsScore: 95,
    resumeUrl: 'https://cdn.jobify.example/resumes/vansh_karnwal_resume.pdf',
    screeningAnswers: [
      { question: 'How many years of production React + TypeScript experience do you have?', answer: '2+ years building SaaS & dashboard systems.' }
    ],
    recruiterFeedback: 'Shortlisted for technical React architecture discussion.',
    stageHistory: [
      { stage: 'Applied', at: '2026-12-04T09:00:00.000Z' },
      { stage: 'Viewed', at: '2026-12-04T14:30:00.000Z' },
      { stage: 'Shortlisted', at: '2026-12-05T11:15:00.000Z' }
    ],
    createdAt: '2026-12-04T09:00:00.000Z'
  }
];

export const SEED_JOB_ALERTS = [
  {
    id: 'alert-1',
    userId: 'demo-candidate',
    name: 'Senior React & Frontend Hybrid/Remote',
    query: 'React',
    location: 'Bengaluru',
    radiusKm: 50,
    salaryMin: 1200000,
    workplaceType: 'All',
    frequency: 'daily',
    channels: { email: true, sms: false },
    isActive: true,
    lastSentAt: null,
    createdAt: '2026-12-04T10:00:00.000Z'
  }
];

export const SEED_INTERVIEWS = [
  {
    id: 'int-1',
    roomId: 'jbfy-room-meera-1',
    candidateId: 'cand-2',
    candidateUserId: 'cand-user-2',
    candidateName: 'Meera Nair',
    recruiterId: 'recruiter-linear',
    jobId: 'job-2',
    role: 'AI UI/UX Designer',
    date: '2026-12-12',
    time: '10:00 AM',
    mode: 'webrtc',
    status: 'Upcoming',
    recordingUrl: null,
    createdAt: '2026-12-05T10:00:00.000Z'
  },
  {
    id: 'int-2',
    roomId: 'jbfy-room-vansh-2',
    candidateId: 'cand-demo-1',
    candidateUserId: 'demo-candidate',
    candidateName: 'Vansh Karnwal',
    recruiterId: 'demo-recruiter',
    jobId: 'job-1',
    role: 'Senior React Engineer',
    date: '2026-12-14',
    time: '02:30 PM',
    mode: 'webrtc',
    status: 'Upcoming',
    recordingUrl: null,
    createdAt: '2026-12-05T11:00:00.000Z'
  }
];

export const SEED_SKILL_ASSESSMENTS = [
  {
    id: 'assess-react',
    title: 'React & Modern Frontend Architecture',
    category: 'Coding',
    skillName: 'React',
    badgeLabel: 'Verified: React',
    difficulty: 'Intermediate',
    durationSeconds: 300,
    passingScore: 70,
    questions: [
      {
        id: 'q1',
        prompt: 'Which hook should be used to memoize an expensive derived calculation across renders?',
        options: ['useEffect', 'useMemo', 'useRef', 'useReducer'],
        correctIndex: 1
      },
      {
        id: 'q2',
        prompt: 'In React reconciliation, what is the primary purpose of the `key` prop on list items?',
        options: [
          'Applying CSS transitions automatically',
          'Helping React uniquely identify elements across re-renders',
          'Encrypting component props',
          'Preventing child component mounting'
        ],
        correctIndex: 1
      },
      {
        id: 'q3',
        prompt: 'How do you prevent stale state inside a `useEffect` interval callback?',
        options: [
          'Call the functional updater form `setCount(c => c + 1)`',
          'Use `window.location.reload()`',
          'Mutate state directly',
          'Disable React StrictMode'
        ],
        correctIndex: 0
      },
      {
        id: 'q4',
        prompt: 'Which Web Vital primarily measures visual layout stability during page load?',
        options: ['LCP', 'FID', 'CLS', 'TTFB'],
        correctIndex: 2
      }
    ]
  },
  {
    id: 'assess-java',
    title: 'Java Backend & Concurrent Systems',
    category: 'Coding',
    skillName: 'Java',
    badgeLabel: 'Verified: Java',
    difficulty: 'Intermediate',
    durationSeconds: 300,
    passingScore: 70,
    questions: [
      {
        id: 'jq1',
        prompt: 'Which Java 21 feature enables lightweight concurrency without OS thread-per-request overhead?',
        options: ['Virtual Threads (Project Loom)', 'Applet API', 'Vector Legacy Sync', 'Finalize hooks'],
        correctIndex: 0
      },
      {
        id: 'jq2',
        prompt: 'Which PostgreSQL-backed Spring Boot annotation ensures atomic multi-table updates?',
        options: ['@Async', '@Transactional', '@Scheduled', '@CrossOrigin'],
        correctIndex: 1
      },
      {
        id: 'jq3',
        prompt: 'What is the worst-case time complexity of HashMap lookup in Java 8+ with balanced tree buckets?',
        options: ['O(n)', 'O(log n)', 'O(n^2)', 'O(n log n)'],
        correctIndex: 1
      }
    ]
  },
  {
    id: 'assess-language',
    title: 'Executive Technical & Client Communication',
    category: 'Language',
    skillName: 'Technical Communication',
    badgeLabel: 'Verified: Communication',
    difficulty: 'All Levels',
    durationSeconds: 240,
    passingScore: 70,
    questions: [
      {
        id: 'lq1',
        prompt: 'When reporting a production incident to stakeholders, what should appear first?',
        options: [
          'Full stack trace dumps',
          'Current customer impact, mitigation status, and ETA',
          'Individual developer blame',
          'Historical sprint velocity'
        ],
        correctIndex: 1
      },
      {
        id: 'lq2',
        prompt: 'Which RFC/design-doc structure accelerates engineering review?',
        options: [
          'Context, Goals/Non-Goals, Proposed Design, Trade-offs, Rollout Plan',
          'Undocumented code snippets only',
          'Unstructured chat transcripts',
          'Marketing slogans'
        ],
        correctIndex: 0
      },
      {
        id: 'lq3',
        prompt: 'What makes a candidate screening answer high-signal?',
        options: [
          'Vague buzzwords without numbers',
          'STAR structure with concrete metrics and personal ownership',
          'One-word answers for technical questions',
          'Copy-pasted job descriptions'
        ],
        correctIndex: 1
      }
    ]
  },
  {
    id: 'assess-cognitive',
    title: 'Analytical & Systems Reasoning',
    category: 'Cognitive',
    skillName: 'Analytical Reasoning',
    badgeLabel: 'Verified: Problem Solving',
    difficulty: 'Intermediate',
    durationSeconds: 300,
    passingScore: 70,
    questions: [
      {
        id: 'cq1',
        prompt: 'A job portal handles 15,000 resumes at 1 MB each and 15,000 photos at 0.5 MB each. Roughly how much object storage is consumed?',
        options: ['2.25 GB', '22.5 GB', '150 GB', '0.5 GB'],
        correctIndex: 1
      },
      {
        id: 'cq2',
        prompt: 'Why is Elasticsearch preferred over SQL `LIKE %term%` across millions of resumes?',
        options: [
          'Elasticsearch uses inverted indexes & tokenization for millisecond queries',
          'SQL cannot store text columns',
          'Elasticsearch replaces user authentication',
          'SQL databases delete rows after 1,000 records'
        ],
        correctIndex: 0
      },
      {
        id: 'cq3',
        prompt: 'If a recruiter searches `("Java" AND "React") NOT Intern`, which candidate matches?',
        options: [
          'Java Intern with React',
          'Senior Java + React Architect',
          'Python + Django Engineer',
          'React-only Intern'
        ],
        correctIndex: 1
      }
    ]
  }
];

export const SEED_INVOICES = [
  {
    id: 'inv-1',
    userId: 'demo-recruiter',
    companyId: 'comp-stripe',
    companyName: 'Stripe',
    planCode: 'growth',
    planName: 'Jobify Growth Plan',
    amountInr: 14999,
    creditsDelta: 250,
    status: 'paid',
    invoiceNumber: 'INV-JBFY-2026-001',
    description: 'Monthly Growth Recruiting Plan + 250 Candidate Unlock Credits',
    createdAt: '2026-12-01T08:00:00.000Z'
  },
  {
    id: 'inv-2',
    userId: 'recruiter-apollo',
    companyId: 'comp-apollo',
    companyName: 'Apollo Health Labs',
    planCode: 'partner_free_12m',
    planName: 'Early Partner Launch Promo (12 Months Free)',
    amountInr: 0,
    creditsDelta: 500,
    status: 'promo_active',
    invoiceNumber: 'INV-JBFY-2026-002',
    description: 'Launch Strategy Partner Grant — 12 months free premium access (Healthcare Delhi NCR)',
    createdAt: '2026-11-15T10:00:00.000Z'
  }
];

export const SEED_SUPPORT_TICKETS = [
  {
    id: 'ticket-1',
    name: 'Vikram Joshi',
    email: 'vikram@cloudforge.example.in',
    company: 'CloudForge India',
    sourcingNeeds: 'Hiring 10+ Java & React Engineers in Pune',
    type: 'support',
    subject: 'Corporate Domain Verification Request',
    message: 'We uploaded our Pune incorporation details and would like corporate verified badge activation.',
    status: 'Open',
    adminNote: '',
    createdAt: '2026-12-04T15:00:00.000Z'
  },
  {
    id: 'ticket-2',
    name: 'Dr. Kavita Rao',
    email: 'kavita@apollohealth.example.in',
    company: 'Apollo Health Labs',
    sourcingNeeds: 'Delhi NCR Healthcare Launch Partner',
    type: 'sponsor',
    subject: 'Early Partner 12-Month Promo Activation',
    message: 'Thank you for onboarding our Delhi NCR healthcare roles onto Jobify.',
    status: 'Resolved',
    adminNote: 'Activated 12-month partner free premium tier and 500 credits.',
    resolvedAt: '2026-11-16T09:30:00.000Z',
    createdAt: '2026-11-15T12:00:00.000Z'
  }
];

export const SEED_MODERATION_REPORTS = [
  {
    id: 'mod-1',
    targetType: 'job',
    targetId: 'job-6',
    targetTitle: 'Healthcare Operations & Nursing Informatics Lead',
    reason: 'Verify Aggregated Career Page Attribution',
    details: 'Confirm external career URL attribution matches Apollo Health Labs.',
    reporterId: 'system-audit',
    status: 'Pending',
    createdAt: '2026-12-05T07:30:00.000Z'
  },
  {
    id: 'mod-2',
    targetType: 'candidate',
    targetId: 'prof-3',
    targetTitle: 'Rohan Deshmukh',
    reason: 'Duplicate profile check',
    details: 'Automated check flagged overlapping Pune resume keywords for manual review.',
    reporterId: 'system-audit',
    status: 'Pending',
    createdAt: '2026-12-05T08:15:00.000Z'
  }
];

export const SEED_STORAGE_OBJECTS = [
  {
    id: 'obj-resume-demo',
    ownerId: 'demo-candidate',
    category: 'resume',
    provider: 'r2',
    storageKey: 'resumes/demo-candidate/vansh_karnwal_resume.pdf',
    url: 'https://cdn.jobify.example/resumes/vansh_karnwal_resume.pdf',
    originalName: 'vansh_karnwal_resume.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 842150,
    uploadedAt: '2026-12-01T10:00:00.000Z'
  },
  {
    id: 'obj-photo-demo',
    ownerId: 'demo-candidate',
    category: 'photo',
    provider: 'r2',
    storageKey: 'photos/demo-candidate/avatar.jpg',
    url: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
    originalName: 'avatar.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 312400,
    uploadedAt: '2026-12-01T10:05:00.000Z'
  },
  {
    id: 'obj-company-stripe',
    ownerId: 'demo-recruiter',
    companyId: 'comp-stripe',
    category: 'company_media',
    provider: 'r2',
    storageKey: 'companies/comp-stripe/banner.jpg',
    url: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=1200',
    originalName: 'stripe_banner.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 1240000,
    uploadedAt: '2026-12-01T10:10:00.000Z'
  }
];

export const SEED_SYSTEM_LOGS = [
  { id: 'log-1', time: '20:50:12', status: 'success', text: 'Jobify AI matching engine completed scanning vansh_karnwal_resume.pdf with score 91%', createdAt: '2026-12-05T20:50:12.000Z' },
  { id: 'log-2', time: '20:48:45', status: 'info', text: 'Recruiter Olivia Rhye submitted Senior Product Architect for approval', createdAt: '2026-12-05T20:48:45.000Z' },
  { id: 'log-3', time: '20:42:01', status: 'success', text: 'Stripe and Apollo Health Labs verified in Jobify company registry', createdAt: '2026-12-05T20:42:01.000Z' },
  { id: 'log-4', time: '20:30:15', status: 'info', text: 'Cloudflare R2 URL-only storage policy active (0 binaries stored in primary DB)', createdAt: '2026-12-05T20:30:15.000Z' }
];

export const SEED_VERIFIED_COMPANIES = ['Google', 'Stripe', 'Linear', 'Apollo Health Labs'];
