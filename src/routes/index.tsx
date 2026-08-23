import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  component: Home,
})

function Home() {
  return (
    <main className="mx-auto max-w-7xl px-4 py-10 md:px-8">
      <h1 className="font-sans text-2xl font-bold tracking-tight">Noted</h1>
      <p className="mt-2 font-mono text-xs uppercase tracking-widest text-muted-foreground">
        Scaffold bootstrap placeholder
      </p>
    </main>
  )
}