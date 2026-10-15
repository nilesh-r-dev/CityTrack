import { Loader2 } from "lucide-react";

/** Shared loading placeholder for every async surface. */
export function LoadingState({ label = "Waiting for live data" }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center"
    >
      <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
      <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

export default LoadingState;
