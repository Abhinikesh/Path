import * as React from 'react';
import { Check, Copy, Link2, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  FieldWrapper,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import {
  createShareLink,
  listShares,
  revokeShareLink,
  type ShareLinkResponse,
} from '@/lib/api/m6Api';

export interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string;
  roadmapId: string;
  roadmapTitle: string;
}

export function ShareDialog({
  open,
  onOpenChange,
  accessToken,
  roadmapId,
  roadmapTitle,
}: ShareDialogProps) {
  const [shares, setShares] = React.useState<ShareLinkResponse[]>([]);
  const [expiry, setExpiry] = React.useState<string>('30');
  const [createdUrl, setCreatedUrl] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const items = await listShares(accessToken, roadmapId);
        if (active) {
          setShares(items);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load sharing settings.');
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [accessToken, open, roadmapId]);

  async function handleCreate() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const days = expiry === 'never' ? null : Number.parseInt(expiry, 10);
      const created = await createShareLink(accessToken, roadmapId, days);
      const url = `${window.location.origin}/shared/${created.share_token}`;
      setCreatedUrl(url);
      setShares((prev) => [created, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create share link.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(shareId: string) {
    setBusy(true);
    setError(null);
    try {
      const updated = await revokeShareLink(accessToken, roadmapId, shareId);
      setShares((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setCreatedUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke share link.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    if (!createdUrl) {
      return;
    }
    await navigator.clipboard.writeText(createdUrl);
    setCopied(true);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share roadmap</DialogTitle>
          <DialogDescription>
            Create a read-only link for “{roadmapTitle}”. Private notes, owner email, and source
            documents are never shared.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 flex flex-col gap-4">
          {error ? (
            <p
              role="alert"
              className="rounded-[var(--radius-md)] border border-error-border bg-error-bg px-3 py-2 text-[12px] text-error-text"
            >
              {error}
            </p>
          ) : null}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <FieldWrapper id="share-expiry" label="Expiration" className="flex-1">
              <Select value={expiry} onValueChange={setExpiry}>
                <SelectTrigger id="share-expiry">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">7 days</SelectItem>
                  <SelectItem value="30">30 days</SelectItem>
                  <SelectItem value="90">90 days</SelectItem>
                  <SelectItem value="never">No expiration</SelectItem>
                </SelectContent>
              </Select>
            </FieldWrapper>
            <Button variant="primary" loading={busy} onClick={() => void handleCreate()}>
              <Link2 className="size-4" aria-hidden="true" />
              <span>Generate link</span>
            </Button>
          </div>

          {createdUrl ? (
            <div className="rounded-[var(--radius-md)] border border-success-border bg-success-bg p-3">
              <p className="mb-1.5 text-[12px] font-medium text-success-text">
                Copy this link now — only its secure hash is stored.
              </p>
              <div className="flex items-center gap-2">
                <Input readOnly value={createdUrl} className="font-mono text-[12px]" />
                <Button
                  variant="secondary"
                  size="icon"
                  onClick={() => void handleCopy()}
                  aria-label="Copy share link"
                >
                  {copied ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
                </Button>
              </div>
            </div>
          ) : null}

          <div className="border-t border-border-subtle pt-3">
            <p className="type-meta uppercase">Existing links ({shares.length})</p>
            {shares.length === 0 ? (
              <p className="mt-1.5 type-caption">No share links created yet.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-2">
                {shares.map((s) => {
                  const isRevoked = Boolean(s.revoked_at);
                  const isExpired = Boolean(s.expires_at && new Date(s.expires_at) <= new Date());
                  return (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border-default px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={isRevoked ? 'error' : isExpired ? 'warning' : 'success'}>
                          {isRevoked ? 'Revoked' : isExpired ? 'Expired' : 'Active'}
                        </Badge>
                        <span className="type-meta">
                          {s.expires_at
                            ? `Expires ${new Date(s.expires_at).toLocaleDateString()}`
                            : 'No expiry'}
                        </span>
                      </div>
                      {!isRevoked ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleRevoke(s.id)}
                          className="text-error-text hover:bg-error-bg"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          <span>Revoke</span>
                        </Button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
