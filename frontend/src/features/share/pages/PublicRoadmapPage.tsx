import * as React from 'react';
import { Calendar, Clock, Loader2, Repeat } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { BrandMark } from '@/components/brand/BrandMark';
import {
  Badge,
  Button,
  CategoryBadge,
  CompletionCircle,
  MilestoneIndicator,
  ProgressBar,
} from '@/components/ui';
import { fetchPublicRoadmap, type PublicRoadmapView } from '@/lib/api/m6Api';
import { PLANNING_MODE_LABELS } from '@/types/roadmap';
import { formatDuration } from '@/features/workspace/utils/progress';

/**
 * Account-free, strictly read-only public roadmap viewer.
 * Never displays owner email, private notes, source documents, or AI provider metadata.
 */
export function PublicRoadmapPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = React.useState<PublicRoadmapView | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!token) {
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const result = await fetchPublicRoadmap(token);
        if (active) {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'This shared roadmap link is invalid, expired, or revoked.',
          );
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
  }, [token]);

  return (
    <div className="min-h-dvh bg-subtle">
      <header className="flex h-[var(--layout-topbar-h)] items-center justify-between border-b border-border-default bg-surface px-5 sm:px-8">
        <BrandMark size="sm" />
        <div className="flex items-center gap-3">
          <Badge variant="neutral">Read-only view</Badge>
          <Button asChild variant="secondary" size="sm">
            <Link to="/sign-in">Sign in</Link>
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20">
            <Loader2 className="size-5 animate-spin text-accent" aria-hidden="true" />
            <p className="type-secondary">Loading shared roadmap…</p>
          </div>
        ) : error || !data ? (
          <div className="rounded-[var(--radius-xl)] border border-border-default bg-surface p-8 text-center shadow-xs">
            <h1 className="type-h2 text-fg">Link unavailable</h1>
            <p className="mt-2 type-secondary">
              {error ?? 'This shared roadmap link is invalid, expired, or revoked.'}
            </p>
            <Button asChild variant="primary" className="mt-5">
              <Link to="/sign-in">Go to homepage</Link>
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <section className="rounded-[var(--radius-xl)] border border-border-default bg-surface p-6 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <CategoryBadge category={data.category} />
                <Badge variant="neutral">{PLANNING_MODE_LABELS[data.planning_mode]}</Badge>
              </div>
              <h1 className="mt-3 type-h1 text-fg">{data.title}</h1>
              {data.description ? (
                <p className="mt-2 type-body text-fg-secondary">{data.description}</p>
              ) : null}
              <div className="mt-5 max-w-sm">
                <ProgressBar
                  value={data.progress.progress_pct}
                  label={`${data.progress.completed_nodes}/${data.progress.total_nodes} tasks completed`}
                  showValue
                />
              </div>
            </section>

            {data.phases.map((phase) => {
              const items = data.nodes.filter((n) => n.phase_id === phase.id && !n.parent_id);
              if (items.length === 0) {
                return null;
              }
              return (
                <section
                  key={phase.id}
                  className="overflow-hidden rounded-[var(--radius-lg)] border border-border-default bg-surface"
                >
                  <div className="border-b border-border-default bg-subtle px-5 py-3">
                    <h2 className="type-h3 text-fg">{phase.title}</h2>
                    {phase.description ? (
                      <p className="mt-0.5 type-caption">{phase.description}</p>
                    ) : null}
                  </div>
                  <div className="divide-y divide-border-subtle">
                    {items.map((node) => {
                      const subtasks = data.nodes.filter((n) => n.parent_id === node.id);
                      const dur = formatDuration(node.estimated_minutes);
                      return (
                        <div key={node.id} className="px-5 py-3.5">
                          <div className="flex items-start gap-3">
                            <CompletionCircle
                              status={node.status}
                              size="sm"
                              disabled
                              aria-hidden="true"
                              className="mt-0.5 cursor-default disabled:opacity-100"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] font-semibold text-fg">
                                  {node.title}
                                </span>
                                {node.node_type === 'milestone' ? (
                                  <MilestoneIndicator completed={node.status === 'completed'} />
                                ) : null}
                              </div>
                              {node.description ? (
                                <p className="mt-0.5 type-caption">{node.description}</p>
                              ) : null}
                              <div className="mt-1.5 flex flex-wrap items-center gap-2 type-meta">
                                {dur ? <span>{dur}</span> : null}
                                {node.difficulty ? (
                                  <span className="capitalize">· {node.difficulty}</span>
                                ) : null}
                                {node.day_offset !== null && node.day_offset !== undefined ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Calendar className="size-3" aria-hidden="true" />
                                    Day {node.day_offset + 1}
                                  </span>
                                ) : null}
                                {node.time_of_day ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Clock className="size-3" aria-hidden="true" />
                                    {node.time_of_day}
                                  </span>
                                ) : null}
                                {node.recurrence_rule ? (
                                  <span className="inline-flex items-center gap-1 text-fg-brand">
                                    <Repeat className="size-3" aria-hidden="true" />
                                    {node.recurrence_rule}
                                  </span>
                                ) : null}
                              </div>
                              {subtasks.length > 0 ? (
                                <ul className="mt-2.5 space-y-1.5 border-s border-border-default ps-3">
                                  {subtasks.map((sub) => (
                                    <li
                                      key={sub.id}
                                      className="flex items-center gap-2 type-caption"
                                    >
                                      <CompletionCircle
                                        status={sub.status}
                                        size="sm"
                                        disabled
                                        aria-hidden="true"
                                        className="cursor-default disabled:opacity-100"
                                      />
                                      <span className="text-fg-secondary">{sub.title}</span>
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
