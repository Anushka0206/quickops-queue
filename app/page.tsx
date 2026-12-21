"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SKILLS, validate, type Agent, type Request } from "../lib/rules";

const PRIORITY = ["", "1 High", "2 Medium", "3 Low"];
const REASON = { no_matching_skill: "No agent has this skill", no_capacity: "No skilled agent has enough capacity" };

async function api(url: string, init?: RequestInit) {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.fields ? Object.values(body.fields).join(" ") : body.error ?? "Request failed.");
  return body;
}

export default function Page() {
  const [data, setData] = useState<{ agents: Agent[]; requests: Request[] }>();
  const [priority, setPriority] = useState("");
  const [state, setState] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string }>();

  const load = useCallback(async () => {
    const [agents, requests] = await Promise.all([api("/api/agents"), api("/api/requests")]);
    setData({ agents, requests });
  }, []);
  const fail = (e: Error) => setNote({ ok: false, text: e.message });
  useEffect(() => { load().catch(fail); }, [load]);

  async function act(work: () => Promise<string>) {
    setBusy(true); setNote(undefined);
    try { const text = await work(); await load(); setNote({ ok: true, text }); }
    catch (e) { fail(e as Error); }
    finally { setBusy(false); }
  }

  const run = () => act(async () => {
    const s = await api("/api/assign", { method: "POST" });
    const why = s.unassigned.map((u: { id: string; reason: keyof typeof REASON }) => `${u.id}: ${REASON[u.reason]}`);
    return `Assigned ${s.assignedCount}. ${why.length ? `Unassigned ${why.length}. ${why.join("; ")}.` : "Nothing is left unassigned."}`;
  });

  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const input = { title: f.get("title"), skill: f.get("skill"), priority: Number(f.get("priority")), effortPoints: Number(f.get("effort")) };
    const checked = validate(input);
    if ("errors" in checked) return setNote({ ok: false, text: Object.values(checked.errors).join(" ") });
    act(async () => {
      await api("/api/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
      form.reset();
      return "Request added. Run assignment to place it.";
    });
  }

  const shown = data?.requests.filter((r) =>
    (!priority || r.priority === Number(priority)) && (!state || (state === "assigned") === !!r.agentId)) ?? [];
  const name = (id: string) => data?.agents.find((a) => a.id === id)?.name ?? id;

  return (
    <main>
      <header>
        <h1>QuickOps queue</h1>
        <button onClick={run} disabled={busy || !data}>{busy ? "Working…" : "Run assignment"}</button>
      </header>
      {note && <p role={note.ok ? "status" : "alert"} className={note.ok ? "note" : "note bad"}>{note.text}</p>}

      <ul className="agents">
        {data?.agents.map((a) => {
          const used = data.requests.filter((r) => r.agentId === a.id).reduce((n, r) => n + r.effortPoints, 0);
          return (
            <li key={a.id}>
              <b>{a.name}</b> <span>{a.skills.join(", ")}</span>
              <meter min={0} max={a.capacityPoints} value={used} aria-label={`${a.name} load`} />
              <span>{used} of {a.capacityPoints} points used</span>
            </li>
          );
        })}
      </ul>

      <form onSubmit={add}>
        <label className="wide">Title<input name="title" required minLength={3} maxLength={120} /></label>
        <label>Priority<select name="priority" defaultValue="2">{[1, 2, 3].map((p) => <option key={p} value={p}>{PRIORITY[p]}</option>)}</select></label>
        <label>Skill<select name="skill">{SKILLS.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Effort<select name="effort">{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
        <button disabled={busy}>Add request</button>
      </form>

      <div className="filters">
        <label>Show priority<select value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">All</option>{[1, 2, 3].map((p) => <option key={p} value={p}>{PRIORITY[p]}</option>)}
        </select></label>
        <label>Show assignment<select value={state} onChange={(e) => setState(e.target.value)}>
          <option value="">All</option><option value="assigned">Assigned</option><option value="unassigned">Unassigned</option>
        </select></label>
      </div>

      {!data ? <p>{note ? "Could not load the queue. Reload to retry." : "Loading queue…"}</p> : !shown.length ? <p>No requests match these filters.</p> : (
        <table>
          <thead><tr><th>Request</th><th>Priority</th><th>Skill</th><th>Effort</th><th>Assignment</th></tr></thead>
          <tbody>{shown.map((r) => (
            <tr key={r.id} className={`p${r.priority}`}>
              <td data-label="Request">{r.title}<small>{r.id.slice(0, 10)}</small></td>
              <td data-label="Priority">{PRIORITY[r.priority]}</td>
              <td data-label="Skill">{r.skill}</td>
              <td data-label="Effort">{r.effortPoints}</td>
              <td data-label="Assignment">{r.agentId ? name(r.agentId) : <em>{r.reason ? REASON[r.reason] : "Unassigned, not run yet"}</em>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </main>
  );
}
