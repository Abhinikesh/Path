import * as React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CategoryBadge,
  FieldWrapper,
  FileDropzone,
  Input,
  ProgressBar,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from '@/components/ui';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useAppShell } from '@/features/workspace/components/AppShell';
import {
  approveRoadmapDraft,
  streamRoadmapGeneration,
  updateRoadmap,
  uploadSourceDocument,
} from '@/lib/api/workspaceApi';
import {
  CATEGORY_LABELS,
  PLANNING_MODE_LABELS,
  type DraftGenerationResponse,
  type ExtractedDocumentResponse,
  type PlanningMode,
  type RoadmapCategory,
} from '@/types/roadmap';

type InputMode = 'text' | 'file';

export function NewRoadmapPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const { refreshRoadmaps } = useAppShell();

  const [inputMode, setInputMode] = React.useState<InputMode>('text');
  const [rawText, setRawText] = React.useState('');
  const [extractedDoc, setExtractedDoc] = React.useState<ExtractedDocumentResponse | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const [category, setCategory] = React.useState<RoadmapCategory | 'auto'>('auto');
  const [planningMode, setPlanningMode] = React.useState<PlanningMode | 'auto'>('auto');

  const [generating, setGenerating] = React.useState(false);
  const [stageMessage, setStageMessage] = React.useState<string>('');
  const [error, setError] = React.useState<string | null>(null);

  const [generated, setGenerated] = React.useState<DraftGenerationResponse | null>(null);
  const [draftTitle, setDraftTitle] = React.useState('');
  const [approving, setApproving] = React.useState(false);

  async function handleFilesSelected(files: FileList | null) {
    const file = files?.[0];
    if (!file || !session?.accessToken) {
      return;
    }
    setError(null);
    setUploading(true);
    setExtractedDoc(null);
    try {
      const doc = await uploadSourceDocument(session.accessToken, file);
      setExtractedDoc(doc);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract document.');
    } finally {
      setUploading(false);
    }
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    if (!session?.accessToken || generating) {
      return;
    }
    const textPayload = inputMode === 'file' ? extractedDoc?.raw_text : rawText.trim();
    if (!textPayload) {
      setError(
        inputMode === 'file'
          ? 'Upload a valid document first.'
          : 'Enter notes, goals, or requirements to generate a roadmap.',
      );
      return;
    }

    setError(null);
    setGenerating(true);
    setStageMessage('Starting roadmap generation pipeline…');

    try {
      const result = await streamRoadmapGeneration(
        session.accessToken,
        {
          raw_text: textPayload,
          source_filename: inputMode === 'file' ? (extractedDoc?.original_filename ?? null) : null,
          source_type: inputMode === 'file' ? (extractedDoc?.source_type ?? 'text') : 'text',
          source_segments: inputMode === 'file' ? (extractedDoc?.segments ?? null) : null,
          preferred_category: category === 'auto' ? null : category,
          preferred_planning_mode: planningMode === 'auto' ? null : planningMode,
        },
        (_stage, message) => setStageMessage(message),
      );
      setGenerated(result);
      setDraftTitle(result.draft.title);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Roadmap generation failed.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleApprove() {
    if (!generated?.roadmap_id || !session?.accessToken) {
      setError(
        'This draft was generated without database persistence configured. Configure DATABASE_URL on the backend to save and open roadmaps.',
      );
      return;
    }
    setApproving(true);
    setError(null);
    try {
      const trimmedTitle = draftTitle.trim();
      if (trimmedTitle && trimmedTitle !== generated.draft.title) {
        await updateRoadmap(session.accessToken, generated.roadmap_id, {
          title: trimmedTitle,
        });
      }
      await approveRoadmapDraft(session.accessToken, generated.roadmap_id);
      await refreshRoadmaps();
      navigate(`/app/roadmaps/${generated.roadmap_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve roadmap draft.');
    } finally {
      setApproving(false);
    }
  }

  return (
    <main className="flex-1 overflow-y-auto bg-canvas">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">
        <div>
          <Link
            to="/app"
            className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-fg-secondary hover:text-fg"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to My Roadmaps</span>
          </Link>
          <h1 className="type-h1 text-fg">Create a new roadmap</h1>
          <p className="mt-1 type-secondary">
            Paste notes, requirements, routines, or upload a document. You will review and approve
            the generated draft before it becomes active.
          </p>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-error-border bg-error-bg px-3.5 py-2.5 text-[13px] text-error-text"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        {!generated ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <CardTitle>Source input</CardTitle>
                  <CardDescription>
                    Processed securely through the M4 multi-provider pipeline (Gemini primary, Groq
                    fallback).
                  </CardDescription>
                </div>
                <div className="inline-flex rounded-[var(--radius-md)] border border-border-default bg-subtle p-0.5">
                  <button
                    type="button"
                    onClick={() => setInputMode('text')}
                    className={[
                      'inline-flex h-7 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[12px] font-medium cursor-pointer',
                      inputMode === 'text' ? 'bg-surface text-fg shadow-xs' : 'text-fg-secondary',
                    ].join(' ')}
                  >
                    <FileText className="size-3.5" aria-hidden="true" />
                    Paste text
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode('file')}
                    className={[
                      'inline-flex h-7 items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 text-[12px] font-medium cursor-pointer',
                      inputMode === 'file' ? 'bg-surface text-fg shadow-xs' : 'text-fg-secondary',
                    ].join(' ')}
                  >
                    <Upload className="size-3.5" aria-hidden="true" />
                    Upload file
                  </button>
                </div>
              </div>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleGenerate} className="flex flex-col gap-5">
                {inputMode === 'text' ? (
                  <FieldWrapper
                    id="roadmap-source-text"
                    label="Paste notes, syllabus, project brief, or routine"
                    required
                  >
                    <Textarea
                      id="roadmap-source-text"
                      rows={8}
                      placeholder="Example: Morning routine, academic syllabus chapters, travel itinerary, or SaaS project requirements…"
                      value={rawText}
                      onChange={(e) => setRawText(e.target.value)}
                      disabled={generating}
                    />
                  </FieldWrapper>
                ) : (
                  <div className="flex flex-col gap-3">
                    <FileDropzone
                      id="roadmap-source-file"
                      accept=".pdf,.docx,.txt,.md"
                      disabled={uploading || generating}
                      onFilesSelected={(files) => void handleFilesSelected(files)}
                    />
                    {uploading ? (
                      <p className="inline-flex items-center gap-2 type-secondary">
                        <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
                        Validating and extracting document…
                      </p>
                    ) : null}
                    {extractedDoc ? (
                      <div className="rounded-[var(--radius-md)] border border-success-border bg-success-bg px-3.5 py-2.5 text-[13px] text-success-text">
                        <div className="flex items-center gap-2 font-medium">
                          <CheckCircle2 className="size-4" aria-hidden="true" />
                          <span>
                            Extracted {extractedDoc.original_filename || 'document'} (
                            {extractedDoc.segment_count} segments
                            {extractedDoc.page_count ? `, ${extractedDoc.page_count} pages` : ''})
                          </span>
                        </div>
                        {extractedDoc.warnings.length > 0 ? (
                          <ul className="mt-1.5 list-disc ps-5 text-[12px] text-warning-text">
                            {extractedDoc.warnings.map((w) => (
                              <li key={w}>{w}</li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <FieldWrapper id="pref-category" label="Category">
                    <Select
                      value={category}
                      onValueChange={(v) => setCategory(v as RoadmapCategory | 'auto')}
                    >
                      <SelectTrigger id="pref-category">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto-detect</SelectItem>
                        {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                          <SelectItem key={key} value={key}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FieldWrapper>

                  <FieldWrapper id="pref-mode" label="Planning mode">
                    <Select
                      value={planningMode}
                      onValueChange={(v) => setPlanningMode(v as PlanningMode | 'auto')}
                    >
                      <SelectTrigger id="pref-mode">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto">Auto-select best mode</SelectItem>
                        {Object.entries(PLANNING_MODE_LABELS).map(([key, label]) => (
                          <SelectItem key={key} value={key}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FieldWrapper>
                </div>

                {generating ? (
                  <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-border-brand bg-selected px-3.5 py-2.5 text-[13px] text-fg-secondary">
                    <Loader2 className="size-4 animate-spin text-accent" aria-hidden="true" />
                    <span>{stageMessage}</span>
                  </div>
                ) : null}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button asChild variant="secondary">
                    <Link to="/app">Cancel</Link>
                  </Button>
                  <Button type="submit" variant="primary" loading={generating}>
                    <Sparkles className="size-4" aria-hidden="true" />
                    <span>Generate draft</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="warning">Draft — review required</Badge>
                  <CategoryBadge category={generated.draft.category} />
                  <Badge variant="neutral">
                    {PLANNING_MODE_LABELS[generated.draft.planning_mode]}
                  </Badge>
                </div>
                <span className="type-meta font-mono">
                  {generated.provider_used}
                  {generated.fallback_used ? ' (fallback)' : ''}
                </span>
              </div>
              <div className="mt-3">
                <FieldWrapper id="draft-title" label="Draft title">
                  <Input
                    id="draft-title"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                  />
                </FieldWrapper>
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-5">
              <ProgressBar
                value={generated.completeness.coverage_pct}
                label={`Source coverage (${generated.completeness.covered_segments}/${generated.completeness.total_segments} segments)`}
                showValue
                size="sm"
              />

              {generated.warnings.length > 0 ? (
                <div className="rounded-[var(--radius-md)] border border-warning-border bg-warning-bg px-3.5 py-3 text-[13px] text-warning-text">
                  <p className="font-semibold">Review warnings</p>
                  <ul className="mt-1 list-disc space-y-1 ps-5 text-[12px]">
                    {generated.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div>
                <h2 className="type-h3 text-fg">
                  Preview ({generated.draft.nodes.length} tasks, {generated.draft.phases.length}{' '}
                  phases)
                </h2>
                <ul className="mt-2.5 flex flex-col gap-1.5">
                  {generated.draft.nodes.slice(0, 12).map((node) => (
                    <li
                      key={node.temp_id}
                      className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border-default bg-subtle px-3 py-2 text-[13px]"
                    >
                      <span className="min-w-0 flex-1 truncate font-medium text-fg">
                        {node.title}
                      </span>
                      <span className="shrink-0 type-meta tabular-nums">
                        {node.estimated_minutes ? `${node.estimated_minutes}m` : node.node_type}
                      </span>
                    </li>
                  ))}
                  {generated.draft.nodes.length > 12 ? (
                    <li className="px-1 type-caption">
                      +{generated.draft.nodes.length - 12} more items included in this draft.
                    </li>
                  ) : null}
                </ul>
              </div>

              {generated.completeness.preserved_source_notes.length > 0 ? (
                <div className="rounded-[var(--radius-md)] border border-border-default bg-subtle p-3">
                  <p className="type-label text-fg">Preserved unmapped source notes</p>
                  <ul className="mt-1.5 space-y-1 type-caption">
                    {generated.completeness.preserved_source_notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-4">
                <Button variant="secondary" onClick={() => setGenerated(null)}>
                  Edit input & regenerate
                </Button>
                <Button variant="primary" loading={approving} onClick={handleApprove}>
                  Approve & open workspace
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
