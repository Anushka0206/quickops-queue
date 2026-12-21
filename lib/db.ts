import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { assign, type Agent, type NewRequest, type Request } from "./rules";

export function openStore(file = process.env.DB_FILE ?? join(process.cwd(), "data", "quickops.db")) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS agents (id TEXT PRIMARY KEY, name TEXT NOT NULL, skills TEXT NOT NULL, capacityPoints INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, title TEXT NOT NULL, priority INTEGER NOT NULL, createdAt TEXT NOT NULL,
      skill TEXT NOT NULL, effortPoints INTEGER NOT NULL, agentId TEXT REFERENCES agents(id), reason TEXT)`);

  function tx<T>(work: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try { const out = work(); db.exec("COMMIT"); return out; }
    catch (e) { db.exec("ROLLBACK"); throw e; }
  }
  const insert = (r: Request) => db.prepare("INSERT INTO requests VALUES (?,?,?,?,?,?,?,?)")
    .run(r.id, r.title, r.priority, r.createdAt, r.skill, r.effortPoints, r.agentId, r.reason);

  tx(() => {
    if (db.prepare("SELECT 1 FROM agents").get()) return;
    const seed = JSON.parse(readFileSync(join(process.cwd(), "data", "seed.json"), "utf8"));
    for (const a of seed.agents)
      db.prepare("INSERT INTO agents VALUES (?,?,?,?)").run(a.id, a.name, JSON.stringify(a.skills), a.capacityPoints);
    for (const r of seed.requests) insert({ ...r, agentId: null, reason: null });
  });

  const agents = (): Agent[] => db.prepare("SELECT * FROM agents ORDER BY id").all()
    .map((a: any) => ({ ...a, skills: JSON.parse(a.skills) }));
  const requests = () => db.prepare("SELECT * FROM requests ORDER BY priority, createdAt, id").all()
    .map((r: any) => ({ ...r })) as Request[];

  return {
    agents, requests,
    create(input: NewRequest): Request {
      const r: Request = { ...input, id: `R-${randomUUID()}`, createdAt: new Date().toISOString(), agentId: null, reason: null };
      insert(r);
      return r;
    },
    runAssignment() {
      return tx(() => {
        const before = requests();
        const after = assign(agents(), before);
        const update = db.prepare("UPDATE requests SET agentId = ?, reason = ? WHERE id = ?");
        for (const r of after) update.run(r.agentId, r.reason, r.id);
        const unassigned = after.filter((r) => !r.agentId);
        return {
          assignedCount: before.filter((r) => !r.agentId).length - unassigned.length,
          unassignedIds: unassigned.map((r) => r.id),
          unassigned: unassigned.map((r) => ({ id: r.id, reason: r.reason })),
        };
      });
    },
    close: () => db.close(),
  };
}

let shared: ReturnType<typeof openStore> | undefined;
export const store = () => (shared ??= openStore());
