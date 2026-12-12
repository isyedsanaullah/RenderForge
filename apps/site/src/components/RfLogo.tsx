export function RfLogo({
  size = 'md',
  showWordmark = true,
}: {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}) {
  const iconSizes = {
    sm: 'h-7 w-7',
    md: 'h-9 w-9',
    lg: 'h-11 w-11',
  };
  const textSizes = {
    sm: 'text-base',
    md: 'text-xl',
    lg: 'text-2xl',
  };

  return (
    <span className="inline-flex items-center gap-2.5">
      <img
        src="/brand/rf-icon-dark.svg"
        alt="RenderForge emblem"
        className={`${iconSizes[size]} shrink-0`}
      />
      {showWordmark && (
        <span
          className={`font-display ${textSizes[size]} font-bold tracking-tight text-[#FAFAFA]`}
        >
          Render<span className="text-[#CF0E21]">Forge</span>
        </span>
      )}
    </span>
  );
}
