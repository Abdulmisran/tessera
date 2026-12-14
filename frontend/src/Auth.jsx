import { useState } from "react";
import { api, setToken } from "./api";

export default function Auth({ onAuthed }) {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const t = mode === "login" ? await api.login(f.email, f.password) : await api.register(f.name, f.email, f.password);
      setToken(t.access_token);
      onAuthed();
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section className="auth-pitch">
        <div className="brand">Tessera</div>
        <h1>Plan the work.<br />Watch it move.</h1>
        <p>Boards for small teams. When someone drags a card, everyone sees it land.</p>
        <div className="mini-board" aria-hidden="true">
          <div><i className="u-ok" /><i className="u-soon" /></div>
          <div><i className="u-overdue" /></div>
          <div><i className="u-none" /><i className="u-ok" /><i className="u-none" /></div>
        </div>
      </section>
      <form className="auth-form" onSubmit={submit}>
        <h2>{mode === "login" ? "Sign in" : "Create your account"}</h2>
        {mode === "register" && (
          <label>Name<input value={f.name} onChange={set("name")} required autoComplete="name" /></label>
        )}
        <label>Email<input type="email" value={f.email} onChange={set("email")} required autoComplete="email" /></label>
        <label>Password
          <input type="password" value={f.password} onChange={set("password")} required minLength={8}
            autoComplete={mode === "login" ? "current-password" : "new-password"} />
        </label>
        {mode === "register" && <small>At least 8 characters.</small>}
        {err && <div className="error" role="alert">{err}</div>}
        <button className="primary" disabled={busy}>{mode === "login" ? "Sign in" : "Create account"}</button>
        <button type="button" className="link" onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }}>
          {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </form>
    </div>
  );
}
