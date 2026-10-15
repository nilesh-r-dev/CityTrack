// Minimal reconnecting WebSocket client for live command-center events.

export type SocketEvent =
  | { type: "vehicle_detection"; payload: unknown }
  | { type: "vehicle_position"; payload: unknown }
  | { type: "alert"; payload: unknown }
  | { type: "camera_status"; payload: unknown }
  | { type: string; payload?: unknown };

export const WS_URL =
  (import.meta.env["VITE_WS_URL"] as string | undefined) ??
  (typeof window === "undefined"
    ? "ws://localhost:8204/ws"
    : `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.hostname}:8204/ws`);

const ENABLE_DEMO_FALLBACK =
  (import.meta.env["VITE_ENABLE_DEMO_FALLBACK"] as string | undefined) === "true";

type Listener = (event: SocketEvent) => void;
type StatusListener = (status: "connecting" | "open" | "closed") => void;

export function createSocket(url: string = WS_URL) {
  let ws: WebSocket | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let closedByUser = false;
  let reconnectAttempts = 0;
  const listeners = new Set<Listener>();
  const statusListeners = new Set<StatusListener>();

  const setStatus = (s: "connecting" | "open" | "closed") => statusListeners.forEach((fn) => fn(s));

  function connect() {
    if (typeof window === "undefined") return;
    setStatus("connecting");

    try {
      ws = new WebSocket(url);
    } catch {
      setStatus("closed");
      if (ENABLE_DEMO_FALLBACK) {
        setStatus("open");
        listeners.forEach((fn) => fn({ type: "system", payload: { status: "demo-fallback" } }));
      }
      return;
    }

    ws.onopen = () => {
      reconnectAttempts = 0;
      setStatus("open");
    };
    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data as string) as SocketEvent;
        listeners.forEach((fn) => fn(data));
      } catch {
        /* ignore malformed frames */
      }
    };
    ws.onerror = () => ws?.close();
    ws.onclose = () => {
      setStatus("closed");
      if (ENABLE_DEMO_FALLBACK) {
        setStatus("open");
        listeners.forEach((fn) => fn({ type: "system", payload: { status: "demo-fallback" } }));
      }
      if (reconnectAttempts < 2) {
        reconnectAttempts += 1;
        scheduleReconnect();
      }
    };
  }

  function scheduleReconnect() {
    if (closedByUser || retry) return;
    retry = setTimeout(() => {
      retry = null;
      connect();
    }, 4000);
  }

  connect();

  return {
    onEvent(fn: Listener) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    onStatus(fn: StatusListener) {
      statusListeners.add(fn);
      return () => statusListeners.delete(fn);
    },
    send(data: unknown) {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
    },
    close() {
      closedByUser = true;
      if (retry) clearTimeout(retry);
      ws?.close();
    },
  };
}
