// WebSocket fan-out: Redis pub/sub (from FastAPI) -> authorised browser sockets.
import http from "node:http";
import { WebSocketServer } from "ws";
import Redis from "ioredis";
import jwt from "jsonwebtoken";
import pg from "pg";

const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const CHANNEL = "pm:events";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || "postgresql://pm:pm@localhost:5432/pm",
});
const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379/0");

const server = http.createServer((req, res) => {
  res.statusCode = req.url === "/health" ? 200 : 404;
  res.end(req.url === "/health" ? "ok" : "");
});
const wss = new WebSocketServer({ server });
const clients = new Set(); // { ws, userId, workspaceId, alive }

const send = (ws, data) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(data));

wss.on("connection", (ws, req) => {
  const token = new URL(req.url, "http://localhost").searchParams.get("token");
  let userId;
  try {
    userId = Number(jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] }).sub);
  } catch {
    ws.close(4401, "unauthorized");
    return;
  }

  const client = { ws, userId, workspaceId: null, alive: true };
  clients.add(client);
  ws.on("pong", () => (client.alive = true));
  ws.on("close", () => clients.delete(client));

  ws.on("message", async (raw) => {
    try {
      const msg = JSON.parse(raw);
      if (msg.type !== "subscribe") return;
      const workspaceId = Number(msg.workspace_id);
      // Authorisation: only members may listen to a workspace's events.
      const { rowCount } = await pool.query(
        "select 1 from workspace_members where user_id = $1 and workspace_id = $2",
        [userId, workspaceId]
      );
      if (!rowCount) return send(ws, { type: "error", message: "not a member of that workspace" });
      client.workspaceId = workspaceId;
      send(ws, { type: "subscribed", workspace_id: workspaceId });
    } catch (err) {
      console.error("message error", err.message);
    }
  });
});

await redis.subscribe(CHANNEL);
redis.on("message", (_channel, raw) => {
  let evt;
  try { evt = JSON.parse(raw); } catch { return; }
  const { notify_user_ids = [], ...publicEvt } = evt;
  for (const c of clients) {
    if (notify_user_ids.includes(c.userId)) send(c.ws, { type: "notification", source: evt.type });
    if (c.workspaceId === evt.workspace_id) send(c.ws, publicEvt);
  }
});

// Drop dead connections.
setInterval(() => {
  for (const c of clients) {
    if (!c.alive) { c.ws.terminate(); clients.delete(c); continue; }
    c.alive = false;
    c.ws.ping();
  }
}, 30000);

server.listen(PORT, () => console.log(`realtime listening on :${PORT}`));
