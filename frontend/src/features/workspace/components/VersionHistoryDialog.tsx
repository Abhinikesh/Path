import * as React from 'react';
import { History, RotateCcw } from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui';
import { listRevisions, restoreRevision, type RevisionSummaryResponse } from '@/lib/api/m6Api';

export interface VersionHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string;
  roadmapId: string;
  onRestored: () => Promise<void>;
}

const REASON_LABELS: Record<RevisionSummaryResponse['reason'], string> = {
  initial: 'Initial',
  manual_edit: 'Manual edit',
  ai_reassess: 'AI reassessment',
  approve: 'Approved draft',
  restore: 'Restored snapshot',
};

export function VersionHistoryDialog({
  open,
  onOpenChange,
  accessToken,
  roadmapId,
  onRestored,
}: VersionHistoryDialogProps) {
  const [revisions, setRevisions] = React.useState<RevisionSummaryResponse[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [restoringRev, setRestoringRev] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const items = await listRevisions(accessToken, roadmapId);
        if (active) {
          setRevisions(items);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load version history.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [accessToken, open, roadmapId]);

  async function handleRestore(revNum: number) {
    setRestoringRev(revNum);
    setError(null);
    try {
      await restoreRevision(accessToken, roadmapId, revNum);
      await onRestored();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restore revision.');
    } finally {
      setRestoringRev(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="inline-flex items-center gap-2">
            <History className="size-4 text-accent" aria-hidden="true" />
            <span>Version history</span>
          </DialogTitle>
          <DialogDescription>
            Restoring a snapshot creates a new revision and never deletes current history.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-[var(--radius-md)] border border-error-border bg-error-bg px-3 py-2 text-[12px] text-error-text"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-4 max-h-80 overflow-y-auto">
          {loading ? (
            <p className="py-6 text-center type-secondary">Loading revisions…</p>
          ) : revisions.length === 0 ? (
            <p className="py-6 text-center type-secondary">No revision snapshots recorded yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {revisions.map((rev, idx) => (
                <li
                  key={rev.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-border-default px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[12px] font-semibold text-fg">
                        v{rev.revision_number}
                      </span>
                      <Badge variant={idx === 0 ? 'brand' : 'neutral'} size="sm">
                        {REASON_LABELS[rev.reason]}
                      </Badge>
                    </div>
                    <p className="mt-0.5 type-meta tabular-nums">
                      {new Date(rev.created_at).toLocaleString()}
                    </p>
                  </div>
                  {idx > 0 ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={restoringRev === rev.revision_number}
                      disabled={restoringRev !== null}
                      onClick={() => void handleRestore(rev.revision_number)}
                    >
                      <RotateCcw className="size-3.5" aria-hidden="true" />
                      <span>Restore</span>
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
