import * as React from 'react';
import { AlertTriangle, Link2, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  Badge,
  Button,
  CompletionCircle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldWrapper,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TaskRow,
  Textarea,
} from '@/components/ui';
import type {
  Difficulty,
  NodeStatus,
  RoadmapEdge,
  RoadmapNode,
  RoadmapNodeUpdate,
  RoadmapPhase,
} from '@/types/roadmap';
import { getDependentIds, getPrerequisiteIds } from '../utils/progress';

export interface TaskInspectorProps {
  node: RoadmapNode | null;
  allNodes: RoadmapNode[];
  edges: RoadmapEdge[];
  phases: RoadmapPhase[];
  saving: boolean;
  conflictMessage: string | null;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onSave: (nodeId: string, patch: RoadmapNodeUpdate) => Promise<void>;
  onAddSubtask: (parentId: string, title: string) => Promise<void>;
  onToggleStatus: (node: RoadmapNode) => void;
  onDelete: (nodeId: string) => Promise<void>;
  onReloadRoadmap: () => Promise<void>;
}

/**
 * Contextual Right Inspector panel (docks on desktop, overlays/sheets on tablet & mobile).
 * Edits preserve user ownership metadata and send expected_version for safe concurrency.
 */
export function TaskInspector(props: TaskInspectorProps) {
  if (!props.node) {
    return null;
  }
  return (
    <TaskInspectorInner
      key={`${props.node.id}:${props.node.version}`}
      {...props}
      node={props.node}
    />
  );
}

