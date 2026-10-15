import { useEffect, useRef, useState } from "react";
import { createSocket, type SocketEvent } from "@/services/websocket";

/** Subscribes to the live event stream; status drives the UI connection badge. */
export function useLiveSocket(onEvent?: (event: SocketEvent) => void) {
  const [status, setStatus] = useState<"connecting" | "open" | "closed">("connecting");
  const handler = useRef(onEvent);
  handler.current = onEvent;

  useEffect(() => {
    const socket = createSocket();
    const offEvent = socket.onEvent((e) => handler.current?.(e));
    const offStatus = socket.onStatus(setStatus);
    return () => {
      offEvent();
      offStatus();
      socket.close();
    };
  }, []);

  return { status };
}
