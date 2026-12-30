import * as React from 'react';
import {
  Archive,
  Download,
  GitBranch,
  History,
  List,
  Loader2,
  Map,
  MoreHorizontal,
  Pencil,
  Plus,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Button,
  CategoryBadge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  FieldWrapper,
  Input,
  ProgressBar,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ViewSelector,
} from '@/components/ui';
import { useAuth } from '@/features/auth/context/AuthContext';
import { ApiError } from '@/lib/api/client';
import {
  createNode,
  deleteNode,
  deleteRoadmap,
  getRoadmapDetail,
  updateNode,
  updateRoadmap,
} from '@/lib/api/workspaceApi';
import type { NodeType, RoadmapDetail, RoadmapNode, RoadmapNodeUpdate } from '@/types/roadmap';
import { useAppShell } from '../components/AppShell';
import { ExportDialog } from '../components/ExportDialog';
import { NextUpCard } from '../components/NextUpCard';
import { ReassessDialog } from '../components/ReassessDialog';
import { ShareDialog } from '../components/ShareDialog';
import { TaskInspector } from '../components/TaskInspector';
import { VersionHistoryDialog } from '../components/VersionHistoryDialog';
import {
  computeWorkspaceProgress,
  findNextActionableTask,
  formatDuration,
} from '../utils/progress';
import { RoadmapList } from '../views/list/RoadmapList';
import { RoadmapMindMap } from '../views/mindmap/RoadmapMindMap';
import { RoadmapTimeline } from '../views/timeline/RoadmapTimeline';

type WorkspaceView = 'mindmap' | 'timeline' | 'list';

const VIEW_OPTIONS = [
  { value: 'mindmap' as const, label: 'Mind Map', icon: <GitBranch /> },
  { value: 'timeline' as const, label: 'Timeline', icon: <Map /> },
  { value: 'list' as const, label: 'List', icon: <List /> },
];

