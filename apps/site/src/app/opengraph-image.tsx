import { ImageResponse } from 'next/og';

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#050507',
          padding: '64px',
          color: '#FAFAFA',
          borderTop: '8px solid #CF0E21',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
          <svg viewBox="66 64 1800 1800" width="76" height="76" fill="none">
            <polygon
              points="921,98 200,513 200,1387 676,1660 676,1484 357,1300 357,600 921,275"
              fill="#FFFFFF"
            />
            <path
              fillRule="evenodd"
              d="M921,378 L444,652 L444,1248 L600,1337 L600,1065 L765,1159 L765,1740 L921,1830 L921,1071 L741,966 L921,862 Z M765,646 L765,774 L600,868 L600,740 Z"
              fill="#FFFFFF"
            />
            <polygon
              points="1011,98 1732,513 1732,1387 1256,1660 1256,1484 1576,1300 1576,600 1011,275"
              fill="#CF0E21"
            />
            <polygon
              points="1011,378 1488,652 1488,828 1167,646 1167,887 1395,887 1395,1043 1167,1043 1167,1740 1011,1830"
              fill="#CF0E21"
            />
          </svg>
          <span style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-0.03em' }}>
            RenderForge
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ fontSize: 54, fontWeight: 700, lineHeight: 1.15, maxWidth: '960px' }}>
            Multi-Tenant SaaS, Offline-First POS & Enterprise Systems
          </div>
          <div style={{ fontSize: 26, color: '#A1A1AA' }}>
            Engineered by Sanaullah — KAP Inventory & PrintQ SaaS
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 22,
            color: '#A1A1AA',
            borderTop: '1px solid #1F1F26',
            paddingTop: '24px',
          }}
        >
          <span>renderforge.pk</span>
          <span style={{ color: '#CF0E21', fontWeight: 600 }}>syyedsanaullah@gmail.com</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