function TaskInspectorInner({
  node,
  allNodes,
  edges,
  phases,
  saving,
  conflictMessage,
  onClose,
  onSelectNode,
  onSave,
  onAddSubtask,
  onToggleStatus,
  onDelete,
  onReloadRoadmap,
}: Omit<TaskInspectorProps, 'node'> & { node: RoadmapNode }) {
  const [title, setTitle] = React.useState(node.title);
  const [description, setDescription] = React.useState(node.description ?? '');
  const [status, setStatus] = React.useState<NodeStatus>(node.status);
  const [difficulty, setDifficulty] = React.useState<Difficulty | 'none'>(
    node.difficulty ?? 'none',
  );
  const [estimatedMinutes, setEstimatedMinutes] = React.useState(
    node.estimated_minutes ? String(node.estimated_minutes) : '',
  );
  const [dayOffset, setDayOffset] = React.useState(
    node.day_offset !== null && node.day_offset !== undefined ? String(node.day_offset + 1) : '',
  );
  const [timeOfDay, setTimeOfDay] = React.useState(node.time_of_day ?? '');
  const [recurrenceRule, setRecurrenceRule] = React.useState(node.recurrence_rule ?? '');
  const [completionCriteria, setCompletionCriteria] = React.useState(
    node.completion_criteria ?? '',
  );
  const [notes, setNotes] = React.useState(node.notes ?? '');

  const [newSubtaskTitle, setNewSubtaskTitle] = React.useState('');
  const [addingSubtask, setAddingSubtask] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const nodesById = new Map(allNodes.map((n) => [n.id, n]));
  const phaseTitle = node.phase_id
    ? (phases.find((p) => p.id === node.phase_id)?.title ?? null)
    : null;
  const prereqs = getPrerequisiteIds(node.id, edges)
    .map((id) => nodesById.get(id))
    .filter((n): n is RoadmapNode => Boolean(n));
  const dependents = getDependentIds(node.id, edges)
    .map((id) => nodesById.get(id))
    .filter((n): n is RoadmapNode => Boolean(n));
  const subtasks = allNodes.filter((n) => n.parent_node_id === node.id);

  async function handleSaveSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!node || !title.trim()) {
      return;
    }
    const minsParsed = estimatedMinutes.trim() ? Number.parseInt(estimatedMinutes, 10) : null;
    const dayParsed = dayOffset.trim() ? Math.max(0, Number.parseInt(dayOffset, 10) - 1) : null;

    await onSave(node.id, {
      title: title.trim(),
      description: description.trim() || null,
      status,
      difficulty: difficulty === 'none' ? null : difficulty,
      estimated_minutes: minsParsed && minsParsed > 0 ? minsParsed : null,
      day_offset: dayParsed !== null && !Number.isNaN(dayParsed) ? dayParsed : null,
      time_of_day: timeOfDay.trim() || null,
      recurrence_rule: recurrenceRule.trim() || null,
      completion_criteria: completionCriteria.trim() || null,
      notes: notes.trim() || null,
      expected_version: node.version,
    });
  }

  async function handleAddSubtaskSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!node || !newSubtaskTitle.trim()) {
      return;
    }
    setAddingSubtask(true);
    try {
      await onAddSubtask(node.id, newSubtaskTitle.trim());
      setNewSubtaskTitle('');
    } finally {
      setAddingSubtask(false);
    }
  }

  const content = (
    <div className="flex h-full flex-col bg-surface">
      {/* Header */}
      <div className="flex h-[var(--layout-topbar-h)] shrink-0 items-center justify-between gap-2 border-b border-border-default px-4">
        <div className="flex min-w-0 items-center gap-2">
          <CompletionCircle
            status={node.status}
            size="sm"
            onToggle={() => onToggleStatus(node)}
            label={`Toggle ${node.title}`}
          />
          <span className="truncate type-label text-fg capitalize">{node.node_type} details</span>
          <span className="type-meta tabular-nums">v{node.version}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="inline-flex size-8 items-center justify-center rounded-[var(--radius-md)] text-fg-muted hover:bg-hover hover:text-fg cursor-pointer"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {conflictMessage ? (
          <div
            role="alert"
            className="mb-4 flex flex-col gap-2 rounded-[var(--radius-md)] border border-warning-border bg-warning-bg p-3 text-[12px] text-warning-text"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{conflictMessage}</span>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void onReloadRoadmap()}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              <span>Reload latest</span>
            </Button>
          </div>
        ) : null}

        <form id="task-inspector-form" onSubmit={handleSaveSubmit} className="flex flex-col gap-4">
          <FieldWrapper id="insp-title" label="Title" required>
            <Input
              id="insp-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </FieldWrapper>

          <div className="grid grid-cols-2 gap-3">
            <FieldWrapper id="insp-status" label="Status">
              <Select value={status} onValueChange={(v) => setStatus(v as NodeStatus)}>
                <SelectTrigger id="insp-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todo">To do</SelectItem>
                  <SelectItem value="in_progress">In progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="skipped">Skipped</SelectItem>
                </SelectContent>
              </Select>
            </FieldWrapper>

            <FieldWrapper id="insp-difficulty" label="Difficulty">
              <Select
                value={difficulty}
                onValueChange={(v) => setDifficulty(v as Difficulty | 'none')}
              >
                <SelectTrigger id="insp-difficulty">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  <SelectItem value="easy">Easy</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="hard">Hard</SelectItem>
                </SelectContent>
              </Select>
            </FieldWrapper>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <FieldWrapper id="insp-minutes" label="Est. mins">
              <Input
                id="insp-minutes"
                type="number"
                min={1}
                placeholder="45"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
              />
            </FieldWrapper>
            <FieldWrapper id="insp-day" label="Day #">
              <Input
                id="insp-day"
                type="number"
                min={1}
                placeholder="—"
                value={dayOffset}
                onChange={(e) => setDayOffset(e.target.value)}
              />
            </FieldWrapper>
            <FieldWrapper id="insp-time" label="Time">
              <Input
                id="insp-time"
                type="time"
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(e.target.value)}
              />
            </FieldWrapper>
          </div>

          <FieldWrapper id="insp-recurrence" label="Recurrence">
            <Input
              id="insp-recurrence"
              placeholder="Optional (e.g. Daily, Mon/Wed/Fri)"
              value={recurrenceRule}
              onChange={(e) => setRecurrenceRule(e.target.value)}
            />
          </FieldWrapper>

          <FieldWrapper id="insp-desc" label="Description">
            <Textarea
              id="insp-desc"
              rows={3}
              placeholder="Add context or steps…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FieldWrapper>

          <FieldWrapper id="insp-criteria" label="Completion criteria">
            <Textarea
              id="insp-criteria"
              rows={2}
              placeholder="How will you know this is done?"
              value={completionCriteria}
              onChange={(e) => setCompletionCriteria(e.target.value)}
            />
          </FieldWrapper>

          <FieldWrapper id="insp-notes" label="Notes">
            <Textarea
              id="insp-notes"
              rows={3}
              placeholder="Personal notes are protected from silent AI overwrites."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </FieldWrapper>
        </form>

        {/* Subtasks */}
        <section className="mt-6 border-t border-border-subtle pt-4">
          <h3 className="type-label text-fg">Subtasks ({subtasks.length})</h3>
          {subtasks.length > 0 ? (
            <div className="mt-2 flex flex-col gap-1">
              {subtasks.map((sub) => (
                <TaskRow
                  key={sub.id}
                  title={sub.title}
                  status={sub.status}
                  onToggleStatus={() => onToggleStatus(sub)}
                  onSelect={() => onSelectNode(sub.id)}
                />
              ))}
            </div>
          ) : (
            <p className="mt-1 type-caption">No subtasks yet.</p>
          )}
          <form onSubmit={handleAddSubtaskSubmit} className="mt-2.5 flex items-center gap-2">
            <Input
              placeholder="Add subtask…"
              value={newSubtaskTitle}
              onChange={(e) => setNewSubtaskTitle(e.target.value)}
              aria-label="New subtask title"
            />
            <Button
              type="submit"
              variant="secondary"
              size="icon"
              loading={addingSubtask}
              aria-label="Add subtask"
            >
              <Plus className="size-4" />
            </Button>
          </form>
        </section>

        {/* Phase / Prerequisites / Dependents / Source refs */}
        <section className="mt-6 flex flex-col gap-4 border-t border-border-subtle pt-4">
          {phaseTitle ? (
            <div>
              <p className="type-meta uppercase">Phase / Milestone</p>
              <Badge variant="neutral" className="mt-1">
                {phaseTitle}
              </Badge>
            </div>
          ) : null}

          {prereqs.length > 0 ? (
            <div>
              <p className="type-meta uppercase">Prerequisites</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {prereqs.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectNode(p.id)}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-border-default bg-subtle px-2 py-1 text-[12px] text-fg hover:border-accent cursor-pointer"
                  >
                    <Link2 className="size-3 text-fg-muted" aria-hidden="true" />
                    <span className="truncate max-w-[180px]">{p.title}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {dependents.length > 0 ? (
            <div>
              <p className="type-meta uppercase">Unlocks</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {dependents.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onSelectNode(d.id)}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-border-default bg-subtle px-2 py-1 text-[12px] text-fg hover:border-accent cursor-pointer"
                  >
                    <span className="truncate max-w-[180px]">{d.title}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {node.source_refs.length > 0 ? (
            <div>
              <p className="type-meta uppercase">Source References</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {node.source_refs.map((ref) => (
                  <span
                    key={ref}
                    className="rounded-[var(--radius-sm)] bg-muted px-2 py-0.5 font-mono text-[11px] text-fg-secondary"
                  >
                    {ref}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </div>

      {/* Footer Actions */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-default bg-subtle px-4 py-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setConfirmDelete(true)}
          className="text-error-text hover:bg-error-bg hover:text-error-text"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span>Delete</span>
        </Button>
        <Button
          type="submit"
          form="task-inspector-form"
          variant="primary"
          size="sm"
          loading={saving}
        >
          Save changes
        </Button>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete task?</DialogTitle>
            <DialogDescription>
              This permanently removes “{node.title}” and any child subtasks.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                setConfirmDelete(false);
                await onDelete(node.id);
              }}
            >
              Delete task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  return (
    <>
      {/* Desktop docked panel */}
      <aside
        aria-label="Task inspector"
        className="hidden h-full w-[var(--layout-details-w)] shrink-0 border-s border-border-default xl:block"
      >
        {content}
      </aside>

      {/* Tablet / Mobile overlay drawer / bottom sheet */}
      <div className="fixed inset-0 z-[var(--z-popover)] flex items-end justify-end bg-[var(--bg-overlay)] sm:items-stretch xl:hidden">
        <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
        <aside
          aria-label="Task inspector"
          className="relative z-10 h-[85dvh] w-full overflow-hidden rounded-t-[var(--radius-xl)] border-t border-border-default bg-surface shadow-lg sm:h-full sm:w-[var(--layout-details-w)] sm:rounded-none sm:border-s sm:border-t-0"
        >
          {content}
        </aside>
      </div>
    </>
  );
}