export function RoadmapWorkspacePage() {
  const { roadmapId } = useParams<{ roadmapId: string }>();
  const { session } = useAuth();
  const navigate = useNavigate();
  const { refreshRoadmaps } = useAppShell();

  const [roadmap, setRoadmap] = React.useState<RoadmapDetail | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [view, setView] = React.useState<WorkspaceView>('mindmap');
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>(null);
  const [savingNode, setSavingNode] = React.useState(false);
  const [conflictMessage, setConflictMessage] = React.useState<string | null>(null);
  const [bannerError, setBannerError] = React.useState<string | null>(null);

  // Add Task dialog
  const [addOpen, setAddOpen] = React.useState(false);
  const [newTaskTitle, setNewTaskTitle] = React.useState('');
  const [newTaskType, setNewTaskType] = React.useState<NodeType>('task');
  const [newTaskPhaseId, setNewTaskPhaseId] = React.useState<string>('none');
  const [creatingTask, setCreatingTask] = React.useState(false);

  // Rename / Delete / M6 dialogs
  const [renameOpen, setRenameOpen] = React.useState(false);
  const [renameTitle, setRenameTitle] = React.useState('');
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [exportOpen, setExportOpen] = React.useState(false);
  const [reassessOpen, setReassessOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);

  const accessToken = session?.accessToken ?? null;

  const loadRoadmap = React.useCallback(async () => {
    if (!roadmapId || !accessToken) {
      return;
    }
    setLoading(true);
    setError(null);
    setConflictMessage(null);
    try {
      const detail = await getRoadmapDetail(accessToken, roadmapId);
      setRoadmap(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load roadmap.');
    } finally {
      setLoading(false);
    }
  }, [roadmapId, accessToken]);

  React.useEffect(() => {
    if (!roadmapId || !accessToken) {
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const detail = await getRoadmapDetail(accessToken, roadmapId);
        if (active) {
          setRoadmap(detail);
          setError(null);
          setConflictMessage(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load roadmap.');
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
  }, [roadmapId, accessToken]);

  const progress = React.useMemo(() => {
    if (!roadmap) {
      return null;
    }
    return computeWorkspaceProgress(roadmap.nodes, roadmap.phases, roadmap.planning_mode);
  }, [roadmap]);

  const nextActionable = React.useMemo(() => {
    if (!roadmap) {
      return null;
    }
    return findNextActionableTask(roadmap.nodes, roadmap.edges, roadmap.phases);
  }, [roadmap]);

  const selectedNode = React.useMemo(
    () => roadmap?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [roadmap, selectedNodeId],
  );

  // Optimistic toggle with rollback on failure and expected_version protection
  const handleToggleStatus = React.useCallback(
    async (node: RoadmapNode) => {
      if (!roadmap || !accessToken) {
        return;
      }
      const nextStatus = node.status === 'completed' ? 'todo' : 'completed';
      const previousNodes = roadmap.nodes;

      setBannerError(null);
      setConflictMessage(null);
      setRoadmap((prev) =>
        prev
          ? {
              ...prev,
              nodes: prev.nodes.map((n) => (n.id === node.id ? { ...n, status: nextStatus } : n)),
            }
          : prev,
      );

      try {
        const updated = await updateNode(accessToken, roadmap.id, node.id, {
          status: nextStatus,
          expected_version: node.version,
        });
        setRoadmap((prev) =>
          prev
            ? { ...prev, nodes: prev.nodes.map((n) => (n.id === updated.id ? updated : n)) }
            : prev,
        );
        void refreshRoadmaps();
      } catch (err) {
        // Safe rollback on failure
        setRoadmap((prev) => (prev ? { ...prev, nodes: previousNodes } : prev));
        if (err instanceof ApiError && err.status === 409) {
          setConflictMessage(err.message);
          setSelectedNodeId(node.id);
        } else {
          setBannerError(err instanceof Error ? err.message : 'Unable to update task status.');
        }
      }
    },
    [refreshRoadmaps, roadmap, accessToken],
  );

  const handleSaveNode = React.useCallback(
    async (nodeId: string, patch: RoadmapNodeUpdate) => {
      if (!roadmap || !accessToken) {
        return;
      }
      setSavingNode(true);
      setBannerError(null);
      setConflictMessage(null);
      try {
        const updated = await updateNode(accessToken, roadmap.id, nodeId, patch);
        setRoadmap((prev) =>
          prev
            ? { ...prev, nodes: prev.nodes.map((n) => (n.id === updated.id ? updated : n)) }
            : prev,
        );
        void refreshRoadmaps();
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          setConflictMessage(err.message);
        } else {
          setBannerError(err instanceof Error ? err.message : 'Unable to save task changes.');
        }
      } finally {
        setSavingNode(false);
      }
    },
    [refreshRoadmaps, roadmap, accessToken],
  );

  const handleAddSubtask = React.useCallback(
    async (parentId: string, title: string) => {
      if (!roadmap || !accessToken) {
        return;
      }
      const parent = roadmap.nodes.find((n) => n.id === parentId);
      setBannerError(null);
      try {
        const created = await createNode(accessToken, roadmap.id, {
          parent_node_id: parentId,
          phase_id: parent?.phase_id ?? null,
          title,
          node_type: 'task',
          sort_order: roadmap.nodes.length,
        });
        setRoadmap((prev) => (prev ? { ...prev, nodes: [...prev.nodes, created] } : prev));
        void refreshRoadmaps();
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Unable to add subtask.');
      }
    },
    [refreshRoadmaps, roadmap, accessToken],
  );

  const handleDeleteNode = React.useCallback(
    async (nodeId: string) => {
      if (!roadmap || !accessToken) {
        return;
      }
      setBannerError(null);
      try {
        await deleteNode(accessToken, roadmap.id, nodeId);
        setRoadmap((prev) =>
          prev
            ? {
                ...prev,
                nodes: prev.nodes.filter((n) => n.id !== nodeId && n.parent_node_id !== nodeId),
                edges: prev.edges.filter(
                  (e) => e.source_node_id !== nodeId && e.target_node_id !== nodeId,
                ),
              }
            : prev,
        );
        if (selectedNodeId === nodeId) {
          setSelectedNodeId(null);
        }
        void refreshRoadmaps();
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Unable to delete task.');
      }
    },
    [refreshRoadmaps, roadmap, selectedNodeId, accessToken],
  );

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!roadmap || !session?.accessToken || !newTaskTitle.trim()) {
      return;
    }
    setCreatingTask(true);
    setBannerError(null);
    try {
      const created = await createNode(session.accessToken, roadmap.id, {
        title: newTaskTitle.trim(),
        node_type: newTaskType,
        phase_id: newTaskPhaseId === 'none' ? null : newTaskPhaseId,
        sort_order: roadmap.nodes.length,
      });
      setRoadmap((prev) => (prev ? { ...prev, nodes: [...prev.nodes, created] } : prev));
      setSelectedNodeId(created.id);
      setNewTaskTitle('');
      setAddOpen(false);
      void refreshRoadmaps();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setCreatingTask(false);
    }
  }

  async function handleRenameRoadmap(e: React.FormEvent) {
    e.preventDefault();
    if (!roadmap || !session?.accessToken || !renameTitle.trim()) {
      return;
    }
    try {
      const updated = await updateRoadmap(session.accessToken, roadmap.id, {
        title: renameTitle.trim(),
      });
      setRoadmap((prev) => (prev ? { ...prev, title: updated.title } : prev));
      setRenameOpen(false);
      void refreshRoadmaps();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to rename roadmap.');
    }
  }

  async function handleArchiveRoadmap() {
    if (!roadmap || !session?.accessToken) {
      return;
    }
    try {
      const nextStatus = roadmap.status === 'archived' ? 'active' : 'archived';
      await updateRoadmap(session.accessToken, roadmap.id, { status: nextStatus });
      setRoadmap((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      void refreshRoadmaps();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to update roadmap status.');
    }
  }

  async function handleDeleteRoadmap() {
    if (!roadmap || !session?.accessToken) {
      return;
    }
    try {
      await deleteRoadmap(session.accessToken, roadmap.id);
      await refreshRoadmaps();
      navigate('/app', { replace: true });
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to delete roadmap.');
    }
  }

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 bg-canvas">
        <Loader2 className="size-5 animate-spin text-accent" aria-hidden="true" />
        <p className="type-secondary">Loading roadmap workspace…</p>
      </div>
    );
  }

  if (error || !roadmap || !progress || !nextActionable) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-canvas px-6 text-center">
        <p className="type-h2 text-fg">Unable to open roadmap</p>
        <p className="max-w-md type-secondary">{error ?? 'Roadmap not found.'}</p>
        <div className="flex gap-2">
          <Button asChild variant="secondary">
            <Link to="/app">Back to My Roadmaps</Link>
          </Button>
          <Button variant="primary" onClick={() => void loadRoadmap()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  const totalEst = formatDuration(progress.totalEstimatedMinutes);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-canvas">
      {/* Central workspace column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Header */}
        <header className="shrink-0 border-b border-border-default bg-surface px-5 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate type-h2 text-fg">{roadmap.title}</h1>
                <CategoryBadge category={roadmap.category} />
                {roadmap.status === 'draft' ? <Badge variant="warning">Draft</Badge> : null}
                {roadmap.status === 'archived' ? <Badge variant="neutral">Archived</Badge> : null}
              </div>
              {roadmap.description ? (
                <p className="mt-0.5 line-clamp-1 type-secondary">{roadmap.description}</p>
              ) : null}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Add task</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="iconSm" aria-label="Roadmap actions">
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setShareOpen(true)}>
                    <Share2 />
                    <span>Share</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setExportOpen(true)}>
                    <Download />
                    <span>Export</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setReassessOpen(true)}>
                    <Sparkles />
                    <span>AI Reassess</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setHistoryOpen(true)}>
                    <History />
                    <span>Version history</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onSelect={() => {
                      setRenameTitle(roadmap.title);
                      setRenameOpen(true);
                    }}
                  >
                    <Pencil />
                    <span>Rename</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void handleArchiveRoadmap()}>
                    <Archive />
                    <span>{roadmap.status === 'archived' ? 'Unarchive' : 'Archive'}</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => setDeleteOpen(true)}>
                    <Trash2 />
                    <span>Delete roadmap</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Progress + View selector strip */}
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-44">
                <ProgressBar
                  value={progress.progressPct}
                  label={`${progress.periodLabel} · ${progress.completedTasks}/${progress.totalTasks}`}
                  showValue
                  size="sm"
                />
              </div>
              {progress.totalMilestones > 0 ? (
                <span className="type-caption tabular-nums">
                  {progress.completedMilestones}/{progress.totalMilestones} milestones
                </span>
              ) : null}
              {totalEst ? (
                <span className="type-caption tabular-nums">{totalEst} total</span>
              ) : null}
            </div>

            <ViewSelector options={VIEW_OPTIONS} value={view} onChange={setView} />
          </div>
        </header>

        {bannerError ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 border-b border-error-border bg-error-bg px-5 py-2 text-[12px] text-error-text sm:px-6"
          >
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="font-medium underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        <NextUpCard next={nextActionable} onOpenTask={setSelectedNodeId} />

        {/* Active synchronized view */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {view === 'mindmap' ? (
            <RoadmapMindMap
              nodes={roadmap.nodes}
              edges={roadmap.edges}
              phases={roadmap.phases}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              onToggleStatus={(n) => void handleToggleStatus(n)}
              onAddTask={() => setAddOpen(true)}
            />
          ) : null}
          {view === 'timeline' ? (
            <RoadmapTimeline
              nodes={roadmap.nodes}
              edges={roadmap.edges}
              phases={roadmap.phases}
              planningMode={roadmap.planning_mode}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              onToggleStatus={(n) => void handleToggleStatus(n)}
              onAddTask={() => setAddOpen(true)}
            />
          ) : null}
          {view === 'list' ? (
            <RoadmapList
              nodes={roadmap.nodes}
              edges={roadmap.edges}
              phases={roadmap.phases}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              onToggleStatus={(n) => void handleToggleStatus(n)}
              onAddTask={() => setAddOpen(true)}
            />
          ) : null}
        </div>
      </div>

      {/* Synchronized Right Task Inspector */}
      <TaskInspector
        node={selectedNode}
        allNodes={roadmap.nodes}
        edges={roadmap.edges}
        phases={roadmap.phases}
        saving={savingNode}
        conflictMessage={conflictMessage}
        onClose={() => {
          setSelectedNodeId(null);
          setConflictMessage(null);
        }}
        onSelectNode={setSelectedNodeId}
        onSave={handleSaveNode}
        onAddSubtask={handleAddSubtask}
        onToggleStatus={(n) => void handleToggleStatus(n)}
        onDelete={handleDeleteNode}
        onReloadRoadmap={loadRoadmap}
      />

      {/* Add Task Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add task</DialogTitle>
            <DialogDescription>Create a new task, milestone, or recurring item.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="mt-4 flex flex-col gap-4">
            <FieldWrapper id="new-task-title" label="Title" required>
              <Input
                id="new-task-title"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="What needs to get done?"
                required
                autoFocus
              />
            </FieldWrapper>
            <div className="grid grid-cols-2 gap-3">
              <FieldWrapper id="new-task-type" label="Type">
                <Select value={newTaskType} onValueChange={(v) => setNewTaskType(v as NodeType)}>
                  <SelectTrigger id="new-task-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="task">Task</SelectItem>
                    <SelectItem value="milestone">Milestone</SelectItem>
                    <SelectItem value="recurring">Recurring</SelectItem>
                    <SelectItem value="note">Note</SelectItem>
                  </SelectContent>
                </Select>
              </FieldWrapper>
              <FieldWrapper id="new-task-phase" label="Phase">
                <Select value={newTaskPhaseId} onValueChange={setNewTaskPhaseId}>
                  <SelectTrigger id="new-task-phase">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {roadmap.phases.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FieldWrapper>
            </div>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setAddOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={creatingTask}>
                Add task
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rename Roadmap Dialog */}
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename roadmap</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRenameRoadmap} className="mt-4 flex flex-col gap-4">
            <FieldWrapper id="ws-rename-title" label="Title" required>
              <Input
                id="ws-rename-title"
                value={renameTitle}
                onChange={(e) => setRenameTitle(e.target.value)}
                required
                autoFocus
              />
            </FieldWrapper>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setRenameOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* M6 Dialogs: Share, Export, Reassess, Version History */}
      {accessToken ? (
        <>
          <ShareDialog
            open={shareOpen}
            onOpenChange={setShareOpen}
            accessToken={accessToken}
            roadmapId={roadmap.id}
            roadmapTitle={roadmap.title}
          />
          <ExportDialog
            open={exportOpen}
            onOpenChange={setExportOpen}
            accessToken={accessToken}
            roadmapId={roadmap.id}
            roadmapTitle={roadmap.title}
          />
          <ReassessDialog
            open={reassessOpen}
            onOpenChange={setReassessOpen}
            accessToken={accessToken}
            roadmapId={roadmap.id}
            onApplied={async () => {
              await loadRoadmap();
              void refreshRoadmaps();
            }}
          />
          <VersionHistoryDialog
            open={historyOpen}
            onOpenChange={setHistoryOpen}
            accessToken={accessToken}
            roadmapId={roadmap.id}
            onRestored={async () => {
              await loadRoadmap();
              void refreshRoadmaps();
            }}
          />
        </>
      ) : null}

      {/* Delete Roadmap Dialog */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete roadmap?</DialogTitle>
            <DialogDescription>
              This permanently removes “{roadmap.title}” and all tasks, subtasks, and notes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteRoadmap}>
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
