import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Bell,
  Gauge,
  Map as MapIcon,
  Monitor,
  Plug,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { API_BASE_URL } from "@/services/api";
import { WS_URL } from "@/services/websocket";
import { useLiveSocket } from "@/hooks/useLiveSocket";
import {
  announceSettingsChange,
  DEFAULT_APP_SETTINGS,
  readAppSettings,
  SETTINGS_STORAGE_KEY,
  useAppSettings,
} from "@/hooks/useAppSettings";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/settings")({
  head: () => ({
    meta: [
      { title: "Settings — ANPR Traffic Command Center" },
      {
        name: "description",
        content:
          "Connection, display, alert, map and retention preferences for the ANPR command center.",
      },
      { property: "og:title", content: "Settings — ANPR Traffic Command Center" },
      {
        property: "og:description",
        content: "Connection, display, alert, map and retention preferences.",
      },
    ],
  }),
  component: SettingsPage,
});

const SECTIONS = [
  { id: "connection", label: "Connection", icon: Plug },
  { id: "display", label: "Display", icon: Monitor },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "map", label: "Map & Tracking", icon: MapIcon },
  { id: "data", label: "Data & Privacy", icon: ShieldCheck },
];

function SettingsPage() {
  const { status } = useLiveSocket();
  const [active, setActive] = useState("connection");
  const prefs = useAppSettings();
  const [saved, setSaved] = useState(false);

  const update = (key, value) => {
    const next = { ...readAppSettings(), [key]: value };
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
    announceSettingsChange();
    if (key === "theme") {
      window.dispatchEvent(new CustomEvent("city-track-theme-change", { detail: value }));
    }
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1500);
  };

  const reset = () => {
    try {
      window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    announceSettingsChange();
    window.dispatchEvent(new CustomEvent("city-track-theme-change", { detail: DEFAULT_APP_SETTINGS.theme }));
  };

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="System / Settings"
        title="Settings"
        subtitle="Connection, workspace and operator preferences"
        actions={
          <div className="flex items-center gap-2">
            {saved && (
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-success">
                Saved
              </span>
            )}
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Reset
            </button>
          </div>
        }
      />

      <div className="grid gap-3 lg:grid-cols-[200px_1fr]">
        <nav aria-label="Settings sections" className="glass-panel h-fit p-1.5">
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={active === id ? "true" : undefined}
              onClick={() => setActive(id)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] font-medium transition-colors",
                active === id
                  ? "bg-primary/12 text-primary"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {label}
            </button>
          ))}
        </nav>

        <div className="space-y-3">
          {active === "connection" && (
            <Panel title="Backend connection" icon={Plug}>
              <ReadRow
                label="API base URL"
                value={API_BASE_URL}
                hint="Set VITE_API_BASE_URL to change."
              />
              <ReadRow label="WebSocket URL" value={WS_URL} hint="Set VITE_WS_URL to change." />
              <ReadRow label="Live stream status" value={status} />
              <ReadRow label="Request timeout" value="8000 ms" />
              <SelectRow
                label="Data refresh interval"
                hint="How often panels re-request data when the live feed is down."
                value={String(prefs.refreshSeconds)}
                options={[
                  ["5", "5 seconds"],
                  ["15", "15 seconds"],
                  ["30", "30 seconds"],
                  ["60", "1 minute"],
                ]}
                onChange={(v) => update("refreshSeconds", Number(v))}
              />
            </Panel>
          )}

          {active === "display" && (
            <Panel title="Display & workspace" icon={Gauge}>
              <SelectRow
                label="Time format"
                value={prefs.timeFormat}
                options={[
                  ["24h", "24-hour"],
                  ["12h", "12-hour"],
                ]}
                onChange={(v) => update("timeFormat", v)}
              />
              <SelectRow
                label="Table density"
                value={prefs.density}
                options={[
                  ["compact", "Compact"],
                  ["comfortable", "Comfortable"],
                ]}
                onChange={(v) => update("density", v)}
              />
              <SelectRow
                label="Theme"
                hint="Choose the color mode for the command center."
                value={prefs.theme}
                options={[
                  ["control-room", "Control room"],
                  ["black", "Black"],
                  ["white", "White"],
                ]}
                onChange={(v) => update("theme", v)}
              />
            </Panel>
          )}

          {active === "alerts" && (
            <Panel title="Alert handling" icon={Bell}>
              <ToggleRow
                label="Sound on critical alert"
                hint="Plays a short tone when a critical match arrives."
                checked={prefs.soundAlerts}
                onChange={(v) => update("soundAlerts", v)}
              />
              <SelectRow
                label="Minimum severity shown"
                value={prefs.minSeverity}
                options={[
                  ["normal", "Normal and above"],
                  ["warning", "Warning and above"],
                  ["critical", "Critical only"],
                ]}
                onChange={(v) => update("minSeverity", v)}
              />
            </Panel>
          )}

          {active === "map" && (
            <Panel title="Map & tracking" icon={MapIcon}>
              <ToggleRow
                label="Auto-follow tracked vehicle"
                checked={prefs.autoFollowVehicle}
                onChange={(v) => update("autoFollowVehicle", v)}
              />
              <ToggleRow
                label="Draw trajectory path"
                checked={prefs.showTrajectory}
                onChange={(v) => update("showTrajectory", v)}
              />
              <ToggleRow
                label="Show offline cameras"
                checked={prefs.showOfflineCameras}
                onChange={(v) => update("showOfflineCameras", v)}
              />
              <ToggleRow
                label="Camera name labels"
                checked={prefs.mapLabels}
                onChange={(v) => update("mapLabels", v)}
              />
            </Panel>
          )}

          {active === "data" && (
            <Panel title="Data & privacy" icon={ShieldCheck}>
              <SelectRow
                label="Detection retention"
                hint="Preferred retention window requested from the engine operator."
                value={String(prefs.retentionDays)}
                options={[
                  ["7", "7 days"],
                  ["30", "30 days"],
                  ["90", "90 days"],
                  ["365", "1 year"],
                ]}
                onChange={(v) => update("retentionDays", Number(v))}
              />
              <ToggleRow
                label="Mask plate characters in exports"
                checked={prefs.maskPlates}
                onChange={(v) => update("maskPlates", v)}
              />
              <ToggleRow
                label="Keep operator audit log"
                checked={prefs.auditLog}
                onChange={(v) => update("auditLog", v)}
              />
              <ReadRow label="Operator role" value="Control Room Operator" />
              <ReadRow label="Preferences storage" value="This browser only" />
            </Panel>
          )}

        </div>
      </div>
    </div>
  );
}

