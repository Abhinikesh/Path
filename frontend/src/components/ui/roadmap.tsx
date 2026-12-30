import * as React from 'react';
import { Check, CircleDot, Flag, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

export type NodeCompletionStatus = 'todo' | 'in_progress' | 'completed' | 'skipped';

export interface CompletionCircleProps extends Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'onChange'
> {
  status: NodeCompletionStatus;
  size?: 'sm' | 'md';
  onToggle?: () => void;
  label?: string;
}

const circleSizeMap = {
  sm: 'size-4 [&_svg]:size-2.5',
  md: 'size-[18px] [&_svg]:size-3',
} as const;

/**
 * Semantic completion indicator pairing shape, icon, and color
 * so status is never conveyed through color alone.
 */
export const CompletionCircle = React.forwardRef<HTMLButtonElement, CompletionCircleProps>(
  ({ status, size = 'md', onToggle, label, className, ...props }, ref) => {
    const statusLabel =
      label ??
      (status === 'completed'
        ? 'Completed'
        : status === 'in_progress'
          ? 'In progress'
          : status === 'skipped'
            ? 'Skipped'
            : 'Not started');

    return (
      <button
        ref={ref}
        type="button"
        onClick={onToggle}
        aria-pressed={status === 'completed'}
        aria-label={statusLabel}
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-full border cursor-pointer',
          'transition-[background-color,border-color,color,scale] duration-[var(--duration-fast)]',
          'press-scale disabled:cursor-not-allowed disabled:opacity-50',
          circleSizeMap[size],
          status === 'completed' &&
            'border-success bg-success text-white hover:not-disabled:border-success-solid hover:not-disabled:bg-success-solid',
          status === 'in_progress' && 'border-accent bg-accent-soft text-accent',
          status === 'skipped' && 'border-border-control bg-muted text-fg-secondary',
          status === 'todo' &&
            'border-border-control bg-surface text-transparent hover:not-disabled:border-accent',
          className,
        )}
        {...props}
      >
        {status === 'completed' ? <Check className="stroke-[3]" aria-hidden="true" /> : null}
        {status === 'in_progress' ? (
          <CircleDot className="stroke-[2.5]" aria-hidden="true" />
        ) : null}
        {status === 'skipped' ? <Minus className="stroke-[2.75]" aria-hidden="true" /> : null}
      </button>
    );
  },
);
CompletionCircle.displayName = 'CompletionCircle';

export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  label?: string;
  showValue?: boolean;
  tone?: 'brand' | 'success';
  size?: 'sm' | 'md';
}

export function ProgressBar({
  value,
  max = 100,
  label,
  showValue = false,
  tone = 'brand',
  size = 'md',
  className,
  ...props
}: ProgressBarProps) {
  const safeMax = max <= 0 ? 100 : max;
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));

  return (
    <div className={cn('flex w-full flex-col gap-1.5', className)} {...props}>
      {label || showValue ? (
        <div className="flex items-center justify-between gap-2">
          {label ? (
            <span className="type-caption font-medium text-fg-secondary">{label}</span>
          ) : (
            <span />
          )}
          {showValue ? (
            <span className="type-caption tabular-nums font-medium text-fg">{pct}%</span>
          ) : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? 'Progress'}
        className={cn(
          'w-full overflow-hidden rounded-full bg-muted',
          size === 'sm' ? 'h-1.5' : 'h-2',
        )}
      >
        <div
          style={{ width: `${pct}%` }}
          className={cn(
            'h-full rounded-full transition-[width] duration-[var(--duration-slow)] ease-[var(--ease-out)]',
            tone === 'success' || pct === 100 ? 'bg-success' : 'bg-accent',
          )}
        />
      </div>
    </div>
  );
}

export interface ProgressRingProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  className?: string;
}

export function ProgressRing({
  value,
  size = 40,
  strokeWidth = 3.5,
  label = 'Progress',
  className,
}: ProgressRingProps) {
  const pct = Math.min(100, Math.max(0, Math.round(value)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg-muted)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={pct === 100 ? 'var(--status-success)' : 'var(--accent-primary)'}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-[var(--duration-slow)] ease-[var(--ease-out)]"
        />
      </svg>
      <span className="tabular-nums text-[10px] font-semibold text-fg">{pct}%</span>
    </div>
  );
}

export interface MilestoneIndicatorProps {
  label?: string;
  completed?: boolean;
  className?: string;
}

