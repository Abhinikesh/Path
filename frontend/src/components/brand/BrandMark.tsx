import { brand } from '@/config/brand';
import { cn } from '@/lib/utils';

export interface BrandMarkProps {
  /** Compact icon-only mark for collapsed sidebars or favicons. */
  showWordmark?: boolean;
  /** Visual polarity matching the surrounding surface. */
  tone?: 'dark' | 'light';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const iconSizeMap = {
  sm: 'size-6',
  md: 'size-7',
  lg: 'size-9',
} as const;

const wordmarkSizeMap = {
  sm: 'text-[14px]',
  md: 'text-[15px]',
  lg: 'text-[18px]',
} as const;

/**
 * Configurable product logo mark & wordmark.
 * Renders a minimal branching-path glyph representing inputs resolving into a structured roadmap.
 */
export function BrandMark({
  showWordmark = true,
  tone = 'dark',
  size = 'md',
  className,
}: BrandMarkProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-[var(--radius-md)]',
          tone === 'light'
            ? 'bg-white/14 text-white ring-1 ring-white/20'
            : 'bg-accent text-white shadow-xs',
          iconSizeMap[size],
        )}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-[62%]"
        >
          <circle cx="5.5" cy="18" r="2" fill="currentColor" stroke="none" />
          <circle cx="12" cy="11.5" r="2" fill="currentColor" stroke="none" />
          <circle cx="18.5" cy="6" r="2" fill="currentColor" stroke="none" />
          <circle cx="18.5" cy="16" r="1.75" fill="currentColor" stroke="none" opacity="0.6" />
          <path d="M7.1 16.4 10.4 13.1" />
          <path d="M13.6 10.1 16.9 7.3" />
          <path d="M13.8 12.7 16.9 14.9" opacity="0.65" />
        </svg>
      </span>
      {showWordmark ? (
        <span
          className={cn(
            'font-semibold tracking-[-0.02em] leading-none',
            tone === 'light' ? 'text-white' : 'text-fg',
            wordmarkSizeMap[size],
          )}
        >
          {brand.name}
        </span>
      ) : null}
    </span>
  );
}
