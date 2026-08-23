import { createServerFn } from '@tanstack/react-start';
import {
  createTask,
  deleteTask,
  getTaskOverview,
  toggleTask,
  updateTask,
  TaskStoreError,
  type TaskFilters,
  type TaskOverview,
} from './tasks.server';
import { idSchema, taskSchema } from './task-schema';

export type { Task, TaskOverview, TaskFilters } from './tasks.server';

export type MutationResult = { ok: true } | { ok: false; error: string };
export type OverviewResult = { ok: true; data: TaskOverview } | { ok: false; error: string };

export function normalizeTags(tags: string): string[] {
  return [
    ...new Set(
      tags
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 12);
}

function toMutationError(err: unknown, fallback: string): MutationResult {
  if (err instanceof TaskStoreError) return { ok: false, error: err.message };
  console.error('[task-fn]', err);
  return { ok: false, error: fallback };
}

const updateSchema = idSchema.extend(taskSchema.shape);

export const createTaskFn = createServerFn({ method: 'POST' })
  .validator(taskSchema)
  .handler(async ({ data }) => {
    try {
      createTask({ ...data, tags: normalizeTags(data.tags) });
      return { ok: true } as const;
    } catch (err) {
      return toMutationError(err, 'Could not save this item. Please try again.');
    }
  });

export const updateTaskFn = createServerFn({ method: 'POST' })
  .validator(updateSchema)
  .handler(async ({ data }) => {
    try {
      const { id, ...input } = data;
      updateTask(id, { ...input, tags: normalizeTags(input.tags) });
      return { ok: true } as const;
    } catch (err) {
      return toMutationError(err, 'Could not save this item. Please try again.');
    }
  });

export const toggleTaskFn = createServerFn({ method: 'POST' })
  .validator(idSchema)
  .handler(async ({ data }) => {
    try {
      toggleTask(data.id);
      return { ok: true } as const;
    } catch (err) {
      return toMutationError(err, 'Could not update this item. Please try again.');
    }
  });

export const deleteTaskFn = createServerFn({ method: 'POST' })
  .validator(idSchema)
  .handler(async ({ data }) => {
    try {
      deleteTask(data.id);
      return { ok: true } as const;
    } catch (err) {
      return toMutationError(err, 'Could not delete this item. Please try again.');
    }
  });

export const getTasksFn = createServerFn({ method: 'GET' })
  .validator((data: TaskFilters) => data)
  .handler(async ({ data }) => {
    try {
      return { ok: true, data: getTaskOverview(data) } as const;
    } catch (err) {
      if (err instanceof TaskStoreError) return { ok: false, error: err.message } as const;
      console.error('[task-fn]', err);
      return { ok: false, error: 'Could not load your items. Please refresh.' } as const;
    }
  });
