const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";
let token = localStorage.getItem("token");

export const getToken = () => token;
export const setToken = (t) => {
  token = t;
  t ? localStorage.setItem("token", t) : localStorage.removeItem("token");
};

async function req(path, { method = "GET", body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data.detail;
    const msg = Array.isArray(d) ? d.map((e) => e.msg).join(", ") : d || "Something went wrong";
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  register: (name, email, password) => req("/auth/register", { method: "POST", body: { name, email, password } }),
  login: (email, password) => req("/auth/login", { method: "POST", body: { email, password } }),
  me: () => req("/auth/me"),
  workspaces: () => req("/workspaces"),
  createWorkspace: (name) => req("/workspaces", { method: "POST", body: { name } }),
  members: (ws) => req(`/workspaces/${ws}/members`),
  addMember: (ws, email, role) => req(`/workspaces/${ws}/members`, { method: "POST", body: { email, role } }),
  setRole: (ws, memberId, role) => req(`/workspaces/${ws}/members/${memberId}`, { method: "PATCH", body: { role } }),
  projects: (ws) => req(`/workspaces/${ws}/projects`),
  createProject: (ws, name) => req(`/workspaces/${ws}/projects`, { method: "POST", body: { name } }),
  board: (id) => req(`/projects/${id}/board`),
  createTask: (project, body) => req(`/projects/${project}/tasks`, { method: "POST", body }),
  updateTask: (id, body) => req(`/tasks/${id}`, { method: "PATCH", body }),
  moveTask: (id, column_id, after_task_id) => req(`/tasks/${id}/move`, { method: "POST", body: { column_id, after_task_id } }),
  deleteTask: (id) => req(`/tasks/${id}`, { method: "DELETE" }),
  notifications: () => req("/notifications"),
  readAll: () => req("/notifications/read-all", { method: "POST" }),
};
