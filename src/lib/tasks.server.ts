import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

export type Task = {
  id: number;
  title: string;
  notes: string;
  category: string | null;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
  tags: string[];
};

export type TaskFilters = {
  q?: string;
  status?: 'all' | 'open' | 'completed';
  category?: string;
  tag?: string;
};

export type TaskOverview = {
  tasks: Task[];
  categories: Array<{ name: string; count: number }>;
  tags: Array<{ name: string; count: number }>;
  counts: { all: number; open: number; completed: number };
};

export class TaskStoreError extends Error {}

const dbPath = process.env.SQLITE_PATH ?? path.join(process.cwd(), 'data', 'tasks.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
  );
  CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
  );
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS task_tags (
    task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (task_id, tag_id)
  );
  CREATE INDEX IF NOT EXISTS tasks_status_idx ON tasks(completed);
  CREATE INDEX IF NOT EXISTS tasks_category_idx ON tasks(category_id);
  CREATE INDEX IF NOT EXISTS task_tags_tag_idx ON task_tags(tag_id);
`);

const ensureCategory = db.prepare(
  'INSERT INTO categories (name) VALUES (?) ON CONFLICT(name) DO UPDATE SET name = excluded.name RETURNING id',
);
const ensureTag = db.prepare(
  'INSERT INTO tags (name) VALUES (?) ON CONFLICT(name) DO UPDATE SET name = excluded.name RETURNING id',
);
const replaceTags = db.transaction((taskId: number, tags: string[]) => {
  db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(taskId);
  const link = db.prepare('INSERT OR IGNORE INTO task_tags (task_id, tag_id) VALUES (?, ?)');
  for (const tag of tags) {
    const { id } = ensureTag.get(tag) as { id: number };
    link.run(taskId, id);
  }
});

function guard<T>(fallback: string, fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    console.error('[task-store]', err);
    throw new TaskStoreError(fallback);
  }
}

export function createTask(input: { title: string; notes: string; category: string; tags: string[] }) {
  return guard('Could not create this item. Please try again.', () => {
    const title = input.title.trim();
    const notes = input.notes.trim();
    const category = input.category.trim();
    const categoryId = category ? (ensureCategory.get(category) as { id: number }).id : null;
    const result = db
      .prepare('INSERT INTO tasks (title, notes, category_id) VALUES (?, ?, ?)')
      .run(title, notes, categoryId);
    replaceTags(Number(result.lastInsertRowid), input.tags);
  });
}

export function updateTask(id: number, input: { title: string; notes: string; category: string; tags: string[] }) {
  return guard('Could not update this item. Please try again.', () => {
    const title = input.title.trim();
    const notes = input.notes.trim();
    const category = input.category.trim();
    const categoryId = category ? (ensureCategory.get(category) as { id: number }).id : null;
    db.prepare(
      'UPDATE tasks SET title = ?, notes = ?, category_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    ).run(title, notes, categoryId, id);
    replaceTags(id, input.tags);
  });
}

export function toggleTask(id: number) {
  return guard('Could not update this item. Please try again.', () => {
    db.prepare(
      'UPDATE tasks SET completed = CASE completed WHEN 1 THEN 0 ELSE 1 END, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    ).run(id);
  });
}

export function deleteTask(id: number) {
  return guard('Could not delete this item. Please try again.', () => {
    db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  });
}

export function getTaskOverview(filters: TaskFilters): TaskOverview {
  return guard('Could not load your items. Please try again.', () => {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.q) {
      conditions.push('(tasks.title LIKE ? OR tasks.notes LIKE ?)');
      params.push(`%${filters.q}%`, `%${filters.q}%`);
    }
    if (filters.status === 'open') conditions.push('tasks.completed = 0');
    if (filters.status === 'completed') conditions.push('tasks.completed = 1');
    if (filters.category) {
      conditions.push('categories.name = ? COLLATE NOCASE');
      params.push(filters.category);
    }
    if (filters.tag) {
      conditions.push(`EXISTS (
        SELECT 1 FROM task_tags filter_tt
        JOIN tags filter_tag ON filter_tag.id = filter_tt.tag_id
        WHERE filter_tt.task_id = tasks.id AND filter_tag.name = ? COLLATE NOCASE
      )`);
      params.push(filters.tag);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `
        SELECT tasks.id, tasks.title, tasks.notes, tasks.completed,
          tasks.created_at AS createdAt, tasks.updated_at AS updatedAt,
          categories.name AS category,
          COALESCE(GROUP_CONCAT(tags.name, '||' ORDER BY tags.name), '') AS tagList
        FROM tasks
        LEFT JOIN categories ON categories.id = tasks.category_id
        LEFT JOIN task_tags ON task_tags.task_id = tasks.id
        LEFT JOIN tags ON tags.id = task_tags.tag_id
        ${where}
        GROUP BY tasks.id
        ORDER BY tasks.completed ASC, tasks.updated_at DESC, tasks.id DESC
      `,
      )
      .all(...params) as Array<Omit<Task, 'completed' | 'tags'> & { completed: number; tagList: string }>;

    const tasks = rows.map(({ tagList, completed, ...task }) => ({
      ...task,
      completed: completed === 1,
      tags: tagList ? tagList.split('||') : [],
    }));
    const categories = db
      .prepare(
        `
        SELECT categories.name, COUNT(tasks.id) AS count FROM categories
        JOIN tasks ON tasks.category_id = categories.id
        GROUP BY categories.id ORDER BY count DESC, categories.name ASC
      `,
      )
      .all() as Array<{ name: string; count: number }>;
    const tags = db
      .prepare(
        `
        SELECT tags.name, COUNT(task_tags.task_id) AS count FROM tags
        JOIN task_tags ON task_tags.tag_id = tags.id
        GROUP BY tags.id ORDER BY count DESC, tags.name ASC
      `,
      )
      .all() as Array<{ name: string; count: number }>;
    const counts = db
      .prepare(
        `
        SELECT COUNT(*) AS total,
          SUM(CASE WHEN completed = 0 THEN 1 ELSE 0 END) AS open,
          SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END) AS completed
        FROM tasks
      `,
      )
      .get() as { total: number; open: number | null; completed: number | null };

    return {
      tasks,
      categories,
      tags,
      counts: { all: counts.total, open: counts.open ?? 0, completed: counts.completed ?? 0 },
    };
  });
}