export function MilestoneIndicator({
  label = 'Milestone',
  completed = false,
  className,
}: MilestoneIndicatorProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-sm)] border px-1.5 py-0.5',
        'text-[11px] font-medium leading-[1.3]',
        completed
          ? 'border-success-border bg-success-bg text-success-text'
          : 'border-border-brand bg-accent-soft text-fg-brand-strong',
        className,
      )}
    >
      <Flag className="size-3 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export interface TaskRowProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  status: NodeCompletionStatus;
  selected?: boolean;
  meta?: React.ReactNode;
  badge?: React.ReactNode;
  onToggleStatus?: () => void;
  onSelect?: () => void;
}

/**
 * Accessible task list row for List view and subtasks inside the Right Details Panel.
 */
export function TaskRow({
  title,
  status,
  selected = false,
  meta,
  badge,
  onToggleStatus,
  onSelect,
  className,
  ...props
}: TaskRowProps) {
  return (
    <div
      className={cn(
        'group flex items-center gap-3 rounded-[var(--radius-md)] border px-3 py-2.5',
        'transition-[background-color,border-color] duration-[var(--duration-fast)]',
        selected
          ? 'border-border-brand bg-selected'
          : 'border-transparent bg-surface hover:border-border-default hover:bg-subtle',
        className,
      )}
      {...props}
    >
      <CompletionCircle
        status={status}
        size="sm"
        onToggle={onToggleStatus}
        label={`Toggle ${title}`}
      />
      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-2 text-start cursor-pointer"
      >
        <span
          className={cn(
            'min-w-0 flex-1 truncate text-[13px] font-medium',
            status === 'completed' || status === 'skipped'
              ? 'text-fg-muted line-through'
              : 'text-fg',
          )}
        >
          {title}
        </span>
        {badge}
        {meta ? <span className="shrink-0 type-meta tabular-nums">{meta}</span> : null}
      </button>
    </div>
  );
}

export interface RoadmapNodeCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  status: NodeCompletionStatus;
  selected?: boolean;
  milestone?: boolean;
  footer?: React.ReactNode;
  onToggleStatus?: () => void;
}

/**
 * Visual card shell for roadmap nodes (used directly inside future @xyflow/react custom nodes).
 */
export function RoadmapNodeCard({
  title,
  subtitle,
  status,
  selected = false,
  milestone = false,
  footer,
  onToggleStatus,
  className,
  ...props
}: RoadmapNodeCardProps) {
  return (
    <div
      className={cn(
        'ds-node flex w-[236px] flex-col gap-2 rounded-[var(--radius-lg)] bg-surface p-3.5',
        'transition-[box-shadow,border-color] duration-[var(--duration-fast)] ease-[var(--ease-standard)]',
        selected
          ? 'shadow-[var(--node-shadow-selected)]'
          : 'shadow-[var(--node-shadow)] hover:shadow-[var(--node-shadow-hover)]',
        milestone && 'border-s-[3px] border-s-accent',
        className,
      )}
      {...props}
    >
      <div className="flex items-start gap-2.5">
        <CompletionCircle status={status} size="sm" onToggle={onToggleStatus} className="mt-0.5" />
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              'text-[13px] font-semibold leading-[1.35]',
              status === 'completed' ? 'text-fg-secondary line-through' : 'text-fg',
            )}
          >
            {title}
          </div>
          {subtitle ? <p className="mt-0.5 line-clamp-2 type-caption">{subtitle}</p> : null}
        </div>
      </div>
      {footer ? (
        <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-2">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

export interface DependencyConnectorProps {
  variant?: 'default' | 'prerequisite' | 'completed';
  orientation?: 'horizontal' | 'vertical';
  length?: number;
  className?: string;
}

/**
 * Minimal static connector token matching future @xyflow/react edge styling.
 */
export function DependencyConnector({
  variant = 'default',
  orientation = 'horizontal',
  length = 32,
  className,
}: DependencyConnectorProps) {
  const strokeColor =
    variant === 'prerequisite'
      ? 'var(--edge-prerequisite)'
      : variant === 'completed'
        ? 'var(--edge-completed)'
        : 'var(--edge-default)';

  const isHorizontal = orientation === 'horizontal';
  const width = isHorizontal ? length : 12;
  const height = isHorizontal ? 12 : length;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      {isHorizontal ? (
        <>
          <line
            x1="0"
            y1="6"
            x2={length - 5}
            y2="6"
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeDasharray={variant === 'default' ? '3 3' : undefined}
          />
          <path
            d={`M ${length - 6} 2.5 L ${length - 1} 6 L ${length - 6} 9.5`}
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          <line
            x1="6"
            y1="0"
            x2="6"
            y2={length - 5}
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeDasharray={variant === 'default' ? '3 3' : undefined}
          />
          <path
            d={`M 2.5 ${length - 6} L 6 ${length - 1} L 9.5 ${length - 6}`}
            stroke={strokeColor}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}
