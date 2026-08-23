'use client';

import { useRef, useState, type FormEvent } from 'react';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useRouter } from '@tanstack/react-router';
import { deleteTaskFn, toggleTaskFn, updateTaskFn, type Task } from '@/lib/tasks.functions';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(
    new Date(`${value.replace(' ', 'T')}Z`),
  );
}

function EditTask({ task, categories }: { task: Task; categories: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const composing = useRef(false);

  const compositionProps = {
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: () => {
      composing.current = false;
    },
  };

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || (event.nativeEvent as Event & { isComposing?: boolean }).isComposing) return;
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(undefined);
    try {
      const result = await updateTaskFn({
        data: {
          id: task.id,
          title: String(form.get('title') ?? ''),
          notes: String(form.get('notes') ?? ''),
          category: String(form.get('category') ?? ''),
          tags: String(form.get('tags') ?? ''),
        },
      });
      if (result.ok) {
        setOpen(false);
        router.invalidate();
      } else {
        setError(result.error);
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Edit ${task.title}`} />}>
        <PencilIcon />
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit item</DialogTitle>
          <DialogDescription>Update the details and organization for this item.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`title-${task.id}`}>Title</FieldLabel>
              <Input
                id={`title-${task.id}`}
                name="title"
                defaultValue={task.title}
                maxLength={160}
                required
                {...compositionProps}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`notes-${task.id}`}>Notes</FieldLabel>
              <Textarea
                id={`notes-${task.id}`}
                name="notes"
                defaultValue={task.notes}
                maxLength={5000}
                {...compositionProps}
                className="min-h-28"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`category-${task.id}`}>Category</FieldLabel>
                <Input
                  id={`category-${task.id}`}
                  name="category"
                  defaultValue={task.category ?? ''}
                  list={`edit-category-options-${task.id}`}
                  maxLength={50}
                />
                <datalist id={`edit-category-options-${task.id}`}>
                  {categories.map((category) => (
                    <option value={category} key={category} />
                  ))}
                </datalist>
              </Field>
              <Field>
                <FieldLabel htmlFor={`tags-${task.id}`}>Tags</FieldLabel>
                <Input id={`tags-${task.id}`} name="tags" defaultValue={task.tags.join(', ')} maxLength={300} />
              </Field>
            </div>
            {error && <FieldError>{error}</FieldError>}
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TaskItem({ task, categories }: { task: Task; categories: string[] }) {
  const router = useRouter();
  const pending = useRef(false);

  async function handleToggle() {
    if (pending.current) return;
    pending.current = true;
    try {
      const result = await toggleTaskFn({ data: { id: task.id } });
      if (result.ok) router.invalidate();
    } finally {
      pending.current = false;
    }
  }

  async function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await deleteTaskFn({ data: { id: task.id } });
    if (result.ok) router.invalidate();
  }

  return (
    <article
      className={cn(
        'group rounded-xl border bg-card p-4 transition-colors hover:border-foreground/20',
        task.completed && 'bg-muted/30',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="pt-1">
          <Checkbox
            checked={task.completed}
            onCheckedChange={handleToggle}
            aria-label={task.completed ? `Mark ${task.title} open` : `Complete ${task.title}`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3
                className={cn(
                  'text-pretty font-sans text-[15px] font-semibold leading-6',
                  task.completed && 'text-muted-foreground line-through',
                )}
              >
                {task.title}
              </h3>
              {task.notes && (
                <p
                  className={cn(
                    'mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground',
                    task.completed && 'opacity-70',
                  )}
                >
                  {task.notes}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <EditTask task={task} categories={categories} />
              <AlertDialog>
                <AlertDialogTrigger
                  render={<Button variant="ghost" size="icon-sm" aria-label={`Delete ${task.title}`} />}
                >
                  <Trash2Icon />
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this item?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This permanently removes “{task.title}” and its notes.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <form onSubmit={handleDelete}>
                      <AlertDialogAction type="submit" variant="destructive">
                        Delete
                      </AlertDialogAction>
                    </form>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {task.category && <Badge variant="secondary">{task.category}</Badge>}
            {task.tags.map((tag) => (
              <Badge variant="outline" key={tag}>
                #{tag}
              </Badge>
            ))}
            <span className="ml-auto font-mono text-xs text-muted-foreground">
              Updated {formatDate(task.updatedAt)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
