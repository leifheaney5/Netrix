export function Logo({ size = 28, withText = true }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Netrix logo">
        <g fill="#09cce9">
          <rect x="3" y="21.9" width="3.5" height="18.1" rx="0.65" />
          <rect x="7.8" y="16.8" width="3.5" height="23.2" rx="0.65" />
          <rect x="12.6" y="11.4" width="3.5" height="28.6" rx="0.65" />
          <rect x="17.4" y="15" width="3.5" height="13" rx="0.65" />
          <rect x="22.2" y="19.3" width="3.5" height="13.2" rx="0.65" />
          <rect x="27" y="23.6" width="3.5" height="13" rx="0.65" />
          <rect x="31.8" y="17.6" width="3.5" height="22.4" rx="0.65" />
          <rect x="36.6" y="12.6" width="3.5" height="22.4" rx="0.65" />
          <rect x="41.4" y="8" width="3.5" height="22.2" rx="0.65" />
        </g>
      </svg>
      {withText && (
        <span className="leading-none">
          <span className="block text-[18px] font-bold tracking-[0.13em] text-ink">NETRIX</span>
          <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.07em] text-muted">Network observability</span>
        </span>
      )}
    </span>
  );
}
