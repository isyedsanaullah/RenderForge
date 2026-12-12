export interface SkillItem {
  name: string;
  level: number;
}

export interface ServiceItem {
  id: string;
  title: string;
  summary: string;
  deliverables: string[];
}

export interface FlagshipProduct {
  slug: 'kap' | 'printq';
  name: string;
  tagline: string;
  badge: string;
  summary: string;
  targetAudience: string;
  architecture: string[];
  highlights: string[];
  stack: string[];
}

export type ProjectCategory = 'SaaS & ERP' | 'Offline-First POS' | 'AI & Vision' | 'Web & Marketplace';

export interface ProjectCaseStudy {
  slug: string;
  title: string;
  category: ProjectCategory;
  year: string;
  summary: string;
  problem: string;
  architecture: string[];
  features: string[];
  results: string[];
  stack: string[];
  featured?: boolean;
}

export const SITE_PROFILE = {
  brandName: 'RenderForge',
  domain: 'https://renderforge.pk',
  ownerName: 'Sanaullah',
  role: 'Founder & Full-Stack Systems Architect',
  email: 'syyedsanaullah@gmail.com',
  phoneDisplay: '+92 313 5013303',
  whatsappUrl: 'https://wa.me/923135013303',
  location: 'Pakistan',
  githubUrl: 'https://github.com/isyedsanaullah',
  linkedinUrl: '#',
  headline: 'Engineering Multi-Tenant SaaS, Offline-First POS & Enterprise Systems.',
  subheadline:
    'Built in Pakistan for real-world commerce, printing workflows, and high-reliability operations—engineered with clean security boundaries and zero bloat.',
} as const;

export const HERO_METRICS = [
  { label: 'Production Systems', value: '8+' },
  { label: 'Flagship Platforms', value: '2' },
  { label: 'Live Shop Telemetry', value: '2,100+ SKUs' },
  { label: 'Response SLA', value: '< 24h' },
] as const;

export const SERVICES: ServiceItem[] = [
  {
    id: 'multi-tenant-saas',
    title: 'Multi-Tenant SaaS Platforms',
    summary:
      'Isolated tenant routing, subscription & billing engines, 2FA control planes, and signed cross-service APIs.',
    deliverables: ['PostgreSQL / MongoDB tenancy', 'HMAC signed webhooks', 'Usage limits & plan gating'],
  },
  {
    id: 'offline-pos',
    title: 'Offline-First PWAs & POS',
    summary:
      'IndexedDB delta-sync engines that keep billing, stock deductions, and customer ledgers working even offline.',
    deliverables: ['Delta sync queues', 'Thermal & PDF invoicing', 'Stock movement audit trails'],
  },
  {
    id: 'enterprise-erp',
    title: 'Enterprise ERPs & Dashboards',
    summary:
      'Role-based operational portals for inventory, HR attendance, Excel/PDF reporting, and executive analytics.',
    deliverables: ['RBAC & session controls', 'Excel/PDF report engines', 'Real-time KPI aggregation'],
  },
  {
    id: 'ai-apps',
    title: 'AI-Powered Applications',
    summary:
      'Computer vision verification and structured LLM pipelines integrated directly into practical workflows.',
    deliverables: ['Face recognition & verification', 'Structured nutritional/OCR AI', 'Latency-tuned APIs'],
  },
];

export const SKILLS: Record<'Frontend' | 'Backend' | 'Databases' | 'Tools & DevOps', SkillItem[]> = {
  Frontend: [
    { name: 'React.js', level: 95 },
    { name: 'Next.js', level: 92 },
    { name: 'TypeScript', level: 90 },
    { name: 'JavaScript', level: 95 },
    { name: 'Tailwind CSS', level: 93 },
    { name: 'HTML5 / CSS3', level: 97 },
    { name: 'Framer Motion', level: 80 },
    { name: 'Redux / Zustand', level: 82 },
  ],
  Backend: [
    { name: 'Node.js', level: 92 },
    { name: 'Fastify & Express', level: 90 },
    { name: 'REST APIs', level: 95 },
    { name: 'Auth (JWT / 2FA)', level: 90 },
    { name: 'WebSockets', level: 75 },
    { name: 'GraphQL', level: 72 },
  ],
  Databases: [
    { name: 'MongoDB', level: 90 },
    { name: 'Mongoose', level: 88 },
    { name: 'PostgreSQL', level: 84 },
    { name: 'Drizzle ORM', level: 82 },
    { name: 'MySQL', level: 75 },
    { name: 'Redis', level: 68 },
  ],
  'Tools & DevOps': [
    { name: 'Git / GitHub', level: 92 },
    { name: 'Linux / Hostinger', level: 86 },
    { name: 'Postman / Vitest', level: 90 },
    { name: 'Figma', level: 72 },
    { name: 'Docker', level: 70 },
  ],
};

