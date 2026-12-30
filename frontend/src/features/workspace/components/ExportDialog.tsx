import * as React from 'react';
import { Download, FileCode2, FileSpreadsheet, FileText, FileType2 } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui';
import { downloadRoadmapExport, type ExportFormat } from '@/lib/api/m6Api';

export interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accessToken: string;
  roadmapId: string;
  roadmapTitle: string;
}

const FORMATS: Array<{
  format: ExportFormat;
  label: string;
  description: string;
  icon: typeof FileText;
}> = [
  {
    format: 'pdf',
    label: 'PDF Document',
    description: 'Print-ready summary with phases, progress, durations, and page numbers.',
    icon: FileType2,
  },
  {
    format: 'markdown',
    label: 'Markdown (.md)',
    description: 'Readable checklist format for GitHub, Notion, or Obsidian.',
    icon: FileText,
  },
  {
    format: 'csv',
    label: 'CSV Spreadsheet',
    description: 'Formula-safe tabular export of tasks, dependencies, and status.',
    icon: FileSpreadsheet,
  },
  {
    format: 'json',
    label: 'Structured JSON',
    description: 'Complete portable schema-valid roadmap export.',
    icon: FileCode2,
  },
];

export function ExportDialog({
  open,
  onOpenChange,
  accessToken,
  roadmapId,
  roadmapTitle,
}: ExportDialogProps) {
  const [downloading, setDownloading] = React.useState<ExportFormat | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleExport(format: ExportFormat) {
    setDownloading(format);
    setError(null);
    try {
      await downloadRoadmapExport(accessToken, roadmapId, format, roadmapTitle);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export roadmap.');
    } finally {
      setDownloading(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export roadmap</DialogTitle>
          <DialogDescription>Download “{roadmapTitle}” in your preferred format.</DialogDescription>
        </DialogHeader>

        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-[var(--radius-md)] border border-error-border bg-error-bg px-3 py-2 text-[12px] text-error-text"
          >
            {error}
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-2.5">
          {FORMATS.map(({ format, label, description, icon: Icon }) => (
            <div
              key={format}
              className="flex items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-border-default bg-surface p-3.5"
            >
              <div className="flex min-w-0 items-start gap-3">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-accent-soft text-accent">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="type-label text-fg">{label}</p>
                  <p className="type-caption">{description}</p>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                loading={downloading === format}
                disabled={Boolean(downloading)}
                onClick={() => void handleExport(format)}
              >
                <Download className="size-3.5" aria-hidden="true" />
                <span>Download</span>
              </Button>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
