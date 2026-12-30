import * as React from 'react';
import { Calendar, Clock, Lock, Plus, Repeat } from 'lucide-react';
import { Badge, Button, CompletionCircle, MilestoneIndicator, ProgressBar } from '@/components/ui';
import type { PlanningMode, RoadmapEdge, RoadmapNode, RoadmapPhase } from '@/types/roadmap';
import { formatDuration, getIncompletePrerequisiteIds } from '../../utils/progress';
import { cn } from '@/lib/utils';

export interface RoadmapTimelineProps {
  nodes: RoadmapNode[];
  edges: RoadmapEdge[];
  phases: RoadmapPhase[];
  planningMode: PlanningMode;
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onToggleStatus: (node: RoadmapNode) => void;
  onAddTask: () => void;
}

export function RoadmapTimeline({
  nodes,
  edges,
  phases,
  planningMode,
  selectedNodeId,
  onSelectNode,
  onToggleStatus,
  onAddTask,
}: RoadmapTimelineProps) {
  const nodesById = React.useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const groups = React.useMemo(() => {
    const sortedPhases = phases.slice().sort((a, b) => a.sort_order - b.sort_order);
    const phaseIds = new Set(sortedPhases.map((p) => p.id));

    const sortNodes = (list: RoadmapNode[]) =>
      list.slice().sort((a, b) => {
        const dayA = a.day_offset ?? 99999;
        const dayB = b.day_offset ?? 99999;
        if (dayA !== dayB) {
          return dayA - dayB;
        }
        const timeA = a.time_of_day ?? '99:99';
        const timeB = b.time_of_day ?? '99:99';
        if (timeA !== timeB) {
          return timeA.localeCompare(timeB);
        }
        return a.sort_order - b.sort_order;
      });

    const phaseGroups = sortedPhases.map((phase) => ({
      id: phase.id,
      title: phase.title,
      description: phase.description,
      nodes: sortNodes(nodes.filter((n) => n.phase_id === phase.id && !n.parent_node_id)),
    }));

    const ungrouped = sortNodes(
      nodes.filter((n) => (!n.phase_id || !phaseIds.has(n.phase_id)) && !n.parent_node_id),
    );
    if (ungrouped.length > 0) {
      phaseGroups.push({
        id: '__ungrouped__',
        title: sortedPhases.length > 0 ? 'Unassigned items' : 'Timeline',
        description: null,
        nodes: ungrouped,
      });
    }
    return phaseGroups.filter((g) => g.nodes.length > 0);
  }, [nodes, phases]);

  if (nodes.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <p className="type-h3 text-fg">No timeline items yet</p>
        <p className="max-w-sm type-secondary">
          Add tasks with optional day offsets, times, or recurrence rules to plan your schedule.
        </p>
        <Button variant="primary" size="sm" onClick={onAddTask}>
          <Plus className="size-4" aria-hidden="true" />
          <span>Add task</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-canvas px-5 py-6 sm:px-8">
      <div className="mx-auto flex max-w-3xl flex-col gap-8">
        {planningMode === 'recurring_cadence' ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-border-brand bg-selected px-3.5 py-2.5 text-[13px] text-fg-secondary">
            <Repeat className="size-4 shrink-0 text-accent" aria-hidden="true" />
            <span>
              Recurring routine — items display cadence and time blocks rather than one-off project
              dates.
            </span>
          </div>
        ) : null}

        {groups.map((group) => {
          const completed = group.nodes.filter((n) => n.status === 'completed').length;
          const pct =
            group.nodes.length > 0 ? Math.round((completed / group.nodes.length) * 100) : 0;

          return (
            <section key={group.id} aria-label={group.title} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border-default pb-2.5">
                <div>
                  <h2 className="type-h3 text-fg">{group.title}</h2>
                  {group.description ? (
                    <p className="mt-0.5 type-caption">{group.description}</p>
                  ) : null}
                </div>
                <div className="w-36">
                  <ProgressBar
                    value={pct}
                    label={`${completed}/${group.nodes.length}`}
                    showValue
                    size="sm"
                  />
                </div>
              </div>

              <ol className="relative flex flex-col gap-2.5 border-s border-border-default ps-5">
                {group.nodes.map((node) => {
                  const isSelected = selectedNodeId === node.id;
                  const missingPrereqs = getIncompletePrerequisiteIds(node.id, nodesById, edges);
                  const isBlocked = missingPrereqs.length > 0 && node.status !== 'completed';
                  const duration = formatDuration(node.estimated_minutes);
                  const hasSchedule =
                    (node.day_offset !== null && node.day_offset !== undefined) ||
                    Boolean(node.time_of_day) ||
                    Boolean(node.recurrence_rule);

                  return (
                    <li key={node.id} className="relative">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute -start-[25px] top-4 size-2.5 rounded-full border-2 bg-surface',
                          node.status === 'completed'
                            ? 'border-success bg-success'
                            : node.node_type === 'milestone'
                              ? 'border-accent bg-accent-soft'
                              : 'border-border-control',
                        )}
                      />
                      <div
                        onClick={() => onSelectNode(node.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectNode(node.id);
                          }
                        }}
                        className={cn(
                          'flex flex-col gap-2 rounded-[var(--radius-lg)] border p-3.5 cursor-pointer transition-colors',
                          isSelected
                            ? 'border-accent bg-selected shadow-xs'
                            : 'border-border-default bg-surface hover:border-border-strong',
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleStatus(node);
                            }}
                          >
                            <CompletionCircle
                              status={node.status}
                              size="sm"
                              label={`Toggle ${node.title}`}
                              className="mt-0.5"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  'text-[13px] font-semibold',
                                  node.status === 'completed'
                                    ? 'text-fg-muted line-through'
                                    : 'text-fg',
                                )}
                              >
                                {node.title}
                              </span>
                              {node.node_type === 'milestone' ? (
                                <MilestoneIndicator completed={node.status === 'completed'} />
                              ) : null}
                            </div>
                            {node.description ? (
                              <p className="mt-0.5 line-clamp-2 type-caption">{node.description}</p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 ps-7">
                          {node.day_offset !== null && node.day_offset !== undefined ? (
                            <Badge variant="neutral" size="sm">
                              <Calendar className="size-3" aria-hidden="true" />
                              Day {node.day_offset + 1}
                            </Badge>
                          ) : null}
                          {node.time_of_day ? (
                            <Badge variant="neutral" size="sm">
                              <Clock className="size-3" aria-hidden="true" />
                              {node.time_of_day}
                            </Badge>
                          ) : null}
                          {node.recurrence_rule ? (
                            <Badge variant="brand" size="sm">
                              <Repeat className="size-3" aria-hidden="true" />
                              {node.recurrence_rule}
                            </Badge>
                          ) : null}
                          {!hasSchedule ? <span className="type-meta">Unscheduled</span> : null}
                          {duration ? (
                            <span className="type-meta tabular-nums">· {duration}</span>
                          ) : null}
                          {isBlocked ? (
                            <Badge variant="warning" size="sm">
                              <Lock className="size-3" aria-hidden="true" />
                              Waiting on {missingPrereqs.length} prerequisite
                              {missingPrereqs.length === 1 ? '' : 's'}
                            </Badge>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}
