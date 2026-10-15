/** Consistent page title block. */
export function PageHeader({ title, subtitle, actions, eyebrow = "Command Center" }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
      <div className="min-w-0">
        <p className="data-label">{eyebrow}</p>
        <h1 className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">{title}</h1>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">{subtitle}</p>
        ) : null}
      </div>
      {actions}
    </div>
  );
}

export default PageHeader;