export const BUILD_PROCESS = [
  {
    step: '01',
    title: 'Domain Audit & Threat Model',
    detail: 'Map physical workflows, tenant isolation boundaries, and zero-downtime data guarantees first.',
  },
  {
    step: '02',
    title: 'Typed Architecture & Schemas',
    detail: 'Design strict Drizzle/Mongoose schemas, signed contracts, and offline-resilient endpoints.',
  },
  {
    step: '03',
    title: 'Automated Gates & Verification',
    detail: 'Verify auth, permissions, index parity, and real workflows through repeatable automated suites.',
  },
  {
    step: '04',
    title: 'Controlled Production Rollout',
    detail: 'Zero-touch migrations, isolated backups, and observable go-live with instant rollback plans.',
  },
];

export const FLAGSHIP_PRODUCTS: FlagshipProduct[] = [
  {
    slug: 'kap',
    name: 'KAP Inventory & POS',
    tagline: 'Heavy machinery parts POS, batch ledger reconciliation, and offline-first sync.',
    badge: 'Live in Production',
    summary:
      'Built for high-SKU auto and heavy-equipment wholesalers: manages thousands of catalog items, mixed custom + stocked line items, customer credit batches, stock audit trails, and rich PDF/Excel exports.',
    targetAudience: 'Parts distributors, hardware wholesalers, and multi-branch industrial suppliers.',
    architecture: [
      'Per-shop isolated MongoDB connection caching with strict non-index-mutating boot checks',
      'IndexedDB offline queue & delta pull endpoint (/api/sync/pull) for intermittent internet',
      'FIFO partial payment batch allocation across customer credit invoices',
      'PDFKit master analytics exports and Excel workbooks for accountants',
    ],
    highlights: [
      '2,100+ live SKUs & active daily sales in Karachi Heavy Parts market',
      'Sub-second search across part dimensions, categories, and buy/sale history',
      'Complete audit trail for stock adjustments, sales edits, and payment batches',
    ],
    stack: ['React 19', 'Node.js 24', 'Express', 'MongoDB Atlas', 'Tailwind CSS', 'PDFKit', 'ExcelJS'],
  },
  {
    slug: 'printq',
    name: 'PrintQ Smart Print Shop SaaS',
    tagline: 'Print job queue orchestration, local printer agent bridging, and multi-tenant billing.',
    badge: 'Flagship Platform',
    summary:
      'Streamlines commercial copy centers and packaging presses—tracking wide-format, offset, and digital jobs alongside desktop agent spooling and customer billing.',
    targetAudience: 'Commercial print houses, digital copy shops, and design studios.',
    architecture: [
      'Multi-tenant PostgreSQL store with strict shop isolation & row-level boundaries',
      'Desktop print-agent bridge tracking printer health, queues, and spool heartbeats',
      'Order lifecycle pipeline from intake pricing through press completion and invoicing',
    ],
    highlights: [
      'Unified job intake for paper stock, GSM, finishing, and urgency SLAs',
      'Real-time desktop printer agent status visibility',
      'Subscription limits & usage telemetry ready for SaaS rollout',
    ],
    stack: ['Next.js', 'TypeScript', 'PostgreSQL', 'Node.js 24', 'WebSockets', 'Tailwind CSS'],
  },
];

