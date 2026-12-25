import { BrandLogo } from "@/components/workbench/brand-logo"

export const metadata = { title: "Run UniMQ locally" }

export default function LocalWorkbenchPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-6 py-10">
      <BrandLogo />
      <div className="grid gap-2">
        <h1 className="text-2xl font-semibold">Run UniMQ locally</h1>
        <p className="text-muted-foreground">
          The MQTT workbench runs on your computer and stores your connections
          in local SQLite.
        </p>
      </div>
      <p>From the UniMQ project directory, run these commands:</p>
      <pre className="overflow-x-auto rounded-lg border bg-card p-4 text-sm">
        <code>{"cd unimq-app\nnpm ci\nnpm run dev"}</code>
      </pre>
      <a
        className="w-fit font-medium underline underline-offset-4"
        href="http://127.0.0.1:3000/connections"
      >
        Open local Connections
      </a>
    </main>
  )
}
