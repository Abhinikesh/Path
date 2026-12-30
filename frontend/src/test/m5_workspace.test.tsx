import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  computeWorkspaceProgress,
  findNextActionableTask,
} from '@/features/workspace/utils/progress';
import { buildMindMapGraph } from '@/features/workspace/views/mindmap/layout';
import { RoadmapList } from '@/features/workspace/views/list/RoadmapList';
import { RoadmapTimeline } from '@/features/workspace/views/timeline/RoadmapTimeline';
import type { RoadmapEdge, RoadmapNode, RoadmapPhase } from '@/types/roadmap';

const now = '2026-12-31T00:00:00Z';

function makeNode(overrides: Partial<RoadmapNode> & { id: string; title: string }): RoadmapNode {
  return {
    roadmap_id: 'rm-1',
    node_type: 'task',
    status: 'todo',
    sort_order: 0,
    source_refs: [],
    resources: [],
    is_user_edited: false,
    edited_fields: [],
    locked_by_user: false,
    version: 1,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function makeEdge(source: string, target: string): RoadmapEdge {
  return {
    id: `${source}->${target}`,
    roadmap_id: 'rm-1',
    source_node_id: source,
    target_node_id: target,
    edge_type: 'prerequisite',
    created_at: now,
  };
}

const phase1: RoadmapPhase = {
  id: 'p1',
  roadmap_id: 'rm-1',
  title: 'Foundation',
  phase_type: 'phase',
  sort_order: 0,
  metadata: {},
};

describe('M5 progress & next actionable task', () => {
  it('avoids double-counting parent tasks with subtasks and computes milestone progress', () => {
    const nodes = [
      makeNode({ id: 'parent', title: 'Setup project', node_type: 'milestone', phase_id: 'p1' }),
      makeNode({
        id: 'sub1',
        title: 'Init repo',
        parent_node_id: 'parent',
        phase_id: 'p1',
        status: 'completed',
        estimated_minutes: 30,
      }),
      makeNode({
        id: 'sub2',
        title: 'Configure CI',
        parent_node_id: 'parent',
        phase_id: 'p1',
        status: 'todo',
        estimated_minutes: 60,
      }),
      makeNode({
        id: 'skipped',
        title: 'Optional extra',
        phase_id: 'p1',
        status: 'skipped',
      }),
    ];

    const summary = computeWorkspaceProgress(nodes, [phase1], 'milestone_phased');
    expect(summary.totalTasks).toBe(3); // sub1, sub2, skipped (parent excluded)
    expect(summary.completedTasks).toBe(1);
    expect(summary.skippedTasks).toBe(1);
    expect(summary.progressPct).toBe(50);
    expect(summary.totalEstimatedMinutes).toBe(90);
    expect(summary.remainingEstimatedMinutes).toBe(60);
    expect(summary.totalMilestones).toBe(1);
  });

  it('uses current cycle label for recurring routines', () => {
    const nodes = [makeNode({ id: 'r1', title: 'Morning walk', status: 'completed' })];
    const summary = computeWorkspaceProgress(nodes, [], 'recurring_cadence');
    expect(summary.periodLabel).toBe('Current cycle');
    expect(summary.progressPct).toBe(100);
  });

  it('skips blocked tasks when selecting next actionable task', () => {
    const nodes = [
      makeNode({ id: 'a', title: 'Write spec', status: 'todo', sort_order: 2 }),
      makeNode({ id: 'b', title: 'Build API', status: 'todo', sort_order: 1 }),
    ];
    const edges = [makeEdge('a', 'b')];

    const next = findNextActionableTask(nodes, edges, []);
    expect(next.task?.id).toBe('a');
    expect(next.blockedCount).toBe(1);
  });

  it('explains when all remaining tasks are blocked by prerequisites', () => {
    const nodes = [
      makeNode({ id: 'a', title: 'Task A', status: 'todo' }),
      makeNode({ id: 'b', title: 'Task B', status: 'todo' }),
    ];
    const edges = [makeEdge('a', 'b'), makeEdge('b', 'a')];

    const next = findNextActionableTask(nodes, edges, []);
    expect(next.task).toBeNull();
    expect(next.reason).toMatch(/blocked/i);
  });
});

describe('M5 Mind Map graph layout', () => {
  it('builds distinct milestone/task nodes, directional edges, and supports collapsing', () => {
    const nodes = [
      makeNode({ id: 'm1', title: 'Milestone 1', node_type: 'milestone' }),
      makeNode({ id: 't1', title: 'Subtask 1', parent_node_id: 'm1' }),
      makeNode({ id: 't2', title: 'Next task' }),
    ];
    const edges = [makeEdge('m1', 't2')];

    const expanded = buildMindMapGraph({
      nodes,
      edges,
      phases: [phase1],
      selectedNodeId: 'm1',
      collapsedMilestoneIds: new Set(),
      onSelect: vi.fn(),
      onToggleStatus: vi.fn(),
      onToggleCollapse: vi.fn(),
    });
    expect(expanded.flowNodes).toHaveLength(3);
    expect(expanded.flowNodes.find((n) => n.id === 'm1')?.type).toBe('milestoneNode');
    expect(expanded.flowNodes.find((n) => n.id === 't1')?.type).toBe('taskNode');
    expect(expanded.flowEdges).toHaveLength(2); // parent->child + prerequisite

    const collapsed = buildMindMapGraph({
      nodes,
      edges,
      phases: [phase1],
      selectedNodeId: null,
      collapsedMilestoneIds: new Set(['m1']),
      onSelect: vi.fn(),
      onToggleStatus: vi.fn(),
      onToggleCollapse: vi.fn(),
    });
    expect(collapsed.flowNodes).toHaveLength(2); // t1 hidden
  });

  it('handles empty and large 30-node roadmaps cleanly', () => {
    const empty = buildMindMapGraph({
      nodes: [],
      edges: [],
      phases: [],
      selectedNodeId: null,
      collapsedMilestoneIds: new Set(),
      onSelect: vi.fn(),
      onToggleStatus: vi.fn(),
      onToggleCollapse: vi.fn(),
    });
    expect(empty.flowNodes).toEqual([]);

    const largeNodes = Array.from({ length: 30 }, (_, i) =>
      makeNode({ id: `n-${i}`, title: `Task ${i}`, sort_order: i }),
    );
    const largeEdges = Array.from({ length: 29 }, (_, i) => makeEdge(`n-${i}`, `n-${i + 1}`));
    const large = buildMindMapGraph({
      nodes: largeNodes,
      edges: largeEdges,
      phases: [],
      selectedNodeId: null,
      collapsedMilestoneIds: new Set(),
      onSelect: vi.fn(),
      onToggleStatus: vi.fn(),
      onToggleCollapse: vi.fn(),
    });
    expect(large.flowNodes).toHaveLength(30);
    expect(large.flowEdges).toHaveLength(29);
    const uniqueX = new Set(large.flowNodes.map((n) => n.position.x));
    expect(uniqueX.size).toBeGreaterThan(10);
  });
});

describe('M5 List & Timeline views synchronization', () => {
  it('renders List view filtering, subtasks, and inline toggle callback', () => {
    const onSelect = vi.fn();
    const onToggle = vi.fn();
    const nodes = [
      makeNode({ id: 't1', title: 'Parent task', phase_id: 'p1' }),
      makeNode({ id: 't2', title: 'Child subtask', parent_node_id: 't1', phase_id: 'p1' }),
    ];

    render(
      <RoadmapList
        nodes={nodes}
        edges={[]}
        phases={[phase1]}
        selectedNodeId="t1"
        onSelectNode={onSelect}
        onToggleStatus={onToggle}
        onAddTask={vi.fn()}
      />,
    );

    expect(screen.getByText('Parent task')).toBeInTheDocument();
    expect(screen.getByText('Child subtask')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle Parent task' }));
    expect(onToggle).toHaveBeenCalledWith(nodes[0]);
  });

  it('shows recurring cadence notice and unscheduled label in Timeline view', () => {
    const nodes = [makeNode({ id: 't1', title: 'Stretch', phase_id: 'p1' })];
    render(
      <RoadmapTimeline
        nodes={nodes}
        edges={[]}
        phases={[phase1]}
        planningMode="recurring_cadence"
        selectedNodeId={null}
        onSelectNode={vi.fn()}
        onToggleStatus={vi.fn()}
        onAddTask={vi.fn()}
      />,
    );
    expect(screen.getByText(/recurring routine/i)).toBeInTheDocument();
    expect(screen.getByText('Unscheduled')).toBeInTheDocument();
  });
});
