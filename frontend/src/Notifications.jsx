import { useState } from "react";

const ago = (iso) => {
  const s = Math.max(1, (Date.now() - new Date(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

export default function Notifications({ items, onReadAll }) {
  const [open, setOpen] = useState(false);
  const unread = items.filter((n) => !n.read).length;
  return (
    <div className="notif">
      <button className="ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
        Notifications{unread > 0 && <span className="badge">{unread}</span>}
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label="Notifications">
          <header>
            <strong>Notifications</strong>
            {unread > 0 && <button className="link" onClick={onReadAll}>Mark all read</button>}
          </header>
          {items.length === 0 && <p className="empty">Nothing yet. You'll see assignments and invites here.</p>}
          <ul>
            {items.map((n) => (
              <li key={n.id} className={n.read ? "" : "unread"}>
                <span>{n.message}</span><time>{ago(n.created_at)}</time>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
