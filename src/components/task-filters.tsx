import { Link } from '@tanstack/react-router';
import { CheckCircle2Icon, CircleIcon, InboxIcon, TagIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

type Props = {
  categories: Array<{ name: string; count: number }>;
  tags: Array<{ name: string; count: number }>;
  counts: { all: number; open: number; completed: number };
  active: { status?: string; category?: string; tag?: string; q?: string };
};

function filterSearch(active: Props['active'], next: Partial<Props['active']>) {
  const merged = { ...active, ...next };
  const search: Record<string, string> = {};
  if (merged.q) search.q = merged.q;
  if (merged.status && merged.status !== 'all') search.status = merged.status;
  if (merged.category) search.category = merged.category;
  if (merged.tag) search.tag = merged.tag;
  return search;
}

export function TaskFilters({ categories, tags, counts, active }: Props) {
  const statuses = [
    { value: 'all', label: 'All items', count: counts.all, icon: InboxIcon },
    { value: 'open', label: 'Open', count: counts.open, icon: CircleIcon },
    { value: 'completed', label: 'Completed', count: counts.completed, icon: CheckCircle2Icon },
  ];
  return (
    <aside className="flex flex-col gap-6">
      <nav aria-label="Task status" className="flex flex-col gap-1">
        <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">View</p>
        {statuses.map(({ value, label, count, icon: Icon }) => (
          <Link
            key={value}
            to="/"
            search={filterSearch(active, { status: value })}
            className={cn(
              'flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
              active.status === value &&
                'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            <span className="flex-1">{label}</span>
            <span className="font-mono text-xs opacity-70">{count}</span>
          </Link>
        ))}
      </nav>
      {categories.length > 0 && (
        <nav aria-label="Categories" className="flex flex-col gap-1">
          <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Categories</p>
          {categories.map(({ name, count }) => (
            <Link
              key={name}
              to="/"
              search={filterSearch(active, { category: active.category === name ? undefined : name, tag: undefined })}
              className={cn(
                'flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground',
                active.category === name && 'bg-muted font-medium text-foreground',
              )}
            >
              <span className="size-2 rounded-full bg-primary" />
              <span className="flex-1 truncate">{name}</span>
              <span className="font-mono text-xs">{count}</span>
            </Link>
          ))}
        </nav>
      )}
      {tags.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <TagIcon className="size-3.5" />
            Tags
          </p>
          <div className="flex flex-wrap gap-2 px-2">
            {tags.map(({ name }) => (
              <Link
                key={name}
                to="/"
                search={filterSearch(active, { tag: active.tag === name ? undefined : name, category: undefined })}
              >
                <Badge variant={active.tag === name ? 'default' : 'outline'}>#{name}</Badge>
              </Link>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
