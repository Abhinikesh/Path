import * as React from 'react';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'ds-card rounded-[var(--radius-lg)] border border-border-default bg-surface text-fg shadow-xs',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1 p-5 pb-3', className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('type-h3 text-fg', className)} {...props} />;
}

export function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('type-secondary', className)} {...props} />;
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('px-5 pb-5', className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex items-center gap-2 border-t border-border-subtle px-5 py-3.5', className)}
      {...props}
    />
  );
}

export interface PanelProps extends React.HTMLAttributes<HTMLElement> {
  side?: 'start' | 'end' | 'top' | 'none';
  subtle?: boolean;
}

/**
 * Workspace structural surface used for sidebars, top bars, and right inspector panels.
 */
export function Panel({ side = 'none', subtle = false, className, ...props }: PanelProps) {
  return (
    <aside
      className={cn(
        'ds-surface text-fg',
        subtle ? 'bg-subtle' : 'bg-surface',
        side === 'start' && 'border-e border-border-default',
        side === 'end' && 'border-s border-border-default',
        side === 'top' && 'border-b border-border-default',
        className,
      )}
      {...props}
    />
  );
}
