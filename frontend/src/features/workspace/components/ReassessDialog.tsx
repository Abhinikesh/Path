import * as React from 'react';
import { AlertTriangle, Check, Sparkles, X } from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldWrapper,
  Textarea,
} from '@/components/ui';
import {
  applyReassessmentProposal,
  startReassessment,
  updateReassessmentDecisions,
  type ChangeDecision,
  type ReassessmentProposalDetail,
} from '@/lib/api/m6Api';

export interface ReassessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string;
  roadmapId: string;
  onApplied: () => Promise<void>;
}

export function ReassessDialog({
  open,
  onOpenChange,
  accessToken,
  roadmapId,
  onApplied,
}: ReassessDialogProps) {
  const [instructions, setInstructions] = React.useState('');
  const [additionalContext, setAdditionalContext] = React.useState('');
  const [proposal, setProposal] = React.useState<ReassessmentProposalDetail | null>(null);
  const [confirmDestructive, setConfirmDestructive] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleStart(e: React.FormEvent) {
    e.preventDefault();
    if (!instructions.trim()) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await startReassessment(
        accessToken,
        roadmapId,
        instructions.trim(),
        additionalContext,
      );
      setProposal(res);
      setConfirmDestructive(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start reassessment.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDecision(changeId: string, decision: ChangeDecision) {
    if (!proposal) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await updateReassessmentDecisions(accessToken, roadmapId, proposal.id, {
        [changeId]: decision,
      });
      setProposal(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save decision.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApply() {
    if (!proposal) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await applyReassessmentProposal(accessToken, roadmapId, proposal.id, confirmDestructive);
      await onApplied();
      setProposal(null);
      setInstructions('');
      setAdditionalContext('');
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply approved changes.');
    } finally {
      setBusy(false);
    }
  }

  const accepted = proposal?.changes.filter((c) => c.decision === 'accepted') ?? [];
  const hasDestructiveAccepted = accepted.some((c) => c.destructive);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>AI Roadmap Reassessment</DialogTitle>
          <DialogDescription>
            Propose targeted updates while protecting completed tasks, notes, and locked edits.
            Nothing is applied without your explicit approval.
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

        {!proposal ? (
          <form onSubmit={handleStart} className="mt-4 flex flex-col gap-4">
            <FieldWrapper id="reassess-instructions" label="What changed?" required>
              <Textarea
                id="reassess-instructions"
                rows={4}
                placeholder="Example: Scope changed to focus on MVP first, or I missed 2 days and need the remaining schedule adjusted…"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                required
              />
            </FieldWrapper>
            <FieldWrapper id="reassess-context" label="New notes or requirements (optional)">
              <Textarea
                id="reassess-context"
                rows={3}
                placeholder="Paste updated requirements, syllabus changes, or constraints…"
                value={additionalContext}
                onChange={(e) => setAdditionalContext(e.target.value)}
              />
            </FieldWrapper>
            <DialogFooter>
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={busy}>
                <Sparkles className="size-4" aria-hidden="true" />
                <span>Generate proposal</span>
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="mt-4 flex max-h-[65dvh] flex-col gap-4 overflow-y-auto pe-1">
            <div className="rounded-[var(--radius-md)] border border-border-default bg-subtle p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="type-label text-fg">Proposal summary</p>
                <span className="font-mono type-meta">
                  {proposal.provider}
                  {proposal.fallback_used ? ' (fallback)' : ''}
                </span>
              </div>
              <p className="mt-1 type-secondary">{proposal.summary}</p>
            </div>

            {proposal.warnings.length > 0 ? (
              <div className="rounded-[var(--radius-md)] border border-warning-border bg-warning-bg p-3 text-[12px] text-warning-text">
                <ul className="list-disc space-y-1 ps-4">
                  {proposal.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5">
              {proposal.changes.map((chg) => (
                <div
                  key={chg.change_id}
                  className="rounded-[var(--radius-lg)] border border-border-default bg-surface p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={chg.destructive ? 'error' : 'brand'}>
                        {chg.change_type.replace('_', ' ')}
                      </Badge>
                      <span className="text-[13px] font-semibold text-fg">
                        {chg.entity_title || chg.entity_id || 'Roadmap'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant={chg.decision === 'accepted' ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleDecision(chg.change_id, 'accepted')}
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        Accept
                      </Button>
                      <Button
                        variant={chg.decision === 'rejected' ? 'destructiveSubtle' : 'ghost'}
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleDecision(chg.change_id, 'rejected')}
                      >
                        <X className="size-3.5" aria-hidden="true" />
                        Reject
                      </Button>
                    </div>
                  </div>
                  <p className="mt-1.5 type-caption">{chg.reason}</p>
                  {chg.conflict_warning ? (
                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-[12px] text-warning-text">
                      <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                      {chg.conflict_warning}
                    </p>
                  ) : null}
                  {chg.skipped_protected_fields.length > 0 ? (
                    <p className="mt-1 type-meta">
                      Protected fields preserved: {chg.skipped_protected_fields.join(', ')}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>

            {hasDestructiveAccepted ? (
              <label className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-error-border bg-error-bg px-3 py-2.5 text-[12px] text-error-text cursor-pointer">
                <Checkbox
                  checked={confirmDestructive}
                  onCheckedChange={(v) => setConfirmDestructive(Boolean(v))}
                />
                <span>I confirm permanently removing the accepted task(s)/milestone(s).</span>
              </label>
            ) : null}

            <DialogFooter>
              <Button variant="secondary" onClick={() => setProposal(null)}>
                Back
              </Button>
              <Button
                variant="primary"
                loading={busy}
                disabled={accepted.length === 0 || (hasDestructiveAccepted && !confirmDestructive)}
                onClick={() => void handleApply()}
              >
                Apply {accepted.length} accepted change{accepted.length === 1 ? '' : 's'}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
