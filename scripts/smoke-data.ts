import os from 'node:os';
import path from 'node:path';
import { mkdtempSync } from 'node:fs';

const dir = mkdtempSync(path.join(os.tmpdir(), 'tasks-smoke-'));
process.env.SQLITE_PATH = path.join(dir, 'smoke.db');

const { createTask, updateTask, toggleTask, deleteTask, getTaskOverview } = await import('../src/lib/tasks.server.ts');

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(`SMOKE FAIL: ${message}`);
}

createTask({ title: '  Buy milk  ', notes: '2%', category: 'Errands', tags: ['Groceries', 'groceries', 'Weekly'] });
createTask({ title: 'Write docs', notes: 'Draft the README', category: 'Work', tags: ['Docs'] });

let overview = getTaskOverview({});
assert(overview.tasks.length === 2, `expected 2 tasks, got ${overview.tasks.length}`);
assert(overview.tasks[0].title === 'Write docs', 'newest task should sort first');
assert(overview.tasks[0].category === 'Work', 'category should round-trip');
assert(overview.tasks[0].tags.join(',') === 'Docs', 'tags should round-trip');
assert(
  overview.tasks.some((t) => t.title === 'Buy milk'),
  'title should be trimmed on write',
);
assert(
  overview.tags.some((tag) => tag.name === 'groceries'),
  'duplicate tags are stored once, lowercased',
);
assert(overview.counts.all === 2 && overview.counts.open === 2 && overview.counts.completed === 0, 'counts');

overview = getTaskOverview({ tag: 'docs' });
assert(overview.tasks.length === 1 && overview.tasks[0].title === 'Write docs', 'tag filter (case-insensitive)');

overview = getTaskOverview({ category: 'errands' });
assert(overview.tasks.length === 1 && overview.tasks[0].title === 'Buy milk', 'category filter (case-insensitive)');

overview = getTaskOverview({ q: 'milk' });
assert(overview.tasks.length === 1 && overview.tasks[0].title === 'Buy milk', 'search by title');

overview = getTaskOverview({ q: 'draft' });
assert(overview.tasks.length === 1 && overview.tasks[0].title === 'Write docs', 'search by notes');

const docsId = overview.tasks[0].id;
toggleTask(docsId);
overview = getTaskOverview({});
assert(overview.counts.completed === 1 && overview.counts.open === 1, 'toggle marks complete');

toggleTask(docsId);
overview = getTaskOverview({});
assert(overview.counts.completed === 0 && overview.counts.open === 2, 'toggle reopens');

updateTask(docsId, { title: 'Write docs v2', notes: 'Updated', category: 'Open Source', tags: ['Renamed', 'Notes'] });
overview = getTaskOverview({ q: 'v2' });
assert(overview.tasks.length === 1, 'update changes title');
assert(overview.tasks[0].tags.join(',') === 'Notes,Renamed', 'update replaces the old tag set');
assert(!overview.tasks[0].tags.includes('Docs'), 'update replaces the old tag set');

deleteTask(docsId);
overview = getTaskOverview({});
assert(overview.tasks.length === 1, 'delete removes task');

console.log('SMOKE OK');
