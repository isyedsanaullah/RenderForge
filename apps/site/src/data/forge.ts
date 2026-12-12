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
  hash: '#opening',
  stationNumber: '00',
  label: 'Opening Shot',
  title: OWNER_CONTACT.name,
  subtitle: OWNER_CONTACT.title,
  railTitle: 'The Forge Line',
  zPosition: 0,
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
    problem:
      'Parts wholesalers struggled with mixed stocked and custom line items, partial credit payments split across dozens of invoices, unstable internet at busy counters, and single-tenant scripts that could not onboard additional shops safely.',
    solution:
      'Engineered an offline-first MERN PWA paired with an isolated per-shop Node.js/Express connection router where each shop runs inside its own physically separate MongoDB database with zero cross-shop leakage.',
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
          'Dedicated `kap_registry` maps origins & encrypted shop URIs with a 30s in-memory cache.',
          'Live flagship shop remains protected and unaffected if registry or new shops go offline.',
          'Every model (`Product`, `Sale`, `Customer`, `StockLog`, `AuditLog`) is strictly bound to `req.db`.',
        ],
      },
    },
    techStack: [
      'React',
      'Node.js 24',
      'Express',
      'MongoDB Atlas',
      'Mongoose',
      'Tailwind CSS',
      'Workbox PWA',
      'PDFKit',
      'ExcelJS',
      'Vitest',
    ],
    role: 'Sole architect & full-stack developer — database isolation design, offline sync engine, PDF/Excel reporting, PWA UI, and deployment automation.',
    status: 'Live in production',
    screenshots: [],
    screenshotsNote:
      'Demo-data screenshots will be added once captured from a sandbox shop — live client shop data is never exposed.',
    publicLinks: [],
    proceduralConcept: 'Separate shop vaults arranged around a central API router hub, each housing an isolated database core.',
  },
];
