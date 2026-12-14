import { useCallback, useEffect, useRef, useState } from "react";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners, useDroppable, useSensor, useSensors,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { api } from "./api";
import InlineAdd from "./InlineAdd";

const cid = (id) => `c-${id}`;
const tid = (id) => `t-${id}`;
const isCol = (id) => String(id).startsWith("c-");
const num = (id) => Number(String(id).slice(2));

function urgency(due) {
  if (!due) return "none";
  const days = (new Date(`${due}T23:59:59`) - new Date()) / 864e5;
  return days < 0 ? "overdue" : days < 2 ? "soon" : "ok";
}
const fmtDue = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function CardBody({ task, assignee }) {
  return (
    <>
      <div className="card-title">{task.title}</div>
      {(task.due_date || assignee) && (
        <div className="card-meta">
          {task.due_date && <span>Due {fmtDue(task.due_date)}</span>}
          {assignee && <span className="avatar" title={assignee.name}>{assignee.name.slice(0, 1).toUpperCase()}</span>}
        </div>
      )}
    </>
  );
}

function Card({ task, assignee, canEdit, onOpen }) {
  const s = useSortable({ id: tid(task.id), disabled: !canEdit });
  const style = { transform: CSS.Transform.toString(s.transform), transition: s.transition, opacity: s.isDragging ? 0.3 : 1 };
  return (
    <div ref={s.setNodeRef} style={style} className={`card u-${urgency(task.due_date)}`}
      {...s.attributes} {...s.listeners} onClick={() => onOpen(task)}>
      <CardBody task={task} assignee={assignee} />
    </div>
  );
}

function Column({ col, byId, canEdit, onOpen, onAdd }) {
  const { setNodeRef, isOver } = useDroppable({ id: cid(col.id) });
  return (
    <section className={`column ${isOver ? "over" : ""}`}>
      <header><h3>{col.name}</h3><span className="count">{col.tasks.length}</span></header>
      <div ref={setNodeRef} className="stack">
        <SortableContext items={col.tasks.map((t) => tid(t.id))} strategy={verticalListSortingStrategy}>
          {col.tasks.map((t) => (
            <Card key={t.id} task={t} assignee={byId[t.assignee_id]} canEdit={canEdit} onOpen={onOpen} />
          ))}
        </SortableContext>
        {col.tasks.length === 0 && <p className="empty">{canEdit ? "Drop a card here or add one." : "No tasks."}</p>}
      </div>
      {canEdit && <InlineAdd label="Add task" placeholder="Task title, then Enter" onSubmit={(t) => onAdd(col.id, t)} />}
    </section>
  );
}