function Panel({ title, icon: Icon, children }) {
  return (
    <section className="glass-panel overflow-hidden">
      <div className="panel-head">
        <h2 className="data-label flex items-center gap-2">
          <Icon className="size-3.5 text-primary" aria-hidden="true" />
          {title}
        </h2>
      </div>
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

function ReadRow({ label, value, hint }) {
  return (
    <div className="px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] text-foreground">{label}</span>
        <span className="font-mono text-[11px] text-muted-foreground">{value}</span>
      </div>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground/70">{hint}</p> : null}
    </div>
  );
}

function SelectRow({ label, hint, value, options, onChange }) {
  return (
    <div className="px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-[13px] text-foreground">{label}</label>
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="rounded-md border border-input bg-secondary/60 px-2 py-1.5 font-mono text-[11px] text-foreground outline-none focus:border-ring"
        >
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </div>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground/70">{hint}</p> : null}
    </div>
  );
}

function ToggleRow({ label, hint, checked, onChange }) {
  return (
    <div className="px-3.5 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[13px] text-foreground">{label}</span>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label}
          onClick={() => onChange(!checked)}
          className={cn(
            "relative h-5 w-9 shrink-0 rounded-full border transition-colors",
            checked ? "border-primary/50 bg-primary/35" : "border-border bg-secondary",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 size-3.5 rounded-full transition-all",
              checked ? "left-4.5 bg-primary" : "left-0.5 bg-muted-foreground",
            )}
          />
        </button>
      </div>
      {hint ? <p className="mt-1 max-w-md text-[11px] text-muted-foreground/70">{hint}</p> : null}
    </div>
  );
}

