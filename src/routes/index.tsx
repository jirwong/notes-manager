import { createFileRoute, useRouter } from '@tanstack/react-router';
import { z } from 'zod';
import { ArchiveIcon, SearchIcon, XIcon } from 'lucide-react';
import { useRef, type FormEvent } from 'react';
import { TaskFilters } from '@/components/task-filters';
import { TaskForm } from '@/components/task-form';
import { TaskItem } from '@/components/task-item';
import { getTasksFn, type OverviewResult, type TaskFilters as FilterData } from '@/lib/tasks.functions';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Input } from '@/components/ui/input';

const searchSchema = z.object({
  q: z.string().optional().catch(undefined),
  status: z.enum(['all', 'open', 'completed']).optional().catch(undefined),
  category: z.string().optional().catch(undefined),
  tag: z.string().optional().catch(undefined),
});

export const Route = createFileRoute('/')({
  validateSearch: searchSchema.parse,
  loaderDeps: ({ search }) => ({
    q: search.q,
    status: search.status,
    category: search.category,
    tag: search.tag,
  }),
  loader: async ({ deps }) => getTasksFn({ data: deps }),
  component: HomePage,
});

function HomePage() {
  const router = useRouter();
  const search = Route.useSearch();
  const result = Route.useLoaderData() as OverviewResult;

  const filters: FilterData = {
    q: search.q,
    status: search.status === 'all' ? undefined : search.status,
    category: search.category,
    tag: search.tag,
  };
  const hasFilters = Boolean(filters.q || filters.status || filters.category || filters.tag);
  const composing = useRef(false);

  if (!result.ok) {
    return (
      <main className="min-h-screen bg-background">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8">
          <span className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ArchiveIcon className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-sans text-base font-bold tracking-tight">Noted</p>
              <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Local workspace</p>
            </div>
          </span>
        </div>
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-8">
          <Empty className="min-h-72 border border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ArchiveIcon />
              </EmptyMedia>
              <EmptyTitle>Couldn’t load your items</EmptyTitle>
              <EmptyDescription>{result.error}</EmptyDescription>
            </EmptyHeader>
            <Button variant="outline" onClick={() => router.invalidate()}>
              Try again
            </Button>
          </Empty>
        </div>
      </main>
    );
  }

  const overview = result.data;
  const categories = overview.categories.map(({ name }) => name);

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || (event.nativeEvent as Event & { isComposing?: boolean }).isComposing) return;
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    router.navigate({
      to: '/',
      search: { q: q || undefined, status: filters.status, category: filters.category, tag: filters.tag },
    });
  }

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 md:px-8">
          <button
            type="button"
            onClick={() => router.navigate({ to: '/' })}
            className="flex items-center gap-3"
            aria-label="Noted home"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <ArchiveIcon className="size-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-sans text-base font-bold tracking-tight">Noted</p>
              <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Local workspace</p>
            </div>
          </button>
          <p className="hidden max-w-sm text-right text-sm text-muted-foreground md:block">
            Your notes stay on this machine, organized and close at hand.
          </p>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-6 md:px-8 md:py-8 lg:grid-cols-[220px_minmax(0,1fr)]">
        <div className="hidden lg:block">
          <div className="sticky top-6">
            <TaskFilters
              categories={overview.categories}
              tags={overview.tags}
              counts={overview.counts}
              active={filters}
            />
          </div>
        </div>
        <section className="min-w-0">
          <div className="mb-6 flex flex-col gap-2">
            <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">Personal organizer</p>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h1 className="text-balance font-sans text-3xl font-bold tracking-tight md:text-4xl">
                  Keep the loose ends together.
                </h1>
                <p className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-muted-foreground md:text-base">
                  Capture quick tasks and longer notes, then find them by category or tag.
                </p>
              </div>
              <div className="shrink-0 font-mono text-xs text-muted-foreground">
                {overview.counts.open} open · {overview.counts.completed} done
              </div>
            </div>
          </div>

          <TaskForm categories={categories} />

          <div className="mt-6 flex flex-col gap-3 rounded-xl border bg-card p-3 sm:flex-row sm:items-center">
            <form onSubmit={handleSearch} className="flex min-w-0 flex-1 items-center gap-2">
              <div className="relative flex-1">
                <SearchIcon
                  className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  name="q"
                  defaultValue={search.q}
                  placeholder="Search titles and notes"
                  className="pl-9"
                  aria-label="Search tasks"
                  onCompositionStart={() => {
                    composing.current = true;
                  }}
                  onCompositionEnd={() => {
                    composing.current = false;
                  }}
                />
              </div>
              <Button type="submit" variant="secondary">
                Search
              </Button>
            </form>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={() => router.navigate({ to: '/', search: {} })}>
                <XIcon data-icon="inline-start" />
                Clear
              </Button>
            )}
          </div>

          <div className="mt-4 lg:hidden">
            <TaskFilters
              categories={overview.categories}
              tags={overview.tags}
              counts={overview.counts}
              active={filters}
            />
          </div>

          <div className="mt-7 flex items-center justify-between gap-4 border-b pb-3">
            <h2 className="font-sans text-sm font-semibold">{hasFilters ? 'Filtered items' : 'All items'}</h2>
            <span className="font-mono text-xs text-muted-foreground">
              {overview.tasks.length} {overview.tasks.length === 1 ? 'result' : 'results'}
            </span>
          </div>

          {overview.tasks.length > 0 ? (
            <div className="mt-3 flex flex-col gap-3">
              {overview.tasks.map((task) => (
                <TaskItem task={task} categories={categories} key={task.id} />
              ))}
            </div>
          ) : (
            <Empty className="mt-4 min-h-72 border border-dashed">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ArchiveIcon />
                </EmptyMedia>
                <EmptyTitle>{hasFilters ? 'Nothing matches this view' : 'Your workspace is clear'}</EmptyTitle>
                <EmptyDescription>
                  {hasFilters
                    ? 'Try clearing a filter or searching for something else.'
                    : 'Add your first item above. It will be saved to your local SQLite database.'}
                </EmptyDescription>
              </EmptyHeader>
              {hasFilters && (
                <Button variant="outline" onClick={() => router.navigate({ to: '/', search: {} })}>
                  Clear all filters
                </Button>
              )}
            </Empty>
          )}
          <footer className="mt-10 border-t py-6 text-center font-mono text-xs text-muted-foreground">
            SQLite-backed · Built for local and self-hosted use
          </footer>
        </section>
      </div>
    </main>
  );
}
