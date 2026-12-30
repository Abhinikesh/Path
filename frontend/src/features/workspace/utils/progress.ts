import type { PlanningMode, RoadmapEdge, RoadmapNode, RoadmapPhase } from '@/types/roadmap';

export interface PhaseProgressSummary {
  phaseId: string;
  title: string;
  total: number;
  completed: number;
  skipped: number;
  progressPct: number;
  isComplete: boolean;
}

export interface WorkspaceProgressSummary {
  totalTasks: number;
  completedTasks: number;
  skippedTasks: number;
  inProgressTasks: number;
  remainingTasks: number;
  progressPct: number;
  totalEstimatedMinutes: number | null;
  remainingEstimatedMinutes: number | null;
  completedMilestones: number;
  totalMilestones: number;
  periodLabel: string;
  phaseProgress: PhaseProgressSummary[];
}

export interface NextActionableResult {
  task: RoadmapNode | null;
  reason: string;
  blockedCount: number;
}

const DEPENDENCY_EDGE_TYPES = new Set(['prerequisite', 'blocks']);

export function formatDuration(minutes?: number | null): string | null {
  if (minutes === null || minutes === undefined || minutes <= 0) {
    return null;
  }
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}

/**
 * Returns prerequisite node IDs for a given task/node.
 */
export function getPrerequisiteIds(nodeId: string, edges: RoadmapEdge[]): string[] {
  return edges
    .filter((e) => e.target_node_id === nodeId && DEPENDENCY_EDGE_TYPES.has(e.edge_type))
    .map((e) => e.source_node_id);
}

/**
 * Returns dependent node IDs that rely on the given task/node.
 */
export function getDependentIds(nodeId: string, edges: RoadmapEdge[]): string[] {
  return edges
    .filter((e) => e.source_node_id === nodeId && DEPENDENCY_EDGE_TYPES.has(e.edge_type))
    .map((e) => e.target_node_id);
}

/**
 * Checks whether a task has any incomplete prerequisite.
 */
export function getIncompletePrerequisiteIds(
  nodeId: string,
  nodesById: Map<string, RoadmapNode>,
  edges: RoadmapEdge[],
): string[] {
  return getPrerequisiteIds(nodeId, edges).filter((prereqId) => {
    const prereq = nodesById.get(prereqId);
    if (!prereq) {
      return false;
    }
    return prereq.status !== 'completed' && prereq.status !== 'skipped';
  });
}

/**
 * Computes accurate roadmap progress without double-counting parent tasks & subtasks.
 * For nodes with child subtasks, completion tracks the leaf items consistently so
 * progress reflects actual remaining work.
 */
export function computeWorkspaceProgress(
  nodes: RoadmapNode[],
  phases: RoadmapPhase[],
  planningMode: PlanningMode,
): WorkspaceProgressSummary {
  const parentIdsWithChildren = new Set<string>();
  for (const node of nodes) {
    if (node.parent_node_id) {
      parentIdsWithChildren.add(node.parent_node_id);
    }
  }

  // Leaf countable nodes (excludes pure note cards and parent containers with subtasks)
  const countable = nodes.filter(
    (node) => node.node_type !== 'note' && !parentIdsWithChildren.has(node.id),
  );

  const completedTasks = countable.filter((n) => n.status === 'completed').length;
  const skippedTasks = countable.filter((n) => n.status === 'skipped').length;
  const inProgressTasks = countable.filter((n) => n.status === 'in_progress').length;
  const actionable = countable.length - skippedTasks;
  const remainingTasks = Math.max(0, actionable - completedTasks);
  const progressPct = actionable <= 0 ? 0 : Math.round((completedTasks / actionable) * 100);

  let totalMinutes = 0;
  let remainingMinutes = 0;
  let hasAnyDuration = false;
  for (const node of countable) {
    if (node.estimated_minutes && node.estimated_minutes > 0) {
      hasAnyDuration = true;
      totalMinutes += node.estimated_minutes;
      if (node.status !== 'completed' && node.status !== 'skipped') {
        remainingMinutes += node.estimated_minutes;
      }
    }
  }

  const milestones = nodes.filter((n) => n.node_type === 'milestone');
  const completedMilestones = milestones.filter((m) => m.status === 'completed').length;

  const phaseProgress: PhaseProgressSummary[] = phases
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((phase) => {
      const phaseLeaf = countable.filter((n) => n.phase_id === phase.id);
      const pDone = phaseLeaf.filter((n) => n.status === 'completed').length;
      const pSkip = phaseLeaf.filter((n) => n.status === 'skipped').length;
      const pAction = phaseLeaf.length - pSkip;
      const pPct = pAction <= 0 ? 0 : Math.round((pDone / pAction) * 100);
      return {
        phaseId: phase.id,
        title: phase.title,
        total: phaseLeaf.length,
        completed: pDone,
        skipped: pSkip,
        progressPct: pPct,
        isComplete: pAction > 0 && pDone === pAction,
      };
    });

  const periodLabel =
    planningMode === 'recurring_cadence'
      ? 'Current cycle'
      : planningMode === 'chronological'
        ? 'Schedule'
        : 'Overall';

  return {
    totalTasks: countable.length,
    completedTasks,
    skippedTasks,
    inProgressTasks,
    remainingTasks,
    progressPct,
    totalEstimatedMinutes: hasAnyDuration ? totalMinutes : null,
    remainingEstimatedMinutes: hasAnyDuration ? remainingMinutes : null,
    completedMilestones,
    totalMilestones: milestones.length,
    periodLabel,
    phaseProgress,
  };
}

