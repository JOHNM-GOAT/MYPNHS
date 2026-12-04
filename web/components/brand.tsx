import Image from 'next/image';

/** The PNHS seal, clipped to a circle. */
export function Seal({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <Image
      src="/pnhs-seal.png"
      alt="Paoay National High School seal"
      width={size}
      height={size}
      priority
      className={`shrink-0 rounded-full ring-2 ring-white/20 ${className}`}
    />
  );
}

/** Seal + "myPNHS / Paoay National HS" lockup used at the top of the sidebar. */
export function BrandLockup() {
  return (
    <div className="flex items-center gap-3">
      <Seal size={44} />
      <div className="leading-tight">
        <p className="text-lg font-bold text-white">myPNHS</p>
        <p className="text-xs text-white/70">Paoay National HS</p>
      </div>
    </div>
  );
}

/** Initials for avatar circles: "Maria A. Santos" → "MS". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter((p) => !p.endsWith('.'));
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase() || '?';
}
