import { Inbox } from "lucide-react";

/** Shared empty / no-backend-data placeholder. */
export function EmptyState({ title, description, icon: Icon = Inbox, detail }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <span className="grid size-10 place-items-center rounded-md border border-border bg-secondary/50 text-primary">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <p className="mt-1 font-mono text-[13px] font-medium text-foreground">{title}</p>
      {description ? (
        <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{description}</p>
      ) : null}
      {detail ? (
        <p className="rounded border border-border bg-secondary/40 px-2 py-1 font-mono text-[10px] text-muted-foreground/80">
          {detail}
        </p>
      ) : null}
    </div>
  );
}

export default EmptyState;
