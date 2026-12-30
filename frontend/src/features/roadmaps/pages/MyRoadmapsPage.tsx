import * as React from 'react';
import { Archive, MoreHorizontal, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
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
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { useAuth } from '@/features/auth/context/AuthContext';
import { useAppShell } from '@/features/workspace/components/AppShell';
import { deleteRoadmap, updateRoadmap } from '@/lib/api/workspaceApi';
import {
  CATEGORY_LABELS,
  PLANNING_MODE_LABELS,
  type RoadmapCategory,
  type RoadmapSummary,
} from '@/types/roadmap';

type SortMode = 'updated' | 'title' | 'progress';

export function MyRoadmapsPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const {
    roadmaps,
    loadingRoadmaps,
    roadmapsError,
    refreshRoadmaps,
    activeCategoryFilter,
    setActiveCategoryFilter,
  } = useAppShell();

  const [query, setQuery] = React.useState('');
  const [sortBy, setSortBy] = React.useState<SortMode>('updated');
  const [showArchived, setShowArchived] = React.useState(false);

  const [renaming, setRenaming] = React.useState<RoadmapSummary | null>(null);
  const [renameTitle, setRenameTitle] = React.useState('');
  const [deleting, setDeleting] = React.useState<RoadmapSummary | null>(null);
  const [mutating, setMutating] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const visibleRoadmaps = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = roadmaps.filter((rm) => {
      if (!showArchived && rm.status === 'archived') {
        return false;
      }
      if (activeCategoryFilter !== 'all' && rm.category !== activeCategoryFilter) {
        return false;
      }
      if (
        q &&
        !rm.title.toLowerCase().includes(q) &&
        !(rm.description ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === 'progress') {
        return b.progress.progress_pct - a.progress.progress_pct;
      }
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
  }, [activeCategoryFilter, query, roadmaps, showArchived, sortBy]);

  async function handleRenameSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!renaming || !session?.accessToken || !renameTitle.trim()) {
      return;
    }
    setMutating(true);
    setActionError(null);
    try {
      await updateRoadmap(session.accessToken, renaming.id, { title: renameTitle.trim() });
      await refreshRoadmaps();
      setRenaming(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to rename roadmap.');
    } finally {
      setMutating(false);
    }
  }

  async function handleToggleArchive(rm: RoadmapSummary) {
    if (!session?.accessToken) {
      return;
    }
    setActionError(null);
    try {
      await updateRoadmap(session.accessToken, rm.id, {
        status: rm.status === 'archived' ? 'active' : 'archived',
      });
      await refreshRoadmaps();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update roadmap status.');
    }
  }

  async function handleConfirmDelete() {
    if (!deleting || !session?.accessToken) {
      return;
    }
    setMutating(true);
    setActionError(null);
    try {
      await deleteRoadmap(session.accessToken, deleting.id);
      await refreshRoadmaps();
      setDeleting(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete roadmap.');
    } finally {
      setMutating(false);
    }
  }

  return (
    <main className="flex-1 overflow-y-auto bg-canvas">
      <div className="mx-auto flex w-full max-w-[var(--layout-content-max)] flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="type-h1 text-fg">My Roadmaps</h1>
            <p className="mt-1 type-secondary">
              Organize goals, documents, routines, and projects in one structured workspace.
            </p>
          </div>
          <Button asChild variant="primary">
            <Link to="/app/new">
              <Plus className="size-4" aria-hidden="true" />
              <span>New Roadmap</span>
            </Link>
          </Button>
        </header>

        {actionError ? (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-error-border bg-error-bg px-3.5 py-2.5 text-[13px] text-error-text"
          >
            {actionError}
          </div>
        ) : null}

        {/* Filter & Search bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="w-full sm:max-w-xs">
              <SearchInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onClear={() => setQuery('')}
                placeholder="Filter roadmaps…"
                aria-label="Filter roadmaps"
              />
            </div>
            <div className="w-full sm:w-44">
              <Select
                value={activeCategoryFilter}
                onValueChange={(v) => setActiveCategoryFilter(v as RoadmapCategory | 'all')}
              >
                <SelectTrigger aria-label="Filter by category">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-44">
              <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortMode)}>
                <SelectTrigger aria-label="Sort roadmaps">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated">Recently updated</SelectItem>
                  <SelectItem value="title">Title (A–Z)</SelectItem>
                  <SelectItem value="progress">Progress (high–low)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button
            variant={showArchived ? 'soft' : 'ghost'}
            size="sm"
            onClick={() => setShowArchived((prev) => !prev)}
          >
            <Archive className="size-3.5" aria-hidden="true" />
            <span>{showArchived ? 'Showing archived' : 'Show archived'}</span>
          </Button>
        </div>

        {/* Content states */}
        {loadingRoadmaps && roadmaps.length === 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-[var(--radius-lg)] border border-border-default bg-subtle"
              />
            ))}
          </div>
        ) : roadmapsError ? (
          <Card>
            <CardHeader>
              <CardTitle>Unable to load roadmaps</CardTitle>
              <CardDescription>{roadmapsError}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="secondary" onClick={() => void refreshRoadmaps()}>
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : visibleRoadmaps.length === 0 ? (
          <Card className="border-dashed bg-subtle">
            <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
              <span className="inline-flex size-11 items-center justify-center rounded-[var(--radius-lg)] bg-accent-soft text-accent">
                <Sparkles className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h2 className="type-h3 text-fg">
                  {roadmaps.length === 0
                    ? 'Create your first roadmap'
                    : 'No roadmaps match your filters'}
                </h2>
                <p className="mt-1 max-w-md type-secondary">
                  {roadmaps.length === 0
                    ? 'Paste notes, upload a PDF or DOCX syllabus, or describe a goal to generate a structured roadmap draft.'
                    : 'Try clearing your search or selecting a different category.'}
                </p>
              </div>
              {roadmaps.length === 0 ? (
                <Button asChild variant="primary" className="mt-1">
                  <Link to="/app/new">
                    <Plus className="size-4" aria-hidden="true" />
                    <span>New Roadmap</span>
                  </Link>
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQuery('');
                    setActiveCategoryFilter('all');
                  }}
                >
                  Clear filters
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleRoadmaps.map((rm) => (
              <Card
                key={rm.id}
                className="flex flex-col justify-between transition-[border-color,box-shadow] duration-[var(--duration-fast)] hover:border-border-strong hover:shadow-sm"
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <CategoryBadge category={rm.category} />
                      {rm.status === 'draft' ? <Badge variant="warning">Draft</Badge> : null}
                      {rm.status === 'archived' ? <Badge variant="neutral">Archived</Badge> : null}
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="iconSm"
                          aria-label={`Actions for ${rm.title}`}
                        >
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            setRenameTitle(rm.title);
                            setRenaming(rm);
                          }}
                        >
                          <Pencil />
                          <span>Rename</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => void handleToggleArchive(rm)}>
                          <Archive />
                          <span>{rm.status === 'archived' ? 'Unarchive' : 'Archive'}</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onSelect={() => setDeleting(rm)}>
                          <Trash2 />
                          <span>Delete</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/app/roadmaps/${rm.id}`)}
                    className="mt-2 text-start cursor-pointer"
                  >
                    <CardTitle className="line-clamp-1 hover:text-fg-brand transition-colors">
                      {rm.title}
                    </CardTitle>
                    {rm.description ? (
                      <CardDescription className="mt-1 line-clamp-2">
                        {rm.description}
                      </CardDescription>
                    ) : null}
                  </button>
                </CardHeader>

                <CardContent className="flex flex-col gap-3 pt-2">
                  <ProgressBar
                    value={rm.progress.progress_pct}
                    label={`${rm.progress.completed_nodes}/${rm.progress.total_nodes} tasks`}
                    showValue
                    size="sm"
                  />
                  <div className="flex items-center justify-between border-t border-border-subtle pt-2.5 type-meta">
                    <span>{PLANNING_MODE_LABELS[rm.planning_mode]}</span>
                    <span className="tabular-nums">
                      {new Date(rm.updated_at).toLocaleDateString()}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Rename Dialog */}
      <Dialog open={Boolean(renaming)} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename roadmap</DialogTitle>
            <DialogDescription>Give this roadmap a clearer title.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameSubmit} className="mt-4 flex flex-col gap-4">
            <FieldWrapper id="rename-title" label="Title" required>
              <Input
                id="rename-title"
                value={renameTitle}
                onChange={(e) => setRenameTitle(e.target.value)}
                required
                autoFocus
              />
            </FieldWrapper>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setRenaming(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={mutating}>
                Save title
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete roadmap?</DialogTitle>
            <DialogDescription>
              This permanently removes “{deleting?.title}” and all its milestones, tasks, and notes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={mutating} onClick={handleConfirmDelete}>
              Delete permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
