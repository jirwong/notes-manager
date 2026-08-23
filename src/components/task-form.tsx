'use client';

import { useRef, useState, type FormEvent } from 'react';
import { PlusIcon, SaveIcon } from 'lucide-react';
import { useRouter } from '@tanstack/react-router';
import { createTaskFn, type MutationResult } from '@/lib/tasks.functions';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export function TaskForm({ categories }: { categories: string[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const composing = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (composing.current || (event.nativeEvent as Event & { isComposing?: boolean }).isComposing) return;
    const form = new FormData(event.currentTarget);
    const data = {
      title: String(form.get('title') ?? ''),
      notes: String(form.get('notes') ?? ''),
      category: String(form.get('category') ?? ''),
      tags: String(form.get('tags') ?? ''),
    };
    setPending(true);
    setError(undefined);
    try {
      const result: MutationResult = await createTaskFn({ data });
      if (result.ok) {
        formRef.current?.reset();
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

  const compositionProps = {
    onCompositionStart: () => {
      composing.current = true;
    },
    onCompositionEnd: () => {
      composing.current = false;
    },
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="rounded-2xl border bg-card p-4 shadow-sm md:p-5">
      <FieldGroup className="gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <PlusIcon aria-hidden="true" className="size-4" />
            </span>
            <div>
              <h2 className="font-sans text-sm font-semibold">Capture something</h2>
              <p className="text-sm text-muted-foreground">A task, thought, or reminder.</p>
            </div>
          </div>
          <kbd className="hidden rounded-md border bg-muted px-2 py-1 font-mono text-xs text-muted-foreground sm:block">
            NEW
          </kbd>
        </div>
        <Field>
          <FieldLabel htmlFor="new-title" className="sr-only">
            Title
          </FieldLabel>
          <Input
            id="new-title"
            name="title"
            placeholder="What needs your attention?"
            maxLength={160}
            required
            {...compositionProps}
            className="h-11 border-0 bg-muted/70 px-3 text-base shadow-none focus-visible:bg-background"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="new-notes" className="sr-only">
            Notes
          </FieldLabel>
          <Textarea
            id="new-notes"
            name="notes"
            placeholder="Add context or notes (optional)"
            maxLength={5000}
            {...compositionProps}
            className="min-h-20 resize-y border-0 bg-muted/70 shadow-none focus-visible:bg-background"
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <Field>
            <FieldLabel htmlFor="new-category" className="sr-only">
              Category
            </FieldLabel>
            <Input id="new-category" name="category" list="category-options" placeholder="Category" maxLength={50} />
            <datalist id="category-options">
              {categories.map((category) => (
                <option value={category} key={category} />
              ))}
            </datalist>
          </Field>
          <Field>
            <FieldLabel htmlFor="new-tags" className="sr-only">
              Tags
            </FieldLabel>
            <Input id="new-tags" name="tags" placeholder="Tags, comma separated" maxLength={300} />
          </Field>
          <Button type="submit" disabled={pending} className="sm:self-end">
            <SaveIcon data-icon="inline-start" />
            {pending ? 'Saving…' : 'Add item'}
          </Button>
        </div>
        {error && <FieldError>{error}</FieldError>}
      </FieldGroup>
    </form>
  );
}
