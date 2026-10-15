import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { cn } from "@/lib/utils";

/** Animated logo intro shown when the app starts. Presentation only. */
export function IntroSplash() {
  const [phase, setPhase] = useState("idle"); // idle | show | leaving | done

  useEffect(() => {
    setPhase("show");
    const leave = setTimeout(() => setPhase("leaving"), 4400);
    const end = setTimeout(() => setPhase("done"), 5000);
    return () => {
      clearTimeout(leave);
      clearTimeout(end);
    };
  }, []);

  if (phase === "idle" || phase === "done") return null;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "fixed inset-0 z-[9999] grid place-items-center bg-background",
        phase === "leaving" && "intro-exit",
      )}
    >
      <div className="scan-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="intro-glow pointer-events-none absolute size-105 rounded-full" />

      <div className="relative flex flex-col items-center gap-6">
        <div className="relative grid size-36 place-items-center sm:size-44">
          <span className="intro-ring absolute inset-0 rounded-full border border-primary/30" />
          <span className="intro-ring-2 absolute inset-2 rounded-full border border-primary/20" />
          <span className="intro-sweep absolute inset-0 overflow-hidden rounded-full" />
          <div className="intro-mark size-24 sm:size-28">
            <BrandLogo />
          </div>
        </div>

        <div className="intro-text flex flex-col items-center gap-2">
          <p className="font-mono text-sm font-semibold tracking-[0.32em] text-foreground">
            CITY TRACK
          </p>
          <p className="text-[10px] uppercase tracking-[0.28em] text-muted-foreground">
            Urban traffic intelligence
          </p>
          <span className="intro-bar mt-2 h-0.5 w-40 overflow-hidden rounded-full bg-secondary" />
        </div>
      </div>
    </div>
  );
}

export default IntroSplash;