function TaskModal({ task, members, canEdit, onClose, onSave, onDelete }) {
  const [f, setF] = useState({
    title: task.title, description: task.description,
    assignee_id: task.assignee_id ?? "", due_date: task.due_date ?? "",
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = (e) => {
    e.preventDefault();
    onSave(task.id, { title: f.title, description: f.description,
      assignee_id: f.assignee_id === "" ? null : Number(f.assignee_id), due_date: f.due_date || null });
  };
  return (
    <div className="scrim" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save} role="dialog" aria-label="Task details">
        <header><h3>Task details</h3><button type="button" className="ghost" onClick={onClose}>Close</button></header>
        <label>Title<input value={f.title} onChange={set("title")} required disabled={!canEdit} /></label>
        <label>Description<textarea rows={4} value={f.description} onChange={set("description")} disabled={!canEdit} /></label>
        <div className="row">
          <label>Assignee
            <select value={f.assignee_id} onChange={set("assignee_id")} disabled={!canEdit}>
              <option value="">Unassigned</option>
              {members.map((m) => <option key={m.user_id} value={m.user_id}>{m.user.name}</option>)}
            </select>
          </label>
          <label>Due date<input type="date" value={f.due_date} onChange={set("due_date")} disabled={!canEdit} /></label>
        </div>
        {canEdit && (
          <footer>
            <button type="button" className="danger" onClick={() => onDelete(task.id)}>Delete task</button>
            <button className="primary">Save changes</button>
          </footer>
        )}
      </form>
    </div>
  );
}

export default function Board({ project, members, canEdit, lastEvent, onError }) {
  const [cols, setCols] = useState([]);
  const [dragging, setDragging] = useState(null);
  const [open, setOpen] = useState(null);
  const colsRef = useRef([]);
  const dragRef = useRef(false);
  const update = (fn) => { const next = fn(colsRef.current); colsRef.current = next; setCols(next); };
  const byId = Object.fromEntries(members.map((m) => [m.user_id, m.user]));
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const load = useCallback(async () => {
    try {
      const b = await api.board(project.id);
      if (!dragRef.current) update(() => b.columns); // never clobber a card mid-drag
    } catch (e) { onError(e); }
  }, [project.id]); // eslint-disable-line

  useEffect(() => { colsRef.current = []; setCols([]); load(); }, [load]);

  // Live updates: any event for this project triggers a (debounced) refetch.
  useEffect(() => {
    if (!lastEvent || lastEvent.project_id !== project.id) return;
    const t = setTimeout(load, 120);
    return () => clearTimeout(t);
  }, [lastEvent, project.id, load]);

  const findCol = (id) => isCol(id)
    ? colsRef.current.find((c) => c.id === num(id))
    : colsRef.current.find((c) => c.tasks.some((t) => tid(t.id) === id));

  function onDragStart({ active }) {
    dragRef.current = true;
    setDragging(findCol(active.id)?.tasks.find((t) => tid(t.id) === active.id) ?? null);
  }

  function onDragOver({ active, over }) {
    if (!over) return;
    const from = findCol(active.id), to = findCol(over.id);
    if (!from || !to || from.id === to.id) return;
    const task = from.tasks.find((t) => tid(t.id) === active.id);
    const idx = isCol(over.id) ? to.tasks.length : to.tasks.findIndex((t) => tid(t.id) === over.id);
    update((list) => list.map((c) =>
      c.id === from.id ? { ...c, tasks: c.tasks.filter((t) => t.id !== task.id) }
      : c.id === to.id ? { ...c, tasks: [...c.tasks.slice(0, idx), { ...task, column_id: to.id }, ...c.tasks.slice(idx)] }
      : c));
  }

  async function onDragEnd({ active, over }) {
    dragRef.current = false;
    setDragging(null);
    let col = findCol(active.id);
    if (!col) return;
    if (over && !isCol(over.id) && over.id !== active.id && findCol(over.id)?.id === col.id) {
      const oldI = col.tasks.findIndex((t) => tid(t.id) === active.id);
      const newI = col.tasks.findIndex((t) => tid(t.id) === over.id);
      update((list) => list.map((c) => (c.id === col.id ? { ...c, tasks: arrayMove(c.tasks, oldI, newI) } : c)));
      col = findCol(active.id);
    }
    const i = col.tasks.findIndex((t) => tid(t.id) === active.id);
    try {
      await api.moveTask(num(active.id), col.id, i > 0 ? col.tasks[i - 1].id : null);
    } catch (e) { onError(e); load(); }
  }

  const act = (fn) => async (...a) => { try { await fn(...a); await load(); } catch (e) { onError(e); } };
  const add = act((columnId, title) => api.createTask(project.id, { title, column_id: columnId }));
  const save = act(async (id, body) => { await api.updateTask(id, body); setOpen(null); });
  const del = act(async (id) => { await api.deleteTask(id); setOpen(null); });

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart}
        onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={() => { dragRef.current = false; setDragging(null); load(); }}>
        <div className="board">
          {cols.map((c) => <Column key={c.id} col={c} byId={byId} canEdit={canEdit} onOpen={setOpen} onAdd={add} />)}
        </div>
        <DragOverlay>
          {dragging && <div className={`card lifted u-${urgency(dragging.due_date)}`}><CardBody task={dragging} assignee={byId[dragging.assignee_id]} /></div>}
        </DragOverlay>
      </DndContext>
      {open && <TaskModal key={open.id} task={open} members={members} canEdit={canEdit}
        onClose={() => setOpen(null)} onSave={save} onDelete={del} />}
    </>
  );
}
