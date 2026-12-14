import { useState } from "react";

export default function InlineAdd({ label, placeholder, onSubmit, className = "" }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");

  async function submit(e) {
    e.preventDefault();
    const v = value.trim();
    if (!v) return;
    await onSubmit(v);
    setValue("");
    setOpen(false);
  }

  if (!open) return <button className={`add ${className}`} onClick={() => setOpen(true)}>+ {label}</button>;
  return (
    <form className={`inline-add ${className}`} onSubmit={submit}>
      <input autoFocus value={value} placeholder={placeholder} onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)} />
    </form>
  );
}
