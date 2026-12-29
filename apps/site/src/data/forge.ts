export interface ArchitectureLayerSpec {
  layerName: string;
  summary: string;
  details: string[];
}

export interface ScreenshotItem {
  src: string;
  alt: string;
  caption: string;
}

export interface PublicLinkItem {
  label: string;
  href: string;
}

export interface StationData {
  id: string;
  hash: string;
  stationNumber: string;
  zPosition: number;
  name: string;
  oneLinePitch: string;
  whatItIs: string;
  whatItOffers: [string, string, string];
  problem: string;
  solution: string;
  keyFeatures: string[];
  architecture: {
    screen: ArchitectureLayerSpec;
    api: ArchitectureLayerSpec;
    database: ArchitectureLayerSpec;
  };
  techStack: string[];
  role: string;
  status: 'Live in production' | 'In development' | 'Shipped';
  screenshots: ScreenshotItem[];
  screenshotsNote: string;
  publicLinks: PublicLinkItem[];
  proceduralConcept: string;
}

export const OWNER_CONTACT = {
  brand: 'RenderForge',
  domain: 'https://renderforge.pk',
  name: 'Sanaullah',
  title: 'Full-Stack MERN Developer',
  whatsappNumber: '923135013303',
  whatsappDisplay: '+92 313 5013303',
  email: 'syyedsanaullah@gmail.com',
  githubUrl: 'https://github.com/isyedsanaullah',
  linkedinUrl: '#',
} as const;

