"use client"

import { Button } from "@/components/ui/button"

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="page-content">
      <h1>Workbench unavailable</h1>
      <Button onClick={reset}>Retry</Button>
    </section>
  )
}
