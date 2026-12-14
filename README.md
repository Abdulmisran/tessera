# Tessera: real-time project management SaaS

Multi-tenant Kanban boards for small teams. Drag a card in one browser and it moves in every other
teammate's browser within a fraction of a second.

```
 React (Vite, dnd-kit) ──REST/JWT──▶ FastAPI ──▶ PostgreSQL   (source of truth)
        ▲                               │
        │ WebSocket                     └─ publish ─▶ Redis pub/sub ─▶ Node (ws)
        └──────────────────────────────────────────────────────────────┘
```

| Part | Stack | Responsibility |
|---|---|---|
| `backend/` | Python, FastAPI, SQLAlchemy 2, PostgreSQL | Auth, workspaces, roles, projects, tasks, notifications |
| `realtime/` | Node.js, `ws`, ioredis, pg | Authenticates sockets, checks workspace membership, fans out Redis events |
| `frontend/` | React 18, Vite, dnd-kit | Boards, optimistic drag-and-drop, live updates, notification bell |

## Run it
```bash
docker compose up --build
# app:      http://localhost:5173
# API docs: http://localhost:8000/docs
```
Register two accounts (use a second browser or a private window), add the second by email in
**Members**, open the same project in both, and drag a card.

Tests: `cd backend && pip install -r requirements.txt -r requirements-dev.txt && pytest`

## Design decisions (worth discussing)
- **Postgres is the source of truth; WebSockets are a hint.** The API writes first, then publishes to
  Redis. If the socket drops, nothing is lost: clients refetch on reconnect and notifications are persisted.
- **Separate real-time service.** WebSocket connections are long-lived and stateful; keeping them out of the
  API lets each scale independently, and Redis pub/sub lets you run several Node instances.
- **Authorisation in one place.** `deps.require_role` is the only permission check. Non-members get a 404 (no
  workspace enumeration), members with too low a role get a 403. The WebSocket service re-checks membership
  before letting a socket listen to a workspace.
- **Float positions for ordering.** Moving a card updates one row (midpoint between neighbours), instead of
  renumbering the column. A periodic rebalance job is the known follow-up.
- **Tenant scoping.** Every project and task lookup resolves its workspace and checks the caller's role.

## Roadmap
- Alembic migrations (tables are created with `create_all` today)
- Email invites for people without accounts; remove-member endpoint
- Comments and an activity feed; refresh tokens; rate limiting
- Column management; rebalance job for float positions
- Postgres row-level security as defence in depth
