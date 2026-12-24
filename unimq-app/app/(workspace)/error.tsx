"use client"

import { Button } from "@/components/ui/button"
import { ScreenHeader } from "@/components/workbench/ui"

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="page-content">
      <ScreenHeader title="Workbench unavailable">
        <Button onClick={reset}>Retry</Button>
      </ScreenHeader>
    </section>
  )
}
