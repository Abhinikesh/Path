import dagre from '@dagrejs/dagre';
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import type { RoadmapEdge, RoadmapNode, RoadmapPhase } from '@/types/roadmap';
import { getIncompletePrerequisiteIds } from '../../utils/progress';

export const NODE_WIDTH = 248;
export const MILESTONE_WIDTH = 264;
export const NODE_HEIGHT = 96;
export const MILESTONE_HEIGHT = 108;

export interface FlowNodeData extends Record<string, unknown> {
  node: RoadmapNode;
  phaseTitle: string | null;
  isSelected: boolean;
  isBlocked: boolean;
  subtaskCount: number;
  completedSubtaskCount: number;
  isCollapsed: boolean;
  onSelect: (nodeId: string) => void;
  onToggleStatus: (node: RoadmapNode) => void;
  onToggleCollapse: (nodeId: string) => void;
}

export interface BuildGraphOptions {
  nodes: RoadmapNode[];
  edges: RoadmapEdge[];
  phases: RoadmapPhase[];
  selectedNodeId: string | null;
  collapsedMilestoneIds: Set<string>;
  onSelect: (nodeId: string) => void;
  onToggleStatus: (node: RoadmapNode) => void;
  onToggleCollapse: (nodeId: string) => void;
}

/**
 * Deterministically converts real roadmap data into non-overlapping React Flow
 * nodes and directional edges using Dagre hierarchical layout.
 */
export function buildMindMapGraph(options: BuildGraphOptions): {
  flowNodes: Node<FlowNodeData>[];
  flowEdges: Edge[];
} {
  const {
    nodes,
    edges,
    phases,
    selectedNodeId,
    collapsedMilestoneIds,
    onSelect,
    onToggleStatus,
    onToggleCollapse,
  } = options;

  if (nodes.length === 0) {
    return { flowNodes: [], flowEdges: [] };
  }

  const nodesById = new Map(nodes.map((n) => [n.id, n]));
  const phaseTitles = new Map(phases.map((p) => [p.id, p.title]));

  // Count subtasks per parent
  const childIdsByParent = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parent_node_id && nodesById.has(node.parent_node_id)) {
      const list = childIdsByParent.get(node.parent_node_id) ?? [];
      list.push(node.id);
      childIdsByParent.set(node.parent_node_id, list);
    }
  }

  // Hide descendants of collapsed milestone/parent nodes
  const hiddenIds = new Set<string>();
  const hideDescendants = (parentId: string) => {
    const children = childIdsByParent.get(parentId) ?? [];
    for (const childId of children) {
      if (!hiddenIds.has(childId)) {
        hiddenIds.add(childId);
        hideDescendants(childId);
      }
    }
  };
  for (const collapsedId of collapsedMilestoneIds) {
    hideDescendants(collapsedId);
  }

  const visibleNodes = nodes.filter((n) => !hiddenIds.has(n.id));
  const visibleIds = new Set(visibleNodes.map((n) => n.id));

  // Build Dagre graph for clean, overlap-free dependency layout
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  dagreGraph.setGraph({
    rankdir: 'LR',
    nodesep: 42,
    ranksep: 88,
    marginx: 32,
    marginy: 32,
  });

  for (const node of visibleNodes) {
    const isMilestone = node.node_type === 'milestone';
    dagreGraph.setNode(node.id, {
      width: isMilestone ? MILESTONE_WIDTH : NODE_WIDTH,
      height: isMilestone ? MILESTONE_HEIGHT : NODE_HEIGHT,
    });
  }

  const flowEdges: Edge[] = [];
  const addedEdgeKeys = new Set<string>();

  // Parent-child hierarchy edges
  for (const node of visibleNodes) {
    if (node.parent_node_id && visibleIds.has(node.parent_node_id)) {
      const edgeId = `hier:${node.parent_node_id}->${node.id}`;
      addedEdgeKeys.add(edgeId);
      dagreGraph.setEdge(node.parent_node_id, node.id);
      flowEdges.push({
        id: edgeId,
        source: node.parent_node_id,
        target: node.id,
        type: 'smoothstep',
        style: {
          stroke: 'var(--edge-default)',
          strokeWidth: 1.5,
          strokeDasharray: '4 3',
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: 'var(--edge-default)',
          width: 14,
          height: 14,
        },
      });
    }
  }

  // Dependency & sequence edges
  for (const edge of edges) {
    if (!visibleIds.has(edge.source_node_id) || !visibleIds.has(edge.target_node_id)) {
      continue;
    }
    const edgeKey = `${edge.source_node_id}->${edge.target_node_id}:${edge.edge_type}`;
    if (addedEdgeKeys.has(edgeKey)) {
      continue;
    }
    addedEdgeKeys.add(edgeKey);

    const sourceNode = nodesById.get(edge.source_node_id);
    const isCompleted = sourceNode?.status === 'completed';
    const isDependency = edge.edge_type === 'prerequisite' || edge.edge_type === 'blocks';
    const strokeColor = isCompleted
      ? 'var(--edge-completed)'
      : isDependency
        ? 'var(--edge-prerequisite)'
        : 'var(--edge-default)';

    if (edge.edge_type !== 'related') {
      dagreGraph.setEdge(edge.source_node_id, edge.target_node_id);
    }

    flowEdges.push({
      id: edge.id,
      source: edge.source_node_id,
      target: edge.target_node_id,
      type: 'smoothstep',
      animated: false,
      style: {
        stroke: strokeColor,
        strokeWidth: isDependency ? 2 : 1.5,
        strokeDasharray: isDependency ? undefined : '4 4',
      },
      markerEnd: isDependency
        ? {
            type: MarkerType.ArrowClosed,
            color: strokeColor,
            width: 15,
            height: 15,
          }
        : undefined,
    });
  }

  dagre.layout(dagreGraph);

  const flowNodes: Node<FlowNodeData>[] = visibleNodes.map((node) => {
    const isMilestone = node.node_type === 'milestone';
    const width = isMilestone ? MILESTONE_WIDTH : NODE_WIDTH;
    const height = isMilestone ? MILESTONE_HEIGHT : NODE_HEIGHT;
    const positioned = dagreGraph.node(node.id) as { x: number; y: number } | undefined;

    const childIds = childIdsByParent.get(node.id) ?? [];
    const completedChildren = childIds.filter(
      (id) => nodesById.get(id)?.status === 'completed',
    ).length;
    const missingPrereqs = getIncompletePrerequisiteIds(node.id, nodesById, edges);

    return {
      id: node.id,
      type: isMilestone ? 'milestoneNode' : 'taskNode',
      position: {
        x: (positioned?.x ?? 0) - width / 2,
        y: (positioned?.y ?? 0) - height / 2,
      },
      data: {
        node,
        phaseTitle: node.phase_id ? (phaseTitles.get(node.phase_id) ?? null) : null,
        isSelected: selectedNodeId === node.id,
        isBlocked: missingPrereqs.length > 0 && node.status !== 'completed',
        subtaskCount: childIds.length,
        completedSubtaskCount: completedChildren,
        isCollapsed: collapsedMilestoneIds.has(node.id),
        onSelect,
        onToggleStatus,
        onToggleCollapse,
      },
    };
  });

  return { flowNodes, flowEdges };
}