/**
 * Selects the single best actionable task based on:
 * 1. Incomplete non-note status
 * 2. All prerequisite dependencies completed or skipped
 * 3. In-progress tasks prioritized first
 * 4. Phase/milestone order, chronological day_offset/time_of_day, then sort_order
 */
export function findNextActionableTask(
  nodes: RoadmapNode[],
  edges: RoadmapEdge[],
  phases: RoadmapPhase[],
): NextActionableResult {
  const nodesById = new Map(nodes.map((n) => [n.id, n]));
  const phaseOrder = new Map(phases.map((p) => [p.id, p.sort_order]));

  const incomplete = nodes.filter(
    (n) => n.node_type !== 'note' && (n.status === 'todo' || n.status === 'in_progress'),
  );

  if (incomplete.length === 0) {
    if (nodes.length === 0) {
      return {
        task: null,
        reason: 'Add your first task to start tracking progress.',
        blockedCount: 0,
      };
    }
    return {
      task: null,
      reason: 'Every task in this roadmap is complete or skipped.',
      blockedCount: 0,
    };
  }

  const actionable: RoadmapNode[] = [];
  let blockedCount = 0;

  for (const node of incomplete) {
    const missingPrereqs = getIncompletePrerequisiteIds(node.id, nodesById, edges);
    if (missingPrereqs.length > 0) {
      blockedCount += 1;
    } else {
      actionable.push(node);
    }
  }

  if (actionable.length === 0) {
    return {
      task: null,
      reason:
        blockedCount === 1
          ? 'The remaining task is waiting on an incomplete prerequisite.'
          : `All ${blockedCount} remaining tasks are blocked by incomplete prerequisites.`,
      blockedCount,
    };
  }

  actionable.sort((a, b) => {
    // 1. In-progress first
    if (a.status !== b.status) {
      return a.status === 'in_progress' ? -1 : 1;
    }
    // 2. Milestones with ready deps slightly ahead of loose items
    const phaseA = a.phase_id ? (phaseOrder.get(a.phase_id) ?? 999) : 999;
    const phaseB = b.phase_id ? (phaseOrder.get(b.phase_id) ?? 999) : 999;
    if (phaseA !== phaseB) {
      return phaseA - phaseB;
    }
    // 3. Chronological day_offset / time_of_day when provided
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
    // 4. Explicit sort order
    return a.sort_order - b.sort_order;
  });

  const best = actionable[0] ?? null;
  const reason =
    best?.status === 'in_progress'
      ? 'Currently in progress with prerequisites satisfied.'
      : 'Earliest unblocked task ready to start.';

  return {
    task: best,
    reason,
    blockedCount,
  };
}
