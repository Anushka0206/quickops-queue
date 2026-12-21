import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assign, validate, type Agent, type Request } from "../lib/rules";
import { openStore } from "../lib/db";

const agent = (id: string, capacityPoints = 5): Agent => ({ id, name: id, skills: ["api"], capacityPoints });
const req = (id: string, o: Partial<Request> = {}): Request => ({ id, title: id, priority: 2,
  createdAt: "2026-11-10T09:00:00Z", skill: "api", effortPoints: 1, agentId: null, reason: null, ...o });

test("skill mismatch and insufficient capacity get distinct reasons", () => {
  const out = assign([agent("A1", 2)], [req("R1", { skill: "security" }), req("R2", { effortPoints: 3 })]);
  assert.deepEqual(out.map((r) => r.reason), ["no_matching_skill", "no_capacity"]);
});
test("most remaining capacity wins, then lowest agent ID", () => {
  assert.equal(assign([agent("A1", 3), agent("A2", 4)], [req("R1")])[0].agentId, "A2");
  assert.equal(assign([agent("A2"), agent("A1")], [req("R1")])[0].agentId, "A1");
});
test("order is priority, then createdAt, then ID", () => {
  const winner = (...rs: Request[]) => assign([agent("A1", 1)], rs).find((r) => r.agentId)!.id;
  assert.equal(winner(req("R1", { priority: 3 }), req("R2", { priority: 1 })), "R2");
  assert.equal(winner(req("R1", { createdAt: "2026-11-11T00:00:00Z" }), req("R2")), "R2");
  assert.equal(winner(req("R2"), req("R1")), "R1");
});
test("existing assignments use capacity and never move", () => {
  const out = assign([agent("A1", 2), agent("A2", 1)],
    [req("R1", { agentId: "A1", effortPoints: 2, priority: 3 }), req("R2", { priority: 1 })]);
  assert.deepEqual(out.map((r) => r.agentId), ["A1", "A2"]);
});
test("validation", () => {
  const ok = { title: "abc", priority: 1, skill: "ui", effortPoints: 5 };
  assert.ok("value" in validate(ok));
  for (const bad of [null, [], { ...ok, title: "  a " }, { ...ok, title: "x".repeat(121) },
    { ...ok, priority: "1" }, { ...ok, skill: "ops" }, { ...ok, effortPoints: 1.5 }, { ...ok, effortPoints: 6 }])
    assert.ok("errors" in validate(bad), JSON.stringify(bad));
});
test("seed result, idempotent rerun and persistence after reopen", () => {
  const dir = mkdtempSync(join(tmpdir(), "qo-"));
  try {
    let s = openStore(join(dir, "t.db"));
    assert.equal(s.runAssignment().assignedCount, 6);
    const first = s.requests();
    assert.deepEqual(Object.fromEntries(first.map((r) => [r.id, r.agentId ?? r.reason])), {
      R101: "A2", R103: "A3", R105: "no_matching_skill", R102: "A1", R106: "no_capacity",
      R107: "A1", R108: "no_capacity", R104: "A2", R109: "A2" });
    assert.equal(s.runAssignment().assignedCount, 0);
    assert.deepEqual(s.requests(), first);
    s.close();
    s = openStore(join(dir, "t.db"));
    assert.deepEqual(s.requests(), first);
    s.close();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
