import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  [
    'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap',
    'rounded-[var(--radius-full)] border px-2.5 py-0.5',
    'text-[12px] font-medium leading-[1.35] tracking-[-0.005em]',
    '[&_svg]:size-3 [&_svg]:shrink-0',
  ],
  {
    variants: {
      variant: {
        neutral: 'border-border-default bg-subtle text-fg-secondary',
        brand: 'border-border-brand bg-accent-soft text-fg-brand-strong',
        success: 'border-success-border bg-success-bg text-success-text',
        warning: 'border-warning-border bg-warning-bg text-warning-text',
        error: 'border-error-border bg-error-bg text-error-text',
        info: 'border-info-border bg-info-bg text-info-text',
      },
      size: {
        sm: 'px-2 py-0.5 text-[11px]',
        md: 'px-2.5 py-0.5 text-[12px]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
      size: 'md',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, size, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, size }), className)} {...props} />;
}

export type RoadmapCategory =
  | 'learning'
  | 'daily_routine'
  | 'academic'
  | 'software_project'
  | 'business_plan'
  | 'fitness_wellness'
  | 'travel'
  | 'general';

const categoryStyles: Record<
  RoadmapCategory,
  { label: string; style: React.CSSProperties }
> = {
  learning: {
    label: 'Learning',
    style: {
      backgroundColor: 'var(--cat-learning-bg)',
      color: 'var(--cat-learning-fg)',
      borderColor: 'var(--cat-learning-border)',
    },
  },
  daily_routine: {
    label: 'Daily Routine',
    style: {
      backgroundColor: 'var(--cat-routine-bg)',
      color: 'var(--cat-routine-fg)',
      borderColor: 'var(--cat-routine-border)',
    },
  },
  academic: {
    label: 'Academic',
    style: {
      backgroundColor: 'var(--cat-academic-bg)',
      color: 'var(--cat-academic-fg)',
      borderColor: 'var(--cat-academic-border)',
    },
  },
  software_project: {
    label: 'Software Project',
    style: {
      backgroundColor: 'var(--cat-project-bg)',
      color: 'var(--cat-project-fg)',
      borderColor: 'var(--cat-project-border)',
    },
  },
  business_plan: {
    label: 'Business Plan',
    style: {
      backgroundColor: 'var(--cat-business-bg)',
      color: 'var(--cat-business-fg)',
      borderColor: 'var(--cat-business-border)',
    },
  },
  fitness_wellness: {
    label: 'Fitness',
    style: {
      backgroundColor: 'var(--cat-fitness-bg)',
      color: 'var(--cat-fitness-fg)',
      borderColor: 'var(--cat-fitness-border)',
    },
  },
  travel: {
    label: 'Travel',
    style: {
      backgroundColor: 'var(--cat-travel-bg)',
      color: 'var(--cat-travel-fg)',
      borderColor: 'var(--cat-travel-border)',
    },
  },
  general: {
    label: 'General',
    style: {
      backgroundColor: 'var(--cat-general-bg)',
      color: 'var(--cat-general-fg)',
      borderColor: 'var(--cat-general-border)',
    },
  },
};

export interface CategoryBadgeProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, 'style'> {
  category: RoadmapCategory;
  label?: string;
}

/**
 * Semantic category indicator for the 8 supported universal roadmap types.
 * Uses restrained, AA/AAA-verified tinted tokens from tokens.css.
 */
export function CategoryBadge({ category, label, className, ...props }: CategoryBadgeProps) {
  const config = categoryStyles[category];
  return (
    <span
      style={config.style}
      className={cn(
        'inline-flex shrink-0 items-center rounded-[var(--radius-full)] border px-2 py-0.5',
        'text-[11px] font-medium leading-[1.35] whitespace-nowrap',
        className,
      )}
      {...props}
    >
      {label ?? config.label}
    </span>
  );
}

export { badgeVariants };
