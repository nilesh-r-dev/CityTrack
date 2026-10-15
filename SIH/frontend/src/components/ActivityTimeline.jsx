import { motion } from "framer-motion";
import { useAppSettings } from "@/hooks/useAppSettings";

export function ActivityTimeline({ items = [] }) {
  const settings = useAppSettings();
  return (
    <ol className="space-y-3">
      {items.map((item) => (
        <motion.li
          key={item.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="relative pl-5"
        >
          <span className="absolute left-0 top-1.5 size-2 rounded-full bg-primary" aria-hidden="true" />
          <p className="text-sm text-foreground">{item.message}</p>
          <time className="mt-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground" dateTime={item.timestamp}>
            {new Date(item.timestamp).toLocaleTimeString(undefined, { hour12: settings.timeFormat === "12h" })}
          </time>
        </motion.li>
      ))}
    </ol>
  );
}

export default ActivityTimeline;
