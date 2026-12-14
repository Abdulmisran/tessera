import { useCallback, useEffect, useRef, useState } from "react";
import { api, getToken, setToken } from "./api";
import { createSocket } from "./socket";
import Auth from "./Auth";
import Board from "./Board";
import InlineAdd from "./InlineAdd";
import Members from "./Members";
import Notifications from "./Notifications";

export default function App() {
  const [authed, setAuthed] = useState(!!getToken());
  const [user, setUser] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [wsId, setWsId] = useState(null);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState(null);
  const [members, setMembers] = useState([]);
  const [notes, setNotes] = useState([]);
  const [status, setStatus] = useState("offline");
  const [lastEvent, setLastEvent] = useState(null);
  const [showMembers, setShowMembers] = useState(false);
  const [toast, setToast] = useState("");
  const sock = useRef(null);

  const fail = useCallback((e) => {
    if (e.status === 401) { setToken(null); setAuthed(false); return; }
    setToast(e.message);
    setTimeout(() => setToast(""), 4000);
  }, []);
  const guard = (p) => p.catch(fail);

  const loadWorkspaces = useCallback(() => guard(api.workspaces()).then((w) => {
    if (!w) return;
    setWorkspaces(w);
    setWsId((cur) => (w.some((x) => x.id === cur) ? cur : w[0]?.id ?? null));
  }), [fail]);
  const loadProjects = useCallback((id) => guard(api.projects(id)).then((p) => {
    if (!p) return;
    setProjects(p);
    setProjectId((cur) => (p.some((x) => x.id === cur) ? cur : p[0]?.id ?? null));
  }), [fail]);
  const loadMembers = useCallback((id) => guard(api.members(id)).then((m) => m && setMembers(m)), [fail]);
  const loadNotes = useCallback(() => guard(api.notifications()).then((n) => n && setNotes(n)), [fail]);

  useEffect(() => {
    if (!authed) return;
    guard(api.me()).then(setUser);
    loadWorkspaces();
    loadNotes();
  }, [authed]); // eslint-disable-line

  useEffect(() => {
    if (!authed) return;
    const s = createSocket({
      onStatus: setStatus,
      onEvent: (ev) => {
        if (ev.type === "notification") { loadNotes(); loadWorkspaces(); return; }
        setLastEvent({ ...ev, _n: Date.now() });
      },
    });
    sock.current = s;
    return () => s.close();
  }, [authed]); // eslint-disable-line

  useEffect(() => {
    setProjects([]); setProjectId(null); setMembers([]);
    if (wsId) { loadProjects(wsId); loadMembers(wsId); }
  }, [wsId]); // eslint-disable-line

  // Re-subscribe whenever the workspace changes or the socket (re)connects.
  useEffect(() => { sock.current?.subscribe(wsId); }, [wsId, status]);

  useEffect(() => {
    if (!lastEvent || !wsId) return;
    if (lastEvent.type.startsWith("project.")) loadProjects(wsId);
    if (lastEvent.type === "member.added") loadMembers(wsId);
  }, [lastEvent]); // eslint-disable-line

  if (!authed) return <Auth onAuthed={() => setAuthed(true)} />;

  const project = projects.find((p) => p.id === projectId);
  const myRole = members.find((m) => m.user_id === user?.id)?.role;
  const canEdit = myRole && myRole !== "viewer";
  const signOut = () => { setToken(null); setAuthed(false); setUser(null); setWorkspaces([]); setWsId(null); };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">Tessera</div>
        <label className="ws-pick">Workspace
          <select value={wsId ?? ""} onChange={(e) => setWsId(Number(e.target.value))} disabled={!workspaces.length}>
            {workspaces.length === 0 && <option>None yet</option>}
            {workspaces.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
        <InlineAdd label="New workspace" placeholder="Workspace name" className="side"
          onSubmit={async (name) => { try { const w = await api.createWorkspace(name); await loadWorkspaces(); setWsId(w.id); } catch (e) { fail(e); } }} />
        {wsId && (
          <nav>
            <h4>Projects</h4>
            {projects.map((p) => (
              <button key={p.id} className={p.id === projectId ? "nav on" : "nav"} onClick={() => setProjectId(p.id)}>{p.name}</button>
            ))}
            {canEdit && <InlineAdd label="New project" placeholder="Project name" className="side"
              onSubmit={async (name) => { try { const p = await api.createProject(wsId, name); await loadProjects(wsId); setProjectId(p.id); } catch (e) { fail(e); } }} />}
          </nav>
        )}
        <div className="me">
          <span>{user?.name}</span>
          <button className="link" onClick={signOut}>Sign out</button>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <div>
            <h2>{project?.name ?? "Tessera"}</h2>
            {myRole && <span className="role">{myRole}{myRole === "viewer" && " · read-only"}</span>}
          </div>
          <div className="tools">
            <span className={`live ${status}`}>{status === "live" ? "Live" : "Reconnecting…"}</span>
            {wsId && <button className="ghost" onClick={() => setShowMembers(true)}>Members ({members.length})</button>}
            <Notifications items={notes} onReadAll={() => guard(api.readAll()).then(loadNotes)} />
          </div>
        </header>

        {project ? (
          <Board key={project.id} project={project} members={members} canEdit={!!canEdit} lastEvent={lastEvent} onError={fail} />
        ) : (
          <div className="blank">
            <h3>{wsId ? "Create a project to get a board" : "Create your first workspace"}</h3>
            <p>{wsId ? "Use “New project” in the sidebar. Every project starts with To Do, In Progress and Done."
              : "A workspace holds your projects and teammates. Use “New workspace” in the sidebar."}</p>
          </div>
        )}
      </main>

      {showMembers && <Members workspaceId={wsId} members={members} me={user?.id} myRole={myRole}
        onClose={() => setShowMembers(false)} onChanged={() => loadMembers(wsId)} onError={fail} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
