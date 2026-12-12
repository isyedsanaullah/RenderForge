export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="RenderForge emblem"
    >
      <rect width="64" height="64" rx="14" fill="#0E0E12" stroke="#24242E" strokeWidth="2" />
      <path d="M16 14H39L50 25L39 36H25V50H16V14Z" fill="#CF0E21" />
      <path d="M25 22H36L40 26L36 30H25V22Z" fill="#050507" />
      <path d="M32 36H42L50 50H39L32 36Z" fill="#F4F4F5" />
    </svg>
  );
}
