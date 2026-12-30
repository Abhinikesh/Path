import { ArrowRight, GitBranch, List, Map } from 'lucide-react';
import {
  CategoryBadge,
  CompletionCircle,
  DependencyConnector,
  MilestoneIndicator,
  ProgressBar,
} from '@/components/ui';

/**
 * Custom-built miniature preview of the roadmap workspace.
 * Uses existing design-system primitives so the landing page reflects the real product.
 */
export function RoadmapPreview() {
  return (
    <div
      className="rounded-[var(--radius-xl)] border border-white/14 bg-white/6 p-2 shadow-lg"
      aria-label="Preview of a structured roadmap workspace"
    >
      <div className="overflow-hidden rounded-[var(--radius-lg)] bg-surface text-fg shadow-md">
        {/* Compact workspace header bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-default px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-[13px] font-semibold tracking-[-0.01em] text-fg">
                Launch Side Project
              </span>
              <CategoryBadge category="software_project" label="Project" />
            </div>
            <p className="mt-0.5 type-meta">4 milestones · 2 completed · ~6h remaining</p>
          </div>
          <div
            className="hidden items-center gap-0.5 rounded-[var(--radius-md)] border border-border-default bg-subtle p-0.5 sm:inline-flex"
            aria-hidden="true"
          >
            <span className="inline-flex h-6 items-center gap-1 rounded-[var(--radius-sm)] bg-surface px-2 text-[11px] font-medium text-fg shadow-xs">
              <GitBranch className="size-3 text-accent" />
              Flow
            </span>
            <span className="inline-flex h-6 items-center gap-1 px-2 text-[11px] font-medium text-fg-muted">
              <Map className="size-3" />
              Timeline
            </span>
            <span className="inline-flex h-6 items-center gap-1 px-2 text-[11px] font-medium text-fg-muted">
              <List className="size-3" />
              List
            </span>
          </div>
        </div>

        {/* Progress summary */}
        <div className="border-b border-border-subtle bg-subtle px-4 py-2.5">
          <ProgressBar value={50} label="Overall progress" showValue size="sm" />
        </div>

        {/* Connected roadmap nodes on dot-grid canvas */}
        <div className="canvas-dot-grid px-4 py-4">
          <div className="flex flex-col gap-1.5">
            {/* Row 1: Completed sequence */}
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
              <PreviewNode title="Define core scope" meta="Completed · 45m" status="completed" />
              <DependencyConnector
                variant="completed"
                orientation="horizontal"
                length={24}
                className="hidden sm:block"
              />
              <PreviewNode
                title="Plan architecture & data"
                meta="Completed · 1h 30m"
                status="completed"
              />
            </div>

            {/* Vertical connector linking phase 1 -> active milestone */}
            <div className="hidden justify-center py-0.5 sm:flex" aria-hidden="true">
              <DependencyConnector variant="prerequisite" orientation="vertical" length={20} />
            </div>

            {/* Row 2: Active milestone -> upcoming */}
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
              <PreviewNode
                title="Build working prototype"
                meta="In progress · 3h"
                status="in_progress"
                milestone
              />
              <DependencyConnector
                variant="prerequisite"
                orientation="horizontal"
                length={24}
                className="hidden sm:block"
              />
              <PreviewNode
                title="Test with first users"
                meta="Prerequisite: prototype"
                status="todo"
              />
            </div>
          </div>
        </div>

        {/* Compact next-step bar */}
        <div className="flex items-center justify-between gap-3 border-t border-border-default bg-surface px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
              <ArrowRight className="size-3" aria-hidden="true" />
            </span>
            <span className="truncate text-[12px] text-fg-secondary">
              <span className="font-semibold text-fg">Next step:</span> Finish interactive workflow
              screen
            </span>
          </div>
          <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-fg-muted">
            ~45m
          </span>
        </div>
      </div>
    </div>
  );
}

interface PreviewNodeProps {
  title: string;
  meta: string;
  status: 'todo' | 'in_progress' | 'completed';
  milestone?: boolean;
}

function PreviewNode({ title, meta, status, milestone = false }: PreviewNodeProps) {
  return (
    <div
      className={[
        'flex flex-col gap-2 rounded-[var(--radius-lg)] bg-surface p-3',
        status === 'in_progress'
          ? 'shadow-[var(--node-shadow-selected)]'
          : 'shadow-[var(--node-shadow)]',
        milestone ? 'border-s-[3px] border-s-accent' : '',
      ].join(' ')}
    >
      <div className="flex items-start gap-2.5">
        <CompletionCircle
          status={status}
          size="sm"
          disabled
          aria-hidden="true"
          className="mt-0.5 cursor-default disabled:opacity-100"
        />
        <div className="min-w-0 flex-1">
          <p
            className={[
              'truncate text-[12px] font-semibold leading-[1.35]',
              status === 'completed' ? 'text-fg-secondary line-through' : 'text-fg',
            ].join(' ')}
          >
            {title}
          </p>
          <p className="mt-0.5 truncate type-meta tabular-nums">{meta}</p>
        </div>
      </div>
      {milestone ? (
        <div className="flex items-center border-t border-border-subtle pt-1.5">
          <MilestoneIndicator label="Milestone" />
        </div>
      ) : null}
    </div>
  );
}
