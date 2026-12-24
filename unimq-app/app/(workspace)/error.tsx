"use client"

import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { ScreenHeader } from "@/components/workbench/ui"
import { useTransition } from "react"

export default function ErrorPage({ reset }: { reset: () => void }) {
  const [retrying, retry] = useTransition()
  return (
    <section className="page-content">
      <ScreenHeader title="Workbench unavailable">
        <Button
          onClick={() => retry(reset)}
          disabled={retrying}
          aria-busy={retrying || undefined}
        >
          {retrying && <Spinner data-icon="inline-start" aria-hidden="true" />}
          Retry
        </Button>
      </ScreenHeader>
    </section>
  )
}
