import { useState } from "react";
import { api } from "./api";

const ROLES = ["owner", "admin", "member", "viewer"];

export default function Members({ workspaceId, members, me, myRole, onClose, onChanged, onError }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const canManage = myRole === "owner" || myRole === "admin";

  async function add(e) {
    e.preventDefault();
    try { await api.addMember(workspaceId, email, role); setEmail(""); onChanged(); } catch (ex) { onError(ex); }
  }
  async function change(m, r) {
    try { await api.setRole(workspaceId, m.id, r); onChanged(); } catch (ex) { onError(ex); }
  }

  return (
    <div className="scrim" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Members">
        <header><h3>Members</h3><button className="ghost" onClick={onClose}>Close</button></header>
        <ul className="members">
          {members.map((m) => (
            <li key={m.id}>
              <div><strong>{m.user.name}</strong>{m.user_id === me && " (you)"}<small>{m.user.email}</small></div>
              {canManage && !(m.role === "owner" && myRole !== "owner") ? (
                <select value={m.role} onChange={(e) => change(m, e.target.value)}>
                  {ROLES.filter((r) => r !== "owner" || myRole === "owner").map((r) => <option key={r}>{r}</option>)}
                </select>
              ) : <span className="role">{m.role}</span>}
            </li>
          ))}
        </ul>
        {canManage ? (
          <form className="add-member" onSubmit={add}>
            <input type="email" required placeholder="Teammate's email (they must have an account)" value={email}
              onChange={(e) => setEmail(e.target.value)} />
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {ROLES.filter((r) => r !== "owner" || myRole === "owner").map((r) => <option key={r}>{r}</option>)}
            </select>
            <button className="primary">Add</button>
          </form>
        ) : <p className="empty">Only admins and owners can add people or change roles.</p>}
      </div>
    </div>
  );
}
