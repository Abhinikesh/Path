import * as React from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ChevronDown, ChevronRight, Lock, Plus, Repeat } from 'lucide-react';
import { Button, CompletionCircle, MilestoneIndicator } from '@/components/ui';
import type { RoadmapEdge, RoadmapNode, RoadmapPhase } from '@/types/roadmap';
import { formatDuration } from '../../utils/progress';
import { buildMindMapGraph, type FlowNodeData } from './layout';
import { cn } from '@/lib/utils';

function TaskFlowNode({ data }: NodeProps) {
  const d = data as FlowNodeData;
  const { node, isSelected, isBlocked, subtaskCount, completedSubtaskCount, isCollapsed } = d;
  const duration = formatDuration(node.estimated_minutes);

  return (
    <div
      onClick={() => d.onSelect(node.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          d.onSelect(node.id);
        }
      }}
      className={cn(
        'w-[248px] rounded-[var(--radius-lg)] bg-surface p-3.5 text-start cursor-pointer',
        'transition-[box-shadow,border-color] duration-[var(--duration-fast)]',
        isSelected
          ? 'shadow-[var(--node-shadow-selected)]'
          : 'shadow-[var(--node-shadow)] hover:shadow-[var(--node-shadow-hover)]',
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!size-2 !border-0 !bg-[var(--border-control)]"
      />
      <div className="flex items-start gap-2.5">
        <div
          onClick={(e) => {
            e.stopPropagation();
            d.onToggleStatus(node);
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
          <p
            className={cn(
              'line-clamp-2 text-[13px] font-semibold leading-[1.35]',
              node.status === 'completed' || node.status === 'skipped'
                ? 'text-fg-muted line-through'
                : 'text-fg',
            )}
          >
            {node.title}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 type-meta tabular-nums">
            {duration ? <span>{duration}</span> : null}
            {node.difficulty ? <span className="capitalize">· {node.difficulty}</span> : null}
            {node.recurrence_rule ? (
              <span className="inline-flex items-center gap-0.5 text-fg-brand">
                <Repeat className="size-3" aria-hidden="true" />
                Recurring
              </span>
            ) : null}
            {isBlocked ? (
              <span className="inline-flex items-center gap-0.5 text-warning-text">
                <Lock className="size-3" aria-hidden="true" />
                Blocked
              </span>
            ) : null}
          </div>
        </div>
      </div>
      {subtaskCount > 0 ? (
        <div className="mt-2 flex items-center justify-between border-t border-border-subtle pt-2">
          <span className="type-meta tabular-nums">
            {completedSubtaskCount}/{subtaskCount} subtasks
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              d.onToggleCollapse(node.id);
            }}
            aria-label={isCollapsed ? 'Expand subtasks' : 'Collapse subtasks'}
            className="inline-flex items-center gap-0.5 rounded-[var(--radius-xs)] px-1 py-0.5 type-meta text-fg-secondary hover:bg-hover cursor-pointer"
          >
            {isCollapsed ? <ChevronRight className="size-3" /> : <ChevronDown className="size-3" />}
            <span>{isCollapsed ? 'Show' : 'Hide'}</span>
          </button>
        </div>
      ) : null}
      <Handle
        type="source"
        position={Position.Right}
        className="!size-2 !border-0 !bg-[var(--border-control)]"
      />
    </div>
  );
}

function MilestoneFlowNode({ data }: NodeProps) {
  const d = data as FlowNodeData;
  const { node, phaseTitle, isSelected, subtaskCount, completedSubtaskCount, isCollapsed } = d;
  const duration = formatDuration(node.estimated_minutes);

  return (
    <div
      onClick={() => d.onSelect(node.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          d.onSelect(node.id);
        }
      }}
      className={cn(
        'w-[264px] rounded-[var(--radius-lg)] border-s-[4px] border-s-accent bg-surface p-3.5 text-start cursor-pointer',
        'transition-[box-shadow,border-color] duration-[var(--duration-fast)]',
        isSelected
          ? 'shadow-[var(--node-shadow-selected)]'
          : 'shadow-[var(--node-shadow)] hover:shadow-[var(--node-shadow-hover)]',
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!size-2.5 !border-0 !bg-[var(--accent-primary)]"
      />
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <MilestoneIndicator label="Milestone" completed={node.status === 'completed'} />
        {phaseTitle ? <span className="truncate type-meta">{phaseTitle}</span> : null}
      </div>
      <div className="flex items-start gap-2.5">
        <div
          onClick={(e) => {
            e.stopPropagation();
            d.onToggleStatus(node);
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
          <p className="line-clamp-2 text-[14px] font-semibold leading-[1.35] text-fg">
            {node.title}
          </p>
          {duration ? <p className="mt-1 type-meta tabular-nums">{duration}</p> : null}
        </div>
      </div>
      {subtaskCount > 0 ? (
        <div className="mt-2 flex items-center justify-between border-t border-border-subtle pt-2">
          <span className="type-meta tabular-nums">
            {completedSubtaskCount}/{subtaskCount} items
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              d.onToggleCollapse(node.id);
            }}
            aria-label={isCollapsed ? 'Expand group' : 'Collapse group'}
            className="inline-flex items-center gap-0.5 rounded-[var(--radius-xs)] px-1 py-0.5 type-meta text-fg-brand hover:bg-accent-soft cursor-pointer"
          >
            {isCollapsed ? <ChevronRight className="size-3" /> : <ChevronDown className="size-3" />}
            <span>{isCollapsed ? 'Expand' : 'Collapse'}</span>
          </button>
        </div>
      ) : null}
      <Handle
        type="source"
        position={Position.Right}
        className="!size-2.5 !border-0 !bg-[var(--accent-primary)]"
      />
    </div>
  );
}

const nodeTypes = {
  taskNode: TaskFlowNode,
  milestoneNode: MilestoneFlowNode,
};

export interface RoadmapMindMapProps {
  nodes: RoadmapNode[];
  edges: RoadmapEdge[];
  phases: RoadmapPhase[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onToggleStatus: (node: RoadmapNode) => void;
  onAddTask: () => void;
}

export function RoadmapMindMap({
  nodes,
  edges,
  phases,
  selectedNodeId,
  onSelectNode,
  onToggleStatus,
  onAddTask,
}: RoadmapMindMapProps) {
  const [collapsedIds, setCollapsedIds] = React.useState<Set<string>>(() => new Set());

  const handleToggleCollapse = React.useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const { flowNodes, flowEdges } = React.useMemo(
    () =>
      buildMindMapGraph({
        nodes,
        edges,
        phases,
        selectedNodeId,
        collapsedMilestoneIds: collapsedIds,
        onSelect: onSelectNode,
        onToggleStatus,
        onToggleCollapse: handleToggleCollapse,
      }),
    [
      collapsedIds,
      edges,
      handleToggleCollapse,
      nodes,
      onSelectNode,
      onToggleStatus,
      phases,
      selectedNodeId,
    ],
  );

  if (nodes.length === 0) {
    return (
      <div className="canvas-dot-grid flex h-full flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="type-h3 text-fg">This roadmap has no tasks yet</p>
        <p className="max-w-sm type-secondary">
          Add milestones or tasks to visualize dependencies and track execution on the mind map.
        </p>
        <Button variant="primary" size="sm" onClick={onAddTask}>
          <Plus className="size-4" aria-hidden="true" />
          <span>Add task</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="h-full min-h-[420px] w-full flex-1 bg-subtle">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        minZoom={0.25}
        maxZoom={1.75}
        proOptions={{ hideAttribution: true }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="var(--canvas-dot)" />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          nodeColor={(n) => {
            const data = n.data as FlowNodeData | undefined;
            if (data?.node.status === 'completed') {
              return 'var(--status-success)';
            }
            if (data?.node.node_type === 'milestone') {
              return 'var(--accent-primary)';
            }
            return 'var(--border-strong)';
          }}
        />
      </ReactFlow>
    </div>
  );
}
