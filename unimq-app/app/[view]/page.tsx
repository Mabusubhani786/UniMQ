import { notFound } from "next/navigation"
import { views, type View } from "@/components/workbench/preview-data"
import { WorkspaceShell } from "@/components/workbench/shell"

const pages = views.filter((view) => view !== "workbench")

export function generateStaticParams() {
  return pages.map((view) => ({ view }))
}

export default async function Page({
  params,
}: {
  params: Promise<{ view: string }>
}) {
  const { view } = await params
  if (!pages.some((page) => page === view)) notFound()
  return <WorkspaceShell view={view as View} />
}
