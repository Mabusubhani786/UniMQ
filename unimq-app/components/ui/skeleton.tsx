import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "rounded-2xl bg-muted motion-safe:animate-pulse",
        className
      )}
      {...props}
    />
  )
}

function ContentSkeleton({ label }: { label: string }) {
  return (
    <div className="grid w-full gap-2 py-2" role="status" aria-label={label}>
      <Skeleton className="h-3 w-2/3" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-4/5" />
    </div>
  )
}

export { ContentSkeleton, Skeleton }