export function buildProjectWhatsAppUrl(projectName: string): string {
  const message = `Hi Sanaullah, I'd like to talk about "${projectName}" from The Forge Line (renderforge.pk).`;
  return `https://wa.me/${OWNER_CONTACT.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export const OPENING_STATION = {
  id: 'opening',
  hash: '',
  stationNumber: '00',
  label: 'Opening Shot',
  logoSrc: '/brand/renderforge-logo.png',
  brandName: OWNER_CONTACT.brand,
  eyebrow: '00 // Software Engineering Studio',
  title: OWNER_CONTACT.brand,
  subtitle: OWNER_CONTACT.title,
  founderLine: `Founded by ${OWNER_CONTACT.name} · ${OWNER_CONTACT.title}`,
  railTitle: 'The Forge Line',
  summary:
    'RenderForge designs and ships custom web software, offline-first POS platforms, real-time print and queue infrastructure, campus ERPs, biometric gate ledgers, and AI-powered tools.',
  capabilities: [
    'Multi-shop POS & isolated MongoDB inventories',
    'QR cloud print queues & local Windows printer bridges',
    'Campus ERPs, biometric/QR gate & immutable ledgers',
    'AI-assisted trackers & static corporate web platforms',
  ],
  approach:
    'Clean modular TypeScript architectures built for reliability, fast Android loading, clear reporting, and isolated per-tenant data safety.',
  coreStack: [
    'React',
    'Next.js',
    'Node.js 24',
    'Express',
    'Fastify',
    'MongoDB Atlas',
    'PostgreSQL',
    'TypeScript',
    'Three.js',
  ],
  zPosition: 0,
} as const;

export const TEAM_STATION = {
  id: 'team',
  hash: '#team',
  stationNumber: '09',
  xPosition: 34,
  zPosition: -210,
  eyebrow: 'Station 09 // Founder & Developer',
  name: OWNER_CONTACT.name,
  role: OWNER_CONTACT.title,
  bio: 'I architect and build end-to-end web software under RenderForge — from multi-shop offline-first POS platforms and QR cloud printing systems to campus ERPs, biometric gate ledgers, and AI-powered tools.',
  focusAreas: [
    'Multi-tenant MERN, Next.js & PostgreSQL architectures',
    'Offline-first PWAs, real-time Socket.IO & queue workers',
    'Automated PDF/Excel reporting & hardware/QR integrations',
  ],
  coreStack: [
    'React',
    'Next.js',
    'Node.js 24',
    'Express',
    'Fastify',
    'MongoDB Atlas',
    'PostgreSQL',
    'Prisma / Drizzle',
    'TypeScript',
    'Three.js',
  ],
} as const;

export const ACTIVE_STATIONS: StationData[] = [
  {
    id: 'kap',
    hash: '#kap',
    stationNumber: '01',
    zPosition: -24,
    name: 'KAP Inventory & POS',
    oneLinePitch:
      'Multi-shop heavy-machinery spare parts inventory, FIFO credit ledger, and offline-first POS.',
    whatItIs:
      'An offline-first MERN POS and parts ledger built with isolated per-shop MongoDB databases.',
    whatItOffers: [
      'Mixed stocked & custom invoice lines',
      'IndexedDB offline counter queue',
      'Per-shop isolated MongoDB vaults',
    ],
    problem:
      'Parts wholesalers struggled with mixed stocked and custom line items, partial credit payments split across invoices, unstable counter internet, and single-tenant scripts that could not onboard new shops safely.',
    solution:
      'Engineered an offline-first MERN PWA paired with an isolated Node.js/Express connection router where each shop runs inside its own separate MongoDB database with zero cross-shop leakage.',
    keyFeatures: [
      'IndexedDB offline mutation queue with Workbox background sync and delta-pull recovery',
      'Mixed stocked-part + custom non-catalog line items inside a single invoice',
      'FIFO partial credit payment batching with historical payment & audit logs',
      'Custom PDFKit invoices, master analytics PDFs, and ExcelJS accounting workbooks',
      'Per-shop Cloudinary media isolation and plan-based employee/product limits',
    ],
    architecture: {
      screen: {
        layerName: 'Screen Layer — React PWA & IndexedDB Counter UI',
        summary: 'Installable React + Vite PWA tuned for counters and Android devices.',
        details: [
          'Keeps sales, customer ledgers, and drafts functional offline via IndexedDB (`kap_offline`).',
          'Guards queued mutations against accidental loss when connectivity or access changes.',
          'Supports dedicated shop builds with shop-scoped logo, title, and PWA manifest.',
        ],
      },
      api: {
        layerName: 'API Layer — Node.js 24 & Express Shop Router',
        summary: 'Resolves target shop per request via Origin + JWT `tid` before binding models.',
        details: [
          'Caches per-shop Mongoose connections with `autoIndex: false` and default-deny safety guards.',
          'Enforces Friday cutoff session boundaries, role checks, and plan quotas.',
          'Verifies signed cross-service calls with HMAC-SHA256 and TTL replay protection.',
        ],
      },
      database: {
        layerName: 'Database Layer — Separate Shop Vaults (MongoDB)',
        summary: 'Each registered shop stores its collections inside its own isolated MongoDB database.',
        details: [
          'Dedicated `kap_registry` maps origins & encrypted shop URIs with an in-memory cache.',
          'Live flagship shop remains protected and unaffected if registry or new shops go offline.',
          'Every model (`Product`, `Sale`, `Customer`, `StockLog`, `AuditLog`) binds strictly to `req.db`.',
        ],
      },
    },
    techStack: ['React', 'Node.js 24', 'Express', 'MongoDB Atlas', 'Workbox PWA', 'PDFKit', 'ExcelJS'],
    role: 'Sole architect & full-stack developer — database isolation, offline sync engine, PDF/Excel reports, and deployment.',
    status: 'Live in production',
    screenshots: [],
    screenshotsNote:
      'Demo-data screenshots only will be added once captured from a sandbox shop — live client shop data is never exposed.',
    publicLinks: [],
    proceduralConcept:
      'Separate armored shop vaults orbiting a central Express router hub, each housing an isolated MongoDB core.',
  },
  {
    id: 'printq',
    hash: '#printq',
    stationNumber: '02',
    zPosition: -48,
    name: 'PrintQ Cloud Print SaaS',
    oneLinePitch:
      'QR walk-up self-service printing platform connecting customer phones, S3 jobs, and shop Windows printer bridges.',
    whatItIs:
      'A QR-driven print shop platform sending phone uploads straight through BullMQ to counter printers.',
    whatItOffers: [
      'Scan shop QR & upload from mobile',
      'Live Socket.IO job queue & kiosk pin',
      'Windows agent bridge to local printers',
    ],
    problem:
      'Walk-in print shops waste counter time receiving files over WhatsApp, manually counting pages, and managing mixed walk-up queues across multiple shop printers.',
    solution:
      'Built a pnpm monorepo with a Fastify API, Next.js shop dashboard, Redis/BullMQ PDF processor, S3 file storage, and a local Windows Socket.IO print bridge agent.',
    keyFeatures: [
      'Mobile browser QR walk-up upload without installing a customer app',
      'Automated PDF page counting & pre-flight processing via BullMQ + pdf-lib',
      'Real-time counter & kiosk status updates over Socket.IO',
      'Local shop Windows print agent bridging cloud jobs to physical USB/LAN printers',
      'Shop analytics and earnings breakdown powered by Recharts and PostgreSQL/Drizzle',
    ],
    architecture: {
      screen: {
        layerName: 'Screen Layer — Next.js Shop & Mobile QR Web App',
        summary: 'Customer mobile upload flow plus real-time counter queue and analytics UI.',
        details: [
          'Generates per-shop QR upload tokens with clean print option selectors (duplex, color, copies).',
          'Tracks live print job state transitions from upload to completed spool via Socket.IO.',
          'Displays queue charts and printer health inside `@printq/web`.',
        ],
      },
      api: {
        layerName: 'API Layer — Fastify + BullMQ Worker + Print Agent',
        summary: 'Coordinates S3 presigned uploads, background PDF workers, and shop print agents.',
        details: [
          '`@printq/api` validates payloads with `@printq/shared` Zod schemas and emits Socket.IO events.',
          '`@printq/worker` processes PDF metadata asynchronously on Redis + BullMQ.',
          '`@printq/agent` runs inside the shop to pull and spool jobs to local printers.',
        ],
      },
      database: {
        layerName: 'Database Layer — PostgreSQL (Drizzle) + Redis + S3',
        summary: 'Relational job state in PostgreSQL, ephemeral queues in Redis, and documents in S3.',
        details: [
          '`@printq/db` models shops, printers, print jobs, and settlement records via Drizzle ORM.',
          'Object storage keeps PDFs isolated per job lifecycle via `@aws-sdk/client-s3`.',
          'Redis (`ioredis`) backs worker queues and real-time socket pub/sub.',
        ],
      },
    },
    techStack: ['Next.js', 'Fastify', 'Socket.IO', 'BullMQ', 'Redis', 'PostgreSQL', 'Drizzle ORM', 'S3', 'pdf-lib'],
    role: 'Full-stack monorepo architect — designed Fastify API, Drizzle schema, BullMQ PDF worker, Next.js portal, and local agent bridge.',
    status: 'In development',
    screenshots: [],
    screenshotsNote: 'Currently in active development — production screenshots will be captured upon launch.',
    publicLinks: [],
    proceduralConcept:
      'Glowing QR beacon feeding illuminated document sheets down an incline into a rotary crimson print spool.',
  },
  {
    id: 'collegeshub',
    hash: '#collegeshub',
    stationNumber: '03',
    zPosition: -72,
    name: 'CollegesHub Ecosystem (CESMS)',
    oneLinePitch:
      'Multi-portal higher-education operating system spanning 9 Next.js apps, 20 domains, and AI intelligence.',
    whatItIs:
      'A full campus ERP ecosystem unifying academics, finance, LMS, hostel, transport, and AI copilots.',
    whatItOffers: [
      '9 dedicated Next.js role portals',
      'Admissions, exams, finance & campus ops',
      'RAG & Gemini academic AI service',
    ],
    problem:
      'Colleges juggle disconnected spreadsheets and legacy tools across admissions, attendance, exams, hostel, transport, library, canteen, and finance.',
    solution:
      'Architected a modular platform with 9 role-specific Next.js web applications backed by a domain-driven Express + Prisma PostgreSQL API and a dedicated RAG AI microservice.',
    keyFeatures: [
      'Nine specialized Next.js apps: Web, Auth, LMS, Library, Hostel, Transport, Canteen, eServices, and Governance',
      '20 domain modules including admissions, timetable, examinations, fee finance, staff HR, and gate security',
      'Automated PDFKit fee vouchers/transcripts and ExcelJS bulk registers',
      'Dedicated AI microservice powered by LangChain, Gemini, ChromaDB vector search, and BullMQ jobs',
      'Firebase push notifications and Redis caching across multi-campus tenants',
    ],
    architecture: {
      screen: {
        layerName: 'Screen Layer — 9 Next.js Role-Scoped Portals',
        summary: 'Focused Next.js frontends for students, faculty, librarians, wardens, transport, and staff.',
        details: [
          'Splits heavy campus workflows across purpose-built apps (`lms`, `library`, `hostel`, `transport`, `canteen`, `eservices`).',
          'Unified SSO authentication gateway (`auth` portal) backed by Firebase & JWT.',
          'Responsive academic dashboards with document export and real-time notices.',
        ],
      },
      api: {
        layerName: 'API Layer — Domain Express Core + AI Microservice',
        summary: '20 isolated backend domains plus an asynchronous LangChain/Gemini intelligence service.',
        details: [
          'Core Express API enforces per-college onboarding, subscriptions, RBAC, and audit trails.',
          '`collegeshub-ai-service` processes academic queries via Gemini, ChromaDB, and BullMQ.',
          'Generates official transcripts and financial ledgers using PDFKit, Sharp, and ExcelJS.',
        ],
      },
      database: {
        layerName: 'Database Layer — PostgreSQL (Prisma) + Redis + ChromaDB',
        summary: 'Strongly typed relational schemas paired with Redis queues and vector embeddings.',
        details: [
          'Prisma ORM coordinates student records, attendance, gradebooks, ledgers, and compliance logs.',
          'ChromaDB stores course & institutional embeddings for grounded AI retrieval.',
          'Redis accelerates session lookups and background AI worker queues.',
        ],
      },
    },
    techStack: ['Next.js', 'Express', 'Prisma', 'PostgreSQL', 'Redis', 'LangChain', 'Gemini', 'ChromaDB', 'PDFKit'],
    role: 'System architect & lead developer across all 9 Next.js portals, the 20-domain backend, and the AI microservice.',
    status: 'Shipped',
    screenshots: [],
    screenshotsNote: 'Institution-private deployment — no public screenshots attached.',
    publicLinks: [],
    proceduralConcept:
      'Central academic core surrounded by orbiting portal satellites linked via crimson fiber conduits.',
  },
  {
    id: 'itrc-workforce',
    hash: '#itrc-workforce',
    stationNumber: '04',
    zPosition: -96,
    name: 'ITRC Workforce & Gate Ledger',
    oneLinePitch:
      'Factory gate QR/biometric attendance, immutable ScanEvent ledger, geofencing, and A4 PDF compliance packets.',
    whatItIs:
      'An industrial gate security, shift attendance, and Day-Pass issuance platform built for ITRC.',
    whatItOffers: [
      'QR & hardware fingerprint gate scans',
      'VIS-YYYYMMDD Day-Pass & geofencing',
      '11 pixel-exact Noto A4 PDF reports',
    ],
    problem:
      'Tobacco processing plants need tamper-proof shift entry logs, fast temporary visitor pass control, geofenced site rules, and printable Urdu/English audit reports.',
    solution:
      'Built a React 19 + Express 5 industrial system with an append-only ScanEvent ledger, Leaflet geofencing, hardware fingerprint adapter, and Puppeteer A4 PDF generator.',
    keyFeatures: [
      'Live gate operator scanner supporting `@zxing/browser` QR codes and biometric fingerprint adapters',
      'Automatic `VIS-YYYYMMDD-NNNN` Day Pass issuance and expiry tracking',
      '4-tier RBAC (`super_admin`, `hr_manager`, `gate_operator`, `viewer_auditor`) enforced server-side',
      '11 Puppeteer-Core A4 HTML-to-PDF templates with bundled Noto fonts for crisp print typography',
      'Sharp WebP photo pipeline, Luxon timezone-safe shift math, and ExcelJS payroll exports',
    ],
    architecture: {
      screen: {
        layerName: 'Screen Layer — React 19 Gate Terminal & HR Suite',
        summary: 'Tailwind v4 UI with Leaflet geofence maps, Recharts shift graphs, and webcam QR scanning.',
        details: [
          'Dedicated gate operator scan station with sub-second pass validation feedback.',
          'Interactive Leaflet factory perimeter map showing live gate and zone checkpoints.',
          'One-click export for shift attendance sheets and official A4 employee dossiers.',
        ],
      },
      api: {
        layerName: 'API Layer — Express 5 + Zod 4 + Puppeteer PDF Engine',
        summary: 'Validates every gate punch strictly and renders deterministic PDF/Excel outputs.',
        details: [
          'Zod 4 request schemas and Luxon shift calculations eliminate timezone drift.',
          'Puppeteer renders 11 institutional A4 PDF templates with embedded Noto fonts.',
          'Sharp converts worker and visitor portraits into compressed WebP assets.',
        ],
      },
      database: {
        layerName: 'Database Layer — 16-Collection MongoDB Ledger',
        summary: 'Append-only `ScanEvent` history plus employee, contractor, visitor, and shift collections.',
        details: [
          'Immutable `ScanEvent` records preserve an auditable chronological gate trail.',
          'Separate schemas govern permanent staff, daily visitors, and shift rosters.',
          'MongoDB indexes optimize high-frequency shift & date-range rollups.',
        ],
      },
    },
    techStack: ['React 19', 'Express 5', 'MongoDB', 'Mongoose 9', 'Zod 4', 'Puppeteer', 'Leaflet', 'Sharp', 'ExcelJS'],
    role: 'Sole full-stack developer — gate protocol design, 16-collection schema, Puppeteer PDF engine, and factory UI.',
    status: 'Live in production',
    screenshots: [],
    screenshotsNote: 'Private factory deployment for International Tobacco Re-drying Company — screenshots omitted for security.',
    publicLinks: [],
    proceduralConcept:
      'Industrial twin-pillar gate turnstile with a sweeping crimson laser plane and stacked A4 dossier plates.',
  },
  {
    id: 'uvems',
    hash: '#uvems',
    stationNumber: '05',
    zPosition: -120,
    name: 'UVEMS Biometric Gate System',
    oneLinePitch:
      'University Visitor & Entry Management System combining face recognition, QR passes, and block-level check-ins.',
    whatItIs:
      'A campus security suite verifying students, faculty, staff, and QR outsiders via facial biometrics.',
    whatItOffers: [
      'Browser face-api.js biometric match',
      'Campus block-level entry tracking',
      'Outsider QR passes & guard consoles',
    ],
    problem:
      'University campuses struggle to distinguish enrolled students, employees, and temporary outside visitors across main gates and individual academic blocks.',
    solution:
      'Built a MERN campus security platform pairing browser-side `face-api.js` biometric descriptors with ZXing QR visitor passes, block checkpoints, and cron pass expiry.',
    keyFeatures: [
      'Real-time facial detection and embedding verification powered by `face-api.js`',
      'Distinguished insider (`Student`, `Faculty`, `Employee`) and `OutsiderQR` verification flows',
      'Per-block security checkpoints (`BlockScan`) tracking movement inside campus buildings',
      'Automated `node-cron` scheduled pass cleanup, Helmet security headers, and XLSX log exports',
    ],
    architecture: {
      screen: {
        layerName: 'Screen Layer — React 19 Guard & Admin Consoles',
        summary: 'Dual camera workstation combining live facial landmarks and QR decoding.',
        details: [
          'Runs `face-api.js` neural models alongside `@zxing/browser` in the guard browser.',
          'Displays instant insider profile vs. time-boxed outsider approval status.',
          'Exports structured Excel attendance & visitor logs via SheetJS (`xlsx`).',
        ],
      },
      api: {
        layerName: 'API Layer — Express + JWT + Node-Cron Gatekeeper',
        summary: 'Secures biometric matching, guard sessions, and scheduled visitor expiration.',
        details: [
          'Verifies guard and admin credentials via JWT + Helmet security middleware.',
          'Issues signed temporary `OutsiderQR` passes with automated `node-cron` expiry sweeps.',
          'Logs every main-gate and academic-block scan with role attribution.',
        ],
      },
      database: {
        layerName: 'Database Layer — MongoDB Biometric & Entry Graph',
        summary: '13 Mongoose models separating identities, facial embeddings, gates, and block scans.',
        details: [
          'Dedicated `Biometric` vectors linked across `Student`, `Faculty`, `Employee`, and `SecurityGuard`.',
          'Tracks `InsiderEntry`, `OutsiderEntry`, `Block`, and `BlockScan` collections independently.',
          '`SystemControl` flags allow emergency lockdown or gate rule toggles.',
        ],
      },
    },
    techStack: ['React 19', 'face-api.js', 'Express', 'MongoDB', 'Mongoose', 'ZXing QR', 'JWT', 'node-cron'],
    role: 'Lead developer — designed biometric enrollment, QR pass lifecycle, block scan schema, and guard UI.',
    status: 'Shipped',
    screenshots: [],
    screenshotsNote: 'Final-year university project — UI captures live inside the project archive.',
    publicLinks: [],
    proceduralConcept:
      'Rotating geodesic wireframe facial mesh suspended inside a biometric scanner ring above a block grid.',
  },
  {
    id: 'gifto',
    hash: '#gifto',
    stationNumber: '06',
    zPosition: -144,
    name: 'Gifto E-Commerce & Live Chat',
    oneLinePitch:
      'Dual-database gifting commerce platform with live buyer-seller Socket.IO messaging, maps, and analytics.',
    whatItIs:
      'A curated gifting marketplace uniting product bundles, Leaflet delivery maps, and real-time chat.',
    whatItOffers: [
      'Curated gift catalog & live cart',
      'Real-time Socket.IO buyer chat',
      'Cloudinary uploads & Chart.js insights',
    ],
    problem:
      'Custom gift marketplaces require structured relational order integrity alongside fast unstructured messaging, media uploads, and delivery location pinning.',
    solution:
      'Combined PostgreSQL/Sequelize for users, products, carts, and orders with MongoDB, Socket.IO real-time conversations, Cloudinary drops, and Framer Motion storefronts.',
    keyFeatures: [
      'Real-time Socket.IO buyer-vendor `Conversation` and `Message` threads inside storefront views',
      'Interactive Leaflet delivery location mapping paired with Framer Motion micro-interactions',
      'Drag-and-drop Cloudinary gift media uploads via `react-dropzone` and `multer`',
      'Sales and order analytics charts rendered with Recharts and Chart.js',
    ],
    architecture: {
      screen: {
        layerName: 'Screen Layer — React + Framer Motion Storefront',
        summary: 'Animated Tailwind v4 shopping experience with live chat drawer and delivery maps.',
        details: [
          'Smooth Motion transitions across gift bundles, custom notes, and cart states.',
          'Embedded Leaflet map picker for recipient delivery coordinates.',
          'Live order trends visualized via Recharts & Chart.js.',
        ],
      },
      api: {
        layerName: 'API Layer — Express + Socket.IO + Cloudinary Pipeline',
        summary: 'Handles REST commerce, rate-limited auth, WebSocket messaging, and media storage.',
        details: [
          'Express REST endpoints protected by bcryptjs auth and `express-rate-limit`.',
          'Socket.IO server synchronizes instant chat threads between shoppers and sellers.',
          'Streams validated gift imagery through `multer` straight to Cloudinary CDN.',
        ],
      },
      database: {
        layerName: 'Database Layer — Hybrid PostgreSQL (Sequelize) + MongoDB',
        summary: 'Relational Sequelize models backed by MongoDB flexibility for social commerce flows.',
        details: [
          'Sequelize manages `User`, `Product`, `Cart`, `Order`, `Conversation`, and `Message` schemas.',
          'Dual SQL + MongoDB adapters support both ACID order ledgers and fast chat persistence.',
          'Indexed queries keep catalog filtering and conversation history responsive.',
        ],
      },
    },
    techStack: ['React', 'Tailwind CSS', 'Framer Motion', 'Express', 'Sequelize', 'PostgreSQL', 'MongoDB', 'Socket.IO', 'Cloudinary'],
    role: 'Full-stack developer — built dual-DB backend, Socket.IO chat engine, Cloudinary uploads, and storefront UI.',
    status: 'Shipped',
    screenshots: [],
    screenshotsNote: 'Complete commerce codebase — live storefront deployment hosted per campaign.',
    publicLinks: [],
    proceduralConcept:
      'Articulated crimson-rimmed gift prism opening to reveal orbiting commerce cubes and a WebSocket beacon.',
  },
  {
    id: 'nutritrack',
    hash: '#nutritrack',
    stationNumber: '07',
    zPosition: -168,
    name: 'NutriTrack Diet & Climate AI',
    oneLinePitch:
      'Region- and climate-aware nutrition planner using Gemini AI, custom nutrient targets, and routine tracking.',
    whatItIs:
      'An AI-assisted nutrition and hydration tracker that adapts targets to local climate and routines.',
    whatItOffers: [
      'Gemini AI meal & nutrient analysis',
      'Climate & region hydration scaling',
      'Custom daily routines & macro logs',
    ],
    problem:
      'Generic calorie counters ignore regional diets, humid or hot climate hydration needs, and repeatable daily supplement/meal routines.',
    solution:
      'Engineered an Express + Prisma PostgreSQL tracker integrated with Google Gemini AI and regional target profiles that scale daily hydration and macro goals dynamically.',
    keyFeatures: [
      'Google Gemini AI meal parsing and nutritional estimation backed by food catalog items',
      'Regional and climate-adjusted `nutrient_targets` & hydration multipliers (`regions` table)',
      'Structured daily `routines` and `routine_steps` for consistent habit tracking',
      'Zod-validated JWT API with rate limiting and clean React dashboard charts',
    ],
    architecture: {
      screen: {
        layerName: 'Screen Layer — React Nutrient & Routine Tracker',
        summary: 'Clean daily macro rings, regional hydration indicators, and AI meal logger.',
        details: [
          'Captures natural-language meals for instant Gemini macro breakdown.',
          'Tracks step-by-step daily routines alongside regional calorie & water targets.',
          'Presents daily adherence cleanly without spreadsheet friction.',
        ],
      },
      api: {
        layerName: 'API Layer — Express + Zod + @google/generative-ai',
        summary: 'Validates intake logs, evaluates regional adjustments, and queries Gemini.',
        details: [
          'Prompts `@google/generative-ai` cleanly for structured nutrient extraction.',
          'Applies climate/region coefficients when computing daily user targets.',
          'Enforces Zod validation, JWT sessions, and `express-rate-limit` protections.',
        ],
      },
      database: {
        layerName: 'Database Layer — PostgreSQL (Prisma Schema)',
        summary: 'Normalized 7-table schema modeled around regions, foods, intake logs, and routines.',
        details: [
          'Stores `users`, `regions`, `nutrient_targets`, and curated `food_items`.',
          'Links `intake_logs` and structured `routines` / `routine_steps` per user timeline.',
          'Prisma migrations keep relational constraints exact.',
        ],
      },
    },
    techStack: ['React', 'Express', 'Prisma', 'PostgreSQL', 'Zod', '@google/generative-ai', 'JWT'],
    role: 'Sole full-stack developer — database schema dictionary, Gemini integration, backend API, and frontend tracker.',
    status: 'Shipped',
    screenshots: [],
    screenshotsNote: 'Documented with full PRD & database data dictionary — UI screenshots omitted.',
    publicLinks: [],
    proceduralConcept:
      'Three counter-rotating crimson & steel gyroscope macro rings orbiting a luminous Gemini AI core.',
  },
  {
    id: 'itrc-website',
    hash: '#itrc-website',
    stationNumber: '08',
    zPosition: -192,
    name: 'ITRC Corporate Platform',
    oneLinePitch:
      'Industrial web presence for International Tobacco Re-drying Company (est. 1952, Swabi) with smooth motion.',
    whatItIs:
      'The official corporate web experience showcasing ITRC’s processing heritage since 1952.',
    whatItOffers: [
      'Heritage storytelling since 1952',
      'Export facilities & quality showcase',
      'Framer Motion static performance',
    ],
    problem:
      'A decades-old tobacco processor and international exporter needed a modern, fast-loading digital presence reflecting industrial scale and trust.',
    solution:
      'Designed and built a crisp Next.js + Tailwind CSS + Framer Motion corporate site highlighting facilities in Swabi, quality control standards, and global export channels.',
    keyFeatures: [
      'Responsive industrial editorial layout crafted with Next.js, Tailwind CSS, and Lucide icons',
      'Choreographed Framer Motion reveal sequences tuned for fast paint times',
      'Structured sections for processing capacity heritage (since 1952), QA, and buyer inquiries',
    ],
    architecture: {
      screen: {
        layerName: 'Screen Layer — Next.js + Framer Motion Editorial UI',
        summary: 'Responsive industrial typography, motion reveals, and export facility showcase.',
        details: [
          'Structured multi-section narrative highlighting Swabi plant operations and 1952 heritage.',
          'Crisp vector iconography via Lucide React paired with balanced whitespace.',
          'Optimized static asset pipeline for fast mobile & international buyer loading.',
        ],
      },
      api: {
        layerName: 'Delivery Layer — Edge-Ready Next.js Build',
        summary: 'Pre-rendered pages and zero runtime database overhead for maximum uptime.',
        details: [
          'Static route optimization keeps First Contentful Paint fast worldwide.',
          'Clean semantic headings and OpenGraph metadata for B2B partner discovery.',
          'Direct business inquiry channels without fragile third-party bloat.',
        ],
      },
      database: {
        layerName: 'Content Layer — Typed Structured Facility Data',
        summary: 'Deterministic TypeScript content modules versioned directly alongside the site.',
        details: [
          'Zero external CMS latency or database maintenance burden.',
          'All company timeline milestones and facility specs audited cleanly in code.',
          'Built for long-term stability with minimal hosting overhead.',
        ],
      },
    },
    techStack: ['Next.js', 'React', 'Tailwind CSS', 'Framer Motion', 'Lucide React'],
    role: 'Designer & frontend developer — visual direction, motion choreography, responsive build, and deployment.',
    status: 'Live in production',
    screenshots: [],
    screenshotsNote: 'Public corporate showcase for ITRC (Swabi, Pakistan).',
    publicLinks: [],
    proceduralConcept:
      'Monolithic brushed-steel and dark-glass architectural spire anchored by a glowing 1952 crimson spine.',
  },
];
