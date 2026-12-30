import { ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import { Button } from '@/components/ui';
import type { NextActionableResult } from '../utils/progress';
import { formatDuration } from '../utils/progress';

export interface NextUpCardProps {
  next: NextActionableResult;
  onOpenTask: (nodeId: string) => void;
}

/**
 * Compact dependency-aware "Next Up" strip highlighting the single highest-priority
 * unblocked task — or clearly explaining why no task is currently actionable.
 */
export function NextUpCard({ next, onOpenTask }: NextUpCardProps) {
  if (!next.task) {
    const isBlocked = next.blockedCount > 0;
    return (
      <div className="flex items-center gap-2.5 border-b border-border-default bg-subtle px-5 py-2 sm:px-6">
        {isBlocked ? (
          <Lock className="size-3.5 shrink-0 text-warning-icon" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-hidden="true" />
        )}
        <p className="min-w-0 flex-1 truncate type-caption text-fg-secondary">{next.reason}</p>
      </div>
    );
  }

  const duration = formatDuration(next.task.estimated_minutes);
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border-default bg-selected px-5 py-2 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <ArrowRight className="size-3" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <span className="text-[12px] text-fg-secondary">
            <span className="font-semibold text-fg-brand-strong">Next up:</span>{' '}
            <span className="font-medium text-fg">{next.task.title}</span>
          </span>
          {duration ? (
            <span className="ms-2 font-mono text-[11px] tabular-nums text-fg-muted">
              {duration}
            </span>
          ) : null}
        </div>
      </div>
      <Button variant="soft" size="sm" onClick={() => onOpenTask(next.task!.id)}>
        Open
      </Button>
    </div>
  );
}
