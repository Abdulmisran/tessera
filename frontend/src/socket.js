// Reconnecting WebSocket. The token travels in the query string because browsers
// can't set headers on WebSocket handshakes; use short-lived tokens in production.
import { getToken } from "./api";

export function createSocket({ onEvent, onStatus }) {
  const base = import.meta.env.VITE_WS_URL || "ws://localhost:4000";
  let ws, closed = false, workspaceId = null, attempt = 0, timer;

  const open = () => {
    ws = new WebSocket(`${base}?token=${encodeURIComponent(getToken())}`);
    ws.onopen = () => {
      attempt = 0;
      onStatus("live");
      if (workspaceId) ws.send(JSON.stringify({ type: "subscribe", workspace_id: workspaceId }));
    };
    ws.onmessage = (e) => { try { onEvent(JSON.parse(e.data)); } catch { /* ignore */ } };
    ws.onclose = () => {
      onStatus("offline");
      if (!closed) timer = setTimeout(open, Math.min(1000 * 2 ** attempt++, 15000));
    };
  };
  open();

  return {
    subscribe(id) {
      workspaceId = id;
      if (ws?.readyState === WebSocket.OPEN && id) ws.send(JSON.stringify({ type: "subscribe", workspace_id: id }));
    },
    close() { closed = true; clearTimeout(timer); ws?.close(); },
  };
}
