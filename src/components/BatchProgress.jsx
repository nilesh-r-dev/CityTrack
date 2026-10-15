export function BatchProgress({ items = [] }) {
  return (
    <div className="flex flex-col items-center gap-2">
      {items.map((item, index) => (
        <div key={`${item}-${index}`} className="flex flex-col items-center gap-1">
          <div className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 font-mono text-[11px] uppercase tracking-[0.12em] text-primary">
            {item}
          </div>
          {index < items.length - 1 && (
            <div className="flex h-5 items-center justify-center text-muted-foreground">
              ↓
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export default BatchProgress;
