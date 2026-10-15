import { cn } from "@/lib/utils";

/** City Track logo mark. Purely presentational. */
export function BrandLogo({ className }) {
  return (
    <img
      src="/city-track-logo.png"
      alt="City Track logo"
      className={cn("brand-logo h-full w-full object-contain", className)}
      draggable={false}
    />
  );
}

export default BrandLogo;
