import * as React from 'react';
import { ChevronDown, ChevronRight, Lock, Plus, Repeat } from 'lucide-react';
import {
  Badge,
  Button,
  CompletionCircle,
  MilestoneIndicator,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import type { NodeStatus, RoadmapEdge, RoadmapNode, RoadmapPhase } from '@/types/roadmap';
import { formatDuration, getIncompletePrerequisiteIds } from '../../utils/progress';
import { cn } from '@/lib/utils';

type ListSort = 'order' | 'status' | 'duration' | 'title';

export interface RoadmapListProps {
  nodes: RoadmapNode[];
  edges: RoadmapEdge[];
  phases: RoadmapPhase[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onToggleStatus: (node: RoadmapNode) => void;
  onAddTask: () => void;
}

export function RoadmapList({
  nodes,
  edges,
  phases,
  selectedNodeId,
  onSelectNode,
  onToggleStatus,
  onAddTask,
}: RoadmapListProps) {
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<NodeStatus | 'all'>('all');
  const [sortBy, setSortBy] = React.useState<ListSort>('order');
  const [collapsedGroups, setCollapsedGroups] = React.useState<Set<string>>(() => new Set());

  const nodesById = React.useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const subtasksByParent = React.useMemo(() => {
    const map = new Map<string, RoadmapNode[]>();
    for (const node of nodes) {
      if (node.parent_node_id && nodesById.has(node.parent_node_id)) {
        const list = map.get(node.parent_node_id) ?? [];
        list.push(node);
        map.set(node.parent_node_id, list);
      }
    }
    return map;
  }, [nodes, nodesById]);

  const matchesFilters = React.useCallback(
    (node: RoadmapNode) => {
      if (statusFilter !== 'all' && node.status !== statusFilter) {
        return false;
      }
      const q = search.trim().toLowerCase();
      if (
        q &&
        !node.title.toLowerCase().includes(q) &&
        !(node.description ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    },
    [search, statusFilter],
  );

  const groups = React.useMemo(() => {
    const sortedPhases = phases.slice().sort((a, b) => a.sort_order - b.sort_order);
    const phaseIds = new Set(sortedPhases.map((p) => p.id));

    const sortList = (list: RoadmapNode[]) =>
      list.slice().sort((a, b) => {
        if (sortBy === 'title') {
          return a.title.localeCompare(b.title);
        }
        if (sortBy === 'duration') {
          return (b.estimated_minutes ?? 0) - (a.estimated_minutes ?? 0);
        }
        if (sortBy === 'status') {
          return a.status.localeCompare(b.status);
        }
        return a.sort_order - b.sort_order;
      });

    const out = sortedPhases.map((phase) => ({
      id: phase.id,
      title: phase.title,
      items: sortList(
        nodes.filter((n) => n.phase_id === phase.id && !n.parent_node_id && matchesFilters(n)),
      ),
    }));

    const ungrouped = sortList(
      nodes.filter(
        (n) => (!n.phase_id || !phaseIds.has(n.phase_id)) && !n.parent_node_id && matchesFilters(n),
      ),
    );
    if (ungrouped.length > 0) {
      out.push({
        id: '__ungrouped__',
        title: sortedPhases.length > 0 ? 'Other tasks' : 'Tasks',
        items: ungrouped,
      });
    }
    return out.filter((g) => g.items.length > 0);
  }, [matchesFilters, nodes, phases, sortBy]);

  const toggleGroup = (id: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  if (nodes.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
        <p className="type-h3 text-fg">No tasks in this roadmap yet</p>
        <p className="max-w-sm type-secondary">
          Add your first task to start organizing milestones, subtasks, and progress.
        </p>
        <Button variant="primary" size="sm" onClick={onAddTask}>
          <Plus className="size-4" aria-hidden="true" />
          <span>Add task</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto bg-canvas px-5 py-5 sm:px-8">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
        {/* Controls */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <div className="w-full sm:max-w-xs">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onClear={() => setSearch('')}
                placeholder="Search tasks…"
                aria-label="Search tasks"
              />
            </div>
            <div className="w-full sm:w-40">
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as NodeStatus | 'all')}
              >
                <SelectTrigger aria-label="Filter by status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="todo">To do</SelectItem>
                  <SelectItem value="in_progress">In progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="skipped">Skipped</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-40">
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as ListSort)}>
                <SelectTrigger aria-label="Sort tasks">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="order">Roadmap order</SelectItem>
                  <SelectItem value="status">Status</SelectItem>
                  <SelectItem value="duration">Duration</SelectItem>
                  <SelectItem value="title">Title (A–Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button variant="secondary" size="sm" onClick={onAddTask}>
            <Plus className="size-3.5" aria-hidden="true" />
            <span>Add task</span>
          </Button>
        </div>

        {/* Grouped list */}
        {groups.length === 0 ? (
          <p className="py-10 text-center type-secondary">No tasks match the current filters.</p>
        ) : (
          groups.map((group) => {
            const isCollapsed = collapsedGroups.has(group.id);
            return (
              <section
                key={group.id}
                className="overflow-hidden rounded-[var(--radius-lg)] border border-border-default bg-surface"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="flex w-full items-center justify-between gap-2 bg-subtle px-4 py-2.5 text-start cursor-pointer hover:bg-hover"
                >
                  <span className="flex items-center gap-2 text-[13px] font-semibold text-fg">
                    {isCollapsed ? (
                      <ChevronRight className="size-4 text-fg-muted" />
                    ) : (
                      <ChevronDown className="size-4 text-fg-muted" />
                    )}
                    {group.title}
                  </span>
                  <span className="type-meta tabular-nums">{group.items.length}</span>
                </button>

                {!isCollapsed ? (
                  <div className="divide-y divide-border-subtle">
                    {group.items.map((node) => {
                      const children = subtasksByParent.get(node.id) ?? [];
                      return (
                        <React.Fragment key={node.id}>
                          <ListNodeRow
                            node={node}
                            isSelected={selectedNodeId === node.id}
                            blockedCount={
                              node.status === 'completed'
                                ? 0
                                : getIncompletePrerequisiteIds(node.id, nodesById, edges).length
                            }
                            indent={false}
                            onSelect={() => onSelectNode(node.id)}
                            onToggleStatus={() => onToggleStatus(node)}
                          />
                          {children.map((sub) => (
                            <ListNodeRow
                              key={sub.id}
                              node={sub}
                              isSelected={selectedNodeId === sub.id}
                              blockedCount={
                                sub.status === 'completed'
                                  ? 0
                                  : getIncompletePrerequisiteIds(sub.id, nodesById, edges).length
                              }
                              indent
                              onSelect={() => onSelectNode(sub.id)}
                              onToggleStatus={() => onToggleStatus(sub)}
                            />
                          ))}
                        </React.Fragment>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}

interface ListNodeRowProps {
  node: RoadmapNode;
  isSelected: boolean;
  blockedCount: number;
  indent: boolean;
  onSelect: () => void;
  onToggleStatus: () => void;
}

function ListNodeRow({
  node,
  isSelected,
  blockedCount,
  indent,
  onSelect,
  onToggleStatus,
}: ListNodeRowProps) {
  const duration = formatDuration(node.estimated_minutes);
  return (
    <div
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        'flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors',
        indent && 'bg-subtle/50 ps-11',
        isSelected ? 'bg-selected' : 'hover:bg-subtle',
      )}
    >
      <div
        onClick={(e) => {
          e.stopPropagation();
          onToggleStatus();
        }}
      >
        <CompletionCircle status={node.status} size="sm" label={`Toggle ${node.title}`} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'truncate text-[13px] font-medium',
              node.status === 'completed' || node.status === 'skipped'
                ? 'text-fg-muted line-through'
                : 'text-fg',
            )}
          >
            {node.title}
          </span>
          {node.node_type === 'milestone' ? (
            <MilestoneIndicator completed={node.status === 'completed'} />
          ) : null}
          {node.recurrence_rule ? (
            <Badge variant="brand" size="sm">
              <Repeat className="size-3" aria-hidden="true" />
              Recurring
            </Badge>
          ) : null}
          {blockedCount > 0 ? (
            <Badge variant="warning" size="sm">
              <Lock className="size-3" aria-hidden="true" />
              Blocked
            </Badge>
          ) : null}
        </div>
      </div>

      <div className="hidden shrink-0 items-center gap-3 sm:flex">
        {node.difficulty ? (
          <Badge variant="neutral" size="sm" className="capitalize">
            {node.difficulty}
          </Badge>
        ) : null}
        {duration ? <span className="w-14 text-end type-meta tabular-nums">{duration}</span> : null}
      </div>
    </div>
  );
}