export const PROJECTS: ProjectCaseStudy[] = [
  {
    slug: 'kap-software',
    title: 'KAP-Software Multi-Shop POS',
    category: 'Offline-First POS',
    year: '2026',
    featured: true,
    summary:
      'Production spare-parts inventory, batch payment reconciliation, and multi-tenant backend powering industrial wholesalers.',
    problem:
      'Industrial parts dealers struggled with mixed stocked + outsourced line items, partial credit settlements across dozens of invoices, and unstable shop internet.',
    architecture: [
      'Per-request MongoDB connection manager isolating each shop owner in dedicated databases',
      'AES-256-GCM / HMAC-SHA256 internal control-plane protocol with fail-safe Atlas environment guards',
      'FIFO batch payment allocator updating historical sales and writing immutable AuditLog entries',
    ],
    features: [
      'Live profit & due-reminder analytics',
      'Offline-ready delta sync & conflict-safe pulls',
      '13 custom PDF master reports + Excel exports',
    ],
    results: [
      'Zero schema or downtime regressions across live production upgrades',
      '2,160+ parts and 68+ B2B credit accounts managed seamlessly',
    ],
    stack: ['React', 'Node.js 24', 'Express', 'MongoDB', 'PDFKit', 'Vitest'],
  },
  {
    slug: 'printq',
    title: 'PrintQ Multi-Tenant Print SaaS',
    category: 'SaaS & ERP',
    year: '2026',
    featured: true,
    summary:
      'End-to-end commercial print shop management combining cloud job tracking with local desktop printer agent telemetry.',
    problem:
      'Print shops lose margin on misquoted paper runs, forgotten urgent files, and unmonitored local printer workstations.',
    architecture: [
      'Shop-scoped PostgreSQL architecture with plan-based seat and agent limits',
      'Signed internal adapter endpoints for centralized super-admin monitoring',
    ],
    features: [
      'Print job estimator & press queue board',
      'Connected agent heartbeat monitor',
      'Customer credit & invoice ledger',
    ],
    results: ['Eliminates verbal order handoffs between front-desk counters and press operators'],
    stack: ['TypeScript', 'PostgreSQL', 'Node.js', 'React', 'Tailwind CSS'],
  },
  {
    slug: 'collegeshub',
    title: 'CollegesHub Directory & Admissions Portal',
    category: 'Web & Marketplace',
    year: '2025',
    featured: true,
    summary:
      'Searchable higher-education discovery platform comparing colleges, programs, fee structures, and merit insights.',
    problem:
      'Students had no unified, fast portal to compare degree programs, eligibility criteria, and admissions deadlines across cities.',
    architecture: [
      'SEO-optimized Next.js static + dynamic filtering routes',
      'Normalized program taxonomy for instant multi-criteria filtering',
    ],
    features: [
      'City, degree, and fee-band filters',
      'Structured institution profiles & inquiry workflows',
    ],
    results: ['Fast page loads and structured search visibility across regional programs'],
    stack: ['Next.js', 'TypeScript', 'Tailwind CSS', 'PostgreSQL'],
  },
  {
    slug: 'itrc-workforce-system',
    title: 'ITRC Workforce & Attendance System',
    category: 'SaaS & ERP',
    year: '2025',
    featured: true,
    summary:
      'Internal workforce operations platform handling staff shifts, attendance logs, leave approvals, and payroll summaries.',
    problem:
      'Manual spreadsheets delayed monthly attendance reconciliation and introduced payroll calculation errors.',
    architecture: [
      'Role-segregated employee and supervisor portals over REST APIs',
      'Automated daily shift aggregation and exportable monthly sheets',
    ],
    features: ['Shift & leave workflow', 'Department attendance analytics', 'Monthly Excel payroll export'],
    results: ['Cut monthly attendance closing time from days to minutes'],
    stack: ['React', 'Node.js', 'Express', 'MongoDB', 'ExcelJS'],
  },
  {
    slug: 'gifto-marketplace',
    title: 'Gifto Curated Gifting Marketplace',
    category: 'Web & Marketplace',
    year: '2025',
    summary:
      'Modern curated commerce platform with bundle configuration, occasion filters, and streamlined checkout tracking.',
    problem:
      'Custom gift hampers needed flexible add-on composition without breaking inventory or delivery slot tracking.',
    architecture: [
      'Composable cart state supporting base hampers plus custom add-ons',
      'Order fulfillment dashboard with dispatch status transitions',
    ],
    features: ['Bundle builder UI', 'Order status timeline', 'Mobile-first catalog browsing'],
    results: ['Higher average order value via intuitive bundle upsells'],
    stack: ['Next.js', 'React', 'TypeScript', 'Tailwind CSS', 'Node.js'],
  },
  {
    slug: 'uvems-facial-recognition',
    title: 'UVEMS Facial Recognition Gate & Attendance',
    category: 'AI & Vision',
    year: '2025',
    summary:
      'Automated identity verification and campus entry logging powered by computer-vision facial embeddings.',
    problem:
      'Proxy attendance and manual ID card checks slowed peak-hour campus and event entry.',
    architecture: [
      'Real-time camera capture pipeline matching embeddings against enrolled profiles',
      'Audit-logged verification events with confidence thresholds',
    ],
    features: ['Live webcam match pipeline', 'Duplicate/proxy prevention', 'Attendance audit dashboard'],
    results: ['Sub-second verification flow with searchable entry logs'],
    stack: ['Python', 'OpenCV', 'Face Embeddings', 'React', 'REST API'],
  },
  {
    slug: 'nutritrack-ai',
    title: 'NutriTrack AI Meal & Macro Coach',
    category: 'AI & Vision',
    year: '2026',
    summary:
      'Intelligent nutrition companion estimating calories, macronutrients, and meal plans from natural-language food logs.',
    problem:
      'South Asian and homemade meals are poorly represented in standard barcode calorie trackers.',
    architecture: [
      'Structured LLM parsing of regional dishes into macro breakdowns',
      'PostgreSQL user goal tracking with daily calorie/protein progress',
    ],
    features: ['Regional meal parsing', 'Daily macro & hydration targets', 'AI coaching insights'],
    results: ['Effortless daily meal logging without tedious ingredient entry'],
    stack: ['Next.js', 'TypeScript', 'PostgreSQL', 'LLM APIs', 'Tailwind CSS'],
  },
  {
    slug: 'itrc-corporate-website',
    title: 'ITRC Corporate Platform & CMS',
    category: 'Web & Marketplace',
    year: '2024',
    summary:
      'Fast corporate presence showcasing services, industrial capabilities, and lead inquiries with technical SEO.',
    problem:
      'Needed an authoritative web presence to convert enterprise leads with fast mobile load times.',
    architecture: [
      'Responsive multi-page layout with strict accessibility and metadata hygiene',
      'Validated server contact routing with spam protection',
    ],
    features: ['Service showcases', 'Lead inquiry routing', 'Mobile-first responsive layout'],
    results: ['Reliable inbound corporate inquiry channel'],
    stack: ['Next.js', 'React', 'Tailwind CSS', 'Nodemailer'],
  },
];
