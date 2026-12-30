import * as React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  FolderKanban,
  LogOut,
  Menu,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { BrandMark } from '@/components/brand/BrandMark';
import {
  Button,
  CategoryBadge,
  SearchInput,
  SidebarNavItem,
  SidebarSection,
} from '@/components/ui';
import { useAuth } from '@/features/auth/context/AuthContext';
import { listRoadmaps } from '@/lib/api/workspaceApi';
import { CATEGORY_LABELS, type RoadmapCategory, type RoadmapSummary } from '@/types/roadmap';
import { cn } from '@/lib/utils';

const RECENT_STORAGE_KEY = 'roadmap_workspace_recent_ids_v1';

function readRecentIds(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string').slice(0, 5)
      : [];
  } catch {
    return [];
  }
}

export function recordRecentRoadmap(roadmapId: string): void {
  try {
    const next = [roadmapId, ...readRecentIds().filter((id) => id !== roadmapId)].slice(0, 5);
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export interface AppShellContextValue {
  roadmaps: RoadmapSummary[];
  loadingRoadmaps: boolean;
  roadmapsError: string | null;
  refreshRoadmaps: () => Promise<void>;
  activeCategoryFilter: RoadmapCategory | 'all';
  setActiveCategoryFilter: (cat: RoadmapCategory | 'all') => void;
}

const AppShellContext = React.createContext<AppShellContextValue | null>(null);

export function useAppShell(): AppShellContextValue {
  const ctx = React.useContext(AppShellContext);
  if (!ctx) {
    throw new Error('useAppShell must be used inside <AppShell>.');
  }
  return ctx;
}

/**
 * Persistent three-part SaaS workspace shell with collapsible left sidebar,
 * responsive mobile navigation drawer, real saved roadmaps list, categories,
 * recently opened list, settings notice, and user profile / sign-out.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, session, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { roadmapId } = useParams();

  const [collapsed, setCollapsed] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [search, setSearch] = React.useState('');
  const [activeCategoryFilter, setActiveCategoryFilter] = React.useState<RoadmapCategory | 'all'>(
    'all',
  );
  const [roadmaps, setRoadmaps] = React.useState<RoadmapSummary[]>([]);
  const [loadingRoadmaps, setLoadingRoadmaps] = React.useState(false);
  const [roadmapsError, setRoadmapsError] = React.useState<string | null>(null);
  const [settingsNotice, setSettingsNotice] = React.useState(false);
  const [recentIds, setRecentIds] = React.useState<string[]>(() =>
    typeof window !== 'undefined' ? readRecentIds() : [],
  );

  const accessToken = session?.accessToken ?? null;

  const refreshRoadmaps = React.useCallback(async () => {
    if (!accessToken) {
      return;
    }
    setLoadingRoadmaps(true);
    setRoadmapsError(null);
    try {
      const items = await listRoadmaps(accessToken);
      setRoadmaps(items);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load saved roadmaps right now.';
      setRoadmapsError(message);
    } finally {
      setLoadingRoadmaps(false);
    }
  }, [accessToken]);

  React.useEffect(() => {
    if (!accessToken) {
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const items = await listRoadmaps(accessToken);
        if (active) {
          setRoadmaps(items);
          setRoadmapsError(null);
        }
      } catch (err) {
        if (active) {
          setRoadmapsError(
            err instanceof Error ? err.message : 'Unable to load saved roadmaps right now.',
          );
        }
      } finally {
        if (active) {
          setLoadingRoadmaps(false);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [accessToken]);

  const openRoadmap = React.useCallback(
    (id: string) => {
      recordRecentRoadmap(id);
      setRecentIds(readRecentIds());
      setMobileOpen(false);
      navigate(`/app/roadmaps/${id}`);
    },
    [navigate],
  );

  const normalizedSearch = search.trim().toLowerCase();
  const filteredSidebarRoadmaps = React.useMemo(() => {
    return roadmaps.filter((item) => {
      if (item.status === 'archived') {
        return false;
      }
      if (activeCategoryFilter !== 'all' && item.category !== activeCategoryFilter) {
        return false;
      }
      if (normalizedSearch && !item.title.toLowerCase().includes(normalizedSearch)) {
        return false;
      }
      return true;
    });
  }, [activeCategoryFilter, normalizedSearch, roadmaps]);

  const recentRoadmaps = React.useMemo(() => {
    const byId = new Map(roadmaps.map((r) => [r.id, r]));
    return recentIds
      .map((id) => byId.get(id))
      .filter((item): item is RoadmapSummary => Boolean(item && item.status !== 'archived'))
      .slice(0, 3);
  }, [recentIds, roadmaps]);

  const availableCategories = React.useMemo(() => {
    const counts = new Map<RoadmapCategory, number>();
    for (const rm of roadmaps) {
      if (rm.status !== 'archived') {
        counts.set(rm.category, (counts.get(rm.category) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries());
  }, [roadmaps]);

  async function handleSignOut() {
    await signOut();
    navigate('/sign-in', { replace: true });
  }

  const contextValue = React.useMemo<AppShellContextValue>(
    () => ({
      roadmaps,
      loadingRoadmaps,
      roadmapsError,
      refreshRoadmaps,
      activeCategoryFilter,
      setActiveCategoryFilter,
    }),
    [roadmaps, loadingRoadmaps, roadmapsError, refreshRoadmaps, activeCategoryFilter],
  );

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand + Collapse button */}
      <div
        className={cn(
          'flex h-[var(--layout-topbar-h)] shrink-0 items-center border-b border-border-default px-3',
          collapsed ? 'justify-center' : 'justify-between gap-2',
        )}
      >
        <Link to="/app" className="min-w-0 rounded-[var(--radius-sm)]">
          <BrandMark size="sm" showWordmark={!collapsed} />
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((prev) => !prev)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden size-7 items-center justify-center rounded-[var(--radius-sm)] text-fg-muted hover:bg-hover hover:text-fg cursor-pointer lg:inline-flex"
        >
          {collapsed ? <ChevronRight className="size-4" /> : <ChevronLeft className="size-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="inline-flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-fg-muted hover:bg-hover hover:text-fg cursor-pointer lg:hidden"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Primary CTA */}
      <div className="shrink-0 p-3">
        <Button asChild variant="primary" size="md" fullWidth className={cn(collapsed && 'px-0')}>
          <Link to="/app/new" aria-label="New Roadmap">
            <Plus className="size-4" aria-hidden="true" />
            {!collapsed ? <span>New Roadmap</span> : null}
          </Link>
        </Button>
      </div>

      {/* Scrollable Navigation */}
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-4">
        <SidebarSection>
          <SidebarNavItem
            active={location.pathname === '/app'}
            icon={<FolderKanban />}
            onClick={() => {
              setActiveCategoryFilter('all');
              setMobileOpen(false);
              navigate('/app');
            }}
            trailing={
              !collapsed && roadmaps.length > 0 ? (
                <span className="type-meta tabular-nums">{roadmaps.length}</span>
              ) : null
            }
          >
            {!collapsed ? 'My Roadmaps' : ''}
          </SidebarNavItem>
        </SidebarSection>

        {!collapsed ? (
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            placeholder="Search roadmaps…"
            aria-label="Search saved roadmaps"
          />
        ) : null}

        {!collapsed && recentRoadmaps.length > 0 && !normalizedSearch ? (
          <SidebarSection title="Recent">
            {recentRoadmaps.map((item) => (
              <SidebarNavItem
                key={item.id}
                active={roadmapId === item.id}
                icon={<Clock />}
                onClick={() => openRoadmap(item.id)}
              >
                {item.title}
              </SidebarNavItem>
            ))}
          </SidebarSection>
        ) : null}

        {!collapsed ? (
          <SidebarSection title="Saved Roadmaps">
            {loadingRoadmaps && roadmaps.length === 0 ? (
              <p className="px-2.5 py-2 type-caption">Loading roadmaps…</p>
            ) : roadmapsError ? (
              <p className="px-2.5 py-2 type-caption text-error-text">{roadmapsError}</p>
            ) : filteredSidebarRoadmaps.length === 0 ? (
              <p className="px-2.5 py-2 type-caption">
                {roadmaps.length === 0 ? 'No saved roadmaps yet.' : 'No matching roadmaps.'}
              </p>
            ) : (
              filteredSidebarRoadmaps.map((item) => (
                <SidebarNavItem
                  key={item.id}
                  active={roadmapId === item.id}
                  onClick={() => openRoadmap(item.id)}
                  trailing={
                    <span className="type-meta tabular-nums">
                      {Math.round(item.progress.progress_pct)}%
                    </span>
                  }
                >
                  {item.title}
                </SidebarNavItem>
              ))
            )}
          </SidebarSection>
        ) : null}

        {!collapsed && availableCategories.length > 0 ? (
          <SidebarSection title="Categories">
            {availableCategories.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setActiveCategoryFilter(activeCategoryFilter === cat ? 'all' : cat);
                  navigate('/app');
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-[var(--radius-md)] px-2.5 py-1.5 text-start cursor-pointer',
                  'transition-colors hover:bg-hover',
                  activeCategoryFilter === cat && 'bg-active',
                )}
              >
                <CategoryBadge category={cat} label={CATEGORY_LABELS[cat]} />
                <span className="type-meta tabular-nums">{count}</span>
              </button>
            ))}
          </SidebarSection>
        ) : null}
      </div>

      {/* Bottom settings & profile */}
      <div className="shrink-0 border-t border-border-default p-3">
        {!collapsed && settingsNotice ? (
          <p className="mb-2 rounded-[var(--radius-md)] border border-border-default bg-surface px-2.5 py-2 type-caption">
            Full account settings and data export arrive in Milestone M6.
          </p>
        ) : null}

        <SidebarNavItem
          icon={<Settings />}
          onClick={() => setSettingsNotice((prev) => !prev)}
          className="mb-2"
        >
          {!collapsed ? 'Settings' : ''}
        </SidebarNavItem>

        <div
          className={cn(
            'flex items-center gap-2.5 rounded-[var(--radius-md)] px-2 py-1.5',
            collapsed && 'justify-center px-0',
          )}
        >
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt=""
              className="size-7 shrink-0 rounded-full border border-border-default object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[12px] font-semibold text-fg-brand-strong"
              aria-hidden="true"
            >
              {(user?.displayName || user?.email || 'U').slice(0, 1).toUpperCase()}
            </span>
          )}
          {!collapsed ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold leading-[1.3] text-fg">
                  {user?.displayName || 'Account'}
                </p>
                <p className="truncate type-meta">{user?.email ?? ''}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-fg-muted hover:bg-hover hover:text-fg cursor-pointer"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <AppShellContext.Provider value={contextValue}>
      <div className="flex h-dvh w-full overflow-hidden bg-canvas">
        {/* Desktop persistent sidebar */}
        <aside
          aria-label="Workspace navigation"
          className={cn(
            'hidden shrink-0 border-e border-border-default bg-subtle transition-[width] duration-[var(--duration-normal)] ease-[var(--ease-standard)] lg:block',
            collapsed ? 'w-[var(--layout-sidebar-collapsed-w)]' : 'w-[var(--layout-sidebar-w)]',
          )}
        >
          {sidebarContent}
        </aside>

        {/* Mobile / Tablet drawer */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-[var(--z-sidebar)] flex lg:hidden">
            <div
              className="fixed inset-0 bg-[var(--bg-overlay)]"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <aside className="relative z-10 h-full w-[min(280px,85vw)] border-e border-border-default bg-subtle shadow-lg">
              {sidebarContent}
            </aside>
          </div>
        ) : null}

        {/* Main workspace column */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Mobile top navigation trigger */}
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-border-default bg-surface px-4 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="inline-flex size-8 items-center justify-center rounded-[var(--radius-md)] text-fg hover:bg-hover cursor-pointer"
            >
              <Menu className="size-4" aria-hidden="true" />
            </button>
            <BrandMark size="sm" />
            <Button asChild variant="ghost" size="iconSm">
              <Link to="/app/new" aria-label="New Roadmap">
                <Plus className="size-4" />
              </Link>
            </Button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
        </div>
      </div>
    </AppShellContext.Provider>
  );
}
