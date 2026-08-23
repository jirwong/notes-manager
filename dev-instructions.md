Dev Handover Prompt

You are taking over development of a local/self-hosted TODO and notes app.
Product goal

Build a simple productivity workspace where users can create notes/tasks, organise them with categories and tags, search and filter them, mark them complete, edit them, and delete them.
Current implementation

    Next.js App Router
    TypeScript
    Local SQLite database using better-sqlite3
    Server Actions for database mutations
    shadcn/ui components

    GitHub-inspired dark theme:
        Background: #0d1117
        Surface: #161b22
        Borders: #30363d
        Primary blue: #2f81f7
        Text: #f0f6fc
    Local SQLite files are stored under data/
    SQLite database files are excluded from Git

Areas to implement or review

1. SQLite data layer

Review and extend the existing data layer in lib/tasks.ts.

Requirements:

    Tasks/notes should support:
        ID
        Title
        Description or note content
        Category
        Tags
        Completion status
        Created timestamp
        Updated timestamp
    Ensure the database directory is created automatically.
    Use parameterized queries.
    Add indexes where useful for searching and filtering.
    Handle database errors gracefully.

2. Server Actions

Review app/actions.ts.

Implement or verify actions for:

    Creating a task
    Editing a task
    Toggling completion
    Deleting a task
    Loading tasks
    Filtering by category
    Filtering by tag
    Searching title and note content

Requirements:

    Validate all input with zod.
    Reject empty titles.
    Normalize tags and categories.
    Revalidate or refresh the UI after mutations.
    Return structured success/error responses.
    Avoid exposing raw database errors to users.

3. Main organizer UI

Review app/page.tsx.

The interface should include:

    Application header
    Quick-add task form
    Search input
    Category filters
    Tag filters
    Task list
    Empty states
    Completed task state
    Responsive layout for desktop and mobile

The page should remain easy to scan and avoid unnecessary dashboard-style decoration. 4. Task creation and editing

Review components/task-form.tsx.

Support:

    Title input
    Note/description textarea
    Category input or selector
    Comma-separated tags
    Create and edit modes
    Clear validation messages
    Pending/loading states
    Keyboard-accessible form controls

Do not submit while a CJK input method is composing. 5. Task item interactions

Review components/task-item.tsx.

Support:

    Complete/uncomplete checkbox
    Edit action
    Delete action with confirmation
    Display category and tags
    Created/updated metadata
    Visual distinction for completed tasks
    Accessible labels and keyboard navigation

6. Filtering sidebar

Review components/task-filters.tsx.

Support:

    All tasks
    Open tasks
    Completed tasks
    Category filtering
    Tag filtering
    Active filter styling
    Counts for open/completed items
    Mobile-friendly behavior

Ensure combined filters behave predictably. 7. Theme and visual consistency

Review:

    app/globals.css
    app/layout.tsx
    shadcn components

Maintain the GitHub-inspired dark theme. Do not reintroduce green accents or gradients. Use semantic design tokens instead of direct color classes, and keep the interface within a restrained palette of dark neutrals, white/gray text, and GitHub blue. 8. Accessibility

Verify:

    Proper labels for all inputs
    Visible focus states
    Sufficient color contrast
    Accessible checkbox and dialog behavior
    Dialog titles for screen readers
    Keyboard-only operation
    Meaningful empty and error states

9. Security and deployment constraints

This is intended for local or self-hosted deployment.

    Do not use localStorage for persistence.
    Do not assume Vercel’s serverless filesystem provides durable SQLite storage.
    Keep SQLite behind server-side code.
    Do not expose database paths or raw SQL errors to the client.
    Retain the existing baseline security headers.

10. Agent-assisted development workflow

Use development agents deliberately:

    One agent should inspect the existing architecture before changes.
    One agent should review the SQLite schema and Server Actions.
    One agent should review the UI and accessibility implementation.
    One agent should run build and browser verification.
    Agents must report changed files, assumptions, risks, and verification results.
    Do not allow agents to overwrite unrelated files.
    Require review of all generated code before merging.

Verification checklist

Before handover is complete:

    Run the production build.
    Create a task with category and tags.
    Edit the task.
    Search for it.
    Filter by category and tag.
    Mark it complete and undo completion.
    Delete it through confirmation.
    Reload the app and confirm SQLite persistence.
    Test desktop and mobile layouts.
    Confirm the UI remains dark and GitHub-inspired.
    Check browser console and server logs for errors.
    Remove any temporary debug logging.
