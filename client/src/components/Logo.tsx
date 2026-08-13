interface LogoProps {
  className?: string;
  withWordmark?: boolean;
}

/**
 * Radar-sweep + crosshair mark — a single geometric shape that reads at both
 * 24px (favicon/nav) and 200px (hero). Monochrome via currentColor so it
 * adapts to light/dark theme automatically.
 */
export function Logo({ className = "h-8 w-8", withWordmark = false }: LogoProps) {
  const mark = (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-label="Battleship Command"
      role="img"
    >
      <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="2.5" opacity="0.35" />
      <circle cx="24" cy="24" r="14" stroke="currentColor" strokeWidth="2.5" opacity="0.6" />
      <path d="M24 3 A21 21 0 0 1 45 24 L24 24 Z" fill="currentColor" opacity="0.9" />
      <line x1="24" y1="2" x2="24" y2="10" stroke="currentColor" strokeWidth="2.5" />
      <line x1="24" y1="38" x2="24" y2="46" stroke="currentColor" strokeWidth="2.5" />
      <line x1="2" y1="24" x2="10" y2="24" stroke="currentColor" strokeWidth="2.5" />
      <line x1="38" y1="24" x2="46" y2="24" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="24" cy="24" r="3.5" fill="currentColor" />
    </svg>
  );

  if (!withWordmark) return mark;

  return (
    <span className="inline-flex items-center gap-2.5" data-testid="logo-wordmark">
      {mark}
      <span className="font-display font-bold tracking-tight text-lg leading-none">
        Battleship <span className="text-primary">Command</span>
      </span>
    </span>
  );
}
